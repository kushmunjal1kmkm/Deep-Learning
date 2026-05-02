/**
 * Self-contained Structural Physics Analysis Engine
 * Computes stability scores, stress risk, slenderness, and buckling risk
 * for 3D structural elements — runs entirely in the browser.
 */

export interface StructuralElement {
  type: 'box' | 'cylinder' | 'sphere';
  scale: [number, number, number];
  position: [number, number, number];
  materialDensity?: number;
}

export interface ElementAnalysis {
  slenderness: number;
  cgHeight: number;
  overturningRatio: number;
  axialStress: number;
  baseArea: number;
  bucklingRisk: number;
  stabilityScore: number;
  stressRiskScore: number;
}

export interface PhysicsValidation {
  stabilityScore: number;
  stressRiskScore: number;
  warnings: string[];
  suggestions: string[];
  elementResults: ElementAnalysis[];
}

export interface StructureComparison {
  aStability: number;
  bStability: number;
  aStress: number;
  bStress: number;
  aSlenderness: number;
  bSlenderness: number;
  winner: 'A' | 'B';
  stabilityDelta: number;
  stressDelta: number;
  insights: string[];
}

// ── Helpers ──────────────────────────────────────────────────────────────────

const G = 9.81;

function clamp(v: number, lo: number, hi: number) {
  return Math.max(lo, Math.min(hi, v));
}

function safe(v: number) {
  return Math.max(0.001, v);
}

function footprintArea(el: StructuralElement): number {
  const [sx, , sz] = el.scale.map(safe);
  switch (el.type) {
    case 'box':
      return sx * sz;
    case 'sphere': {
      const r = Math.min(...el.scale.map(safe)) * 0.5;
      return Math.PI * r * r;
    }
    case 'cylinder': {
      const r = Math.max(sx, sz) * 0.5;
      return Math.PI * r * r;
    }
    default:
      return sx * sz;
  }
}

function elHeight(el: StructuralElement): number {
  const [sx, sy, sz] = el.scale.map(safe);
  if (el.type === 'sphere') return Math.min(sx, sy, sz);
  return sy;
}

// ── Per-element analysis ─────────────────────────────────────────────────────

export function analyzeElement(el: StructuralElement): ElementAnalysis {
  const area = footprintArea(el);
  const h = elHeight(el);
  const slend = h / Math.sqrt(Math.max(0.0001, area));
  const cg = Math.max(0, el.position[1] + h * 0.5);

  // Overturning moment ratio
  const [sx, sy, sz] = el.scale.map(safe);
  const density = el.materialDensity ?? 1.0;
  const weight = density * sx * sy * sz * G;
  const halfBase = Math.sqrt(area) * 0.5;
  const restoring = weight * halfBase;
  const [px, , pz] = el.position;
  const lateral = Math.sqrt(px * px + pz * pz);
  const momRatio = restoring < 1e-6 ? 10 : Math.min(10, (weight * lateral) / restoring);

  // Axial stress σ = F/A
  const stress = weight / Math.max(1e-6, area);

  // Euler buckling proxy
  const buckling = Math.min(1.0, (slend * slend) / 100);

  // Composite stability score [0=bad, 1=good]
  const stability = clamp(
    1.0 -
      0.3 * Math.min(slend / 10, 1) -
      0.3 * momRatio -
      0.2 * Math.min(cg / 5, 1) -
      0.2 * buckling,
    0,
    1,
  );

  const stressRisk = clamp(stress / 50, 0, 1);

  return {
    slenderness: +slend.toFixed(3),
    cgHeight: +cg.toFixed(3),
    overturningRatio: +momRatio.toFixed(3),
    axialStress: +stress.toFixed(3),
    baseArea: +area.toFixed(4),
    bucklingRisk: +buckling.toFixed(3),
    stabilityScore: +stability.toFixed(3),
    stressRiskScore: +stressRisk.toFixed(3),
  };
}

