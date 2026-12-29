import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, Sprout, ShieldCheck, ArrowLeft, AlertCircle } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { apiFetch } from '../utils/api';
import { SUPPORTED_LANGUAGES } from '../utils/indiaData';
import { ImageWithFallback } from '../components/ImageWithFallback';

type AuthMode = 'login' | 'register' | 'admin' | 'claim';

interface AdminStatus {
  envConfigured: boolean;
  adminExists: boolean;
  needsSetup: boolean;
}

export const AuthPage: React.FC = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const { login, register, adminLogin, adminClaim } = useAuth();
  const state = (location.state as { from?: string; admin?: boolean } | null) || null;

  const [mode, setMode] = useState<AuthMode>(state?.admin ? 'admin' : 'login');
  const [adminStatus, setAdminStatus] = useState<AdminStatus | null>(null);
  const [showPass, setShowPass] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  // Form states
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [preferredLanguage, setPreferredLanguage] = useState('English');

  useEffect(() => {
    apiFetch<AdminStatus>('/api/auth/admin-status')
      .then((res) => setAdminStatus(res))
      .catch(() => setAdminStatus(null));
  }, []);

  const redirectAfter = state?.from && state.from !== '/login' ? state.from : '/dashboard';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      if (mode === 'login') {
        const res = await login(identifier.trim(), password);
        if (res.user.role === 'admin') {
          navigate('/admin');
        } else if (res.isNewUser && !res.user.profileComplete) {
          navigate('/profile-completion');
        } else {
          navigate(redirectAfter);
        }
      } else if (mode === 'register') {
        await register({
          name: name.trim(),
          email: email.trim(),
          phone: phone.trim(),
          password,
          preferredLanguage,
        });
        navigate('/profile-completion');
      } else if (mode === 'admin') {
        await adminLogin(email.trim(), password);
        navigate('/admin');
      } else if (mode === 'claim') {
        await adminClaim({
          name: name.trim() || 'AgriVistara Admin',
          email: email.trim(),
          password,
        });
        navigate('/admin');
      }
    } catch (err: any) {
      setError(err?.message || 'Authentication failed. Please check your details.');
    } finally {
      setSubmitting(false);
    }
  };

  const switchMode = (next: AuthMode) => {
    setError('');
    setPassword('');
    setMode(next);
  };

  return (
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-2 bg-[#F8FAFC]">
      <div className="hidden lg:flex relative bg-[#0F1F18] text-white flex-col justify-between p-12 overflow-hidden">
        <div className="absolute inset-0">
          <ImageWithFallback
            src="/images/hero_farmland_india.jpg"
            alt="Agricultural fields in India"
            className="w-full h-full object-cover opacity-35"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#0F1F18] via-[#0F1F18]/65 to-[#0F1F18]/50" />
        </div>

        <div className="relative z-10">
          <Link to="/" className="inline-flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-[#15803D] flex items-center justify-center">
              <Sprout className="w-5 h-5 text-white" />
            </div>
            <span className="font-display font-bold text-xl tracking-tight">AgriVistara</span>
          </Link>
        </div>

        <div className="relative z-10 max-w-md">
          <h2 className="font-display text-3xl font-bold leading-tight mb-4">
            Smart advisory, live mandi rates, and farm rentals in one place
          </h2>
          <p className="text-sm text-emerald-100/80 leading-relaxed">
            Your account and platform data are stored securely in local CSV and multi-sheet Excel
            files. Sessions are kept in memory for stronger browser safety.
          </p>
        </div>

        <div className="relative z-10 text-xs text-emerald-200/60">
          Need assistance? +91 90252 92383 · tamilarasu050321@gmail.com
        </div>
      </div>

      <div className="flex flex-col justify-center px-6 py-10 sm:px-12 lg:px-16">
        <div className="w-full max-w-md mx-auto">
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900 mb-6"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to Home
          </Link>

          <div className="mb-6">
            <h1 className="font-display text-2xl font-bold text-slate-900 tracking-tight">
              {mode === 'login' && 'Farmer Sign In'}
              {mode === 'register' && 'Create Farmer Account'}
              {mode === 'admin' && 'Administrator Sign In'}
              {mode === 'claim' && 'First-Run Admin Setup'}
            </h1>
            <p className="text-sm text-slate-600 mt-1">
              {mode === 'login' && 'Sign in with your registered email or 10-digit mobile number.'}
              {mode === 'register' && 'Set up your AgriVistara account to unlock personalized advisories.'}
              {mode === 'admin' && 'Manage market prices, government schemes, rentals, and Excel/CSV storage.'}
              {mode === 'claim' && 'No administrator exists yet. Create the first admin account to lock setup.'}
            </p>
          </div>

          <div className="flex border-b border-slate-200 mb-6 gap-4 text-sm font-medium">
            <button
              type="button"
              onClick={() => switchMode('login')}
              className={`pb-2.5 border-b-2 transition-colors whitespace-nowrap ${
                mode === 'login'
                  ? 'border-[#15803D] text-[#15803D]'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => switchMode('register')}
              className={`pb-2.5 border-b-2 transition-colors whitespace-nowrap ${
                mode === 'register'
                  ? 'border-[#15803D] text-[#15803D]'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              Register
            </button>
            <button
              type="button"
              onClick={() => switchMode(adminStatus?.needsSetup ? 'claim' : 'admin')}
              className={`pb-2.5 border-b-2 transition-colors whitespace-nowrap inline-flex items-center gap-1.5 ${
                mode === 'admin' || mode === 'claim'
                  ? 'border-[#15803D] text-[#15803D]'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              {adminStatus?.needsSetup ? 'Setup Admin' : 'Admin'}
            </button>
          </div>

          {error && (
            <div className="mb-4 p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {(mode === 'register' || mode === 'claim') && (
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Full Name
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Enter your full name"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-[#15803D]/20 focus:border-[#15803D]"
                />
              </div>
            )}

            {mode === 'login' ? (
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Email or 10-Digit Mobile Number
                </label>
                <input
                  type="text"
                  required
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="farmer@example.com or 9876543210"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-[#15803D]/20 focus:border-[#15803D]"
                />
              </div>
            ) : (
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  {mode === 'admin' && adminStatus?.envConfigured
                    ? 'Email Address (optional with passcode)'
                    : 'Email Address'}
                </label>
                <input
                  type="email"
                  required={!(mode === 'admin' && adminStatus?.envConfigured)}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={
                    mode === 'admin' && adminStatus?.envConfigured
                      ? 'Optional if using ADMIN_PASSCODE only'
                      : 'name@example.com'
                  }
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-[#15803D]/20 focus:border-[#15803D]"
                />
              </div>
            )}

            {mode === 'register' && (
              <>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Mobile Number (10 digits)
                  </label>
                  <input
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value.replace(/[^0-9]/g, '').slice(0, 10))}
                    placeholder="9876543210"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 bg-white text-sm font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-[#15803D]/20 focus:border-[#15803D]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Preferred Language
                  </label>
                  <select
                    value={preferredLanguage}
                    onChange={(e) => setPreferredLanguage(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-[#15803D]/20 focus:border-[#15803D]"
                  >
                    {SUPPORTED_LANGUAGES.map((lang) => (
                      <option key={lang.code} value={lang.code}>
                        {lang.label}
                      </option>
                    ))}
                  </select>
                </div>
              </>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                {mode === 'admin' && adminStatus?.envConfigured ? 'Admin Passcode' : 'Password'}
              </label>
              <div className="relative">
                <input
                  type={showPass ? 'text' : 'password'}
                  required
                  minLength={mode === 'claim' ? 8 : mode === 'register' ? 6 : 1}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={
                    mode === 'claim'
                      ? 'Minimum 8 characters'
                      : mode === 'register'
                        ? 'Minimum 6 characters'
                        : 'Enter password'
                  }
                  className="w-full px-3.5 py-2.5 pr-10 rounded-lg border border-slate-300 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-[#15803D]/20 focus:border-[#15803D]"
                />
                <button
                  type="button"
                  onClick={() => setShowPass((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                  aria-label={showPass ? 'Hide password' : 'Show password'}
                >
                  {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 px-4 rounded-lg bg-[#15803D] hover:bg-[#16A34A] disabled:opacity-60 text-white text-sm font-semibold transition-colors"
            >
              {submitting
                ? 'Please wait...'
                : mode === 'login'
                  ? 'Sign In'
                  : mode === 'register'
                    ? 'Create Account'
                    : mode === 'claim'
                      ? 'Create First Admin Account'
                      : 'Sign In as Administrator'}
            </button>
          </form>

          {mode === 'login' && (
            <p className="mt-4 text-xs text-slate-500">
              Don&apos;t have an account yet? Switch to{' '}
              <button
                type="button"
                onClick={() => switchMode('register')}
                className="text-[#15803D] font-semibold hover:underline"
              >
                Register
              </button>
              . For administrator access, use the{' '}
              <button
                type="button"
                onClick={() => switchMode(adminStatus?.needsSetup ? 'claim' : 'admin')}
                className="text-[#15803D] font-semibold hover:underline"
              >
                Admin
              </button>{' '}
              tab.
            </p>
          )}

          {mode === 'admin' && adminStatus?.envConfigured && (
            <p className="mt-4 text-xs text-slate-500">
              Admin sign-in is configured via the server <span className="font-mono">ADMIN_PASSCODE</span>{' '}
              environment variable. Leave Email blank unless <span className="font-mono">ADMIN_EMAIL</span>{' '}
              is also set.
            </p>
          )}
        </div>
      </div>
    </div>
  );
};
