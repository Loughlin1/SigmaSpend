from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.api import deps
from app.schemas.property import PropertyPlan
from app.services.property import PropertyService

router = APIRouter()


@router.get("/", response_model=PropertyPlan)
def get_plan(db: Session = Depends(deps.get_db)):
    """What's been chosen on the Property page; null for anything left at its starting value."""
    return PropertyService.get(db)


@router.put("/", response_model=PropertyPlan)
def update_plan(payload: PropertyPlan, db: Session = Depends(deps.get_db)):
    """Change any of the choices; fields left out are unchanged and null clears one."""
    return PropertyService.update(db, payload.model_dump(exclude_unset=True))
