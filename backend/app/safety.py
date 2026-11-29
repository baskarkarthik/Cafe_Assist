from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from .models import FoodItem


MIN_PICKUP_BUFFER_MINUTES = 30

# Maximum safe holding window from preparation timestamp by storage condition
MAX_HOLD_HOURS_BY_STORAGE = {
    "ambient": 18,
    "refrigerated_4c": 24,
    "hot_hold_60c": 4,
}

# Compatible storage conditions by food category
ALLOWED_STORAGE_BY_CATEGORY = {
    "pastry": {"ambient", "refrigerated_4c"},
    "sandwich": {"refrigerated_4c"},
    "salad": {"refrigerated_4c"},
    "beverage": {"refrigerated_4c", "ambient"},
    "hot_meal": {"hot_hold_60c", "refrigerated_4c"},
}


@dataclass(frozen=True)
class SafetyEvaluation:
    eligible: bool
    reason: str
    urgency_tier: str
    safe_deal_expiry: datetime | None


def ensure_utc(dt: datetime) -> datetime:
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def evaluate_item_safety(item: FoodItem, now: datetime | None = None) -> SafetyEvaluation:
    current = ensure_utc(now or datetime.now(timezone.utc))
    prepared = ensure_utc(item.prepared_at)
    deadline = ensure_utc(item.use_by_deadline)

    if item.quantity_available <= 0:
        return SafetyEvaluation(False, "Out of stock", "none", None)

    if deadline <= prepared:
        return SafetyEvaluation(False, "Invalid use-by deadline before preparation time", "unsafe", None)

    if prepared > current + timedelta(minutes=5):
        return SafetyEvaluation(False, "Preparation timestamp cannot be in the future", "unsafe", None)

    allowed_storage = ALLOWED_STORAGE_BY_CATEGORY.get(item.category, set())
    if item.storage_condition not in allowed_storage:
        return SafetyEvaluation(
            False,
            f"Unsafe storage '{item.storage_condition}' for category '{item.category}'",
            "unsafe",
            None,
        )

    max_hold = timedelta(hours=MAX_HOLD_HOURS_BY_STORAGE[item.storage_condition])
    if (deadline - prepared) > max_hold:
        return SafetyEvaluation(
            False,
            f"Use-by window exceeds {MAX_HOLD_HOURS_BY_STORAGE[item.storage_condition]}h limit for {item.storage_condition}",
            "unsafe",
            None,
        )

    remaining = deadline - current
    if remaining <= timedelta(0):
        return SafetyEvaluation(False, "Expired past approved use-by deadline", "expired", None)

    if remaining < timedelta(minutes=MIN_PICKUP_BUFFER_MINUTES):
        return SafetyEvaluation(
            False,
            f"Less than {MIN_PICKUP_BUFFER_MINUTES}m remaining before use-by deadline",
            "closing_buffer",
            None,
        )

    if remaining <= timedelta(hours=2):
        urgency = "high"
    elif remaining <= timedelta(hours=5):
        urgency = "medium"
    else:
        urgency = "standard"

    return SafetyEvaluation(
        eligible=True,
        reason="Eligible under food-safety rules",
        urgency_tier=urgency,
        safe_deal_expiry=deadline,
    )
