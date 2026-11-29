from datetime import datetime, timedelta, timezone
from sqlalchemy.orm import Session
from .models import Cafe, Deal, DealItem, FoodItem, Order, SafetyAuditLog


def seed_demo_data(db: Session) -> None:
    existing = db.query(Cafe).filter(Cafe.id == "cafe_koramangala").first()
    if existing:
        return

    now = datetime.now(timezone.utc)

    cafe = Cafe(
        id="cafe_koramangala",
        name="Brew & Crumb Roastery",
        neighborhood="Koramangala 4th Block, Bengaluru",
        address="80 Feet Rd, Koramangala, Bengaluru 560034",
        closing_time="21:30 IST",
    )
    db.add(cafe)

    items = [
        FoodItem(
            id="item_croissant",
            cafe_id=cafe.id,
            name="Cultured Butter Croissant Pack (2 pcs)",
            category="pastry",
            image_key="croissant",
            original_price_paise=32000,
            quantity_initial=12,
            quantity_available=8,
            storage_condition="ambient",
            prepared_at=now - timedelta(hours=4),
            use_by_deadline=now + timedelta(hours=4, minutes=30),
            estimated_weight_grams=190,
            dietary_notes="Vegetarian · Contains wheat & dairy",
        ),
        FoodItem(
            id="item_focaccia",
            cafe_id=cafe.id,
            name="Rosemary Focaccia Caprese Sandwich",
            category="sandwich",
            image_key="sandwich",
            original_price_paise=38000,
            quantity_initial=8,
            quantity_available=5,
            storage_condition="refrigerated_4c",
            prepared_at=now - timedelta(hours=3),
            use_by_deadline=now + timedelta(hours=3, minutes=15),
            estimated_weight_grams=280,
            dietary_notes="Vegetarian · Chilled 4°C",
        ),
        FoodItem(
            id="item_danish",
            cafe_id=cafe.id,
            name="Blueberry Almond Danish & Cardamom Bun",
            category="pastry",
            image_key="danish",
            original_price_paise=34000,
            quantity_initial=10,
            quantity_available=6,
            storage_condition="ambient",
            prepared_at=now - timedelta(hours=5),
            use_by_deadline=now + timedelta(hours=2, minutes=45),
            estimated_weight_grams=220,
            dietary_notes="Vegetarian · Contains tree nuts",
        ),
        FoodItem(
            id="item_matcha",
            cafe_id=cafe.id,
            name="Iced Ceremonial Matcha Oat Latte",
            category="beverage",
            image_key="matcha",
            original_price_paise=29000,
            quantity_initial=9,
            quantity_available=6,
            storage_condition="refrigerated_4c",
            prepared_at=now - timedelta(hours=1),
            use_by_deadline=now + timedelta(hours=3, minutes=30),
            estimated_weight_grams=320,
            dietary_notes="Vegan · Oat milk",
        ),
        FoodItem(
            id="item_financier",
            cafe_id=cafe.id,
            name="Pistachio Brown-Butter Financier",
            category="pastry",
            image_key="matcha",
            original_price_paise=18000,
            quantity_initial=10,
            quantity_available=7,
            storage_condition="ambient",
            prepared_at=now - timedelta(hours=4),
            use_by_deadline=now + timedelta(hours=5),
            estimated_weight_grams=95,
            dietary_notes="Vegetarian · Contains pistachios",
        ),
        FoodItem(
            id="item_expired_demo",
            cafe_id=cafe.id,
            name="Morning Egg Brioche Melt (Expired Safety Example)",
            category="hot_meal",
            image_key="sandwich",
            original_price_paise=31000,
            quantity_initial=4,
            quantity_available=2,
            storage_condition="hot_hold_60c",
            prepared_at=now - timedelta(hours=5),
            use_by_deadline=now - timedelta(minutes=20),
            estimated_weight_grams=240,
            dietary_notes="Excluded automatically by food-safety engine",
        ),
    ]
    db.add_all(items)

    deals = [
        Deal(
            id="deal_croissant_45",
            cafe_id=cafe.id,
            title="Evening Flaky Pastry Box (2 Butter Croissants)",
            description="Laminated French-butter croissants baked this morning. Warm for 2 minutes before serving.",
            deal_type="single",
            discount_percent=45,
            original_total_paise=32000,
            deal_price_paise=17600,
            ai_generated=True,
            ai_rationale="High ambient pastry stock with 4.5h window; 45% off clears tray before close.",
            status="active",
            expires_at=now + timedelta(hours=4, minutes=30),
            approved_by="manager@brewandcrumb.in",
        ),
        Deal(
            id="deal_focaccia_40",
            cafe_id=cafe.id,
            title="Chilled Rosemary Focaccia Caprese",
            description="Heirloom tomato, buffalo mozzarella, and fresh basil pesto on house-baked focaccia.",
            deal_type="single",
            discount_percent=40,
            original_total_paise=38000,
            deal_price_paise=22800,
            ai_generated=True,
            ai_rationale="Refrigerated savoury item within 3h15m of deadline; 40% discount drives evening commuter pickup.",
            status="active",
            expires_at=now + timedelta(hours=3, minutes=15),
            approved_by="manager@brewandcrumb.in",
        ),
        Deal(
            id="deal_danish_50",
            cafe_id=cafe.id,
            title="Blueberry Danish & Cardamom Twist Duo",
            description="Crisp berry almond danish paired with a spiced Swedish cardamom knot.",
            deal_type="single",
            discount_percent=50,
            original_total_paise=34000,
            deal_price_paise=17000,
            ai_generated=True,
            ai_rationale="Under 3 hours left before closing; 50% discount maximizes waste recovery.",
            status="active",
            expires_at=now + timedelta(hours=2, minutes=45),
            approved_by="manager@brewandcrumb.in",
        ),
        Deal(
            id="deal_matcha_combo",
            cafe_id=cafe.id,
            title="Matcha Oat & Pistachio Financier Combo",
            description="Chilled ceremonial matcha oat latte bundled with a warm pistachio almond financier.",
            deal_type="combo",
            discount_percent=38,
            original_total_paise=47000,
            deal_price_paise=29100,
            ai_generated=True,
            ai_rationale="Pairs surplus oat matcha with pistachio bake for higher basket recovery.",
            status="active",
            expires_at=now + timedelta(hours=3, minutes=30),
            approved_by="manager@brewandcrumb.in",
        ),
    ]
    db.add_all(deals)

    db.add_all(
        [
            DealItem(deal_id="deal_croissant_45", food_item_id="item_croissant", quantity_per_deal=1),
            DealItem(deal_id="deal_focaccia_40", food_item_id="item_focaccia", quantity_per_deal=1),
            DealItem(deal_id="deal_danish_50", food_item_id="item_danish", quantity_per_deal=1),
            DealItem(deal_id="deal_matcha_combo", food_item_id="item_matcha", quantity_per_deal=1),
            DealItem(deal_id="deal_matcha_combo", food_item_id="item_financier", quantity_per_deal=1),
        ]
    )

    sample_orders = [
        Order(
            id="ord_seed_1",
            deal_id="deal_croissant_45",
            cafe_id=cafe.id,
            customer_name="Ananya Sharma",
            customer_phone="+91 98450 11223",
            quantity=2,
            total_paise=35200,
            pickup_code="ZW481",
            status="picked_up",
            created_at=now - timedelta(minutes=55),
        ),
        Order(
            id="ord_seed_2",
            deal_id="deal_focaccia_40",
            cafe_id=cafe.id,
            customer_name="Rohan Nair",
            customer_phone="+91 99001 44556",
            quantity=1,
            total_paise=22800,
            pickup_code="ZW732",
            status="reserved",
            created_at=now - timedelta(minutes=18),
        ),
    ]
    db.add_all(sample_orders)

    db.add(
        SafetyAuditLog(
            action="seed_initialized",
            actor_type="system",
            details_json='{"cafe":"Brew & Crumb Roastery","currency":"INR"}',
        )
    )
    db.commit()
