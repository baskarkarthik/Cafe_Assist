export type CategoryType = 'pastry' | 'sandwich' | 'salad' | 'beverage' | 'hot_meal';
export type StorageType = 'ambient' | 'refrigerated_4c' | 'hot_hold_60c';
export type DealStatus = 'pending_approval' | 'active' | 'rejected' | 'expired' | 'sold_out';
export type OrderStatus = 'reserved' | 'picked_up' | 'cancelled';

export interface FoodItem {
  id: string;
  cafe_id: string;
  name: string;
  category: CategoryType;
  image_key: string;
  original_price_paise: number;
  quantity_initial: number;
  quantity_available: number;
  storage_condition: StorageType;
  prepared_at: string;
  use_by_deadline: string;
  estimated_weight_grams: number;
  dietary_notes: string;
  safety_eligible: boolean;
  safety_reason: string;
  urgency_tier: string;
}

export interface DealItemSummary {
  food_item_id: string;
  name: string;
  category: string;
  image_key: string;
  storage_condition: string;
  quantity_per_deal: number;
  quantity_available: number;
  dietary_notes: string;
}

export interface Deal {
  id: string;
  cafe_id: string;
  cafe_name: string;
  cafe_neighborhood: string;
  title: string;
  description: string;
  deal_type: 'single' | 'combo';
  discount_percent: number;
  original_total_paise: number;
  deal_price_paise: number;
  ai_generated: boolean;
  ai_rationale: string;
  status: DealStatus;
  expires_at: string;
  max_orderable_quantity: number;
  estimated_weight_grams: number;
  items: DealItemSummary[];
}

export interface GenerateDealsResult {
  eligible_item_count: number;
  skipped_items: Array<{ item_id: string; name: string; reason: string }>;
  proposals: Deal[];
  model_used: string;
}

export interface OrderRecord {
  id: string;
  deal_id: string;
  deal_title: string;
  cafe_name: string;
  customer_name: string;
  customer_phone: string;
  quantity: number;
  total_paise: number;
  pickup_code: string;
  status: OrderStatus;
  created_at: string;
}

export interface AnalyticsSummary {
  revenue_recovered_paise: number;
  customer_savings_paise: number;
  discounted_items_sold: number;
  orders_count: number;
  estimated_waste_avoided_grams: number;
  active_deals_count: number;
  pending_deals_count: number;
  sell_through_percent: number;
  category_breakdown: Array<{
    category: string;
    units_sold: number;
    waste_avoided_grams: number;
    revenue_paise: number;
  }>;
}
