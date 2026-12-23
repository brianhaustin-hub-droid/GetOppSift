import React, { useEffect, useRef, useState } from 'react';
import {
  Bell,
  Briefcase,
  CheckSquare,
  ChevronDown,
  Clock,
  Compass,
  CreditCard,
  FileCheck2,
  FolderKanban,
  Globe,
  HelpCircle,
  LayoutDashboard,
  Lock,
  LogOut,
  Mail,
  Menu,
  Search,
  Settings,
  ShieldCheck,
  User,
  Wallet,
  X,
} from 'lucide-react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import { useContributorSession } from '../../hooks/useContributorSession';
import { ToastContainer } from '../feedback/FeedbackStates';
import { OppSiftLogo } from '../logos/OppSiftLogo';

interface BreadcrumbItem {
  label: string;
  href?: string;
}

interface ContributorShellProps {
  title: string;
  subtitle?: string;
  breadcrumbs?: BreadcrumbItem[];
  actions?: React.ReactNode;
  children: React.ReactNode;
}

const PRIMARY_NAV = [
  { label: 'Overview', to: '/contributor/dashboard', icon: LayoutDashboard },
  { label: 'My Profile', to: '/contributor/profile', icon: User },
  { label: 'Verification', to: '/contributor/verification', icon: ShieldCheck },
  { label: 'Identity & Privacy', to: '/contributor/privacy/identity', icon: Lock },
  { label: 'Portfolio', to: '/contributor/portfolio', icon: Globe },
  { label: 'Opportunities', to: '/contributor/opportunities', icon: Compass },
  { label: 'My Projects', to: '/contributor/projects', icon: FolderKanban },
  { label: 'Assessments', to: '/contributor/assessments', icon: FileCheck2 },
  { label: 'Invitations', to: '/contributor/invitations', icon: Mail },
  { label: 'Task Workspace', to: '/contributor/tasks', icon: Briefcase },
  { label: 'Submissions', to: '/contributor/submissions', icon: CheckSquare },
  { label: 'Time Tracking', to: '/contributor/time', icon: Clock },
  { label: 'Earnings', to: '/contributor/earnings', icon: Wallet },
  { label: 'Payments', to: '/contributor/payments', icon: CreditCard },
  { label: 'Notifications', to: '/contributor/notifications', icon: Bell },
  { label: 'Support', to: '/contributor/support', icon: HelpCircle },
];

