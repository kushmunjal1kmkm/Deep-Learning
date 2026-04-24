import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { HandLandmarker, FilesetResolver } from "@mediapipe/tasks-vision";
import "./App.css";

const BACKEND_URL = "http://localhost:8000";
const FRAME_WINDOW = 24;
const PREDICT_INTERVAL_MS = 250;

const HAND_CONNECTIONS = [
  [0,1],[1,2],[2,3],[3,4],
  [0,5],[5,6],[6,7],[7,8],
  [5,9],[9,10],[10,11],[11,12],
  [9,13],[13,14],[14,15],[15,16],
  [13,17],[17,18],[18,19],[19,20],
  [0,17],
];

// ── Predefined structural templates ──────────────────────────────────────────
const STRUCTURES = {
  wide_column: {
    label: "Wide Column (Stable)",
    color: 0x4361ee,
    objects: [
      { type: "box", scale: [2.5, 0.3, 2.5], pos: [0, 0.15, 0] },   // wide base
      { type: "cylinder", scale: [1.2, 2.5, 1.2], pos: [0, 1.55, 0] }, // column
      { type: "box", scale: [2.0, 0.2, 2.0], pos: [0, 2.95, 0] },   // cap
    ],
  },
  narrow_column: {
    label: "Narrow Column (Unstable)",
    color: 0xef233c,
    objects: [
      { type: "box", scale: [0.6, 0.2, 0.6], pos: [0, 0.1, 0] },    // tiny base
      { type: "cylinder", scale: [0.4, 3.5, 0.4], pos: [0, 1.95, 0] }, // tall slim column
      { type: "box", scale: [1.5, 0.2, 1.5], pos: [0, 3.75, 0] },   // heavy top
    ],
  },
  cantilever: {
    label: "Cantilever (Unstable)",
    color: 0xf77f00,
    objects: [
      { type: "box", scale: [1.0, 2.0, 1.0], pos: [-1.5, 1.0, 0] }, // wall
      { type: "box", scale: [3.0, 0.3, 1.0], pos: [0.5, 2.15, 0] }, // arm
    ],
  },
  supported_beam: {
    label: "Supported Beam (Stable)",
    color: 0x06d6a0,
    objects: [
      { type: "box", scale: [0.5, 1.5, 0.5], pos: [-2.0, 0.75, 0] }, // left support
      { type: "box", scale: [0.5, 1.5, 0.5], pos: [2.0, 0.75, 0] },  // right support
      { type: "box", scale: [4.5, 0.3, 0.8], pos: [0, 1.65, 0] },    // beam
    ],
  },
};

// ── Stress → colour ramp (green → yellow → red) ───────────────────────────
function stressColor(risk) {
  const r = Math.min(1, risk * 2);
  const g = Math.min(1, 2 - risk * 2);
  return new THREE.Color(r, g, 0.1);
}

