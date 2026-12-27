from typing import List, Optional

from fastapi import APIRouter, Depends, File, Form, UploadFile
from sqlalchemy.orm import Session

from app.api import deps
from app.core.config import settings
from app.exceptions import InvalidFileFormatError
from app.schemas.payslip import (
    PayslipCreate, PayslipList, PayslipOut, PayslipReadResult, PayslipSave, PayTransaction, TransactionChoice,
)
from app.services.payslip import PayslipService

router = APIRouter()


@router.get("/", response_model=PayslipList)
def list_payslips(db: Session = Depends(deps.get_db)):
    """Every payslip, newest first, each checked and matched to the bank, with totals by UK tax year."""
    return PayslipService.list_all(db)


@router.post("/read", response_model=PayslipReadResult)
def read_payslip(
    file: UploadFile = File(..., description="One payslip, as a PDF"),
    password: Optional[str] = Form(default=None),
    db: Session = Depends(deps.get_db),
):
    """Read a payslip PDF and return what was found, to be checked. Neither the file nor the
    figures are saved, and nothing leaves this machine."""
    if not (file.filename or "").lower().endswith(".pdf"):
        raise InvalidFileFormatError("Choose a PDF file.")
    data = file.file.read(settings.MAX_UPLOAD_BYTES + 1)
    if len(data) > settings.MAX_UPLOAD_BYTES:
        raise InvalidFileFormatError(
            f"That file is too big. The most is {settings.MAX_UPLOAD_BYTES // (1024 * 1024)} MB.")
    return PayslipService.read(db, data, password)


@router.post("/", response_model=PayslipOut, status_code=201)
def add_payslip(payload: PayslipCreate, db: Session = Depends(deps.get_db)):
    """Save a payslip's checked figures."""
    return PayslipService.create(db, payload.model_dump())


@router.put("/{payslip_id}", response_model=PayslipOut)
def update_payslip(payslip_id: int, payload: PayslipSave, db: Session = Depends(deps.get_db)):
    return PayslipService.update(db, payslip_id, payload.model_dump())


@router.delete("/{payslip_id}", status_code=204)
def delete_payslip(payslip_id: int, db: Session = Depends(deps.get_db)):
    PayslipService.delete(db, payslip_id)


@router.get("/{payslip_id}/transactions", response_model=List[PayTransaction])
def possible_transactions(payslip_id: int, db: Session = Depends(deps.get_db)):
    """Money in around the pay date, closest amount first, to pick this payslip's payment from."""
    return PayslipService.candidates(db, payslip_id)


@router.put("/{payslip_id}/transaction", response_model=PayslipOut)
def choose_transaction(payslip_id: int, payload: TransactionChoice, db: Session = Depends(deps.get_db)):
    """Match a payslip to a transaction, or send null to go back to finding it automatically."""
    return PayslipService.choose_transaction(db, payslip_id, payload.transaction_id)
