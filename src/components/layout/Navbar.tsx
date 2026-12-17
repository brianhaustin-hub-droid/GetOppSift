import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown, LogOut, Menu, X } from 'lucide-react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import { usePlatformSession } from '../../hooks/usePlatformSession';
import { Button, LinkButton } from '../buttons/Button';
import { OppSiftLogo } from '../logos/OppSiftLogo';

export function Navbar() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [openMenu, setOpenMenu] = useState<'solutions' | 'resources' | null>(null);
  const [scrolled, setScrolled] = useState(false);
  const navRef = useRef<HTMLDivElement | null>(null);
  const location = useLocation();
  const navigate = useNavigate();
  const { user, profile, logout } = useAuth();
  const { isPreviewActive, previewAccount, exitPreviewSession } = usePlatformSession();

  useEffect(() => {
    setMobileOpen(false);
    setOpenMenu(null);
  }, [location.pathname]);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    const handleOutsideClick = (event: MouseEvent) => {
      if (navRef.current && !navRef.current.contains(event.target as Node)) {
        setOpenMenu(null);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpenMenu(null);
        setMobileOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  const navLinkClass = ({ isActive }: { isActive: boolean }) =>
    `text-sm font-medium whitespace-nowrap shrink-0 transition-colors py-1.5 border-b-2 ${
      isActive
        ? 'text-[#3B63F5] border-[#3B63F5]'
        : 'text-[#192448]/80 border-transparent hover:text-[#192448] hover:border-[#ECECF5]'
    }`;

  const handleLogout = async () => {
    if (isPreviewActive) {
      exitPreviewSession();
    } else {
      await logout();
    }
    navigate('/');
  };

  const activeDashboardPath =
    isPreviewActive && previewAccount
      ? previewAccount.role === 'admin'
        ? '/admin/dashboard'
        : previewAccount.role === 'company'
          ? '/company/dashboard'
          : '/contributor/dashboard'
      : user?.emailVerified
        ? '/contributor/dashboard'
        : '/verify-email';

  const activeSessionLabel =
    isPreviewActive && previewAccount
      ? previewAccount.displayName
      : profile?.displayName || user?.email;

  return (
    <header
      className={`sticky top-0 z-40 transition-all duration-200 ${
        scrolled
          ? 'bg-white/95 backdrop-blur-md border-b border-[#ECECF5] shadow-[0_4px_20px_-8px_rgba(25,36,72,0.08)]'
          : 'bg-white/90 backdrop-blur-sm border-b border-[#ECECF5]/80'
      }`}
    >
      <div
        ref={navRef}
        className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 sm:h-[74px] flex items-center justify-between gap-6"
      >
        {/* Zone 1: Official Brand Lockup */}
        <Link
          to="/"
          aria-label="OppSift Home"
          className="focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#3B63F5] rounded-lg shrink-0"
        >
          <OppSiftLogo size="md" showSlogan />
        </Link>

        {/* Zone 2: Clean Single-Line Navigation */}
        <nav aria-label="Primary navigation" className="hidden lg:flex items-center gap-6">
          <NavLink to="/" end className={navLinkClass}>
            Home
          </NavLink>
          <div className="relative">
            <button
              type="button"
              onClick={() => setOpenMenu((m) => (m === 'solutions' ? null : 'solutions'))}
              aria-expanded={openMenu === 'solutions'}
              aria-haspopup="menu"
              className={`inline-flex items-center gap-1 text-sm font-medium whitespace-nowrap shrink-0 py-1.5 border-b-2 transition-colors cursor-pointer ${
                ['/solutions', '/for-companies', '/for-contributors', '/platform'].some((p) =>
                  location.pathname.startsWith(p),
                )
                  ? 'text-[#3B63F5] border-[#3B63F5]'
                  : 'text-[#192448]/80 border-transparent hover:text-[#192448]'
              }`}
            >
              Platform
              <ChevronDown
                className={`w-4 h-4 transition-transform duration-150 ${
                  openMenu === 'solutions' ? 'rotate-180' : ''
                }`}
              />
            </button>
            {openMenu === 'solutions' && (
              <div
                role="menu"
                className="absolute left-0 mt-3 w-72 rounded-2xl bg-white border border-[#ECECF5] shadow-[0_18px_40px_-12px_rgba(25,36,72,0.14)] p-2 z-50"
              >
                <Link
                  to="/solutions"
                  role="menuitem"
                  className="block rounded-xl px-3.5 py-2.5 hover:bg-[#F8F8FF] transition-colors"
                >
                  <div className="text-sm font-semibold text-[#192448]">
                    Enterprise AI Solutions
                  </div>
                  <div className="text-xs text-[#737B91] mt-0.5">
                    RLHF, evaluation, annotation &amp; pilot scoping
                  </div>
                </Link>
                <Link
                  to="/for-companies"
                  role="menuitem"
                  className="block rounded-xl px-3.5 py-2.5 hover:bg-[#F8F8FF] transition-colors"
                >
                  <div className="text-sm font-semibold text-[#192448]">For AI Companies</div>
                  <div className="text-xs text-[#737B91] mt-0.5">
                    Project workflows, QA &amp; contributor matching
                  </div>
                </Link>
                <Link
                  to="/for-contributors"
                  role="menuitem"
                  className="block rounded-xl px-3.5 py-2.5 hover:bg-[#F8F8FF] transition-colors"
                >
                  <div className="text-sm font-semibold text-[#192448]">For Contributors</div>
                  <div className="text-xs text-[#737B91] mt-0.5">
                    Portfolios, assessments &amp; transparent pay
                  </div>
                </Link>
                <Link
                  to="/how-it-works"
                  role="menuitem"
                  className="block rounded-xl px-3.5 py-2.5 hover:bg-[#F8F8FF] transition-colors"
                >
                  <div className="text-sm font-semibold text-[#192448]">How It Works</div>
                  <div className="text-xs text-[#737B91] mt-0.5">
                    Interactive dual-sided workflows
                  </div>
                </Link>
              </div>
            )}
          </div>

          <NavLink to="/product-tour" className={navLinkClass}>
            Product Tour
          </NavLink>
          <NavLink to="/trust" className={navLinkClass}>
            Trust Centre
          </NavLink>
          <NavLink to="/opportunities" className={navLinkClass}>
            Opportunities
          </NavLink>

          <div className="relative">
            <button
              type="button"
              onClick={() => setOpenMenu((m) => (m === 'resources' ? null : 'resources'))}
              aria-expanded={openMenu === 'resources'}
              aria-haspopup="menu"
              className={`inline-flex items-center gap-1 text-sm font-medium whitespace-nowrap shrink-0 py-1.5 border-b-2 transition-colors cursor-pointer ${
                ['/resources', '/about', '/partners', '/investors', '/contact'].some((p) =>
                  location.pathname.startsWith(p),
                )
                  ? 'text-[#3B63F5] border-[#3B63F5]'
                  : 'text-[#192448]/80 border-transparent hover:text-[#192448]'
              }`}
            >
              Resources
              <ChevronDown
                className={`w-4 h-4 transition-transform duration-150 ${
                  openMenu === 'resources' ? 'rotate-180' : ''
                }`}
              />
            </button>
            {openMenu === 'resources' && (
              <div
                role="menu"
                className="absolute left-0 mt-3 w-64 rounded-2xl bg-white border border-[#ECECF5] shadow-[0_18px_40px_-12px_rgba(25,36,72,0.14)] p-2 z-50"
              >
                <Link
                  to="/resources"
                  role="menuitem"
                  className="block rounded-xl px-3.5 py-2.5 hover:bg-[#F8F8FF] transition-colors"
                >
                  <div className="text-sm font-semibold text-[#192448]">Knowledge Centre</div>
                  <div className="text-xs text-[#737B91] mt-0.5">
                    Guides, glossary &amp; quality standards
                  </div>
                </Link>
                <Link
                  to="/about"
                  role="menuitem"
                  className="block rounded-xl px-3.5 py-2.5 hover:bg-[#F8F8FF] transition-colors"
                >
                  <div className="text-sm font-semibold text-[#192448]">About Orvantis Group</div>
                  <div className="text-xs text-[#737B91] mt-0.5">
                    Corporate overview &amp; mission
                  </div>
                </Link>
                <Link
                  to="/investors"
                  role="menuitem"
                  className="block rounded-xl px-3.5 py-2.5 hover:bg-[#F8F8FF] transition-colors"
                >
                  <div className="text-sm font-semibold text-[#192448]">
                    Investors &amp; Partners
                  </div>
                  <div className="text-xs text-[#737B91] mt-0.5">
                    Strategic partnerships &amp; briefings
                  </div>
                </Link>
                <div className="my-1 border-t border-[#ECECF5]" />
                <Link
                  to="/request-pilot"
                  role="menuitem"
                  className="block rounded-xl px-3.5 py-2 text-sm font-medium text-[#3B63F5] hover:bg-[#F8F8FF]"
                >
                  Request Managed Pilot
                </Link>
                <Link
                  to="/contact"
                  role="menuitem"
                  className="block rounded-xl px-3.5 py-2 text-sm text-[#737B91] hover:text-[#192448] hover:bg-[#F8F8FF]"
                >
                  Contact Team
                </Link>
              </div>
            )}
          </div>
        </nav>

        {/* Zone 3: Auth & Workspace Actions */}
        <div className="hidden lg:flex items-center gap-3 shrink-0">
          {user || isPreviewActive ? (
            <>
              <Link
                to={activeDashboardPath}
                className="text-sm font-medium text-[#192448] hover:text-[#3B63F5] px-3 py-2 rounded-xl hover:bg-[#F8F8FF] whitespace-nowrap"
              >
                {activeSessionLabel}
              </Link>
              <Button variant="secondary" size="sm" onClick={handleLogout}>
                <LogOut className="w-4 h-4" />
                Exit
              </Button>
            </>
          ) : (
            <>
              <Link
                to="/login"
                className="text-sm font-medium text-[#192448] hover:text-[#3B63F5] px-3.5 py-2 rounded-xl border border-[#ECECF5] bg-white hover:bg-[#F8F8FF] transition-colors whitespace-nowrap shrink-0"
              >
                Sign In
              </Link>
              <LinkButton to="/register" variant="primary" size="sm">
                Create Account
              </LinkButton>
            </>
          )}
        </div>

        {/* Mobile Menu Trigger */}
        <button
          type="button"
          onClick={() => setMobileOpen((prev) => !prev)}
          aria-expanded={mobileOpen}
          aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
          className="lg:hidden w-11 h-11 inline-flex items-center justify-center rounded-xl border border-[#ECECF5] bg-white text-[#192448] hover:bg-[#F8F8FF] cursor-pointer"
        >
          {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="lg:hidden border-t border-[#ECECF5] bg-white px-4 py-4 space-y-1.5 shadow-lg max-h-[82vh] overflow-y-auto">
          {[
            ['Platform & Solutions', '/solutions'],
            ['Interactive Product Tour', '/product-tour'],
            ['Trust & Quality Centre', '/trust'],
            ['Opportunities Directory', '/opportunities'],
            ['For Contributors', '/for-contributors'],
            ['For Companies', '/for-companies'],
            ['How It Works', '/how-it-works'],
            ['Resources & Glossary', '/resources'],
            ['About Orvantis Group', '/about'],
            ['Investors & Partners', '/investors'],
            ['Request Pilot', '/request-pilot'],
          ].map(([label, to]) => (
            <Link
              key={to}
              to={to}
              className="block px-3.5 py-2.5 rounded-xl text-[15px] font-medium text-[#192448] hover:bg-[#F8F8FF]"
            >
              {label}
            </Link>
          ))}

          <div className="pt-3 mt-2 border-t border-[#ECECF5] flex flex-col gap-2.5">
            {user || isPreviewActive ? (
              <>
                <LinkButton to={activeDashboardPath} variant="primary" className="w-full">
                  Open Workspace
                </LinkButton>
                <Button variant="secondary" onClick={handleLogout} className="w-full">
                  <LogOut className="w-4 h-4" />
                  Sign Out
                </Button>
              </>
            ) : (
              <>
                <LinkButton to="/login" variant="secondary" className="w-full">
                  Sign In
                </LinkButton>
                <LinkButton to="/register" variant="primary" className="w-full">
                  Create Account
                </LinkButton>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
