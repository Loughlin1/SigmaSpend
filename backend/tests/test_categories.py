"""Tests for the categories API endpoints."""
import pytest
from fastapi import status

from app.models.category import Category as CategoryModel
from app.models.expense import Expense


class TestCategoriesEndpoints:
    """Test suite for the categories API endpoints."""

    def test_list_categories_empty(self, client):
        """Returns an empty list when no categories exist."""
        response = client.get("/api/v1/categories/")
        assert response.status_code == status.HTTP_200_OK
        assert response.json() == []

    def test_create_category_success(self, client):
        """POST creates a category and returns it with normalised name."""
        response = client.post("/api/v1/categories/", json={"name": "groceries"})
        assert response.status_code == status.HTTP_201_CREATED
        data = response.json()
        assert data["name"] == "Groceries"
        assert "id" in data

    def test_create_category_normalises_name(self, client):
        """Category name is title-cased and whitespace-stripped."""
        response = client.post("/api/v1/categories/", json={"name": "  fast food  "})
        assert response.status_code == status.HTTP_201_CREATED
        assert response.json()["name"] == "Fast Food"

    def test_create_duplicate_category_returns_409(self, client):
        """Creating a category with the same name twice returns 400."""
        client.post("/api/v1/categories/", json={"name": "Transport"})
        response = client.post("/api/v1/categories/", json={"name": "transport"})
        assert response.status_code == status.HTTP_409_CONFLICT
        assert "already exists" in response.json()["detail"].lower()

    def test_list_categories_returns_created(self, client):
        """Listed categories include the one just created."""
        client.post("/api/v1/categories/", json={"name": "Entertainment"})
        response = client.get("/api/v1/categories/")
        names = [c["name"] for c in response.json()]
        assert "Entertainment" in names

    def test_list_categories_sorted_alphabetically(self, client):
        """Root categories are returned in ascending alphabetical order."""
        client.post("/api/v1/categories/", json={"name": "Zebra"})
        client.post("/api/v1/categories/", json={"name": "Apple"})
        response = client.get("/api/v1/categories/")
        names = [c["name"] for c in response.json()]
        assert names == sorted(names)

    def test_create_subcategory(self, client):
        """Creating a category with parent_id nests it under the parent."""
        parent_resp = client.post("/api/v1/categories/", json={"name": "Food"})
        parent_id = parent_resp.json()["id"]
        response = client.post("/api/v1/categories/", json={"name": "Restaurants", "parent_id": parent_id})
        assert response.status_code == status.HTTP_201_CREATED
        assert response.json()["parent_id"] == parent_id

    def test_update_bucket_success(self, client, db_session):
        """PATCH /{id}/bucket sets the bucket field."""
        cat = CategoryModel(name="Bills")
        db_session.add(cat)
        db_session.flush()

        response = client.patch(f"/api/v1/categories/{cat.id}/bucket", json={"bucket": "50_needs"})
        assert response.status_code == status.HTTP_200_OK
        assert response.json()["bucket"] == "50_needs"

    def test_update_bucket_not_found(self, client):
        """PATCH on a non-existent category returns 404."""
        response = client.patch("/api/v1/categories/9999/bucket", json={"bucket": "30_wants"})
        assert response.status_code == status.HTTP_404_NOT_FOUND


API = "/api/v1"


@pytest.fixture
def make(client):
    def _make(name, parent_id=None):
        res = client.post(f"{API}/categories/", json={"name": name, "parent_id": parent_id})
        assert res.status_code == status.HTTP_201_CREATED, res.text
        return res.json()["id"]
    return _make


@pytest.fixture
def spend(client, test_bank_account):
    def _spend(description, category_id=None, amount=10, **extra):
        res = client.post(f"{API}/expenses/", json={
            "account_id": test_bank_account["id"], "description": description, "amount": amount,
            "date": "2026-01-15", "is_income": False, "category_id": category_id, **extra,
        })
        assert res.status_code == status.HTTP_201_CREATED, res.text
        return res.json()["id"]
    return _spend


