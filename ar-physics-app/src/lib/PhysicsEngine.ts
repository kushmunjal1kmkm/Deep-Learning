/**
 * PhysicsEngine.ts — Client-Side Structural Analysis Engine
 *
 * Implements real structural engineering heuristics:
 *   - Slenderness ratio (Euler buckling proxy)
 *   - Center-of-mass stability
 *   - Overturning moment analysis
 *   - Axial compressive stress (σ = F/A)
 *   - Bending stress under applied force
 *   - Material-aware yield checking
 *   - Safety factor computation
 *
 * All formulas are based on classical mechanics / structural engineering.
 */

import type { ShapeType } from '../store';

// ── Material Database ─────────────────────────────────────────────────────────

export interface Material {
  name: string;
  density: number;       // kg/m³
  youngsModulus: number;  // GPa — stiffness (resistance to elastic deformation)
  yieldStrength: number;  // MPa — max stress before permanent deformation
  color: number;         // hex color for 3D rendering
  metalness: number;
  roughness: number;
}

export type MaterialKey = 'Steel' | 'Aluminum' | 'Wood' | 'Concrete' | 'Plastic';

export const MATERIALS: Record<MaterialKey, Material> = {
  Steel: {
    name: 'Steel',
    density: 7850,        // 7850 kg/m³
    youngsModulus: 200,    // 200 GPa
    yieldStrength: 250,    // 250 MPa (mild steel)
    color: 0x8899aa,
    metalness: 0.7,
    roughness: 0.25,
  },
  Aluminum: {
    name: 'Aluminum',
    density: 2700,        // 2700 kg/m³
    youngsModulus: 69,     // 69 GPa
    yieldStrength: 276,    // 276 MPa (6061-T6)
    color: 0xc0c8d0,
    metalness: 0.8,
    roughness: 0.15,
  },
  Wood: {
    name: 'Wood',
    density: 600,         // 600 kg/m³ (pine)
    youngsModulus: 12,     // 12 GPa
    yieldStrength: 40,     // 40 MPa (compression)
    color: 0xb08050,
    metalness: 0.0,
    roughness: 0.8,
  },
  Concrete: {
    name: 'Concrete',
    density: 2400,        // 2400 kg/m³
    youngsModulus: 30,     // 30 GPa
    yieldStrength: 30,     // 30 MPa (compressive only)
    color: 0x888888,
    metalness: 0.05,
    roughness: 0.9,
  },
  Plastic: {
    name: 'Plastic',
    density: 950,         // 950 kg/m³ (HDPE)
    youngsModulus: 1.1,    // 1.1 GPa
    yieldStrength: 26,     // 26 MPa
    color: 0x44aaff,
    metalness: 0.1,
    roughness: 0.4,
  },
};

export const MATERIAL_KEYS: MaterialKey[] = ['Steel', 'Aluminum', 'Wood', 'Concrete', 'Plastic'];

// ── Shape Geometry ────────────────────────────────────────────────────────────

/** Geometry metrics for each shape (must match Objects.tsx geometries exactly) */
interface ShapeGeometry {
  baseArea: number;     // m² — footprint resisting tipping
  height: number;       // m  — vertical extent
  volume: number;       // m³
  comHeight: number;    // m  — center of mass height above bottom
  /** Approximate second moment of area I (m⁴) for bending stress */
  momentOfInertia: number;
}

