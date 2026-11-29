import { FormEvent, useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Lock,
  Plus,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  approveDeal,
  createFoodItem,
  deleteFoodItem,
  demoAdminLogin,
  fetchAdminDeals,
  fetchAdminItems,
  fetchAdminOrders,
  generateAiDeals,
  rejectDeal,
  updateOrderStatus,
} from '../lib/api';
import {
  formatClockTime,
  formatInrFromPaise,
  formatStorageLabel,
} from '../lib/format';
import { Deal, FoodItem, OrderRecord } from '../types';

interface AdminDashboardProps {
  token: string | null;
  adminEmail: string | null;
  onLoginSuccess: (token: string, email: string) => void;
  onLogout: () => void;
  onDataChanged: () => void;
}

function toLocalDateTimeInput(offsetHours: number): string {
  const d = new Date(Date.now() + offsetHours * 3600 * 1000);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}

export function AdminDashboard({
  token,
  adminEmail,
  onLoginSuccess,
  onLogout,
  onDataChanged,
}: AdminDashboardProps) {
  const [passcode, setPasscode] = useState('cafe-demo-2026');
  const [firebaseTokenInput, setFirebaseTokenInput] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [loggingIn, setLoggingIn] = useState(false);

  const [items, setItems] = useState<FoodItem[]>([]);
  const [deals, setDeals] = useState<Deal[]>([]);
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [bannerError, setBannerError] = useState<string | null>(null);
  const [bannerSuccess, setBannerSuccess] = useState<string | null>(null);

  // Add item form state
  const [itemName, setItemName] = useState('');
  const [category, setCategory] = useState('pastry');
  const [imageKey, setImageKey] = useState('croissant');
  const [priceInr, setPriceInr] = useState('260');
  const [qty, setQty] = useState('6');
  const [storage, setStorage] = useState('ambient');
  const [preparedAt, setPreparedAt] = useState(() => toLocalDateTimeInput(-2));
  const [useByDeadline, setUseByDeadline] = useState(() => toLocalDateTimeInput(4));
  const [weightGrams, setWeightGrams] = useState('200');
  const [dietaryNotes, setDietaryNotes] = useState('Vegetarian');
  const [creatingItem, setCreatingItem] = useState(false);

  // AI Deal generation state
  const [focusNote, setFocusNote] = useState(
    'Create evening combo pairings and higher discounts for items expiring soonest.'
  );
  const [generatingDeals, setGeneratingDeals] = useState(false);
  const [skippedReport, setSkippedReport] = useState<
    Array<{ item_id: string; name: string; reason: string }>
  >([]);
  const [discountOverrides, setDiscountOverrides] = useState<Record<string, number>>({});

  const loadAdminData = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setBannerError(null);
    try {
      const [fetchedItems, fetchedDeals, fetchedOrders] = await Promise.all([
        fetchAdminItems(token),
        fetchAdminDeals(token),
        fetchAdminOrders(token),
      ]);
      setItems(fetchedItems);
      setDeals(fetchedDeals);
      setOrders(fetchedOrders);
    } catch (err) {
      setBannerError(
        err instanceof Error ? err.message : 'Unable to load café admin data.'
      );
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    if (token) {
      loadAdminData();
    }
  }, [token, loadAdminData]);

  const handlePasscodeLogin = async (e: FormEvent) => {
    e.preventDefault();
    setLoggingIn(true);
    setAuthError(null);
    try {
      const res = await demoAdminLogin(passcode.trim());
      onLoginSuccess(res.access_token, res.email);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Login failed.');
    } finally {
      setLoggingIn(false);
    }
  };

  const handleFirebaseTokenSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!firebaseTokenInput.trim()) return;
    onLoginSuccess(firebaseTokenInput.trim(), 'Firebase Admin');
  };

  const handleCreateItem = async (e: FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setCreatingItem(true);
    setBannerError(null);
    setBannerSuccess(null);
    try {
      await createFoodItem(token, {
        name: itemName.trim(),
        category,
        image_key: imageKey,
        original_price_inr: Number(priceInr),
        quantity_initial: Number(qty),
        storage_condition: storage,
        prepared_at: new Date(preparedAt).toISOString(),
        use_by_deadline: new Date(useByDeadline).toISOString(),
        estimated_weight_grams: Number(weightGrams),
        dietary_notes: dietaryNotes.trim(),
      });
      setItemName('');
      setBannerSuccess('Surplus food item logged and evaluated by food-safety rules.');
      await loadAdminData();
      onDataChanged();
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : 'Failed to log item.');
    } finally {
      setCreatingItem(false);
    }
  };

  const handleDeleteItem = async (item: FoodItem) => {
    if (!token) return;
    setBannerError(null);
    try {
      await deleteFoodItem(token, item.id);
      setBannerSuccess(`Removed "${item.name}".`);
      await loadAdminData();
      onDataChanged();
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : 'Unable to delete item.');
    }
  };

  const handleGenerateDeals = async () => {
    if (!token) return;
    setGeneratingDeals(true);
    setBannerError(null);
    setBannerSuccess(null);
    try {
      const result = await generateAiDeals(token, focusNote);
      setSkippedReport(result.skipped_items);
      setBannerSuccess(
        `Gemini (${result.model_used}) proposed ${result.proposals.length} deals across ${result.eligible_item_count} food-safe items. Review and approve below.`
      );
      await loadAdminData();
    } catch (err) {
      setBannerError(
        err instanceof Error ? err.message : 'Gemini deal generation failed.'
      );
    } finally {
      setGeneratingDeals(false);
    }
  };

  const handleApproveDeal = async (deal: Deal) => {
    if (!token) return;
    setBannerError(null);
    try {
      const override = discountOverrides[deal.id];
      await approveDeal(
        token,
        deal.id,
        override ? { discount_percent: override } : undefined
      );
      setBannerSuccess(`Published "${deal.title}" to the Customer Portal.`);
      await loadAdminData();
      onDataChanged();
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : 'Could not approve deal.');
    }
  };

  const handleRejectDeal = async (deal: Deal) => {
    if (!token) return;
    setBannerError(null);
    try {
      await rejectDeal(token, deal.id);
      await loadAdminData();
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : 'Could not reject deal.');
    }
  };

  const handleOrderStatus = async (
    order: OrderRecord,
    nextStatus: 'picked_up' | 'cancelled'
  ) => {
    if (!token) return;
    setBannerError(null);
    try {
      await updateOrderStatus(token, order.id, nextStatus);
      setBannerSuccess(
        nextStatus === 'picked_up'
          ? `Order ${order.pickup_code} marked as picked up.`
          : `Order ${order.pickup_code} cancelled and stock restored.`
      );
      await loadAdminData();
      onDataChanged();
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : 'Unable to update order.');
    }
  };

  if (!token) {
    return (
      <div className="mx-auto max-w-lg rounded-2xl border border-stone-200 bg-white p-8 space-y-6">
        <div className="space-y-2">
          <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-stone-200 bg-stone-50 text-stone-700">
            <Lock className="h-5 w-5" />
          </div>
          <h2 className="font-editorial text-2xl font-semibold text-stone-900">
            Café Manager Sign-In
          </h2>
          <p className="text-sm text-stone-600">
            Sign in to log surplus inventory, run the Gemini deal generator, approve deals, and manage pickup orders.
          </p>
        </div>

        {authError && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800"
          >
            <AlertTriangle className="h-4 w-4 text-red-600 mt-0.5 shrink-0" />
            <span>{authError}</span>
          </div>
        )}

        <form onSubmit={handlePasscodeLogin} className="space-y-4">
          <div>
            <label
              htmlFor="manager-passcode"
              className="block text-xs font-medium text-stone-700 mb-1.5"
            >
              Demo manager passcode
            </label>
            <input
              id="manager-passcode"
              type="password"
              value={passcode}
              onChange={(e) => setPasscode(e.target.value)}
              className="h-10 w-full rounded-lg border border-stone-200 bg-white px-3 font-mono text-sm text-stone-900 focus:border-emerald-700 focus:outline-none"
            />
            <p className="mt-1.5 text-xs text-stone-500">
              Hackathon demo passcode prefilled (<code className="font-mono">cafe-demo-2026</code>), or paste a Firebase ID Token below.
            </p>
          </div>

          <button
            type="submit"
            disabled={loggingIn}
            className="h-10 w-full rounded-lg bg-emerald-800 px-4 text-sm font-medium text-white hover:bg-emerald-900 disabled:opacity-50 transition-colors"
          >
            {loggingIn ? 'Signing in...' : 'Sign In as Café Manager'}
          </button>
        </form>

        <form
          onSubmit={handleFirebaseTokenSubmit}
          className="pt-5 border-t border-stone-200 space-y-3"
        >
          <label
            htmlFor="firebase-id-token"
            className="block text-xs font-medium text-stone-600"
          >
            Or authenticate with a Firebase ID Token (verified via Firebase Admin)
          </label>
          <div className="flex gap-2">
            <input
              id="firebase-id-token"
              type="text"
              value={firebaseTokenInput}
              onChange={(e) => setFirebaseTokenInput(e.target.value)}
              placeholder="eyJhbGciOiJSUzI1NiIs..."
              className="h-9 flex-1 rounded-lg border border-stone-200 bg-stone-50 px-3 font-mono text-xs text-stone-900 focus:border-emerald-700 focus:bg-white focus:outline-none"
            />
            <button
              type="submit"
              className="h-9 rounded-lg border border-stone-200 bg-white px-3.5 text-xs font-medium text-stone-700 hover:bg-stone-50 whitespace-nowrap"
            >
              Use Token
            </button>
          </div>
        </form>
      </div>
    );
  }

  const pendingDeals = deals.filter((d) => d.status === 'pending_approval');
  const otherDeals = deals.filter((d) => d.status !== 'pending_approval');

  return (
    <div className="space-y-8">
      {/* Admin Top Utility Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-stone-200 pb-5">
        <div>
          <h2 className="font-editorial text-2xl font-semibold text-stone-900">
            Brew & Crumb Roastery — Kitchen & Deal Console
          </h2>
          <p className="mt-1 text-sm text-stone-600">
            Signed in as <span className="font-medium text-stone-800">{adminEmail}</span> · Food-safety deadlines are enforced server-side and cannot be altered by AI.
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={loadAdminData}
            disabled={loading}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-stone-200 bg-white px-3 text-xs font-medium text-stone-700 hover:bg-stone-50 whitespace-nowrap"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>

          <button
            type="button"
            onClick={onLogout}
            className="h-9 rounded-lg border border-stone-200 bg-white px-3 text-xs font-medium text-stone-700 hover:bg-stone-50 whitespace-nowrap"
          >
            Sign Out
          </button>
        </div>
      </div>

      {bannerError && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          <AlertTriangle className="h-4 w-4 text-red-600 mt-0.5 shrink-0" />
          <span>{bannerError}</span>
        </div>
      )}

      {bannerSuccess && (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900"
        >
          <CheckCircle2 className="h-4 w-4 text-emerald-700 mt-0.5 shrink-0" />
          <span>{bannerSuccess}</span>
        </div>
      )}

      {/* Row 1: Log Surplus Item + AI Deal Generator */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Add Surplus Item Form */}
        <form
          onSubmit={handleCreateItem}
          className="lg:col-span-7 rounded-xl border border-stone-200 bg-white p-6 space-y-4"
        >
          <h3 className="text-base font-semibold text-stone-900">
            Log Surplus Food Item
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-stone-700 mb-1">
                Item name
              </label>
              <input
                type="text"
                required
                value={itemName}
                onChange={(e) => setItemName(e.target.value)}
                placeholder="e.g. Cinnamon Brioche Roll"
                className="h-10 w-full rounded-lg border border-stone-200 bg-white px-3 text-sm focus:border-emerald-700 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-stone-700 mb-1">
                Category & photo style
              </label>
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="h-10 rounded-lg border border-stone-200 bg-white px-2.5 text-sm focus:border-emerald-700 focus:outline-none"
                >
                  <option value="pastry">Pastry</option>
                  <option value="sandwich">Sandwich</option>
                  <option value="salad">Salad</option>
                  <option value="beverage">Beverage</option>
                  <option value="hot_meal">Hot Meal</option>
                </select>
                <select
                  value={imageKey}
                  onChange={(e) => setImageKey(e.target.value)}
                  className="h-10 rounded-lg border border-stone-200 bg-white px-2.5 text-sm focus:border-emerald-700 focus:outline-none"
                >
                  <option value="croissant">Croissant</option>
                  <option value="sandwich">Sandwich</option>
                  <option value="danish">Danish</option>
                  <option value="matcha">Matcha & Bake</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-stone-700 mb-1">
                Original price (₹ INR)
              </label>
              <input
                type="number"
                required
                min={20}
                max={5000}
                value={priceInr}
                onChange={(e) => setPriceInr(e.target.value)}
                className="h-10 w-full rounded-lg border border-stone-200 bg-white px-3 font-mono text-sm focus:border-emerald-700 focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-medium text-stone-700 mb-1">
                  Quantity
                </label>
                <input
                  type="number"
                  required
                  min={1}
                  max={200}
                  value={qty}
                  onChange={(e) => setQty(e.target.value)}
                  className="h-10 w-full rounded-lg border border-stone-200 bg-white px-3 font-mono text-sm focus:border-emerald-700 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-stone-700 mb-1">
                  Weight (g)
                </label>
                <input
                  type="number"
                  required
                  min={30}
                  max={5000}
                  value={weightGrams}
                  onChange={(e) => setWeightGrams(e.target.value)}
                  className="h-10 w-full rounded-lg border border-stone-200 bg-white px-3 font-mono text-sm focus:border-emerald-700 focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-stone-700 mb-1">
                Prepared at
              </label>
              <input
                type="datetime-local"
                required
                value={preparedAt}
                onChange={(e) => setPreparedAt(e.target.value)}
                className="h-10 w-full rounded-lg border border-stone-200 bg-white px-3 font-mono text-xs focus:border-emerald-700 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-stone-700 mb-1">
                Approved use-by deadline
              </label>
              <input
                type="datetime-local"
                required
                value={useByDeadline}
                onChange={(e) => setUseByDeadline(e.target.value)}
                className="h-10 w-full rounded-lg border border-stone-200 bg-white px-3 font-mono text-xs focus:border-emerald-700 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-stone-700 mb-1">
                Storage condition
              </label>
              <select
                value={storage}
                onChange={(e) => setStorage(e.target.value)}
                className="h-10 w-full rounded-lg border border-stone-200 bg-white px-3 text-sm focus:border-emerald-700 focus:outline-none"
              >
                <option value="ambient">Ambient Display Tray (max 18h)</option>
                <option value="refrigerated_4c">Refrigerated 4°C (max 24h)</option>
                <option value="hot_hold_60c">Hot Hold 60°C (max 4h)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-stone-700 mb-1">
                Dietary / allergen notes
              </label>
              <input
                type="text"
                value={dietaryNotes}
                onChange={(e) => setDietaryNotes(e.target.value)}
                placeholder="Vegetarian · Contains dairy"
                className="h-10 w-full rounded-lg border border-stone-200 bg-white px-3 text-sm focus:border-emerald-700 focus:outline-none"
              />
            </div>
          </div>

          <div className="pt-2 flex justify-end">
            <button
              type="submit"
              disabled={creatingItem}
              className="inline-flex h-10 items-center gap-2 rounded-lg bg-stone-900 px-4 text-sm font-medium text-white hover:bg-stone-800 disabled:opacity-50 transition-colors"
            >
              <Plus className="h-4 w-4" />
              <span>{creatingItem ? 'Logging...' : 'Add Surplus Item'}</span>
            </button>
          </div>
        </form>

        {/* Gemini AI Deal Generator Panel */}
        <section className="lg:col-span-5 rounded-xl border border-stone-200 bg-white p-6 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="text-base font-semibold text-stone-900">
                Gemini AI Deal Generator
              </h3>
              <p className="mt-1 text-xs text-stone-600 leading-relaxed">
                Backend safety rules filter out expired or unsafe trays first. Gemini proposes discounts and 2-item combos into your approval queue below.
              </p>
            </div>
            <Sparkles className="h-5 w-5 text-emerald-700 shrink-0" />
          </div>

          <div>
            <label
              htmlFor="ai-focus-note"
              className="block text-xs font-medium text-stone-700 mb-1.5"
            >
              Merchandising note (optional)
            </label>
            <textarea
              id="ai-focus-note"
              rows={3}
              value={focusNote}
              onChange={(e) => setFocusNote(e.target.value)}
              className="w-full rounded-lg border border-stone-200 bg-stone-50 p-3 text-sm text-stone-900 focus:border-emerald-700 focus:bg-white focus:outline-none"
            />
          </div>

          <button
            type="button"
            onClick={handleGenerateDeals}
            disabled={generatingDeals}
            className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-emerald-800 px-4 text-sm font-medium text-white hover:bg-emerald-900 disabled:opacity-50 transition-colors"
          >
            <Sparkles className="h-4 w-4" />
            <span>
              {generatingDeals
                ? 'Analyzing Safe Surplus with Gemini...'
                : 'Generate AI Deal Proposals'}
            </span>
          </button>

          {skippedReport.length > 0 && (
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 space-y-1.5 text-xs text-amber-950">
              <div className="font-semibold flex items-center gap-1.5">
                <ShieldAlert className="h-3.5 w-3.5 text-amber-700" />
                <span>Excluded by Food-Safety Engine ({skippedReport.length})</span>
              </div>
              {skippedReport.map((s) => (
                <div key={s.item_id} className="text-amber-900">
                  <span className="font-medium">{s.name}:</span> {s.reason}
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Pending Human Approval Queue */}
      {pendingDeals.length > 0 && (
        <section className="rounded-xl border border-amber-300 bg-white overflow-hidden">
          <div className="border-b border-amber-200 bg-amber-50/70 px-5 py-3.5 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-stone-900">
                Pending Manager Approval ({pendingDeals.length})
              </h3>
              <p className="text-xs text-stone-600">
                Human approval is required before any AI-proposed deal appears in the Customer Portal.
              </p>
            </div>
          </div>

          <div className="divide-y divide-stone-200">
            {pendingDeals.map((deal) => {
              const currentDiscount =
                discountOverrides[deal.id] ?? deal.discount_percent;
              return (
                <div
                  key={deal.id}
                  className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                >
                  <div className="space-y-1 max-w-2xl">
                    <div className="text-xs text-stone-500">
                      {deal.deal_type === 'combo' ? 'AI Combo' : 'AI Single Deal'} ·
                      Use by {formatClockTime(deal.expires_at)} ·{' '}
                      {deal.items.map((i) => i.name).join(' + ')}
                    </div>
                    <div className="text-base font-semibold text-stone-900">
                      {deal.title}
                    </div>
                    <p className="text-sm text-stone-600">{deal.description}</p>
                    {deal.ai_rationale && (
                      <p className="text-xs text-stone-500">
                        AI rationale: {deal.ai_rationale}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-3 shrink-0">
                    <div className="flex items-center gap-2">
                      <label className="text-xs text-stone-600">Discount %</label>
                      <input
                        type="number"
                        min={10}
                        max={80}
                        value={currentDiscount}
                        onChange={(e) =>
                          setDiscountOverrides((prev) => ({
                            ...prev,
                            [deal.id]: Number(e.target.value),
                          }))
                        }
                        className="h-9 w-16 rounded-lg border border-stone-200 px-2 font-mono text-sm tabular-nums"
                      />
                    </div>

                    <button
                      type="button"
                      onClick={() => handleRejectDeal(deal)}
                      className="inline-flex h-9 items-center gap-1 rounded-lg border border-stone-200 bg-white px-3 text-xs font-medium text-stone-700 hover:bg-stone-50"
                    >
                      <X className="h-3.5 w-3.5" />
                      <span>Reject</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleApproveDeal(deal)}
                      className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-emerald-800 px-3.5 text-xs font-medium text-white hover:bg-emerald-900"
                    >
                      <Check className="h-3.5 w-3.5" />
                      <span>Approve & Publish</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Surplus Inventory & Safety Audit Table */}
      <section className="rounded-xl border border-stone-200 bg-white overflow-hidden">
        <div className="border-b border-stone-200 px-5 py-3.5">
          <h3 className="text-sm font-semibold text-stone-900">
            Surplus Inventory & Food-Safety Screening ({items.length})
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-stone-200 bg-stone-50 text-xs font-medium text-stone-500">
                <th className="py-2.5 pl-5 pr-4">Item</th>
                <th className="py-2.5 px-4">Storage</th>
                <th className="py-2.5 px-4">Use-By Deadline</th>
                <th className="py-2.5 px-4 text-right">Stock</th>
                <th className="py-2.5 px-4 text-right">Base Price</th>
                <th className="py-2.5 px-4">Safety Check</th>
                <th className="py-2.5 pl-4 pr-5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-200 text-sm">
              {items.map((item) => (
                <tr key={item.id} className="hover:bg-stone-50/60">
                  <td className="py-3 pl-5 pr-4">
                    <div className="font-medium text-stone-900">{item.name}</div>
                    <div className="text-xs text-stone-500">
                      {item.category} · {item.estimated_weight_grams}g
                    </div>
                  </td>
                  <td className="py-3 px-4 text-xs text-stone-600 whitespace-nowrap">
                    {formatStorageLabel(item.storage_condition)}
                  </td>
                  <td className="py-3 px-4 font-mono text-xs text-stone-700 whitespace-nowrap">
                    {formatClockTime(item.use_by_deadline)}
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                    {item.quantity_available} / {item.quantity_initial}
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                    {formatInrFromPaise(item.original_price_paise)}
                  </td>
                  <td className="py-3 px-4 text-xs">
                    {item.safety_eligible ? (
                      <span className="text-emerald-800 font-medium">
                        Eligible · {item.urgency_tier} urgency
                      </span>
                    ) : (
                      <span className="text-red-700 font-medium">
                        Excluded: {item.safety_reason}
                      </span>
                    )}
                  </td>
                  <td className="py-3 pl-4 pr-5 text-right">
                    <button
                      type="button"
                      onClick={() => handleDeleteItem(item)}
                      aria-label={`Delete ${item.name}`}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-stone-200 text-stone-500 hover:border-red-200 hover:bg-red-50 hover:text-red-700"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Pickup Orders & Active Deals Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section className="lg:col-span-7 rounded-xl border border-stone-200 bg-white overflow-hidden">
          <div className="border-b border-stone-200 px-5 py-3.5">
            <h3 className="text-sm font-semibold text-stone-900">
              Customer Pickup Orders ({orders.length})
            </h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-stone-200 bg-stone-50 text-xs font-medium text-stone-500">
                  <th className="py-2.5 pl-5 pr-3">Code</th>
                  <th className="py-2.5 px-3">Customer & Deal</th>
                  <th className="py-2.5 px-3 text-right">Total</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 pl-3 pr-5 text-right">Fulfill</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-200 text-sm">
                {orders.map((order) => (
                  <tr key={order.id}>
                    <td className="py-3 pl-5 pr-3 font-mono font-semibold text-stone-900">
                      {order.pickup_code}
                    </td>
                    <td className="py-3 px-3">
                      <div className="font-medium text-stone-900">
                        {order.customer_name} × {order.quantity}
                      </div>
                      <div className="text-xs text-stone-500 truncate max-w-[240px]">
                        {order.deal_title}
                      </div>
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                      {formatInrFromPaise(order.total_paise)}
                    </td>
                    <td className="py-3 px-3 text-xs capitalize text-stone-700">
                      {order.status.replace('_', ' ')}
                    </td>
                    <td className="py-3 pl-3 pr-5 text-right">
                      {order.status === 'reserved' ? (
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleOrderStatus(order, 'picked_up')}
                            className="h-7 rounded border border-emerald-700 bg-emerald-800 px-2.5 text-xs font-medium text-white hover:bg-emerald-900 whitespace-nowrap"
                          >
                            Picked Up
                          </button>
                          <button
                            type="button"
                            onClick={() => handleOrderStatus(order, 'cancelled')}
                            className="h-7 rounded border border-stone-200 bg-white px-2 text-xs text-stone-600 hover:bg-stone-50 whitespace-nowrap"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <span className="text-xs text-stone-400">Completed</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="lg:col-span-5 rounded-xl border border-stone-200 bg-white overflow-hidden">
          <div className="border-b border-stone-200 px-5 py-3.5">
            <h3 className="text-sm font-semibold text-stone-900">
              Published & Archived Deals ({otherDeals.length})
            </h3>
          </div>
          <div className="divide-y divide-stone-200">
            {otherDeals.map((deal) => (
              <div
                key={deal.id}
                className="px-5 py-3.5 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="text-sm font-medium text-stone-900 truncate">
                    {deal.title}
                  </div>
                  <div className="text-xs text-stone-500">
                    {deal.status} · {deal.discount_percent}% off ·{' '}
                    {deal.max_orderable_quantity} left
                  </div>
                </div>
                <div className="font-mono text-sm font-semibold text-stone-900 tabular-nums shrink-0">
                  {formatInrFromPaise(deal.deal_price_paise)}
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
