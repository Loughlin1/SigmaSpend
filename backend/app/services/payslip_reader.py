"""Reads the figures out of a payslip PDF, on this machine and without AI.

There's no single payslip layout, so this looks for common UK labels ("PAYE", "Nat. Ins.",
"Net Pay") and takes the amount beside or under each. Column headings tell this period's
amounts from year-to-date ones. Nothing is guessed: a label with more than one possible
amount is reported as unclear and left empty, with the amounts it could be. Never log what's read here.
"""
import io
import re
from dataclasses import dataclass, field
from datetime import date, datetime
from decimal import Decimal
from typing import Dict, List, Optional, Set, Tuple

import pdfplumber
from pdfminer.pdfdocument import PDFPasswordIncorrect

from app.exceptions import BadRequestError

MAX_PAGES = 5
MONEY_FIELDS = ("gross_pay", "income_tax", "national_insurance", "pension_employee", "pension_employer", "net_pay",
                "taxable_pay")
FIELDS = ("employer", "pay_date", "period", *MONEY_FIELDS, "tax_code", "ni_code")

LINE_TOLERANCE = 3     # points between words on the same line
ALIGN = 10             # points a column's edge may be out by
BELOW = 30             # how far under a label its value may be
HEADING_REACH = 40     # a heading stops applying after a gap this big

AMOUNT = re.compile(r"^[-(]?£?-?(?:\d{1,3}(?:,\d{3})+|\d+)\.\d{2}[-)]?$")
_X = re.IGNORECASE | re.VERBOSE


def _rx(pattern: str):
    return re.compile(pattern, _X)


HEADINGS = [
    ("ytd", _rx(r"^(ytd|(total[s]?\ |amount\ |value\ )?(year[\ -])?to[\ -]date|cumulative|this\ year)"
                r"(\ (ytd|amount|value|totals?|balances?))?$|^(amount|total|value)\ ytd$")),
    ("rate", _rx(r"^(rate|units?|hours|qty|quantity|units?/hours|hours/units?)$")),
    ("employer", _rx(r"^employer'?s?'?\ (contributions?|costs?|payments?)$")),
    ("deductions", _rx(r"^(employee\ )?deductions?$")),
    ("payments", _rx(r"^(payments?|earnings|pay\ and\ allowances|allowances|pay\ elements?)$")),
    ("period", _rx(r"^(this\ (period|month|week|pay)|current(\ period)?|amount|value|description|details)$")),
]

THIS_PERIOD = _rx(r"\b(this|current)\ (period|month|week)\b")
TO_DATE = _rx(r"\b(to\ date|ytd|td|cumulative|previous|brought\ forward)\b")
EMPLOYER_SIDE = _rx(r"\b(employer'?s?|er|ers|company|secondary)\b")
PENSION = _rx(r"\b(pensions?|avcs?|nest|superannuation)\b")
# In the UK, PAYE ("Pay As You Earn") tax is income tax, and NIC is National Insurance contributions.
INCOME_TAX = _rx(r"\b(paye|income\ tax)\b|^((total|less|your|employee'?s?'?)\ )?tax\b(?!\ (period|month|week|year)\b)")
NATIONAL_INSURANCE = _rx(r"\b(national\ insurance|nat\.?\ ?ins(urance)?|nics?|nic's|ni)\b")
# Labels that mention tax or NI but aren't the amount taken: codes, references, the pay they're worked out on.
NOT_TAKEN = _rx(r"\b(code|ref|reference|number|no|office|district|free|basis|relief|rate|gross|earnings|pay|taxable|"
                r"able|savings?)\b|\b(category|cat|letter|table)\b(?!\W+[a-z]\b)")
TAXABLE = _rx(r"^(paye\ |total\ )?taxable(\ gross)?(\ (pay|earnings|income))?$|^(gross|pay|earnings)(\ pay)?\ (for|subject\ to)\ (paye\ )?(tax|paye)$")
GROSS = [_rx(r"^(total\ )?gross(\ (pay|earnings|salary|wages))?$"),
         _rx(r"^total\ (payments?|pay|earnings|pay\ and\ allowances)$")]
NET = [_rx(r"^(total\ )?net(\ (pay|payment|amount|wages|salary))?(\ (paid|due))?$|^take[\ -]home(\ pay)?$"),
       _rx(r"^(amount\ paid|total\ paid|payment\ amount|bacs(\ payment)?|paid\ by\ bacs)$")]
