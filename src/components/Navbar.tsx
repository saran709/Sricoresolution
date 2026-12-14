import React, { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Menu, X, ChevronDown, User as UserIcon, ArrowRight } from 'lucide-react';
import { Container } from './ui/Container';
import { ThemeToggle } from './ui/ThemeToggle';
import { cn } from '../utils/cn';
import { useAuth } from '../contexts/AuthContext';
import { useWebsiteSettings, formatBrandParts } from '../contexts/WebsiteSettingsContext';
import { normalizeToCanonicalRole } from '../lib/rbac';
import { prefetchDashboardForRole } from '../hooks/useDashboardQueries';

export interface NavItem {
  name: string;
  href: string;
  children?: { name: string; href: string }[];
}

export const PRIMARY_NAV_LINKS: NavItem[] = [
  { name: 'Home', href: '/' },
  { name: 'Services', href: '/services' },
  {
    name: 'Products',
    href: '/products',
    children: [
      { name: 'Software Products & SaaS', href: '/products' },
      { name: 'Digital Source-Code Store', href: '/digital-store' },
      { name: 'Maintenance Plans', href: '/maintenance' },
      { name: 'Pricing Overview', href: '/pricing' },
      { name: 'Software Solutions', href: '/solutions/software' },
      { name: 'Hardware & IoT', href: '/solutions/hardware' },
      { name: 'AI/ML Solutions', href: '/solutions/ai-ml' },
      { name: 'Research Services', href: '/services/research' },
    ],
  },
  {
    name: 'Resources',
    href: '/blog',
    children: [
      { name: 'Technical Consultations', href: '/consultations' },
      { name: 'Engineering Blog & Projects', href: '/blog' },
      { name: 'FAQ', href: '/faq' },
    ],
  },
  {
    name: 'Academy',
    href: '/training',
    children: [
      { name: 'Paid Training Academy', href: '/training' },
      { name: 'Careers & Internships', href: '/careers' },
    ],
  },
  { name: 'Partners', href: '/partners' },
  { name: 'Contact', href: '/contact' },
];

const preloadedPublicRoutes = new Set<string>();

export function preloadPublicRoute(href: string) {
  if (!href || preloadedPublicRoutes.has(href)) return;
  preloadedPublicRoutes.add(href);

  const warm = (loader: () => Promise<unknown>) => {
    void loader().catch(() => {
      preloadedPublicRoutes.delete(href);
    });
  };

  switch (href) {
    case '/':
      return warm(() => import('../pages/Home'));
    case '/services':
      return warm(() => import('../pages/Services'));
    case '/about':
      return warm(() => import('../pages/About'));
    case '/solutions/software':
      return warm(() => import('../pages/solutions/Software'));
    case '/solutions/hardware':
      return warm(() => import('../pages/solutions/Hardware'));
    case '/solutions/ai-ml':
      return warm(() => import('../pages/solutions/AI'));
    case '/services/research':
      return warm(() => import('../pages/services/Research'));
    case '/projects':
      return warm(() => import('../pages/Blog'));
    case '/internships':
      return warm(() => import('../pages/Careers'));
    case '/internships/apply':
      return warm(() => import('../pages/InternshipRegistration'));
    case '/careers':
    case '/career':
      return warm(() => import('../pages/Careers'));
    case '/contact':
      return warm(() => import('../pages/Contact'));
    case '/enquiry':
      return warm(() => import('../pages/Enquiry'));
    case '/products':
      return warm(() => import('../pages/Products'));
    case '/pricing':
      return warm(() => import('../pages/Pricing'));
    case '/digital-store':
      return warm(() => import('../pages/DigitalStore'));
    case '/maintenance':
      return warm(() => import('../pages/Maintenance'));
    case '/training':
      return warm(() => import('../pages/Training'));
    case '/consultations':
      return warm(() => import('../pages/Consultations'));
    case '/partners':
      return warm(() => import('../pages/Partners'));
    case '/blog':
      return warm(() => import('../pages/Blog'));
    case '/faq':
      return warm(() => import('../pages/FAQPage'));
    case '/login':
      return warm(() => import('../pages/auth/Login'));
  }
}