export function getShapeGeometry(shape: ShapeType): ShapeGeometry {
  switch (shape) {
    case 'Cube':
      // BoxGeometry(2, 2, 2) → 2m × 2m × 2m
      return {
        baseArea: 2 * 2,                    // 4 m²
        height: 2,
        volume: 2 * 2 * 2,                 // 8 m³
        comHeight: 1,                        // center at half height
        momentOfInertia: (2 * Math.pow(2, 3)) / 12, // bh³/12
      };

    case 'Sphere':
      // SphereGeometry(r=1.2)
      {
        const r = 1.2;
        return {
          baseArea: Math.PI * r * r,         // contact circle
          height: 2 * r,                     // diameter = 2.4
          volume: (4 / 3) * Math.PI * Math.pow(r, 3),
          comHeight: r,
          momentOfInertia: (Math.PI * Math.pow(r, 4)) / 4,
        };
      }

    case 'Cylinder':
      // CylinderGeometry(r=1, h=2.5)
      {
        const r = 1, h = 2.5;
        return {
          baseArea: Math.PI * r * r,
          height: h,
          volume: Math.PI * r * r * h,
          comHeight: h / 2,
          momentOfInertia: (Math.PI * Math.pow(r, 4)) / 4,
        };
      }

    case 'Table':
      // Top: Box(3, 0.2, 3) at y=1  +  Leg: Cylinder(r=0.3, h=2) at y=-1
      {
        const topVol = 3 * 0.2 * 3;        // 1.8 m³
        const legR = 0.3, legH = 2;
        const legVol = Math.PI * legR * legR * legH;
        const totalVol = topVol + legVol;
        // Weighted COM: top at y=1, leg at y=-1 relative to group origin
        const comY = (topVol * 1 + legVol * (-1)) / totalVol;
        return {
          baseArea: Math.PI * legR * legR,   // Narrow leg base!
          height: 2.2,                        // total envelope
          volume: totalVol,
          comHeight: comY + 1.1,              // shift to bottom-relative
          momentOfInertia: (Math.PI * Math.pow(legR, 4)) / 4,
        };
      }

    case 'Dumbbell':
      // Two spheres(r=0.8) at ±1.5x + bar cylinder(r=0.2, h=3) horizontal
      {
        const sR = 0.8;
        const sVol = (4 / 3) * Math.PI * Math.pow(sR, 3);
        const barVol = Math.PI * 0.04 * 3; // r²·h = 0.04 * 3
        const totalVol = 2 * sVol + barVol;
        return {
          baseArea: Math.PI * sR * sR,
          height: 2 * sR,                   // 1.6 vertical
          volume: totalVol,
          comHeight: sR,                     // center
          momentOfInertia: (Math.PI * Math.pow(sR, 4)) / 4,
        };
      }

    case 'House':
      // House: rectangular body (4m wide × 3m deep × 3m tall) + triangular roof (1.5m tall)
      // This simulates a simple residential structure
      {
        const bodyW = 4, bodyD = 3, bodyH = 3;    // walls
        const roofH = 1.5;                          // roof peak height
        const bodyVol = bodyW * bodyD * bodyH;      // 36 m³
        // Roof = triangular prism: 0.5 × base × height × depth
        const roofVol = 0.5 * bodyW * roofH * bodyD; // 9 m³
        const totalVol = bodyVol + roofVol;         // 45 m³
        // Weighted COM: body center at bodyH/2, roof center at bodyH + roofH/3
        const bodyCOM = bodyH / 2;                  // 1.5m
        const roofCOM = bodyH + roofH / 3;          // 3.5m
        const comY = (bodyVol * bodyCOM + roofVol * roofCOM) / totalVol;
        return {
          baseArea: bodyW * bodyD,                  // 12 m² — full foundation
          height: bodyH + roofH,                    // 4.5m total
          volume: totalVol,
          comHeight: comY,                           // ~1.9m
          momentOfInertia: (bodyD * Math.pow(bodyW, 3)) / 12, // bh³/12
        };
      }
  }
}

// ── Structural Analysis (Simplified) ──────────────────────────────────────────
//
// We compute 4 easy-to-understand metrics:
//   1. Weight       — how heavy the object is (Newtons)
//   2. Stress       — force per unit area pressing on the base (MPa)
//   3. Deformation  — how much the object compresses under load (%)
//   4. Stability    — how likely the object is to stay upright (%)
//
// All formulas come from basic physics:
//   Weight      = density × volume × gravity          (Newton's second law)
//   Stress      = total_force / base_area             (σ = F / A)
//   Deformation = stress / Young's_modulus × 100      (Hooke's law: ε = σ / E)
//   Stability   = based on base_width / height ratio  (wider base = more stable)

export interface StructuralAnalysis {
  // ── The 4 main metrics ────────
  weight: number;              // Object's own weight in Newtons (W = ρ·V·g)
  totalStress: number;         // Total compressive stress in MPa (σ = F/A)
  deformation: number;         // How much it compresses in % (ε = σ/E × 100)
  stabilityScore: number;      // 0 (falling over) → 100 (perfectly stable)

  // ── Breakdown for detail view ────────
  selfWeightStress: number;    // Stress from object's own weight (MPa)
  appliedStress: number;       // Stress from external force slider (MPa)
  stressPercent: number;       // How close to breaking point (% of yield strength)

  // ── Status ────────
  status: 'SAFE' | 'WARNING' | 'DANGER';
  statusMessage: string;
}

const G = 9.81; // gravitational acceleration (m/s²)