export function ContributorShell({
  title,
  subtitle,
  breadcrumbs,
  actions,
  children,
}: ContributorShellProps) {
  const location = useLocation();
  const navigate = useNavigate();
  const { user, profile, logout } = useAuth();
  const { adapter, isPreviewActive, exitDevPreview } = useContributorSession();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [unreadCount, setUnreadCount] = useState(0);
  const [displayName, setDisplayName] = useState(
    profile?.displayName || user?.email || 'Contributor',
  );
  const profileRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setMobileMenuOpen(false);
    setProfileMenuOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    let cancelled = false;
    async function syncHeaderMeta() {
      const [notifRes, profRes] = await Promise.all([
        adapter.notifications.listNotifications(),
        adapter.profile.getProfile(),
      ]);
      if (cancelled) return;
      if (notifRes.ok && notifRes.data) {
        setUnreadCount(notifRes.data.filter((n) => !n.read).length);
      }
      if (profRes.ok && profRes.data?.displayName) {
        setDisplayName(profRes.data.displayName);
      } else if (profile?.displayName) {
        setDisplayName(profile.displayName);
      }
    }
    syncHeaderMeta();
    return () => {
      cancelled = true;
    };
  }, [adapter, location.pathname, profile?.displayName]);

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) {
        setProfileMenuOpen(false);
      }
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setProfileMenuOpen(false);
        setMobileMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    document.addEventListener('keydown', onEsc);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      document.removeEventListener('keydown', onEsc);
    };
  }, []);

  useEffect(() => {
    document.title = `${title} — OppSift Contributor`;
  }, [title]);

  const handleLogout = async () => {
    if (isPreviewActive) {
      exitDevPreview();
      navigate('/');
      return;
    }
    await logout();
    navigate('/login');
  };

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = searchQuery.trim();
    if (!trimmed) return;
    navigate(`/contributor/opportunities?q=${encodeURIComponent(trimmed)}`);
  };

  const initials = displayName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('') || 'OP';

  const navItemClass = ({ isActive }: { isActive: boolean }) =>
    `flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors whitespace-nowrap ${
      isActive
        ? 'bg-[#F0EBFF] text-[#7143EC] font-semibold'
        : 'text-[#737B91] hover:text-[#192448] hover:bg-[#F8F8FF]'
    }`;

  return (
    <div className="min-h-screen bg-[#F8F8FF] text-[#192448] flex">
      {/* Desktop Left Sidebar */}
      <aside className="hidden lg:flex lg:flex-col w-[264px] shrink-0 bg-white border-r border-[#ECECF5] sticky top-0 h-screen">
        <div className="h-[72px] px-5 flex items-center justify-between border-b border-[#ECECF5]">
          <Link
            to="/contributor/dashboard"
            aria-label="OppSift Contributor Dashboard"
            className="focus-visible:outline-2 focus-visible:outline-[#3B63F5] rounded-lg"
          >
            <OppSiftLogo variant="compact" />
          </Link>
        </div>

        <nav
          aria-label="Contributor workspace navigation"
          className="flex-1 overflow-y-auto px-3 py-4 space-y-1"
        >
          {PRIMARY_NAV.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink key={item.to} to={item.to} className={navItemClass}>
                <Icon className="w-4 h-4 shrink-0" />
                <span className="flex-1 truncate">{item.label}</span>
                {item.to === '/contributor/notifications' && unreadCount > 0 && (
                  <span className="font-mono-data text-[11px] font-semibold text-[#7143EC] bg-white border border-[#ECECF5] px-1.5 py-0.5 rounded-md">
                    {unreadCount}
                  </span>
                )}
              </NavLink>
            );
          })}
        </nav>

        <div className="border-t border-[#ECECF5] p-3 space-y-1 bg-white">
          <div className="px-3 py-2 mb-1 rounded-xl bg-[#F8F8FF] border border-[#ECECF5]">
            <div className="text-xs font-semibold text-[#192448] truncate">
              {displayName}
            </div>
            <div className="text-[11px] text-[#737B91] truncate">
              {isPreviewActive ? 'Preview session' : user?.email || 'Contributor'}
            </div>
          </div>

          <NavLink to="/contributor/settings" className={navItemClass}>
            <Settings className="w-4 h-4 shrink-0" />
            <span>Settings</span>
          </NavLink>
          <NavLink to="/contributor/support" className={navItemClass}>
            <HelpCircle className="w-4 h-4 shrink-0" />
            <span>Help</span>
          </NavLink>
          <button
            type="button"
            onClick={handleLogout}
            className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium text-[#737B91] hover:text-rose-600 hover:bg-rose-50/70 transition-colors cursor-pointer"
          >
            <LogOut className="w-4 h-4 shrink-0" />
            <span>{isPreviewActive ? 'Exit Preview' : 'Logout'}</span>
          </button>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Header */}
        <header className="sticky top-0 z-30 h-16 sm:h-[72px] bg-white/95 backdrop-blur-md border-b border-[#ECECF5] px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open workspace navigation"
              className="lg:hidden w-10 h-10 inline-flex items-center justify-center rounded-xl border border-[#ECECF5] bg-white text-[#192448] cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>

            <div className="min-w-0">
              {breadcrumbs && breadcrumbs.length > 0 && (
                <nav aria-label="Breadcrumb" className="hidden sm:flex items-center gap-1.5 text-xs text-[#737B91] mb-0.5">
                  {breadcrumbs.map((crumb, idx) => (
                    <React.Fragment key={crumb.label}>
                      {idx > 0 && <span aria-hidden="true">/</span>}
                      {crumb.href ? (
                        <Link to={crumb.href} className="hover:text-[#3B63F5] truncate">
                          {crumb.label}
                        </Link>
                      ) : (
                        <span className="text-[#192448] font-medium truncate">{crumb.label}</span>
                      )}
                    </React.Fragment>
                  ))}
                </nav>
              )}
              <div className="flex items-center gap-2.5 min-w-0">
                <h1 className="font-display text-base sm:text-lg font-bold text-[#192448] truncate">
                  {title}
                </h1>
                {isPreviewActive && (
                  <span className="text-[11px] font-medium text-[#7143EC] bg-[#F0EBFF] px-2 py-0.5 rounded-md whitespace-nowrap shrink-0">
                    Preview session
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
            <form onSubmit={handleSearch} className="hidden md:block relative">
              <Search className="w-4 h-4 text-[#737B91] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search opportunities..."
                aria-label="Search contributor opportunities"
                className="w-56 lg:w-64 h-10 pl-9 pr-3 rounded-xl bg-[#F8F8FF] border border-[#ECECF5] text-sm text-[#192448] placeholder:text-[#737B91]/70 focus-visible:outline-none focus-visible:bg-white focus-visible:border-[#3B63F5]"
              />
            </form>

            <Link
              to="/contributor/notifications"
              aria-label="Notifications"
              className="relative w-10 h-10 inline-flex items-center justify-center rounded-xl border border-[#ECECF5] bg-white text-[#737B91] hover:text-[#192448] hover:bg-[#F8F8FF]"
            >
              <Bell className="w-4.5 h-4.5" />
              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-1 w-4.5 h-4.5 rounded-full bg-[#7143EC] text-white text-[10px] font-semibold inline-flex items-center justify-center">
                  {unreadCount}
                </span>
              )}
            </Link>

            <Link
              to="/contributor/support"
              aria-label="Contributor Help"
              className="hidden sm:inline-flex w-10 h-10 items-center justify-center rounded-xl border border-[#ECECF5] bg-white text-[#737B91] hover:text-[#192448] hover:bg-[#F8F8FF]"
            >
              <HelpCircle className="w-4.5 h-4.5" />
            </Link>

            {/* Profile Dropdown */}
            <div className="relative" ref={profileRef}>
              <button
                type="button"
                onClick={() => setProfileMenuOpen((p) => !p)}
                aria-expanded={profileMenuOpen}
                aria-haspopup="menu"
                className="h-10 pl-1.5 pr-2.5 rounded-xl border border-[#ECECF5] bg-white hover:bg-[#F8F8FF] inline-flex items-center gap-2 cursor-pointer"
              >
                <span className="w-7 h-7 rounded-lg oppsift-primary-gradient text-white text-xs font-semibold inline-flex items-center justify-center">
                  {initials}
                </span>
                <ChevronDown className="w-3.5 h-3.5 text-[#737B91]" />
              </button>

              {profileMenuOpen && (
                <div
                  role="menu"
                  className="absolute right-0 mt-2 w-60 rounded-2xl bg-white border border-[#ECECF5] shadow-[0_18px_40px_-12px_rgba(25,36,72,0.16)] p-2 z-50"
                >
                  <div className="px-3 py-2 border-b border-[#ECECF5] mb-1">
                    <div className="text-sm font-semibold text-[#192448] truncate">
                      {displayName}
                    </div>
                    <div className="text-xs text-[#737B91] truncate">
                      {isPreviewActive ? 'Development preview' : user?.email}
                    </div>
                  </div>
                  <Link
                    to="/contributor/profile"
                    role="menuitem"
                    className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm text-[#192448] hover:bg-[#F8F8FF]"
                  >
                    <User className="w-4 h-4 text-[#737B91]" />
                    My Profile
                  </Link>
                  <Link
                    to="/contributor/portfolio"
                    role="menuitem"
                    className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm text-[#192448] hover:bg-[#F8F8FF]"
                  >
                    <Globe className="w-4 h-4 text-[#737B91]" />
                    Expert Portfolio
                  </Link>
                  <Link
                    to="/contributor/verification"
                    role="menuitem"
                    className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm text-[#192448] hover:bg-[#F8F8FF]"
                  >
                    <ShieldCheck className="w-4 h-4 text-[#737B91]" />
                    Verification
                  </Link>
                  <Link
                    to="/contributor/privacy/identity"
                    role="menuitem"
                    className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm text-[#192448] hover:bg-[#F8F8FF]"
                  >
                    <Lock className="w-4 h-4 text-[#737B91]" />
                    Identity &amp; Privacy
                  </Link>
                  <Link
                    to="/contributor/settings"
                    role="menuitem"
                    className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm text-[#192448] hover:bg-[#F8F8FF]"
                  >
                    <Settings className="w-4 h-4 text-[#737B91]" />
                    Settings
                  </Link>
                  <div className="my-1 border-t border-[#ECECF5]" />
                  <button
                    type="button"
                    role="menuitem"
                    onClick={handleLogout}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm text-rose-600 hover:bg-rose-50 cursor-pointer"
                  >
                    <LogOut className="w-4 h-4" />
                    {isPreviewActive ? 'Exit Preview' : 'Log Out'}
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Page Content */}
        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6 sm:py-8 pb-24 lg:pb-10 max-w-7xl w-full mx-auto space-y-6">
          {(subtitle || actions) && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              {subtitle && (
                <p className="text-sm text-[#737B91] max-w-2xl leading-relaxed">
                  {subtitle}
                </p>
              )}
              {actions && <div className="flex flex-wrap items-center gap-2.5 shrink-0">{actions}</div>}
            </div>
          )}

          {children}
        </main>
      </div>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-[#192448]/30 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative w-72 max-w-[85vw] bg-white h-full border-r border-[#ECECF5] flex flex-col z-10">
            <div className="h-16 px-4 flex items-center justify-between border-b border-[#ECECF5]">
              <OppSiftLogo variant="compact" />
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close navigation menu"
                className="w-10 h-10 inline-flex items-center justify-center rounded-xl text-[#737B91] hover:bg-[#F8F8FF]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 overflow-y-auto p-3 space-y-1">
              {PRIMARY_NAV.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink key={item.to} to={item.to} className={navItemClass}>
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </NavLink>
                );
              })}
              <div className="my-2 border-t border-[#ECECF5]" />
              <NavLink to="/contributor/verification" className={navItemClass}>
                <ShieldCheck className="w-4 h-4 shrink-0" />
                <span>Verification</span>
              </NavLink>
              <NavLink to="/contributor/settings" className={navItemClass}>
                <Settings className="w-4 h-4 shrink-0" />
                <span>Settings</span>
              </NavLink>
            </nav>
            <div className="p-3 border-t border-[#ECECF5]">
              <button
                type="button"
                onClick={handleLogout}
                className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium text-rose-600 hover:bg-rose-50 cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                <span>{isPreviewActive ? 'Exit Preview' : 'Logout'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Mobile quick navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur-md border-t border-[#ECECF5] grid grid-cols-5 h-16 px-1"
      >
        {[
          { label: 'Overview', to: '/contributor/dashboard', icon: LayoutDashboard },
          { label: 'Tasks', to: '/contributor/tasks', icon: Briefcase },
          { label: 'Assess', to: '/contributor/assessments', icon: FileCheck2 },
          { label: 'Time', to: '/contributor/time', icon: Clock },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                `flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${
                  isActive ? 'text-[#7143EC]' : 'text-[#737B91]'
                }`
              }
            >
              <Icon className="w-4.5 h-4.5" />
              <span>{item.label}</span>
            </NavLink>
          );
        })}
        <button
          type="button"
          onClick={() => setMobileMenuOpen(true)}
          className="flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium text-[#737B91] cursor-pointer"
        >
          <Menu className="w-4.5 h-4.5" />
          <span>More</span>
        </button>
      </nav>

      <ToastContainer />
    </div>
  );
}