export const Navbar = React.memo(function Navbar() {
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const location = useLocation();
  const { currentUser, userProfile, isAdmin, isAccountActivated, requiresInactivityVerification } = useAuth();
  const { settings } = useWebsiteSettings();

  // Hide public Navbar on Admin and User Dashboard Portal routes where workspace layouts manage their own header
  if (location.pathname.startsWith('/admin') || location.pathname.startsWith('/dashboard')) {
    return null;
  }

  const toggleMobileMenu = () => setIsMobileMenuOpen((prev) => !prev);
  const closeMobileMenu = () => setIsMobileMenuOpen(false);

  const announcement = settings?.announcement;

  const isRouteActive = (href: string) => {
    if (href === '/') {
      return location.pathname === '/';
    }
    if (href === '/careers' || href === '/career') {
      return (
        location.pathname === '/careers' ||
        location.pathname === '/career' ||
        location.pathname === '/internships'
      );
    }
    return location.pathname === href || location.pathname.startsWith(`${href}/`);
  };

  return (
    <>
      {/* Optional Top Announcement Bar */}
      {announcement?.enabled && announcement?.text && (
        <div className="w-full text-xs py-1.5 px-3 transition-colors border-b border-[var(--border-subtle)] bg-[#0F172A] dark:bg-[#151C2C] text-[#F8FAFC]">
          <Container>
            <div className="flex items-center justify-center gap-2 text-center flex-wrap font-medium">
              <span>{announcement.text}</span>
              {announcement.linkText && (
                <Link
                  to={announcement.linkUrl || '/careers'}
                  onMouseEnter={() => preloadPublicRoute(announcement.linkUrl || '/careers')}
                  className="underline underline-offset-4 font-bold inline-flex items-center gap-1 hover:opacity-90 transition-opacity ml-1 text-[var(--accent-yellow)]"
                >
                  {announcement.linkText}
                  <ArrowRight className="w-3.5 h-3.5 inline" />
                </Link>
              )}
            </div>
          </Container>
        </div>
      )}

      <header className="sticky top-0 left-0 right-0 z-50 w-full max-w-[100vw] border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] dark:bg-[var(--bg-primary)] backdrop-blur-md transition-colors">
        <Container>
          <div className="flex h-16 items-center justify-between gap-2 sm:gap-4 min-w-0">
            {/* Brand Identity Lockup with Dark-Mode Legible Logo Badge Container */}
            <div className="flex items-center shrink-0">
              <Link
                to="/"
                onMouseEnter={() => preloadPublicRoute('/')}
                className="flex items-center gap-2 sm:gap-2.5 focus:outline-none shrink-0 group"
                onClick={closeMobileMenu}
              >
                <span className="brand-logo-badge shrink-0 transition-transform group-hover:scale-[1.02]">
                  <img
                    src={settings?.logoUrl || '/logo.png'}
                    alt={settings?.brandName || 'Sricore Solutions Logo'}
                    className="h-7 sm:h-8 w-auto object-contain shrink-0"
                    decoding="async"
                    onError={(e) => {
                      (e.target as HTMLElement).style.display = 'none';
                    }}
                  />
                </span>
                <span className="text-base sm:text-lg md:text-xl font-extrabold tracking-tight text-[var(--text-primary)] flex items-baseline gap-1.5 whitespace-nowrap">
                  {(() => {
                    const { primary, accent } = formatBrandParts(settings?.brandName);
                    return (
                      <>
                        <span>{primary}</span>
                        {accent && (
                          <span className="text-[var(--text-primary)] dark:text-[var(--accent-yellow)] border-b-2 border-[var(--accent-yellow)] dark:border-transparent pb-0.5">
                            {accent}
                          </span>
                        )}
                      </>
                    );
                  })()}
                </span>
              </Link>
            </div>

            {/* Desktop Navigation Links */}
            <nav
              aria-label="Primary Navigation"
              className="hidden md:flex items-center space-x-1 lg:space-x-2"
            >
              {PRIMARY_NAV_LINKS.map((item) => {
                if (item.children) {
                  const isChildActive = item.children.some(
                    (child) =>
                      location.pathname === child.href ||
                      (child.href !== '/' && location.pathname.startsWith(`${child.href}/`))
                  );
                  return (
                    <div
                      key={item.name}
                      className="relative group"
                      onMouseEnter={() =>
                        item.children?.forEach((c) => preloadPublicRoute(c.href))
                      }
                    >
                      <button
                        type="button"
                        className={cn(
                          'flex items-center gap-1 px-2.5 lg:px-3 py-2 text-sm font-medium transition-colors cursor-pointer whitespace-nowrap',
                          isChildActive
                            ? 'font-bold text-[var(--text-primary)] border-b-2 border-[var(--accent-yellow)] rounded-none'
                            : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] rounded-md hover:bg-[var(--bg-primary)] dark:hover:bg-[var(--bg-surface)]'
                        )}
                      >
                        <span>{item.name}</span>
                        <ChevronDown className="h-4 w-4 opacity-75" />
                      </button>
                      <div className="absolute left-0 mt-1 w-56 bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-lg shadow-lg opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all duration-150 z-50">
                        <div className="py-1.5">
                          {item.children.map((child) => {
                            const active = location.pathname === child.href;
                            return (
                              <Link
                                key={child.name}
                                to={child.href}
                                onMouseEnter={() => preloadPublicRoute(child.href)}
                                onFocus={() => preloadPublicRoute(child.href)}
                                className={cn(
                                  'block px-4 py-2 text-sm transition-colors',
                                  active
                                    ? 'font-bold text-[var(--text-primary)] dark:text-[var(--accent-yellow)] bg-[var(--bg-primary)]'
                                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-primary)]'
                                )}
                              >
                                {child.name}
                              </Link>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  );
                }

                const isActive = isRouteActive(item.href);
                return (
                  <Link
                    key={item.name}
                    to={item.href}
                    onMouseEnter={() => preloadPublicRoute(item.href)}
                    onFocus={() => preloadPublicRoute(item.href)}
                    className={cn(
                      'px-2.5 lg:px-3 py-2 text-sm font-medium transition-colors whitespace-nowrap',
                      isActive
                        ? 'font-bold text-[var(--text-primary)] border-b-2 border-[var(--accent-yellow)] rounded-none'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] rounded-md hover:bg-[var(--bg-primary)] dark:hover:bg-[var(--bg-surface)]'
                    )}
                  >
                    {item.name}
                  </Link>
                );
              })}
            </nav>

            {/* Desktop Utility, Theme Switcher & Auth Actions */}
            <div className="hidden md:flex items-center space-x-2 shrink-0">
              <ThemeToggle variant="icon" />
              {currentUser ? (
                isAccountActivated ? (
                  <div className="flex items-center gap-2">
                    {isAdmin && (
                      <Link
                        to="/admin"
                        onMouseEnter={() =>
                          void prefetchDashboardForRole({
                            role: 'ADMIN',
                            actualRole: 'ADMIN',
                            userProfile: userProfile as any,
                          })
                        }
                        onFocus={() =>
                          void prefetchDashboardForRole({
                            role: 'ADMIN',
                            actualRole: 'ADMIN',
                            userProfile: userProfile as any,
                          })
                        }
                        className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-md bg-[var(--accent-yellow)] hover:bg-[var(--accent-hover)] text-[var(--accent-text)] uppercase tracking-wider transition-colors shadow-xs whitespace-nowrap"
                      >
                        Admin Portal
                      </Link>
                    )}
                    <Link
                      to="/dashboard"
                      onMouseEnter={() => {
                        const canonical = normalizeToCanonicalRole(userProfile?.role);
                        void prefetchDashboardForRole({
                          role: canonical,
                          actualRole: canonical,
                          userProfile: userProfile as any,
                        });
                      }}
                      onFocus={() => {
                        const canonical = normalizeToCanonicalRole(userProfile?.role);
                        void prefetchDashboardForRole({
                          role: canonical,
                          actualRole: canonical,
                          userProfile: userProfile as any,
                        });
                      }}
                      className="inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-semibold rounded-md text-[#F8FAFC] bg-[#0F172A] dark:bg-[var(--bg-surface)] border border-transparent dark:border-[var(--border-subtle)] hover:opacity-95 transition-colors whitespace-nowrap"
                    >
                      <UserIcon className="w-4 h-4 text-[var(--accent-yellow)]" />
                      <span>{userProfile?.firstName || 'Dashboard'}</span>
                    </Link>
                  </div>
                ) : (
                  <Link
                    to="/verify-email"
                    className="inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-bold uppercase tracking-wider rounded-md bg-[var(--accent-yellow)] hover:bg-[var(--accent-hover)] text-[var(--accent-text)] shadow-xs transition-colors whitespace-nowrap"
                  >
                    {requiresInactivityVerification ? 'Verify Account' : 'Verify Email'}
                  </Link>
                )
              ) : (
                <div className="flex items-center gap-2">
                  <Link
                    to="/login"
                    className="inline-flex items-center justify-center px-3.5 py-2 text-sm font-semibold rounded-md text-[var(--text-primary)] hover:bg-[var(--bg-primary)] dark:hover:bg-[var(--bg-surface)] transition-colors whitespace-nowrap"
                  >
                    Sign In
                  </Link>
                  <Link
                    to="/enquiry"
                    className="inline-flex items-center justify-center px-4 py-2 text-xs font-bold uppercase tracking-wider rounded-md bg-[var(--accent-yellow)] hover:bg-[var(--accent-hover)] text-[var(--accent-text)] shadow-xs transition-colors whitespace-nowrap"
                  >
                    Get a Quote
                  </Link>
                </div>
              )}
            </div>

            {/* Mobile Toggle Controls */}
            <div className="flex md:hidden items-center gap-2 shrink-0 ml-auto">
              <ThemeToggle variant="icon" />
              <button
                type="button"
                onClick={toggleMobileMenu}
                aria-expanded={isMobileMenuOpen}
                aria-label="Toggle navigation menu"
                className="inline-flex items-center justify-center min-h-[40px] min-w-[40px] p-2 rounded-lg border border-[var(--border-subtle)] text-[var(--text-primary)] hover:bg-[var(--bg-primary)] dark:hover:bg-[var(--bg-surface)] focus:outline-none transition-colors"
              >
                {isMobileMenuOpen ? (
                  <X className="h-6 w-6" aria-hidden="true" />
                ) : (
                  <Menu className="h-6 w-6" aria-hidden="true" />
                )}
              </button>
            </div>
          </div>
        </Container>

        {/* Responsive Mobile Navigation Drawer */}
        {isMobileMenuOpen && (
          <div className="md:hidden border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] dark:bg-[var(--bg-primary)] shadow-xl">
            <div className="px-4 pt-3 pb-5 space-y-1 max-h-[82vh] overflow-y-auto">
              {PRIMARY_NAV_LINKS.map((item) => (
                <React.Fragment key={item.name}>
                  {item.children ? (
                    <div className="space-y-1 pt-1">
                      <div className="px-3 py-1.5 text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                        {item.name}
                      </div>
                      <div className="pl-3 space-y-1 border-l border-[var(--border-subtle)] ml-3">
                        {item.children.map((child) => {
                          const active = location.pathname === child.href;
                          return (
                            <Link
                              key={child.name}
                              to={child.href}
                              onClick={closeMobileMenu}
                              className={cn(
                                'block px-3 py-2 rounded-md text-sm font-medium transition-colors',
                                active
                                  ? 'bg-[var(--bg-primary)] dark:bg-[var(--bg-surface)] text-[var(--text-primary)] dark:text-[var(--accent-yellow)] font-bold'
                                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-primary)] dark:hover:bg-[var(--bg-surface)]'
                              )}
                            >
                              {child.name}
                            </Link>
                          );
                        })}
                      </div>
                    </div>
                  ) : (
                    <Link
                      to={item.href}
                      onClick={closeMobileMenu}
                      className={cn(
                        'block px-3 py-2.5 rounded-md text-base transition-colors',
                        isRouteActive(item.href)
                          ? 'bg-[var(--bg-primary)] dark:bg-[var(--bg-surface)] text-[var(--text-primary)] dark:text-[var(--accent-yellow)] font-bold'
                          : 'font-medium text-[var(--text-primary)] hover:bg-[var(--bg-primary)] dark:hover:bg-[var(--bg-surface)]'
                      )}
                    >
                      {item.name}
                    </Link>
                  )}
                </React.Fragment>
              ))}

              <div className="pt-4 mt-2 border-t border-[var(--border-subtle)] space-y-2">
                {currentUser ? (
                  isAccountActivated ? (
                    <>
                      {isAdmin && (
                        <Link
                          to="/admin"
                          onClick={closeMobileMenu}
                          className="block w-full text-center px-4 py-2.5 rounded-md bg-[var(--accent-yellow)] hover:bg-[var(--accent-hover)] text-[var(--accent-text)] text-sm font-bold uppercase tracking-wider"
                        >
                          Admin Portal
                        </Link>
                      )}
                      <Link
                        to="/dashboard"
                        onClick={closeMobileMenu}
                        className="block w-full text-center px-4 py-2.5 bg-[#0F172A] dark:bg-[var(--bg-surface)] border border-transparent dark:border-[var(--border-subtle)] rounded-md text-sm font-semibold text-[#F8FAFC]"
                      >
                        Dashboard
                      </Link>
                    </>
                  ) : (
                    <Link
                      to="/verify-email"
                      onClick={closeMobileMenu}
                      className="block w-full text-center px-4 py-2.5 rounded-md bg-[var(--accent-yellow)] hover:bg-[var(--accent-hover)] text-[var(--accent-text)] text-sm font-bold uppercase tracking-wider"
                    >
                      {requiresInactivityVerification
                        ? 'Verify Account to Continue'
                        : 'Verify Email to Activate'}
                    </Link>
                  )
                ) : (
                  <div className="grid grid-cols-2 gap-2.5">
                    <Link
                      to="/login"
                      onClick={closeMobileMenu}
                      className="block w-full text-center px-4 py-2.5 border border-[var(--border-subtle)] rounded-md text-sm font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-primary)] dark:hover:bg-[var(--bg-surface)]"
                    >
                      Sign In
                    </Link>
                    <Link
                      to="/enquiry"
                      onClick={closeMobileMenu}
                      className="block w-full text-center px-4 py-2.5 rounded-md text-sm font-bold bg-[var(--accent-yellow)] hover:bg-[var(--accent-hover)] text-[var(--accent-text)]"
                    >
                      Get a Quote
                    </Link>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </header>
    </>
  );
});

export default Navbar;
