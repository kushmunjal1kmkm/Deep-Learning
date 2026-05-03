from __future__ import annotations
import math
from typing import List
import numpy as np
from .schemas import (
    PhysicsObjectState,
    PhysicsValidationResponse,
    StructureAnalysisRequest,
    StructureComparison,
)


# ──────────────────────────────────────────────────────────────────────────────
# Structural Analysis Engine
# ──────────────────────────────────────────────────────────────────────────────

def _base_area(obj: PhysicsObjectState) -> float:
    """Effective footprint area that resists tipping."""
    sx, sy, sz = [max(0.001, v) for v in obj.scale]
    if obj.object_type == "box":
        return sx * sz
    elif obj.object_type == "sphere":
        r = min(sx, sy, sz) * 0.5
        return math.pi * r * r
    elif obj.object_type == "cylinder":
        r = max(sx, sz) * 0.5
        return math.pi * r * r
    return sx * sz


def _height(obj: PhysicsObjectState) -> float:
    sx, sy, sz = [max(0.001, v) for v in obj.scale]
    if obj.object_type == "box":
        return sy
    elif obj.object_type == "sphere":
        return min(sx, sy, sz)
    elif obj.object_type == "cylinder":
        return sy
    return sy


def _slenderness(obj: PhysicsObjectState) -> float:
    """Height / sqrt(base_area) — classic structural slenderness ratio."""
    base = math.sqrt(max(0.0001, _base_area(obj)))
    h = _height(obj)
    return h / base


def _center_of_mass_height(obj: PhysicsObjectState) -> float:
    _, py, _ = obj.position
    return max(0.0, py + _height(obj) * 0.5)


def _overturning_moment(obj: PhysicsObjectState, g: float = 9.81) -> float:
    """
    M_overturning = W * eccentricity  (lateral CG offset from base center)
    Returns dimensionless moment ratio relative to restoring moment.
    """
    px, py, pz = obj.position
    sx, sy, sz = [max(0.001, v) for v in obj.scale]
    volume = sx * sy * sz
    weight = obj.material_density * volume * g
    h_cg = _center_of_mass_height(obj)
    # Restoring moment = W * (half_base_width)
    half_base = math.sqrt(_base_area(obj)) * 0.5
    restoring = weight * half_base
    # Overturning from lateral offset (assume worst case = current x,z position)
    lateral_offset = math.sqrt(px ** 2 + pz ** 2)
    overturning = weight * lateral_offset
    if restoring < 1e-6:
        return float("inf")
    return overturning / restoring


def _axial_stress(obj: PhysicsObjectState, g: float = 9.81) -> float:
    """σ = F/A — compressive stress from self-weight."""
    sx, sy, sz = [max(0.001, v) for v in obj.scale]
    volume = sx * sy * sz
    weight = obj.material_density * volume * g
    area = _base_area(obj)
    return weight / max(1e-6, area)


def analyze_object(obj: PhysicsObjectState) -> dict:
    slend = _slenderness(obj)
    h_cg = _center_of_mass_height(obj)
    mom_ratio = min(10.0, _overturning_moment(obj))
    stress = _axial_stress(obj)
    base_area = _base_area(obj)

    # Euler buckling load proxy: P_cr ∝ 1/λ²
    buckling_risk = min(1.0, slend ** 2 / 100.0)

    # Stability score [0=bad, 1=good]
    stability = float(np.clip(
        1.0
        - 0.30 * min(slend / 10.0, 1.0)
        - 0.30 * mom_ratio
        - 0.20 * min(h_cg / 5.0, 1.0)
        - 0.20 * buckling_risk,
        0.0, 1.0
    ))

    # Stress risk [0=safe, 1=critical]
    stress_risk = float(np.clip(stress / 50.0, 0.0, 1.0))

    return {
        "slenderness": round(slend, 3),
        "cg_height": round(h_cg, 3),
        "overturning_ratio": round(mom_ratio, 3),
        "axial_stress": round(stress, 3),
        "base_area": round(base_area, 4),
        "buckling_risk": round(buckling_risk, 3),
        "stability_score": round(stability, 3),
        "stress_risk_score": round(stress_risk, 3),
    }


