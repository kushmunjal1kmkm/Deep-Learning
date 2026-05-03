# Complete Project Explanation — From Zero Understanding

> Read this file from top to bottom. After reading, you will understand EVERYTHING.

---

## PART 1: HOW THE DATASET WAS CREATED (The .npy files)

### "My friend says he created this data, not downloaded from Kaggle — how?"

Your friend literally **sat in front of his webcam** and performed hand gestures. The script `ml/collect_data.py` recorded his hand movements.

### Step-by-Step: How Each .npy File Was Born

```
Step 1: Friend runs: python collect_data.py
Step 2: His webcam opens, shows his hand
Step 3: MediaPipe detects 21 points on his hand (fingertips, knuckles, wrist)
Step 4: He presses "0" on keyboard → starts recording "grab" gesture
Step 5: He makes a FIST with his hand (the grab gesture)
Step 6: For 30 consecutive frames (~1 second), the script records:
        - Frame 1: [x1,y1,z1, x2,y2,z2, ... x21,y21,z21] = 63 numbers
        - Frame 2: same structure
        - ... (30 frames total)
Step 7: These 30 × 63 numbers are saved as: dataset/grab/sample_001.npy
Step 8: He repeats → sample_002.npy, sample_003.npy, ...
```

### What is a .npy file?

NumPy's binary format. Each file = matrix of shape **(30, 63)**: 30 video frames × 63 features (21 landmarks × 3 coords each).

### The Normalization

```python
# 1. Subtract wrist position → relative coordinates
rel_x = landmark.x - wrist.x
# 2. Divide by max → scale to -1 to +1
normalized = rel / max(abs(all_values))
```

### Your Dataset: 310 total samples

| Gesture | Samples | What he did |
|---------|:---:|---|
| grab | 148 | Made a fist |
| release | 40 | Opened palm flat |
| rotate | 42 | Pointed finger, drew circles |
| scale | 49 | Pointed finger, moved linearly |
| none | 31 | Random positions |

---

## PART 2: THE KINIVI MODEL

### What is "Kinivi"?

