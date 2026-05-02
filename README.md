# StructoSense — Gesture-Based 3D Structural Analysis

**Title**: To create and analyze 3D structures using hand gestures, and evaluate their stability by observing stress and structural behavior.

## Overview

The system enables gesture-based prototyping of structures and analyzes their stability by simulating or observing stress distribution. By comparing stable and unstable designs (e.g., larger vs. smaller base), it highlights structural fragility. Inspired by existing tools, this approach adds intuitive hand-gesture control for real-time interaction and validation.

## Demo Application

Build two physical models (e.g., wide-base vs. narrow-base or cantilever structures) and demonstrate their stability. Use gesture-based interaction to visualize and compare stress or stability differences.

### Predefined Structures

| Structure | Category | Description |
|---|---|---|
| Wide-Base Column | ✅ Stable | Broad foundation, proportional column, low CG |
| Narrow-Base Tower | ❌ Unstable | Tiny base, tall slender column, heavy top |
| Cantilever Beam | ❌ Unstable | Beam fixed at one end, high bending stress |
| Supported Beam | ✅ Stable | Beam on two columns, distributed load |

## Deep Learning Pipeline

### 1. Hand Landmark Detection (MediaPipe CNN)

- **Model**: MediaPipe Hand Landmarker (7.8MB pre-trained CNN)
- **Output**: 21 3D keypoints (x, y, z) per hand at 30fps
- **Concepts**: CNN, transfer learning, real-time regression inference

### 2. Keypoint Classification (MLP)

- **Architecture**: `Input(42) → Dense(20, ReLU) → Dropout → Dense(10, ReLU) → Dropout → Dense(3, Softmax)`
- **Classes**: Open, Close, Pointer
- **Framework**: TensorFlow.js (converted from Keras via `convert_kinivi.py`)

### 3. Point History Classification (Temporal MLP)

- **Architecture**: `Input(32) → Dense(20, ReLU) → Dropout → Dense(10, ReLU) → Dropout → Dense(4, Softmax)`
- **Classes**: Stop, Clockwise, CounterClockwise, Move
- **Input**: Sliding window of 16 fingertip positions (temporal motion pattern)

### 4. LSTM Gesture Sequence Model (Training Pipeline)

- **Architecture**: `LSTM(64) → Dropout → LSTM(128) → Dropout → Dense(64, ReLU) → Dense(5, Softmax)`
- **Input**: 30 frames × 63 features (21 landmarks × 3 coords)
- **Training script**: `ml/train_lstm.py`

### 5. Embedded Physics Engine

- Self-contained structural analysis in the browser (no backend needed)
- Computes: stability score, stress risk, slenderness ratio, buckling risk, overturning moment
- Supports single-structure validation and side-by-side comparison

## How to Run

### Quick Start (one command)

```bash
cd ar-physics-app
npm install
npm run dev
```

Open `http://localhost:5173` and allow camera access.

### ML Training (optional)

```bash
cd ml
pip install -r requirements.txt
python collect_data.py      # Collect gesture data from webcam
python train_lstm.py         # Train LSTM model
python convert_kinivi.py     # Convert models for browser
```

## Folder Structure

```
ar-physics-app/        ← Main application (React + Three.js + TF.js)
  src/
    components/
      HandTracker.tsx   ← MediaPipe hand tracking
      Experience.tsx    ← Three.js 3D scene
      StructureScene.tsx ← Structural model rendering
    lib/
      GestureModel.ts   ← Kinivi dual-model gesture inference (DL)
      PhysicsEngine.ts  ← Embedded structural physics analysis
      structures.ts     ← Predefined structural models
    store.ts            ← Application state (Zustand)
    App.tsx             ← Main UI and HUD overlay
ml/                     ← Model training scripts
  collect_data.py       ← Gesture data collection
  train_lstm.py         ← LSTM model training
  convert_kinivi.py     ← Model conversion for browser
```

## Gesture Controls

| Gesture | Action |
|---|---|
| ✊ Fist | Grab & Move structure |
| 🖐️ Open Palm | Release |
| ☝️ Point + Circle | Rotate |
| ☝️ Point + Swipe | Scale |

## Evaluation Metrics

- Gesture classification: accuracy, F1 score, confusion matrix
- Interaction latency: camera-to-action delay (ms)
- Physics analysis: correlation with expected stability outcomes for test structures
