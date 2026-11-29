import json
import secrets
import uuid
from contextlib import asynccontextmanager
from datetime import datetime, timezone
from pathlib import Path
from fastapi import Depends, FastAPI, HTTPException, Query, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from .ai_deals import generate_deal_recommendations
from .auth import AdminPrincipal, issue_demo_token, require_admin
from .config import get_settings
from .db import SessionLocal, get_db, init_db
from .models import Cafe, Deal, DealItem, FoodItem, Order, SafetyAuditLog
from .safety import ensure_utc, evaluate_item_safety
from .schemas import (
    AnalyticsSummaryOut,
    DealApproveRequest,
    DealItemSummary,
    DealOut,
    DemoLoginRequest,
    FoodItemCreate,
    FoodItemOut,
    GenerateDealsRequest,
    GenerateDealsResponse,
    OrderCreateRequest,
    OrderOut,
    OrderStatusPatch,
)
from .seed import seed_demo_data


settings = get_settings()


@asynccontextmanager
async def lifespan(_app: FastAPI):
    init_db()
    with SessionLocal() as db:
        seed_demo_data(db)
    yield


app = FastAPI(
    title="Zero-Waste Deal AI API",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


def _serialize_item(item: FoodItem, now: datetime | None = None) -> FoodItemOut:
    ev = evaluate_item_safety(item, now=now)
    return FoodItemOut(
        id=item.id,
        cafe_id=item.cafe_id,
        name=item.name,
        category=item.category,  # type: ignore[arg-type]
        image_key=item.image_key,
        original_price_paise=item.original_price_paise,
        quantity_initial=item.quantity_initial,
        quantity_available=item.quantity_available,
        storage_condition=item.storage_condition,  # type: ignore[arg-type]
        prepared_at=ensure_utc(item.prepared_at),
        use_by_deadline=ensure_utc(item.use_by_deadline),
        estimated_weight_grams=item.estimated_weight_grams,
        dietary_notes=item.dietary_notes,
        safety_eligible=ev.eligible,
        safety_reason=ev.reason,
        urgency_tier=ev.urgency_tier,
    )


def _serialize_deal(deal: Deal, now: datetime | None = None) -> DealOut:
    current = ensure_utc(now or datetime.now(timezone.utc))
    item_summaries: list[DealItemSummary] = []
    max_orderable = 9999
    total_weight = 0

    for link in deal.items:
        food = link.food_item
        possible = food.quantity_available // link.quantity_per_deal
        max_orderable = min(max_orderable, possible)
        total_weight += food.estimated_weight_grams * link.quantity_per_deal
        item_summaries.append(
            DealItemSummary(
                food_item_id=food.id,
                name=food.name,
                category=food.category,
                image_key=food.image_key,
                storage_condition=food.storage_condition,
                quantity_per_deal=link.quantity_per_deal,
                quantity_available=food.quantity_available,
                dietary_notes=food.dietary_notes,
            )
        )

    if not deal.items:
        max_orderable = 0

    status_value = deal.status
    if status_value == "active":
        if ensure_utc(deal.expires_at) <= current:
            status_value = "expired"
        elif max_orderable <= 0:
            status_value = "sold_out"

    return DealOut(
        id=deal.id,
        cafe_id=deal.cafe_id,
        cafe_name=deal.cafe.name if deal.cafe else "Café",
        cafe_neighborhood=deal.cafe.neighborhood if deal.cafe else "",
        title=deal.title,
        description=deal.description,
        deal_type=deal.deal_type,  # type: ignore[arg-type]
        discount_percent=deal.discount_percent,
        original_total_paise=deal.original_total_paise,
        deal_price_paise=deal.deal_price_paise,
        ai_generated=deal.ai_generated,
        ai_rationale=deal.ai_rationale,
        status=status_value,  # type: ignore[arg-type]
        expires_at=ensure_utc(deal.expires_at),
        max_orderable_quantity=max(0, max_orderable),
        estimated_weight_grams=total_weight,
        items=item_summaries,
    )


@app.get("/api/v1/health")
def health_check(db: Session = Depends(get_db)):
    cafe_count = db.query(Cafe).count()
    return {
        "status": "ok",
        "cafes": cafe_count,
        "gemini_configured": bool(settings.gemini_api_key),
        "firebase_project_id": settings.firebase_project_id,
    }


@app.get("/api/v1/auth/status")
def auth_status():
    return {
        "firebase_project_id": settings.firebase_project_id,
        "require_firebase_auth": settings.require_firebase_auth,
        "demo_login_enabled": not settings.require_firebase_auth,
    }


@app.post("/api/v1/auth/demo-login")
def demo_login(payload: DemoLoginRequest):
    token = issue_demo_token(payload.passcode)
    return {
        "access_token": token,
        "token_type": "bearer",
        "email": "manager@brewandcrumb.in",
        "auth_mode": "demo",
    }


@app.get("/api/v1/items", response_model=list[FoodItemOut])
def list_items(
    cafe_id: str = Query(default="cafe_koramangala"),
    _admin: AdminPrincipal = Depends(require_admin),
    db: Session = Depends(get_db),
):
    now = datetime.now(timezone.utc)
    items = (
        db.query(FoodItem)
        .filter(FoodItem.cafe_id == cafe_id)
        .order_by(FoodItem.use_by_deadline.asc())
        .all()
    )
    return [_serialize_item(item, now=now) for item in items]


@app.post("/api/v1/items", response_model=FoodItemOut, status_code=status.HTTP_201_CREATED)
def create_item(
    payload: FoodItemCreate,
    admin: AdminPrincipal = Depends(require_admin),
    db: Session = Depends(get_db),
):
    cafe = db.query(Cafe).filter(Cafe.id == payload.cafe_id).first()
    if not cafe:
        raise HTTPException(status_code=404, detail="Café not found.")

    if ensure_utc(payload.use_by_deadline) <= ensure_utc(payload.prepared_at):
        raise HTTPException(
            status_code=422,
            detail="Approved use-by deadline must be after preparation timestamp.",
        )

    item = FoodItem(
        id=f"item_{uuid.uuid4().hex[:8]}",
        cafe_id=payload.cafe_id,
        name=payload.name,
        category=payload.category,
        image_key=payload.image_key,
        original_price_paise=int(round(payload.original_price_inr * 100)),
        quantity_initial=payload.quantity_initial,
        quantity_available=payload.quantity_initial,
        storage_condition=payload.storage_condition,
        prepared_at=ensure_utc(payload.prepared_at),
        use_by_deadline=ensure_utc(payload.use_by_deadline),
        estimated_weight_grams=payload.estimated_weight_grams,
        dietary_notes=payload.dietary_notes,
    )
    db.add(item)
    db.add(
        SafetyAuditLog(
            action="item_created",
            actor_type="admin",
            details_json=json.dumps({"item_id": item.id, "by": admin.email}),
        )
    )
    db.commit()
    db.refresh(item)
    return _serialize_item(item)


@app.delete("/api/v1/items/{item_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_item(
    item_id: str,
    admin: AdminPrincipal = Depends(require_admin),
    db: Session = Depends(get_db),
):
    item = db.query(FoodItem).filter(FoodItem.id == item_id).first()
    if not item:
        raise HTTPException(status_code=404, detail="Food item not found.")
    has_orders = (
        db.query(Order)
        .join(Deal, Order.deal_id == Deal.id)
        .join(DealItem, DealItem.deal_id == Deal.id)
        .filter(DealItem.food_item_id == item_id)
        .first()
    )
    if has_orders:
        raise HTTPException(
            status_code=409,
            detail="Cannot delete an item with existing customer orders; set available quantity to 0 instead.",
        )
    db.delete(item)
    db.add(
        SafetyAuditLog(
            action="item_deleted",
            actor_type="admin",
            details_json=json.dumps({"item_id": item_id, "by": admin.email}),
        )
    )
    db.commit()
    return None


@app.post("/api/v1/deals/generate", response_model=GenerateDealsResponse)
def generate_ai_deals(
    payload: GenerateDealsRequest,
    admin: AdminPrincipal = Depends(require_admin),
    db: Session = Depends(get_db),
):
    now = datetime.now(timezone.utc)
    items = (
        db.query(FoodItem)
        .filter(FoodItem.cafe_id == payload.cafe_id)
        .order_by(FoodItem.use_by_deadline.asc())
        .all()
    )
    if not items:
        raise HTTPException(status_code=404, detail="No inventory items found for this café.")

    eligible_pairs: list[tuple[FoodItem, object]] = []
    skipped: list[dict] = []

    for item in items:
        ev = evaluate_item_safety(item, now=now)
        if ev.eligible:
            eligible_pairs.append((item, ev))
        else:
            skipped.append({"item_id": item.id, "name": item.name, "reason": ev.reason})

    if not eligible_pairs:
        raise HTTPException(
            status_code=422,
            detail="No surplus inventory currently passes food-safety eligibility rules.",
        )

    try:
        proposals, model_used = generate_deal_recommendations(
            eligible_pairs,  # type: ignore[arg-type]
            focus_note=payload.focus_note,
            now=now,
        )
    except RuntimeError as exc:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Gemini deal generation failed: {str(exc)}",
        ) from exc

    created_deals: list[Deal] = []
    for prop in proposals:
        deal = Deal(
            id=f"deal_{uuid.uuid4().hex[:8]}",
            cafe_id=payload.cafe_id,
            title=prop["title"],
            description=prop["description"],
            deal_type=prop["deal_type"],
            discount_percent=prop["discount_percent"],
            original_total_paise=prop["original_total_paise"],
            deal_price_paise=prop["deal_price_paise"],
            ai_generated=True,
            ai_rationale=prop["rationale"],
            status="pending_approval",
            expires_at=prop["expires_at"],
            approved_by=None,
        )
        db.add(deal)
        db.flush()
        for item_id in prop["item_ids"]:
            db.add(DealItem(deal_id=deal.id, food_item_id=item_id, quantity_per_deal=1))
        created_deals.append(deal)

    db.add(
        SafetyAuditLog(
            action="ai_deals_generated",
            actor_type="ai",
            details_json=json.dumps(
                {
                    "by": admin.email,
                    "eligible_count": len(eligible_pairs),
                    "skipped_count": len(skipped),
                    "proposal_ids": [d.id for d in created_deals],
                    "model": model_used,
                }
            ),
        )
    )
    db.commit()

    hydrated = (
        db.query(Deal)
        .options(joinedload(Deal.cafe), joinedload(Deal.items).joinedload(DealItem.food_item))
        .filter(Deal.id.in_([d.id for d in created_deals]))
        .all()
    )
    return GenerateDealsResponse(
        eligible_item_count=len(eligible_pairs),
        skipped_items=skipped,
        proposals=[_serialize_deal(d, now=now) for d in hydrated],
        model_used=model_used,
    )