export default function App() {
  const sceneCanvasRef = useRef(null);
  const videoRef = useRef(null);
  const handCanvasRef = useRef(null);

  const rt = useRef({
    scene: null, renderer: null, camera: null, controls: null,
    meshGroups: [], selected: null,
    sequenceBuffer: [], handLandmarker: null,
    lastPredict: 0, lastFrameTime: performance.now(),
    cameraReady: false, trackingReady: false, rafId: 0,
    stressMode: false,
  });

  const [gesture, setGesture] = useState("idle");
  const [confidence, setConfidence] = useState("0.00");
  const [handDetected, setHandDetected] = useState(false);
  const [fps, setFps] = useState("0");
  const [systemStatus, setSystemStatus] = useState("Click Start Camera");
  const [activeStructure, setActiveStructure] = useState(null);
  const [stressMode, setStressMode] = useState(false);
  const [physics, setPhysics] = useState(null);
  const [comparison, setComparison] = useState(null);
  const [logs, setLogs] = useState([]);
  const [compareA, setCompareA] = useState("wide_column");
  const [compareB, setCompareB] = useState("narrow_column");

  const addLog = (msg) =>
    setLogs((p) => [`[${new Date().toLocaleTimeString()}] ${msg}`, ...p].slice(0, 60));

  // ── 2D hand overlay ────────────────────────────────────────────────────────
  function drawHand(points) {
    const cv = handCanvasRef.current;
    if (!cv) return;
    const ctx = cv.getContext("2d");
    ctx.clearRect(0, 0, cv.width, cv.height);
    ctx.strokeStyle = "#7b2fff";
    ctx.lineWidth = 2.5;
    for (const [a, b] of HAND_CONNECTIONS) {
      ctx.beginPath();
      ctx.moveTo((1 - points[a].x) * cv.width, points[a].y * cv.height);
      ctx.lineTo((1 - points[b].x) * cv.width, points[b].y * cv.height);
      ctx.stroke();
    }
    ctx.fillStyle = "#c77dff";
    for (const p of points) {
      ctx.beginPath();
      ctx.arc((1 - p.x) * cv.width, p.y * cv.height, 4, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // ── Build a structure group in Three.js ───────────────────────────────────
  function buildStructureGroup(key, offsetX = 0) {
    const R = rt.current;
    const def = STRUCTURES[key];
    const group = new THREE.Group();
    group.position.x = offsetX;
    group.userData = { key, def, meshes: [] };

    def.objects.forEach(({ type, scale, pos }) => {
      let geo;
      if (type === "box") geo = new THREE.BoxGeometry(...scale);
      else if (type === "cylinder") geo = new THREE.CylinderGeometry(scale[0] * 0.5, scale[0] * 0.5, scale[1], 32);
      else geo = new THREE.SphereGeometry(scale[0] * 0.5, 24, 24);

      const mat = new THREE.MeshStandardMaterial({
        color: def.color, metalness: 0.2, roughness: 0.4
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(...pos);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      group.add(mesh);
      group.userData.meshes.push(mesh);
    });

    R.scene.add(group);
    R.meshGroups.push(group);
    R.selected = group;
    addLog(`Loaded: ${def.label}`);
    return group;
  }

  function clearScene() {
    const R = rt.current;
    R.meshGroups.forEach((g) => R.scene.remove(g));
    R.meshGroups = [];
    R.selected = null;
  }

  function loadStructure(key) {
    clearScene();
    buildStructureGroup(key, 0);
    setActiveStructure(key);
    setComparison(null);
    setPhysics(null);
  }

  // ── Physics validation ─────────────────────────────────────────────────────
  async function runPhysics() {
    const R = rt.current;
    if (!R.meshGroups.length) return addLog("No structure loaded.");

    const objects = R.meshGroups.flatMap((g) =>
      g.userData.def.objects.map(({ type, scale, pos }) => ({
        object_type: type === "cylinder" ? "cylinder" : type === "sphere" ? "sphere" : "box",
        scale,
        position: [g.position.x + pos[0], pos[1], pos[2]],
        rotation_euler: [0, 0, 0],
        material_density: 1.0,
      }))
    );

    try {
      const res = await fetch(`${BACKEND_URL}/physics/validate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ objects }),
      });
      const data = await res.json();
      setPhysics(data);
      addLog(`Physics: stability=${data.stability_score.toFixed(2)}, stress=${data.stress_risk_score.toFixed(2)}`);

      // Apply stress heatmap
      R.meshGroups.forEach((g) => {
        const risk = data.stress_risk_score;
        g.userData.meshes.forEach((m) => {
          m.material.color.copy(stressMode ? stressColor(risk) : new THREE.Color(g.userData.def.color));
        });
      });
    } catch (e) {
      addLog(`Physics error: ${e.message}`);
    }
  }

  // ── Structure comparison ───────────────────────────────────────────────────
  async function runComparison() {
    clearScene();
    buildStructureGroup(compareA, -4);
    buildStructureGroup(compareB, 4);
    setActiveStructure(null);

    const makePayload = (key) =>
      STRUCTURES[key].objects.map(({ type, scale, pos }) => ({
        object_type: type,
        scale,
        position: pos,
        rotation_euler: [0, 0, 0],
        material_density: 1.0,
      }));

    try {
      const res = await fetch(`${BACKEND_URL}/physics/compare`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          structure_a: makePayload(compareA),
          structure_b: makePayload(compareB),
          label_a: STRUCTURES[compareA].label,
          label_b: STRUCTURES[compareB].label,
        }),
      });
      const data = await res.json();
      setComparison(data);
      setPhysics(null);
      addLog(`Comparison complete. Winner: Structure ${data.stability_winner}`);

      // Color by stability
      const R = rt.current;
      R.meshGroups[0]?.userData.meshes.forEach((m) =>
        m.material.color.copy(stressColor(data.structure_a_stress))
      );
      R.meshGroups[1]?.userData.meshes.forEach((m) =>
        m.material.color.copy(stressColor(data.structure_b_stress))
      );
    } catch (e) {
      addLog(`Comparison error: ${e.message}`);
    }
  }

  // ── Toggle stress heatmap ─────────────────────────────────────────────────
  function toggleStress() {
    const R = rt.current;
    const next = !stressMode;
    setStressMode(next);
    R.stressMode = next;
    R.meshGroups.forEach((g) => {
      g.userData.meshes.forEach((m) => {
        m.material.color.set(next
          ? stressColor(physics?.stress_risk_score ?? 0.5)
          : g.userData.def.color
        );
      });
    });
  }

  // ── Gesture → action ───────────────────────────────────────────────────────
  function applyGesture(action, conf, lastFrame) {
    setGesture(action);
    setConfidence(conf.toFixed(2));
    const R = rt.current;
    if (!R.selected) return;
    const wrist = lastFrame?.[0];
    if (!wrist) return;

    if ((action === "grab" || action === "move") && conf > 0.55) {
      R.selected.position.x = (wrist.x - 0.5) * 10;
      R.selected.position.z = (wrist.y - 0.5) * 6;
    }
    if (action === "rotate" && conf > 0.55) {
      R.selected.rotation.y += 0.06;
    }
    if (action === "scale" && conf > 0.55) {
      const s = R.selected.scale.x;
      R.selected.scale.setScalar(Math.max(0.3, Math.min(2.5, s + 0.015)));
    }
  }

  async function predictGesture() {
    const R = rt.current;
    if (!R.sequenceBuffer.length) return;
    try {
      const res = await fetch(`${BACKEND_URL}/predict-action`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          frames: R.sequenceBuffer.map((f) => ({ points: f.map((p) => ({ x: p.x, y: p.y, z: p.z })) })),
        }),
      });
      const data = await res.json();
      applyGesture(data.action, data.confidence, R.sequenceBuffer[R.sequenceBuffer.length - 1]);
    } catch { /* backend offline */ }
  }

  // ── Hand tracking init ─────────────────────────────────────────────────────
  async function startCamera() {
    const R = rt.current;
    try {
      setSystemStatus("Starting...");
      const stream = await navigator.mediaDevices.getUserMedia({ video: true });
      videoRef.current.srcObject = stream;
      await videoRef.current.play();
      const hc = handCanvasRef.current;
      hc.width = videoRef.current.videoWidth;
      hc.height = videoRef.current.videoHeight;
      R.cameraReady = true;

      const vision = await FilesetResolver.forVisionTasks(
        "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm"
      );
      R.handLandmarker = await HandLandmarker.createFromOptions(vision, {
        baseOptions: {
          modelAssetPath: "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task",
          delegate: "GPU",
        },
        numHands: 1,
        runningMode: "VIDEO",
      });
      R.trackingReady = true;
      setSystemStatus("Running");
      addLog("Hand tracking active");
    } catch (e) {
      setSystemStatus("Error");
      addLog(`Startup error: ${e.message}`);
    }
  }

  // ── Three.js scene setup ───────────────────────────────────────────────────
  useEffect(() => {
    const R = rt.current;
    const canvas = sceneCanvasRef.current;

    R.scene = new THREE.Scene();
    R.scene.background = new THREE.Color(0x0d0d14);
    R.scene.fog = new THREE.FogExp2(0x0d0d14, 0.04);

    R.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    R.renderer.setPixelRatio(window.devicePixelRatio);
    R.renderer.shadowMap.enabled = true;
    R.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    R.camera = new THREE.PerspectiveCamera(55, 1, 0.1, 200);
    R.camera.position.set(0, 5, 12);

    R.controls = new OrbitControls(R.camera, R.renderer.domElement);
    R.controls.enableDamping = true;
    R.controls.dampingFactor = 0.08;
    R.controls.target.set(0, 2, 0);

    // Lighting
    R.scene.add(new THREE.AmbientLight(0x8080ff, 0.4));
    const sun = new THREE.DirectionalLight(0xffffff, 1.2);
    sun.position.set(6, 12, 8);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    R.scene.add(sun);
    const rim = new THREE.DirectionalLight(0x4040ff, 0.4);
    rim.position.set(-6, 4, -6);
    R.scene.add(rim);

    // Ground grid
    const grid = new THREE.GridHelper(40, 40, 0x333366, 0x222244);
    R.scene.add(grid);
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(40, 40),
      new THREE.MeshStandardMaterial({ color: 0x0a0a18, roughness: 1 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    R.scene.add(floor);

    function resize() {
      const w = canvas.clientWidth, h = canvas.clientHeight;
      R.renderer.setSize(w, h, false);
      R.camera.aspect = w / h;
      R.camera.updateProjectionMatrix();
    }
    resize();
    window.addEventListener("resize", resize);

    function tick() {
      const now = performance.now();
      const video = videoRef.current;

      if (R.handLandmarker && video && video.readyState >= 2) {
        const det = R.handLandmarker.detectForVideo(video, now);
        if (det.landmarks?.length > 0) {
          const pts = det.landmarks[0].map((p) => ({ x: p.x, y: p.y, z: p.z }));
          setHandDetected(true);
          drawHand(pts);
          const dt = Math.max(1, now - R.lastFrameTime);
          R.lastFrameTime = now;
          setFps((1000 / dt).toFixed(0));
          R.sequenceBuffer.push(pts);
          if (R.sequenceBuffer.length > FRAME_WINDOW) R.sequenceBuffer.shift();
          if (now - R.lastPredict > PREDICT_INTERVAL_MS && R.sequenceBuffer.length >= 8) {
            R.lastPredict = now;
            predictGesture();
          }
        } else {
          setHandDetected(false);
          handCanvasRef.current?.getContext("2d").clearRect(
            0, 0, handCanvasRef.current.width, handCanvasRef.current.height
          );
        }
      }

      R.controls?.update();
      R.renderer?.render(R.scene, R.camera);
      R.rafId = requestAnimationFrame(tick);
    }
    tick();

    return () => {
      cancelAnimationFrame(R.rafId);
      window.removeEventListener("resize", resize);
      videoRef.current?.srcObject?.getTracks().forEach((t) => t.stop());
      R.renderer?.dispose();
    };
  }, []);

  // ── Render ─────────────────────────────────────────────────────────────────
  const scoreBar = (val, invert = false) => {
    const pct = Math.round(val * 100);
    const cls = invert
      ? val > 0.65 ? "bar-danger" : val > 0.35 ? "bar-warn" : "bar-ok"
      : val > 0.65 ? "bar-ok" : val > 0.35 ? "bar-warn" : "bar-danger";
    return (
      <div className="score-bar-wrap">
        <div className="score-bar-track">
          <div className={`score-bar-fill ${cls}`} style={{ width: `${pct}%` }} />
        </div>
        <span className="score-pct">{pct}%</span>
      </div>
    );
  };

  return (
    <div className="shell">
      {/* ── Sidebar ── */}
      <aside className="sidebar">
        <div className="brand">
          <span className="brand-icon">⬡</span>
          <div>
            <h1>StructoSense</h1>
            <p className="brand-sub">Gesture · 3D · Structural Analysis</p>
          </div>
        </div>

        {/* Camera */}
        <section className="card">
          <div className="card-title">🎥 Hand Tracking</div>
          <div className="cam-preview-wrap">
            <video ref={videoRef} autoPlay playsInline muted className="cam-video" />
            <canvas ref={handCanvasRef} className="hand-overlay" />
            <div className={`cam-badge ${handDetected ? "detected" : ""}`}>
              {handDetected ? "✋ Detected" : "No Hand"}
            </div>
          </div>
          <button className="btn btn-primary" onClick={startCamera}>Start Camera</button>
          <div className="mini-stats">
            <span>FPS <strong>{fps}</strong></span>
            <span>Status <strong>{systemStatus}</strong></span>
          </div>
        </section>

        {/* Gesture */}
        <section className="card">
          <div className="card-title">🤚 Current Gesture</div>
          <div className={`gesture-pill ${gesture !== "idle" ? "active" : ""}`}>
            {gesture} <span className="conf">{confidence}</span>
          </div>
          <div className="gesture-legend">
            <span>🤌 Pinch+Move → Grab</span>
            <span>✋ Open palm → Scale</span>
            <span>🔄 Tilt wrist → Rotate</span>
            <span>🖐️ Slide hand → Move</span>
          </div>
        </section>

        {/* Structure Loader */}
        <section className="card">
          <div className="card-title">🏗️ Load Structure</div>
          <div className="struct-grid">
            {Object.entries(STRUCTURES).map(([key, def]) => (
              <button
                key={key}
                className={`btn btn-struct ${activeStructure === key ? "active" : ""}`}
                style={{ "--accent": `#${def.color.toString(16).padStart(6, "0")}` }}
                onClick={() => loadStructure(key)}
              >
                {def.label}
              </button>
            ))}
          </div>
          <div className="row-btns">
            <button className="btn btn-secondary" onClick={runPhysics}>⚙ Analyze</button>
            <button className={`btn ${stressMode ? "btn-danger" : "btn-secondary"}`} onClick={toggleStress}>
              {stressMode ? "🔥 Stress ON" : "🌡 Show Stress"}
            </button>
          </div>
        </section>

        {/* Compare */}
        <section className="card">
          <div className="card-title">⚖️ Compare Structures</div>
          <div className="compare-selects">
            <div>
              <label>Structure A</label>
              <select value={compareA} onChange={(e) => setCompareA(e.target.value)}>
                {Object.entries(STRUCTURES).map(([k, d]) => <option key={k} value={k}>{d.label}</option>)}
              </select>
            </div>
            <div>
              <label>Structure B</label>
              <select value={compareB} onChange={(e) => setCompareB(e.target.value)}>
                {Object.entries(STRUCTURES).map(([k, d]) => <option key={k} value={k}>{d.label}</option>)}
              </select>
            </div>
          </div>
          <button className="btn btn-primary" onClick={runComparison}>Run Comparison</button>
        </section>

        {/* Physics Result */}
        {physics && (
          <section className="card result-card">
            <div className="card-title">📊 Physics Analysis</div>
            <div className="metric">
              <span>Stability</span>{scoreBar(physics.stability_score)}
            </div>
            <div className="metric">
              <span>Stress Risk</span>{scoreBar(physics.stress_risk_score, true)}
            </div>
            <div className="warnings">
              {physics.warnings.map((w, i) => <div key={i} className="warn-item">⚠ {w}</div>)}
            </div>
            {physics.suggestions.map((s, i) => (
              <div key={i} className="suggestion">💡 {s}</div>
            ))}
          </section>
        )}

        {/* Comparison Result */}
        {comparison && (
          <section className="card result-card">
            <div className="card-title">
              ⚖️ Comparison — Winner: <span className="winner">Structure {comparison.stability_winner}</span>
            </div>
            <table className="cmp-table">
              <thead><tr><th>Metric</th><th>A</th><th>B</th></tr></thead>
              <tbody>
                <tr><td>Stability</td>
                  <td className={comparison.stability_winner === "A" ? "win" : ""}>{(comparison.structure_a_stability * 100).toFixed(0)}%</td>
                  <td className={comparison.stability_winner === "B" ? "win" : ""}>{(comparison.structure_b_stability * 100).toFixed(0)}%</td>
                </tr>
                <tr><td>Stress Risk</td>
                  <td>{(comparison.structure_a_stress * 100).toFixed(0)}%</td>
                  <td>{(comparison.structure_b_stress * 100).toFixed(0)}%</td>
                </tr>
                <tr><td>Slenderness</td>
                  <td>{comparison.structure_a_slenderness.toFixed(2)}</td>
                  <td>{comparison.structure_b_slenderness.toFixed(2)}</td>
                </tr>
              </tbody>
            </table>
            {comparison.insights.map((ins, i) => (
              <div key={i} className="insight">🔬 {ins}</div>
            ))}
          </section>
        )}

        {/* Log */}
        <section className="card log-card">
          <div className="card-title">📋 Log</div>
          <div className="log">
            {logs.map((l, i) => <div key={i}>{l}</div>)}
          </div>
        </section>
      </aside>

      {/* ── 3D Scene ── */}
      <main className="viewport">
        <canvas ref={sceneCanvasRef} className="scene-canvas" />
        <div className="viewport-hint">Orbit: drag · Zoom: scroll · Pan: right-drag</div>
      </main>
    </div>
  );
}
