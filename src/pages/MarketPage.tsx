import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Search,
  Download,
  TrendingUp,
  ArrowUpDown,
  AlertCircle,
} from 'lucide-react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import { apiFetch, downloadWithAuth } from '../utils/api';
import { convertPrice, formatDateIN, formatINR, type PriceUnit } from '../utils/currency';
import { INDIAN_STATES } from '../utils/indiaData';

interface Commodity {
  commodityId: string;
  name: string;
  category: string;
}

interface PriceRow {
  priceId: string;
  commodityId: string;
  commodityName: string;
  varietyName: string;
  state: string;
  district: string;
  market: string;
  minPrice: number;
  maxPrice: number;
  modalPrice: number;
  unit: string;
  priceDate: string;
  sourceType: string;
}

function sourceLabel(sourceType: string): string {
  if (sourceType === 'official_api') return 'Official API';
  if (sourceType === 'manual_entry') return 'Admin Entry';
  return 'Sample Data';
}

export const MarketPage: React.FC = () => {
  const [commodities, setCommodities] = useState<Commodity[]>([]);
  const [prices, setPrices] = useState<PriceRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [unit, setUnit] = useState<PriceUnit>('per_quintal');
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('ALL');
  const [stateFilter, setStateFilter] = useState('');
  const [trendCommodity, setTrendCommodity] = useState('tomato');
  const [trendDays, setTrendDays] = useState(30);
  const [trendPoints, setTrendPoints] = useState<PriceRow[]>([]);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const qs = new URLSearchParams();
      if (search.trim()) qs.set('search', search.trim());
      if (category !== 'ALL') qs.set('category', category);
      if (stateFilter) qs.set('state', stateFilter);
      const [commRes, priceRes] = await Promise.all([
        apiFetch<{ items: Commodity[] }>('/api/market/commodities'),
        apiFetch<{ items: PriceRow[] }>(`/api/market/prices?${qs.toString()}`),
      ]);
      setCommodities(commRes.items || []);
      setPrices(priceRes.items || []);
    } catch (err: any) {
      setError(err?.message || 'Unable to load market prices.');
    } finally {
      setLoading(false);
    }
  }, [search, category, stateFilter]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    apiFetch<{ points: PriceRow[] }>(
      `/api/market/trends?commodityId=${encodeURIComponent(trendCommodity)}&days=${trendDays}`
    )
      .then((res) => setTrendPoints(res.points || []))
      .catch(() => setTrendPoints([]));
  }, [trendCommodity, trendDays]);

  const toDisplayUnit = useCallback(
    (amount: number, rowUnit: string) => {
      if (rowUnit === 'per_kg' && unit === 'per_quintal') return amount * 100;
      if (rowUnit === 'per_quintal' && unit === 'per_kg') return convertPrice(amount, 'per_kg');
      return amount;
    },
    [unit]
  );

  const chartData = useMemo(
    () =>
      trendPoints.map((pt) => ({
        date: pt.priceDate.slice(5),
        market: pt.market,
        modal: toDisplayUnit(Number(pt.modalPrice), pt.unit),
      })),
    [trendPoints, toDisplayUnit]
  );

  const stats = useMemo(() => {
    if (!prices.length) return { avg: 0, min: 0, max: 0 };
    const values = prices.map((p) => toDisplayUnit(Number(p.modalPrice), p.unit));
    const sum = values.reduce((a, b) => a + b, 0);
    return {
      avg: sum / values.length,
      min: Math.min(...values),
      max: Math.max(...values),
    };
  }, [prices, toDisplayUnit]);

  const handleExportCsv = async () => {
    try {
      await downloadWithAuth('/api/market/export', 'agrivistara_market_prices_inr.csv');
    } catch (err: any) {
      setError(err?.message || 'Export failed.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold text-slate-900">
            Market Intelligence (INR)
          </h2>
          <p className="text-sm text-slate-600 mt-0.5">
            Compare Indian mandi prices in rupees across markets with transparent data sources.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setUnit((u) => (u === 'per_quintal' ? 'per_kg' : 'per_quintal'))}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 whitespace-nowrap"
          >
            <ArrowUpDown className="w-3.5 h-3.5 text-[#15803D]" />
            Unit: {unit === 'per_quintal' ? 'Per Quintal (100 kg)' : 'Per Kg'}
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#15803D] hover:bg-[#16A34A] text-white text-xs font-semibold whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Export CSV
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-500 mb-1">Average Modal Price</div>
          <div className="font-mono tabular-nums text-2xl font-bold text-slate-900">
            {prices.length ? formatINR(stats.avg, { unit }) : '—'}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-500 mb-1">Lowest Modal Price</div>
          <div className="font-mono tabular-nums text-2xl font-bold text-[#15803D]">
            {prices.length ? formatINR(stats.min, { unit }) : '—'}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-500 mb-1">Highest Modal Price</div>
          <div className="font-mono tabular-nums text-2xl font-bold text-slate-900">
            {prices.length ? formatINR(stats.max, { unit }) : '—'}
          </div>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
          <div className="flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-[#15803D]" />
            <h3 className="font-display font-semibold text-base text-slate-900">
              Price Trend (INR)
            </h3>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={trendCommodity}
              onChange={(e) => setTrendCommodity(e.target.value)}
              className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-medium"
            >
              {commodities.map((c) => (
                <option key={c.commodityId} value={c.commodityId}>
                  {c.name}
                </option>
              ))}
            </select>
            <div className="flex border border-slate-300 rounded-lg overflow-hidden text-xs font-medium">
              {[7, 30, 90].map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setTrendDays(d)}
                  className={`px-2.5 py-1.5 ${
                    trendDays === d
                      ? 'bg-[#15803D] text-white'
                      : 'bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {d}D
                </button>
              ))}
            </div>
          </div>
        </div>

        {chartData.length > 0 ? (
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chartData} margin={{ top: 5, right: 16, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#64748B' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64748B' }} />
                <Tooltip
                  formatter={(val: any) => [formatINR(Number(val), { unit }), 'Modal Price']}
                />
                <Line
                  type="monotone"
                  dataKey="modal"
                  stroke="#15803D"
                  strokeWidth={2}
                  dot={{ r: 3 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <div className="h-44 flex items-center justify-center text-sm text-slate-500">
            No price trend points recorded in the last {trendDays} days for this commodity.
          </div>
        )}
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3 mb-5">
          <div className="md:col-span-2 relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search commodity, variety, market, or district..."
              className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#15803D]/20 focus:border-[#15803D]"
            />
          </div>
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
          >
            <option value="ALL">All Categories</option>
            <option value="VEGETABLES">Vegetables</option>
            <option value="FRUITS">Fruits</option>
            <option value="OTHER">Grains &amp; Other</option>
          </select>
          <select
            value={stateFilter}
            onChange={(e) => setStateFilter(e.target.value)}
            className="px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
          >
            <option value="">All States</option>
            {INDIAN_STATES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>

        {error && (
          <div className="mb-4 p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            {error}
          </div>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="text-xs uppercase text-slate-500 border-b border-slate-200">
              <tr>
                <th className="py-2.5 pr-4 font-medium">Commodity</th>
                <th className="py-2.5 pr-4 font-medium">Market</th>
                <th className="py-2.5 pr-4 font-medium">State</th>
                <th className="py-2.5 pr-4 font-medium text-right">Min</th>
                <th className="py-2.5 pr-4 font-medium text-right">Max</th>
                <th className="py-2.5 pr-4 font-medium text-right">Modal</th>
                <th className="py-2.5 pr-4 font-medium">Date</th>
                <th className="py-2.5 font-medium">Source</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-slate-500">
                    Loading market prices...
                  </td>
                </tr>
              ) : prices.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-slate-500">
                    No matching price records found.
                  </td>
                </tr>
              ) : (
                prices.map((row) => (
                  <tr key={row.priceId} className="hover:bg-slate-50">
                    <td className="py-2.5 pr-4">
                      <div className="font-medium text-slate-900">{row.commodityName}</div>
                      <div className="text-xs text-slate-500">{row.varietyName}</div>
                    </td>
                    <td className="py-2.5 pr-4 text-slate-700">
                      <div>{row.market}</div>
                      <div className="text-xs text-slate-500">{row.district}</div>
                    </td>
                    <td className="py-2.5 pr-4 text-slate-600">{row.state}</td>
                    <td className="py-2.5 pr-4 text-right font-mono tabular-nums text-slate-600">
                      {formatINR(toDisplayUnit(Number(row.minPrice), row.unit))}
                    </td>
                    <td className="py-2.5 pr-4 text-right font-mono tabular-nums text-slate-600">
                      {formatINR(toDisplayUnit(Number(row.maxPrice), row.unit))}
                    </td>
                    <td className="py-2.5 pr-4 text-right font-mono tabular-nums font-semibold text-[#15803D]">
                      {formatINR(toDisplayUnit(Number(row.modalPrice), row.unit))}
                    </td>
                    <td className="py-2.5 pr-4 font-mono tabular-nums text-xs text-slate-500 whitespace-nowrap">
                      {formatDateIN(row.priceDate)}
                    </td>
                    <td className="py-2.5 text-xs text-slate-500 whitespace-nowrap">
                      {sourceLabel(row.sourceType)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
