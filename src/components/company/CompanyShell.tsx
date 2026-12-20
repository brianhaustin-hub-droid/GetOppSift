import React, { useEffect, useState } from 'react';
import {
  BarChart3,
  Bell,
  Briefcase,
  Building2,
  CheckSquare,
  CreditCard,
  Database,
  FolderKanban,
  HelpCircle,
  Layers,
  LayoutDashboard,
  LogOut,
  Mail,
  Menu,
  PlusCircle,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  Users,
  X,
} from 'lucide-react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import { usePlatformSession } from '../../hooks/usePlatformSession';
import { ToastContainer } from '../feedback/FeedbackStates';
import { OppSiftLogo } from '../logos/OppSiftLogo';

interface BreadcrumbItem {
  label: string;
  href?: string;
}

const COMPANY_NAV = [
  { label: 'Overview', to: '/company/dashboard', icon: LayoutDashboard },
  { label: 'Onboarding', to: '/company/onboarding', icon: ShieldCheck },
  { label: 'Projects', to: '/company/projects', icon: FolderKanban },
  { label: 'New Project Studio', to: '/company/projects/new', icon: PlusCircle },
  { label: 'Talent Discovery', to: '/company/talent', icon: Users },
  { label: 'Invitations', to: '/company/invitations', icon: Mail },
  { label: 'Workspace & Tasks', to: '/company/tasks', icon: Layers },
  { label: 'Deliverables', to: '/company/deliverables', icon: Briefcase },
  { label: 'Quality & Reviews', to: '/company/quality', icon: CheckSquare },
  { label: 'Datasets', to: '/company/data', icon: Database },
  { label: 'Analytics', to: '/company/analytics', icon: BarChart3 },
  { label: 'Billing', to: '/company/billing', icon: CreditCard },
  { label: 'Organization & Team', to: '/company/organization', icon: Building2 },
  { label: 'Notifications', to: '/company/notifications', icon: Bell },
  { label: 'Preferences', to: '/company/preferences', icon: SlidersHorizontal },
];

export function CompanyShell({
  title,
  subtitle,
  breadcrumbs,
  actions,
  children,
}: {
  title: string;
  subtitle?: string;
  breadcrumbs?: BreadcrumbItem[];
  actions?: React.ReactNode;
  children: React.ReactNode;
}) {
  const location = useLocation();
  const navigate = useNavigate();
  const { logout } = useAuth();
  const { previewAccount, isPreviewActive, exitPreviewSession } = usePlatformSession();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    setMobileMenuOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    document.title = `${title} — OppSift Company Workspace`;
  }, [title]);

  async function handleLogout() {
    if (isPreviewActive) {
      exitPreviewSession();
      navigate('/');
      return;
    }
    await logout();
    navigate('/login');
  }

  const navItemClass = ({ isActive }: { isActive: boolean }) =>
    `flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors whitespace-nowrap ${
      isActive
        ? 'bg-[#F0EBFF] text-[#7143EC] font-semibold'
        : 'text-[#737B91] hover:text-[#192448] hover:bg-[#F8F8FF]'
    }`;

  return (
    <div className="min-h-screen bg-[#F8F8FF] text-[#192448] flex">
      <aside className="hidden lg:flex lg:flex-col w-[264px] shrink-0 bg-white border-r border-[#ECECF5] sticky top-0 h-screen">
        <div className="h-[72px] px-5 flex items-center justify-between border-b border-[#ECECF5]">
          <Link to="/company/dashboard" className="rounded-lg">
            <OppSiftLogo variant="compact" />
          </Link>
        </div>

        <nav
          aria-label="Company workspace navigation"
          className="flex-1 overflow-y-auto px-3 py-4 space-y-1"
        >
          {COMPANY_NAV.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/company/projects' || item.to === '/company/talent'}
                className={navItemClass}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

        <div className="border-t border-[#ECECF5] p-3 space-y-1 bg-white">
          <div className="px-3 py-2 mb-1 rounded-xl bg-[#F8F8FF] border border-[#ECECF5]">
            <div className="text-xs font-semibold text-[#192448] truncate">
              {previewAccount?.organizationName || 'Organization Workspace'}
            </div>
            <div className="text-[11px] text-[#737B91] truncate">
              {previewAccount?.displayName || 'Company Member'}
              {previewAccount?.teamRole ? ` · ${previewAccount.teamRole}` : ''}
            </div>
          </div>
          <NavLink to="/company/settings" className={navItemClass}>
            <Settings className="w-4 h-4 shrink-0" />
            <span>Settings</span>
          </NavLink>
          <NavLink to="/company/support" className={navItemClass}>
            <HelpCircle className="w-4 h-4 shrink-0" />
            <span>Support</span>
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

      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 h-16 sm:h-[72px] bg-white/95 backdrop-blur-md border-b border-[#ECECF5] px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open company navigation"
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
                    Company preview session
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <Link
              to="/company/projects/new"
              className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold text-white oppsift-primary-gradient shadow-xs"
            >
              <PlusCircle className="w-3.5 h-3.5" />
              New Project
            </Link>
            <Link
              to="/company/notifications"
              aria-label="Company notifications"
              className="w-10 h-10 inline-flex items-center justify-center rounded-xl border border-[#ECECF5] bg-white text-[#737B91] hover:text-[#192448]"
            >
              <Bell className="w-4.5 h-4.5" />
            </Link>
          </div>
        </header>

        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6 sm:py-8 max-w-7xl w-full mx-auto space-y-6">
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
                className="w-10 h-10 inline-flex items-center justify-center rounded-xl text-[#737B91]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 overflow-y-auto p-3 space-y-1">
              {COMPANY_NAV.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink key={item.to} to={item.to} className={navItemClass}>
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </NavLink>
                );
              })}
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

      <ToastContainer />
    </div>
  );
}
