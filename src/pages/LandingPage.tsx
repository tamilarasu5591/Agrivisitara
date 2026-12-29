import React from 'react';
import { Link } from 'react-router-dom';
import {
  Sprout,
  Leaf,
  CloudSun,
  TrendingUp,
  MessageSquare,
  Landmark,
  Tractor,
  ArrowRight,
  FileSpreadsheet,
  PhoneCall,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { ImageWithFallback } from '../components/ImageWithFallback';

const FEATURES = [
  {
    icon: Leaf,
    title: 'Plant Disease Detection',
    description:
      'Upload or photograph a leaf to receive structured disease identification, confidence scoring, organic and chemical treatment advice, and printable reports.',
    to: '/disease',
  },
  {
    icon: CloudSun,
    title: 'Live Weather Advisories',
    description:
      'Real-time Open-Meteo forecasts with 24-hour temperature and rainfall charts, 7-day outlooks, and actionable field advisories.',
    to: '/weather',
  },
  {
    icon: TrendingUp,
    title: 'Market Intelligence (INR)',
    description:
      'Track Indian mandi prices in INR with per-quintal and per-kg toggles, multi-market trends, source labels, and CSV exports.',
    to: '/market',
  },
  {
    icon: MessageSquare,
    title: 'AI Crop Advisor',
    description:
      'Context-aware agricultural chat grounded in Indian farming knowledge, your profile crops, cached weather, and market prices.',
    to: '/chat',
  },
  {
    icon: Landmark,
    title: 'Government Schemes',
    description:
      'Discover Central and State farmer subsidies tailored to your location, landholding, and crops with verified checklists and official links.',
    to: '/schemes',
  },
  {
    icon: Tractor,
    title: 'Equipment Rentals',
    description:
      'Rent tractors, harvesters, and implements from nearby farmers with automatic date conflict prevention and clear INR pricing.',
    to: '/rentals',
  },
];

export const LandingPage: React.FC = () => {
  const { isAuthenticated } = useAuth();

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-900">
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-sm border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <Link to="/" className="flex items-center gap-2.5 shrink-0">
            <div className="w-8 h-8 rounded-lg bg-[#15803D] flex items-center justify-center">
              <Sprout className="w-5 h-5 text-white" strokeWidth={2} />
            </div>
            <span className="font-display font-bold text-lg tracking-tight text-slate-900">
              AgriVistara
            </span>
          </Link>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
            <Link to="/market" className="hover:text-[#15803D] transition-colors whitespace-nowrap">
              Market Prices
            </Link>
            <Link to="/weather" className="hover:text-[#15803D] transition-colors whitespace-nowrap">
              Weather
            </Link>
            <Link to="/schemes" className="hover:text-[#15803D] transition-colors whitespace-nowrap">
              Schemes
            </Link>
            <Link to="/rentals" className="hover:text-[#15803D] transition-colors whitespace-nowrap">
              Rentals
            </Link>
            <Link to="/support" className="hover:text-[#15803D] transition-colors whitespace-nowrap">
              Support
            </Link>
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <Link
              to={isAuthenticated ? '/dashboard' : '/login'}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#15803D] hover:bg-[#16A34A] text-white text-sm font-medium transition-colors whitespace-nowrap"
            >
              {isAuthenticated ? 'Open Dashboard' : 'Get Started'}
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      </header>

      <section className="relative bg-[#0F1F18] text-white overflow-hidden">
        <div className="absolute inset-0">
          <ImageWithFallback
            src="/images/hero_farmland_india.jpg"
            alt="Lush Indian agricultural farmland at sunrise"
            className="w-full h-full object-cover opacity-35"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#0F1F18] via-[#0F1F18]/85 to-[#0F1F18]/40" />
        </div>

        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20 sm:py-28">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-widest text-emerald-300 mb-4">
              Smart Crop Advisory &amp; Market Linkage
            </p>
            <h1 className="font-display text-4xl sm:text-5xl font-bold tracking-tight leading-[1.12] mb-5">
              Practical intelligence for every acre across India
            </h1>
            <p className="text-base sm:text-lg text-emerald-50/85 leading-relaxed mb-8">
              Detect leaf diseases early, track live Open-Meteo farm weather, compare Indian mandi
              prices in INR, discover verified government schemes, and rent local equipment from
              one unified workspace.
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <Link
                to={isAuthenticated ? '/dashboard' : '/login'}
                className="inline-flex items-center gap-2 px-5 py-3 rounded-lg bg-[#15803D] hover:bg-[#16A34A] text-white text-sm font-semibold transition-colors"
              >
                {isAuthenticated ? 'Go to Dashboard' : 'Start as a Farmer'}
                <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                to="/market"
                className="inline-flex items-center gap-2 px-5 py-3 rounded-lg bg-white/10 hover:bg-white/20 text-white border border-white/20 text-sm font-medium transition-colors"
              >
                Explore Market Prices
              </Link>
            </div>
          </div>
        </div>
      </section>

      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 sm:py-20">
        <div className="max-w-2xl mb-10">
          <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 mb-3">
            Everything built around daily farm decisions
          </h2>
          <p className="text-slate-600 text-sm sm:text-base">
            Six connected modules backed by local Excel and CSV storage so administrators can
            inspect, export, and back up every record directly.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {FEATURES.map((feat) => {
            const Icon = feat.icon;
            return (
              <Link
                key={feat.title}
                to={feat.to}
                className="group bg-white border border-slate-200 rounded-xl p-6 hover:border-[#15803D]/50 transition-colors flex flex-col"
              >
                <div className="w-10 h-10 rounded-lg bg-emerald-50 text-[#15803D] flex items-center justify-center mb-4">
                  <Icon className="w-5 h-5" strokeWidth={1.75} />
                </div>
                <h3 className="font-display font-semibold text-base text-slate-900 mb-2 group-hover:text-[#15803D] transition-colors">
                  {feat.title}
                </h3>
                <p className="text-sm text-slate-600 leading-relaxed flex-1">
                  {feat.description}
                </p>
                <div className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-[#15803D]">
                  Open module
                  <ArrowRight className="w-3.5 h-3.5" />
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      <section className="bg-white border-y border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 grid grid-cols-1 lg:grid-cols-2 gap-10 items-center">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-[#15803D] mb-2">
              Transparent INR Market &amp; Storage
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 mb-4">
              Every price in Indian Rupees, every record stored in Excel &amp; CSV
            </h2>
            <p className="text-sm sm:text-base text-slate-600 leading-relaxed mb-6">
              AgriVistara displays transparent source labels distinguishing official API feeds,
              administrator mandi entries, and sample historical datasets. All platform tables
              automatically synchronize to CSV files and a multi-sheet Excel workbook.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
              <div className="p-4 rounded-lg bg-[#F8FAFC] border border-slate-200">
                <div className="flex items-center gap-2 font-semibold text-slate-900 mb-1">
                  <FileSpreadsheet className="w-4 h-4 text-[#15803D]" />
                  Multi-sheet Workbook
                </div>
                <p className="text-slate-600 text-xs">
                  Download any individual table as CSV or export the full workbook directly from the
                  Admin Console.
                </p>
              </div>
              <div className="p-4 rounded-lg bg-[#F8FAFC] border border-slate-200">
                <div className="flex items-center gap-2 font-semibold text-slate-900 mb-1">
                  <PhoneCall className="w-4 h-4 text-[#15803D]" />
                  Dedicated Support
                </div>
                <p className="text-slate-600 text-xs">
                  Direct helpline and email support for farmers and regional operators across India.
                </p>
              </div>
            </div>
          </div>

          <div className="aspect-[4/3] rounded-xl overflow-hidden border border-slate-200 bg-slate-100">
            <ImageWithFallback
              src="/images/crops_fresh_market.jpg"
              alt="Fresh Indian market vegetables and produce"
              className="w-full h-full object-cover"
            />
          </div>
        </div>
      </section>

      <footer className="bg-[#0F1F18] text-emerald-100/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
          <div>
            <div className="flex items-center gap-2 text-white font-display font-bold text-base mb-1">
              <Sprout className="w-5 h-5 text-emerald-400" />
              AgriVistara
            </div>
            <p className="text-xs text-emerald-200/60">
              Helpline: +91 90252 92383 · tamilarasu050321@gmail.com
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-5 text-xs font-medium">
            <Link to="/market" className="hover:text-white transition-colors">
              Market
            </Link>
            <Link to="/schemes" className="hover:text-white transition-colors">
              Schemes
            </Link>
            <Link to="/rentals" className="hover:text-white transition-colors">
              Rentals
            </Link>
            <Link to="/support" className="hover:text-white transition-colors">
              Support
            </Link>
            <Link to="/login" className="hover:text-white transition-colors">
              Sign In
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
};