A [GitHub project](https://github.com/kinivi/hand-gesture-recognition-mediapipe) providing **two small pre-trained neural networks** for hand gesture recognition. Your project uses these pre-trained models.

### Model 1: Keypoint Classifier (`public/kinivi_models/keypoint/`)

Looks at hand shape in a SINGLE frame:

```
INPUT:  42 numbers (21 landmarks × [x,y])
  → Dense(20, ReLU)    [42×20 + 20 = 860 params]
  → Dense(10, ReLU)    [20×10 + 10 = 210 params]
  → Dense(3, Softmax)  [10×3 + 3 = 33 params]
OUTPUT: [Open, Close, Pointer]        Total: ~1,103 params
```

### Model 2: Point History Classifier (`public/kinivi_models/point_history/`)

Tracks index fingertip across last 16 frames:

```
INPUT:  32 numbers (16 frames × [x,y] of index fingertip)
  → Dense(24, ReLU)
  → Dense(10, ReLU)
  → Dense(4, Softmax)
OUTPUT: [Stop, Clockwise, CounterClockwise, Move]
```

### Files Inside Each Model Folder

| File | What It Is |
|------|-----------|
| `model.json` | Architecture: layer shapes, operations (MatMul, ReLU, Softmax), input/output dimensions |
| `group1-shard1of1.bin` | Actual weight numbers (~4.3 KB binary) |

In `model.json`: `"signature"→"inputs"` shows input shape (42 or 32), `"outputs"` shows output shape (3 or 4). The `"node"` array lists every computation operation.

The `_saved` folders are intermediate conversion artifacts — NOT used at runtime.

### How Both Models Combine → Final Gesture

```
If keypoint = "Close"   → GRAB
If keypoint = "Open"    → RELEASE
If keypoint = "Pointer" AND history = "CW/CCW" → ROTATE
If keypoint = "Pointer" AND history = "Move"   → SCALE
Otherwise → NONE
```

### How Were They Converted?

`ml/convert_kinivi.py` loaded original `.hdf5` files from the Kinivi repo → exported as TF SavedModel → converted to TF.js Graph Model → saved to `public/kinivi_models/`.

---

## PART 3: THE LSTM MODEL

### Architecture (`ml/train_lstm.py`)

```
INPUT: (30 frames × 63 features)
  → LSTM(64, return_sequences=True)
  → Dropout(0.2)
  → LSTM(128)
  → Dropout(0.2)
  → Dense(64, ReLU)
  → Dense(5, Softmax) → [grab, release, rotate, scale, none]
```

~140,000 parameters. Stored at `ml/gesture_model.h5` and `public/web_model/`.

### ⚠️ Which Model Runs in the App?

| Model | Runs? | Why |
|-------|:---:|----|
| **Kinivi** | ✅ YES | Loaded in `GestureModel.ts` |
| **LSTM** | ❌ NO | Backup only, not imported |

---

## PART 4: ALL FOLDERS EXPLAINED

### `ar-physics-app/public/`
```
kinivi_models/keypoint/          ← Model 1: hand pose (input:42→output:3)
kinivi_models/point_history/     ← Model 2: finger motion (input:32→output:4)
kinivi_models/keypoint_saved/    ← Conversion artifact (NOT used)
kinivi_models/point_history_saved/ ← Conversion artifact (NOT used)
web_model/                       ← LSTM model (backup, NOT used at runtime)
```

### `ml/`
```
collect_data.py        ← Records webcam → .npy files
train_lstm.py          ← Trains LSTM → gesture_model.h5
convert_kinivi.py      ← Converts Kinivi .hdf5 → TF.js
dataset/               ← 310 self-recorded samples (5 folders)
gesture_model.h5       ← Trained LSTM weights
```

---

## PART 5: PHYSICS ENGINE — Every Parameter

### Default Object Dimensions (hardcoded, you don't enter them)

| Shape | Dimensions | Volume (m³) | Base Area (m²) |
|-------|:---:|:---:|:---:|
| Cube | 2×2×2 m | 8.0 | 4.0 |
| Sphere | r=1.2 m | 7.24 | 4.52 |
| Cylinder | r=1, h=2.5 | 7.85 | 3.14 |
| Table | top 3×3, leg r=0.3 | 2.37 | **0.28** |
| Dumbbell | spheres r=0.8 | 2.52 | 2.01 |

### Material Values (from engineering reference tables)

| Material | ρ (kg/m³) | E (GPa) | σᵧ (MPa) |
|----------|:-:|:-:|:-:|
| Steel | 7,850 | 200 | 250 |
| Aluminum | 2,700 | 69 | 276 |
| Wood | 600 | 12 | 40 |
| Concrete | 2,400 | 30 | 30 |
| Plastic | 950 | 1.1 | 26 |

### 1. Slenderness (λ)

**Meaning:** How tall-and-thin the object is. Higher = more likely to buckle.

**Formula:** `λ = Height / √(Base Area)`

Cube: `2/√4 = 1.0` (stocky). Table: `2.2/√0.28 = 4.14` (tall on narrow leg).

### 2. COM Height

**Meaning:** Center of mass height above ground. Higher = easier to tip.

Cube = 1.0m, Table = 1.62m (heavy top pulls COM up).

### 3. Self-Weight Stress (σ self)

**Formula:** `σ = (ρ × V × g) / A ÷ 1,000,000` (result in MPa)

Steel Cube: `(7850 × 8 × 9.81) / 4 = 154,017 Pa = 0.154 MPa`

### 4. Applied Stress (σ applied)

**Formula:** `σ = Force / A ÷ 1,000,000`

100kN on Cube: `100,000 / 4 = 25,000 Pa = 0.025 MPa`

### 5. WHY IS STRESS ALWAYS 0–0.15 MPa AND STRESS/YIELD 0–3%?

Because the objects are **huge** (2m cubes). A 4 m² base area absorbs force easily:
- 500kN on 4m² = only 0.125 MPa vs Steel's 250 MPa yield = 0.05%

**To see higher stress:** Use **Table** (base = 0.28m²) with **Plastic** (σᵧ=26 MPa) + max force.

### 6. Safety Factor

**Formula:** `SF = Yield Strength / Total Stress`

SF > 1.5 = ✅ Safe. SF < 1.0 = ❌ Yield failure.

### 7. Buckling Risk

**Formula:** `Risk = min(1, λ²/100) × 100%`

Cube (λ=1): 1%. Table (λ=4.14): 17%.

### 8. Overturning Ratio

**Formula:** `Ratio = lateral_offset / (√base_area / 2)`

Only increases when you drag the object toward the platform edge.

### 9. Stability Score (composite)

```
Stability = 1.0
  − 0.25 × min(λ/8, 1)           ← slenderness penalty
  − 0.25 × min(overturn_ratio, 1) ← tipping penalty
  − 0.25 × min(COM_height/3, 1)   ← high COM penalty
  − 0.25 × buckling_risk          ← buckling penalty
```

Cube: `1 - 0.031 - 0 - 0.083 - 0.0025 = 0.883 → 88%`

### Effect of Increasing Force

| Parameter | When Force ↑ |
|-----------|:---:|
| Applied Stress | ↑ Linearly |
| Total Stress | ↑ |
| Stress/Yield | ↑ |
| Safety Factor | ↓ |
| Visual Deformation | ↑ (object squishes) |
| Color | Shifts to RED |
| Stability, Buckling, Slenderness, COM | **No change** (geometric) |

---

## PART 6: WHAT TO WRITE IN YOUR REPORT

### For Kinivi (test yourself, count correct detections):

Test each gesture 20 times, record accuracy. Report per-class accuracy table.

### For LSTM (add this code after `model.fit()` in `train_lstm.py`):

```python
from sklearn.metrics import classification_report, confusion_matrix
y_pred = model.predict(X_test)
y_pred_classes = np.argmax(y_pred, axis=1)
y_true_classes = np.argmax(y_test, axis=1)
print(classification_report(y_true_classes, y_pred_classes, target_names=ACTIONS))
print(confusion_matrix(y_true_classes, y_pred_classes))
```

This gives you: **Accuracy, Precision, Recall, F1-Score, Confusion Matrix**.

### For training curves, add:

```python
import matplotlib.pyplot as plt
plt.plot(history.history['accuracy'], label='Train')
plt.plot(history.history['val_accuracy'], label='Val')
plt.legend(); plt.savefig('accuracy_curve.png')
```

### Report Structure

1. Dataset: 310 self-recorded samples, 5 classes
2. Architecture: LSTM(64)→LSTM(128)→Dense(64)→Dense(5)
3. Training: 50 epochs, batch=16, Adam, categorical_crossentropy
4. Results: Accuracy curves, confusion matrix, F1-scores
5. Physics: Formulas, material table, example calculations
6. Screenshots of app with different configurations
