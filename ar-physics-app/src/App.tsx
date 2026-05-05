import { HandTracker } from './components/HandTracker';
import { Experience } from './components/Experience';
import { useStore, type ShapeType } from './store';
import { MATERIALS, MATERIAL_KEYS, type MaterialKey } from './lib/PhysicsEngine';
import { Activity, AlertTriangle, Cuboid, ScanEye, Info, FlaskConical } from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';

const SHAPES: ShapeType[] = ['Cube', 'Sphere', 'Cylinder', 'Table', 'Dumbbell', 'House'];

const GESTURE_META: Record<string, { icon: string; color: string; desc: string }> = {
  Grab:    { icon: '✊', color: '#33ffaa', desc: 'Moving object' },
  Release: { icon: '🖐️', color: '#aaaaff', desc: 'Object free' },
  Rotate:  { icon: '🔄', color: '#44aaff', desc: 'Spinning' },
  Scale:   { icon: '🔍', color: '#ffaa33', desc: 'Scaling up' },
  None:    { icon: '—',  color: '#555577', desc: 'No gesture' },
};

const GUIDE_ITEMS = [
  { icon: '✊', label: 'Fist', action: 'Grab & Move' },
  { icon: '🖐️', label: 'Open', action: 'Release' },
  { icon: '⭕', label: 'Circle', action: 'Rotate' },
  { icon: '👉', label: 'Swipe', action: 'Scale' },
];

function GestureIndicator() {
  const { gesture, modelLoaded } = useStore();
  const meta = GESTURE_META[gesture] || GESTURE_META['None'];

  return (
    <motion.div
      className="gesture-indicator"
      animate={{ borderColor: meta.color, boxShadow: `0 0 20px ${meta.color}40` }}
      transition={{ duration: 0.3 }}
    >
      <motion.span
        className="gesture-emoji"
        key={gesture}
        initial={{ scale: 0.5, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ type: 'spring', stiffness: 300 }}
      >
        {meta.icon}
      </motion.span>
      <div className="gesture-text">
        <span className="gesture-name" style={{ color: meta.color }}>{gesture}</span>
        <span className="gesture-desc">{modelLoaded ? meta.desc : 'Loading AI...'}</span>
      </div>
      {!modelLoaded && <div className="model-loading-dot" />}
    </motion.div>
  );
}

/** Simple progress bar with color coding */
function ProgressBar({ value, max, label, unit, colorMode = 'normal' }: {
  value: number; max: number; label: string; unit: string;
  colorMode?: 'normal' | 'inverse';
}) {
  const pct = Math.min(100, (value / Math.max(0.001, max)) * 100);
  let barClass = 'bar-ok';
  if (colorMode === 'inverse') {
    // Higher = worse (for stress)
    if (pct > 60) barClass = 'bar-danger';
    else if (pct > 30) barClass = 'bar-warn';
  } else {
    // Higher = better (for stability)
    if (pct < 40) barClass = 'bar-danger';
    else if (pct < 65) barClass = 'bar-warn';
  }
  return (
    <div className="score-row">
      <span className="score-label">{label}</span>
      <div className="score-bar-track">
        <motion.div
          className={`score-bar-fill ${barClass}`}
          initial={{ width: 0 }}
          animate={{ width: `${pct}%` }}
          transition={{ duration: 0.5 }}
        />
      </div>
      <span className="score-pct">{typeof value === 'number' ? value.toFixed(value < 1 ? 3 : 1) : value} {unit}</span>
    </div>
  );
}

