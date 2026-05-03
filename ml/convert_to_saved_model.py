import tensorflow as tf
import keras

model = keras.models.load_model("gesture_model.h5")
# In Keras 3, model.export() produces a SavedModel
model.export("saved_model_dir")
