"""Tests for the income settings API (planning settings for the Purchase check page)."""
import pytest
from fastapi import status


class TestIncomeSettings:
    def test_get_creates_defaults(self, client):
        response = client.get("/api/v1/income/")
        assert response.status_code == status.HTTP_200_OK
        data = response.json()
        assert data["annual_return_pct"] == 7.0
        assert data["birth_date"] is None
        assert data["retirement_age"] == 67
        assert "monthly_net_income" not in data  # pay lives in /pay-periods

    def test_get_returns_same_row(self, client):
        assert client.get("/api/v1/income/").json()["id"] == client.get("/api/v1/income/").json()["id"]

    def test_partial_update_leaves_other_fields(self, client):
        client.put("/api/v1/income/", json={"retirement_age": 60})
        data = client.put("/api/v1/income/", json={"annual_return_pct": 5.5}).json()
        assert data["retirement_age"] == 60
        assert data["annual_return_pct"] == 5.5

    def test_birth_date_round_trip_and_clear(self, client):
        data = client.put("/api/v1/income/", json={"birth_date": "1990-03-01"}).json()
        assert data["birth_date"] == "1990-03-01"
        data = client.put("/api/v1/income/", json={"birth_date": None}).json()
        assert data["birth_date"] is None

    def test_null_for_required_field_is_ignored(self, client):
        client.put("/api/v1/income/", json={"retirement_age": 65})
        data = client.put("/api/v1/income/", json={"retirement_age": None}).json()
        assert data["retirement_age"] == 65

    def test_future_birth_date_rejected(self, client):
        response = client.put("/api/v1/income/", json={"birth_date": "2999-01-01"})
        assert response.status_code == status.HTTP_400_BAD_REQUEST

    @pytest.mark.parametrize("payload", [
        {"annual_return_pct": 80},
        {"annual_return_pct": "lots"},
        {"retirement_age": 10},
    ])
    def test_out_of_range_values_rejected(self, client, payload):
        response = client.put("/api/v1/income/", json=payload)
        assert response.status_code == status.HTTP_422_UNPROCESSABLE_ENTITY


@pytest.fixture
def sample_categories(db_session):
    from app.models.category import Category
    income = Category(name="Income")
    db_session.add(income)
    db_session.flush()
    salary = Category(name="Salary", parent_id=income.id)
    db_session.add(salary)
    db_session.flush()
    return [income, salary]


class TestPayCategories:
    def test_defaults_to_none_chosen(self, client):
        assert client.get("/api/v1/income/").json()["pay_category_ids"] == []

    def test_save_and_clear(self, client, sample_categories):
        ids = [c.id for c in sample_categories[:2]]
        data = client.put("/api/v1/income/", json={"pay_category_ids": ids + ids[:1]}).json()
        assert data["pay_category_ids"] == ids  # repeats dropped
        assert client.put("/api/v1/income/", json={"pay_category_ids": []}).json()["pay_category_ids"] == []

    def test_unknown_category_rejected(self, client):
        response = client.put("/api/v1/income/", json={"pay_category_ids": [999999]})
        assert response.status_code == status.HTTP_400_BAD_REQUEST

    def test_other_updates_keep_choice(self, client, sample_categories):
        client.put("/api/v1/income/", json={"pay_category_ids": [sample_categories[0].id]})
        data = client.put("/api/v1/income/", json={"retirement_age": 60}).json()
        assert data["pay_category_ids"] == [sample_categories[0].id]
