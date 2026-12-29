import React, { useCallback, useEffect, useState } from 'react';
import {
  Search,
  ExternalLink,
  CheckCircle2,
  X,
  FileText,
  Landmark,
  AlertCircle,
} from 'lucide-react';
import { apiFetch } from '../utils/api';
import { useAuth } from '../contexts/AuthContext';
import { INDIAN_STATES } from '../utils/indiaData';
import { formatDateIN } from '../utils/currency';

interface Scheme {
  schemeId: string;
  name: string;
  shortDescription: string;
  category: string;
  department: string;
  states: string[];
  description: string;
  benefits?: { financial?: string; other?: string[] };
  eligibility?: { criteria?: string[]; maxLandholding?: number };
  documents?: string[];
  applicationProcess?: string[];
  applicationUrl?: string;
  contactInfo?: { phone?: string; email?: string };
  faqs?: { question: string; answer: string }[];
  lastVerifiedAt?: string;
  deadline?: string | null;
}

export const SchemesPage: React.FC = () => {
  const { isAuthenticated } = useAuth();
  const [schemes, setSchemes] = useState<Scheme[]>([]);
  const [recommended, setRecommended] = useState<Scheme[]>([]);
  const [selected, setSelected] = useState<Scheme | null>(null);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('all');
  const [stateFilter, setStateFilter] = useState('ALL');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadSchemes = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const qs = new URLSearchParams();
      if (search.trim()) qs.set('search', search.trim());
      if (category !== 'all') qs.set('category', category);
      if (stateFilter !== 'ALL') qs.set('state', stateFilter);
      const res = await apiFetch<{ items: Scheme[] }>(`/api/schemes?${qs.toString()}`);
      setSchemes(res.items || []);
    } catch (err: any) {
      setError(err?.message || 'Unable to load government schemes.');
    } finally {
      setLoading(false);
    }
  }, [search, category, stateFilter]);

  useEffect(() => {
    loadSchemes();
  }, [loadSchemes]);

  useEffect(() => {
    if (!isAuthenticated) {
      setRecommended([]);
      return;
    }
    apiFetch<{ items: Scheme[] }>('/api/schemes/recommended')
      .then((res) => setRecommended(res.items || []))
      .catch(() => setRecommended([]));
  }, [isAuthenticated]);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-xl font-bold text-slate-900">
          Government Schemes &amp; Subsidies
        </h2>
        <p className="text-sm text-slate-600 mt-0.5">
          Verified Central and State agriculture programs with eligibility checklists and official
          application portals.
        </p>
      </div>

      {recommended.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-xl p-6">
          <div className="flex items-center gap-2 mb-4">
            <Landmark className="w-4 h-4 text-[#15803D]" />
            <h3 className="font-display font-semibold text-base text-slate-900">
              Recommended for Your Profile
            </h3>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {recommended.slice(0, 3).map((s) => (
              <button
                key={s.schemeId}
                type="button"
                onClick={() => setSelected(s)}
                className="text-left p-4 rounded-lg bg-[#F8FAFC] border border-slate-200 hover:border-[#15803D]/60 transition-colors"
              >
                <div className="text-xs font-medium text-[#15803D] mb-1">
                  {s.category === 'state' ? 'State Scheme' : 'Central Scheme'} · {s.department}
                </div>
                <div className="font-semibold text-sm text-slate-900 mb-1">{s.name}</div>
                <div className="text-xs text-slate-600 line-clamp-2">{s.shortDescription}</div>
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3 mb-6">
          <div className="md:col-span-2 relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search schemes by name or ministry..."
              className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#15803D]/20 focus:border-[#15803D]"
            />
          </div>
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
          >
            <option value="all">All Levels</option>
            <option value="central">Central Schemes</option>
            <option value="state">State Schemes</option>
          </select>
          <select
            value={stateFilter}
            onChange={(e) => setStateFilter(e.target.value)}
            className="px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
          >
            <option value="ALL">All States</option>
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

        {loading ? (
          <p className="text-sm text-slate-500 py-8 text-center">Loading schemes...</p>
        ) : schemes.length === 0 ? (
          <p className="text-sm text-slate-500 py-8 text-center">No matching schemes found.</p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {schemes.map((scheme) => (
              <div
                key={scheme.schemeId}
                className="border border-slate-200 rounded-xl p-5 flex flex-col hover:border-[#15803D]/50 transition-colors"
              >
                <div className="text-xs text-slate-500 mb-1.5">
                  <span className="font-semibold text-[#15803D]">
                    {scheme.category === 'state' ? 'State' : 'Central'}
                  </span>
                  {' · '}
                  {scheme.department}
                  {scheme.lastVerifiedAt ? ` · Verified ${formatDateIN(scheme.lastVerifiedAt)}` : ''}
                </div>
                <h4 className="font-display font-semibold text-base text-slate-900 mb-2">
                  {scheme.name}
                </h4>
                <p className="text-sm text-slate-600 leading-relaxed flex-1 mb-4">
                  {scheme.shortDescription}
                </p>
                {scheme.benefits?.financial && (
                  <div className="text-xs font-medium text-slate-800 bg-[#F8FAFC] border border-slate-200 rounded-lg px-3 py-2 mb-4">
                    Benefit: {scheme.benefits.financial}
                  </div>
                )}
                <div className="flex items-center justify-between pt-3 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setSelected(scheme)}
                    className="text-xs font-semibold text-[#15803D] hover:underline"
                  >
                    View Eligibility &amp; Steps &rarr;
                  </button>
                  {scheme.applicationUrl && (
                    <a
                      href={scheme.applicationUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900"
                    >
                      Official Portal
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {selected && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50">
          <div className="bg-white border border-slate-200 rounded-xl max-w-2xl w-full max-h-[85vh] overflow-y-auto p-6 sm:p-8">
            <div className="flex items-start justify-between gap-4 pb-4 border-b border-slate-200 mb-5">
              <div>
                <div className="text-xs font-medium text-[#15803D] mb-1">
                  {selected.category === 'state' ? 'State Scheme' : 'Central Scheme'} ·{' '}
                  {selected.department}
                </div>
                <h3 className="font-display text-xl font-bold text-slate-900">{selected.name}</h3>
              </div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="p-1.5 text-slate-400 hover:text-slate-700"
                aria-label="Close modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-5 text-sm">
              <p className="text-slate-700 leading-relaxed">{selected.description}</p>

              {selected.benefits?.financial && (
                <div className="p-4 rounded-lg bg-emerald-50 border border-emerald-200">
                  <div className="text-xs font-semibold text-[#15803D] mb-1">Financial Benefit</div>
                  <div className="text-slate-900 font-medium">{selected.benefits.financial}</div>
                </div>
              )}

              {selected.eligibility?.criteria?.length ? (
                <div>
                  <h4 className="font-semibold text-slate-900 mb-2">Eligibility Criteria</h4>
                  <ul className="space-y-1.5">
                    {selected.eligibility.criteria.map((c, idx) => (
                      <li key={idx} className="flex items-start gap-2 text-slate-700">
                        <CheckCircle2 className="w-4 h-4 text-[#15803D] shrink-0 mt-0.5" />
                        <span>{c}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}

              {selected.documents?.length ? (
                <div>
                  <h4 className="font-semibold text-slate-900 mb-2">Required Documents</h4>
                  <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {selected.documents.map((doc, idx) => (
                      <li
                        key={idx}
                        className="flex items-center gap-2 text-slate-700 bg-[#F8FAFC] border border-slate-200 rounded-lg px-3 py-2 text-xs"
                      >
                        <FileText className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span>{doc}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}

              {selected.applicationProcess?.length ? (
                <div>
                  <h4 className="font-semibold text-slate-900 mb-2">How to Apply</h4>
                  <ol className="list-decimal pl-5 space-y-1.5 text-slate-700">
                    {selected.applicationProcess.map((step, idx) => (
                      <li key={idx}>{step}</li>
                    ))}
                  </ol>
                </div>
              ) : null}

              {selected.faqs?.length ? (
                <div>
                  <h4 className="font-semibold text-slate-900 mb-2">Frequently Asked Questions</h4>
                  <div className="space-y-2.5">
                    {selected.faqs.map((faq, idx) => (
                      <div key={idx} className="p-3 rounded-lg bg-[#F8FAFC] border border-slate-200">
                        <div className="font-semibold text-slate-900 text-xs mb-1">
                          {faq.question}
                        </div>
                        <div className="text-xs text-slate-600 leading-relaxed">{faq.answer}</div>
                      </div>
                    ))}
                  </div>
                </div>
              ) : null}

              <div className="pt-4 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
                <p className="text-[11px] text-slate-500">
                  Always confirm latest deadlines and circulars on the official government website.
                </p>
                {selected.applicationUrl && (
                  <a
                    href={selected.applicationUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#15803D] hover:bg-[#16A34A] text-white text-xs font-semibold"
                  >
                    Visit Official Portal
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