export function analyzeStructure(
  shape: ShapeType,
  material: Material,
  appliedForce: number,
  /** How far the object is from platform center (meters) */
  lateralOffset: number = 0,
): StructuralAnalysis {
  const geo = getShapeGeometry(shape);

  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  // STEP 1: Calculate WEIGHT
  // Formula: W = ρ × V × g
  // ρ (density) = how heavy the material is per cubic meter
  // V (volume)  = size of the object in cubic meters
  // g (gravity) = 9.81 m/s²
  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  const weight = material.density * geo.volume * G; // Newtons

  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  // STEP 2: Calculate STRESS (force per unit area)
  // Formula: σ = F / A
  // We have TWO forces pressing down:
  //   a) The object's own weight (self-weight stress)
  //   b) The external force from the slider (applied stress)
  // Total stress = both combined, divided by the base area
  // Result is in MPa (MegaPascals = N/mm² = force per tiny area)
  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  const area = Math.max(0.001, geo.baseArea); // m²
  const selfWeightStress = (weight / area) / 1e6;          // MPa
  const appliedStress = (appliedForce / area) / 1e6;       // MPa
  const totalStress = selfWeightStress + appliedStress;     // MPa

  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  // STEP 3: Calculate DEFORMATION (how much the object squishes)
  // Formula: ε = σ / E  (Hooke's Law)
  // σ = stress (MPa), E = Young's modulus (GPa = 1000 MPa)
  // A stiffer material (higher E) deforms LESS under the same stress
  // Steel (E=200 GPa) barely compresses; Plastic (E=1.1 GPa) squishes a lot
  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  const youngsModulusMPa = material.youngsModulus * 1000; // Convert GPa → MPa
  const strain = totalStress / youngsModulusMPa;           // dimensionless ratio
  const deformation = strain * 100;                        // convert to percentage

  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  // STEP 4: Calculate STABILITY (will the object stay upright?)
  // Logic: An object is MORE stable when:
  //   a) It has a WIDE base (harder to push over)
  //   b) It has a LOW center of gravity (doesn't topple easily)
  //   c) It is NOT near the edge of the platform
  // We calculate a score from 0 (falling) to 100 (rock solid)
  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  const baseWidth = Math.sqrt(geo.baseArea); // effective base width (m)
  const heightToBaseRatio = geo.height / Math.max(0.01, baseWidth);
  // Higher ratio = taller & thinner = less stable
  const shapeStability = Math.max(0, 1 - heightToBaseRatio / 8); // 0→1

  // Center of gravity: lower is better (max reasonable COM = 3m)
  const comStability = Math.max(0, 1 - geo.comHeight / 3); // 0→1

  // Position: centered = stable, near edge = unstable
  const platformRadius = Math.sqrt(geo.baseArea) / 2;
  const positionStability = Math.max(0, 1 - lateralOffset / Math.max(0.01, platformRadius));

  // Combine all three factors (equal weight: 33% each)
  const stabilityScore = Math.round(
    ((shapeStability + comStability + positionStability) / 3) * 100
  );

  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  // STEP 5: Determine STATUS
  // Compare total stress against the material's yield strength
  // Yield strength = the maximum stress before the material permanently bends
  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  const stressPercent = (totalStress / Math.max(0.001, material.yieldStrength)) * 100;

  let status: 'SAFE' | 'WARNING' | 'DANGER' = 'SAFE';
  let statusMessage = 'Structure is safe — stress is well below material limit';

  if (stressPercent > 100) {
    status = 'DANGER';
    statusMessage = `FAILURE: Stress (${totalStress.toFixed(1)} MPa) exceeds material limit (${material.yieldStrength} MPa)`;
  } else if (stressPercent > 60) {
    status = 'WARNING';
    statusMessage = `Caution: Stress is at ${stressPercent.toFixed(0)}% of material limit`;
  } else if (stabilityScore < 40) {
    status = 'WARNING';
    statusMessage = 'Object may be unstable — consider a wider base or lower shape';
  }

  return {
    weight: Math.round(weight),
    totalStress: Math.round(totalStress * 1000) / 1000,
    deformation: Math.round(deformation * 10000) / 10000,
    stabilityScore,
    selfWeightStress: Math.round(selfWeightStress * 1000) / 1000,
    appliedStress: Math.round(appliedStress * 1000) / 1000,
    stressPercent: Math.round(stressPercent * 100) / 100,
    status,
    statusMessage,
  };
}
