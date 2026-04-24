import * as tf from '@tensorflow/tfjs';
import type { GraphModel } from '@tensorflow/tfjs';

// ─── Labels (matching Kinivi repo) ───────────────────────────────────────────
// Keypoint model: 3 classes (the 4th "OK" in label file was never trained)
const KP_LABELS = ['Open', 'Close', 'Pointer'] as const;
// Point history: 4 classes
const PH_LABELS = ['Stop', 'Clockwise', 'CounterClockwise', 'Move'] as const;

export type Gesture = 'Grab' | 'Release' | 'Rotate' | 'Scale' | 'None';

// Fake image dims — since MediaPipe gives 0-1 coords, we scale to virtual pixels
// This must match the ratio used in training; since kinivi used 960x540 and
// we divide by those dims in point history, we replicate that ratio here.
const IMG_W = 960;
const IMG_H = 540;

export class KiniviGestureSystem {
  keypointModel: GraphModel | null = null;
  pointHistoryModel: GraphModel | null = null;
  loaded = false;

  // Point history ring buffer: last 16 [pixelX, pixelY] of index fingertip
  // Matches Kinivi's history_length = 16
  private readonly HISTORY_LEN = 16;
  private pointHistory: [number, number][] = [];

  // Finger gesture history for majority vote (same as kinivi's deque(maxlen=16))
  private fingerGestureHistory: number[] = [];

  async loadModels() {
    try {
      const t = Date.now();
      [this.keypointModel, this.pointHistoryModel] = await Promise.all([
        tf.loadGraphModel(`/kinivi_models/keypoint/model.json?t=${t}`),
        tf.loadGraphModel(`/kinivi_models/point_history/model.json?t=${t}`),
      ]);
      this.loaded = true;
      console.log('✅ Kinivi gesture models loaded!');
      return true;
    } catch (err) {
      console.error('❌ Failed to load Kinivi models:', err);
      return false;
    }
  }

  /**
   * Exact replica of Kinivi's pre_process_landmark()
   * Input: 21 MediaPipe landmarks {x,y,z} in 0-1 range
   * The image is mirrored in the browser (CSS scaleX(-1)) but MediaPipe
   * returns coords for the un-mirrored frame, so we mirror X: use (1-x)
   */
  private preprocessKeypoints(landmarks: {x: number; y: number; z: number}[]): number[] {
    // Convert to pixel coords on mirrored frame (matching Kinivi's cv.flip + pixel conversion)
    const pixelLandmarks = landmarks.map(lm => [
      Math.min(Math.round((1.0 - lm.x) * IMG_W), IMG_W - 1), // mirror X
      Math.min(Math.round(lm.y * IMG_H), IMG_H - 1),
    ]);

    // Relative to wrist (index 0)
    const baseX = pixelLandmarks[0][0];
    const baseY = pixelLandmarks[0][1];
    const rel = pixelLandmarks.flatMap(([x, y]) => [x - baseX, y - baseY]);

    // Max-normalize
    const maxVal = Math.max(...rel.map(Math.abs));
    return maxVal > 0 ? rel.map(v => v / maxVal) : rel;
  }

  /**
   * Exact replica of Kinivi's pre_process_point_history()
   * history: array of [pixelX, pixelY] pairs
   */
  private preprocessPointHistory(history: [number, number][]): number[] {
    if (history.length === 0) return new Array(this.HISTORY_LEN * 2).fill(0);

    const baseX = history[0][0];
    const baseY = history[0][1];
    return history.flatMap(([x, y]) => [
      (x - baseX) / IMG_W,
      (y - baseY) / IMG_H,
    ]);
  }

  predict(landmarks: {x: number; y: number; z: number}[]): Gesture {
    if (!this.loaded || !this.keypointModel || !this.pointHistoryModel) return 'None';

    // ── Step 1: Keypoint classification ──────────────────────────────────
    const kpInput = this.preprocessKeypoints(landmarks);
    const kpTensor = tf.tensor2d([kpInput], [1, 42]);
    const kpPred = this.keypointModel.execute(kpTensor) as tf.Tensor;
    const kpScores = Array.from(kpPred.dataSync());
    const kpIdx = kpScores.indexOf(Math.max(...kpScores));
    kpTensor.dispose();
    kpPred.dispose();

    const kpLabel = KP_LABELS[kpIdx];

    // ── Step 2: Update point history (exactly like Kinivi's app.py) ──────
    // Only track index finger when Pointer gesture is detected
    const indexTip = landmarks[8];
    const indexPixelX = Math.min(Math.round((1.0 - indexTip.x) * IMG_W), IMG_W - 1);
    const indexPixelY = Math.min(Math.round(indexTip.y * IMG_H), IMG_H - 1);

    if (kpLabel === 'Pointer') {
      this.pointHistory.push([indexPixelX, indexPixelY]);
    } else {
      this.pointHistory.push([0, 0]); // zeros when not pointing
    }

    // Keep exactly 16 entries
    if (this.pointHistory.length > this.HISTORY_LEN) {
      this.pointHistory.shift();
    }

    // ── Step 3: Finger gesture classification ─────────────────────────────
    let fingerGestureId = 0; // default: Stop
    if (this.pointHistory.length === this.HISTORY_LEN) {
      const phInput = this.preprocessPointHistory(this.pointHistory);
      const phTensor = tf.tensor2d([phInput], [1, 32]);
      const phPred = this.pointHistoryModel.execute(phTensor) as tf.Tensor;
      const phScores = Array.from(phPred.dataSync());
      fingerGestureId = phScores.indexOf(Math.max(...phScores));
      phTensor.dispose();
      phPred.dispose();
    }

    // Majority vote on finger gesture (matching kinivi's deque(maxlen=16))
    this.fingerGestureHistory.push(fingerGestureId);
    if (this.fingerGestureHistory.length > this.HISTORY_LEN) {
      this.fingerGestureHistory.shift();
    }
    const votedFingerId = this.majorityVote(this.fingerGestureHistory);
    const fingerLabel = PH_LABELS[votedFingerId];

    // ── Step 4: Map to AR gestures ────────────────────────────────────────
    // Close (fist) → Grab
    if (kpLabel === 'Close') return 'Grab';
    // Open (flat hand) → Release  
    if (kpLabel === 'Open') return 'Release';
    // Pointer + motion history → Rotate or Scale
    if (kpLabel === 'Pointer') {
      if (fingerLabel === 'Clockwise' || fingerLabel === 'CounterClockwise') return 'Rotate';
      if (fingerLabel === 'Move') return 'Scale';
    }
    return 'None';
  }

  private majorityVote(arr: number[]): number {
    const counts: Record<number, number> = {};
    let max = -1, winner = 0;
    for (const v of arr) {
      counts[v] = (counts[v] || 0) + 1;
      if (counts[v] > max) { max = counts[v]; winner = v; }
    }
    return winner;
  }

  reset() {
    this.pointHistory = [];
    this.fingerGestureHistory = [];
  }
}

export const kiniviGesture = new KiniviGestureSystem();
