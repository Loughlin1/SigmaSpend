"""The sample data's payback links to its two purchases, and loading it twice adds nothing."""
from app.database.dev_seeder import seed_dev_data
from app.models.expense import Expense


def test_sample_payback(db_session):
    for _ in range(2):
        seed_dev_data(db_session)
        db_session.commit()
        db_session.expire_all()
        payback = db_session.query(Expense).filter(Expense.description.like("Sam Murphy%")).one()
        assert [(s.amount, s.repays.description) for s in payback.splits] == [
            (36.0, "Restaurant Chapter One"), (92.5, "Ryanair Dublin-Edinburgh Return")]
