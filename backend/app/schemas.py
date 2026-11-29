from datetime import datetime
from typing import Literal
from pydantic import BaseModel, Field, field_validator


CategoryType = Literal["pastry", "sandwich", "salad", "beverage", "hot_meal"]
StorageType = Literal["ambient", "refrigerated_4c", "hot_hold_60c"]
DealType = Literal["single", "combo"]
DealStatus = Literal["pending_approval", "active", "rejected", "expired", "sold_out"]
OrderStatus = Literal["reserved", "picked_up", "cancelled"]


def sanitize_text(value: str, max_len: int) -> str:
    cleaned = " ".join(value.strip().split())
    return cleaned[:max_len]


class FoodItemCreate(BaseModel):
    cafe_id: str = Field(default="cafe_koramangala", min_length=2, max_length=64)
    name: str = Field(min_length=2, max_length=120)
    category: CategoryType
    image_key: Literal["croissant", "sandwich", "danish", "matcha", "coffee"] = "croissant"
    original_price_inr: float = Field(gt=10, le=10000)
    quantity_initial: int = Field(ge=1, le=200)
    storage_condition: StorageType
    prepared_at: datetime
    use_by_deadline: datetime
    estimated_weight_grams: int = Field(ge=30, le=5000)
    dietary_notes: str = Field(default="", max_length=120)

    @field_validator("name", "dietary_notes")
    @classmethod
    def clean_strings(cls, v: str) -> str:
        return sanitize_text(v, 160)


class FoodItemOut(BaseModel):
    id: str
    cafe_id: str
    name: str
    category: CategoryType
    image_key: str
    original_price_paise: int
    quantity_initial: int
    quantity_available: int
    storage_condition: StorageType
    prepared_at: datetime
    use_by_deadline: datetime
    estimated_weight_grams: int
    dietary_notes: str
    safety_eligible: bool
    safety_reason: str
    urgency_tier: str


class DealItemSummary(BaseModel):
    food_item_id: str
    name: str
    category: str
    image_key: str
    storage_condition: str
    quantity_per_deal: int
    quantity_available: int
    dietary_notes: str


class DealOut(BaseModel):
    id: str
    cafe_id: str
    cafe_name: str
    cafe_neighborhood: str
    title: str
    description: str
    deal_type: DealType
    discount_percent: int
    original_total_paise: int
    deal_price_paise: int
    ai_generated: bool
    ai_rationale: str
    status: DealStatus
    expires_at: datetime
    max_orderable_quantity: int
    estimated_weight_grams: int
    items: list[DealItemSummary]


class GenerateDealsRequest(BaseModel):
    cafe_id: str = Field(default="cafe_koramangala", max_length=64)
    focus_note: str = Field(default="", max_length=200)

    @field_validator("focus_note")
    @classmethod
    def clean_focus(cls, v: str) -> str:
        return sanitize_text(v, 200)


class GenerateDealsResponse(BaseModel):
    eligible_item_count: int
    skipped_items: list[dict]
    proposals: list[DealOut]
    model_used: str


class DealApproveRequest(BaseModel):
    title: str | None = Field(default=None, min_length=3, max_length=140)
    description: str | None = Field(default=None, min_length=5, max_length=320)
    discount_percent: int | None = Field(default=None, ge=10, le=80)


class OrderCreateRequest(BaseModel):
    deal_id: str = Field(min_length=2, max_length=64)
    customer_name: str = Field(min_length=2, max_length=80)
    customer_phone: str = Field(min_length=6, max_length=20)
    quantity: int = Field(ge=1, le=20)

    @field_validator("customer_name", "customer_phone")
    @classmethod
    def clean_customer(cls, v: str) -> str:
        return sanitize_text(v, 80)


class OrderOut(BaseModel):
    id: str
    deal_id: str
    deal_title: str
    cafe_name: str
    customer_name: str
    customer_phone: str
    quantity: int
    total_paise: int
    pickup_code: str
    status: OrderStatus
    created_at: datetime


class OrderStatusPatch(BaseModel):
    status: Literal["reserved", "picked_up", "cancelled"]


class AnalyticsSummaryOut(BaseModel):
    revenue_recovered_paise: int
    customer_savings_paise: int
    discounted_items_sold: int
    orders_count: int
    estimated_waste_avoided_grams: int
    active_deals_count: int
    pending_deals_count: int
    sell_through_percent: float
    category_breakdown: list[dict]


class DemoLoginRequest(BaseModel):
    passcode: str = Field(min_length=4, max_length=64)
