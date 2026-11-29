import { formatInrFromPaise, formatKgFromGrams } from '../lib/format';
import { AnalyticsSummary } from '../types';

interface AnalyticsViewProps {
  analytics: AnalyticsSummary | null;
  loading: boolean;
}

export function AnalyticsView({ analytics, loading }: AnalyticsViewProps) {
  if (loading || !analytics) {
    return (
      <div className="rounded-xl border border-stone-200 bg-white p-10 text-center text-sm text-stone-500">
        Loading waste recovery metrics...
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <div className="border-b border-stone-200 pb-5">
        <h2 className="font-editorial text-2xl font-semibold text-stone-900">
          Waste Avoided & Revenue Recovered
        </h2>
        <p className="mt-1 text-sm text-stone-600">
          Real-time sustainability and financial impact computed from live database orders and surplus stock.
        </p>
      </div>

      {/* 4-Column Metric Strip */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-stone-200 rounded-xl border border-stone-200 bg-white">
        <div className="p-6">
          <div className="text-xs font-medium text-stone-500">Revenue Recovered</div>
          <div className="mt-2 font-mono text-2xl font-semibold text-stone-900 tabular-nums">
            {formatInrFromPaise(analytics.revenue_recovered_paise)}
          </div>
          <div className="mt-1 text-xs text-stone-500">
            Across {analytics.orders_count} fulfilled & reserved orders
          </div>
        </div>

        <div className="p-6">
          <div className="text-xs font-medium text-stone-500">
            Discounted Items Sold
          </div>
          <div className="mt-2 font-mono text-2xl font-semibold text-stone-900 tabular-nums">
            {analytics.discounted_items_sold}
          </div>
          <div className="mt-1 text-xs text-stone-500">
            Customer savings: {formatInrFromPaise(analytics.customer_savings_paise)}
          </div>
        </div>

        <div className="p-6">
          <div className="text-xs font-medium text-stone-500">
            Food Waste Avoided
          </div>
          <div className="mt-2 font-mono text-2xl font-semibold text-emerald-800 tabular-nums">
            {formatKgFromGrams(analytics.estimated_waste_avoided_grams)}
          </div>
          <div className="mt-1 text-xs text-stone-500">
            Estimated edible weight rescued
          </div>
        </div>

        <div className="p-6">
          <div className="text-xs font-medium text-stone-500">
            Surplus Sell-Through
          </div>
          <div className="mt-2 font-mono text-2xl font-semibold text-stone-900 tabular-nums">
            {analytics.sell_through_percent.toFixed(1)}%
          </div>
          <div className="mt-1 text-xs text-stone-500">
            {analytics.active_deals_count} active · {analytics.pending_deals_count}{' '}
            pending review
          </div>
        </div>
      </section>

      {/* Category Recovery Breakdown */}
      <section className="rounded-xl border border-stone-200 bg-white overflow-hidden">
        <div className="border-b border-stone-200 px-6 py-4">
          <h3 className="text-sm font-semibold text-stone-900">
            Recovery by Food Category
          </h3>
        </div>

        {analytics.category_breakdown.length === 0 ? (
          <div className="px-6 py-10 text-center text-sm text-stone-500">
            No completed or reserved orders recorded yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-stone-200 bg-stone-50 text-xs font-medium text-stone-500">
                  <th className="py-2.5 pl-6 pr-4">Category</th>
                  <th className="py-2.5 px-4 text-right">Units Rescued</th>
                  <th className="py-2.5 px-4 text-right">Waste Avoided</th>
                  <th className="py-2.5 pl-4 pr-6 text-right">Revenue Recovered</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-200 text-sm">
                {analytics.category_breakdown.map((row) => (
                  <tr key={row.category}>
                    <td className="py-3.5 pl-6 pr-4 font-medium capitalize text-stone-900">
                      {row.category.replace('_', ' ')}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums">
                      {row.units_sold}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono text-emerald-800 tabular-nums">
                      {formatKgFromGrams(row.waste_avoided_grams)}
                    </td>
                    <td className="py-3.5 pl-4 pr-6 text-right font-mono font-medium text-stone-900 tabular-nums">
                      {formatInrFromPaise(row.revenue_paise)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