OTHER_DEDUCTION = _rx(
    r"\b(student\ loan|post\ ?grad(uate)?\ loan|union|unison|cycle|bike|childcare|give\ as\ you\ earn|gaye|"
    r"payroll\ giving|attachment|season\ ticket|healthcare|medical|dental|share\ ?save|sharesave|"
    r"share\ (scheme|incentive)|holiday\ purchase|loan)\b")
NOT_A_DEDUCTION = _rx(r"^(sub\ ?)?total|deductions?$|\b(net|gross|taxable|nic?able|pensionable|earnings|balance)\b")
SACRIFICE = _rx(r"\b(sal(ary)?\.?\ (sacrifice|sac|exchange)|smart)\b")

PAY_DATE = [_rx(r"^(pay(ment)?\ date|date\ paid|date\ of\ payment|paid\ on)\b\W*"), _rx(r"^date\b\W*")]
PERIOD = [_rx(r"^pay\ period\b\W*"), _rx(r"^(tax\ (period|month)|period(\ end(ing)?)?|month)\b\W*")]
# A code printed after (or under) its label: "Tax Code: 1257L M1", "NI Category A".
CODES = {
    "tax_code": (_rx(r"^(paye\ )?tax\ code\b\W*"),
                 re.compile(r"^[SC]?(?:K?\d{1,5}[LMNT]?|BR|D[0-8]|0T|NT)(?:\s?/?\s?(?:W1/M1|W1|M1|X))?(?=\s|$)", re.I)),
    "ni_code": (_rx(r"^(ni|nic|national\ insurance)\ (category|cat|code|letter|table)(\ (letter|code))?\b\W*"),
                re.compile(r"^[A-Z](?=\s|$)", re.I)),
}
EMPLOYER = _rx(r"^(employer|company)(\ name)?\s*(:\s*|$)")
COMPANY_NAME = _rx(r"\w\W+(ltd|limited|plc|llp|cic)\.?$")
OTHER_LABEL = _rx(r"\b(employee|name|number|no|ref|reference|code|department|date|period|method|address|payroll)\b\W*$")

DATE = re.compile(r"\b(\d{1,2}[/.-]\d{1,2}[/.-](?:\d{4}|\d{2})|\d{4}-\d{2}-\d{2}|"
                  r"\d{1,2}(?:st|nd|rd|th)?[ -][A-Za-z]{3,9}[ ,-]{1,2}\d{4})\b")
MONTH_OR_NUMBER = re.compile(r"\d|\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)", re.IGNORECASE)


@dataclass
class Cell:
    text: str
    x0: float
    x1: float
    amount: Optional[Decimal] = None


@dataclass
class Line:
    y: float
    cells: List[Cell]


@dataclass
class Heading:
    kind: str
    x0: float
    x1: float
    y: float  # moved down as rows under it are read


@dataclass
class Reading:
    has_text: bool = True
    fields: Dict[str, dict] = field(default_factory=dict)
    deductions: List[dict] = field(default_factory=list)
    pension_before_gross: bool = False


class PasswordNeeded(Exception):
    pass


# ── From PDF to lines of cells ────────────────────────────────────────────
def _amount(text: str) -> Optional[Decimal]:
    if not AMOUNT.match(text):
        return None
    value = Decimal(re.sub(r"[^\d.]", "", text))
    return -value if re.search(r"[-(]", text) else value


def _cells(words: List[dict]) -> List[Cell]:
    """Words close together make one cell; every amount is a cell of its own."""
    cells: List[Cell] = []
    joinable = False
    for w in words:
        text = w["text"].strip()
        if text in ("", "£", "|"):
            joinable = joinable and text != "|"
            continue
        amount = _amount(text)
        if amount is not None:
            cells.append(Cell(text, w["x0"], w["x1"], amount))
            joinable = False
            continue
        gap = max(5.0, 0.8 * (w["bottom"] - w["top"]))
        if joinable and w["x0"] - cells[-1].x1 <= gap:
            cells[-1].text += f" {text}"
            cells[-1].x1 = w["x1"]
        else:
            cells.append(Cell(text, w["x0"], w["x1"]))
        joinable = True
    return cells


