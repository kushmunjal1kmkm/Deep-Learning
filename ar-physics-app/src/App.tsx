import { HandTracker } from './components/HandTracker';
import { Experience } from './components/Experience';
import { useStore, type ShapeType } from './store';
import { Activity, AlertTriangle, Cuboid, ScanEye, Hand, RotateCcw, Maximize2, Info } from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';

const SHAPES: ShapeType[] = ['Cube', 'Sphere', 'Cylinder', 'Table', 'Dumbbell'];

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

function HUD() {
  const { isStable, physicsAlert, stressLevel, shape, setShape, appliedForce, setAppliedForce } = useStore();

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
          <h2>Physics Diagnostics</h2>
        </div>

        <div className="range-control">
          <label>Applied Force: <strong>{appliedForce}N</strong></label>
          <input
            type="range"
            min="0" max="250"
            value={appliedForce}
            onChange={e => setAppliedForce(parseInt(e.target.value))}
          />
        </div>

        <div className="stats">
          <div className="stat">
            <span className="label">Stability</span>
            <span className={`value ${isStable ? 'stable' : 'unstable'}`}>
              {isStable ? 'STABLE' : 'UNSTABLE'}
            </span>
          </div>
          <div className="stat">
            <span className="label">Stress Level</span>
            <span className={`value ${stressLevel > 20 ? 'high' : stressLevel > 10 ? 'warn' : 'low'}`}>
              {stressLevel.toFixed(1)} MPa
            </span>
          </div>
        </div>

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
