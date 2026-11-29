from datetime import datetime, timezone
from sqlalchemy import (
    Boolean,
    CheckConstraint,
    DateTime,
    ForeignKey,
    Integer,
    String,
    Text,
)
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, relationship


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


class Base(DeclarativeBase):
    pass


class Cafe(Base):
    __tablename__ = "cafes"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    name: Mapped[str] = mapped_column(String(160), nullable=False)
    neighborhood: Mapped[str] = mapped_column(String(160), nullable=False)
    address: Mapped[str] = mapped_column(String(240), nullable=False)
    closing_time: Mapped[str] = mapped_column(String(32), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)

    food_items: Mapped[list["FoodItem"]] = relationship(back_populates="cafe", cascade="all, delete-orphan")
    deals: Mapped[list["Deal"]] = relationship(back_populates="cafe", cascade="all, delete-orphan")


class FoodItem(Base):
    __tablename__ = "food_items"
    __table_args__ = (
        CheckConstraint("original_price_paise > 0", name="ck_food_price_positive"),
        CheckConstraint("quantity_initial > 0", name="ck_food_qty_initial_positive"),
        CheckConstraint("quantity_available >= 0", name="ck_food_qty_non_negative"),
        CheckConstraint("quantity_available <= quantity_initial", name="ck_food_qty_bounded"),
        CheckConstraint("estimated_weight_grams > 0", name="ck_food_weight_positive"),
    )

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    cafe_id: Mapped[str] = mapped_column(ForeignKey("cafes.id", ondelete="CASCADE"), nullable=False)
    name: Mapped[str] = mapped_column(String(160), nullable=False)
    category: Mapped[str] = mapped_column(String(32), nullable=False)
    image_key: Mapped[str] = mapped_column(String(64), default="croissant", nullable=False)
    original_price_paise: Mapped[int] = mapped_column(Integer, nullable=False)
    quantity_initial: Mapped[int] = mapped_column(Integer, nullable=False)
    quantity_available: Mapped[int] = mapped_column(Integer, nullable=False)
    storage_condition: Mapped[str] = mapped_column(String(32), nullable=False)
    prepared_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    use_by_deadline: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    estimated_weight_grams: Mapped[int] = mapped_column(Integer, nullable=False)
    dietary_notes: Mapped[str] = mapped_column(String(160), default="", nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)

    cafe: Mapped["Cafe"] = relationship(back_populates="food_items")
    deal_links: Mapped[list["DealItem"]] = relationship(back_populates="food_item", cascade="all, delete-orphan")


class Deal(Base):
    __tablename__ = "deals"
    __table_args__ = (
        CheckConstraint("discount_percent >= 10 AND discount_percent <= 80", name="ck_deal_discount_bounds"),
        CheckConstraint("original_total_paise > 0", name="ck_deal_orig_price_positive"),
        CheckConstraint("deal_price_paise > 0 AND deal_price_paise < original_total_paise", name="ck_deal_price_discounted"),
    )

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    cafe_id: Mapped[str] = mapped_column(ForeignKey("cafes.id", ondelete="CASCADE"), nullable=False)
    title: Mapped[str] = mapped_column(String(180), nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False)
    deal_type: Mapped[str] = mapped_column(String(16), nullable=False)
    discount_percent: Mapped[int] = mapped_column(Integer, nullable=False)
    original_total_paise: Mapped[int] = mapped_column(Integer, nullable=False)
    deal_price_paise: Mapped[int] = mapped_column(Integer, nullable=False)
    ai_generated: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    ai_rationale: Mapped[str] = mapped_column(Text, default="", nullable=False)
    status: Mapped[str] = mapped_column(String(32), nullable=False)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    approved_by: Mapped[str | None] = mapped_column(String(160), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)

    cafe: Mapped["Cafe"] = relationship(back_populates="deals")
    items: Mapped[list["DealItem"]] = relationship(back_populates="deal", cascade="all, delete-orphan")
    orders: Mapped[list["Order"]] = relationship(back_populates="deal")


class DealItem(Base):
    __tablename__ = "deal_items"
    __table_args__ = (CheckConstraint("quantity_per_deal > 0", name="ck_deal_item_qty_positive"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    deal_id: Mapped[str] = mapped_column(ForeignKey("deals.id", ondelete="CASCADE"), nullable=False)
    food_item_id: Mapped[str] = mapped_column(ForeignKey("food_items.id", ondelete="CASCADE"), nullable=False)
    quantity_per_deal: Mapped[int] = mapped_column(Integer, default=1, nullable=False)

    deal: Mapped["Deal"] = relationship(back_populates="items")
    food_item: Mapped["FoodItem"] = relationship(back_populates="deal_links")


class Order(Base):
    __tablename__ = "orders"
    __table_args__ = (
        CheckConstraint("quantity > 0", name="ck_order_qty_positive"),
        CheckConstraint("total_paise > 0", name="ck_order_total_positive"),
    )

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    deal_id: Mapped[str] = mapped_column(ForeignKey("deals.id", ondelete="RESTRICT"), nullable=False)
    cafe_id: Mapped[str] = mapped_column(ForeignKey("cafes.id", ondelete="RESTRICT"), nullable=False)
    customer_name: Mapped[str] = mapped_column(String(120), nullable=False)
    customer_phone: Mapped[str] = mapped_column(String(32), nullable=False)
    quantity: Mapped[int] = mapped_column(Integer, nullable=False)
    total_paise: Mapped[int] = mapped_column(Integer, nullable=False)
    pickup_code: Mapped[str] = mapped_column(String(12), nullable=False)
    status: Mapped[str] = mapped_column(String(24), default="reserved", nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)

    deal: Mapped["Deal"] = relationship(back_populates="orders")


class SafetyAuditLog(Base):
    __tablename__ = "safety_audit_logs"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    action: Mapped[str] = mapped_column(String(120), nullable=False)
    actor_type: Mapped[str] = mapped_column(String(24), nullable=False)
    details_json: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)