class TestUpdateCategory:
    def put(self, client, category_id, **body):
        return client.put(f"{API}/categories/{category_id}", json=body)

    def test_rename_and_icon(self, client, make):
        food = make("Food")
        res = self.put(client, food, name="  Eating Out ", icon="🍔")
        assert res.status_code == status.HTTP_200_OK
        assert (res.json()["name"], res.json()["icon"]) == ("Eating Out", "🍔")

    def test_keeping_its_own_name_is_not_a_duplicate(self, client, make):
        food = make("Food")
        assert self.put(client, food, name="Food", icon="🍔").status_code == status.HTTP_200_OK

    def test_capitals_are_kept_as_typed(self, client, make):
        visit = make("gp visit")
        assert self.put(client, visit, name="GP Visit").json()["name"] == "GP Visit"
        assert self.put(client, visit, name="GP Visit", icon="🩺").json()["name"] == "GP Visit"
        res = client.post(f"{API}/categories/", json={"name": "gp visit"})
        assert res.status_code == status.HTTP_409_CONFLICT

    def test_name_taken_or_blank(self, client, make):
        food = make("Food")
        make("Travel")
        assert self.put(client, food, name="travel").status_code == status.HTTP_409_CONFLICT
        assert self.put(client, food, name="   ").status_code == status.HTTP_400_BAD_REQUEST

    def test_move_to_another_parent_and_to_the_top(self, client, make):
        food, travel = make("Food"), make("Travel")
        snacks = make("Snacks", food)
        assert self.put(client, snacks, name="Snacks", parent_id=travel).json()["parent_id"] == travel
        assert self.put(client, snacks, name="Snacks", parent_id=None).json()["parent_id"] is None
        names = [c["name"] for c in client.get(f"{API}/categories/").json()]
        assert names == ["Food", "Snacks", "Travel"]

    def test_moves_that_would_break_the_two_levels(self, client, make):
        food, travel = make("Food"), make("Travel")
        snacks = make("Snacks", food)
        assert self.put(client, food, name="Food", parent_id=food).status_code == status.HTTP_400_BAD_REQUEST
        assert self.put(client, travel, name="Travel", parent_id=snacks).status_code == status.HTTP_400_BAD_REQUEST
        assert self.put(client, food, name="Food", parent_id=travel).status_code == status.HTTP_400_BAD_REQUEST
        assert self.put(client, food, name="Food", parent_id=9999).status_code == status.HTTP_404_NOT_FOUND

    def test_not_found(self, client):
        assert self.put(client, 9999, name="Food").status_code == status.HTTP_404_NOT_FOUND


