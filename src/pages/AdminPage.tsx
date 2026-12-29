import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Download,
  Database,
  RefreshCw,
  Plus,
  Trash2,
  CheckCircle2,
  AlertCircle,
  Eye,
  X,
  KeyRound,
} from 'lucide-react';
import { apiFetch, downloadWithAuth } from '../utils/api';
import { formatDateIN, formatDateTimeIN, formatFileSize, formatINR } from '../utils/currency';
import { INDIAN_STATES } from '../utils/indiaData';

type AdminSection = 'overview' | 'market' | 'schemes' | 'rentals' | 'storage' | 'users';

interface AdminPageProps {
  section: AdminSection;
}

const SECTION_TABS: { key: AdminSection; label: string; to: string }[] = [
  { key: 'overview', label: 'Overview', to: '/admin' },
  { key: 'market', label: 'Market Manager', to: '/admin/market' },
  { key: 'schemes', label: 'Schemes Manager', to: '/admin/schemes' },
  { key: 'rentals', label: 'Rental Moderation', to: '/admin/rentals' },
  { key: 'storage', label: 'Excel & CSV Storage', to: '/admin/storage' },
  { key: 'users', label: 'Accounts & Passwords', to: '/admin/users' },
];

export const AdminPage: React.FC<AdminPageProps> = ({ section }) => {
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  // Overview
  const [overview, setOverview] = useState<any>(null);

  // Market
  const [commodities, setCommodities] = useState<any[]>([]);
  const [prices, setPrices] = useState<any[]>([]);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [newCommName, setNewCommName] = useState('');
  const [newCommCat, setNewCommCat] = useState('VEGETABLES');
  const [newPrice, setNewPrice] = useState({
    commodityId: 'tomato',
    state: 'Tamil Nadu',
    district: 'Coimbatore',
    market: 'Coimbatore Main Market',
    minPrice: '',
    maxPrice: '',
    modalPrice: '',
  });
  const [csvImport, setCsvImport] = useState('');

  // Schemes
  const [schemes, setSchemes] = useState<any[]>([]);
  const [newScheme, setNewScheme] = useState({
    name: '',
    shortDescription: '',
    category: 'central',
    department: 'Ministry of Agriculture',
    financialBenefit: '',
    applicationUrl: '',
  });

  // Rentals
  const [adminRentals, setAdminRentals] = useState<{
    listings: any[];
    bookings: any[];
    reports: any[];
  }>({ listings: [], bookings: [], reports: [] });

  // Storage
  const [storageStats, setStorageStats] = useState<any>(null);
  const [previewData, setPreviewData] = useState<{ table: string; rows: any[]; total: number } | null>(null);

  // Accounts & Passwords
  const [accounts, setAccounts] = useState<any[]>([]);
  const [envAdminConfigured, setEnvAdminConfigured] = useState(false);
  const [resetInputs, setResetInputs] = useState<Record<string, string>>({});
  const [resettingUid, setResettingUid] = useState('');

  const flash = (msg: string) => {
    setError('');
    setNotice(msg);
    setTimeout(() => setNotice(''), 3500);
  };

  const loadSection = useCallback(async () => {
    setError('');
    try {
      if (section === 'overview') {
        const res = await apiFetch<any>('/api/admin/overview');
        setOverview(res);
      } else if (section === 'market') {
        const [c, p, a] = await Promise.all([
          apiFetch<{ items: any[] }>('/api/market/commodities'),
          apiFetch<{ items: any[] }>('/api/market/prices?all=true'),
          apiFetch<{ items: any[] }>('/api/admin/market/audit-logs'),
        ]);
        setCommodities(c.items || []);
        setPrices(p.items || []);
        setAuditLogs(a.items || []);
      } else if (section === 'schemes') {
        const s = await apiFetch<{ items: any[] }>('/api/schemes?all=true');
        setSchemes(s.items || []);
      } else if (section === 'rentals') {
        const r = await apiFetch<{ listings: any[]; bookings: any[]; reports: any[] }>(
          '/api/admin/rentals'
        );
        setAdminRentals(r);
      } else if (section === 'storage') {
        const st = await apiFetch<any>('/api/admin/storage/stats');
        setStorageStats(st);
      } else if (section === 'users') {
        const u = await apiFetch<{ items: any[]; envAdminConfigured: boolean }>('/api/admin/users');
        setAccounts(u.items || []);
        setEnvAdminConfigured(Boolean(u.envAdminConfigured));
      }
    } catch (err: any) {
      setError(err?.message || 'Failed to load admin data.');
    }
  }, [section]);

  useEffect(() => {
    loadSection();
  }, [loadSection]);

  // --- Market Actions ---
  const handleAddCommodity = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/admin/market/commodity', {
        method: 'POST',
        body: JSON.stringify({ name: newCommName, category: newCommCat }),
      });
      setNewCommName('');
      flash('Commodity added.');
      loadSection();
    } catch (err: any) {
      setError(err?.message || 'Could not add commodity.');
    }
  };

  const handleAddPrice = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/admin/market/prices', {
        method: 'POST',
        body: JSON.stringify({
          ...newPrice,
          minPrice: Number(newPrice.minPrice),
          maxPrice: Number(newPrice.maxPrice),
          modalPrice: Number(newPrice.modalPrice),
        }),
      });
      setNewPrice((p) => ({ ...p, minPrice: '', maxPrice: '', modalPrice: '' }));
      flash('INR market price recorded and saved to CSV/Excel.');
      loadSection();
    } catch (err: any) {
      setError(err?.message || 'Could not add price.');
    }
  };

  const handleDeletePrice = async (priceId: string) => {
    try {
      await apiFetch(`/api/admin/market/prices/${priceId}`, { method: 'DELETE' });
      flash('Price record deleted.');
      loadSection();
    } catch (err: any) {
      setError(err?.message || 'Could not delete price.');
    }
  };

  const handleCsvImport = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiFetch<{ imported: number }>('/api/admin/market/import', {
        method: 'POST',
        body: JSON.stringify({ csv: csvImport }),
      });
      setCsvImport('');
      flash(`Imported ${res.imported} rows into market_prices.csv.`);
      loadSection();
    } catch (err: any) {
      setError(err?.message || 'CSV import failed.');
    }
  };

  const handleSyncGov = async () => {
    try {
      const res = await apiFetch<{ synced: number }>('/api/admin/market/sync-gov', {
        method: 'POST',
      });
      flash(`Synced ${res.synced} live records from data.gov.in.`);
      loadSection();
    } catch (err: any) {
      setError(err?.message || 'Sync unavailable.');
    }
  };

  // --- Scheme Actions ---
  const handleAddScheme = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/admin/schemes', {
        method: 'POST',
        body: JSON.stringify(newScheme),
      });
      setNewScheme({
        name: '',
        shortDescription: '',
        category: 'central',
        department: 'Ministry of Agriculture',
        financialBenefit: '',
        applicationUrl: '',
      });
      flash('Scheme added.');
      loadSection();
    } catch (err: any) {
      setError(err?.message || 'Failed to add scheme.');
    }
  };

  const handleSchemeAction = async (id: string, action: 'verify' | 'publish' | 'delete') => {
    try {
      if (action === 'delete') {
        await apiFetch(`/api/admin/schemes/${id}`, { method: 'DELETE' });
        flash('Scheme deleted.');
      } else {
        await apiFetch(`/api/admin/schemes/${id}/${action}`, { method: 'POST' });
        flash(action === 'verify' ? 'Scheme marked verified.' : 'Scheme publish status updated.');
      }
      loadSection();
    } catch (err: any) {
      setError(err?.message || 'Scheme action failed.');
    }
  };

  // --- Rental Actions ---
  const handleRentalMod = async (id: string, action: 'approve' | 'reject' | 'delete') => {
    try {
      if (action === 'delete') {
        await apiFetch(`/api/rentals/${id}`, { method: 'DELETE' });
      } else {
        await apiFetch(`/api/admin/rentals/${id}/${action}`, { method: 'PUT' });
      }
      flash(
        action === 'approve'
          ? 'Listing approved.'
          : action === 'reject'
            ? 'Listing rejected.'
            : 'Listing deleted.'
      );
      loadSection();
    } catch (err: any) {
      setError(err?.message || 'Moderation failed.');
    }
  };

  // --- Storage Actions ---
  const handleDownload = async (url: string, filename: string) => {
    try {
      await downloadWithAuth(url, filename);
    } catch (err: any) {
      setError(err?.message || 'Download failed.');
    }
  };

  const handlePreviewTable = async (table: string) => {
    try {
      const data = await apiFetch<{ table: string; rows: any[]; total: number }>(
        `/api/admin/storage/preview/${table}`
      );
      setPreviewData(data);
    } catch (err: any) {
      setError(err?.message || 'Could not preview table.');
    }
  };

  const handleResetPassword = async (uid: string, role: string) => {
    const newPassword = resetInputs[uid] || '';
    const minLen = role === 'admin' ? 8 : 6;
    if (newPassword.length < minLen) {
      setError(`New password must be at least ${minLen} characters.`);
      return;
    }
    setResettingUid(uid);
    try {
      const res = await apiFetch<{ message: string }>(`/api/admin/users/${uid}/reset-password`, {
        method: 'POST',
        body: JSON.stringify({ newPassword }),
      });
      setResetInputs((prev) => ({ ...prev, [uid]: '' }));
      flash(res.message || 'Password reset successfully.');
      loadSection();
    } catch (err: any) {
      setError(err?.message || 'Could not reset password.');
    } finally {
      setResettingUid('');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-3">
        <nav className="flex flex-wrap gap-2">
          {SECTION_TABS.map((t) => (
            <Link
              key={t.key}
              to={t.to}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                section === t.key
                  ? 'bg-[#15803D] text-white'
                  : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              {t.label}
            </Link>
          ))}
        </nav>
        <button
          type="button"
          onClick={loadSection}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          Refresh
        </button>
      </div>

      {notice && (
        <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-[#15803D] text-xs flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          {notice}
        </div>
      )}
      {error && (
        <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          {error}
        </div>
      )}

      {section === 'overview' && overview && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              { label: 'Registered Users', val: overview.users },
              { label: 'Market Prices (INR)', val: overview.prices },
              { label: 'Government Schemes', val: overview.schemes },
              { label: 'Equipment Listings', val: overview.rentals },
              { label: 'Disease Scans', val: overview.scans },
              { label: 'Rental Bookings', val: overview.bookings },
              { label: 'Pending Schemes', val: overview.pendingSchemes },
              { label: 'Open Rental Reports', val: overview.openReports },
            ].map((k) => (
              <div key={k.label} className="bg-white border border-slate-200 rounded-xl p-5">
                <div className="text-xs text-slate-500 mb-1">{k.label}</div>
                <div className="font-mono tabular-nums text-2xl font-bold text-slate-900">
                  {k.val ?? 0}
                </div>
              </div>
            ))}
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-6">
            <h3 className="font-display font-semibold text-base text-slate-900 mb-3">
              Recent Admin Activity
            </h3>
            {overview.logs?.length ? (
              <div className="divide-y divide-slate-100 text-xs">
                {overview.logs.map((log: any) => (
                  <div key={log.logId} className="py-2.5 flex flex-wrap justify-between gap-2">
                    <div>
                      <span className="font-semibold text-slate-900">{log.action}</span>{' '}
                      <span className="text-slate-600">
                        on {log.targetType} ({log.targetId}) by {log.adminName}
                      </span>
                    </div>
                    <span className="font-mono tabular-nums text-slate-400">
                      {formatDateTimeIN(log.timestamp)}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-slate-500">No admin actions recorded yet.</p>
            )}
          </div>
        </div>
      )}

      {section === 'market' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <form
              onSubmit={handleAddPrice}
              className="bg-white border border-slate-200 rounded-xl p-6 space-y-3"
            >
              <div className="flex items-center justify-between mb-1">
                <h3 className="font-display font-semibold text-base text-slate-900">
                  Add INR Market Price
                </h3>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={handleSyncGov}
                    className="text-xs font-medium text-[#15803D] hover:underline"
                  >
                    Sync data.gov.in
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDownload('/api/admin/market/export', 'market_prices.csv')}
                    className="text-xs font-medium text-slate-600 hover:underline"
                  >
                    Export CSV
                  </button>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <select
                  value={newPrice.commodityId}
                  onChange={(e) => setNewPrice((p) => ({ ...p, commodityId: e.target.value }))}
                  className="px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
                >
                  {commodities.map((c) => (
                    <option key={c.commodityId} value={c.commodityId}>
                      {c.name}
                    </option>
                  ))}
                </select>
                <select
                  value={newPrice.state}
                  onChange={(e) => setNewPrice((p) => ({ ...p, state: e.target.value }))}
                  className="px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
                >
                  {INDIAN_STATES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
                <input
                  required
                  placeholder="District"
                  value={newPrice.district}
                  onChange={(e) => setNewPrice((p) => ({ ...p, district: e.target.value }))}
                  className="px-3 py-2 rounded-lg border border-slate-300 text-sm"
                />
                <input
                  required
                  placeholder="Market / APMC name"
                  value={newPrice.market}
                  onChange={(e) => setNewPrice((p) => ({ ...p, market: e.target.value }))}
                  className="px-3 py-2 rounded-lg border border-slate-300 text-sm"
                />
              </div>
              <div className="grid grid-cols-3 gap-3">
                <input
                  required
                  type="number"
                  placeholder="Min ₹/qtl"
                  value={newPrice.minPrice}
                  onChange={(e) => setNewPrice((p) => ({ ...p, minPrice: e.target.value }))}
                  className="px-3 py-2 rounded-lg border border-slate-300 text-sm font-mono"
                />
                <input
                  required
                  type="number"
                  placeholder="Modal ₹/qtl"
                  value={newPrice.modalPrice}
                  onChange={(e) => setNewPrice((p) => ({ ...p, modalPrice: e.target.value }))}
                  className="px-3 py-2 rounded-lg border border-slate-300 text-sm font-mono"
                />
                <input
                  required
                  type="number"
                  placeholder="Max ₹/qtl"
                  value={newPrice.maxPrice}
                  onChange={(e) => setNewPrice((p) => ({ ...p, maxPrice: e.target.value }))}
                  className="px-3 py-2 rounded-lg border border-slate-300 text-sm font-mono"
                />
              </div>
              <button
                type="submit"
                className="w-full py-2 rounded-lg bg-[#15803D] hover:bg-[#16A34A] text-white text-sm font-semibold"
              >
                Save Price Entry
              </button>
            </form>

            <div className="space-y-6">
              <form
                onSubmit={handleAddCommodity}
                className="bg-white border border-slate-200 rounded-xl p-6 space-y-3"
              >
                <h3 className="font-display font-semibold text-base text-slate-900">
                  Add Commodity
                </h3>
                <div className="flex gap-2">
                  <input
                    required
                    placeholder="e.g. Turmeric"
                    value={newCommName}
                    onChange={(e) => setNewCommName(e.target.value)}
                    className="flex-1 px-3 py-2 rounded-lg border border-slate-300 text-sm"
                  />
                  <select
                    value={newCommCat}
                    onChange={(e) => setNewCommCat(e.target.value)}
                    className="px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
                  >
                    <option value="VEGETABLES">Vegetables</option>
                    <option value="FRUITS">Fruits</option>
                    <option value="OTHER">Other</option>
                  </select>
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-lg bg-[#15803D] text-white text-sm font-semibold"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>
              </form>

              <form
                onSubmit={handleCsvImport}
                className="bg-white border border-slate-200 rounded-xl p-6 space-y-3"
              >
                <h3 className="font-display font-semibold text-base text-slate-900">
                  Bulk CSV Import
                </h3>
                <textarea
                  rows={3}
                  value={csvImport}
                  onChange={(e) => setCsvImport(e.target.value)}
                  placeholder="commodityName,state,district,market,minPrice,modalPrice,maxPrice&#10;Onion,Maharashtra,Nashik,Lasalgaon,1500,1900,2200"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs font-mono"
                />
                <button
                  type="submit"
                  className="px-4 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Import CSV Rows
                </button>
              </form>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-6 overflow-x-auto">
            <h3 className="font-display font-semibold text-base text-slate-900 mb-3">
              Price Records ({prices.length})
            </h3>
            <table className="w-full text-xs text-left">
              <thead className="uppercase text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="py-2 pr-3">Commodity</th>
                  <th className="py-2 pr-3">Market</th>
                  <th className="py-2 pr-3 text-right">Modal (INR)</th>
                  <th className="py-2 pr-3">Date</th>
                  <th className="py-2 pr-3">Source</th>
                  <th className="py-2 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {prices.slice(0, 40).map((p) => (
                  <tr key={p.priceId}>
                    <td className="py-2 pr-3 font-medium text-slate-900">{p.commodityName}</td>
                    <td className="py-2 pr-3 text-slate-600">
                      {p.market}, {p.state}
                    </td>
                    <td className="py-2 pr-3 text-right font-mono tabular-nums">
                      {formatINR(p.modalPrice)}
                    </td>
                    <td className="py-2 pr-3 font-mono tabular-nums text-slate-500">
                      {formatDateIN(p.priceDate)}
                    </td>
                    <td className="py-2 pr-3 text-slate-500">{p.sourceType}</td>
                    <td className="py-2 text-right">
                      <button
                        type="button"
                        onClick={() => handleDeletePrice(p.priceId)}
                        className="text-slate-400 hover:text-red-600"
                        aria-label="Delete price"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {auditLogs.length > 0 && (
            <div className="bg-white border border-slate-200 rounded-xl p-6">
              <h3 className="font-display font-semibold text-base text-slate-900 mb-3">
                Market Audit Trail
              </h3>
              <div className="divide-y divide-slate-100 text-xs">
                {auditLogs.slice(0, 15).map((l) => (
                  <div key={l.logId} className="py-2 flex justify-between gap-2">
                    <span>
                      <strong>{l.action}</strong> · {l.priceId} by {l.adminName} ({l.reason})
                    </span>
                    <span className="font-mono tabular-nums text-slate-400">
                      {formatDateTimeIN(l.timestamp)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {section === 'schemes' && (
        <div className="space-y-6">
          <form
            onSubmit={handleAddScheme}
            className="bg-white border border-slate-200 rounded-xl p-6 space-y-3"
          >
            <h3 className="font-display font-semibold text-base text-slate-900">
              Add Government Scheme
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                required
                placeholder="Scheme Name"
                value={newScheme.name}
                onChange={(e) => setNewScheme((s) => ({ ...s, name: e.target.value }))}
                className="px-3 py-2 rounded-lg border border-slate-300 text-sm"
              />
              <select
                value={newScheme.category}
                onChange={(e) => setNewScheme((s) => ({ ...s, category: e.target.value }))}
                className="px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
              >
                <option value="central">Central Scheme</option>
                <option value="state">State Scheme</option>
              </select>
              <input
                placeholder="Department / Ministry"
                value={newScheme.department}
                onChange={(e) => setNewScheme((s) => ({ ...s, department: e.target.value }))}
                className="px-3 py-2 rounded-lg border border-slate-300 text-sm"
              />
              <input
                placeholder="Financial Benefit summary"
                value={newScheme.financialBenefit}
                onChange={(e) => setNewScheme((s) => ({ ...s, financialBenefit: e.target.value }))}
                className="px-3 py-2 rounded-lg border border-slate-300 text-sm"
              />
            </div>
            <input
              required
              placeholder="Short description"
              value={newScheme.shortDescription}
              onChange={(e) => setNewScheme((s) => ({ ...s, shortDescription: e.target.value }))}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
            />
            <input
              type="url"
              placeholder="https://official-portal.gov.in"
              value={newScheme.applicationUrl}
              onChange={(e) => setNewScheme((s) => ({ ...s, applicationUrl: e.target.value }))}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
            />
            <button
              type="submit"
              className="px-5 py-2 rounded-lg bg-[#15803D] hover:bg-[#16A34A] text-white text-sm font-semibold"
            >
              Add Scheme
            </button>
          </form>

          <div className="bg-white border border-slate-200 rounded-xl p-6 divide-y divide-slate-100">
            {schemes.map((s) => (
              <div key={s.schemeId} className="py-4 flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="font-semibold text-sm text-slate-900">{s.name}</div>
                  <div className="text-xs text-slate-500">
                    {s.category} · Status: {s.status} · Verified:{' '}
                    {s.lastVerifiedAt ? formatDateIN(s.lastVerifiedAt) : 'Pending'}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleSchemeAction(s.schemeId, 'verify')}
                    className="px-2.5 py-1 rounded border border-emerald-200 text-[#15803D] text-xs font-medium hover:bg-emerald-50"
                  >
                    Verify
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSchemeAction(s.schemeId, 'publish')}
                    className="px-2.5 py-1 rounded border border-slate-300 text-slate-700 text-xs font-medium hover:bg-slate-50"
                  >
                    {s.status === 'active' ? 'Unpublish' : 'Publish'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSchemeAction(s.schemeId, 'delete')}
                    className="p-1 text-slate-400 hover:text-red-600"
                    aria-label="Delete scheme"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {section === 'rentals' && (
        <div className="space-y-6">
          <div className="bg-white border border-slate-200 rounded-xl p-6">
            <h3 className="font-display font-semibold text-base text-slate-900 mb-3">
              Equipment Listings ({adminRentals.listings.length})
            </h3>
            <div className="divide-y divide-slate-100">
              {adminRentals.listings.map((l) => (
                <div key={l.listingId} className="py-3.5 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="font-semibold text-sm text-slate-900">{l.equipmentName}</div>
                    <div className="text-xs text-slate-500">
                      Owner: {l.ownerName} · {formatINR(l.pricing?.rate, { whole: true })}/
                      {l.pricing?.unit} · Status: {l.approvalStatus}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleRentalMod(l.listingId, 'approve')}
                      className="px-2.5 py-1 rounded border border-emerald-200 text-[#15803D] text-xs font-medium hover:bg-emerald-50"
                    >
                      Approve
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRentalMod(l.listingId, 'reject')}
                      className="px-2.5 py-1 rounded border border-amber-200 text-amber-800 text-xs font-medium hover:bg-amber-50"
                    >
                      Reject
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRentalMod(l.listingId, 'delete')}
                      className="p-1 text-slate-400 hover:text-red-600"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-6">
            <h3 className="font-display font-semibold text-base text-slate-900 mb-3">
              Listing Reports ({adminRentals.reports.length})
            </h3>
            {adminRentals.reports.length === 0 ? (
              <p className="text-sm text-slate-500">No reports filed.</p>
            ) : (
              <div className="divide-y divide-slate-100 text-xs">
                {adminRentals.reports.map((r) => (
                  <div key={r.reportId} className="py-3">
                    <div className="font-semibold text-slate-900">
                      {r.equipmentName} — {r.reason}
                    </div>
                    <div className="text-slate-600 mt-0.5">
                      Reported by {r.reporterName}: {r.details || 'No extra details'} · Status:{' '}
                      {r.status}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {section === 'storage' && storageStats && (
        <div className="space-y-6">
          <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-lg bg-emerald-50 text-[#15803D] flex items-center justify-center shrink-0">
                <Database className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-display font-semibold text-base text-slate-900">
                  {storageStats.workbookFile}
                </h3>
                <p className="text-xs text-slate-600 mt-0.5">
                  Engine: {storageStats.storageEngine} · Workbook size:{' '}
                  <span className="font-mono tabular-nums font-medium">
                    {formatFileSize(storageStats.workbookSizeBytes || 0)}
                  </span>
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  handleDownload(
                    '/api/admin/storage/training-dataset',
                    'disease_training_dataset.csv'
                  )
                }
                className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold whitespace-nowrap"
              >
                <Download className="w-4 h-4" />
                ML Dataset (12k CSV)
              </button>
              <button
                type="button"
                onClick={() => handleDownload('/api/admin/storage/workbook', 'agrivistara_db.xlsx')}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#15803D] hover:bg-[#16A34A] text-white text-xs font-semibold whitespace-nowrap"
              >
                <Download className="w-4 h-4" />
                Download Full Excel (.xlsx)
              </button>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-6 overflow-x-auto">
            <h3 className="font-display font-semibold text-base text-slate-900 mb-3">
              CSV Tables ({storageStats.tables?.length || 0})
            </h3>
            <table className="w-full text-sm text-left">
              <thead className="text-xs uppercase text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="py-2.5 pr-4 font-medium">Table / File</th>
                  <th className="py-2.5 pr-4 font-medium text-right">Rows</th>
                  <th className="py-2.5 pr-4 font-medium text-right">Size</th>
                  <th className="py-2.5 pr-4 font-medium">Last Modified</th>
                  <th className="py-2.5 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(storageStats.tables || []).map((t: any) => (
                  <tr key={t.table} className="hover:bg-slate-50">
                    <td className="py-2.5 pr-4 font-mono text-xs text-slate-900">{t.fileName}</td>
                    <td className="py-2.5 pr-4 text-right font-mono tabular-nums text-slate-700">
                      {t.rows}
                    </td>
                    <td className="py-2.5 pr-4 text-right font-mono tabular-nums text-xs text-slate-600">
                      {formatFileSize(t.sizeBytes)}
                    </td>
                    <td className="py-2.5 pr-4 font-mono tabular-nums text-xs text-slate-500">
                      {t.updatedAt ? formatDateTimeIN(t.updatedAt) : '—'}
                    </td>
                    <td className="py-2.5 text-right whitespace-nowrap space-x-3">
                      <button
                        type="button"
                        onClick={() => handlePreviewTable(t.table)}
                        className="inline-flex items-center gap-1 text-xs font-medium text-[#15803D] hover:underline"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        Preview
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          handleDownload(`/api/admin/storage/export/${t.table}`, t.fileName)
                        }
                        className="inline-flex items-center gap-1 text-xs font-medium text-slate-700 hover:underline"
                      >
                        <Download className="w-3.5 h-3.5" />
                        CSV
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {section === 'users' && (
        <div className="space-y-6">
          <div className="bg-white border border-slate-200 rounded-xl p-6 flex items-start gap-3">
            <div className="w-10 h-10 rounded-lg bg-emerald-50 text-[#15803D] flex items-center justify-center shrink-0">
              <KeyRound className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-display font-semibold text-base text-slate-900">
                Accounts &amp; Password Management
              </h3>
              <p className="text-xs text-slate-600 mt-1">
                AgriVistara stores <span className="font-semibold">admin</span> and{' '}
                <span className="font-semibold">farmer</span> accounts in{' '}
                <span className="font-mono">users.csv</span> (there is no separate employee role
                in this project).
                {envAdminConfigured
                  ? ' The environment admin passcode is managed in Settings → Secrets under ADMIN_PASSCODE and cannot be reset from this page.'
                  : ' All passwords are encrypted with bcrypt before saving.'}
              </p>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-6 overflow-x-auto">
            <h3 className="font-display font-semibold text-base text-slate-900 mb-3">
              Saved Accounts ({accounts.length})
            </h3>
            {accounts.length === 0 ? (
              <p className="text-sm text-slate-500 py-6">
                No accounts are saved in <span className="font-mono">users.csv</span> right now.
                New users can register from the Sign In page.
              </p>
            ) : (
              <table className="w-full text-sm text-left">
                <thead className="text-xs uppercase text-slate-500 border-b border-slate-200">
                  <tr>
                    <th className="py-2.5 pr-4 font-medium">Name</th>
                    <th className="py-2.5 pr-4 font-medium">Email / Phone</th>
                    <th className="py-2.5 pr-4 font-medium">Role</th>
                    <th className="py-2.5 pr-4 font-medium">Updated</th>
                    <th className="py-2.5 text-right font-medium">Reset Password</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {accounts.map((acc) => {
                    const minLen = acc.role === 'admin' ? 8 : 6;
                    return (
                      <tr key={acc.uid} className="hover:bg-slate-50">
                        <td className="py-2.5 pr-4 font-medium text-slate-900">{acc.name}</td>
                        <td className="py-2.5 pr-4 text-xs text-slate-600">
                          <div>{acc.email || '—'}</div>
                          {acc.phone && (
                            <div className="font-mono text-slate-400">{acc.phone}</div>
                          )}
                        </td>
                        <td className="py-2.5 pr-4">
                          <span
                            className={`text-xs font-semibold uppercase ${
                              acc.role === 'admin' ? 'text-[#15803D]' : 'text-slate-600'
                            }`}
                          >
                            {acc.role}
                          </span>
                        </td>
                        <td className="py-2.5 pr-4 font-mono tabular-nums text-xs text-slate-500">
                          {acc.updatedAt ? formatDateTimeIN(acc.updatedAt) : '—'}
                        </td>
                        <td className="py-2.5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-2">
                            <input
                              type="password"
                              value={resetInputs[acc.uid] || ''}
                              onChange={(e) =>
                                setResetInputs((prev) => ({ ...prev, [acc.uid]: e.target.value }))
                              }
                              placeholder={`Min ${minLen} chars`}
                              className="w-36 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs focus:outline-none focus:ring-2 focus:ring-[#15803D]/20 focus:border-[#15803D]"
                            />
                            <button
                              type="button"
                              disabled={resettingUid === acc.uid}
                              onClick={() => handleResetPassword(acc.uid, acc.role)}
                              className="px-3 py-1.5 rounded-lg bg-[#15803D] hover:bg-[#16A34A] disabled:opacity-60 text-white text-xs font-semibold"
                            >
                              {resettingUid === acc.uid ? 'Saving...' : 'Reset'}
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {previewData && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50">
          <div className="bg-white border border-slate-200 rounded-xl max-w-5xl w-full max-h-[85vh] flex flex-col">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h4 className="font-display font-semibold text-base text-slate-900 font-mono">
                  {previewData.table}.csv
                </h4>
                <p className="text-xs text-slate-500">
                  Showing {previewData.rows.length} of {previewData.total} rows
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewData(null)}
                className="p-1.5 text-slate-400 hover:text-slate-700"
                aria-label="Close preview"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6 overflow-auto text-xs">
              {previewData.rows.length === 0 ? (
                <p className="text-slate-500">This table is currently empty.</p>
              ) : (
                <pre className="bg-[#F8FAFC] border border-slate-200 rounded-lg p-4 overflow-x-auto font-mono text-[11px] leading-relaxed text-slate-800">
                  {JSON.stringify(previewData.rows.slice(0, 15), null, 2)}
                </pre>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
