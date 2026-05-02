import { HandTracker } from './components/HandTracker';
import { Experience } from './components/Experience';
import { useStore } from './store';
import { STRUCTURES, STRUCTURE_KEYS } from './lib/structures';
import { validateStructure, compareStructures } from './lib/PhysicsEngine';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  Eye,
  Flame,
  GitCompareArrows,
  Hand,
  Info,
  Layers3,
  RotateCcw,
  ScanEye,
  Shield,
  ShieldAlert,
  Zap,
} from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';

/* ═══════════════════════════════════════════════════════════════════════════ */
/*  Gesture Indicator                                                        */
/* ═══════════════════════════════════════════════════════════════════════════ */

const GESTURE_META: Record<string, { icon: string; color: string; desc: string }> = {
  Grab: { icon: '✊', color: '#33ffaa', desc: 'Moving structure' },
  Release: { icon: '🖐️', color: '#aaaaff', desc: 'Released' },
  Rotate: { icon: '🔄', color: '#44aaff', desc: 'Rotating view' },
  Scale: { icon: '🔍', color: '#ffaa33', desc: 'Scaling up' },
  None: { icon: '—', color: '#555577', desc: 'No gesture' },
};

function GestureIndicator() {
  const { gesture, modelLoaded } = useStore();
  const meta = GESTURE_META[gesture] ?? GESTURE_META['None'];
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
        <span className="gesture-name" style={{ color: meta.color }}>
          {gesture}
        </span>
        <span className="gesture-desc">{modelLoaded ? meta.desc : 'Loading AI…'}</span>
      </div>
      {!modelLoaded && <div className="model-loading-dot" />}
    </motion.div>
  );
}

/* ═══════════════════════════════════════════════════════════════════════════ */
/*  Score bar                                                                 */
/* ═══════════════════════════════════════════════════════════════════════════ */

