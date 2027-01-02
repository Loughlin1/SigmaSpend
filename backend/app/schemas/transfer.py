import datetime
from typing import List, Optional

from pydantic import BaseModel, field_serializer


class TransferSummary(BaseModel):
    unmatched: int  # transfers whose other side isn't here
    likely: int  # of those, how many might match an uncategorised transaction


class TransferSide(BaseModel):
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
