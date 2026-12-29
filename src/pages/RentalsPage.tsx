import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Search,
  Plus,
  MapPin,
  X,
  AlertCircle,
  CheckCircle2,
  Flag,
} from 'lucide-react';
import { apiFetch } from '../utils/api';
import { useAuth } from '../contexts/AuthContext';
import { EQUIPMENT_CATEGORIES, INDIAN_STATES } from '../utils/indiaData';
import { formatINR } from '../utils/currency';
import { ImageWithFallback } from '../components/ImageWithFallback';

interface Listing {
  listingId: string;
  ownerId: string;
  ownerName: string;
  ownerPhone: string;
  category: string;
  equipmentName: string;
  brand: string;
  model: string;
  manufacturingYear: number;
  condition: string;
  fuelType: string;
  description: string;
  images: string[];
  location: { state: string; district: string; village: string; pincode: string };
  pricing: {
    rate: number;
    unit: 'hour' | 'day' | 'week';
    securityDeposit: number;
    minRentalPeriod: number;
    deliveryAvailable: boolean;
    deliveryCharge: number;
  };
}

export const RentalsPage: React.FC = () => {
  const { isAuthenticated, user } = useAuth();
  const [listings, setListings] = useState<Listing[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('all');
  const [stateFilter, setStateFilter] = useState('');
  const [maxRate, setMaxRate] = useState('');

  const [selected, setSelected] = useState<Listing | null>(null);
  const today = new Date().toISOString().slice(0, 10);
  const [startDate, setStartDate] = useState(today);
  const [endDate, setEndDate] = useState(today);
  const [notes, setNotes] = useState('');
  const [bookingMsg, setBookingMsg] = useState('');
  const [bookingErr, setBookingErr] = useState('');
  const [bookingSaving, setBookingSaving] = useState(false);

  const [showReport, setShowReport] = useState(false);
  const [reportReason, setReportReason] = useState('Misleading details or pricing');
  const [reportDetails, setReportDetails] = useState('');

  const loadListings = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const qs = new URLSearchParams();
      if (search.trim()) qs.set('search', search.trim());
      if (category !== 'all') qs.set('category', category);
      if (stateFilter) qs.set('state', stateFilter);
      if (maxRate) qs.set('maxRate', maxRate);
      const res = await apiFetch<{ items: Listing[] }>(`/api/rentals?${qs.toString()}`);
      setListings(res.items || []);
    } catch (err: any) {
      setError(err?.message || 'Unable to load equipment listings.');
    } finally {
      setLoading(false);
    }
  }, [search, category, stateFilter, maxRate]);

  useEffect(() => {
    loadListings();
  }, [loadListings]);

  const estimate = useMemo(() => {
    if (!selected || !startDate || !endDate || endDate < startDate) return null;
    const days = Math.max(
      1,
      Math.round((new Date(endDate).getTime() - new Date(startDate).getTime()) / 86400_000) + 1
    );
    const minP = selected.pricing.minRentalPeriod || 1;
    let units = days;
    if (selected.pricing.unit === 'week') units = Math.max(1, Math.ceil(days / 7));
    if (selected.pricing.unit === 'hour') units = Math.max(days * 8, minP);
    units = Math.max(units, minP);
    return {
      units,
      unitLabel: `${selected.pricing.unit}${units > 1 ? 's' : ''}`,
      total: units * Number(selected.pricing.rate),
    };
  }, [selected, startDate, endDate]);

  const handleBook = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    if (!isAuthenticated) {
      setBookingErr('Please sign in first to submit a booking request.');
      return;
    }
    setBookingErr('');
    setBookingMsg('');
    setBookingSaving(true);
    try {
      await apiFetch(`/api/rentals/${selected.listingId}/booking`, {
        method: 'POST',
        body: JSON.stringify({
          startDate,
          endDate,
          specialRequirements: notes.trim(),
        }),
      });
      setBookingMsg('Booking request submitted! Track owner approval in My Rentals.');
      setNotes('');
    } catch (err: any) {
      setBookingErr(err?.message || 'Booking request failed.');
    } finally {
      setBookingSaving(false);
    }
  };

  const handleReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected || !isAuthenticated) return;
    try {
      await apiFetch(`/api/rentals/${selected.listingId}/report`, {
        method: 'POST',
        body: JSON.stringify({ reason: reportReason, details: reportDetails }),
      });
      setShowReport(false);
      setReportDetails('');
      setBookingMsg('Report submitted for administrator review.');
    } catch (err: any) {
      setBookingErr(err?.message || 'Unable to submit report.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold text-slate-900">
            Equipment &amp; Vehicle Rentals
          </h2>
          <p className="text-sm text-slate-600 mt-0.5">
            Book tractors, harvesters, and implements from verified local farmers in INR.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link
            to="/rentals/my"
            className="px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 whitespace-nowrap"
          >
            My Rentals
          </Link>
          <Link
            to="/rentals/list"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#15803D] hover:bg-[#16A34A] text-white text-xs font-semibold whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            List Equipment
          </Link>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search tractor, brand, village..."
            className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-300 text-sm"
          />
        </div>
        <select
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          className="px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
        >
          <option value="all">All Categories</option>
          {EQUIPMENT_CATEGORIES.map((c) => (
            <option key={c} value={c.toLowerCase()}>
              {c}
            </option>
          ))}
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
        <input
          type="number"
          min="0"
          value={maxRate}
          onChange={(e) => setMaxRate(e.target.value)}
          placeholder="Max rate (INR)"
          className="px-3 py-2 rounded-lg border border-slate-300 text-sm font-mono tabular-nums"
        />
      </div>

      {error && (
        <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          {error}
        </div>
      )}

      {loading ? (
        <p className="text-sm text-slate-500 py-10 text-center">Loading equipment listings...</p>
      ) : listings.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-500">
          No equipment matches your filters.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {listings.map((item) => (
            <div
              key={item.listingId}
              className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col hover:border-[#15803D]/50 transition-colors"
            >
              <div className="aspect-[16/10] bg-slate-100 border-b border-slate-200 overflow-hidden">
                <ImageWithFallback
                  src={item.images?.[0] || '/images/equipment_tractor.jpg'}
                  alt={item.equipmentName}
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="p-5 flex-1 flex flex-col">
                <div className="text-xs text-slate-500 mb-1 capitalize">
                  {item.category} · {item.brand} · {item.manufacturingYear}
                </div>
                <h3 className="font-display font-semibold text-base text-slate-900 mb-1.5">
                  {item.equipmentName}
                </h3>
                <div className="flex items-center gap-1 text-xs text-slate-500 mb-4">
                  <MapPin className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">
                    {item.location.village}, {item.location.district}, {item.location.state}
                  </span>
                </div>
                <div className="mt-auto pt-3 border-t border-slate-100 flex items-center justify-between">
                  <div>
                    <span className="font-mono tabular-nums font-bold text-lg text-[#15803D]">
                      {formatINR(item.pricing.rate, { whole: true })}
                    </span>
                    <span className="text-xs text-slate-500">/{item.pricing.unit}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setSelected(item);
                      setBookingErr('');
                      setBookingMsg('');
                      setShowReport(false);
                    }}
                    className="px-3.5 py-1.5 rounded-lg bg-[#15803D] hover:bg-[#16A34A] text-white text-xs font-semibold"
                  >
                    View &amp; Book
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {selected && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50">
          <div className="bg-white border border-slate-200 rounded-xl max-w-2xl w-full max-h-[88vh] overflow-y-auto p-6">
            <div className="flex items-start justify-between gap-4 mb-4">
              <div>
                <div className="text-xs text-slate-500 capitalize">
                  {selected.category} · {selected.brand} {selected.model} · Condition: {selected.condition}
                </div>
                <h3 className="font-display text-xl font-bold text-slate-900">
                  {selected.equipmentName}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="p-1.5 text-slate-400 hover:text-slate-700"
                aria-label="Close"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="aspect-[16/9] rounded-lg overflow-hidden bg-slate-100 border border-slate-200 mb-4">
              <ImageWithFallback
                src={selected.images?.[0] || '/images/equipment_tractor.jpg'}
                alt={selected.equipmentName}
                className="w-full h-full object-cover"
              />
            </div>

            <p className="text-sm text-slate-700 mb-4">{selected.description}</p>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs mb-5">
              <div className="p-3 rounded-lg bg-[#F8FAFC] border border-slate-200">
                <div className="text-slate-500">Rate</div>
                <div className="font-mono tabular-nums font-bold text-slate-900 mt-0.5">
                  {formatINR(selected.pricing.rate, { whole: true })}/{selected.pricing.unit}
                </div>
              </div>
              <div className="p-3 rounded-lg bg-[#F8FAFC] border border-slate-200">
                <div className="text-slate-500">Deposit</div>
                <div className="font-mono tabular-nums font-bold text-slate-900 mt-0.5">
                  {formatINR(selected.pricing.securityDeposit, { whole: true })}
                </div>
              </div>
              <div className="p-3 rounded-lg bg-[#F8FAFC] border border-slate-200">
                <div className="text-slate-500">Owner</div>
                <div className="font-semibold text-slate-900 mt-0.5 truncate">
                  {selected.ownerName}
                </div>
              </div>
              <div className="p-3 rounded-lg bg-[#F8FAFC] border border-slate-200">
                <div className="text-slate-500">Contact</div>
                <div className="font-mono tabular-nums text-slate-900 mt-0.5 truncate">
                  {selected.ownerPhone}
                </div>
              </div>
            </div>

            {bookingMsg && (
              <div className="mb-4 p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-[#15803D] text-xs flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                {bookingMsg}
              </div>
            )}
            {bookingErr && (
              <div className="mb-4 p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                {bookingErr}
              </div>
            )}

            {user?.uid !== selected.ownerId ? (
              <form onSubmit={handleBook} className="space-y-3 border-t border-slate-200 pt-4">
                <h4 className="font-semibold text-sm text-slate-900">Request Booking</h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs text-slate-600 mb-1">Start Date</label>
                    <input
                      type="date"
                      required
                      min={today}
                      value={startDate}
                      onChange={(e) => setStartDate(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-600 mb-1">End Date</label>
                    <input
                      type="date"
                      required
                      min={startDate || today}
                      value={endDate}
                      onChange={(e) => setEndDate(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                    />
                  </div>
                </div>
                <textarea
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  rows={2}
                  placeholder="Optional: delivery instructions or crop work notes..."
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                />
                {estimate && (
                  <div className="flex items-center justify-between text-xs bg-[#F8FAFC] border border-slate-200 rounded-lg px-3 py-2">
                    <span className="text-slate-600">
                      Estimated rental ({estimate.units} {estimate.unitLabel})
                    </span>
                    <span className="font-mono tabular-nums font-bold text-slate-900">
                      {formatINR(estimate.total, { whole: true })}
                    </span>
                  </div>
                )}
                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => setShowReport((v) => !v)}
                    className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-red-600"
                  >
                    <Flag className="w-3.5 h-3.5" />
                    Report Listing
                  </button>
                  <button
                    type="submit"
                    disabled={bookingSaving}
                    className="px-5 py-2 rounded-lg bg-[#15803D] hover:bg-[#16A34A] disabled:opacity-60 text-white text-sm font-semibold"
                  >
                    {bookingSaving ? 'Submitting...' : 'Send Booking Request'}
                  </button>
                </div>
              </form>
            ) : (
              <p className="text-xs text-slate-500 pt-3 border-t border-slate-200">
                This is your equipment listing. Manage incoming bookings in My Rentals.
              </p>
            )}

            {showReport && isAuthenticated && (
              <form
                onSubmit={handleReport}
                className="mt-4 p-4 rounded-lg bg-red-50/50 border border-red-200 space-y-2.5"
              >
                <div className="text-xs font-semibold text-red-900">Report this listing</div>
                <select
                  value={reportReason}
                  onChange={(e) => setReportReason(e.target.value)}
                  className="w-full px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs"
                >
                  <option>Misleading details or pricing</option>
                  <option>Unavailable / duplicate listing</option>
                  <option>Suspected fraud</option>
                  <option>Inappropriate content</option>
                </select>
                <input
                  type="text"
                  value={reportDetails}
                  onChange={(e) => setReportDetails(e.target.value)}
                  placeholder="Additional details (optional)"
                  className="w-full px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs"
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowReport(false)}
                    className="px-3 py-1 text-xs text-slate-600"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-3 py-1 rounded-lg bg-red-600 text-white text-xs font-medium"
                  >
                    Submit Report
                  </button>
                </div>
              </form>
            )}

            <p className="mt-4 text-[11px] text-slate-500">
              Disclaimer: AgriVistara connects equipment owners and renters directly. Verify
              machine condition, fuel terms, and deposit receipts before handing over payment.
            </p>
          </div>
        </div>
      )}
    </div>
  );
};
