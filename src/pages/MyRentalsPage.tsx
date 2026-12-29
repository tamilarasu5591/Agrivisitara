import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus, Trash2, AlertCircle } from 'lucide-react';
import { apiFetch } from '../utils/api';
import { formatINR } from '../utils/currency';

export const MyRentalsPage: React.FC = () => {
  const [tab, setTab] = useState<'listings' | 'bookings' | 'incoming'>('bookings');
  const [listings, setListings] = useState<any[]>([]);
  const [myRequests, setMyRequests] = useState<any[]>([]);
  const [incoming, setIncoming] = useState<any[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [lRes, bRes] = await Promise.all([
        apiFetch<{ items: any[] }>('/api/rentals/my-listings'),
        apiFetch<{ myRequests: any[]; incomingRequests: any[] }>('/api/rentals/my-bookings'),
      ]);
      setListings(lRes.items || []);
      setMyRequests(bRes.myRequests || []);
      setIncoming(bRes.incomingRequests || []);
    } catch (err: any) {
      setError(err?.message || 'Unable to load your rentals.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const updateStatus = async (bookingId: string, status: string) => {
    setError('');
    try {
      await apiFetch(`/api/rentals/bookings/${bookingId}/status`, {
        method: 'PUT',
        body: JSON.stringify({ status }),
      });
      loadAll();
    } catch (err: any) {
      setError(err?.message || 'Could not update booking status.');
    }
  };

  const deleteListing = async (listingId: string) => {
    setError('');
    try {
      await apiFetch(`/api/rentals/${listingId}`, { method: 'DELETE' });
      loadAll();
    } catch (err: any) {
      setError(err?.message || 'Could not remove listing.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold text-slate-900">My Listings &amp; Bookings</h2>
          <p className="text-sm text-slate-600 mt-0.5">
            Track your rental requests, approve incoming bookings, or manage listed equipment.
          </p>
        </div>
        <Link
          to="/rentals/list"
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#15803D] hover:bg-[#16A34A] text-white text-xs font-semibold whitespace-nowrap"
        >
          <Plus className="w-3.5 h-3.5" />
          List Equipment
        </Link>
      </div>

      <div className="flex border-b border-slate-200 gap-6 text-sm font-medium">
        {[
          { key: 'bookings', label: `My Bookings (${myRequests.length})` },
          { key: 'incoming', label: `Incoming Requests (${incoming.length})` },
          { key: 'listings', label: `My Listings (${listings.length})` },
        ].map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setTab(t.key as any)}
            className={`pb-2.5 border-b-2 transition-colors whitespace-nowrap ${
              tab === t.key
                ? 'border-[#15803D] text-[#15803D]'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {error && (
        <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          {error}
        </div>
      )}

      <div className="bg-white border border-slate-200 rounded-xl p-6">
        {loading ? (
          <p className="text-sm text-slate-500 py-6 text-center">Loading...</p>
        ) : tab === 'listings' ? (
          listings.length === 0 ? (
            <p className="text-sm text-slate-500 py-6 text-center">
              You have not listed any equipment yet.
            </p>
          ) : (
            <div className="divide-y divide-slate-100">
              {listings.map((item) => (
                <div key={item.listingId} className="py-4 flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <div className="font-semibold text-sm text-slate-900">{item.equipmentName}</div>
                    <div className="text-xs text-slate-500">
                      {item.brand} · {formatINR(item.pricing?.rate, { whole: true })}/{item.pricing?.unit} · Status: {item.approvalStatus}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => deleteListing(item.listingId)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-red-200 text-red-600 hover:bg-red-50 text-xs font-medium"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Delete
                  </button>
                </div>
              ))}
            </div>
          )
        ) : tab === 'bookings' ? (
          myRequests.length === 0 ? (
            <p className="text-sm text-slate-500 py-6 text-center">No booking requests yet.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {myRequests.map((b) => (
                <div key={b.bookingId} className="py-4 flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <div className="font-semibold text-sm text-slate-900">{b.equipmentName}</div>
                    <div className="text-xs text-slate-500">
                      {b.startDate} to {b.endDate} · Owner: {b.ownerName} · Total:{' '}
                      <span className="font-mono tabular-nums font-semibold text-slate-800">
                        {formatINR(b.estimatedTotal, { whole: true })}
                      </span>{' '}
                      · Status: <span className="uppercase font-semibold">{b.status}</span>
                    </div>
                  </div>
                  {['pending', 'accepted'].includes(b.status) && (
                    <button
                      type="button"
                      onClick={() => updateStatus(b.bookingId, 'cancelled')}
                      className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      Cancel
                    </button>
                  )}
                </div>
              ))}
            </div>
          )
        ) : incoming.length === 0 ? (
          <p className="text-sm text-slate-500 py-6 text-center">No incoming requests yet.</p>
        ) : (
          <div className="divide-y divide-slate-100">
            {incoming.map((b) => (
              <div key={b.bookingId} className="py-4 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <div className="font-semibold text-sm text-slate-900">{b.equipmentName}</div>
                  <div className="text-xs text-slate-500">
                    Renter: {b.renterName} ({b.renterPhone}) · {b.startDate} to {b.endDate} ·{' '}
                    <span className="font-mono tabular-nums font-semibold text-slate-800">
                      {formatINR(b.estimatedTotal, { whole: true })}
                    </span>{' '}
                    · Status: <span className="uppercase font-semibold">{b.status}</span>
                  </div>
                </div>
                {b.status === 'pending' && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => updateStatus(b.bookingId, 'accepted')}
                      className="px-3 py-1.5 rounded-lg bg-[#15803D] text-white text-xs font-semibold hover:bg-[#16A34A]"
                    >
                      Accept
                    </button>
                    <button
                      type="button"
                      onClick={() => updateStatus(b.bookingId, 'rejected')}
                      className="px-3 py-1.5 rounded-lg border border-red-200 text-red-600 text-xs font-semibold hover:bg-red-50"
                    >
                      Reject
                    </button>
                  </div>
                )}
                {b.status === 'accepted' && (
                  <button
                    type="button"
                    onClick={() => updateStatus(b.bookingId, 'completed')}
                    className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    Mark Completed
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
