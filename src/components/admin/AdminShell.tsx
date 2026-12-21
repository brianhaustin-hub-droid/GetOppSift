import React, { useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BookOpen,
  Briefcase,
  Building2,
  CheckSquare,
  Compass,
  Cpu,
  CreditCard,
  Database,
  FileCheck2,
  FileCode2,
  FileSpreadsheet,
  FolderKanban,
  HelpCircle,
  KeyRound,
  LayoutDashboard,
  Layers,
  LogOut,
  Menu,
  Play,
  Presentation,
  Scale,
  ScrollText,
  Settings,
  ShieldCheck,
  Target,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import { usePlatformSession } from '../../hooks/usePlatformSession';
import { ToastContainer } from '../feedback/FeedbackStates';
import { OppSiftLogo } from '../logos/OppSiftLogo';

const ADMIN_NAV = [
  { label: 'Dashboard', to: '/admin/dashboard', icon: LayoutDashboard },
  { label: 'Contributors', to: '/admin/contributors', icon: Users },
  { label: 'Companies', to: '/admin/companies', icon: Building2 },
  { label: 'Managed Pilots', to: '/admin/managed-pilots', icon: Briefcase },
  { label: 'Demo & Deliverables', to: '/admin/demonstrations', icon: FileCode2 },
  { label: 'Customer Discovery', to: '/admin/customer-discovery', icon: Target },
  { label: 'Enterprise CRM', to: '/admin/crm', icon: Building2 },
  { label: 'Commercial & Quotes', to: '/admin/commercial', icon: FileSpreadsheet },
  { label: 'Enterprise Readiness', to: '/admin/enterprise-readiness', icon: ShieldCheck },
  { label: 'Demo Script Studio', to: '/admin/demo-studio', icon: Play },
  { label: 'Technical Readiness', to: '/admin/technical-readiness', icon: Cpu },
  { label: 'Supabase Backend', to: '/admin/supabase', icon: Database },
  { label: 'Opportunities', to: '/admin/opportunities', icon: Compass },
  { label: 'Assessments', to: '/admin/assessments', icon: FileCheck2 },
  { label: 'Question Bank', to: '/admin/question-bank', icon: BookOpen },
  { label: 'Assessment Builder', to: '/admin/assessment-builder', icon: Layers },
  { label: 'Assessment Reviews', to: '/admin/assessment-reviews', icon: FileSpreadsheet },
  { label: 'Projects', to: '/admin/projects', icon: FolderKanban },
  { label: 'Reviews & Quality', to: '/admin/reviews', icon: CheckSquare },
  { label: 'Verifications', to: '/admin/verifications', icon: ShieldCheck },
  { label: 'Identity Verification', to: '/admin/identity', icon: ShieldCheck },
  { label: 'Finance Overview', to: '/admin/finance', icon: CreditCard },
  { label: 'Payouts', to: '/admin/payouts', icon: Wallet },
  { label: 'Earnings Ledger', to: '/admin/earnings', icon: FileSpreadsheet },
  { label: 'Disputes', to: '/admin/disputes', icon: Scale },
  { label: 'Support Tickets', to: '/admin/support', icon: HelpCircle },
  { label: 'Investor & Governance', to: '/admin/funding-readiness', icon: Presentation },
  { label: 'Platform Audit', to: '/admin/platform-readiness', icon: Activity },
  { label: 'Roles & Permissions', to: '/admin/roles', icon: KeyRound },
  { label: 'Account Management', to: '/admin/accounts', icon: Users },
  { label: 'Audit Logs', to: '/admin/audit-logs', icon: ScrollText },
  { label: 'Platform Settings', to: '/admin/settings', icon: Settings },
  { label: 'System Health', to: '/admin/system-health', icon: Activity },
];

export function AdminShell({
  title,
  subtitle,
  actions,
  children,
}: {
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
}) {
  const location = useLocation();
  const navigate = useNavigate();
  const { previewAccount, isPreviewActive, exitPreviewSession } = usePlatformSession();
  const { logout } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    document.title = `${title} — OppSift Operations Console`;
  }, [title]);

  async function handleExit() {
    if (isPreviewActive) {
      exitPreviewSession();
      navigate('/');
      return;
    }
    await logout();
    navigate('/login');
  }

  const navClass = ({ isActive }: { isActive: boolean }) =>
    `flex items-center gap-3 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-medium transition-colors whitespace-nowrap ${
      isActive
        ? 'bg-[#F0EBFF] text-[#7143EC] font-semibold'
        : 'text-[#737B91] hover:text-[#192448] hover:bg-[#F8F8FF]'
    }`;

  return (
    <div className="min-h-screen bg-[#F8F8FF] text-[#192448] flex">
      <aside className="hidden lg:flex lg:flex-col w-[264px] shrink-0 bg-white border-r border-[#ECECF5] sticky top-0 h-screen">
        <div className="h-[72px] px-5 flex items-center justify-between border-b border-[#ECECF5]">
          <Link to="/admin/dashboard" className="rounded-lg">
            <OppSiftLogo variant="compact" />
          </Link>
        </div>

        <nav
          aria-label="Operations console navigation"
          className="flex-1 overflow-y-auto px-3 py-4 space-y-0.5"
        >
          {ADMIN_NAV.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink key={item.to} to={item.to} className={navClass}>
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

        <div className="border-t border-[#ECECF5] p-3 space-y-2 bg-white">
          <div className="px-3 py-2 rounded-xl bg-[#F8F8FF] border border-[#ECECF5]">
            <div className="text-xs font-semibold text-[#192448] truncate">
              {previewAccount?.displayName || 'Operations Admin'}
            </div>
            <div className="text-[11px] text-[#737B91] truncate">
              Orvantis Group LLC · Ops
            </div>
          </div>
          <button
            type="button"
            onClick={handleExit}
            className="w-full flex items-center gap-3 px-3.5 py-2 rounded-xl text-sm font-medium text-[#737B91] hover:text-rose-600 hover:bg-rose-50/70 transition-colors cursor-pointer"
          >
            <LogOut className="w-4 h-4 shrink-0" />
            <span>{isPreviewActive ? 'Exit Admin Preview' : 'Log Out'}</span>
          </button>
        </div>
      </aside>

      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 h-16 sm:h-[72px] bg-white/95 backdrop-blur-md border-b border-[#ECECF5] px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open admin menu"
              className="lg:hidden w-10 h-10 inline-flex items-center justify-center rounded-xl border border-[#ECECF5] bg-white text-[#192448]"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2.5 min-w-0">
              <h1 className="font-display text-base sm:text-lg font-bold text-[#192448] truncate">
                {title}
              </h1>
              <span className="text-[11px] font-medium text-[#7143EC] bg-[#F0EBFF] px-2 py-0.5 rounded-md whitespace-nowrap">
                Operations Console
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 text-xs text-[#737B91]">
            <AlertTriangle className="w-3.5 h-3.5 text-[#3B63F5]" />
            <span className="hidden sm:inline">Audit logging active</span>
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

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-[#192448]/30 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
          />
          <div className="relative w-72 max-w-[85vw] bg-white h-full border-r border-[#ECECF5] flex flex-col z-10">
            <div className="h-16 px-4 flex items-center justify-between border-b border-[#ECECF5]">
              <OppSiftLogo variant="compact" />
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                className="w-10 h-10 inline-flex items-center justify-center rounded-xl text-[#737B91]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 overflow-y-auto p-3 space-y-1">
              {ADMIN_NAV.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink key={item.to} to={item.to} className={navClass}>
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </NavLink>
                );
              })}
            </nav>
            <div className="border-t border-[#ECECF5] p-3">
              <button
                type="button"
                onClick={handleExit}
                className="w-full flex items-center gap-3 px-3.5 py-2 rounded-xl text-sm font-medium text-[#737B91] hover:text-rose-600 hover:bg-rose-50/70 transition-colors cursor-pointer"
              >
                <LogOut className="w-4 h-4 shrink-0" />
                <span>{isPreviewActive ? 'Exit Admin Preview' : 'Log Out'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      <ToastContainer />
    </div>
  );
}
