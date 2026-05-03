from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .gesture_model import RuleBasedGestureModel
from .physics import validate_scene_physics, compare_structures
from .schemas import (
    ActionResponse,
    PhysicsValidationRequest,
    PhysicsValidationResponse,
    SequenceRequest,
    StructureAnalysisRequest,
    StructureComparison,
)

app = FastAPI(title="Structural Gesture Analysis API", version="1.0.0")
model = RuleBasedGestureModel()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@app.post("/predict-action", response_model=ActionResponse)
def predict_action(payload: SequenceRequest) -> ActionResponse:
    action, confidence = model.predict(payload.frames)
    return ActionResponse(action=action, confidence=confidence)


@app.post("/physics/validate", response_model=PhysicsValidationResponse)
def physics_validate(payload: PhysicsValidationRequest) -> PhysicsValidationResponse:
    return validate_scene_physics(payload.objects)


@app.post("/physics/compare", response_model=StructureComparison)
def physics_compare(payload: StructureAnalysisRequest) -> StructureComparison:
    """
    Compare two structural configurations (e.g., wide-base vs narrow-base).
    Returns detailed stability, stress, and slenderness comparison with insights.
    """
    return compare_structures(payload)