function ScoreBar({ value, invert = false }: { value: number; invert?: boolean }) {
  const pct = Math.round(value * 100);
  const cls = invert
    ? value > 0.6 ? 'bar-danger' : value > 0.35 ? 'bar-warn' : 'bar-ok'
    : value > 0.6 ? 'bar-ok' : value > 0.35 ? 'bar-warn' : 'bar-danger';
  return (
    <div className="score-bar-wrap">
      <div className="score-bar-track">
        <motion.div
          className={`score-bar-fill ${cls}`}
          initial={{ width: 0 }}
          animate={{ width: `${pct}%` }}
          transition={{ duration: 0.6, ease: 'easeOut' }}
        />
      </div>
      <span className="score-pct">{pct}%</span>
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════════════════════ */
/*  HUD Overlay                                                               */
/* ═══════════════════════════════════════════════════════════════════════════ */

function HUD() {
  const {
    mode,
    setMode,
    activeStructure,
    setActiveStructure,
    compareA,
    setCompareA,
    compareB,
    setCompareB,
    stressHeatmap,
    toggleStressHeatmap,
    physicsResult,
    setPhysicsResult,
    comparisonResult,
    setComparisonResult,
  } = useStore();

  /* Run physics analysis */
  function runAnalysis() {
    const def = STRUCTURES[activeStructure];
    if (!def) return;
    const result = validateStructure(def.elements);
    setPhysicsResult(result);
  }

  /* Run comparison */
  function runComparison() {
    const a = STRUCTURES[compareA];
    const b = STRUCTURES[compareB];
    if (!a || !b) return;
    const result = compareStructures(a.elements, b.elements);
    setComparisonResult(result);
  }

  return (
    <div className="hud">
      {/* ── Header ────────────────────────────────────────────────────── */}
      <header className="header">
        <div className="logo">
          <ScanEye className="icon" size={26} />
          <div>
            <h1>StructoSense</h1>
            <span className="logo-sub">Gesture · 3D · Structural Analysis</span>
          </div>
        </div>
        <GestureIndicator />
      </header>

      {/* ── Side Panel ────────────────────────────────────────────────── */}
      <aside className="side-panel">
        {/* Mode Toggle */}
        <div className="mode-toggle">
          <button
            className={`mode-btn ${mode === 'explore' ? 'active' : ''}`}
            onClick={() => setMode('explore')}
          >
            <Layers3 size={16} /> Explore
          </button>
          <button
            className={`mode-btn ${mode === 'compare' ? 'active' : ''}`}
            onClick={() => setMode('compare')}
          >
            <GitCompareArrows size={16} /> Compare
          </button>
        </div>

        {/* ── Explore Mode ────────────────────────────────────────────── */}
        {mode === 'explore' && (
          <>
            <section className="card">
              <div className="card-title">
                <Layers3 size={16} /> Select Structure
              </div>
              <div className="struct-grid">
                {STRUCTURE_KEYS.map((k) => {
                  const d = STRUCTURES[k];
                  return (
                    <button
                      key={k}
                      className={`struct-btn ${activeStructure === k ? 'active' : ''}`}
                      style={{ '--accent': d.accent } as React.CSSProperties}
                      onClick={() => setActiveStructure(k)}
                    >
                      <span
                        className="struct-dot"
                        style={{ background: d.accent }}
                      />
                      <div>
                        <div className="struct-label">{d.shortLabel}</div>
                        <div className={`struct-tag ${d.category}`}>{d.category}</div>
                      </div>
                    </button>
                  );
                })}
              </div>
              <p className="struct-desc">
                {STRUCTURES[activeStructure]?.description}
              </p>
            </section>

            <section className="card">
              <div className="card-title">
                <Activity size={16} /> Physics Analysis
              </div>
              <div className="row-btns">
                <button className="btn btn-primary" onClick={runAnalysis}>
                  <Zap size={14} /> Analyze Stability
                </button>
                <button
                  className={`btn ${stressHeatmap ? 'btn-danger' : 'btn-secondary'}`}
                  onClick={toggleStressHeatmap}
                >
                  <Flame size={14} /> {stressHeatmap ? 'Stress ON' : 'Stress Map'}
                </button>
              </div>
            </section>

            <AnimatePresence>
              {physicsResult && (
                <motion.section
                  className="card result-card"
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.96 }}
                >
                  <div className="card-title">
                    <BarChart3 size={16} /> Analysis Results
                  </div>
                  <div className="metric">
                    <span>
                      <Shield size={14} /> Stability
                    </span>
                    <ScoreBar value={physicsResult.stabilityScore} />
                  </div>
                  <div className="metric">
                    <span>
                      <ShieldAlert size={14} /> Stress Risk
                    </span>
                    <ScoreBar value={physicsResult.stressRiskScore} invert />
                  </div>
                  <div className="warnings">
                    {physicsResult.warnings.map((w, i) => (
                      <div key={i} className="warn-item">
                        <AlertTriangle size={13} /> {w}
                      </div>
                    ))}
                  </div>
                  {physicsResult.suggestions.map((s, i) => (
                    <div key={i} className="suggestion">
                      <CheckCircle2 size={13} /> {s}
                    </div>
                  ))}
                </motion.section>
              )}
            </AnimatePresence>
          </>
        )}

        {/* ── Compare Mode ────────────────────────────────────────────── */}
        {mode === 'compare' && (
          <>
            <section className="card">
              <div className="card-title">
                <GitCompareArrows size={16} /> Structure Comparison
              </div>
              <div className="compare-selects">
                <div>
                  <label>Structure A</label>
                  <select value={compareA} onChange={(e) => setCompareA(e.target.value)}>
                    {STRUCTURE_KEYS.map((k) => (
                      <option key={k} value={k}>
                        {STRUCTURES[k].label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label>Structure B</label>
                  <select value={compareB} onChange={(e) => setCompareB(e.target.value)}>
                    {STRUCTURE_KEYS.map((k) => (
                      <option key={k} value={k}>
                        {STRUCTURES[k].label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <button className="btn btn-primary full-w" onClick={runComparison}>
                <GitCompareArrows size={14} /> Run Comparison
              </button>
            </section>

            <AnimatePresence>
              {comparisonResult && (
                <motion.section
                  className="card result-card"
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.96 }}
                >
                  <div className="card-title">
                    <BarChart3 size={16} /> Comparison — Winner:{' '}
                    <span className="winner">Structure {comparisonResult.winner}</span>
                  </div>
                  <table className="cmp-table">
                    <thead>
                      <tr>
                        <th>Metric</th>
                        <th>A</th>
                        <th>B</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <td>Stability</td>
                        <td className={comparisonResult.winner === 'A' ? 'win' : ''}>
                          {(comparisonResult.aStability * 100).toFixed(0)}%
                        </td>
                        <td className={comparisonResult.winner === 'B' ? 'win' : ''}>
                          {(comparisonResult.bStability * 100).toFixed(0)}%
                        </td>
                      </tr>
                      <tr>
                        <td>Stress Risk</td>
                        <td>{(comparisonResult.aStress * 100).toFixed(0)}%</td>
                        <td>{(comparisonResult.bStress * 100).toFixed(0)}%</td>
                      </tr>
                      <tr>
                        <td>Slenderness</td>
                        <td>{comparisonResult.aSlenderness.toFixed(2)}</td>
                        <td>{comparisonResult.bSlenderness.toFixed(2)}</td>
                      </tr>
                    </tbody>
                  </table>
                  {comparisonResult.insights.map((ins, i) => (
                    <div key={i} className="insight">
                      <Eye size={13} /> {ins}
                    </div>
                  ))}
                </motion.section>
              )}
            </AnimatePresence>
          </>
        )}

        {/* ── Gesture Guide ───────────────────────────────────────────── */}
        <section className="card gesture-guide-card">
          <div className="card-title">
            <Info size={14} /> Gesture Controls
          </div>
          <div className="guide-items">
            {[
              { icon: '✊', label: 'Fist', action: 'Grab & Move' },
              { icon: '🖐️', label: 'Open Palm', action: 'Release' },
              { icon: '☝️', label: 'Point + Circle', action: 'Rotate' },
              { icon: '☝️', label: 'Point + Swipe', action: 'Scale' },
            ].map((g) => (
              <div key={g.label} className="guide-item">
                <span className="guide-emoji">{g.icon}</span>
                <div>
                  <div className="guide-label">{g.label}</div>
                  <div className="guide-action">{g.action}</div>
                </div>
              </div>
            ))}
          </div>
        </section>
      </aside>
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════════════════════ */
/*  App                                                                       */
/* ═══════════════════════════════════════════════════════════════════════════ */

function App() {
  const { cameraAccess } = useStore();

  return (
    <div className="app-container">
      <HandTracker />

      {!cameraAccess && (
        <div className="loading-screen">
          <div className="spinner" />
          <p>Initialising Hand Tracking… Please allow camera access.</p>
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
