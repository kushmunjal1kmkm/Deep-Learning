# PhysiOpt AR — Gesture-Controlled 3D Physics Simulator

An interactive web application that uses **real-time hand gesture recognition** to manipulate 3D physical objects in an augmented-reality-style environment. No controllers, no clicks — just your hands.

![Tech Stack](https://img.shields.io/badge/React-18-61DAFB?logo=react) ![Three.js](https://img.shields.io/badge/Three.js-r3f-black?logo=three.js) ![TensorFlow.js](https://img.shields.io/badge/TensorFlow.js-4.x-FF6F00?logo=tensorflow) ![MediaPipe](https://img.shields.io/badge/MediaPipe-Tasks-00897B)

---

## ✨ Features

- **4 distinct gesture controls** — Grab, Release, Rotate, Scale
- **Real-time physics simulation** — stability, stress deformation, gravity
- **5 selectable 3D shapes** — Cube, Sphere, Cylinder, Table, Dumbbell
- **Visual gesture feedback** — object color changes per gesture
- **Runs entirely in the browser** — no server, no installation needed

---

## 🎮 Gesture Controls

| Hand Pose | Gesture | AR Action | Object Color |
|-----------|---------|-----------|--------------|
| ✊ Closed fist | **Grab** | Object follows your hand | 🟢 Green |
| 🖐️ Open flat hand | **Release** | Drop object, physics applies | 🟣 Purple |
| ☝️ Point + draw circle | **Rotate** | Object spins continuously | 🔵 Blue |
| ☝️ Point + swipe sideways | **Scale** | Object grows larger | 🟡 Orange |

---

## 🧠 How the AI Works

### Two-Model Pipeline (Kinivi Architecture)

The gesture recognition uses two small, extremely fast neural networks sourced from the [hand-gesture-recognition-mediapipe](https://github.com/kinivi/hand-gesture-recognition-mediapipe) repository.

```
Camera Feed
    │
    ▼
MediaPipe Hand Landmarker
    │  (21 keypoints, x/y/z per frame)
    │
    ├──► Model 1: Keypoint Classifier ──► Open / Close / Pointer
    │         (MLP, ~1KB, single frame)
    │
    └──► Model 2: Point History Classifier ──► Stop / Clockwise / CCW / Move
              (MLP, ~6KB, 16-frame history of index fingertip)
```

The two models work **together**:
- Model 1 identifies *what shape* your hand is in at this instant
- Model 2 identifies *what motion* your pointing finger is tracing over time

Both outputs are then combined to decide the final AR gesture.

---

### Model 1 — Keypoint Classifier

**Architecture:** 3-layer MLP (Multi-Layer Perceptron)

```
Input (42 floats)
  └─ 21 landmarks × [x, y] pixel coordinates
       │
    Dropout
    Dense(20, ReLU)
    Dropout
    Dense(10, ReLU)
    Dense(3, Softmax)
       │
Output: [Open, Close, Pointer]
```

**Input Preprocessing (exact Kinivi spec):**

```python
# 1. Convert MediaPipe normalized coords to pixel space (virtual 960×540)
pixel_x = (1.0 - landmark.x) * 960   # Mirror X to match training (cv2.flip)
pixel_y = landmark.y * 540

# 2. Make relative to wrist (landmark 0)
rel_x = pixel_x - wrist_x
rel_y = pixel_y - wrist_y

# 3. Max-normalize so scale/distance doesn't matter
max_val = max(abs(v) for v in all_values)
normalized = [v / max_val for v in all_values]
```

> **Why mirror X?** The Kinivi model was trained on a horizontally-flipped camera feed (`cv2.flip(image, 1)`). The browser video preview is mirrored via CSS (`transform: scaleX(-1)`), but MediaPipe receives unmirrored coordinates — so we must flip X manually to match the training distribution.

---

### Model 2 — Point History Classifier

**Architecture:** 3-layer MLP

```
Input (32 floats)
  └─ 16 frames × [x, y] of index fingertip
       │
    Dropout
    Dense(24, ReLU)
    Dropout
    Dense(10, ReLU)
    Dense(4, Softmax)
       │
Output: [Stop, Clockwise, CounterClockwise, Move]
```

**Key rule:** The index fingertip position is **only recorded when Model 1 detects "Pointer"** — otherwise `[0, 0]` is recorded. This means the history only captures intentional pointing motions, ignoring all other hand states.

**Point History Preprocessing:**

```python
# Relative to first point in the 16-frame window
base_x, base_y = history[0]
normalized = [
    (x - base_x) / image_width,
    (y - base_y) / image_height
    for x, y in history
]
```

---

### Final Gesture Mapping

```
Model 1 Output    Model 2 Output       →  AR Gesture
─────────────────────────────────────────────────────
Close (fist)      (any)                →  Grab
Open (flat)       (any)                →  Release
Pointer           Clockwise            →  Rotate
Pointer           CounterClockwise     →  Rotate
Pointer           Move (swipe)         →  Scale
Pointer           Stop                 →  None
```

**Majority voting** over the last 16 frames smooths out flickering predictions.

---

## 🏗️ Technical Architecture

```
ar-physics-app/
├── public/
│   ├── kinivi_models/
│   │   ├── keypoint/          ← TF.js graph model (converted from .hdf5)
│   │   └── point_history/     ← TF.js graph model (converted from .hdf5)
│   └── web_model/             ← Custom LSTM model (backup)
│
└── src/
    ├── lib/
    │   └── GestureModel.ts    ← Dual-model inference engine
    ├── components/
    │   ├── HandTracker.tsx    ← MediaPipe + gesture → store
    │   ├── Objects.tsx        ← 3D physics object (React Three Fiber)
    │   └── Experience.tsx     ← Three.js scene setup
    ├── store.ts               ← Zustand global state
    └── App.tsx                ← HUD overlay + gesture display
```

### Data Flow

```
Browser Camera
      │
MediaPipe (WASM) ─── 21 landmarks/frame at ~30fps
      │
GestureModel.ts
  ├── preprocessKeypoints()   → 42 floats
  ├── keypointModel.execute() → [Open|Close|Pointer]
  ├── updatePointHistory()    → ring buffer (16 frames)
  ├── pointHistoryModel.execute() → [Stop|CW|CCW|Move]
  └── majorityVote()          → final Gesture
      │
Zustand Store (gesture, handPosition, handRotation)
      │
React Three Fiber (Objects.tsx)
  ├── Grab    → lerp object to hand position
  ├── Release → drop + gravity + stability check
  ├── Rotate  → rotation.y += speed * delta
  └── Scale   → targetScale = 1.6
```

---

## 🚀 Running the App

### Prerequisites
- Node.js 18+
- A webcam

### Setup

```bash
cd ar-physics-app
npm install
npm run dev
```

Open `http://localhost:5173` and allow camera access.

> **No backend required.** All AI inference runs client-side in the browser via TensorFlow.js WebGL backend.

---

## 🔬 Custom Model Training (Optional)

If you want to train your own gestures, the `ml/` directory contains the full pipeline.

### 1. Collect Training Data

```bash
cd ml
pip install -r requirements.txt
python collect_data.py
```

Controls during collection:
- Press `0` → record **grab** samples
- Press `1` → record **release** samples
- Press `2` → record **rotate** samples
- Press `3` → record **scale** samples
- Press `4` → record **none** samples
- Press `r` → stop recording
- Press `q` → quit

Each press records 30 consecutive frames as one sequence sample.

### 2. Train the LSTM Model

```bash
python train_lstm.py
```

This trains a 2-layer LSTM on the 30-frame sequences and saves `gesture_model.h5`.

**LSTM Architecture:**
```
Input: (30 frames, 63 features)     ← 21 landmarks × x,y,z per frame
LSTM(64, return_sequences=True)
Dropout(0.2)
LSTM(128)
Dropout(0.2)
Dense(64, ReLU)
Dense(5, Softmax)                   ← grab, release, rotate, scale, none
```

### 3. Convert to TF.js

```bash
# Convert .h5 to SavedModel
python convert_to_saved_model.py

# Convert SavedModel to TF.js graph model
$env:PROTOCOL_BUFFERS_PYTHON_IMPLEMENTATION="python"
tensorflowjs_converter --input_format=tf_saved_model saved_model_dir "../ar-physics-app/public/web_model/"
```

---

## 🛠️ Tech Stack

| Layer | Technology |
|-------|-----------|
| UI Framework | React 18 + TypeScript |
| 3D Rendering | Three.js via React Three Fiber + Drei |
| Hand Tracking | MediaPipe Tasks Vision (WASM) |
| AI Inference | TensorFlow.js (WebGL backend) |
| Gesture Models | Kinivi MLP (converted from HDF5 → TF.js) |
| State Management | Zustand |
| Animation | Framer Motion |
| Build Tool | Vite |

---

## 📊 Model Performance

| Model | Parameters | Size | Inference Time |
|-------|-----------|------|---------------|
| Keypoint Classifier | ~1,103 | 4.3 KB | < 1ms |
| Point History Classifier | ~1,088 | 4.2 KB | < 1ms |
| Custom LSTM (backup) | ~100K | ~1 MB | ~5ms |

The Kinivi models are tiny enough that both run together well within a single 33ms frame budget at 30fps.

---

## 📁 ML Directory Structure

```
ml/
├── collect_data.py           ← Data collection via webcam
├── train_lstm.py             ← LSTM training script
├── convert_to_saved_model.py ← Keras → SavedModel conversion
├── convert_kinivi.py         ← Kinivi HDF5 → TF.js conversion
├── gesture_model.h5          ← Trained custom LSTM weights
├── hand_landmarker.task      ← MediaPipe model (for Python)
├── dataset/                  ← Collected training sequences
│   ├── grab/
│   ├── release/
│   ├── rotate/
│   ├── scale/
│   └── none/
└── hand-gesture-recognition-mediapipe/   ← Kinivi repo (source models)
```

---

## 🙏 Credits

- **[Kinivi / hand-gesture-recognition-mediapipe](https://github.com/kinivi/hand-gesture-recognition-mediapipe)** — Pre-trained gesture models and normalization pipeline (Apache 2.0 License)
- **[Google MediaPipe](https://mediapipe.dev/)** — Real-time hand landmark detection
- **[React Three Fiber](https://r3f.docs.pmnd.rs/)** — Declarative Three.js for React
