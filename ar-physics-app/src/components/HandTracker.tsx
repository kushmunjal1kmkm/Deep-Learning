import { useEffect, useRef } from 'react';
import { FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision';
import { useStore } from '../store';
import * as THREE from 'three';
import { kiniviGesture } from '../lib/GestureModel';

export function HandTracker() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const { setGesture, setHandTransform, setCameraAccess, setModelLoaded } = useStore();

  // Load the Kinivi models on mount
  useEffect(() => {
    kiniviGesture.loadModels().then((ok) => setModelLoaded(ok));
  }, [setModelLoaded]);

  useEffect(() => {
    let landmarker: HandLandmarker;
    let cameraStream: MediaStream;
    let isActive = true;

    async function init() {
      try {
        const vision = await FilesetResolver.forVisionTasks(
          'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@latest/wasm'
        );
        landmarker = await HandLandmarker.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath: 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task',
            delegate: 'GPU'
          },
          runningMode: 'VIDEO',
          numHands: 1
        });

        cameraStream = await navigator.mediaDevices.getUserMedia({ video: true });
        if (videoRef.current && isActive) {
          videoRef.current.srcObject = cameraStream;
          videoRef.current.play();
          setCameraAccess(true);
        }
      } catch (e) {
        console.error('Camera access or init failed', e);
        if (isActive) setCameraAccess(false);
      }
    }

    init();

    let lastVideoTime = -1;
    function renderLoop() {
      if (!isActive) return;
      if (videoRef.current && landmarker && videoRef.current.readyState >= 2) {
        const time = performance.now();
        if (videoRef.current.currentTime !== lastVideoTime) {
          lastVideoTime = videoRef.current.currentTime;
          const result = landmarker.detectForVideo(videoRef.current, time);

          if (result.landmarks.length > 0) {
            const hand = result.landmarks[0];
            const wrist = hand[0];
            const indexTip = hand[8];

            // ── 3D position mapping ───────────────────────────────────────
            const x = (indexTip.x - 0.5) * -15;
            const y = (indexTip.y - 0.5) * -10;
            const z = ((indexTip.z + wrist.z) / 2) * -15;
            const targetPos = new THREE.Vector3(x, y + 2, z);

            // ── Hand rotation for grabbed object ─────────────────────────
            const dx = hand[9].x - wrist.x;
            const dy = hand[9].y - wrist.y;
            const rot = new THREE.Euler(0, 0, -Math.atan2(dx, dy));
            setHandTransform(targetPos, rot);

            // ── Kinivi dual-model inference ───────────────────────────────
            const predicted = kiniviGesture.predict(hand);
            setGesture(predicted);

          } else {
            kiniviGesture.reset();
            setGesture('None');
          }
        }
      }
      requestAnimationFrame(renderLoop);
    }

    renderLoop();

    return () => {
      isActive = false;
      if (cameraStream) {
        cameraStream.getTracks().forEach(t => t.stop());
      }
      landmarker?.close();
    };
  }, [setGesture, setHandTransform, setCameraAccess]);

  return (
    <div className="hand-tracker-container" ref={containerRef}>
      <video ref={videoRef} playsInline muted className="preview-video" />
    </div>
  );
}
