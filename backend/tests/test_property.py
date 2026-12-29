"""Tests for the Property page's saved choices."""
import logging

import pytest

from app.core.logging_config import JsonFormatter

URL = "/api/v1/property/"


def test_nothing_chosen_to_start_with(client):
    r = client.get(URL)
    assert r.status_code == 200
    assert set(r.json().values()) == {None}


def test_partial_update_keeps_the_rest(client):
    client.put(URL, json={"price": 325000, "sale_proceeds": 90000, "home_name": "Flat", "nation": "wales", "account_ids": [1, 2]})
    data = client.put(URL, json={"rate_pct": 5.25}).json()
    assert (data["price"], data["nation"], data["account_ids"], data["rate_pct"]) == (325000, "wales", [1, 2], 5.25)
    assert (data["sale_proceeds"], data["home_name"]) == (90000, "Flat")
    assert client.get(URL).json() == data


def test_null_clears_a_choice_but_zero_is_kept(client):
    client.put(URL, json={"price": 325000, "keep_back": 0, "account_ids": []})
    data = client.put(URL, json={"price": None}).json()
    assert data["price"] is None
    assert data["keep_back"] == 0
    assert data["account_ids"] == []


def test_big_jobs_are_replaced_as_a_list(client):
    boiler = {"name": "New boiler", "cost": 3000, "due": "2028-10"}
    client.put(URL, json={"own_jobs": [boiler, {"name": " Roof ", "cost": 9000, "due": "2031-05"}]})
    data = client.get(URL).json()
    assert data["own_jobs"] == [boiler, {"name": "Roof", "cost": 9000, "due": "2031-05"}]
    assert client.put(URL, json={"own_jobs": [boiler]}).json()["own_jobs"] == [boiler]


HOME = {
    "name": "Flat by the park", "nation": "england", "price": 240000, "furnishing": 0, "council_tax_monthly": 150,
    "utilities_monthly": 180, "insurance_monthly": 20, "service_charge_monthly": 120, "maintenance_pct": 0.5,
}


def test_saves_up_to_three_homes(client):
    assert client.put(URL, json={"homes": [HOME] * 3}).json()["homes"] == [HOME] * 3
    assert client.put(URL, json={"homes": [HOME] * 4}).status_code == 422
    assert client.put(URL, json={"homes": [{**HOME, "price": None}]}).status_code == 422
    assert len(client.get(URL).json()["homes"]) == 3


@pytest.mark.parametrize("bad", [
    {"price": -1}, {"nation": "france"}, {"buyer": "landlord"}, {"rate_pct": 26}, {"term_years": 0},
    {"term_years": 25.5}, {"income_multiple": 0}, {"min_deposit_pct": 101}, {"unknown": 1},
    {"view": "rent"}, {"stay_years": 0}, {"rent_monthly": -1}, {"own_deal_ends": "2027-13"}, {"own_deal_ends": "0027-01"}, {"own_years_left": 51},
    {"own_jobs": [{"name": " ", "cost": 1, "due": "2028-01"}]}, {"own_jobs": [{"name": "Roof", "cost": -1, "due": "2028-01"}]},
    {"own_jobs": [{"name": "Roof", "cost": 1}]},
])
def test_out_of_range_values_rejected(client, bad):
    assert client.put(URL, json=bad).status_code == 422


def test_needs_the_api_key(client):
    assert client.get(URL, headers={"X-API-Key": "wrong"}).status_code in (401, 403)


def test_figures_are_not_logged(client, caplog):
    caplog.set_level(logging.DEBUG)
    client.put(URL, json={"price": 731919, "own_jobs": [{"name": "Secretjob", "cost": 1, "due": "2028-01"}]})
    client.put(URL, json={"price": -731919})  # a rejected value isn't either
    client.get(URL)
    text = "\n".join(JsonFormatter().format(rec) for rec in caplog.records)
    assert URL in text  # the request itself is still logged
    assert "731919" not in text
    assert "Secretjob" not in text
