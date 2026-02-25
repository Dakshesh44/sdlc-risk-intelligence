from typing import Optional

from fastapi import APIRouter
from pydantic import Field

from backend.schemas.project_schema import ProjectInput
from backend.services.implementation_planner import generate_implementation_plan
from backend.services.risk_engine import run_risk_engine

router = APIRouter()


class ImplementationPlanRequest(ProjectInput):
    recommended_model: Optional[str] = Field(default=None)


@router.post("/implementation-plan")
def implementation_plan(data: ImplementationPlanRequest):
    recommended_model = data.recommended_model

    if not recommended_model:
        prediction = run_risk_engine(data)
        recommended_model = str(prediction.get("recommended", "Hybrid"))

    plan = generate_implementation_plan(data, recommended_model)
    return {
        **plan,
        "recommended_model": recommended_model,
    }
