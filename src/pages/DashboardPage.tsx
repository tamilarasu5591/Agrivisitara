import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CloudSun,
  TrendingUp,
  Landmark,
  Leaf,
  Tractor,
  MessageSquare,
  ArrowRight,
  FlaskConical,
  AlertCircle,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { apiFetch } from '../utils/api';
import { formatINR } from '../utils/currency';

interface RecommendResult {
  recommendedCrop: string;
  confidence: string;
  season: string;
  advice: string;
}

export const DashboardPage: React.FC = () => {
  const { user, isAuthenticated } = useAuth();
  const [weather, setWeather] = useState<any>(null);
  const [marketHighlight, setMarketHighlight] = useState<any>(null);
  const [schemeCount, setSchemeCount] = useState<number>(0);
  const [scanCount, setScanCount] = useState<number>(0);

  // Soil crop advisory form
  const [n, setN] = useState('90');
  const [p, setP] = useState('42');
  const [k, setK] = useState('43');
  const [ph, setPh] = useState('6.5');
  const [recResult, setRecResult] = useState<RecommendResult | null>(null);
  const [recLoading, setRecLoading] = useState(false);
  const [recError, setRecError] = useState('');

  useEffect(() => {
    apiFetch<any>('/api/weather/current?lat=11.0168&lon=76.9558&name=Coimbatore')
      .then((res) => setWeather(res))
      .catch(() => setWeather(null));

    apiFetch<any>('/api/market/prices')
      .then((res) => setMarketHighlight(res?.items?.[0] || null))
      .catch(() => setMarketHighlight(null));

    apiFetch<any>('/api/schemes')
      .then((res) => setSchemeCount(Array.isArray(res?.items) ? res.items.length : 0))
      .catch(() => setSchemeCount(0));

    if (isAuthenticated) {
      apiFetch<any>('/api/disease/history')
        .then((res) => setScanCount(Array.isArray(res?.items) ? res.items.length : 0))
        .catch(() => setScanCount(0));
    }
  }, [isAuthenticated]);

  const handleRecommend = async (e: React.FormEvent) => {
    e.preventDefault();
    setRecError('');
    setRecLoading(true);
    try {
      const res = await apiFetch<RecommendResult>('/api/recommend', {
        method: 'POST',
        body: JSON.stringify({ N: n, P: p, K: k, ph }),
      });
      setRecResult(res);
    } catch (err: any) {
      setRecError(err?.message || 'Unable to compute recommendation.');
    } finally {
      setRecLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-bold text-slate-900 tracking-tight">
            Welcome back, {user?.name?.split(' ')[0] || 'Farmer'}
          </h2>
          <p className="text-sm text-slate-600 mt-0.5">
            {user?.district && user?.state
              ? `${user.district}, ${user.state}`
              : 'AgriVistara workspace overview'}
            {user?.crops?.length ? ` · Growing ${user.crops.slice(0, 3).join(', ')}` : ''}
          </p>
        </div>
        {!user?.profileComplete && (
          <Link
            to="/profile-completion"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-amber-300 bg-amber-50 text-amber-900 text-xs font-semibold hover:bg-amber-100 transition-colors"
          >
            Complete Farm Profile
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Link
          to="/weather"
          className="bg-white border border-slate-200 rounded-xl p-5 hover:border-[#15803D]/50 transition-colors"
        >
          <div className="flex items-center justify-between text-slate-500 text-xs font-medium mb-2">
            <span>Local Weather</span>
            <CloudSun className="w-4 h-4 text-[#15803D]" />
          </div>
          <div className="font-mono tabular-nums text-2xl font-bold text-slate-900">
            {weather?.current?.temperature !== undefined
              ? `${Math.round(Number(weather.current.temperature))}°C`
              : '—'}
          </div>
          <div className="text-xs text-slate-500 mt-1 truncate">
            {weather?.location?.name || 'Coimbatore'} · {weather?.current?.condition || 'Loading...'}
          </div>
        </Link>

        <Link
          to="/market"
          className="bg-white border border-slate-200 rounded-xl p-5 hover:border-[#15803D]/50 transition-colors"
        >
          <div className="flex items-center justify-between text-slate-500 text-xs font-medium mb-2">
            <span>Market Highlight</span>
            <TrendingUp className="w-4 h-4 text-[#15803D]" />
          </div>
          <div className="font-mono tabular-nums text-2xl font-bold text-slate-900">
            {marketHighlight ? formatINR(marketHighlight.modalPrice, { whole: true }) : '—'}
          </div>
          <div className="text-xs text-slate-500 mt-1 truncate">
            {marketHighlight
              ? `${marketHighlight.commodityName} · ${marketHighlight.market}`
              : 'View INR mandi rates'}
          </div>
        </Link>

        <Link
          to="/schemes"
          className="bg-white border border-slate-200 rounded-xl p-5 hover:border-[#15803D]/50 transition-colors"
        >
          <div className="flex items-center justify-between text-slate-500 text-xs font-medium mb-2">
            <span>Active Schemes</span>
            <Landmark className="w-4 h-4 text-[#15803D]" />
          </div>
          <div className="font-mono tabular-nums text-2xl font-bold text-slate-900">
            {schemeCount}
          </div>
          <div className="text-xs text-slate-500 mt-1">Central &amp; State programs</div>
        </Link>

        <Link
          to="/disease"
          className="bg-white border border-slate-200 rounded-xl p-5 hover:border-[#15803D]/50 transition-colors"
        >
          <div className="flex items-center justify-between text-slate-500 text-xs font-medium mb-2">
            <span>Disease Scans</span>
            <Leaf className="w-4 h-4 text-[#15803D]" />
          </div>
          <div className="font-mono tabular-nums text-2xl font-bold text-slate-900">
            {scanCount}
          </div>
          <div className="text-xs text-slate-500 mt-1">Saved leaf diagnosis reports</div>
        </Link>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl p-6">
          <div className="flex items-center gap-2 mb-1">
            <FlaskConical className="w-4 h-4 text-[#15803D]" />
            <h3 className="font-display font-semibold text-base text-slate-900">
              Soil NPK &amp; pH Crop Advisory
            </h3>
          </div>
          <p className="text-xs text-slate-600 mb-5">
            Enter your soil test values to get an instant crop suitability suggestion for the
            upcoming season.
          </p>

          <form onSubmit={handleRecommend} className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Nitrogen (N)</label>
              <input
                type="number"
                required
                min="0"
                value={n}
                onChange={(e) => setN(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-[#15803D]/20 focus:border-[#15803D]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Phosphorus (P)</label>
              <input
                type="number"
                required
                min="0"
                value={p}
                onChange={(e) => setP(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-[#15803D]/20 focus:border-[#15803D]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Potassium (K)</label>
              <input
                type="number"
                required
                min="0"
                value={k}
                onChange={(e) => setK(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-[#15803D]/20 focus:border-[#15803D]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Soil pH</label>
              <input
                type="number"
                required
                step="0.1"
                min="0"
                max="14"
                value={ph}
                onChange={(e) => setPh(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-[#15803D]/20 focus:border-[#15803D]"
              />
            </div>
            <div className="col-span-2 sm:col-span-4 flex justify-end pt-1">
              <button
                type="submit"
                disabled={recLoading}
                className="px-4 py-2 rounded-lg bg-[#15803D] hover:bg-[#16A34A] disabled:opacity-60 text-white text-sm font-medium transition-colors"
              >
                {recLoading ? 'Analyzing...' : 'Recommend Crop'}
              </button>
            </div>
          </form>

          {recError && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              {recError}
            </div>
          )}

          {recResult && (
            <div className="p-4 rounded-lg bg-[#F8FAFC] border border-slate-200">
              <div className="flex flex-wrap items-baseline justify-between gap-2 mb-1.5">
                <div className="font-display font-bold text-lg text-[#15803D]">
                  {recResult.recommendedCrop}
                </div>
                <div className="text-xs font-mono tabular-nums text-slate-600">
                  Match: {recResult.confidence} · Season: {recResult.season}
                </div>
              </div>
              <p className="text-sm text-slate-700">{recResult.advice}</p>
            </div>
          )}
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col">
          <h3 className="font-display font-semibold text-base text-slate-900 mb-4">
            Quick Actions
          </h3>
          <div className="space-y-2.5 flex-1">
            {[
              { label: 'Scan Plant Leaf', desc: 'Identify diseases & treatments', to: '/disease', icon: Leaf },
              { label: 'Ask AI Advisor', desc: 'Context-aware farming guidance', to: '/chat', icon: MessageSquare },
              { label: 'Compare Mandi Rates', desc: 'Live INR prices & trends', to: '/market', icon: TrendingUp },
              { label: 'Rent Farm Equipment', desc: 'Tractors, harvesters & tools', to: '/rentals', icon: Tractor },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className="flex items-center gap-3 p-3 rounded-lg border border-slate-200 hover:border-[#15803D]/50 hover:bg-slate-50 transition-colors"
                >
                  <div className="w-8 h-8 rounded-lg bg-emerald-50 text-[#15803D] flex items-center justify-center shrink-0">
                    <Icon className="w-4 h-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-medium text-slate-900">{item.label}</div>
                    <div className="text-xs text-slate-500 truncate">{item.desc}</div>
                  </div>
                  <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" />
                </Link>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
