"""Tests for the category rules API endpoints."""
import pytest
from fastapi import status

from app.models.category import Category as CategoryModel
from app.models.category_rules import CategoryRule


class TestRulesEndpoints:
    """Test suite for the category rules API endpoints."""

    @pytest.fixture
    def category(self, db_session) -> CategoryModel:
        cat = CategoryModel(name="Groceries")
        db_session.add(cat)
        db_session.flush()
        return cat

    def test_list_rules_empty(self, client):
        """Returns paginated empty response when no rules exist."""
        response = client.get("/api/v1/rules/")
        assert response.status_code == status.HTTP_200_OK
        data = response.json()
        assert data["items"] == []
        assert data["total"] == 0

    def test_create_rule_success(self, client, category):
        """POST creates a rule and returns it with category details."""
        response = client.post(
            "/api/v1/rules/",
            json={"keyword": "Tesco", "match_field": "description", "category_id": category.id},
        )
        assert response.status_code == status.HTTP_201_CREATED
        data = response.json()
        assert data["keyword"] == "tesco"
        assert data["match_field"] == "description"
        assert data["category_id"] == category.id

    def test_create_rule_normalises_keyword(self, client, category):
        """Keyword is lowercased and stripped."""
        response = client.post(
            "/api/v1/rules/",
            json={"keyword": "  AMAZON  ", "match_field": "description", "category_id": category.id},
        )
        assert response.status_code == status.HTTP_201_CREATED
        assert response.json()["keyword"] == "amazon"

    def test_create_rule_invalid_category_returns_404(self, client):
        """POST with non-existent category_id returns 404."""
        response = client.post(
            "/api/v1/rules/",
            json={"keyword": "test", "match_field": "description", "category_id": 9999},
        )
        assert response.status_code == status.HTTP_404_NOT_FOUND

    def test_create_duplicate_rule_returns_409(self, client, category):
        """Creating the same keyword+match_field pair twice returns 400."""
        payload = {"keyword": "netflix", "match_field": "description", "category_id": category.id}
        client.post("/api/v1/rules/", json=payload)
        response = client.post("/api/v1/rules/", json=payload)
        assert response.status_code == status.HTTP_409_CONFLICT
        assert "already exists" in response.json()["detail"].lower()

    def test_list_rules_returns_created(self, client, category):
        """Listed rules include the one just created."""
        client.post(
            "/api/v1/rules/",
            json={"keyword": "costa", "match_field": "description", "category_id": category.id},
        )
        response = client.get("/api/v1/rules/")
        keywords = [r["keyword"] for r in response.json()["items"]]
        assert "costa" in keywords

    def test_list_rules_search_by_keyword(self, client, category):
        """q param filters rules by keyword."""
        client.post("/api/v1/rules/", json={"keyword": "mcdonalds", "match_field": "description", "category_id": category.id})
        client.post("/api/v1/rules/", json={"keyword": "starbucks", "match_field": "description", "category_id": category.id})
        response = client.get("/api/v1/rules/?q=mcdonalds")
        data = response.json()
        assert data["total"] == 1
        assert data["items"][0]["keyword"] == "mcdonalds"

    def test_list_rules_pagination(self, client, category):
        """page and page_size params slice results correctly."""
        for i in range(5):
            client.post(
                "/api/v1/rules/",
                json={"keyword": f"shop{i}", "match_field": "description", "category_id": category.id},
            )
        response = client.get("/api/v1/rules/?page=1&page_size=2")
        data = response.json()
        assert len(data["items"]) == 2
        assert data["total"] == 5
        assert data["pages"] == 3

    def test_delete_rule_success(self, client, category):
        """DELETE removes the rule and it no longer appears in list."""
        create_resp = client.post(
            "/api/v1/rules/",
            json={"keyword": "toDelete", "match_field": "description", "category_id": category.id},
        )
        rule_id = create_resp.json()["id"]
        response = client.delete(f"/api/v1/rules/{rule_id}")
        assert response.status_code == status.HTTP_204_NO_CONTENT

        list_resp = client.get("/api/v1/rules/")
        ids = [r["id"] for r in list_resp.json()["items"]]
        assert rule_id not in ids

    def test_delete_nonexistent_rule_returns_404(self, client):
        """DELETE on a non-existent rule returns 404."""
        response = client.delete("/api/v1/rules/9999")
        assert response.status_code == status.HTTP_404_NOT_FOUND

    def _create(self, client, category, keyword="tesco"):
        return client.post(
            "/api/v1/rules/",
            json={"keyword": keyword, "match_field": "description", "category_id": category.id},
        ).json()["id"]

    def test_update_rule_changes_keyword_field_and_category(self, client, db_session, category):
        """PUT changes a rule and returns it, with its new category."""
        other = CategoryModel(name="Eating out")
        db_session.add(other)
        db_session.flush()
        rule_id = self._create(client, category)
        response = client.put(
            f"/api/v1/rules/{rule_id}",
            json={"keyword": "  Tesco Express ", "match_field": "notes", "category_id": other.id},
        )
        assert response.status_code == status.HTTP_200_OK
        data = response.json()
        assert data["keyword"] == "tesco express"
        assert data["match_field"] == "notes"
        assert data["category_id"] == other.id
        assert data["category"]["name"] == "Eating out"

    def test_update_rule_can_keep_its_own_keyword(self, client, category):
        """Saving a rule unchanged isn't a clash with itself."""
        rule_id = self._create(client, category)
        response = client.put(
            f"/api/v1/rules/{rule_id}",
            json={"keyword": "tesco", "match_field": "description", "category_id": category.id},
        )
        assert response.status_code == status.HTTP_200_OK

    def test_update_rule_to_another_rules_keyword_returns_409(self, client, category):
        """A rule can't take a keyword another rule already uses."""
        self._create(client, category, "tesco")
        rule_id = self._create(client, category, "aldi")
        response = client.put(
            f"/api/v1/rules/{rule_id}",
            json={"keyword": "tesco", "match_field": "description", "category_id": category.id},
        )
        assert response.status_code == status.HTTP_409_CONFLICT

    def test_update_rule_rejects_blank_keyword_and_unknown_field(self, client, category):
        rule_id = self._create(client, category)
        blank = client.put(f"/api/v1/rules/{rule_id}", json={"keyword": "  ", "match_field": "description", "category_id": category.id})
        field = client.put(f"/api/v1/rules/{rule_id}", json={"keyword": "x", "match_field": "amount", "category_id": category.id})
        assert blank.status_code == status.HTTP_400_BAD_REQUEST
        assert field.status_code == status.HTTP_400_BAD_REQUEST

    def test_update_rule_unknown_rule_or_category_returns_404(self, client, category):
        rule_id = self._create(client, category)
        missing_rule = client.put("/api/v1/rules/9999", json={"keyword": "x", "match_field": "description", "category_id": category.id})
        missing_cat = client.put(f"/api/v1/rules/{rule_id}", json={"keyword": "x", "match_field": "description", "category_id": 9999})
        assert missing_rule.status_code == status.HTTP_404_NOT_FOUND
        assert missing_cat.status_code == status.HTTP_404_NOT_FOUND


