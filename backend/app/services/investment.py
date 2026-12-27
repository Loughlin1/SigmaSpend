import logging
import re
from collections import defaultdict
from datetime import date, timedelta
from typing import Dict, Iterable, List, Optional, Set, Tuple

from sqlalchemy import func
from sqlalchemy.orm import Session

from app.exceptions import BadRequestError, ConflictError, NotFoundError
from app.models.investment_account import AccountBalance, InvestmentAccount, InvestmentAccountGroup
from app.models.category import Category
from app.models.expense import Expense
from app.services.income import IncomeService
from app.services.payslip import PayslipService
from app.services.tax import TaxService
from app.services.savings import SAVINGS_BUCKET, Movement, movements

logger = logging.getLogger("sigmaspend")

_DATE = re.compile(r"^\d{4}-\d{2}-\d{2}$")
# Whole words in a category name that suggest it's investing rather than cash saving
# ("ETF" but not "Netflix", "ISA" but not "Visa", "index fund" but not "Emergency Fund").
INVEST_WORDS = re.compile(
    r"\b(invest\w*|pensions?|isas?|sipps?|stocks?|shares?|etfs?|index funds?|brokerage|portfolio)\b",
    re.IGNORECASE,
)


def parse_date(value: str) -> date:
    if not _DATE.match(value or ""):
        raise BadRequestError(f"'{value}' isn't a date. Use YYYY-MM-DD, e.g. 2026-09-30.")
    try:
        return date.fromisoformat(value)
    except ValueError:
        raise BadRequestError(f"'{value}' isn't a real date.")


def _month_key(d: date) -> str:
    return f"{d.year:04d}-{d.month:02d}"