// ── Full structure validation ────────────────────────────────────────────────

export function validateStructure(elements: StructuralElement[]): PhysicsValidation {
  const results = elements.map(analyzeElement);
  const warnings: string[] = [];
  const suggestions: string[] = [];

  results.forEach((r, i) => {
    const label = `Element ${i + 1} (${elements[i].type})`;
    if (r.slenderness > 5)
      warnings.push(`${label}: High slenderness (${r.slenderness.toFixed(1)}) — buckling risk`);
    if (r.slenderness > 5)
      suggestions.push(`${label}: Widen base or add lateral bracing`);
    if (r.overturningRatio > 0.6)
      warnings.push(`${label}: Overturning moment critical (${r.overturningRatio.toFixed(2)})`);
    if (r.overturningRatio > 0.6)
      suggestions.push(`${label}: Move center of mass over base footprint`);
    if (r.cgHeight > 2)
      warnings.push(`${label}: High center of gravity at ${r.cgHeight.toFixed(1)}m`);
    if (r.stressRiskScore > 0.6) {
      warnings.push(`${label}: High compressive stress — material failure risk`);
      suggestions.push(`${label}: Increase cross-section or use stronger material`);
    }
  });

  const avg = (arr: number[]) => arr.reduce((a, b) => a + b, 0) / arr.length;

  if (!warnings.length) warnings.push('No critical instabilities detected');
  if (!suggestions.length) suggestions.push('Design is structurally sound');

  return {
    stabilityScore: +avg(results.map((r) => r.stabilityScore)).toFixed(3),
    stressRiskScore: +avg(results.map((r) => r.stressRiskScore)).toFixed(3),
    warnings,
    suggestions,
    elementResults: results,
  };
}

// ── Side-by-side comparison ──────────────────────────────────────────────────

export function compareStructures(
  aEls: StructuralElement[],
  bEls: StructuralElement[],
): StructureComparison {
  const aR = aEls.map(analyzeElement);
  const bR = bEls.map(analyzeElement);
  const avg = (arr: number[]) => arr.reduce((a, b) => a + b, 0) / arr.length;

  const aStab = avg(aR.map((r) => r.stabilityScore));
  const bStab = avg(bR.map((r) => r.stabilityScore));
  const aStr = avg(aR.map((r) => r.stressRiskScore));
  const bStr = avg(bR.map((r) => r.stressRiskScore));
  const aSl = avg(aR.map((r) => r.slenderness));
  const bSl = avg(bR.map((r) => r.slenderness));

  const winner: 'A' | 'B' = aStab > bStab ? 'A' : 'B';
  const stabDelta = +Math.abs(aStab - bStab).toFixed(3);
  const strDelta = +Math.abs(aStr - bStr).toFixed(3);

  const insights: string[] = [];
  const lowerSl = aSl < bSl ? 'A' : 'B';
  insights.push(
    `Structure ${lowerSl} has lower slenderness (${Math.min(aSl, bSl).toFixed(1)} vs ${Math.max(aSl, bSl).toFixed(1)}), reducing buckling risk`,
  );
  if (stabDelta > 0.05)
    insights.push(
      `Structure ${winner} is ${(stabDelta * 100).toFixed(0)}% more stable due to better base support`,
    );
  if (strDelta > 0.05) {
    const lower = aStr < bStr ? 'A' : 'B';
    insights.push(
      `Structure ${lower} has ${(strDelta * 100).toFixed(0)}% lower compressive stress`,
    );
  }

  return {
    aStability: +aStab.toFixed(3),
    bStability: +bStab.toFixed(3),
    aStress: +aStr.toFixed(3),
    bStress: +bStr.toFixed(3),
    aSlenderness: +aSl.toFixed(3),
    bSlenderness: +bSl.toFixed(3),
    winner,
    stabilityDelta: stabDelta,
    stressDelta: strDelta,
    insights,
  };
}
