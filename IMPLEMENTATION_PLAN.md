# Implementation Plan — StructoSense

## Problem Statement

Traditional 2D input devices are not natural for interacting with 3D environments.
This project replaces mouse-based control with temporal hand-motion understanding
and validates whether structural designs remain physically plausible.

## Project Title

To create and analyze 3D structures using hand gestures, and evaluate their
stability by observing stress and structural behavior.

## Technical Stack

- Hand tracking: MediaPipe Hands (CNN-based, runs in browser)
- Gesture recognition: Kinivi dual-model system (MLP + Temporal MLP via TensorFlow.js)
- Gesture training: LSTM sequence model (Keras/TensorFlow)
- 3D rendering: Three.js via React Three Fiber
- Physics analysis: Embedded structural engine (TypeScript, self-contained)
- State management: Zustand
- Build tool: Vite

## Pipeline

1. Webcam stream capture in browser
2. Hand landmark extraction via MediaPipe (21 keypoints × 3D)
3. Static gesture classification via keypoint MLP (Open/Close/Pointer)
4. Motion trajectory classification via point-history MLP (Stop/CW/CCW/Move)
5. Gesture-to-action mapping (Grab, Release, Rotate, Scale)
6. 3D structural model interaction
7. Embedded physics validation (stability, stress, slenderness, buckling)
8. Side-by-side structural comparison with quantitative metrics

## Demo Script

1. Show real-time hand tracking in browser
2. Select a predefined structure (e.g., Wide-Base Column)
3. Use gestures to grab, rotate, and scale the structure
4. Run physics analysis — show stability and stress scores
5. Toggle stress heatmap visualization
6. Switch to Compare mode
7. Select Wide-Base Column vs Narrow-Base Tower
8. Run comparison — show winner, metrics, and insights
9. Demonstrate cantilever vs supported beam comparison

## Success Criteria

- Gesture recognition works in real-time with acceptable latency
- Physics analysis correctly identifies stable vs unstable structures
- Stress heatmap visually highlights high-risk structural elements
- Comparison mode produces meaningful structural insights