class TestRulePreviewAndApply:
    """Previewing what a rule would match, and filing uncategorised matches on create."""

    @pytest.fixture
    def setup(self, db_session):
        import datetime
        from app.models.bank_account import BankAccount
        from app.models.expense import Expense

        acc = BankAccount(
            account_name="Rules Test", bank_name="Test Bank", amount_style="single_column",
            invert_amounts=False, mappings={"date_column": "Date"},
        )
        groceries = CategoryModel(name="Groceries")
        eating = CategoryModel(name="Eating Out")
        db_session.add_all([acc, groceries, eating])
        db_session.flush()

        def add(desc, day, category=None, notes=None):
            e = Expense(
                account_id=acc.id, description=desc, notes=notes, amount=10.0, is_income=False,
                date=datetime.date(2026, 9, day), transaction_hash=f"h-{desc}-{day}",
                category_id=category.id if category else None,
            )
            db_session.add(e)
            return e

        rows = {
            "weekly": add("TESCO STORES 3297", 1),
            "extra": add("Tesco Extra", 5, groceries),
            "cafe": add("Tesco Cafe", 9, eating),
            "partial": add("Tescom Electronics", 12),       # not a whole-word match
            "noted": add("Card payment", 14, notes="tesco"),  # only in notes
        }
        db_session.flush()
        return {"groceries": groceries, "eating": eating, "rows": rows}

    def test_preview_counts_whole_word_matches_by_category(self, client, setup):
        resp = client.get("/api/v1/rules/preview", params={
            "keyword": " Tesco ", "match_field": "description", "category_id": setup["groceries"].id,
        })
        assert resp.status_code == status.HTTP_200_OK
        data = resp.json()
        assert data["keyword"] == "tesco"
        assert data["match_count"] == 3
        assert data["uncategorised_count"] == 1
        assert data["same_category_count"] == 1
        assert data["other_category_count"] == 1
        assert data["duplicate"] is False
        # Newest first, with category names
        assert [e["description"] for e in data["examples"]] == ["Tesco Cafe", "Tesco Extra", "TESCO STORES 3297"]
        assert data["examples"][0]["category_name"] == "Eating Out"
        assert data["examples"][0]["date"] == "09/09/2026"

    def test_preview_matches_notes_when_asked(self, client, setup):
        data = client.get("/api/v1/rules/preview", params={"keyword": "tesco", "match_field": "notes"}).json()
        assert data["match_count"] == 1
        assert data["examples"][0]["description"] == "Card payment"

    def test_preview_treats_like_wildcards_literally(self, client, setup):
        data = client.get("/api/v1/rules/preview", params={"keyword": "%"}).json()
        assert data["match_count"] == 0

    def test_preview_flags_an_existing_rule(self, client, setup):
        client.post("/api/v1/rules/", json={
            "keyword": "tesco", "match_field": "description", "category_id": setup["groceries"].id,
        })
        data = client.get("/api/v1/rules/preview", params={"keyword": "TESCO"}).json()
        assert data["duplicate"] is True

    def test_preview_rejects_an_unknown_field(self, client, setup):
        resp = client.get("/api/v1/rules/preview", params={"keyword": "tesco", "match_field": "amount"})
        assert resp.status_code == status.HTTP_422_UNPROCESSABLE_ENTITY

    def test_create_can_file_uncategorised_matches_only(self, client, db_session, setup):
        resp = client.post("/api/v1/rules/", json={
            "keyword": "tesco", "match_field": "description",
            "category_id": setup["groceries"].id, "apply_to_uncategorised": True,
        })
        assert resp.status_code == status.HTTP_201_CREATED
        assert resp.json()["applied_count"] == 1

        rows = setup["rows"]
        for row in rows.values():
            db_session.refresh(row)
        assert rows["weekly"].category_id == setup["groceries"].id
        assert rows["cafe"].category_id == setup["eating"].id   # hand-sorted: left alone
        assert rows["partial"].category_id is None
        assert rows["noted"].category_id is None

    def test_create_without_apply_changes_nothing(self, client, db_session, setup):
        resp = client.post("/api/v1/rules/", json={
            "keyword": "tesco", "match_field": "description", "category_id": setup["groceries"].id,
        })
        assert resp.json()["applied_count"] == 0
        db_session.refresh(setup["rows"]["weekly"])
        assert setup["rows"]["weekly"].category_id is None