class TestDeleteCategory:
    @pytest.fixture
    def tree(self, client, make, spend):
        """Food > Snacks, with transactions, a split, rules, budgets and settings using them."""
        food, travel = make("Food"), make("Travel")
        snacks = make("Snacks", food)
        ids = {"food": food, "travel": travel, "snacks": snacks}
        ids["lunch"] = spend("Lunch", food)
        ids["crisps"] = spend("Crisps", snacks)
        ids["train"] = spend("Train", travel)
        ids["station"] = spend("Station", splits=[
            {"amount": 6, "category_id": travel}, {"amount": 4, "category_id": snacks},
        ])
        for keyword, category_id in (("lunch", food), ("crisps", snacks), ("train", travel)):
            assert client.post(f"{API}/rules/", json={
                "keyword": keyword, "match_field": "description", "category_id": category_id,
            }).status_code == status.HTTP_201_CREATED
        for category_id in (food, snacks, travel):
            assert client.put(f"{API}/budgets/{category_id}",
                              json={"amount": 50, "period": "monthly"}).status_code == status.HTTP_200_OK
        assert client.put(f"{API}/income/", json={
            "pay_category_ids": [travel, snacks], "savings_category_ids": [food],
        }).status_code == status.HTTP_200_OK
        return ids

    @staticmethod
    def categories_of(db_session, expense_id):
        db_session.expire_all()
        expense = db_session.get(Expense, expense_id)
        return expense.category_id, [p.category_id for p in expense.splits]

    @staticmethod
    def rules(client):
        return {r["keyword"]: r["category_id"] for r in client.get(f"{API}/rules/").json()["items"]}

    def test_usage_includes_subcategories_and_splits(self, client, tree):
        assert client.get(f"{API}/categories/{tree['food']}/usage").json() == {
            "transactions": 3, "rules": 2, "budgets": 2, "subcategories": 1, "counted_as": ["pay", "saving"],
        }
        assert client.get(f"{API}/categories/{tree['snacks']}/usage").json() == {
            "transactions": 2, "rules": 1, "budgets": 1, "subcategories": 0, "counted_as": ["pay"],
        }

    def test_transactions_include_subcategories_and_only_the_split_part_filed_here(self, client, tree):
        rows = client.get(f"{API}/categories/{tree['food']}/transactions").json()
        assert [(r["description"], r["amount"], r["is_part"], r["category_name"]) for r in rows] == [
            ("Station", 4, True, "Snacks"), ("Crisps", 10, False, "Snacks"), ("Lunch", 10, False, "Food"),
        ]
        assert rows[0]["date"] == "2026-01-15"
        assert len(client.get(f"{API}/categories/{tree['snacks']}/transactions").json()) == 2
        assert client.get(f"{API}/categories/9999/transactions").status_code == status.HTTP_404_NOT_FOUND

    def test_split_keeps_a_category_from_its_remaining_parts(self, client, db_session, tree):
        client.delete(f"{API}/categories/{tree['travel']}")  # the station split's biggest part
        assert self.categories_of(db_session, tree["station"]) == (tree["snacks"], [None, tree["snacks"]])

    def test_delete_leaves_transactions_uncategorised(self, client, db_session, tree):
        assert client.delete(f"{API}/categories/{tree['food']}").status_code == status.HTTP_204_NO_CONTENT
        assert [c["name"] for c in client.get(f"{API}/categories/").json()] == ["Travel"]
        assert db_session.query(CategoryModel).count() == 1  # the subcategory went too
        assert self.categories_of(db_session, tree["lunch"]) == (None, [])
        assert self.categories_of(db_session, tree["crisps"]) == (None, [])
        assert self.categories_of(db_session, tree["train"]) == (tree["travel"], [])
        assert self.categories_of(db_session, tree["station"])[1] == [tree["travel"], None]
        assert self.rules(client) == {"train": tree["travel"]}

    def test_delete_clears_budgets_and_settings(self, client, tree):
        client.delete(f"{API}/categories/{tree['food']}")
        assert [b["category_id"] for b in client.get(f"{API}/budgets/").json()] == [tree["travel"]]
        income = client.get(f"{API}/income/").json()
        assert income["pay_category_ids"] == [tree["travel"]]
        assert income["savings_category_ids"] == []
        assert income["investment_category_ids"] is None  # never chosen, so still suggested

    def test_delete_moving_transactions_and_rules(self, client, db_session, tree):
        res = client.delete(f"{API}/categories/{tree['snacks']}", params={"move_to": tree["food"]})
        assert res.status_code == status.HTTP_204_NO_CONTENT
        assert self.categories_of(db_session, tree["crisps"]) == (tree["food"], [])
        assert self.categories_of(db_session, tree["station"])[1] == [tree["travel"], tree["food"]]
        assert self.rules(client) == {"lunch": tree["food"], "crisps": tree["food"], "train": tree["travel"]}

    def test_cannot_move_into_what_is_being_deleted(self, client, db_session, tree):
        for target in ("food", "snacks"):
            res = client.delete(f"{API}/categories/{tree['food']}", params={"move_to": tree[target]})
            assert res.status_code == status.HTTP_400_BAD_REQUEST
        assert self.categories_of(db_session, tree["lunch"]) == (tree["food"], [])

    def test_not_found(self, client, tree):
        assert client.delete(f"{API}/categories/9999").status_code == status.HTTP_404_NOT_FOUND
        assert client.get(f"{API}/categories/9999/usage").status_code == status.HTTP_404_NOT_FOUND
        res = client.delete(f"{API}/categories/{tree['food']}", params={"move_to": 9999})
        assert res.status_code == status.HTTP_404_NOT_FOUND