@app.get("/api/v1/deals/public", response_model=list[DealOut])
def list_public_deals(
    category: str | None = Query(default=None),
    db: Session = Depends(get_db),
):
    now = datetime.now(timezone.utc)
    deals = (
        db.query(Deal)
        .options(joinedload(Deal.cafe), joinedload(Deal.items).joinedload(DealItem.food_item))
        .filter(Deal.status == "active", Deal.expires_at > now)
        .order_by(Deal.expires_at.asc())
        .all()
    )
    results: list[DealOut] = []
    for deal in deals:
        serialized = _serialize_deal(deal, now=now)
        if serialized.status != "active" or serialized.max_orderable_quantity <= 0:
            continue
        if category and category != "all":
            if not any(item.category == category for item in serialized.items):
                continue
        results.append(serialized)
    return results


@app.get("/api/v1/deals", response_model=list[DealOut])
def list_admin_deals(
    cafe_id: str = Query(default="cafe_koramangala"),
    _admin: AdminPrincipal = Depends(require_admin),
    db: Session = Depends(get_db),
):
    now = datetime.now(timezone.utc)
    deals = (
        db.query(Deal)
        .options(joinedload(Deal.cafe), joinedload(Deal.items).joinedload(DealItem.food_item))
        .filter(Deal.cafe_id == cafe_id)
        .order_by(Deal.created_at.desc())
        .all()
    )
    return [_serialize_deal(d, now=now) for d in deals]


