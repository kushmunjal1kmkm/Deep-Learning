"""
Converts the Kinivi repo's TFLite models to TensorFlow.js by:
1. Wrapping them in a Keras model that calls the TFLite interpreter
2. Exporting weights manually as JSON so TF.js can load them

Actually, the cleanest approach: replicate the small MLP structure from the
keypoint_classification notebook and load the HDF5 weights directly.
"""
import os, sys, json
import numpy as np
import tensorflow as tf
from tensorflow import keras

REPO = os.path.join(os.path.dirname(__file__), 'hand-gesture-recognition-mediapipe')
OUT_BASE = os.path.join(os.path.dirname(__file__), '..', 'ar-physics-app', 'public', 'kinivi_models')

os.makedirs(OUT_BASE, exist_ok=True)
os.environ['PROTOCOL_BUFFERS_PYTHON_IMPLEMENTATION'] = 'python'

# ── 1. Keypoint Classifier ────────────────────────────────────────────────────
# Input: 42 floats (21 landmarks * 2 coords, already normalized)
# Output: 4 classes (Open, Close, Pointer, OK)
print("=== Converting keypoint_classifier ===")
kp_hdf5 = os.path.join(REPO, 'model', 'keypoint_classifier', 'keypoint_classifier.hdf5')
kp_model = keras.models.load_model(kp_hdf5)
kp_model.summary()

kp_saved = os.path.join(OUT_BASE, 'keypoint_saved')
kp_model.export(kp_saved)

import subprocess
env = os.environ.copy()
env['PROTOCOL_BUFFERS_PYTHON_IMPLEMENTATION'] = 'python'
result = subprocess.run(
    ['tensorflowjs_converter', '--input_format=tf_saved_model',
     kp_saved, os.path.join(OUT_BASE, 'keypoint')],
    capture_output=True, text=True, env=env
)
print("STDOUT:", result.stdout[-500:])
print("STDERR:", result.stderr[-1000:])
print("Exit:", result.returncode)

# ── 2. Point History Classifier ───────────────────────────────────────────────
# Input: 32 floats (16 frames * 2 coords of index fingertip)
# Output: 4 classes (Stop, Clockwise, Counter-Clockwise, Move)
print("\n=== Converting point_history_classifier ===")
ph_hdf5 = os.path.join(REPO, 'model', 'point_history_classifier', 'point_history_classifier.hdf5')
ph_model = keras.models.load_model(ph_hdf5)
ph_model.summary()

ph_saved = os.path.join(OUT_BASE, 'point_history_saved')
ph_model.export(ph_saved)

result2 = subprocess.run(
    ['tensorflowjs_converter', '--input_format=tf_saved_model',
     ph_saved, os.path.join(OUT_BASE, 'point_history')],
    capture_output=True, text=True, env=env
)
print("STDOUT:", result2.stdout[-500:])
print("STDERR:", result2.stderr[-1000:])
print("Exit:", result2.returncode)

print("\nDone! Models exported to ar-physics-app/public/kinivi_models/")
