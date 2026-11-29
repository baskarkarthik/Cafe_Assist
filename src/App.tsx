import { useCallback, useEffect, useState } from 'react';
import { AdminDashboard } from './components/AdminDashboard';
import { AnalyticsView } from './components/AnalyticsView';
import { CustomerMarketplace } from './components/CustomerMarketplace';
import { OrderDrawer } from './components/OrderDrawer';
import { fetchAnalytics, fetchPublicDeals } from './lib/api';
import { AnalyticsSummary, Deal, OrderRecord } from './types';

type AppTab = 'marketplace' | 'admin' | 'analytics';

export default function App() {
  const [activeTab, setActiveTab] = useState<AppTab>('marketplace');

  const [deals, setDeals] = useState<Deal[]>([]);
  const [dealsLoading, setDealsLoading] = useState(true);
  const [dealsError, setDealsError] = useState<string | null>(null);

  const [analytics, setAnalytics] = useState<AnalyticsSummary | null>(null);
  const [analyticsLoading, setAnalyticsLoading] = useState(false);

  const [selectedDeal, setSelectedDeal] = useState<Deal | null>(null);

  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [adminEmail, setAdminEmail] = useState<string | null>(null);

  const loadMarketplaceData = useCallback(async () => {
    setDealsLoading(true);
    setDealsError(null);
    try {
      const data = await fetchPublicDeals();
      setDeals(data);
    } catch (err) {
      setDealsError(
        err instanceof Error
          ? err.message
          : 'Unable to connect to the Zero-Waste Deal AI backend.'
      );
    } finally {
      setDealsLoading(false);
    }
  }, []);

  const loadAnalyticsData = useCallback(async () => {
    setAnalyticsLoading(true);
    try {
      const summary = await fetchAnalytics();
      setAnalytics(summary);
    } catch {
      // handled silently on background refresh
    } finally {
      setAnalyticsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadMarketplaceData();
    loadAnalyticsData();
  }, [loadMarketplaceData, loadAnalyticsData]);

  const handleOrderSuccess = (_order: OrderRecord) => {
    loadMarketplaceData();
    loadAnalyticsData();
  };

  const handleTabChange = (tab: AppTab) => {
    setActiveTab(tab);
    if (tab === 'analytics') {
      loadAnalyticsData();
    } else if (tab === 'marketplace') {
      loadMarketplaceData();
    }
  };

  return (
    <div className="min-h-screen bg-[#FAF8F5] text-stone-900 flex flex-col">
      {/* 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-30 border-b border-stone-200 bg-white/95 backdrop-blur-xs">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-8 px-4 sm:px-8">
          <a
            href="#marketplace"
            onClick={(e) => {
              e.preventDefault();
              handleTabChange('marketplace');
            }}
            className="font-editorial text-lg font-bold tracking-tight text-stone-900 whitespace-nowrap shrink-0"
          >
            Zero-Waste Deal AI
          </a>

          <nav
            aria-label="Primary navigation"
            className="flex items-center gap-6 text-sm font-medium"
          >
            {(
              [
                { id: 'marketplace', label: 'Marketplace' },
                { id: 'admin', label: 'Café Admin' },
                { id: 'analytics', label: 'Analytics' },
              ] as const
            ).map((nav) => {
              const active = activeTab === nav.id;
              return (
                <button
                  key={nav.id}
                  type="button"
                  onClick={() => handleTabChange(nav.id)}
                  className={`py-1 transition-colors whitespace-nowrap shrink-0 border-b-2 ${
                    active
                      ? 'border-emerald-800 text-stone-900'
                      : 'border-transparent text-stone-600 hover:text-stone-900'
                  }`}
                >
                  {nav.label}
                </button>
              );
            })}
          </nav>

          <div className="shrink-0 hidden sm:block">
            <button
              type="button"
              onClick={() => {
                if (activeTab !== 'marketplace') {
                  handleTabChange('marketplace');
                } else if (deals.length > 0) {
                  setSelectedDeal(deals[0]);
                }
              }}
              className="inline-flex h-10 items-center justify-center rounded-lg bg-emerald-800 px-4 text-xs font-medium text-white hover:bg-emerald-900 transition-colors whitespace-nowrap shrink-0"
            >
              {activeTab === 'marketplace' ? 'Quick Reserve' : 'View Live Deals'}
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 mx-auto w-full max-w-6xl px-4 py-8 sm:px-8 sm:py-10">
        {activeTab === 'marketplace' && (
          <CustomerMarketplace
            deals={deals}
            loading={dealsLoading}
            error={dealsError}
            onSelectDeal={(deal) => setSelectedDeal(deal)}
            onRetry={loadMarketplaceData}
          />
        )}

        {activeTab === 'admin' && (
          <AdminDashboard
            token={adminToken}
            adminEmail={adminEmail}
            onLoginSuccess={(tok, email) => {
              setAdminToken(tok);
              setAdminEmail(email);
            }}
            onLogout={() => {
              setAdminToken(null);
              setAdminEmail(null);
            }}
            onDataChanged={() => {
              loadMarketplaceData();
              loadAnalyticsData();
            }}
          />
        )}

        {activeTab === 'analytics' && (
          <AnalyticsView analytics={analytics} loading={analyticsLoading} />
        )}
      </main>

      {/* Clean Footer */}
      <footer className="border-t border-stone-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-col sm:flex-row items-center justify-between gap-2 px-4 py-5 sm:px-8 text-xs text-stone-500">
          <span>Zero-Waste Deal AI · Brew & Crumb Roastery Demo (INR ₹)</span>
          <span>Food-safety rules enforced deterministically · Counter pickup only</span>
        </div>
      </footer>

      <OrderDrawer
        deal={selectedDeal}
        onClose={() => setSelectedDeal(null)}
        onOrderSuccess={handleOrderSuccess}
      />
    </div>
  );
}
