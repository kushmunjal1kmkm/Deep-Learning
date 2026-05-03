from __future__ import annotations

from dataclasses import dataclass, field
from typing import List
from collections import deque

import numpy as np

from .schemas import FrameLandmarks

# MediaPipe landmark indices
WRIST       = 0
THUMB_TIP   = 4
INDEX_MCP   = 5
INDEX_TIP   = 8
MIDDLE_TIP  = 12
RING_TIP    = 16
PINKY_TIP   = 20
PALM_NODES  = [0, 5, 9, 13, 17]  # wrist + finger bases


@dataclass
class RuleBasedGestureModel:
    """
    Improved rule-based gesture recognizer using:
    - Pinch distance for grab detection
    - Finger curl ratio for fist/open hand
    - Palm velocity for move detection
    - Hand roll angle change for rotate detection
    - Thumb-index spread for scale detection

    Each feature is measured correctly so only one gesture fires at a time.
    """

    # Rolling vote buffer to stabilize predictions
    _vote_buffer: deque = field(default_factory=lambda: deque(maxlen=5))

    def predict(self, frames: List[FrameLandmarks]) -> tuple[str, float]:
        arr = np.array(
            [[[p.x, p.y, p.z] for p in f.points] for f in frames],
            dtype=np.float32,
        )
        # arr shape: [T, 21, 3]
        T = arr.shape[0]
        last = arr[-1]     # most recent frame
        prev = arr[0]      # oldest frame in window

        # ── Feature 1: Pinch distance (thumb tip ↔ index tip) ────────────
        # Range: ~0.02 (tight pinch) to ~0.20 (fingers spread)
        pinch_dist = float(np.linalg.norm(last[THUMB_TIP] - last[INDEX_TIP]))

        # ── Feature 2: Finger curl ratio ──────────────────────────────────
        # Compare each fingertip distance from wrist vs knuckle distance.
        # Low value = curled (fist), high = extended (open hand).
        wrist_pos = last[WRIST]
        fingertips = [THUMB_TIP, INDEX_TIP, MIDDLE_TIP, RING_TIP, PINKY_TIP]
        knuckles   = [2, 5, 9, 13, 17]
        tip_dists  = np.array([np.linalg.norm(last[i] - wrist_pos) for i in fingertips])
        knk_dists  = np.array([np.linalg.norm(last[i] - wrist_pos) for i in knuckles])
        # ratio > 1 → fingers extended; ratio < 1 → curled
        curl_ratios = tip_dists / (knk_dists + 1e-6)
        mean_curl   = float(curl_ratios.mean())  # ~0.7 fist, ~1.5 open hand
        fingers_open = int((curl_ratios[1:] > 1.1).sum())  # exclude thumb, count 4 fingers

        # ── Feature 3: Palm velocity ───────────────────────────────────────
        # Average wrist movement per frame across the window
        palm_traj = arr[:, WRIST, :2]  # x,y only
        if T > 1:
            frame_deltas = np.linalg.norm(np.diff(palm_traj, axis=0), axis=1)
            palm_velocity = float(frame_deltas.mean())
        else:
            palm_velocity = 0.0

        # ── Feature 4: Wrist roll angle (hand tilt around pointing axis) ───
        # Use vector from wrist→middle_mcp projected to screen plane
        mid_mcp = last[9]
        hand_vec_now  = last[mid_mcp[0].astype(int) if False else 9][:2] - last[WRIST][:2]
        hand_vec_prev = prev[9][:2] - prev[WRIST][:2]
        angle_now  = float(np.arctan2(hand_vec_now[1],  hand_vec_now[0]))
        angle_prev = float(np.arctan2(hand_vec_prev[1], hand_vec_prev[0]))
        angle_delta = abs(angle_now - angle_prev)
        # Handle wraparound
        if angle_delta > np.pi:
            angle_delta = abs(angle_delta - 2 * np.pi)

        # ── Feature 5: Thumb-index spread (for scale) ─────────────────────
        # Normalized by hand size (wrist-to-middle-mcp distance)
        hand_size = float(np.linalg.norm(last[9] - last[WRIST])) + 1e-6
        thumb_spread = float(np.linalg.norm(last[THUMB_TIP] - last[INDEX_TIP])) / hand_size

        # ── Decision tree (order matters — most specific first) ───────────

        # GRAB: tight pinch (thumb & index close), hand moving
        if pinch_dist < 0.07 and palm_velocity > 0.005:
            label = "grab"
            conf  = 0.75

        # ROTATE: hand is tilting significantly (angle change > ~15 deg)
        elif angle_delta > 0.25 and pinch_dist >= 0.07:
            label = "rotate"
            conf  = 0.72

        # SCALE: 3+ fingers open AND thumb spread wide (open-palm expand gesture)
        elif fingers_open >= 3 and thumb_spread > 1.2:
            label = "scale"
            conf  = 0.68

        # MOVE: palm moving significantly with open/neutral hand
        elif palm_velocity > 0.012 and pinch_dist >= 0.07:
            label = "move"
            conf  = 0.65

        # IDLE / resting
        else:
            label = "idle"
            conf  = 0.82

        # ── Majority vote for stability ────────────────────────────────────
        self._vote_buffer.append(label)
        counts = {}
        for v in self._vote_buffer:
            counts[v] = counts.get(v, 0) + 1
        voted = max(counts, key=counts.get)

        # Confidence decays slightly when vote is split
        agreement = counts[voted] / len(self._vote_buffer)
        final_conf = conf * (0.7 + 0.3 * agreement)

        return voted, round(final_conf, 3)