@app.post("/api/v1/deals/{deal_id}/approve", response_model=DealOut)
def approve_deal(
    deal_id: str,
    payload: DealApproveRequest | None = None,
    admin: AdminPrincipal = Depends(require_admin),
    db: Session = Depends(get_db),
):
    now = datetime.now(timezone.utc)
    deal = (
        db.query(Deal)
        .options(joinedload(Deal.cafe), joinedload(Deal.items).joinedload(DealItem.food_item))
        .filter(Deal.id == deal_id)
        .first()
    )
    if not deal:
        raise HTTPException(status_code=404, detail="Deal not found.")

    if not deal.items:
        raise HTTPException(status_code=422, detail="Deal has no linked food items.")

    # Re-verify deterministic food safety on all linked items before approving
    for link in deal.items:
        ev = evaluate_item_safety(link.food_item, now=now)
        if not ev.eligible:
            raise HTTPException(
                status_code=422,
                detail=f"Cannot approve deal: '{link.food_item.name}' failed safety check ({ev.reason}).",
            )

    if payload:
        if payload.title is not None:
            deal.title = payload.title.strip()
        if payload.description is not None:
            deal.description = payload.description.strip()
        if payload.discount_percent is not None:
            deal.discount_percent = payload.discount_percent
            deal.deal_price_paise = max(
                100, (deal.original_total_paise * (100 - deal.discount_percent)) // 100
            )

    # Enforce strict deadline cap: never extend past min item use_by_deadline
    deal.expires_at = min(ensure_utc(link.food_item.use_by_deadline) for link in deal.items)
    deal.status = "active"
    deal.approved_by = admin.email

    db.add(
        SafetyAuditLog(
            action="deal_approved",
            actor_type="admin",
            details_json=json.dumps({"deal_id": deal.id, "by": admin.email}),
        )
    )
    db.commit()
    db.refresh(deal)
    return _serialize_deal(deal, now=now)


