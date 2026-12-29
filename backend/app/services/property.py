import logging

from sqlalchemy.orm import Session

from app.models.property_plan import PropertyPlan

# Prices, savings and income are confidential: log that it changed, never the values.
logger = logging.getLogger("sigmaspend")


class PropertyService:
    @staticmethod
    def get(db: Session) -> dict:
        row = db.query(PropertyPlan).first()
        return dict(row.choices or {}) if row else {}

    @staticmethod
    def update(db: Session, changes: dict) -> dict:
        """Apply a partial update. None clears a choice."""
        row = db.query(PropertyPlan).first()
        if not row:
            row = PropertyPlan(choices={})
            db.add(row)
        # A new dict, so SQLAlchemy sees the JSON column change.
        row.choices = {k: v for k, v in {**(row.choices or {}), **changes}.items() if v is not None}
        db.commit()
        logger.info("Updated the property plan")
        return dict(row.choices)
