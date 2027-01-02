import datetime
from typing import List, Optional

from pydantic import BaseModel, ConfigDict, field_serializer


class TransferSummary(BaseModel):
    unmatched: int  # transfers whose other side isn't here
    likely: int  # of those, how many might match an uncategorised transaction


class TransferSide(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    date: datetime.date
    description: str
    amount: float
    account_name: Optional[str] = None
    category_name: Optional[str] = None

    @field_serializer('date')
    def serialize_date(self, dt: datetime.date, _info) -> str:
        return dt.strftime("%d/%m/%Y")


class TransferOption(TransferSide):
    file_id: int  # the transaction to file under `category_id` to match the two
    category_id: int


class TransferMatch(BaseModel):
    status: Optional[str] = None  # "matched", "unmatched", or null if it isn't a transfer
    other: Optional[TransferSide] = None
    options: List[TransferOption] = []


class TransferSuggestion(BaseModel):
    """Two transactions that look like one transfer. Filing `file_ids` under `category_id`
    matches them; with none to file, they need linking, or `reason` is "savings"."""
    reason: str  # "elsewhere", "savings", "amount", "late" or "unfiled"
    money_out: TransferSide
    money_in: TransferSide
    file_ids: List[int]
    category_id: Optional[int] = None
    days: int
    difference: float


class MissingTransfer(TransferSide):
    is_income: bool


class MissingTransfers(BaseModel):
    account_id: int
    account_name: Optional[str] = None
    month: str  # "2026-03"
    transfers: List[MissingTransfer]
    quiet_accounts: List[str]  # accounts with no transactions at all that month


class UncertainMatch(BaseModel):
    money_out: TransferSide
    money_in: TransferSide
    others: List[TransferSide]


class TransferCheck(BaseModel):
    transfers: int
    matched: int  # pairs
    category_id: Optional[int] = None  # the Transfers category, if there is one
    suggestions: List[TransferSuggestion]
    unfiled: List[TransferSuggestion]
    missing: List[MissingTransfers]
    uncertain: List[UncertainMatch]


class TransferLink(BaseModel):
    money_out_id: int
    money_in_id: int
