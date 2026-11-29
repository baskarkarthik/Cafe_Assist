import {
  AnalyticsSummary,
  Deal,
  FoodItem,
  GenerateDealsResult,
  OrderRecord,
  OrderStatus,
} from '../types';

async function apiRequest<T>(
  path: string,
  options: RequestInit = {},
  token?: string | null
): Promise<T> {
  const headers = new Headers(options.headers || {});
  if (!headers.has('Content-Type') && options.body) {
    headers.set('Content-Type', 'application/json');
  }
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const response = await fetch(path, { ...options, headers });
  if (!response.ok) {
    let detail = `Request failed (${response.status})`;
    try {
      const errJson = await response.json();
      if (typeof errJson?.detail === 'string') {
        detail = errJson.detail;
      }
    } catch {
      // keep status text
    }
    throw new Error(detail);
  }

  if (response.status === 204) {
    return undefined as T;
  }
  return (await response.json()) as T;
}

export function fetchPublicDeals(category?: string): Promise<Deal[]> {
  const query = category && category !== 'all' ? `?category=${encodeURIComponent(category)}` : '';
  return apiRequest<Deal[]>(`/api/v1/deals/public${query}`);
}

export function fetchAnalytics(): Promise<AnalyticsSummary> {
  return apiRequest<AnalyticsSummary>('/api/v1/analytics/summary');
}

export function placeCustomerOrder(payload: {
  deal_id: string;
  customer_name: string;
  customer_phone: string;
  quantity: number;
}): Promise<OrderRecord> {
  return apiRequest<OrderRecord>('/api/v1/orders', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function demoAdminLogin(passcode: string): Promise<{
  access_token: string;
  email: string;
  auth_mode: string;
}> {
  return apiRequest('/api/v1/auth/demo-login', {
    method: 'POST',
    body: JSON.stringify({ passcode }),
  });
}

export function fetchAdminItems(token: string): Promise<FoodItem[]> {
  return apiRequest<FoodItem[]>('/api/v1/items', {}, token);
}

export function createFoodItem(
  token: string,
  payload: {
    name: string;
    category: string;
    image_key: string;
    original_price_inr: number;
    quantity_initial: number;
    storage_condition: string;
    prepared_at: string;
    use_by_deadline: string;
    estimated_weight_grams: number;
    dietary_notes: string;
  }
): Promise<FoodItem> {
  return apiRequest<FoodItem>(
    '/api/v1/items',
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
    token
  );
}

export function deleteFoodItem(token: string, itemId: string): Promise<void> {
  return apiRequest<void>(`/api/v1/items/${itemId}`, { method: 'DELETE' }, token);
}

export function fetchAdminDeals(token: string): Promise<Deal[]> {
  return apiRequest<Deal[]>('/api/v1/deals', {}, token);
}

export function generateAiDeals(
  token: string,
  focusNote: string
): Promise<GenerateDealsResult> {
  return apiRequest<GenerateDealsResult>(
    '/api/v1/deals/generate',
    {
      method: 'POST',
      body: JSON.stringify({ cafe_id: 'cafe_koramangala', focus_note: focusNote }),
    },
    token
  );
}

export function approveDeal(
  token: string,
  dealId: string,
  edits?: { title?: string; description?: string; discount_percent?: number }
): Promise<Deal> {
  return apiRequest<Deal>(
    `/api/v1/deals/${dealId}/approve`,
    {
      method: 'POST',
      body: JSON.stringify(edits || {}),
    },
    token
  );
}

export function rejectDeal(token: string, dealId: string): Promise<Deal> {
  return apiRequest<Deal>(`/api/v1/deals/${dealId}/reject`, { method: 'POST' }, token);
}

export function fetchAdminOrders(token: string): Promise<OrderRecord[]> {
  return apiRequest<OrderRecord[]>('/api/v1/orders', {}, token);
}

export function updateOrderStatus(
  token: string,
  orderId: string,
  status: OrderStatus
): Promise<OrderRecord> {
  return apiRequest<OrderRecord>(
    `/api/v1/orders/${orderId}/status`,
    {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    },
    token
  );
}
