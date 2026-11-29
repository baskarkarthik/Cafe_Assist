import { useMemo, useState } from 'react';
import { Clock, MapPin, Search, ShoppingBag } from 'lucide-react';
import {
  HERO_IMAGE_PATH,
  formatClockTime,
  formatInrFromPaise,
  formatStorageLabel,
  formatTimeLeft,
  getFoodImage,
} from '../lib/format';
import { Deal } from '../types';
import { ResilientImage } from './ResilientImage';

interface CustomerMarketplaceProps {
  deals: Deal[];
  loading: boolean;
  error: string | null;
  onSelectDeal: (deal: Deal) => void;
  onRetry: () => void;
}

const FILTER_OPTIONS = [
  { id: 'all', label: 'All Deals' },
  { id: 'pastry', label: 'Pastries' },
  { id: 'sandwich', label: 'Sandwiches' },
  { id: 'beverage', label: 'Beverages' },
  { id: 'combo', label: 'Combos' },
] as const;

export function CustomerMarketplace({
  deals,
  loading,
  error,
  onSelectDeal,
  onRetry,
}: CustomerMarketplaceProps) {
  const [filter, setFilter] = useState<string>('all');
  const [search, setSearch] = useState('');

  const filteredDeals = useMemo(() => {
    const q = search.trim().toLowerCase();
    return deals.filter((deal) => {
      if (filter === 'combo' && deal.deal_type !== 'combo') return false;
      if (
        filter !== 'all' &&
        filter !== 'combo' &&
        !deal.items.some((item) => item.category === filter)
      ) {
        return false;
      }
      if (!q) return true;
      return (
        deal.title.toLowerCase().includes(q) ||
        deal.description.toLowerCase().includes(q) ||
        deal.cafe_name.toLowerCase().includes(q)
      );
    });
  }, [deals, filter, search]);

  return (
    <div className="space-y-10">
      {/* Split Editorial Café Hero */}
      <section className="grid grid-cols-1 lg:grid-cols-12 overflow-hidden rounded-2xl border border-stone-200 bg-white">
        <div className="lg:col-span-6 p-8 sm:p-10 flex flex-col justify-between gap-6">
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2 text-xs text-stone-500">
              <span className="inline-flex items-center gap-1">
                <MapPin className="h-3.5 w-3.5 text-emerald-700" />
                <span>Brew & Crumb Roastery · Koramangala, Bengaluru</span>
              </span>
              <span aria-hidden="true">·</span>
              <span>Pickup until 21:30 IST</span>
            </div>

            <h1 className="font-editorial text-3xl sm:text-4xl font-semibold tracking-tight text-stone-900 text-balance">
              Fresh end-of-day café bakes, saved before close.
            </h1>

            <p className="text-base text-stone-600 leading-relaxed max-w-xl">
              Every surplus tray is screened against approved storage and use-by deadlines before discounts go live. Reserve in seconds and pay at the counter.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-4 pt-2">
            <a
              href="#live-deals"
              className="inline-flex h-11 items-center gap-2 rounded-lg bg-emerald-800 px-5 text-sm font-medium text-white hover:bg-emerald-900 transition-colors whitespace-nowrap shrink-0"
            >
              <ShoppingBag className="h-4 w-4 shrink-0" />
              <span>Browse Live Deals ({deals.length})</span>
            </a>

            <div className="text-xs text-stone-500 font-mono tabular-nums">
              Up to 50% off · Zero overselling
            </div>
          </div>
        </div>

        <div className="lg:col-span-6 min-h-[260px] bg-stone-100">
          <ResilientImage
            src={HERO_IMAGE_PATH}
            alt="Artisanal café pastry counter with croissants and sourdough loaves"
            className="h-full w-full object-cover"
          />
        </div>
      </section>

      {/* Filter & Search Bar */}
      <section id="live-deals" className="space-y-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-stone-200 pb-4">
          <div
            role="tablist"
            aria-label="Filter deals by category"
            className="flex flex-wrap items-center gap-1 rounded-lg bg-stone-100 p-1 self-start"
          >
            {FILTER_OPTIONS.map((opt) => {
              const active = filter === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setFilter(opt.id)}
                  className={`h-8 rounded-md px-3.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-white text-stone-900 shadow-xs'
                      : 'text-stone-600 hover:text-stone-900'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          <div className="relative w-full md:w-72">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400"
              aria-hidden="true"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search croissants, matcha, focaccia..."
              className="h-10 w-full rounded-lg border border-stone-200 bg-white pl-9 pr-3 text-sm text-stone-900 placeholder:text-stone-400 focus:border-emerald-700 focus:outline-none"
            />
          </div>
        </div>

        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {[1, 2, 3].map((idx) => (
              <div
                key={idx}
                className="rounded-xl border border-stone-200 bg-white overflow-hidden animate-pulse"
              >
                <div className="aspect-[4/3] bg-stone-200" />
                <div className="p-5 space-y-3">
                  <div className="h-3 w-1/2 rounded bg-stone-200" />
                  <div className="h-5 w-4/5 rounded bg-stone-200" />
                  <div className="h-4 w-full rounded bg-stone-100" />
                </div>
              </div>
            ))}
          </div>
        ) : error ? (
          <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-center space-y-3">
            <p className="text-sm font-medium text-red-900">{error}</p>
            <button
              type="button"
              onClick={onRetry}
              className="h-9 rounded-lg border border-red-300 bg-white px-4 text-xs font-medium text-red-800 hover:bg-red-50"
            >
              Retry Loading Deals
            </button>
          </div>
        ) : filteredDeals.length === 0 ? (
          <div className="rounded-xl border border-stone-200 bg-white p-12 text-center space-y-2">
            <h3 className="text-base font-semibold text-stone-900">
              No active surplus deals match right now
            </h3>
            <p className="text-sm text-stone-500">
              Check back closer to café closing time or switch your category filter.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredDeals.map((deal) => {
              const primaryItem = deal.items[0];
              const timeLeft = formatTimeLeft(deal.expires_at);
              return (
                <article
                  key={deal.id}
                  className="group flex flex-col justify-between rounded-xl border border-stone-200 bg-white overflow-hidden transition-transform duration-200 hover:-translate-y-0.5"
                >
                  <div>
                    <div className="aspect-[4/3] w-full overflow-hidden bg-stone-100">
                      <ResilientImage
                        src={getFoodImage(primaryItem?.image_key || 'croissant')}
                        alt={deal.title}
                        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
                      />
                    </div>

                    <div className="p-5 space-y-2.5">
                      <div className="flex items-center justify-between gap-2 text-xs text-stone-500">
                        <span className="truncate">
                          {deal.deal_type === 'combo' ? 'Combo Bundle' : primaryItem?.category || 'Surplus'} ·{' '}
                          {formatStorageLabel(primaryItem?.storage_condition || 'ambient')}
                        </span>
                        <span className="font-mono text-emerald-800 font-medium shrink-0">
                          {deal.discount_percent}% off
                        </span>
                      </div>

                      <h3 className="text-base font-semibold text-stone-900 leading-snug">
                        {deal.title}
                      </h3>

                      <p className="text-sm text-stone-600 line-clamp-2 leading-relaxed">
                        {deal.description}
                      </p>
                    </div>
                  </div>

                  <div className="px-5 pb-5 pt-3 border-t border-stone-100 space-y-3">
                    <div className="flex items-center justify-between text-xs text-stone-500">
                      <span className="inline-flex items-center gap-1 text-amber-800 font-medium">
                        <Clock className="h-3.5 w-3.5 shrink-0" />
                        <span>
                          {timeLeft} (by {formatClockTime(deal.expires_at)})
                        </span>
                      </span>
                      <span className="font-mono tabular-nums">
                        {deal.max_orderable_quantity} left
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-baseline gap-2">
                        <span className="font-mono text-lg font-semibold text-stone-900 tabular-nums">
                          {formatInrFromPaise(deal.deal_price_paise)}
                        </span>
                        <span className="font-mono text-xs text-stone-400 line-through tabular-nums">
                          {formatInrFromPaise(deal.original_total_paise)}
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={() => onSelectDeal(deal)}
                        className="inline-flex h-10 items-center justify-center rounded-lg bg-emerald-800 px-4 text-xs font-medium text-white hover:bg-emerald-900 transition-colors whitespace-nowrap shrink-0"
                      >
                        Reserve Deal
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
