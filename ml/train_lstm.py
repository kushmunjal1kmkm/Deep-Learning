import os
import numpy as np
import tensorflow as tf
from tensorflow.keras.models import Sequential
from tensorflow.keras.layers import LSTM, Dense, Dropout
from tensorflow.keras.utils import to_categorical
from sklearn.model_selection import train_test_split
import subprocess

# Configuration
DATA_DIR = os.path.join('dataset')
ACTIONS = ['grab', 'release', 'rotate', 'scale', 'none']
SEQUENCE_LENGTH = 30
FEATURES = 63 # 21 landmarks * 3 coords

print("=== LSTM GESTURE MODEL TRAINING ===")

# 1. Load Data
label_map = {label: num for num, label in enumerate(ACTIONS)}

sequences, labels = [], []
for action in ACTIONS:
    action_path = os.path.join(DATA_DIR, action)
    if not os.path.exists(action_path):
        continue
    for seq_file in os.listdir(action_path):
        if seq_file.endswith('.npy'):
            res = np.load(os.path.join(action_path, seq_file))
            if res.shape == (SEQUENCE_LENGTH, FEATURES):
                sequences.append(res)
                labels.append(label_map[action])

if not sequences:
    print("No data found! Run collect_data.py first to generate the dataset.")
    exit()

X = np.array(sequences)
y = to_categorical(labels, num_classes=len(ACTIONS))

X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.1, random_state=42)

print(f"Loaded {X.shape[0]} sequences. Training on {X_train.shape[0]}, validating on {X_test.shape[0]}")

# 2. Build Model
model = Sequential([
    LSTM(64, return_sequences=True, input_shape=(SEQUENCE_LENGTH, FEATURES)),
    Dropout(0.2),
    LSTM(128),
    Dropout(0.2),
    Dense(64, activation='relu'),
    Dense(len(ACTIONS), activation='softmax')
])

model.compile(
    optimizer='adam',
    loss='categorical_crossentropy',
    metrics=['accuracy']
)

model.summary()

# 3. Train Model
print("\nTraining model...")
history = model.fit(
    X_train, y_train, 
    epochs=50, 
    batch_size=16,
    validation_data=(X_test, y_test)
)

from sklearn.metrics import classification_report, confusion_matrix
y_pred = model.predict(X_test)
y_pred_classes = np.argmax(y_pred, axis=1)
y_true_classes = np.argmax(y_test, axis=1)
print(classification_report(y_true_classes, y_pred_classes, target_names=ACTIONS))
print(confusion_matrix(y_true_classes, y_pred_classes))


# 4. Save Keras Model
print("\nSaving model as gesture_model.h5...")
model.save('gesture_model.h5')


import matplotlib.pyplot as plt
plt.plot(history.history['accuracy'], label='Train')
plt.plot(history.history['val_accuracy'], label='Val')
plt.legend(); plt.savefig('accuracy_curve.png')


# 5. Convert to TensorFlow.js format
print("\nConverting model to TensorFlow.js format...")
try:
    # Monkey-patch numpy to fix compatibility issue with older tensorflowjs versions
    np.object = object
    np.bool = bool
    np.complex = complex
    
    # Monkey-patch tf.compat.v1.estimator to fix compatibility with TF 2.16+
    import sys
    import types
    import tensorflow as tf
    estimator_mock = types.ModuleType('estimator')
    sys.modules['tensorflow.compat.v1.estimator'] = estimator_mock
    tf.compat.v1.estimator = estimator_mock
    
    import tensorflowjs as tfjs
    tfjs.converters.save_keras_model(model, 'web_model/')
    
    print("Conversion successful! The model is saved in the 'web_model' folder.")
    print("Move the 'web_model' folder to your frontend's 'public' directory.")
except Exception as e:
    print(f"Error during conversion: {e}")
    print("You may need to manually convert using: tensorflowjs_converter --input_format=keras gesture_model.h5 web_model/")
