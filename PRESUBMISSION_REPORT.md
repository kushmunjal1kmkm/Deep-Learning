# GESTURE-CONTROLLED AR STRUCTURAL PHYSICS SIMULATION USING LSTM

**Pre-Submission Technical Report — IEEE Format**

**Manthan Gohil (230XXX)**

Project Type: Application / Prototype | Dataset: Self-Recorded Hand Gesture Landmarks

---

## ABSTRACT

This paper presents a real-time Augmented Reality (AR) structural physics simulation controlled through hand gestures. The system addresses the challenge of creating an intuitive, touchless interface for interacting with 3D structural objects — selecting, moving, rotating, and scaling them using natural hand movements captured via a webcam. In the first stage, Google MediaPipe extracts 21 three-dimensional hand landmarks at 30 FPS from a live video feed. A two-layer LSTM network classifies temporal sequences of these landmarks into five gesture categories (Grab, Release, Rotate, Scale, None) with a validation accuracy of 83.87%. In the second stage, the recognized gestures drive interaction with 3D objects rendered using React Three Fiber, while a real-time physics engine computes structural metrics — weight, compressive stress (σ = F/A), material deformation (ε = σ/E via Hooke's Law), and stability — for five different engineering materials. The system runs entirely in the browser using TensorFlow.js, requiring no backend server or GPU, achieving interactive frame rates above 30 FPS.

---

## 1. PROBLEM STATEMENT

Traditional structural engineering education relies on static textbook diagrams and expensive physical models to demonstrate how forces affect different materials. Students cannot intuitively explore concepts like stress, deformation, or structural stability without specialized laboratory equipment.

This project proposes a fully browser-based, gesture-controlled AR simulation that allows users to interact with 3D structural objects using natural hand movements, while the system provides real-time physics analysis. Three core technical challenges are addressed: (1) accurate real-time hand gesture classification from webcam input, (2) real-time structural physics computation for multiple material types, and (3) seamless integration of both systems in a responsive web application.

**Research Question:** How can an LSTM-based gesture recognition model be combined with a real-time physics engine to create an interactive AR simulation for structural analysis — running entirely in a web browser without server-side computation?

- **Real-World Relevance:** Enables hands-free interaction for AR/VR educational tools, accessible via any device with a webcam and modern browser.
- **Task Type:** Multi-class temporal sequence classification (5 gesture classes) + real-time physics simulation with 5 material types.

---

## 2. DATASET INFORMATION

| Attribute | Details |
|-----------|---------|
| Dataset Name | Hand Gesture Landmark Sequences |
| Source | Self-recorded using webcam + MediaPipe |
| Recording Method | `collect_data.py` script with MediaPipe Hand Landmarker |
| Total Samples | 310 sequences across 5 gesture classes |
| Sequence Length | 30 frames per sample (~1 second of video) |
| Feature Dimension | 63 features per frame (21 landmarks × 3 coordinates) |
| Data Format | NumPy `.npy` arrays, shape (30, 63) per sample |
| Normalization | Wrist-relative coordinates, max-normalized to [-1, 1] |

**Class Distribution:**

| Gesture | Samples | Description |
|---------|:-------:|-------------|
| Grab | 148 | Closed fist — used to pick up and move objects |
| Release | 40 | Open palm — releases the held object |
| Rotate | 42 | Index finger tracing circular motion |
| Scale | 49 | Index finger moving linearly |
| None | 31 | Neutral / no intentional gesture |

**Class Imbalance:** The dataset is moderately imbalanced — "Grab" dominates at 47.7% of all samples, while "None" accounts for only 10%. This imbalance is reflected in the per-class recall scores, with the minority class ("None") achieving lower recall.

**Preprocessing:** Each frame's 21 MediaPipe landmarks (x, y, z) are normalized relative to the wrist landmark (landmark index 0), then max-normalized to the range [-1, 1]. This ensures scale, position, and distance invariance — the model learns gesture shapes regardless of hand size or distance from the camera.

---

## 3. METHODOLOGY / APPROACH

### 3.1 System Architecture Flowchart

```
┌─────────────────────────────────────────────────────────┐
│              End-to-End System Pipeline                  │
└─────────────────────────────────────────────────────────┘

        ┌──────────────────────────┐
        │   Live Webcam Feed       │
        │   Stage 1: Data Input    │
        └──────────┬───────────────┘
                   ▼
        ┌──────────────────────────┐
        │  MediaPipe Hand Landmarker│
        │  21 Landmarks × 3 Coords │
        │  Stage 2: Feature Extract │
        └──────────┬───────────────┘
                   ▼
        ┌──────────────────────────┐
        │  Wrist-Relative Normal.  │
        │  Max-Normalize to [-1,1] │
        │  Stage 3: Preprocessing  │
        └──────────┬───────────────┘
                   ▼
        ┌──────────────────────────┐
        │  LSTM Gesture Classifier │
        │  Input: (30, 63)         │
        │  Output: 5 classes       │
        │  Stage 4: Classification │
        └──────────┬───────────────┘
                   ▼
        ┌──────────────────────────┐
        │  3D Object Interaction   │
        │  React Three Fiber + AR  │
        │  Stage 5: Rendering      │
        └──────────┬───────────────┘
                   ▼
        ┌──────────────────────────┐
        │  Physics Engine          │
        │  σ=F/A, ε=σ/E, W=ρVg   │
        │  Stage 6: Simulation     │
        └──────────────────────────┘
```

### 3.2 Model Architecture

- **LSTM Network (~140K params) — Primary Gesture Classifier:**
  - Layer 1: LSTM (64 units, `return_sequences=True`) — captures short-term temporal patterns across the 30-frame input sequence.
  - Dropout (20%) — regularization to prevent overfitting on the small dataset.
  - Layer 2: LSTM (128 units) — captures longer-range dependencies and outputs a single 128-dim context vector.
  - Dropout (20%)
  - Dense (64 units, ReLU activation) — non-linear feature transformation.
  - Dense (5 units, Softmax activation) — outputs probability distribution over 5 gesture classes.

- **Physics Engine — Real-Time Structural Analysis:**
  - Weight: W = ρ × V × g (Newton's Second Law)
  - Compressive Stress: σ = F / A (Force per unit area)
  - Deformation: ε = σ / E (Hooke's Law — strain proportional to stress)
  - Stability: Composite score from height-to-base ratio, center of gravity, and position

### 3.3 Tools & Frameworks

| Tool / Library | Purpose |
|----------------|---------|
| Python 3 / TensorFlow 2.x | Model definition, training, evaluation |
| Kaggle (Free GPU) | Cloud-based model training environment |
| MediaPipe Tasks Vision | Real-time 21-point hand landmark detection |
| TensorFlow.js | Browser-based model inference (no server needed) |
| React 19 + Vite | Frontend application framework |
| React Three Fiber (R3F) | 3D rendering engine (Three.js wrapper) |
| Zustand | Lightweight global state management |
| scikit-learn | Classification report, confusion matrix |

---

## 4. PROGRESS SO FAR

### 4.1 Work Completed

- Full data collection pipeline (`collect_data.py`) implemented — 310 gesture sequences recorded via webcam using MediaPipe Hand Landmarker API.
- LSTM model architecture designed, trained for 50 epochs on Kaggle, achieving 93.88% training accuracy and 83.87% validation accuracy.
- Model converted from Keras `.h5` format to TensorFlow.js Graph Model format for browser deployment.
- Complete AR application built with React Three Fiber — 5 interactive 3D shapes (Cube, Sphere, Cylinder, Table, Dumbbell) with gesture-driven manipulation.
- Real-time physics engine computing Weight, Stress, Deformation, and Stability for 5 materials (Steel, Aluminum, Wood, Concrete, Plastic).
- Polished UI with material selector, force slider (0–500 kN), animated progress bars, and SAFE/WARNING/DANGER status indicators.

### 4.2 Implementation Screenshots

*(Include screenshots of: the AR app running with physics panel visible, the Kaggle training output, the accuracy curve plot)*

### 4.3 Challenges Faced

- **Class imbalance** (47.7% Grab vs 10% None) — "None" class achieved only 40% recall due to insufficient training samples. Weighted cross-entropy or oversampling could improve this.
- **Validation loss oscillation** — val_loss fluctuated between 0.43–1.14 during later epochs, indicating slight overfitting on the small dataset (only 31 test samples). Early stopping or data augmentation would help.
- **TensorFlow.js conversion** — required monkey-patching NumPy and TF 2.16+ compatibility modules due to version mismatches between `tensorflowjs` converter and modern TensorFlow.

---

## 5. RESULTS / OBSERVATIONS

### 5.1 LSTM Gesture Classification Results

| Gesture | Precision | Recall | F1-Score | Support |
|---------|:---------:|:------:|:--------:|:-------:|
| Grab | 0.80 | 1.00 | 0.89 | 16 |
| Release | 1.00 | 0.67 | 0.80 | 6 |
| Rotate | 0.50 | 1.00 | 0.67 | 1 |
| Scale | 1.00 | 1.00 | 1.00 | 3 |
| None | 1.00 | 0.40 | 0.57 | 5 |
| **Macro Avg** | **0.86** | **0.81** | **0.79** | **31** |
| **Weighted Avg** | **0.88** | **0.84** | **0.82** | **31** |

**Overall Validation Accuracy: 83.87%** | Training Accuracy (Epoch 50): 93.88%

**Key Observations:**
- **Grab** achieves perfect recall (1.00) since it has the most training samples (148), confirming that LSTM effectively learns the temporal signature of a closing fist.
- **Scale** achieves perfect precision and recall (1.00) despite having only 3 test samples — the linear finger motion is a distinctive temporal pattern.
- **None** suffers from low recall (0.40) due to class imbalance — with only 31 training samples, the model struggles to generalize the "absence of gesture" concept.
- The gap between training accuracy (93.88%) and validation accuracy (83.87%) suggests mild overfitting, addressable through data augmentation or collecting more samples for minority classes.

### 5.2 Physics Engine Validation

| Material | Density (kg/m³) | Stiffness E (GPa) | Yield Limit (MPa) |
|----------|:---:|:---:|:---:|
| Steel | 7,850 | 200 | 250 |
| Aluminum | 2,700 | 69 | 276 |
| Wood | 600 | 12 | 40 |
| Concrete | 2,400 | 30 | 30 |
| Plastic | 950 | 1.1 | 26 |

Physics computations verified against textbook values: a 2m Steel cube (V=8 m³) produces W = 616 kN weight, σ = 0.154 MPa self-weight stress, and ε = 0.000077% deformation — consistent with expected structural behavior.

---

## 6. FUTURE PLAN

- **Data Augmentation:** Apply temporal jitter, Gaussian noise injection, and time-warping to synthetically increase minority class samples (Release, Rotate, None).
- **Hyperparameter Tuning:** Experiment with sequence length (15 vs 30 vs 60 frames), dropout rate, and learning rate scheduling guided by validation F1-score.
- **Custom Object Dimensions:** Allow users to input custom height, width, and radius values instead of using hardcoded defaults.
- **Deploy as Progressive Web App (PWA):** Package the application for offline use on tablets and mobile devices for classroom demonstrations.

---

## REFERENCES

[1] F. Zhang et al., "MediaPipe Hands: On-device Real-time Hand Tracking," CVPR Workshop, 2020.

[2] S. Hochreiter and J. Schmidhuber, "Long Short-Term Memory," Neural Computation, vol. 9, no. 8, 1997.

[3] R. Hooke, "De Potentia Restitutiva (On the Restoring Force)," 1678 — foundation of Hooke's Law: ε = σ/E.

[4] A. Smilkov et al., "TensorFlow.js: Machine Learning for the Web and Beyond," SysML Conference, 2019.

[5] P. Cignoni et al., "MeshLab: an Open-Source Mesh Processing Tool," Eurographics, 2008.
