from sqlalchemy import JSON, Column, DateTime, Integer
from sqlalchemy.sql import func
from app.database.session import Base


class PropertyPlan(Base):
    """Single-row table with what you've typed in on the Property page.

    Only choices that differ from the page's starting values are kept, by field name (see
    schemas/property.py). They're what-ifs that nothing else reads, so they share one column.
    """
    __tablename__ = "property_plans"

    id = Column(Integer, primary_key=True, index=True)
    choices = Column(JSON, nullable=False, default=dict)
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())