def _lines(pdf) -> List[Line]:
    lines: List[Line] = []
    offset = 0.0
    for page in pdf.pages[:MAX_PAGES]:
        rows: List[Tuple[float, List[dict]]] = []
        words = page.extract_words(x_tolerance=1.5, y_tolerance=3)
        for w in sorted(words, key=lambda w: (w["top"] + w["bottom"]) / 2):
            middle = (w["top"] + w["bottom"]) / 2
            if rows and middle - rows[-1][0] <= LINE_TOLERANCE:
                rows[-1][1].append(w)
            else:
                rows.append((middle, [w]))
        for y, row in rows:
            cells = _cells(sorted(row, key=lambda w: w["x0"]))
            if cells:
                lines.append(Line(y + offset, cells))
        offset += float(page.height)
    return lines


# ── Labels ────────────────────────────────────────────────────────────────
def _clean(text: str) -> str:
    text = text.replace("’", "'").replace("(£)", "").replace("£", "")
    return re.sub(r"\s+", " ", text).strip(" :.-*")


def _heading_kind(text: str) -> Optional[str]:
    label = _clean(text)
    return next((kind for kind, rx in HEADINGS if rx.match(label)), None)


def _classify(text: str, sections: Set[str]) -> Optional[Tuple[str, int]]:
    """The figure a label names and how good a match it is (0 best), or None."""
    label = _clean(THIS_PERIOD.sub("", _clean(text)))
    if not label or TO_DATE.search(label):
        return None
    employer_side = "employer" in sections or bool(EMPLOYER_SIDE.search(label))
    if PENSION.search(label):
        return ("pension_employer" if employer_side else "pension_employee"), 0
    if employer_side:
        return None
    if TAXABLE.match(label):
        return "taxable_pay", 0
    # "P.A.Y.E." and "N.I.C." read the same as "PAYE" and "NIC".
    plain = re.sub(r"(?<=\b\w)\.", "", label)
    tax, ni = INCOME_TAX.search(plain), NATIONAL_INSURANCE.search(plain)
    if tax or ni:
        # Tax and NI added together is neither one.
        if (tax and ni) or NOT_TAKEN.search(plain):
            return None
        return ("income_tax" if tax else "national_insurance"), int(plain.lower().startswith("total"))
    for name, patterns in (("gross_pay", GROSS), ("net_pay", NET)):
        for tier, rx in enumerate(patterns):
            if rx.match(label):
                return name, tier
    if NOT_A_DEDUCTION.search(label):
        return None
    if "deductions" in sections or (OTHER_DEDUCTION.search(label) and "payments" not in sections):
        return "deduction", 0
    return None


def _is_label(text: str) -> bool:
    return bool(_classify(text, set()) or EMPLOYER.match(text) or OTHER_LABEL.search(text)
                or any(rx.match(text) for rx in (*PAY_DATE, *PERIOD)))


def _parse_date(text: str) -> Optional[date]:
    m = DATE.search(text)
    if not m:
        return None
    raw = re.sub(r"(?<=\d)(st|nd|rd|th)\b", "", m.group(1))
    raw = re.sub(r"[ /.,-]+", " ", raw)
    for fmt in ("%d %m %Y", "%d %m %y", "%Y %m %d", "%d %b %Y", "%d %B %Y"):
        try:
            return datetime.strptime(raw, fmt).date()
        except ValueError:
            continue
    return None


def _overlaps(a, b, slack: float = ALIGN) -> bool:
    return a.x0 <= b.x1 + slack and b.x0 <= a.x1 + slack