def _shift_month(d: date, delta: int) -> date:
    index = d.year * 12 + (d.month - 1) + delta
    return date(index // 12, index % 12 + 1, 1)


class InvestmentService:
    # ── Accounts ──────────────────────────────────────────────────────────
    @staticmethod
    def list_accounts(db: Session) -> List[InvestmentAccount]:
        """Open accounts first, then closed; investments before savings; by name."""
        return (
            db.query(InvestmentAccount)
            .order_by(InvestmentAccount.is_closed, InvestmentAccount.kind, func.lower(InvestmentAccount.name))
            .all()
        )

    @staticmethod
    def _get_account(db: Session, account_id: int) -> InvestmentAccount:
        row = db.query(InvestmentAccount).filter(InvestmentAccount.id == account_id).first()
        if not row:
            raise NotFoundError(f"No investment account with id {account_id}.")
        return row

    @staticmethod
    def _check_name_free(db: Session, name: str, except_id: Optional[int] = None) -> None:
        q = db.query(InvestmentAccount).filter(func.lower(InvestmentAccount.name) == name.lower())
        if except_id is not None:
            q = q.filter(InvestmentAccount.id != except_id)
        if q.first():
            raise ConflictError(f"You already have an account called '{name}'.")

    @staticmethod
    def create_account(db: Session, data: dict) -> InvestmentAccount:
        name = data["name"].strip()
        InvestmentService._check_name_free(db, name)
        row = InvestmentAccount(
            name=name, provider=(data.get("provider") or "").strip() or None,
            kind=data.get("kind") or "investments", is_closed=False,
            match_terms=data.get("match_terms") or [],
        )
        row.groups = InvestmentService._groups(db, data.get("group_ids") or [])
        db.add(row)
        db.commit()
        db.refresh(row)
        logger.info("Added investment account %s", row.id)
        return row

    @staticmethod
    def update_account(db: Session, account_id: int, changes: dict) -> InvestmentAccount:
        row = InvestmentService._get_account(db, account_id)
        if "name" in changes and changes["name"] is not None:
            name = changes["name"].strip()
            if not name:
                raise BadRequestError("Give the account a name.")
            InvestmentService._check_name_free(db, name, except_id=account_id)
            row.name = name
        if "provider" in changes:
            row.provider = (changes["provider"] or "").strip() or None
        if changes.get("kind") is not None:
            row.kind = changes["kind"]
        if changes.get("is_closed") is not None:
            row.is_closed = changes["is_closed"]
        if changes.get("match_terms") is not None:
            row.match_terms = changes["match_terms"]
        if changes.get("group_ids") is not None:
            row.groups = InvestmentService._groups(db, changes["group_ids"])
        db.commit()
        db.refresh(row)
        logger.info("Updated investment account %s", account_id)
        return row

    @staticmethod
    def delete_account(db: Session, account_id: int) -> None:
        """Delete an account and every balance saved for it."""
        row = InvestmentService._get_account(db, account_id)
        PayslipService.before_account_deleted(db, account_id)
        TaxService.before_account_deleted(db, row)
        db.delete(row)
        db.commit()
        logger.info("Deleted investment account %s", account_id)

    # ── Groups ────────────────────────────────────────────────────────────
    @staticmethod
    def group_out(group: InvestmentAccountGroup) -> dict:
        return {"id": group.id, "name": group.name, "account_ids": [a.id for a in group.accounts]}

    @staticmethod
    def list_groups(db: Session) -> List[dict]:
        groups = db.query(InvestmentAccountGroup).order_by(func.lower(InvestmentAccountGroup.name)).all()
        return [InvestmentService.group_out(g) for g in groups]

    @staticmethod
    def _get_group(db: Session, group_id: int) -> InvestmentAccountGroup:
        row = db.query(InvestmentAccountGroup).filter(InvestmentAccountGroup.id == group_id).first()
        if not row:
            raise NotFoundError(f"No account group with id {group_id}.")
        return row

    @staticmethod
    def _group_name(db: Session, name: str, except_id: Optional[int] = None) -> str:
        name = (name or "").strip()
        if not name:
            raise BadRequestError("Give the group a name.")
        q = db.query(InvestmentAccountGroup).filter(func.lower(InvestmentAccountGroup.name) == name.lower())
        if except_id is not None:
            q = q.filter(InvestmentAccountGroup.id != except_id)
        if q.first():
            raise ConflictError(f"You already have a group called '{name}'.")
        return name

    @staticmethod
    def _members(db: Session, account_ids: List[int]) -> List[InvestmentAccount]:
        ids = list(dict.fromkeys(account_ids))  # drop repeats, keep order
        if not ids:
            return []
        found = {a.id: a for a in db.query(InvestmentAccount).filter(InvestmentAccount.id.in_(ids))}
        missing = [i for i in ids if i not in found]
        if missing:
            raise BadRequestError(f"Unknown account id(s): {', '.join(map(str, missing))}.")
        return [found[i] for i in ids]

    @staticmethod
    def _groups(db: Session, group_ids: List[int]) -> List[InvestmentAccountGroup]:
        ids = list(dict.fromkeys(group_ids))
        if not ids:
            return []
        found = {g.id: g for g in db.query(InvestmentAccountGroup).filter(InvestmentAccountGroup.id.in_(ids))}
        missing = [i for i in ids if i not in found]
        if missing:
            raise BadRequestError(f"Unknown group id(s): {', '.join(map(str, missing))}.")
        return [found[i] for i in ids]

    @staticmethod
    def create_group(db: Session, data: dict) -> dict:
        row = InvestmentAccountGroup(name=InvestmentService._group_name(db, data["name"]))
        row.accounts = InvestmentService._members(db, data.get("account_ids") or [])
        db.add(row)
        db.commit()
        db.refresh(row)
        logger.info("Added account group %s", row.id)
        return InvestmentService.group_out(row)

    @staticmethod
    def update_group(db: Session, group_id: int, changes: dict) -> dict:
        row = InvestmentService._get_group(db, group_id)
        if changes.get("name") is not None:
            row.name = InvestmentService._group_name(db, changes["name"], except_id=group_id)
        if changes.get("account_ids") is not None:
            row.accounts = InvestmentService._members(db, changes["account_ids"])
        db.commit()
        db.refresh(row)
        logger.info("Updated account group %s", group_id)
        return InvestmentService.group_out(row)

    @staticmethod
    def delete_group(db: Session, group_id: int) -> None:
        """Delete a group. Its accounts and their balances are kept."""
        row = InvestmentService._get_group(db, group_id)
        db.delete(row)
        db.commit()
        logger.info("Deleted account group %s", group_id)

    # ── Balances ──────────────────────────────────────────────────────────
    @staticmethod
    def set_balances(db: Session, day: str, entries: List[dict]) -> List[AccountBalance]:
        """Save balances on `day` for the accounts given. A balance of None removes
        that account's balance on the day. Returns every balance saved on the day."""
        on = parse_date(day)
        if on > date.today():
            raise BadRequestError("Balances can't be dated in the future.")
        ids = [e["account_id"] for e in entries]
        if len(set(ids)) != len(ids):
            raise BadRequestError("Each account can only have one balance on a date.")
        found = {a.id for a in db.query(InvestmentAccount.id).filter(InvestmentAccount.id.in_(ids))}
        missing = [i for i in ids if i not in found]
        if missing:
            raise BadRequestError(f"Unknown account id(s): {', '.join(map(str, missing))}.")
        existing = {
            b.account_id: b for b in
            db.query(AccountBalance).filter(AccountBalance.date == on, AccountBalance.account_id.in_(ids))
        }
        for e in entries:
            row = existing.get(e["account_id"])
            if e.get("balance") is None:
                if row:
                    db.delete(row)
            elif row:
                row.balance = e["balance"]
            else:
                db.add(AccountBalance(account_id=e["account_id"], date=on, balance=e["balance"]))
        db.commit()
        logger.info("Saved %d balance(s) for %s", len(entries), on.isoformat())
        return db.query(AccountBalance).filter(AccountBalance.date == on).order_by(AccountBalance.account_id).all()

    @staticmethod
    def delete_balances(db: Session, day: str) -> None:
        """Remove every account's balance on `day`."""
        on = parse_date(day)
        count = db.query(AccountBalance).filter(AccountBalance.date == on).delete()
        if not count:
            raise NotFoundError(f"No balances saved for {on.isoformat()}.")
        db.commit()
        logger.info("Removed balances for %s", on.isoformat())

    # ── Categories ────────────────────────────────────────────────────────
    @staticmethod
    def suggest_categories(categories: Iterable[Category]) -> Tuple[List[int], List[int]]:
        """Guess investing and saving categories: leaf categories (no subcategories)
        whose name sounds like investing, and the other leaves in the Savings bucket."""
        investing, saving = [], []
        for c in categories:
            if c.subcategories:
                continue
            if INVEST_WORDS.search(c.name or ""):
                investing.append(c.id)
            elif c.bucket == SAVINGS_BUCKET:
                saving.append(c.id)
        return investing, saving

    @staticmethod
    def chosen_categories(db: Session) -> Tuple[List[int], List[int], bool]:
        """The investing and saving category ids, and whether any are suggestions."""
        settings = IncomeService.get_or_create(db)
        investing = settings.investment_category_ids
        saving = settings.savings_category_ids
        suggested = investing is None or saving is None
        if suggested:
            guess_inv, guess_sav = InvestmentService.suggest_categories(
                db.query(Category).order_by(Category.name).all()
            )
            investing = guess_inv if investing is None else investing
            saving = guess_sav if saving is None else saving
        return list(investing), list(saving), suggested

    @staticmethod
    def _expand(db: Session, ids: List[int]) -> Set[int]:
        """The ids plus the subcategories of any parent among them."""
        if not ids:
            return set()
        subs = db.query(Category.id).filter(Category.parent_id.in_(ids)).all()
        return set(ids) | {s.id for s in subs}

    @staticmethod
    def _contribution_sets(db: Session, investing: List[int], saving: List[int]) -> Tuple[Set[int], Set[int]]:
        inv = InvestmentService._expand(db, investing)
        # A category chosen for both counts as investing only, so nothing is counted twice.
        sav = InvestmentService._expand(db, saving) - inv
        return inv, sav

    # ── Contributions ─────────────────────────────────────────────────────
    @staticmethod
    def contributions(db: Session, investing: Set[int], saving: Set[int], months: int) -> dict:
        """Average net money put in to investing and saving each month over the `months`
        months up to and including the latest month with any transactions: money out to
        those categories less money back in, counted as in Deposits & withdrawals (see savings.py),
        plus pension contributions on payslips."""
        latest = db.query(func.max(Expense.date)).scalar()
        if latest is None:
            return {"start_month": None, "end_month": None, "months": months,
                    "monthly_investing": 0.0, "monthly_saving": 0.0, "by_month": []}
        end_month = latest.replace(day=1)
        start = _shift_month(end_month, -(months - 1))
        end = _shift_month(end_month, 1)
        keys = [_month_key(_shift_month(start, i)) for i in range(months)]
        totals: Dict[str, Dict[str, float]] = {k: {"investing": 0.0, "saving": 0.0} for k in keys}
        rows, inv_set, ids = InvestmentService._movements(db, start, end - timedelta(days=1))
        for e in rows:
            if e.category_id not in ids:
                continue
            kind = "investing" if e.category_id in inv_set else "saving"
            totals[_month_key(e.date)][kind] += e.put_in
        # Pension taken from pay never reaches the bank, so it comes from the payslips.
        for p, account, paid in PayslipService.pension_contributions(db, start, end - timedelta(days=1)):
            totals[_month_key(p.pay_date)]["saving" if account.kind == "savings" else "investing"] += paid
        by_month = [{"month": k, "investing": round(totals[k]["investing"], 2),
                     "saving": round(totals[k]["saving"], 2)} for k in keys]
        return {
            "start_month": keys[0],
            "end_month": keys[-1],
            "months": months,
            "monthly_investing": round(sum(m["investing"] for m in by_month) / months, 2),
            "monthly_saving": round(sum(m["saving"] for m in by_month) / months, 2),
            "by_month": by_month,
        }

    # ── History ───────────────────────────────────────────────────────────
    @staticmethod
    def history(db: Session, accounts: List[InvestmentAccount]) -> List[dict]:
        """Totals on every date a balance was entered. Each account counts with its latest
        balance on or before the date (nothing before its first). For each date after the
        first: the change in total, money put in since the date before (less money taken out),
        the opening balances of accounts added since, and growth (the rest)."""
        kinds = {a.id: a.kind for a in accounts}
        has_words = {a.id for a in accounts if a.match_terms}
        rows = db.query(AccountBalance).order_by(AccountBalance.date).all()
        if not rows:
            return []
        by_date: Dict[date, Dict[int, float]] = defaultdict(dict)
        for b in rows:
            by_date[b.date][b.account_id] = float(b.balance)
        dates = sorted(by_date)

        # Money put in, overall and by linked account: deposits less withdrawals, on their dates.
        net_by_date: Dict[date, float] = defaultdict(float)
        match = InvestmentService.matcher(accounts)
        linked_by_date: Dict[date, Dict[int, float]] = defaultdict(lambda: defaultdict(float))
        rows, _, _ = InvestmentService._movements(db, dates[0] + timedelta(days=1), dates[-1])
        for e in rows:
            net_by_date[e.date] += e.put_in
            account_id = InvestmentService._link(match, e)
            if account_id is not None:
                linked_by_date[e.date][account_id] += e.put_in
        for p, account, paid in PayslipService.pension_contributions(db, dates[0] + timedelta(days=1), dates[-1]):
            # Counts once the account's balance is next entered. A pension checked every few months
            # would otherwise seem to shrink by each contribution, then jump.
            shows_on = next((d for d in dates if d >= p.pay_date and account.id in by_date[d]), None)
            if shows_on is None:
                continue
            net_by_date[shows_on] += paid
            linked_by_date[shows_on][account.id] += paid
            has_words.add(account.id)  # what was paid in is known, as if linked by words

        current: Dict[int, float] = {}
        points, prev = [], None
        for d in dates:
            new = [k for k in by_date[d] if k not in current]
            current.update(by_date[d])
            inv = sum(v for k, v in current.items() if kinds.get(k) != "savings")
            sav = sum(v for k, v in current.items() if kinds.get(k) == "savings")
            point = {
                "date": d, "investments": round(inv, 2), "savings": round(sav, 2),
                "total": round(inv + sav, 2), "entered": dict(by_date[d]), "by_account": dict(current),
                "change": None, "contributed": None, "growth": None, "contributed_by_account": {},
                "added": 0.0, "added_by_account": {},
            }
            if prev is not None:
                put_in = sum(a for day, a in net_by_date.items() if prev["date"] < day <= d)
                point["change"] = round(point["total"] - prev["total"], 2)
                point["contributed"] = round(put_in, 2)
                by_account: Dict[int, float] = defaultdict(float)
                for day, amounts in linked_by_date.items():
                    if prev["date"] < day <= d:
                        for account_id, amount in amounts.items():
                            by_account[account_id] += amount
                point["contributed_by_account"] = {k: round(v, 2) for k, v in by_account.items() if round(v, 2)}
                added = InvestmentService._opening_balances(
                    {k: by_date[d][k] for k in new}, by_account, put_in - sum(by_account.values()), has_words)
                point["added_by_account"] = added
                point["added"] = round(sum(added.values()), 2)
                point["growth"] = round(point["change"] - put_in - point["added"], 2)
            points.append(point)
            prev = point
        return points

    @staticmethod
    def _opening_balances(first: Dict[int, float], linked: Dict[int, float], unlinked: float,
                          has_words: Set[int]) -> Dict[int, float]:
        """How much of each new account's first balance was there already, rather than paid in
        since the date before (which is counted as money put in). For an account with words,
        what was paid in is its linked transactions; for one without, transactions not linked
        to any account are taken to be what opened it."""
        spare = max(unlinked, 0.0)
        out = {}
        for account_id, balance in sorted(first.items()):
            paid = max(linked.get(account_id, 0.0), 0.0)
            if account_id not in has_words:
                paid = min(spare, balance)
                spare -= paid
            if round(balance - paid, 2) > 0:
                out[account_id] = round(balance - paid, 2)
        return out

    @staticmethod
    def account_summaries(db: Session, accounts: List[InvestmentAccount]) -> List[dict]:
        """Each account with its latest balance and the change since its balance before."""
        latest: Dict[int, List[AccountBalance]] = defaultdict(list)
        for b in db.query(AccountBalance).order_by(AccountBalance.date.desc()):
            if len(latest[b.account_id]) < 2:
                latest[b.account_id].append(b)
        out = []
        for a in accounts:
            last_two = latest.get(a.id, [])
            item = {
                "id": a.id, "name": a.name, "provider": a.provider, "kind": a.kind, "is_closed": a.is_closed,
                "match_terms": a.match_terms or [], "group_ids": a.group_ids, "balance": None, "balance_date": None, "change": None, "change_since": None,
            }
            if last_two:
                item["balance"] = float(last_two[0].balance)
                item["balance_date"] = last_two[0].date
            if len(last_two) == 2:
                item["change"] = round(float(last_two[0].balance) - float(last_two[1].balance), 2)
                item["change_since"] = last_two[1].date
            out.append(item)
        return out

    # ── Deposits & withdrawals ────────────────────────────────────────────
    @staticmethod
    def matcher(accounts: Iterable[InvestmentAccount]):
        """A function from transaction texts to the id of the account whose words they
        mention, or None. Capitals don't matter; the longest matching word wins (so
        "VG ISA" beats "VANGUARD"), then the lowest account id. Texts are tried in order."""
        terms = sorted(
            ((t.lower(), a.id) for a in accounts for t in (a.match_terms or []) if t and t.strip()),
            key=lambda x: (-len(x[0]), x[1]),
        )

        def match(*texts) -> Optional[int]:
            if not terms:
                return None
            for text in texts:
                low = (text or "").lower()
                if not low:
                    continue
                for term, account_id in terms:
                    if term in low:
                        return account_id
            return None
        return match

    @staticmethod
    def _movements(db: Session, start_d: Optional[date] = None, end_d: Optional[date] = None):
        """Money in and out of the investing and saving categories between two dates (either
        may be None), newest first. Returns (movements, investing ids, all category ids)."""
        investing, saving, _ = InvestmentService.chosen_categories(db)
        inv_set, sav_set = InvestmentService._contribution_sets(db, investing, saving)
        ids = inv_set | sav_set
        return movements(db, ids, start_d, end_d), inv_set, ids

    @staticmethod
    def _link(match, m: Movement) -> Optional[int]:
        """The account a movement is linked to: by its own text, or for a transfer whose other
        end was imported too, by that end's. Between two savings accounts each end's text names
        the other account, so only the other end's text is used."""
        def text(x):
            return f"{x.description or ''} {x.notes or ''}"
        if m.other is None:
            return match(text(m))
        if m.on_savings_account and m.other.on_savings_account:
            return match(text(m.other))
        return match(text(m), text(m.other))

    @staticmethod
    def transactions(db: Session, start: Optional[str] = None, end: Optional[str] = None) -> dict:
        """Every transaction in an investing or saving category (subcategories included),
        newest first, with deposits and withdrawals (`is_income`) totalled, and each linked to an
        investment or savings account by the words set on the accounts. Pension contributions on
        payslips are listed with them (`source` "payslip"), since they never reach the bank."""
        start_d = parse_date(start) if start else None
        end_d = parse_date(end) if end else None
        if start_d and end_d and start_d > end_d:
            raise BadRequestError("The start date is after the end date.")
        rows, inv_set, _ = InvestmentService._movements(db, start_d, end_d)
        accounts = InvestmentService.list_accounts(db)
        names = {a.id: a.name for a in accounts}
        match = InvestmentService.matcher(accounts)
        out = []
        for e in rows:
            linked = InvestmentService._link(match, e)
            other = e.other.account_rel.account_name if e.other and e.other.account_rel else None
            out.append({
                "id": e.expense.id, "part": e.id[1] or None, "date": e.date, "description": e.description, "notes": e.notes,
                "amount": float(e.amount), "is_income": e.is_withdrawal,
                "account_name": e.account_rel.account_name if e.account_rel else None,
                "category_name": e.category_name,
                "kind": "investing" if e.category_id in inv_set else "saving",
                "transfer_to": None if e.is_withdrawal else other,
                "transfer_from": other if e.is_withdrawal else None,
                "linked_account_id": linked,
                "linked_account_name": names.get(linked),
            })
        for p, account, paid in PayslipService.pension_contributions(db, start_d, end_d):
            yours, theirs = float(p.pension_employee or 0), float(p.pension_employer or 0)
            out.append({
                "source": "payslip", "id": p.id, "part": None, "date": p.pay_date,
                "description": f"Pension from pay - {p.employer}",
                "notes": f"£{yours:,.2f} from you, £{theirs:,.2f} from your employer",
                "amount": paid, "is_income": False, "account_name": None, "category_name": None,
                "kind": "saving" if account.kind == "savings" else "investing",
                "transfer_to": None, "transfer_from": None,
                "linked_account_id": account.id, "linked_account_name": account.name,
            })
        out.sort(key=lambda t: t["date"], reverse=True)
        return {
            "transactions": out,
            "deposits": round(sum(t["amount"] for t in out if not t["is_income"]), 2),
            "withdrawals": round(sum(t["amount"] for t in out if t["is_income"]), 2),
            "count": len(out),
            "transfers": sum(1 for t in out if t["transfer_to"] or t["transfer_from"]),
            "unlinked": sum(1 for t in out if t["linked_account_id"] is None),
        }

    @staticmethod
    def match_preview(db: Session, terms: List[str], account_id: Optional[int] = None) -> dict:
        """What these words would link to an account (all time), with the other accounts'
        words in place: the count, the latest few, and those that go to another account
        with a longer matching word."""
        accounts = [a for a in InvestmentService.list_accounts(db) if a.id != account_id]
        names = {a.id: a.name for a in accounts}
        mine = InvestmentAccount(id=-1, name="", match_terms=terms)
        alone = InvestmentService.matcher([mine])
        match = InvestmentService.matcher([*accounts, mine])
        rows, _, _ = InvestmentService._movements(db)
        hits, taken = [], defaultdict(int)
        for e in rows:
            if InvestmentService._link(alone, e) is None:
                continue
            winner = InvestmentService._link(match, e)
            if winner == -1:
                hits.append(e)
            else:
                taken[names[winner]] += 1
        return {
            "count": len(hits),
            "examples": [{"date": e.date, "description": e.description, "amount": float(e.amount),
                          "is_income": e.is_withdrawal} for e in hits[:5]],
            "taken": sum(taken.values()),
            "taken_by": sorted(taken),
        }

    # ── Page summary ──────────────────────────────────────────────────────
    @staticmethod
    def summary(db: Session, months: int = 6) -> dict:
        accounts = InvestmentService.list_accounts(db)
        investing, saving, suggested = InvestmentService.chosen_categories(db)
        inv_set, sav_set = InvestmentService._contribution_sets(db, investing, saving)
        names = {c.id: c.name for c in db.query(Category.id, Category.name)}

        def refs(ids):
            return [{"id": i, "name": names[i]} for i in ids if i in names]

        return {
            "investment_categories": refs(investing),
            "savings_categories": refs(saving),
            "categories_suggested": suggested,
            "accounts": InvestmentService.account_summaries(db, accounts),
            "groups": InvestmentService.list_groups(db),
            "contributions": InvestmentService.contributions(db, inv_set, sav_set, months),
            "history": InvestmentService.history(db, accounts),
        }
