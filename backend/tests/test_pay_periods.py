"""Tests for the pay history API: pay that applies from a month until the next change."""
from datetime import date

import pytest
from fastapi import status

from app.services.pay_period import PayPeriodService

URL = "/api/v1/pay-periods/"


class TestPayPeriods:
    def test_empty_list(self, client):
        assert client.get(URL).json() == []

    def test_set_pay_from_a_month(self, client):
        response = client.put(URL + "2026-03", json={
            "monthly_net_income": 3000, "monthly_gross_income": 4200, "monthly_hours": 150,
        })
        assert response.status_code == status.HTTP_200_OK
        data = response.json()
        assert data["month"] == "2026-03"
        assert data["effective_from"] == "2026-03-01"
        assert data["monthly_net_income"] == 3000.0
        assert data["monthly_gross_income"] == 4200.0
        assert data["monthly_hours"] == 150.0

    def test_list_is_oldest_first(self, client):
        client.put(URL + "2026-06", json={"monthly_net_income": 3200})
        client.put(URL + "2025-01", json={"monthly_net_income": 2800})
        assert [p["month"] for p in client.get(URL).json()] == ["2025-01", "2026-06"]

    def test_updating_same_month_changes_only_sent_fields(self, client):
        client.put(URL + "2026-03", json={"monthly_net_income": 3000, "monthly_hours": 150})
        data = client.put(URL + "2026-03", json={"monthly_hours": 160}).json()
        assert data["monthly_net_income"] == 3000.0
        assert data["monthly_hours"] == 160.0
        assert len(client.get(URL).json()) == 1

    def test_new_period_carries_over_earlier_fields(self, client):
        client.put(URL + "2026-01", json={"monthly_net_income": 3000, "monthly_gross_income": 4200, "monthly_hours": 150})
        data = client.put(URL + "2026-07", json={"monthly_net_income": 3300}).json()
        assert data["monthly_net_income"] == 3300.0
        assert data["monthly_gross_income"] == 4200.0
        assert data["monthly_hours"] == 150.0

    def test_optional_fields_can_be_cleared(self, client):
        client.put(URL + "2026-01", json={"monthly_net_income": 3000, "monthly_hours": 150})
        data = client.put(URL + "2026-01", json={"monthly_hours": None}).json()
        assert data["monthly_hours"] is None

    def test_delete(self, client):
        client.put(URL + "2026-01", json={"monthly_net_income": 3000})
        assert client.delete(URL + "2026-01").status_code == status.HTTP_204_NO_CONTENT
        assert client.get(URL).json() == []

    def test_delete_missing_is_404(self, client):
        assert client.delete(URL + "2026-01").status_code == status.HTTP_404_NOT_FOUND

    @pytest.mark.parametrize("month", ["2026-13", "2026-1", "soon", "2026-01-01"])
    def test_bad_month_rejected(self, client, month):
        response = client.put(URL + month, json={"monthly_net_income": 1})
        assert response.status_code == status.HTTP_400_BAD_REQUEST

    @pytest.mark.parametrize("payload", [
        {"monthly_net_income": -5},
        {"monthly_gross_income": -1},
        {"monthly_hours": 0},
        {"monthly_hours": 1000},
    ])
    def test_out_of_range_values_rejected(self, client, payload):
        assert client.put(URL + "2026-01", json=payload).status_code == status.HTTP_422_UNPROCESSABLE_ENTITY


class TestPayInEffect:
    def test_picks_latest_period_started_on_or_before(self, client, db_session):
        client.put(URL + "2025-01", json={"monthly_net_income": 2800})
        client.put(URL + "2026-06", json={"monthly_net_income": 3200})
        assert PayPeriodService.in_effect(db_session, date(2024, 12, 31)) is None
        assert float(PayPeriodService.in_effect(db_session, date(2026, 5, 31)).monthly_net_income) == 2800
        assert float(PayPeriodService.in_effect(db_session, date(2026, 6, 1)).monthly_net_income) == 3200
