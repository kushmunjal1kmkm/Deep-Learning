from typing import List, Literal
from pydantic import BaseModel, Field


ActionLabel = Literal["idle", "create", "grab", "move", "rotate", "scale", "join", "delete", "compare"]


class Landmark(BaseModel):
    x: float
    y: float
    z: float


class FrameLandmarks(BaseModel):
    points: List[Landmark] = Field(min_length=21, max_length=21)


class SequenceRequest(BaseModel):
    frames: List[FrameLandmarks] = Field(min_length=5, max_length=120)


class ActionResponse(BaseModel):
    action: ActionLabel
    confidence: float


class PhysicsObjectState(BaseModel):
    object_type: Literal["box", "sphere", "cylinder"]
    scale: List[float] = Field(min_length=3, max_length=3)
    position: List[float] = Field(min_length=3, max_length=3)
    rotation_euler: List[float] = Field(min_length=3, max_length=3)
    material_density: float = 1.0


class PhysicsValidationRequest(BaseModel):
    objects: List[PhysicsObjectState] = Field(min_length=1)


class PhysicsValidationResponse(BaseModel):
    stability_score: float
    stress_risk_score: float
    warnings: List[str]
    suggestions: List[str]


class StructureAnalysisRequest(BaseModel):
    """Compare two structural configurations side-by-side."""
    structure_a: List[PhysicsObjectState] = Field(min_length=1)
    structure_b: List[PhysicsObjectState] = Field(min_length=1)
    label_a: str = "Wide Base"
    label_b: str = "Narrow Base"


class StructureComparison(BaseModel):
    structure_a_stability: float
    structure_b_stability: float
    structure_a_stress: float
    structure_b_stress: float
    structure_a_slenderness: float
    structure_b_slenderness: float
    stability_winner: Literal["A", "B"]
    stability_delta: float
    stress_delta: float
    insights: List[str]
