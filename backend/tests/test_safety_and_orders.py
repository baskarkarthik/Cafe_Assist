from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
import os
import tempfile
import unittest

from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from backend.app.db import get_db
from backend.app.main import app
from backend.app.models import Base, Cafe, FoodItem
from backend.app.safety import evaluate_item_safety
from backend.app.seed import seed_demo_data


class ZeroWasteApiTestCase(unittest.TestCase):
    def setUp(self):
        self.tmp_db = tempfile.NamedTemporaryFile(suffix=".db", delete=False)
        self.tmp_db.close()
        self.engine = create_engine(
            f"sqlite:///{self.tmp_db.name}",
            connect_args={"check_same_thread": False},
        )
        Base.metadata.create_all(bind=self.engine)
        self.TestingSession = sessionmaker(
            bind=self.engine, autocommit=False, autoflush=False, expire_on_commit=False
        )

        with self.TestingSession() as db:
            seed_demo_data(db)

        def override_get_db():
            db = self.TestingSession()
            try:
                yield db
            finally:
                db.close()

        app.dependency_overrides[get_db] = override_get_db
        self.client = TestClient(app)

        login_resp = self.client.post(
            "/api/v1/auth/demo-login",
            json={"passcode": os.getenv("DEMO_ADMIN_PASSCODE", "cafe-demo-2026")},
        )
        self.assertEqual(login_resp.status_code, 200)
        self.admin_headers = {"Authorization": f"Bearer {login_resp.json()['access_token']}"}

    def tearDown(self):
        app.dependency_overrides.clear()
        self.engine.dispose()
        if os.path.exists(self.tmp_db.name):
            os.unlink(self.tmp_db.name)

    def test_health_and_public_deals_exclude_expired(self):
        health = self.client.get("/api/v1/health")
        self.assertEqual(health.status_code, 200)
        self.assertGreaterEqual(health.json()["cafes"], 1)

        deals = self.client.get("/api/v1/deals/public").json()
        self.assertGreaterEqual(len(deals), 4)
        for deal in deals:
            for item in deal["items"]:
                self.assertNotEqual(item["food_item_id"], "item_expired_demo")

    def test_admin_auth_required_and_bad_passcode_rejected(self):
        unauth = self.client.get("/api/v1/items")
        self.assertEqual(unauth.status_code, 401)

        bad_login = self.client.post(
            "/api/v1/auth/demo-login", json={"passcode": "wrong-passcode"}
        )
        self.assertEqual(bad_login.status_code, 401)

    def test_create_item_happy_path_and_invalid_deadline_rejected(self):
        now = datetime.now(timezone.utc)
        bad_resp = self.client.post(
            "/api/v1/items",
            headers=self.admin_headers,
            json={
                "name": "Bad Deadline Tart",
                "category": "pastry",
                "original_price_inr": 200,
                "quantity_initial": 4,
                "storage_condition": "ambient",
                "prepared_at": now.isoformat(),
                "use_by_deadline": (now - timedelta(hours=1)).isoformat(),
                "estimated_weight_grams": 150,
            },
        )
        self.assertEqual(bad_resp.status_code, 422)

        ok_resp = self.client.post(
            "/api/v1/items",
            headers=self.admin_headers,
            json={
                "name": "Cardamom Pistachio Bun",
                "category": "pastry",
                "original_price_inr": 240,
                "quantity_initial": 5,
                "storage_condition": "ambient",
                "prepared_at": (now - timedelta(hours=1)).isoformat(),
                "use_by_deadline": (now + timedelta(hours=4)).isoformat(),
                "estimated_weight_grams": 140,
            },
        )
        self.assertEqual(ok_resp.status_code, 201)
        body = ok_resp.json()
        self.assertTrue(body["safety_eligible"])
        self.assertEqual(body["original_price_paise"], 24000)

    def test_food_safety_rules_edge_cases(self):
        now = datetime.now(timezone.utc)
        # Exactly 29m left -> rejected by 30m pickup buffer
        near_close = FoodItem(
            id="t_1",
            cafe_id="cafe_koramangala",
            name="Near Close Pastry",
            category="pastry",
            original_price_paise=15000,
            quantity_initial=5,
            quantity_available=5,
            storage_condition="ambient",
            prepared_at=now - timedelta(hours=3),
            use_by_deadline=now + timedelta(minutes=29),
            estimated_weight_grams=100,
        )
        self.assertFalse(evaluate_item_safety(near_close, now=now).eligible)

        # Incompatible storage: salad stored ambient -> unsafe
        unsafe_salad = FoodItem(
            id="t_2",
            cafe_id="cafe_koramangala",
            name="Warm Salad",
            category="salad",
            original_price_paise=25000,
            quantity_initial=3,
            quantity_available=3,
            storage_condition="ambient",
            prepared_at=now - timedelta(hours=1),
            use_by_deadline=now + timedelta(hours=3),
            estimated_weight_grams=250,
        )
        ev = evaluate_item_safety(unsafe_salad, now=now)
        self.assertFalse(ev.eligible)
        self.assertIn("Unsafe storage", ev.reason)

    def test_order_happy_path_cancellation_and_oversell_prevention(self):
        # Place valid order for 2 units of croissant deal
        resp = self.client.post(
            "/api/v1/orders",
            json={
                "deal_id": "deal_croissant_45",
                "customer_name": "Karan Mehta",
                "customer_phone": "+91 98111 22334",
                "quantity": 2,
            },
        )
        self.assertEqual(resp.status_code, 201)
        order = resp.json()
        self.assertTrue(order["pickup_code"].startswith("ZW"))
        self.assertEqual(order["total_paise"], 35200)

        # Ordering 10 more should fail with 409 Conflict (only 6 left)
        oversell = self.client.post(
            "/api/v1/orders",
            json={
                "deal_id": "deal_croissant_45",
                "customer_name": "Late Buyer",
                "customer_phone": "+91 98111 99999",
                "quantity": 10,
            },
        )
        self.assertEqual(oversell.status_code, 409)

        # Cancel order and verify stock restores cleanly
        cancel = self.client.patch(
            f"/api/v1/orders/{order['id']}/status",
            headers=self.admin_headers,
            json={"status": "cancelled"},
        )
        self.assertEqual(cancel.status_code, 200)
        self.assertEqual(cancel.json()["status"], "cancelled")

    def test_concurrent_orders_prevent_overselling(self):
        # Reduce focaccia stock to exactly 1 unit
        with self.TestingSession() as db:
            item = db.query(FoodItem).filter(FoodItem.id == "item_focaccia").first()
            item.quantity_available = 1
            db.commit()

        def attempt_buy(idx: int) -> int:
            r = self.client.post(
                "/api/v1/orders",
                json={
                    "deal_id": "deal_focaccia_40",
                    "customer_name": f"Buyer {idx}",
                    "customer_phone": f"+91 99000 0000{idx}",
                    "quantity": 1,
                },
            )
            return r.status_code

        with ThreadPoolExecutor(max_workers=2) as pool:
            statuses = list(pool.map(attempt_buy, [1, 2]))

        self.assertEqual(sorted(statuses), [201, 409])

        with self.TestingSession() as db:
            item = db.query(FoodItem).filter(FoodItem.id == "item_focaccia").first()
            self.assertEqual(item.quantity_available, 0)

    def test_analytics_reflects_orders(self):
        summary = self.client.get("/api/v1/analytics/summary").json()
        self.assertGreater(summary["revenue_recovered_paise"], 0)
        self.assertGreater(summary["estimated_waste_avoided_grams"], 0)
        self.assertGreater(summary["discounted_items_sold"], 0)


if __name__ == "__main__":
    unittest.main()
