import React from 'react';
import { Phone, Mail, FileSpreadsheet, HelpCircle } from 'lucide-react';

const FAQS = [
  {
    q: 'How is my farm data stored?',
    a: 'All AgriVistara data—farmer profiles, market prices, leaf scan history, chat history, government schemes, and equipment rentals—is stored in structured CSV files and synchronized to a multi-sheet Excel workbook (agrivistara_db.xlsx) on the server. Administrators can preview and export files from the Admin Storage Manager.',
  },
  {
    q: 'How do I interpret market price source labels?',
    a: 'Every mandi price row displays its origin: official_api (synced from data.gov.in AGMARKNET when configured), manual_entry (added by an administrator), or demo (seeded historical reference prices converted to INR).',
  },
  {
    q: 'Why does Plant Disease Detection or AI Chat require configuration?',
    a: 'Both modules call OpenAI or Gemini securely from the server using OPENAI_API_KEY or GEMINI_API_KEY in Settings > Secrets. If neither key is configured, the app displays a clear notice instead of returning synthetic results.',
  },
  {
    q: 'How are equipment rental double bookings prevented?',
    a: 'When an owner accepts a booking request, the server marks those dates as blocked and checks for overlapping accepted or confirmed reservations inside the booking flow before confirming.',
  },
];

export const SupportPage: React.FC = () => {
  return (
    <div className="max-w-4xl space-y-6">
      <div>
        <h2 className="font-display text-xl font-bold text-slate-900">Support &amp; Help Center</h2>
        <p className="text-sm text-slate-600 mt-1">
          Reach our support team for account assistance, market data corrections, or rental
          disputes.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-6">
          <div className="w-10 h-10 rounded-lg bg-emerald-50 text-[#15803D] flex items-center justify-center mb-3">
            <Phone className="w-5 h-5" />
          </div>
          <h3 className="font-display font-semibold text-base text-slate-900 mb-1">
            Farmer Helpline
          </h3>
          <p className="text-xs text-slate-600 mb-3">Monday to Saturday, 8:00 AM – 7:00 PM IST</p>
          <a
            href="tel:+919025292383"
            className="font-mono tabular-nums text-base font-bold text-[#15803D] hover:underline"
          >
            +91 90252 92383
          </a>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-6">
          <div className="w-10 h-10 rounded-lg bg-emerald-50 text-[#15803D] flex items-center justify-center mb-3">
            <Mail className="w-5 h-5" />
          </div>
          <h3 className="font-display font-semibold text-base text-slate-900 mb-1">
            Email Support
          </h3>
          <p className="text-xs text-slate-600 mb-3">
            Send screenshots, scheme updates, or mandi correction requests
          </p>
          <a
            href="mailto:tamilarasu050321@gmail.com"
            className="text-sm font-semibold text-[#15803D] hover:underline break-all"
          >
            tamilarasu050321@gmail.com
          </a>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex items-center gap-2 mb-4">
          <HelpCircle className="w-4 h-4 text-[#15803D]" />
          <h3 className="font-display font-semibold text-base text-slate-900">
            Frequently Asked Questions
          </h3>
        </div>
        <div className="divide-y divide-slate-200">
          {FAQS.map((item, idx) => (
            <div key={idx} className="py-4 first:pt-0 last:pb-0">
              <h4 className="text-sm font-semibold text-slate-900 mb-1">{item.q}</h4>
              <p className="text-sm text-slate-600 leading-relaxed">{item.a}</p>
            </div>
          ))}
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-6 flex items-start gap-4">
        <div className="w-10 h-10 rounded-lg bg-emerald-50 text-[#15803D] flex items-center justify-center shrink-0">
          <FileSpreadsheet className="w-5 h-5" />
        </div>
        <div>
          <h3 className="font-display font-semibold text-sm text-slate-900 mb-1">
            Excel &amp; CSV Storage Architecture
          </h3>
          <p className="text-xs text-slate-600 leading-relaxed">
            No cloud database is required. Every table is stored locally as a UTF-8 CSV file and
            mirrored into a unified multi-sheet <span className="font-mono">agrivistara_db.xlsx</span>{' '}
            workbook accessible exclusively to signed-in administrators.
          </p>
        </div>
      </div>
    </div>
  );
};
