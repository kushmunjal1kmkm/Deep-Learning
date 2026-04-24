import cv2
import numpy as np
import mediapipe as mp
import os
import urllib.request
from mediapipe.tasks import python
from mediapipe.tasks.python import vision

# Download model if not exists
model_path = 'hand_landmarker.task'
if not os.path.exists(model_path):
    print("Downloading MediaPipe Hand Landmarker model...")
    urllib.request.urlretrieve('https://st11orage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task', model_path)

# Set up MediaPipe Tasks API
base_options = python.BaseOptions(model_asset_path=model_path)
options = vision.HandLandmarkerOptions(base_options=base_options, num_hands=1)
detector = vision.HandLandmarker.create_from_options(options)

# Configuration
ACTIONS = ['grab', 'release', 'rotate', 'scale', 'none']
SEQUENCE_LENGTH = 30
DATA_DIR = os.path.join('dataset')

# CHANGE THIS TO 1 OR 2 IF YOUR SCREEN IS BLACK (It means it connected to a virtual camera instead of your real one)
CAMERA_INDEX = 1

# Create directories
for action in ACTIONS:
    os.makedirs(os.path.join(DATA_DIR, action), exist_ok=True)

print(f"Initializing Camera on index {CAMERA_INDEX}...")
# Try using DirectShow backend on Windows as it's often more reliable
cap = cv2.VideoCapture(CAMERA_INDEX, cv2.CAP_DSHOW)
if not cap.isOpened():
    print(f"WARNING: DirectShow failed, trying default backend on index {CAMERA_INDEX}...")
    cap = cv2.VideoCapture(CAMERA_INDEX)

if not cap.isOpened():
    print("ERROR: Could not open webcam! Is it being used by another app?")
    exit()

print("=== GESTURE DATA COLLECTION ===")
print("Press 'q' to quit.")
print("Press the number key corresponding to the action you want to record:")
for i, action in enumerate(ACTIONS):
    print(f"[{i}] {action}")

current_action = None
sequence = []
recording = False
samples_collected = {action: len(os.listdir(os.path.join(DATA_DIR, action))) for action in ACTIONS}

while cap.isOpened():
    ret, frame = cap.read()
    if not ret:
        print("ERROR: Failed to grab frame from camera. Exiting.")
        break
        
    frame = cv2.flip(frame, 1) # Mirror image
    image = cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)
    mp_image = mp.Image(image_format=mp.ImageFormat.SRGB, data=image)
    results = detector.detect(mp_image)

    keypoints = np.zeros(63) # 21 landmarks * 3 coords

    if results.hand_landmarks:
        hand = results.hand_landmarks[0]
        # We can't use mp_draw easily without the old solutions API, so we skip drawing 
        # or we manually draw. Let's just draw simple circles.
        for lm in hand:
            h, w, c = frame.shape
            cx, cy = int(lm.x * w), int(lm.y * h)
            cv2.circle(frame, (cx, cy), 5, (255, 0, 255), cv2.FILLED)
            
        # Kinivi-style Normalization
        base_x, base_y, base_z = hand[0].x, hand[0].y, hand[0].z
        rel_keypoints = []
        for lm in hand:
            rel_keypoints.extend([lm.x - base_x, lm.y - base_y, lm.z - base_z])
            
        max_val = max(map(abs, rel_keypoints))
        if max_val > 0:
            rel_keypoints = [v / max_val for v in rel_keypoints]
            
        keypoints = np.array(rel_keypoints)

    # If recording, append to sequence
    if recording:
        sequence.append(keypoints)
        cv2.putText(frame, f"Recording '{current_action}'... {len(sequence)}/{SEQUENCE_LENGTH}", (10, 50), 
                    cv2.FONT_HERSHEY_SIMPLEX, 1, (0, 0, 255), 2)
                    
        if len(sequence) == SEQUENCE_LENGTH:
            # Save the sequence
            sample_num = samples_collected[current_action] + 1
            save_path = os.path.join(DATA_DIR, current_action, f"sample_{sample_num:03d}.npy")
            np.save(save_path, np.array(sequence))
            samples_collected[current_action] += 1
            
            print(f"Saved {current_action} sample {sample_num}!")
            sequence = [] # Reset for next sample
            
            # Brief pause between samples
            cv2.putText(frame, "SAVED!", (10, 100), cv2.FONT_HERSHEY_SIMPLEX, 1, (0, 255, 0), 2)
            cv2.imshow('Feed', frame)
            cv2.waitKey(500)

    else:
        cv2.putText(frame, "Press 0-4 to start recording, 'r' to stop", (10, 50), 
                    cv2.FONT_HERSHEY_SIMPLEX, 0.7, (255, 255, 255), 2)
        if current_action:
            cv2.putText(frame, f"Selected: {current_action} (Total: {samples_collected[current_action]})", (10, 80), 
                        cv2.FONT_HERSHEY_SIMPLEX, 0.7, (0, 255, 0), 2)

    cv2.imshow('Feed', frame)

    key = cv2.waitKey(10) & 0xFF
    if key == ord('q'):
        break
    elif key == ord('r'):
        recording = False
        sequence = []
        current_action = None
        print("Stopped recording.")
    # Map numbers to actions
    elif key in [ord(str(i)) for i in range(len(ACTIONS))]:
        action_idx = int(chr(key))
        current_action = ACTIONS[action_idx]
        recording = True
        sequence = []
        print(f"Started recording for: {current_action}")

cap.release()
cv2.destroyAllWindows()
