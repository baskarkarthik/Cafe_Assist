-- Zero-Waste Deal AI — PostgreSQL 16 Initial Migration
-- Enforces non-negative inventory and bounded discounts at the database layer.

CREATE TABLE IF NOT EXISTS cafes (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    neighborhood TEXT NOT NULL,
    address TEXT NOT NULL,
    closing_time TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS food_items (
    id TEXT PRIMARY KEY,
    cafe_id TEXT NOT NULL REFERENCES cafes(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    category TEXT NOT NULL CHECK (category IN ('pastry', 'sandwich', 'salad', 'beverage', 'hot_meal')),
    image_key TEXT NOT NULL DEFAULT 'croissant',
    original_price_paise INTEGER NOT NULL CHECK (original_price_paise > 0),
    quantity_initial INTEGER NOT NULL CHECK (quantity_initial > 0),
    quantity_available INTEGER NOT NULL CHECK (quantity_available >= 0 AND quantity_available <= quantity_initial),
    storage_condition TEXT NOT NULL CHECK (storage_condition IN ('ambient', 'refrigerated_4c', 'hot_hold_60c')),
    prepared_at TIMESTAMPTZ NOT NULL,
    use_by_deadline TIMESTAMPTZ NOT NULL,
    estimated_weight_grams INTEGER NOT NULL CHECK (estimated_weight_grams > 0),
    dietary_notes TEXT NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CHECK (use_by_deadline > prepared_at)
);

CREATE TABLE IF NOT EXISTS deals (
    id TEXT PRIMARY KEY,
    cafe_id TEXT NOT NULL REFERENCES cafes(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    description TEXT NOT NULL,
    deal_type TEXT NOT NULL CHECK (deal_type IN ('single', 'combo')),
    discount_percent INTEGER NOT NULL CHECK (discount_percent BETWEEN 10 AND 80),
    original_total_paise INTEGER NOT NULL CHECK (original_total_paise > 0),
    deal_price_paise INTEGER NOT NULL CHECK (deal_price_paise > 0 AND deal_price_paise < original_total_paise),
    ai_generated BOOLEAN NOT NULL DEFAULT TRUE,
    ai_rationale TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL CHECK (status IN ('pending_approval', 'active', 'rejected', 'expired', 'sold_out')),
    expires_at TIMESTAMPTZ NOT NULL,
    approved_by TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS deal_items (
    id SERIAL PRIMARY KEY,
    deal_id TEXT NOT NULL REFERENCES deals(id) ON DELETE CASCADE,
    food_item_id TEXT NOT NULL REFERENCES food_items(id) ON DELETE CASCADE,
    quantity_per_deal INTEGER NOT NULL DEFAULT 1 CHECK (quantity_per_deal > 0)
);

CREATE TABLE IF NOT EXISTS orders (
    id TEXT PRIMARY KEY,
    deal_id TEXT NOT NULL REFERENCES deals(id) ON DELETE RESTRICT,
    cafe_id TEXT NOT NULL REFERENCES cafes(id) ON DELETE RESTRICT,
    customer_name TEXT NOT NULL,
    customer_phone TEXT NOT NULL,
    quantity INTEGER NOT NULL CHECK (quantity > 0),
    total_paise INTEGER NOT NULL CHECK (total_paise > 0),
    pickup_code TEXT NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('reserved', 'picked_up', 'cancelled')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS safety_audit_logs (
    id SERIAL PRIMARY KEY,
    action TEXT NOT NULL,
    actor_type TEXT NOT NULL CHECK (actor_type IN ('system', 'admin', 'ai', 'customer')),
    details_json TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_food_items_cafe_deadline ON food_items(cafe_id, use_by_deadline);
CREATE INDEX IF NOT EXISTS idx_deals_status_expires ON deals(status, expires_at);
CREATE INDEX IF NOT EXISTS idx_orders_deal_id ON orders(deal_id);
