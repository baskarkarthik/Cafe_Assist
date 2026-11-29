import { FormEvent, useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Minus,
  Plus,
  ShoppingBag,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { placeCustomerOrder } from '../lib/api';
import {
  formatClockTime,
  formatInrFromPaise,
  formatKgFromGrams,
  formatStorageLabel,
  getFoodImage,
} from '../lib/format';
import { Deal, OrderRecord } from '../types';
import { ResilientImage } from './ResilientImage';

interface OrderDrawerProps {
  deal: Deal | null;
  onClose: () => void;
  onOrderSuccess: (order: OrderRecord) => void;
}

export function OrderDrawer({ deal, onClose, onOrderSuccess }: OrderDrawerProps) {
  const [quantity, setQuantity] = useState(1);
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [confirmedOrder, setConfirmedOrder] = useState<OrderRecord | null>(null);

  useEffect(() => {
    if (!deal) return;
    setQuantity(1);
    setCustomerName('');
    setCustomerPhone('');
    setErrorMessage(null);
    setConfirmedOrder(null);
  }, [deal?.id]);

  useEffect(() => {
    if (!deal) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [deal, onClose]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!deal) return;
    if (!customerName.trim() || !customerPhone.trim()) {
      setErrorMessage('Enter your name and mobile number for counter pickup.');
      return;
    }

    setSubmitting(true);
    setErrorMessage(null);
    try {
      const order = await placeCustomerOrder({
        deal_id: deal.id,
        customer_name: customerName.trim(),
        customer_phone: customerPhone.trim(),
        quantity,
      });
      setConfirmedOrder(order);
      onOrderSuccess(order);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Unable to place order right now.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AnimatePresence>
      {deal && (
        <div
          className="fixed inset-0 z-50 flex justify-end"
          role="dialog"
          aria-modal="true"
          aria-labelledby="order-drawer-title"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
            onClick={onClose}
            className="fixed inset-0 bg-stone-950/45 backdrop-blur-[2px]"
          />

          <motion.div
            initial={{ opacity: 0, x: 32 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 24 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            className="relative z-10 flex h-full w-full max-w-md flex-col bg-white border-l border-stone-200 shadow-2xl"
          >
            <div className="flex items-center justify-between gap-4 border-b border-stone-200 px-6 py-4">
              <div>
                <div className="text-xs text-stone-500">
                  {deal.cafe_name} · {deal.cafe_neighborhood}
                </div>
                <h2
                  id="order-drawer-title"
                  className="text-base font-semibold text-stone-900"
                >
                  {confirmedOrder ? 'Pickup Reservation Confirmed' : 'Reserve Surplus Deal'}
                </h2>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close reservation drawer"
                className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-stone-500 hover:bg-stone-100 hover:text-stone-900"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {confirmedOrder ? (
              <div className="flex-1 overflow-y-auto p-6 space-y-6">
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-5 space-y-3">
                  <div className="flex items-center gap-2 text-sm font-semibold text-emerald-900">
                    <CheckCircle2 className="h-5 w-5 text-emerald-700 shrink-0" />
                    <span>Reserved for Counter Pickup</span>
                  </div>
                  <p className="text-sm text-emerald-900/90">
                    Show this pickup code at <span className="font-medium">{confirmedOrder.cafe_name}</span> before the approved use-by deadline. Pay directly at the café counter—no card stored.
                  </p>
                  <div className="pt-2">
                    <div className="text-xs text-emerald-800">Pickup Code</div>
                    <div className="mt-1 font-mono text-3xl font-semibold tracking-wider text-emerald-950 tabular-nums">
                      {confirmedOrder.pickup_code}
                    </div>
                  </div>
                </div>

                <div className="divide-y divide-stone-200 rounded-xl border border-stone-200 text-sm">
                  <div className="flex items-center justify-between px-4 py-3">
                    <span className="text-stone-500">Deal</span>
                    <span className="font-medium text-stone-900 text-right max-w-[60%]">
                      {confirmedOrder.deal_title}
                    </span>
                  </div>
                  <div className="flex items-center justify-between px-4 py-3">
                    <span className="text-stone-500">Quantity</span>
                    <span className="font-mono text-stone-900 tabular-nums">
                      {confirmedOrder.quantity}
                    </span>
                  </div>
                  <div className="flex items-center justify-between px-4 py-3">
                    <span className="text-stone-500">Pay at Counter</span>
                    <span className="font-mono font-semibold text-stone-900 tabular-nums">
                      {formatInrFromPaise(confirmedOrder.total_paise)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between px-4 py-3">
                    <span className="text-stone-500">Food Saved</span>
                    <span className="font-mono text-emerald-800 tabular-nums">
                      {formatKgFromGrams(
                        deal.estimated_weight_grams * confirmedOrder.quantity
                      )}
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={onClose}
                  className="h-11 w-full rounded-lg bg-stone-900 px-4 text-sm font-medium text-white hover:bg-stone-800 transition-colors"
                >
                  Back to Marketplace
                </button>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="flex-1 flex flex-col overflow-hidden">
                <div className="flex-1 overflow-y-auto p-6 space-y-5">
                  <div className="overflow-hidden rounded-xl border border-stone-200 bg-stone-50">
                    <ResilientImage
                      src={getFoodImage(deal.items[0]?.image_key || 'croissant')}
                      alt={deal.title}
                      className="aspect-[4/3] w-full object-cover"
                    />
                  </div>

                  <div>
                    <div className="text-xs text-stone-500">
                      {deal.deal_type === 'combo' ? 'Curated Combo' : 'Single Deal'} ·{' '}
                      {deal.max_orderable_quantity} available · Use by{' '}
                      {formatClockTime(deal.expires_at)}
                    </div>
                    <h3 className="mt-1 text-lg font-semibold text-stone-900">
                      {deal.title}
                    </h3>
                    <p className="mt-1.5 text-sm text-stone-600 leading-relaxed">
                      {deal.description}
                    </p>
                  </div>

                  <div className="rounded-lg border border-stone-200 bg-stone-50 p-3.5 space-y-2 text-xs text-stone-700">
                    <div className="font-semibold text-stone-900">
                      Included Items & Storage Conditions
                    </div>
                    {deal.items.map((item) => (
                      <div
                        key={item.food_item_id}
                        className="flex items-center justify-between gap-2"
                      >
                        <span className="truncate">{item.name}</span>
                        <span className="text-stone-500 shrink-0">
                          {formatStorageLabel(item.storage_condition)}
                        </span>
                      </div>
                    ))}
                    <div className="pt-1.5 border-t border-stone-200 flex items-center gap-1.5 text-amber-800">
                      <Clock className="h-3.5 w-3.5 shrink-0" />
                      <span>
                        Approved safety deadline: {formatClockTime(deal.expires_at)}
                      </span>
                    </div>
                  </div>

                  {errorMessage && (
                    <div
                      role="alert"
                      className="flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800"
                    >
                      <AlertTriangle className="h-4 w-4 text-red-600 mt-0.5 shrink-0" />
                      <span>{errorMessage}</span>
                    </div>
                  )}

                  <div className="space-y-4">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-medium text-stone-800">
                        Quantity
                      </span>
                      <div className="inline-flex items-center rounded-lg border border-stone-200 bg-white">
                        <button
                          type="button"
                          onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                          aria-label="Decrease quantity"
                          className="inline-flex h-10 w-10 items-center justify-center text-stone-600 hover:bg-stone-50"
                        >
                          <Minus className="h-4 w-4" />
                        </button>
                        <span className="w-10 text-center font-mono text-sm font-medium tabular-nums">
                          {quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setQuantity((q) =>
                              Math.min(deal.max_orderable_quantity, q + 1)
                            )
                          }
                          aria-label="Increase quantity"
                          className="inline-flex h-10 w-10 items-center justify-center text-stone-600 hover:bg-stone-50"
                        >
                          <Plus className="h-4 w-4" />
                        </button>
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor="customer-name"
                        className="block text-xs font-medium text-stone-700 mb-1.5"
                      >
                        Full name (for pickup counter)
                      </label>
                      <input
                        id="customer-name"
                        type="text"
                        required
                        value={customerName}
                        onChange={(e) => setCustomerName(e.target.value)}
                        placeholder="e.g. Priya Menon"
                        className="h-10 w-full rounded-lg border border-stone-200 bg-white px-3 text-sm text-stone-900 placeholder:text-stone-400 focus:border-emerald-700 focus:outline-none"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="customer-phone"
                        className="block text-xs font-medium text-stone-700 mb-1.5"
                      >
                        Mobile number
                      </label>
                      <input
                        id="customer-phone"
                        type="tel"
                        required
                        value={customerPhone}
                        onChange={(e) => setCustomerPhone(e.target.value)}
                        placeholder="+91 98450 00000"
                        className="h-10 w-full rounded-lg border border-stone-200 bg-white px-3 font-mono text-sm text-stone-900 placeholder:text-stone-400 focus:border-emerald-700 focus:outline-none"
                      />
                    </div>
                  </div>
                </div>

                <div className="border-t border-stone-200 bg-stone-50 px-6 py-4 space-y-3">
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-stone-600">
                      Counter pickup total ({deal.discount_percent}% off)
                    </span>
                    <span className="font-mono text-lg font-semibold text-stone-900 tabular-nums">
                      {formatInrFromPaise(deal.deal_price_paise * quantity)}
                    </span>
                  </div>

                  <button
                    type="submit"
                    disabled={submitting || deal.max_orderable_quantity <= 0}
                    className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-emerald-800 px-4 text-sm font-medium text-white hover:bg-emerald-900 disabled:opacity-50 transition-colors"
                  >
                    <ShoppingBag className="h-4 w-4 shrink-0" />
                    <span>
                      {submitting
                        ? 'Reserving Inventory...'
                        : 'Confirm Pickup Reservation'}
                    </span>
                  </button>
                </div>
              </form>
            )}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
