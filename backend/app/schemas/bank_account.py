# app/schemas/bank_account.py
from pydantic import BaseModel
from datetime import datetime
from typing import Optional, Dict, Any

class BankAccountBase(BaseModel):
    account_name: str
    bank_name: str
    amount_style: str = "single_column"
    mappings: Dict[str, Any]
    invert_amounts: bool
    is_savings: bool = False

class BankAccountCreate(BankAccountBase):
    pass

class BankAccountUpdate(BaseModel):
    account_name: Optional[str] = None
    bank_name: Optional[str] = None
    amount_style: Optional[str] = None
    mappings: Optional[Dict[str, Any]] = None
    is_active: Optional[bool] = None
    invert_amounts: Optional[bool] = None
    is_savings: Optional[bool] = None

class BankAccountResponse(BankAccountBase):
    id: int
    account_id: int
    created_at: datetime
    is_active: bool

    class Config:
        from_attributes = True