# ── The reader ────────────────────────────────────────────────────────────
class _Reader:
    def __init__(self, lines: List[Line]):
        self.lines = lines
        self.headings: List[Heading] = []
        # field → tier → the distinct values seen
        self.seen: Dict[str, Dict[int, list]] = {}
        self.to_date: Dict[str, list] = {}  # field → the year-to-date amounts seen
        self.labels: Dict[tuple, str] = {}  # (field, value) → the label it was printed with
        self.deductions: List[dict] = []
        self.sacrifice = False

    def _add(self, name: str, tier: int, value, label: str = "") -> None:
        values = self.seen.setdefault(name, {}).setdefault(tier, [])
        if value not in values:
            values.append(value)
        self.labels.setdefault((name, value), label)

    def _options(self, name: str) -> List[dict]:
        """Every value an unclear field could be, likeliest first."""
        tiers = self.seen.get(name, {})
        current = list(dict.fromkeys(v for tier in sorted(tiers) for v in tiers[tier]))
        to_date = [v for v in self.to_date.get(name, []) if v not in current]
        return [{"value": v, "label": self.labels.get((name, v), ""), "to_date": v in to_date}
                for v in (*current, *to_date)]

    def _update_headings(self, line: Line) -> None:
        """Take in any column or section headings on a line."""
        self.headings = [h for h in self.headings if line.y - h.y <= HEADING_REACH]
        if any(c.amount is not None for c in line.cells):
            return
        found = [(k, c) for c in line.cells if (k := _heading_kind(c.text))]
        if not found:
            return
        left, right = min(c.x0 for _, c in found), max(c.x1 for _, c in found)
        # Headings printed on two lines work together; otherwise new ones replace those above.
        self.headings = [h for h in self.headings
                         if h.x1 < left or h.x0 > right or line.y - h.y <= 16]
        for h in self.headings:  # a new section carries on under the same column headings
            h.y = line.y
        self.headings += [Heading(k, c.x0, c.x1, line.y) for k, c in found]

    def _sections(self, cell: Cell) -> Set[str]:
        """The headings a label sits under: the nearest at or to the left of its start."""
        left = [h for h in self.headings if h.x0 <= cell.x0 + ALIGN]
        if not left:
            return set()
        edge = max(h.x0 for h in left)
        return {h.kind for h in left if h.x0 >= edge - ALIGN}

    def _column(self, cell: Cell) -> Optional[str]:
        over = [h for h in self.headings if h.kind in ("ytd", "rate", "period") and _overlaps(h, cell, 4)]
        if not over:
            return None
        middle = (cell.x0 + cell.x1) / 2
        return min(over, key=lambda h: abs((h.x0 + h.x1) / 2 - middle)).kind

    def _below(self, index: int, cell: Cell, want_amount: bool) -> Optional[Cell]:
        """The value printed under a label."""
        for line in self.lines[index + 1:index + 3]:
            if line.y - self.lines[index].y > BELOW:
                return None
            hits = []
            for i, c in enumerate(line.cells):
                if (c.amount is not None) != want_amount or not _overlaps(c, cell, 4):
                    continue
                # An amount with its own label beside it belongs to that label, unless the text
                # beside it is itself a value under the next label along.
                before = line.cells[i - 1] if i else None
                if want_amount and before is not None and before.amount is None and not any(
                        _overlaps(before, o, 4) for o in self.lines[index].cells if o.x1 < cell.x0):
                    continue
                hits.append(c)
            if hits:
                middle = (cell.x0 + cell.x1) / 2
                return min(hits, key=lambda c: abs((c.x0 + c.x1) / 2 - middle))
        return None

    def _money(self, index: int, line: Line, i: int) -> None:
        cell = line.cells[i]
        sections = self._sections(cell)
        found = _classify(cell.text, sections)
        beside = []
        for c in line.cells[i + 1:]:
            if c.amount is None:
                break
            beside.append(c)
        for h in self.headings:  # the block goes on, so its headings still apply
            if beside and (_overlaps(h, cell) or any(_overlaps(h, c) for c in beside)):
                h.y = line.y
        if not found:
            return
        name, tier = found
        label = _clean(cell.text)[:80]
        if beside:
            columns = [(c, "ytd" if "ytd" in sections else self._column(c)) for c in beside]
            current = [c for c, column in columns if column not in ("ytd", "rate")]
            for c, column in columns:
                if column == "ytd" and name != "deduction":
                    value = abs(c.amount) if name.startswith("pension") else c.amount
                    seen = self.to_date.setdefault(name, [])
                    if value not in seen:
                        seen.append(value)
                    self.labels.setdefault((name, value), label)
            if not current:
                return
        else:
            under = self._below(index, cell, want_amount=True) if name != "deduction" else None
            if under is None or "ytd" in sections:
                return
            current = [under]
        values = list(dict.fromkeys(c.amount for c in current))

        if name == "pension_employee":
            if SACRIFICE.search(_clean(cell.text)) or ("payments" in sections and values[0] < 0):
                self.sacrifice = True
        if name.startswith("pension"):
            values = list(dict.fromkeys(abs(v) for v in values))
        if name == "deduction":
            item = {"name": label, "amount": values[0] if len(values) == 1 else None}
            if len(values) > 1:
                item["options"] = [{"value": v, "label": "", "to_date": False} for v in values]
            if item not in self.deductions:
                self.deductions.append(item)
            return
        for v in values:
            self._add(name, tier, v, label)

    def _text(self, index: int, line: Line, i: int) -> None:
        cell = line.cells[i]
        text = re.sub(r"\s+", " ", cell.text).strip()
        after = line.cells[i + 1] if i + 1 < len(line.cells) else None

        def options(rest: str):
            if rest.strip():
                yield rest.strip()
                return
            if after is not None and after.amount is None and not _is_label(after.text):
                yield after.text
            under = self._below(index, cell, want_amount=False)
            if under is not None and not _is_label(under.text):
                yield under.text

        for tier, rx in enumerate(PAY_DATE):
            if m := rx.match(text):
                day = next((d for o in options(text[m.end():]) if (d := _parse_date(o))), None)
                if day:
                    self._add("pay_date", tier, day)
                return
        for name, (rx, code) in CODES.items():
            if m := rx.match(text):
                found = next((c for o in options(text[m.end():]) if (c := code.match(o.strip()))), None)
                if found:
                    self._add(name, 0, " ".join(found.group(0).upper().split()))
                return
        for tier, rx in enumerate(PERIOD):
            if m := rx.match(text):
                value = next((o for o in options(text[m.end():]) if MONTH_OR_NUMBER.search(o)), None)
                if value:
                    if re.fullmatch(r"\d{1,2}", value):
                        value = f"{'Month' if 'month' in m.group(0).lower() else 'Period'} {value}"
                    self._add("period", tier, value[:60])
                return
        if m := EMPLOYER.match(text):
            value = next(options(text[m.end():]), None)
            if value:
                self._add("employer", 0, value[:120])
        elif COMPANY_NAME.search(text) and len(text) <= 80 and ":" not in text:
            self._add("employer", 1, text)

    def read(self) -> Reading:
        for index, line in enumerate(self.lines):
            self._update_headings(line)
            for i, cell in enumerate(line.cells):
                if cell.amount is None and not _heading_kind(cell.text):
                    self._money(index, line, i)
                    self._text(index, line, i)
        return self._result()

    def _result(self) -> Reading:
        fields: Dict[str, dict] = {}
        for name in FIELDS:
            tiers = self.seen.get(name)
            if not tiers and name not in self.to_date:
                fields[name] = {"value": None, "status": "missing"}
                continue
            values = tiers[min(tiers)] if tiers else []
            if not values or (len(values) > 1 and name != "period"):
                fields[name] = {"value": None, "status": "unclear", "options": self._options(name)}
            else:
                fields[name] = {"value": values[0], "status": "read"}

        # Some payslips print every deduction as a minus. One on its own is a refund.
        def amounts(f: dict) -> list:
            return [f["value"]] if f["value"] is not None else [o["value"] for o in f.get("options", [])]

        tax, ni = fields["income_tax"], fields["national_insurance"]
        if amounts(tax) and amounts(ni) and all(v < 0 for v in amounts(tax) + amounts(ni)):
            for item, key in ((tax, "value"), (ni, "value"), *((d, "amount") for d in self.deductions)):
                if item[key] is not None:
                    item[key] = -item[key]
                for o in item.get("options", []):
                    o["value"] = -o["value"]
        return Reading(True, fields, self.deductions, self._pension_before_gross(fields))

    def _pension_before_gross(self, fields: Dict[str, dict]) -> bool:
        """Whether the gross pay shown already has the pension taken off (salary sacrifice).
        The sums settle it when they can; otherwise go by the pension's label."""
        v = {k: fields[k]["value"] for k in MONEY_FIELDS}
        pension = v["pension_employee"]
        if not pension:
            return False
        others = [d["amount"] for d in self.deductions]
        if v["gross_pay"] is not None and v["net_pay"] is not None and None not in others:
            left = v["gross_pay"] - (v["income_tax"] or 0) - (v["national_insurance"] or 0) - sum(others)
            if left == v["net_pay"]:
                return True
            if left - pension == v["net_pay"]:
                return False
        return self.sacrifice


def _is_password_error(exc: BaseException) -> bool:
    return isinstance(exc, PDFPasswordIncorrect) or any(isinstance(a, PDFPasswordIncorrect) for a in exc.args)


def read_payslip(data: bytes, password: Optional[str] = None) -> Reading:
    """Read one payslip. Raises PasswordNeeded if it's locked and the password is missing or wrong."""
    try:
        with pdfplumber.open(io.BytesIO(data), password=password or "") as pdf:
            lines = _lines(pdf)
    except Exception as exc:
        if _is_password_error(exc):
            raise PasswordNeeded() from None
        # The cause could quote the payslip, so it isn't passed on or logged.
        raise BadRequestError("Couldn’t read this file. Check that it’s a PDF and opens normally.") from None
    if not lines:
        return Reading(False, {name: {"value": None, "status": "missing"} for name in FIELDS})
    return _Reader(lines).read()
