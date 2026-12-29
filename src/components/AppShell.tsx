import React, { useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Leaf,
  CloudSun,
  TrendingUp,
  MessageSquare,
  Landmark,
  Tractor,
  User,
  HelpCircle,
  ShieldCheck,
  Database,
  LogOut,
  Menu,
  X,
  Sprout,
  ClipboardList,
  KeyRound,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';

interface NavItem {
  label: string;
  to: string;
  icon: React.FC<{ className?: string; strokeWidth?: number }>;
}

const FARMER_NAV: NavItem[] = [
  { label: 'Dashboard', to: '/dashboard', icon: LayoutDashboard },
  { label: 'Disease Scan', to: '/disease', icon: Leaf },
  { label: 'Weather', to: '/weather', icon: CloudSun },
  { label: 'Market Prices', to: '/market', icon: TrendingUp },
  { label: 'AI Advisor', to: '/chat', icon: MessageSquare },
  { label: 'Govt Schemes', to: '/schemes', icon: Landmark },
  { label: 'Equipment Rentals', to: '/rentals', icon: Tractor },
  { label: 'My Rentals', to: '/rentals/my', icon: ClipboardList },
];

const ADMIN_NAV: NavItem[] = [
  { label: 'Admin Overview', to: '/admin', icon: ShieldCheck },
  { label: 'Market Manager', to: '/admin/market', icon: TrendingUp },
  { label: 'Schemes Manager', to: '/admin/schemes', icon: Landmark },
  { label: 'Rental Moderation', to: '/admin/rentals', icon: Tractor },
  { label: 'Excel & CSV Storage', to: '/admin/storage', icon: Database },
  { label: 'Accounts & Passwords', to: '/admin/users', icon: KeyRound },
];

const UTILITY_NAV: NavItem[] = [
  { label: 'My Profile', to: '/profile', icon: User },
  { label: 'Support', to: '/support', icon: HelpCircle },
];

const PAGE_TITLES: Record<string, string> = {
  '/dashboard': 'Dashboard',
  '/disease': 'Plant Disease Detection',
  '/weather': 'Live Weather Forecast',
  '/market': 'Market Intelligence',
  '/chat': 'AI Crop Advisor',
  '/schemes': 'Government Schemes',
  '/rentals': 'Equipment & Vehicle Rentals',
  '/rentals/list': 'List Equipment for Rent',
  '/rentals/my': 'My Listings & Bookings',
  '/profile': 'Farmer Profile',
  '/profile-completion': 'Complete Your Profile',
  '/support': 'Support & Help Center',
  '/admin': 'Admin Overview',
  '/admin/market': 'Admin · Market Management',
  '/admin/schemes': 'Admin · Schemes Management',
  '/admin/rentals': 'Admin · Rental Moderation',
  '/admin/storage': 'Admin · Excel & CSV Storage',
  '/admin/users': 'Admin · Accounts & Passwords',
};

export const AppShell: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, isAdmin, isAuthenticated, logout } = useAuth();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();

  const currentTitle = PAGE_TITLES[location.pathname] || 'AgriVistara';

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const renderNavSection = (title: string | null, items: NavItem[], endExact = false) => (
    <div className="mb-5">
      {title && (
        <div className="px-3 mb-2 text-[11px] font-semibold tracking-wider uppercase text-emerald-200/50">
          {title}
        </div>
      )}
      <nav className="space-y-0.5">
        {items.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={endExact && item.to === '/admin'}
              onClick={() => setDrawerOpen(false)}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                  isActive
                    ? 'bg-[#15803D] text-white'
                    : 'text-emerald-100/80 hover:bg-[#172E24] hover:text-white'
                }`
              }
            >
              <Icon className="w-4 h-4 shrink-0" strokeWidth={1.75} />
              <span>{item.label}</span>
            </NavLink>
          );
        })}
      </nav>
    </div>
  );

  const sidebarContent = (
    <div className="flex flex-col h-full bg-[#0F1F18] text-white">
      <div className="h-16 px-4 flex items-center justify-between border-b border-[#1E3A2D] shrink-0">
        <Link to="/" className="flex items-center gap-2.5 group">
          <div className="w-8 h-8 rounded-lg bg-[#15803D] flex items-center justify-center shrink-0">
            <Sprout className="w-5 h-5 text-white" strokeWidth={2} />
          </div>
          <div className="leading-tight">
            <div className="font-display font-bold text-base tracking-tight text-white">
              AgriVistara
            </div>
            <div className="text-[11px] text-emerald-200/60">Smart Crop Platform</div>
          </div>
        </Link>
        <button
          type="button"
          onClick={() => setDrawerOpen(false)}
          className="lg:hidden p-1.5 text-emerald-200/70 hover:text-white"
          aria-label="Close navigation menu"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-3 py-4 no-scrollbar">
        {renderNavSection('Platform', FARMER_NAV)}
        {isAdmin && renderNavSection('Administration', ADMIN_NAV, true)}
        {renderNavSection('Account', UTILITY_NAV)}
      </div>

      <div className="p-3 border-t border-[#1E3A2D] shrink-0">
        {isAuthenticated && user ? (
          <div className="flex items-center justify-between gap-2 px-2 py-2 rounded-lg bg-[#172E24]/70">
            <div className="min-w-0">
              <div className="text-sm font-medium text-white truncate">{user.name}</div>
              <div className="text-xs text-emerald-200/60 truncate">
                {user.role === 'admin' ? 'Administrator' : user.district || user.state || 'Farmer'}
              </div>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              title="Sign Out"
              aria-label="Sign Out"
              className="p-1.5 rounded-md text-emerald-200/70 hover:text-white hover:bg-[#1E3A2D] transition-colors shrink-0"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        ) : (
          <Link
            to="/login"
            className="flex items-center justify-center w-full py-2 rounded-lg bg-[#15803D] hover:bg-[#16A34A] text-white text-sm font-medium transition-colors"
          >
            Sign In / Register
          </Link>
        )}
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#F8FAFC] text-slate-900">
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 z-30 no-print">
        {sidebarContent}
      </aside>

      {drawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden no-print">
          <div
            className="fixed inset-0 bg-slate-900/50 backdrop-blur-[1px]"
            onClick={() => setDrawerOpen(false)}
          />
          <aside className="fixed inset-y-0 left-0 w-64 z-10">{sidebarContent}</aside>
        </div>
      )}

      <div className="flex-1 flex flex-col lg:pl-64 min-w-0">
        <header className="sticky top-0 z-20 h-16 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-4 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="lg:hidden p-2 -ml-2 rounded-lg text-slate-600 hover:bg-slate-100"
              aria-label="Open navigation menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <h1 className="font-display font-semibold text-base sm:text-lg text-slate-900 truncate">
              {currentTitle}
            </h1>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {isAuthenticated && user && (
              <>
                <span className="hidden sm:inline text-xs text-slate-500 whitespace-nowrap">
                  {user.email}
                </span>
                <Link
                  to="/profile"
                  className="text-xs font-medium text-[#15803D] hover:text-[#16A34A] whitespace-nowrap"
                >
                  Profile
                </Link>
              </>
            )}
            {!isAuthenticated && (
              <Link
                to="/login"
                className="px-3.5 py-1.5 rounded-lg bg-[#15803D] text-white text-sm font-medium hover:bg-[#16A34A] transition-colors whitespace-nowrap"
              >
                Sign In
              </Link>
            )}
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto min-w-0">
          {children}
        </main>
      </div>
    </div>
  );
};
