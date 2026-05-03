# 🧠 Gesture-Controlled 3D Structural Simulation — Complete Project Deep Dive

> **Last Updated:** May 2, 2026  
> This document explains everything about the project: what was planned, what was built, how it works, which files matter, and the physics/AI logic in detail.

---

## 📑 Table of Contents

1. [Project Overview](#1-project-overview)
2. [Original Prompt vs What Was Built](#2-original-prompt-vs-what-was-built)
3. [Project Architecture](#3-project-architecture)
4. [Folder & File Guide (What's Used, What's Not)](#4-folder--file-guide)
5. [The Two Frontend Apps Explained](#5-the-two-frontend-apps)
6. [Backend — Physics Engine Deep Dive](#6-backend-physics-engine)
7. [ML Pipeline — Gesture Recognition](#7-ml-pipeline)
8. [AI Model Architectures](#8-ai-model-architectures)
9. [Physics Formulas Explained](#9-physics-formulas-explained)
10. [Data Flow — End to End](#10-data-flow)
11. [How to Run Everything](#11-how-to-run)
12. [Key Differences from dl_prompt1.md](#12-key-differences-summary)

---

## 1. Project Overview

**Project Name:** Gesture-Controlled AI Structural Simulation Sandbox (a.k.a. "StructoSense" / "PhysiOpt AR")

**One-Line Summary:**  
A web app where you use your **hand gestures via webcam** to grab, move, rotate, and scale 3D objects, while the system provides **real-time structural stability analysis** (is this structure going to fall over? Is it under too much stress?).

### Core Pipeline

```
Camera → MediaPipe Hand Tracking → AI Gesture Classification → 3D Scene Manipulation → Physics Validation Feedback
```

### What Makes This Project Special (Deep Learning Angle)

- **Hand landmark extraction** using MediaPipe (21 3D keypoints per hand)
- **Gesture classification** using trained neural networks (LSTM or MLP)
- **Structural physics heuristics** that approximate real engineering analysis
- **Real-time browser-based inference** using TensorFlow.js

---

## 2. Original Prompt vs What Was Built

### What `dl_prompt1.md` Asked For

| Feature | Prompt Requirement | Status |
|---------|-------------------|--------|
| **Framework** | Next.js + TypeScript + Tailwind + shadcn/ui | ❌ Changed → Vite + React (JSX/TSX) + vanilla CSS |
| **3D Engine** | React Three Fiber + Drei | ⚠️ Partially — `ar-physics-app` uses R3F+Drei; `frontend` uses raw Three.js |
| **Animations** | GSAP + Framer Motion | ⚠️ Partial — `ar-physics-app` uses Framer Motion; no GSAP anywhere |
| **Hand Tracking** | MediaPipe Tasks Vision | ✅ Done in both apps |
| **Gesture Model** | Custom MLP (Dense 128→64→32→Softmax) on 63 features | ❌ Changed → Kinivi's pre-trained MLP (42 input features) + custom LSTM (63 features) |
| **Strength Model** | Custom MLP (28 features → score [-10,10]) | ❌ Changed → Heuristic physics engine on backend (no trained model) |
| **Score Range** | -10 to +10 | ❌ Changed → 0.0 to 1.0 (stability) and 0.0 to 1.0 (stress risk) |
| **Block Types** | Cube, Sphere, Cylinder | ✅ Done + added Table, Dumbbell in ar-physics-app |
| **Material System** | Steel, Wood, Plastic, Aluminum, Concrete with density/modulus/yield | ❌ Not implemented — only `material_density` as a single float |
| **Feature Extraction** | 28 computed features (COM, height, symmetry, etc.) | ⚠️ Partial — backend computes ~8 features (slenderness, COM height, overturning moment, axial stress, base area, buckling risk) |
| **AI Pipeline** | Extract features → Run model → Score → Update UI | ⚠️ Changed → Backend heuristic rules instead of trained model |
| **Physics Engine** | Rapier/Cannon.js (bonus) | ❌ Not used — custom gravity/stability in Objects.tsx |
| **Backend** | Next.js API routes or FastAPI | ✅ FastAPI (used by `frontend` app; `ar-physics-app` is fully client-side) |
| **Project Structure** | Monorepo with `apps/web`, `apps/ai`, `models/` | ❌ Changed → flat structure: `backend/`, `frontend/`, `ml/`, `ar-physics-app/` |
| **Structure Comparison** | Not mentioned | ✅ Added — compare two structures side-by-side |

### Summary of Changes

> [!IMPORTANT]
> The project **deviated significantly** from the original prompt. Instead of building a single Next.js app with trained ML models for both gestures and structural strength, the team built:
> 1. **Two separate frontend apps** (one simpler, one advanced)
> 2. A **heuristic physics engine** instead of a trained strength prediction model
> 3. Used **pre-trained Kinivi models** instead of training the MLP described in the prompt
> 4. Used **Vite + React** instead of Next.js

---

## 3. Project Architecture

```mermaid
graph TB
    subgraph "User"
        CAM[Webcam Camera]
    end

    subgraph "Frontend App (frontend/)"
        MP1[MediaPipe Hand Landmarker]
        TJS[Three.js Scene]
        UI1[React UI - Sidebar]
    end

    subgraph "AR Physics App (ar-physics-app/)"
        MP2[MediaPipe Hand Landmarker]
        TFJS[TensorFlow.js Models]
        R3F[React Three Fiber Scene]
        UI2[HUD Overlay]
        ZS[Zustand Store]
    end

    subgraph "Backend (FastAPI)"
        GR[Rule-Based Gesture Recognizer]
        PE[Physics Heuristic Engine]
        CE[Comparison Engine]
    end

    subgraph "ML Training (Python)"
        CD[collect_data.py]
        TL[train_lstm.py]
        CK[convert_kinivi.py]
    end

    CAM --> MP1 --> |landmarks| GR
    GR --> |action| TJS
    TJS --> |objects| PE
    PE --> |scores| UI1

    CAM --> MP2 --> |landmarks| TFJS
    TFJS --> |gesture| ZS --> R3F
    ZS --> UI2

    CD --> |dataset| TL --> |.h5 model| CK --> |TF.js models| TFJS
```

### There Are TWO Separate Apps!

| | `frontend/` | `ar-physics-app/` |
|---|---|---|
| **Purpose** | MVP with backend integration | Advanced standalone AR app |
| **Tech** | Vite + React (JSX) + raw Three.js | Vite + React (TSX) + R3F + Drei + Zustand |
| **Gesture AI** | Sends landmarks to FastAPI backend (rule-based) | Runs Kinivi TF.js models in-browser |
| **Physics** | Calls FastAPI `/physics/validate` endpoint | Simple client-side gravity + stability check |
| **Language** | JavaScript | TypeScript |
| **Needs Backend?** | ✅ Yes | ❌ No (fully client-side) |

---

## 4. Folder & File Guide

### Root Level

```
Deep-Learning/
├── backend/          ← FastAPI server (ACTIVE - used by frontend/)
├── frontend/         ← MVP frontend app (ACTIVE)
├── ar-physics-app/   ← Advanced AR app (ACTIVE - standalone)
├── ml/               ← ML training scripts (ACTIVE for training)
├── README.md         ← Project overview
├── IMPLEMENTATION_PLAN.md ← Academic milestone plan
└── .gitignore
```

### `backend/` — FastAPI Physics Server

| File | Used? | Purpose |
|------|-------|---------|
| `app/main.py` | ✅ Active | FastAPI app with 3 endpoints: `/health`, `/predict-action`, `/physics/validate`, `/physics/compare` |
| `app/schemas.py` | ✅ Active | Pydantic models for request/response validation |
| `app/gesture_model.py` | ✅ Active | **Rule-based** gesture classifier (NOT a neural network!) — uses pinch distance, finger curl, palm velocity, wrist roll, thumb spread |
| `app/physics.py` | ✅ Active | Structural analysis engine with real engineering formulas |
| `requirements.txt` | ✅ Active | fastapi, uvicorn, pydantic, numpy |

### `frontend/` — MVP Frontend

| File | Used? | Purpose |
|------|-------|---------|
| `src/App.jsx` | ✅ Active | **THE main file** — contains ALL logic: Three.js scene, MediaPipe tracking, gesture prediction, structure templates, physics UI |
| `src/App.css` | ✅ Active | Dark theme styling with glassmorphism |
| `src/main.jsx` | ✅ Active | React entry point |
| `index.html` | ✅ Active | HTML shell |
| `package.json` | ✅ Active | Dependencies: react, three, @mediapipe/tasks-vision |
| `vite.config.js` | ✅ Active | Dev server on port 5500 |

### `ar-physics-app/` — Advanced AR Frontend

| File | Used? | Purpose |
|------|-------|---------|
| `src/App.tsx` | ✅ Active | Main layout: HUD overlay, gesture indicator, shape selector, physics diagnostics panel |
| `src/store.ts` | ✅ Active | Zustand global state (gesture, hand position, physics data) |
| `src/components/HandTracker.tsx` | ✅ Active | MediaPipe initialization + Kinivi model inference loop |
| `src/components/Experience.tsx` | ✅ Active | R3F Canvas setup: camera, lights, platform, shadows |
| `src/components/Objects.tsx` | ✅ Active | 3D object logic: gesture-driven movement, gravity, stress deformation, color feedback |
| `src/lib/GestureModel.ts` | ✅ Active | **Kinivi dual-model inference engine** — preprocesses landmarks, runs two TF.js models, combines results |
| `src/index.css` | ✅ Active | HUD/overlay styling |
| `src/App.css` | ⚠️ Leftover | Vite template boilerplate CSS — **NOT used** in actual app |
| `public/kinivi_models/` | ✅ Active | Converted TF.js models (keypoint + point_history) |
| `public/web_model/` | ⚠️ Backup | Custom LSTM model (not used by default — Kinivi models are preferred) |

### `ml/` — Machine Learning Pipeline

| File | Used? | Purpose |
|------|-------|---------|
| `collect_data.py` | ✅ Active | Webcam-based data collection tool. Records 30-frame sequences of hand landmarks. Saves as `.npy` files. |
| `train_lstm.py` | ✅ Active | Trains 2-layer LSTM on collected sequences. Outputs `gesture_model.h5`. |
| `convert_to_saved_model.py` | ✅ Active | Converts `.h5` → TensorFlow SavedModel format |
| `convert_kinivi.py` | ✅ Active | Converts Kinivi repo's `.hdf5` models → TF.js graph models |
| `gesture_model.h5` | ✅ Artifact | Trained LSTM weights (~1.7MB) |
| `hand_landmarker.task` | ✅ Active | MediaPipe model file for Python data collection |
| `requirements.txt` | ✅ Active | opencv, mediapipe, tensorflow, tensorflowjs, scikit-learn |
| `dataset/` | ✅ Active | Collected samples: grab(148), release(40), rotate(42), scale(49), none(31) = **310 total** |
| `saved_model_dir/` | ✅ Artifact | Exported SavedModel (from convert_to_saved_model.py) |
| `hand-gesture-recognition-mediapipe/` | ⚠️ Empty | Kinivi repo clone (source for pre-trained models) — currently empty |

> [!WARNING]
> `ar-physics-app/src/App.css` is **leftover Vite boilerplate** and not used. It can be safely deleted.

---

## 5. The Two Frontend Apps

### App 1: `frontend/` — "StructoSense" MVP

**How it works:**

1. User clicks "Start Camera" → webcam activates
2. MediaPipe extracts 21 hand landmarks every frame
3. Every 250ms, landmarks are sent to FastAPI backend (`POST /predict-action`)
4. Backend's **rule-based** classifier returns: `grab`, `move`, `rotate`, `scale`, or `idle`
5. Frontend applies the gesture to the selected 3D structure
6. User can load predefined structures (Wide Column, Narrow Column, Cantilever, Supported Beam)
7. User clicks "Analyze" → sends object data to `POST /physics/validate`
8. Backend returns stability score, stress risk, warnings, suggestions
9. User can compare two structures side-by-side via `POST /physics/compare`

**Key features:**
- Predefined structural templates (4 types)
- Stress heatmap visualization (green→yellow→red)
- Structure comparison with winner determination
- Activity log panel

### App 2: `ar-physics-app/` — "PhysiOpt AR"

**How it works:**

1. App immediately requests camera access on load
2. MediaPipe runs in WASM/GPU mode for fast tracking
3. Kinivi TF.js models run **entirely in-browser** (no backend needed!)
4. Two models work together:
   - **Model 1 (Keypoint):** Is the hand Open, Closed, or Pointing?
   - **Model 2 (Point History):** Is the finger moving in a circle, swiping, or still?
5. Combined result → Grab, Release, Rotate, Scale, or None
6. Object responds in real-time with physics-like behavior
7. Applied Force slider simulates external load → shows stress deformation

**Key features:**
- 5 shape types (Cube, Sphere, Cylinder, Table, Dumbbell)
- Real-time gravity simulation when released
- Stability check (falls if center of mass is off-platform)
- Stress deformation visualization (object squishes under force)
- No backend dependency

---

## 6. Backend Physics Engine

The backend (`backend/app/physics.py`) implements a **heuristic structural analysis engine**. It does NOT use a trained ML model — it uses engineering formulas.

### API Endpoints

| Endpoint | Method | Purpose |
|----------|--------|---------|
| `/health` | GET | Health check |
| `/predict-action` | POST | Gesture classification (rule-based) |
| `/physics/validate` | POST | Analyze a list of 3D objects for stability & stress |
| `/physics/compare` | POST | Compare two structural configurations |

### Input Format (Physics)

Each object is described as:
```json
{
  "object_type": "box",
  "scale": [2.5, 0.3, 2.5],
  "position": [0, 0.15, 0],
  "rotation_euler": [0, 0, 0],
  "material_density": 1.0
}
```

### Output Format

```json
{
  "stability_score": 0.85,
  "stress_risk_score": 0.12,
  "warnings": ["Object 2: High slenderness (6.2) — buckling risk."],
  "suggestions": ["Object 2: Widen base or add lateral bracing."]
}
```

---

## 7. ML Pipeline

### Step 1: Data Collection (`collect_data.py`)

- Opens webcam using OpenCV
- Uses MediaPipe Tasks API to extract 21 hand landmarks
- **Kinivi-style normalization:** subtract wrist position, divide by max absolute value
- Records 30 consecutive frames as one sequence sample
- Saves as `.npy` files in `dataset/{action}/sample_XXX.npy`
- 5 gesture classes: `grab`, `release`, `rotate`, `scale`, `none`

**Current dataset size:** 310 samples (grab:148, release:40, rotate:42, scale:49, none:31)

### Step 2: LSTM Training (`train_lstm.py`)

```
Input Shape: (30 frames, 63 features)  ← 21 landmarks × 3 coords per frame

LSTM(64, return_sequences=True)
  ↓
Dropout(0.2)
  ↓
LSTM(128)
  ↓
Dropout(0.2)
  ↓
Dense(64, ReLU)
  ↓
Dense(5, Softmax) → [grab, release, rotate, scale, none]
```

- Train/test split: 90/10
- 50 epochs, batch size 16
- Saves `gesture_model.h5`
- Auto-converts to TF.js format (`web_model/`)

### Step 3: Model Conversion

Two paths:
1. **Custom LSTM:** `gesture_model.h5` → `saved_model_dir/` → `web_model/` (TF.js)
2. **Kinivi Models:** `hand-gesture-recognition-mediapipe/*.hdf5` → `kinivi_models/` (TF.js)

### Which Models Are Actually Used?

| App | Model Used | Why |
|-----|-----------|-----|
| `frontend/` | **None** — backend uses rule-based classifier | Backend doesn't load any .h5 or TF.js model |
| `ar-physics-app/` | **Kinivi models** (keypoint + point_history) | Tiny, fast, pre-trained, work well |
| `ar-physics-app/` | Custom LSTM available as **backup** in `public/web_model/` | Not loaded by default |

---

## 8. AI Model Architectures

### A. Backend Rule-Based Classifier (gesture_model.py)

**Not a neural network!** It's a hand-crafted decision tree using 5 computed features:

| Feature | How It's Computed | What It Measures |
|---------|------------------|-----------------|
| Pinch distance | Euclidean distance: thumb tip ↔ index tip | How close thumb & index finger are |
| Finger curl ratio | Fingertip-to-wrist distance / knuckle-to-wrist distance | Are fingers extended (>1) or curled (<1)? |
| Palm velocity | Mean wrist movement per frame across window | Is the hand moving? |
| Wrist roll angle | `atan2` of wrist→middle-MCP vector change | Is the hand tilting/rotating? |
| Thumb-index spread | Thumb-index distance / hand size | How spread apart are thumb & index? |

**Decision Tree:**
```
IF pinch_dist < 0.07 AND palm_velocity > 0.005  → GRAB
ELIF angle_delta > 0.25 AND pinch_dist >= 0.07  → ROTATE
ELIF fingers_open >= 3 AND thumb_spread > 1.2   → SCALE
ELIF palm_velocity > 0.012 AND pinch_dist >= 0.07 → MOVE
ELSE → IDLE
```

Uses a **5-frame majority vote buffer** for stability.

### B. Kinivi Keypoint Classifier (used in ar-physics-app)

```
Input: 42 floats (21 landmarks × 2 coords [x,y])
  → Dropout → Dense(20, ReLU) → Dropout → Dense(10, ReLU) → Dense(3, Softmax)
Output: [Open, Close, Pointer]
```

### C. Kinivi Point History Classifier

```
Input: 32 floats (16 frames × 2 coords of index fingertip)
  → Dropout → Dense(24, ReLU) → Dropout → Dense(10, ReLU) → Dense(4, Softmax)
Output: [Stop, Clockwise, CounterClockwise, Move]
```

### D. Custom LSTM (trained via train_lstm.py)

```
Input: (30 frames, 63 features)
  → LSTM(64, return_sequences) → Dropout(0.2) → LSTM(128) → Dropout(0.2)
  → Dense(64, ReLU) → Dense(5, Softmax)
Output: [grab, release, rotate, scale, none]
```

---

## 9. Physics Formulas Explained

### Formula 1: Base Area

The footprint area that resists tipping.

| Shape | Formula |
|-------|---------|
| Box | `A = scale_x × scale_z` |
| Sphere | `A = π × r²` where `r = min(sx,sy,sz)/2` |
| Cylinder | `A = π × r²` where `r = max(sx,sz)/2` |

**Why it matters:** A wider base = more stable. Think of a pyramid vs a pencil standing on its tip.

### Formula 2: Height

Simply the vertical extent of the object (`scale_y` for box/cylinder, `min(scales)` for sphere).

### Formula 3: Slenderness Ratio

```
λ = height / √(base_area)
```

**Engineering meaning:** This is a classic structural metric. A tall, thin column has high slenderness → more likely to buckle (think of compressing a drinking straw vs a tree trunk).

- λ < 3: Stocky (safe)
- λ = 3–5: Moderate
- λ > 5: Slender (buckling risk!) → triggers warning

### Formula 4: Center of Mass Height

```
h_cg = position_y + height/2
```

**Why it matters:** Higher center of gravity = easier to tip over. A loaded truck with cargo on top is less stable than one with cargo near the ground.

### Formula 5: Overturning Moment Ratio

```
M_overturning = W × lateral_offset
M_restoring = W × half_base_width

ratio = M_overturning / M_restoring
```

Where:
- `W = density × volume × g` (weight)
- `lateral_offset = √(px² + pz²)` (how far off-center)
- `half_base_width = √(base_area) / 2`

**Engineering meaning:** If you push a block sideways, the overturning moment tries to tip it. The restoring moment (from its weight acting over the base) tries to keep it upright. When ratio > 1.0, the object **will** tip over.

### Formula 6: Axial Stress

```
σ = F / A = (density × volume × g) / base_area
```

**Engineering meaning:** Compressive stress from the object's own weight. Units are force/area (like Pascals). If this exceeds the material's yield strength, the material will deform or break.

### Formula 7: Euler Buckling Risk

```
buckling_risk = min(1.0, λ² / 100)
```

**Engineering meaning:** Euler's critical load for columns is inversely proportional to λ². This is a proxy: higher slenderness → quadratically higher buckling risk.

### Formula 8: Combined Stability Score

```
stability = clip(
    1.0
    - 0.30 × min(λ/10, 1.0)        ← slenderness penalty
    - 0.30 × overturning_ratio      ← tipping penalty
    - 0.20 × min(h_cg/5, 1.0)      ← high CG penalty
    - 0.20 × buckling_risk          ← buckling penalty
, 0.0, 1.0)
```

Each factor contributes weighted penalties. The weights (0.30, 0.30, 0.20, 0.20) sum to 1.0, ensuring the score stays in [0, 1].

### Formula 9: Stress Risk Score

```
stress_risk = clip(σ / 50, 0.0, 1.0)
```

Normalized so that σ = 50 units maps to 100% risk.

---

## 10. Data Flow

### Frontend App → Backend Flow

```
User shows hand to camera
  ↓
MediaPipe extracts 21 landmarks (x,y,z) per frame
  ↓
Buffer accumulates 8-24 frames (FRAME_WINDOW = 24)
  ↓
Every 250ms → POST /predict-action { frames: [...] }
  ↓
Backend rule-based classifier:
  • Compute pinch_dist, curl_ratio, palm_velocity, angle_delta, thumb_spread
  • Decision tree → label (grab/move/rotate/scale/idle)
  • 5-frame majority vote → final prediction
  ↓
Frontend applies gesture to 3D object (move position, rotate, scale)
  ↓
User clicks "Analyze" → POST /physics/validate { objects: [...] }
  ↓
Backend computes per-object: slenderness, COM height, overturning ratio,
  axial stress, buckling risk → stability_score, stress_risk_score
  ↓
UI shows bars, warnings, suggestions
```

### AR Physics App Flow (No Backend)

```
Camera auto-starts on page load
  ↓
MediaPipe WASM extracts landmarks every frame
  ↓
GestureModel.ts preprocesses:
  • Keypoint input: 21 landmarks → 42 floats (mirror X, relative to wrist, max-normalize)
  • Point history: 16-frame ring buffer of index fingertip position
  ↓
Two TF.js models execute:
  • Keypoint → Open / Close / Pointer
  • Point History → Stop / CW / CCW / Move
  ↓
Combined mapping:
  Close → Grab | Open → Release | Pointer+CW/CCW → Rotate | Pointer+Move → Scale
  ↓
Zustand store updates (gesture, handPosition, handRotation)
  ↓
Objects.tsx reads store in useFrame():
  • Grab → lerp object position to hand
  • Release → drop with gravity (velocity += 9.8 * delta)
  • Rotate → rotation.y += 3 * delta
  • Scale → targetScale = 1.6
  • If off-platform (dist > 1.5) → falls + tumbles
  • If force applied → stress = force / area → color shifts to red
```

---

## 11. How to Run

### Backend (Required for `frontend/` app only)

```bash
cd Deep-Learning/backend
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

### Frontend App (StructoSense)

```bash
cd Deep-Learning/frontend
npm install
npm run dev
# Opens at http://localhost:5500
```

### AR Physics App (PhysiOpt AR) — Standalone

```bash
cd Deep-Learning/ar-physics-app
npm install
npm run dev
# Opens at http://localhost:5173
```

### ML Training (Optional — only if retraining models)

```bash
cd Deep-Learning/ml
pip install -r requirements.txt

# Step 1: Collect data
python collect_data.py    # Press 0-4 to record gestures, q to quit

# Step 2: Train
python train_lstm.py      # Outputs gesture_model.h5 + web_model/

# Step 3: Convert Kinivi models (if you have the repo cloned)
python convert_kinivi.py  # Outputs to ar-physics-app/public/kinivi_models/
```

---

## 12. Key Differences Summary

| Aspect | `dl_prompt1.md` (Original) | What Was Actually Built |
|--------|---------------------------|------------------------|
| **Framework** | Next.js App Router + TypeScript + Tailwind | Vite + React (JSX & TSX) + vanilla CSS |
| **Gesture AI** | Single custom MLP (63→128→64→32→3) | 3 approaches: rule-based, Kinivi dual-MLP, custom LSTM |
| **Strength AI** | Trained MLP (28 features → score [-10,10]) | Heuristic formulas (no trained model) |
| **Score Range** | [-10, +10] | [0.0, 1.0] for stability; [0.0, 1.0] for stress |
| **Materials** | 5 materials with density, Young's modulus, yield strength | Single `material_density` float (default 1.0) |
| **Feature Count** | 28 features | ~8 features |
| **ONNX Runtime** | Preferred inference | Not used — TF.js instead |
| **Monorepo** | `apps/web`, `apps/ai`, `models/` | Flat: `backend/`, `frontend/`, `ar-physics-app/`, `ml/` |
| **shadcn/ui** | Required | Not used |
| **Physics Engine** | Rapier/Cannon.js (bonus) | Custom gravity in Objects.tsx |
| **Gestures** | GRAB, OPEN, POINT | grab, release, rotate, scale, move, idle (expanded set) |
| **Deployment** | Single app | Two separate frontend apps |

### Why These Changes Were Made

1. **Next.js → Vite:** Simpler setup, faster dev server, no SSR complexity needed for a client-side-heavy app
2. **Trained strength model → Heuristics:** Engineering formulas are deterministic, explainable, and don't need training data for structural analysis
3. **Single MLP → Kinivi dual-model:** Pre-trained models with proven accuracy; the dual-model approach (static pose + motion history) is more sophisticated than a single MLP
4. **Two apps:** Iterative development — `frontend/` was the MVP, `ar-physics-app/` was the refined version with better architecture

> [!TIP]
> The `ar-physics-app/` is the more polished and architecturally sound version. If you need to present one app, use this one. The `frontend/` app is useful for demonstrating backend integration and structural comparison features.