function HUD() {
  const {
    isStable, physicsAlert, shape, setShape,
    appliedForce, setAppliedForce, material, setMaterial, analysis,
  } = useStore();

  const mat = MATERIALS[material];

  // Determine status color
  const statusColor = analysis
    ? analysis.status === 'DANGER' ? '#ff4444' : analysis.status === 'WARNING' ? '#ffaa33' : '#33ffaa'
    : '#33ffaa';

  return (
    <div className="hud">
      {/* Top Bar */}
      <header className="header">
        <div className="logo">
          <ScanEye className="icon" size={28} />
          <h1>PhysiOpt AR</h1>
        </div>
        <GestureIndicator />
      </header>

      {/* Shapes Selector */}
      <div className="shape-selector">
        {SHAPES.map(s => (
          <button
            key={s}
            className={`shape-btn ${shape === s ? 'active' : ''}`}
            onClick={() => setShape(s)}
          >
            <Cuboid size={18} />
            {s}
          </button>
        ))}
      </div>

      {/* Control Panel */}
      <div className="control-panel">
        <div className="panel-header">
          <Activity size={20} />
          <h2>Physics Simulation</h2>
        </div>

        {/* Material Selector */}
        <div className="material-selector">
          <label><FlaskConical size={14} /> Material</label>
          <div className="material-chips">
            {MATERIAL_KEYS.map(k => (
              <button
                key={k}
                className={`mat-chip ${material === k ? 'active' : ''}`}
                style={{ '--mat-color': `#${MATERIALS[k].color.toString(16).padStart(6, '0')}` } as React.CSSProperties}
                onClick={() => setMaterial(k)}
              >
                {k}
              </button>
            ))}
          </div>
          <div className="mat-props">
            <span>Density: {mat.density} kg/m³</span>
            <span>Stiffness: {mat.youngsModulus} GPa</span>
          </div>
        </div>

        <div className="range-control">
          <label>Applied Force: <strong>{appliedForce >= 1000 ? `${(appliedForce / 1000).toFixed(0)} kN` : `${appliedForce} N`}</strong></label>
          <input
            type="range"
            min="0" max="500000"
            step="5000"
            value={appliedForce}
            onChange={e => setAppliedForce(parseInt(e.target.value))}
          />
        </div>

        {/* Status Badge */}
        <div className="stats">
          <div className="stat">
            <span className="label">Status</span>
            <span className="value" style={{ color: statusColor, fontWeight: 700 }}>
              {analysis ? analysis.status : (isStable ? 'SAFE' : 'UNSTABLE')}
            </span>
          </div>
          <div className="stat">
            <span className="label">Weight</span>
            <span className="value low">
              {analysis ? (analysis.weight >= 1000 ? `${(analysis.weight / 1000).toFixed(1)} kN` : `${analysis.weight} N`) : '—'}
            </span>
          </div>
        </div>

        {/* Simple Analysis Panel */}
        <AnimatePresence>
          {analysis && (
            <motion.div
              className="analysis-panel"
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
            >
              <div className="analysis-header">
                <Activity size={16} />
                <span>Simulation Results</span>
              </div>

              {/* 3 simple bars everyone can understand */}
              <ProgressBar
                value={analysis.stabilityScore} max={100}
                label="Stability" unit="%"
                colorMode="normal"
              />
              <ProgressBar
                value={analysis.totalStress} max={mat.yieldStrength}
                label="Stress" unit="MPa"
                colorMode="inverse"
              />
              <ProgressBar
                value={analysis.deformation * 1000} max={1}
                label="Deformation" unit="mm"
                colorMode="inverse"
              />

              {/* Simple metrics grid */}
              <div className="metric-grid">
                <div className="metric-item">
                  <span className="metric-label">Self-weight Stress</span>
                  <span className="metric-value">{analysis.selfWeightStress.toFixed(3)} MPa</span>
                </div>
                <div className="metric-item">
                  <span className="metric-label">Applied Stress</span>
                  <span className="metric-value">{analysis.appliedStress.toFixed(3)} MPa</span>
                </div>
                <div className="metric-item">
                  <span className="metric-label">Stress vs Limit</span>
                  <span className={`metric-value ${analysis.stressPercent > 60 ? 'high' : 'low'}`}>
                    {analysis.stressPercent.toFixed(1)}%
                  </span>
                </div>
                <div className="metric-item">
                  <span className="metric-label">Material Limit</span>
                  <span className="metric-value">{mat.yieldStrength} MPa</span>
                </div>
              </div>

              {/* Status Message */}
              <div className={`analysis-${analysis.status === 'SAFE' ? 'suggestion' : 'warning'}`}>
                {analysis.status === 'SAFE' ? '✅' : '⚠'} {analysis.statusMessage}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        <AnimatePresence>
          {physicsAlert && (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="alert-box"
            >
              <AlertTriangle color="#ff4444" size={24} />
              <p>{physicsAlert}</p>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Gesture Guide */}
      <div className="gesture-guide">
        <div className="guide-header">
          <Info size={14} />
          <span>Gesture Controls</span>
        </div>
        <div className="guide-items">
          {GUIDE_ITEMS.map(g => (
            <div key={g.label} className="guide-item">
              <span className="guide-emoji">{g.icon}</span>
              <div>
                <div className="guide-label">{g.label}</div>
                <div className="guide-action">{g.action}</div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function App() {
  const { cameraAccess } = useStore();

  return (
    <div className="app-container">
      <HandTracker />

      {!cameraAccess && (
        <div className="loading-screen">
          <div className="spinner" />
          <p>Initialising Hand Tracking... Please allow camera access.</p>
        </div>
      )}

      <div className="canvas-container">
        <Experience />
      </div>

      {cameraAccess && <HUD />}
    </div>
  );
}

export default App;