def validate_scene_physics(objects: List[PhysicsObjectState]) -> PhysicsValidationResponse:
    warnings: list[str] = []
    suggestions: list[str] = []

    results = [analyze_object(o) for o in objects]

    for i, (obj, res) in enumerate(zip(objects, results)):
        label = f"Object {i + 1} ({obj.object_type})"
        if res["slenderness"] > 5.0:
            warnings.append(f"{label}: High slenderness ({res['slenderness']:.1f}) — buckling risk.")
            suggestions.append(f"{label}: Widen base or add lateral bracing.")
        if res["overturning_ratio"] > 0.6:
            warnings.append(f"{label}: Overturning moment ratio critical ({res['overturning_ratio']:.2f}).")
            suggestions.append(f"{label}: Move center of mass over base footprint.")
        if res["cg_height"] > 2.0:
            warnings.append(f"{label}: High center of gravity at {res['cg_height']:.1f}m.")
        if res["stress_risk_score"] > 0.6:
            warnings.append(f"{label}: High compressive stress — material failure risk.")
            suggestions.append(f"{label}: Increase cross-section or use denser material.")

    mean_stability = float(np.mean([r["stability_score"] for r in results]))
    mean_stress = float(np.mean([r["stress_risk_score"] for r in results]))

    if not warnings:
        warnings.append("No critical instabilities detected in heuristic analysis.")
    if not suggestions:
        suggestions.append("Design is acceptable — proceed to higher-fidelity FEA simulation.")

    return PhysicsValidationResponse(
        stability_score=round(mean_stability, 3),
        stress_risk_score=round(mean_stress, 3),
        warnings=warnings,
        suggestions=suggestions,
    )


def compare_structures(req: StructureAnalysisRequest) -> StructureComparison:
    """
    Compare two predefined structural configurations:
    - Config A: Stable design (wide base)
    - Config B: Unstable design (narrow base)
    """
    a_results = [analyze_object(o) for o in req.structure_a]
    b_results = [analyze_object(o) for o in req.structure_b]

    a_stability = float(np.mean([r["stability_score"] for r in a_results]))
    b_stability = float(np.mean([r["stability_score"] for r in b_results]))
    a_stress = float(np.mean([r["stress_risk_score"] for r in a_results]))
    b_stress = float(np.mean([r["stress_risk_score"] for r in b_results]))
    a_slend = float(np.mean([r["slenderness"] for r in a_results]))
    b_slend = float(np.mean([r["slenderness"] for r in b_results]))

    winner = "A" if a_stability > b_stability else "B"
    stability_delta = round(abs(a_stability - b_stability), 3)
    stress_delta = round(abs(a_stress - b_stress), 3)

    insight = []
    if a_slend < b_slend:
        insight.append(f"Structure A has lower slenderness ({a_slend:.1f} vs {b_slend:.1f}), reducing buckling risk.")
    else:
        insight.append(f"Structure B has lower slenderness ({b_slend:.1f} vs {a_slend:.1f}), reducing buckling risk.")
    if abs(stability_delta) > 0.1:
        more_stable = "A" if a_stability > b_stability else "B"
        insight.append(f"Structure {more_stable} is {stability_delta:.0%} more stable due to wider base support.")
    if abs(stress_delta) > 0.1:
        lower_stress = "A" if a_stress < b_stress else "B"
        insight.append(f"Structure {lower_stress} has lower compressive stress ({stress_delta:.0%} difference).")

    return StructureComparison(
        structure_a_stability=round(a_stability, 3),
        structure_b_stability=round(b_stability, 3),
        structure_a_stress=round(a_stress, 3),
        structure_b_stress=round(b_stress, 3),
        structure_a_slenderness=round(a_slend, 3),
        structure_b_slenderness=round(b_slend, 3),
        stability_winner=winner,
        stability_delta=stability_delta,
        stress_delta=stress_delta,
        insights=insight,
    )