@app.post("/api/v1/deals/{deal_id}/reject", response_model=DealOut)
def reject_deal(
    deal_id: str,
    admin: AdminPrincipal = Depends(require_admin),
    db: Session = Depends(get_db),
):
    deal = (
        db.query(Deal)
        .options(joinedload(Deal.cafe), joinedload(Deal.items).joinedload(DealItem.food_item))
        .filter(Deal.id == deal_id)
        .first()
    )
    if not deal:
        raise HTTPException(status_code=404, detail="Deal not found.")
    deal.status = "rejected"
    db.add(
        SafetyAuditLog(
            action="deal_rejected",
            actor_type="admin",
            details_json=json.dumps({"deal_id": deal.id, "by": admin.email}),
        )
    )
    db.commit()
    return _serialize_deal(deal)


@app.post("/api/v1/orders", response_model=OrderOut, status_code=status.HTTP_201_CREATED)
def place_order(payload: OrderCreateRequest, db: Session = Depends(get_db)):
    now = datetime.now(timezone.utc)
    is_postgres = settings.database_url.startswith("postgresql")

    try:
        if not is_postgres:
            db.connection().exec_driver_sql("BEGIN IMMEDIATE")

        deal_stmt = (
            select(Deal)
            .options(joinedload(Deal.cafe), joinedload(Deal.items))
            .where(Deal.id == payload.deal_id)
        )
        deal = db.execute(deal_stmt).unique().scalar_one_or_none()
        if not deal:
            raise HTTPException(status_code=404, detail="Deal not found.")

        if deal.status != "active":
            raise HTTPException(
                status_code=409,
                detail=f"Deal is no longer active (status: {deal.status}).",
            )

        if ensure_utc(deal.expires_at) <= now:
            deal.status = "expired"
            db.commit()
            raise HTTPException(
                status_code=409,
                detail="This deal has passed its approved use-by deadline.",
            )

        item_ids = sorted(link.food_item_id for link in deal.items)
        item_stmt = select(FoodItem).where(FoodItem.id.in_(item_ids))
        if is_postgres:
            item_stmt = item_stmt.with_for_update()

        locked_items = {
            item.id: item for item in db.execute(item_stmt).scalars().all()
        }

        for link in deal.items:
            food = locked_items.get(link.food_item_id)
            if not food:
                raise HTTPException(status_code=409, detail="Linked inventory item missing.")
            ev = evaluate_item_safety(food, now=now)
            if not ev.eligible:
                raise HTTPException(
                    status_code=409,
                    detail=f"'{food.name}' is no longer eligible ({ev.reason}).",
                )
            required_qty = payload.quantity * link.quantity_per_deal
            if food.quantity_available < required_qty:
                raise HTTPException(
                    status_code=409,
                    detail=f"Only {food.quantity_available} left for '{food.name}'.",
                )

        # Atomic decrement
        remaining_after = 9999
        for link in deal.items:
            food = locked_items[link.food_item_id]
            food.quantity_available -= payload.quantity * link.quantity_per_deal
            remaining_after = min(remaining_after, food.quantity_available // link.quantity_per_deal)

        if remaining_after <= 0:
            deal.status = "sold_out"

        pickup_code = f"ZW{secrets.randbelow(900) + 100}"
        order = Order(
            id=f"ord_{uuid.uuid4().hex[:8]}",
            deal_id=deal.id,
            cafe_id=deal.cafe_id,
            customer_name=payload.customer_name,
            customer_phone=payload.customer_phone,
            quantity=payload.quantity,
            total_paise=deal.deal_price_paise * payload.quantity,
            pickup_code=pickup_code,
            status="reserved",
        )
        db.add(order)
        db.add(
            SafetyAuditLog(
                action="order_placed",
                actor_type="customer",
                details_json=json.dumps(
                    {
                        "order_id": order.id,
                        "deal_id": deal.id,
                        "quantity": payload.quantity,
                    }
                ),
            )
        )
        db.commit()
        db.refresh(order)

        return OrderOut(
            id=order.id,
            deal_id=order.deal_id,
            deal_title=deal.title,
            cafe_name=deal.cafe.name if deal.cafe else "Café",
            customer_name=order.customer_name,
            customer_phone=order.customer_phone,
            quantity=order.quantity,
            total_paise=order.total_paise,
            pickup_code=order.pickup_code,
            status=order.status,  # type: ignore[arg-type]
            created_at=ensure_utc(order.created_at),
        )
    except HTTPException:
        db.rollback()
        raise
    except Exception:
        db.rollback()
        raise


@app.get("/api/v1/orders", response_model=list[OrderOut])
def list_orders(
    cafe_id: str = Query(default="cafe_koramangala"),
    _admin: AdminPrincipal = Depends(require_admin),
    db: Session = Depends(get_db),
):
    orders = (
        db.query(Order)
        .options(joinedload(Order.deal).joinedload(Deal.cafe))
        .filter(Order.cafe_id == cafe_id)
        .order_by(Order.created_at.desc())
        .all()
    )
    return [
        OrderOut(
            id=o.id,
            deal_id=o.deal_id,
            deal_title=o.deal.title if o.deal else "Deal",
            cafe_name=o.deal.cafe.name if o.deal and o.deal.cafe else "Café",
            customer_name=o.customer_name,
            customer_phone=o.customer_phone,
            quantity=o.quantity,
            total_paise=o.total_paise,
            pickup_code=o.pickup_code,
            status=o.status,  # type: ignore[arg-type]
            created_at=ensure_utc(o.created_at),
        )
        for o in orders
    ]


@app.patch("/api/v1/orders/{order_id}/status", response_model=OrderOut)
def update_order_status(
    order_id: str,
    payload: OrderStatusPatch,
    admin: AdminPrincipal = Depends(require_admin),
    db: Session = Depends(get_db),
):
    now = datetime.now(timezone.utc)
    order = (
        db.query(Order)
        .options(joinedload(Order.deal).joinedload(Deal.cafe), joinedload(Order.deal).joinedload(Deal.items).joinedload(DealItem.food_item))
        .filter(Order.id == order_id)
        .first()
    )
    if not order:
        raise HTTPException(status_code=404, detail="Order not found.")

    prev_status = order.status
    order.status = payload.status

    if prev_status != "cancelled" and payload.status == "cancelled" and order.deal:
        for link in order.deal.items:
            link.food_item.quantity_available = min(
                link.food_item.quantity_initial,
                link.food_item.quantity_available + order.quantity * link.quantity_per_deal,
            )
        if order.deal.status == "sold_out" and ensure_utc(order.deal.expires_at) > now:
            order.deal.status = "active"

    db.add(
        SafetyAuditLog(
            action="order_status_updated",
            actor_type="admin",
            details_json=json.dumps(
                {"order_id": order.id, "from": prev_status, "to": payload.status, "by": admin.email}
            ),
        )
    )
    db.commit()
    db.refresh(order)

    return OrderOut(
        id=order.id,
        deal_id=order.deal_id,
        deal_title=order.deal.title if order.deal else "Deal",
        cafe_name=order.deal.cafe.name if order.deal and order.deal.cafe else "Café",
        customer_name=order.customer_name,
        customer_phone=order.customer_phone,
        quantity=order.quantity,
        total_paise=order.total_paise,
        pickup_code=order.pickup_code,
        status=order.status,  # type: ignore[arg-type]
        created_at=ensure_utc(order.created_at),
    )


@app.get("/api/v1/analytics/summary", response_model=AnalyticsSummaryOut)
def get_analytics_summary(
    cafe_id: str = Query(default="cafe_koramangala"),
    db: Session = Depends(get_db),
):
    now = datetime.now(timezone.utc)
    orders = (
        db.query(Order)
        .options(joinedload(Order.deal).joinedload(Deal.items).joinedload(DealItem.food_item))
        .filter(Order.cafe_id == cafe_id, Order.status != "cancelled")
        .all()
    )
    items = db.query(FoodItem).filter(FoodItem.cafe_id == cafe_id).all()
    deals = db.query(Deal).filter(Deal.cafe_id == cafe_id).all()

    revenue_paise = 0
    savings_paise = 0
    discounted_items_sold = 0
    waste_avoided_grams = 0
    category_stats: dict[str, dict] = {}

    for order in orders:
        revenue_paise += order.total_paise
        if order.deal:
            orig = order.deal.original_total_paise * order.quantity
            savings_paise += max(0, orig - order.total_paise)
            for link in order.deal.items:
                units = order.quantity * link.quantity_per_deal
                discounted_items_sold += units
                grams = link.food_item.estimated_weight_grams * units
                waste_avoided_grams += grams
                cat = link.food_item.category
                if cat not in category_stats:
                    category_stats[cat] = {
                        "category": cat,
                        "units_sold": 0,
                        "waste_avoided_grams": 0,
                        "revenue_paise": 0,
                    }
                category_stats[cat]["units_sold"] += units
                category_stats[cat]["waste_avoided_grams"] += grams
                category_stats[cat]["revenue_paise"] += order.total_paise // max(1, len(order.deal.items))

    total_initial = sum(i.quantity_initial for i in items)
    total_sold_inventory = sum(i.quantity_initial - i.quantity_available for i in items)
    sell_through = round((total_sold_inventory / total_initial) * 100, 1) if total_initial else 0.0

    active_count = sum(1 for d in deals if d.status == "active" and ensure_utc(d.expires_at) > now)
    pending_count = sum(1 for d in deals if d.status == "pending_approval")

    return AnalyticsSummaryOut(
        revenue_recovered_paise=revenue_paise,
        customer_savings_paise=savings_paise,
        discounted_items_sold=discounted_items_sold,
        orders_count=len(orders),
        estimated_waste_avoided_grams=waste_avoided_grams,
        active_deals_count=active_count,
        pending_deals_count=pending_count,
        sell_through_percent=sell_through,
        category_breakdown=sorted(
            category_stats.values(), key=lambda x: x["revenue_paise"], reverse=True
        ),
    )


# Serve compiled React SPA in Cloud Run / single-container mode
static_path = Path(settings.static_dir)
if static_path.exists() and (static_path / "index.html").exists():
    assets_dir = static_path / "assets"
    if assets_dir.exists():
        app.mount("/assets", StaticFiles(directory=str(assets_dir)), name="assets")
    src_assets_dir = static_path / "src" / "assets"
    if src_assets_dir.exists():
        app.mount("/src/assets", StaticFiles(directory=str(src_assets_dir)), name="src_assets")

    @app.get("/{full_path:path}")
    def serve_spa(full_path: str):
        candidate = (static_path / full_path).resolve()
        if full_path and candidate.is_file() and str(candidate).startswith(str(static_path.resolve())):
            return FileResponse(candidate)
        return FileResponse(static_path / "index.html")
