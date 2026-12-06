import React, { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Menu, X, ChevronDown, User as UserIcon, ArrowRight } from 'lucide-react';
import { Container } from './ui/Container';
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
  { name: 'About', href: '/about' },
  {
    name: 'Solutions',
    href: '/solutions/software',
    children: [
      { name: 'Software Solutions', href: '/solutions/software' },
      { name: 'Hardware & IoT', href: '/solutions/hardware' },
      { name: 'AI/ML Solutions', href: '/solutions/ai-ml' },
      { name: 'Research Services', href: '/services/research' },
    ],
  },
  { name: 'Projects', href: '/projects' },
  { name: 'Careers', href: '/careers' },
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
      return warm(() => import('../pages/Projects'));
    case '/internships':
      return warm(() => import('../pages/Internships'));
    case '/internships/apply':
      return warm(() => import('../pages/InternshipRegistration'));
    case '/careers':
    case '/career':
      return warm(() => import('../pages/Careers'));
    case '/contact':
      return warm(() => import('../pages/Contact'));
    case '/enquiry':
      return warm(() => import('../pages/Enquiry'));
    case '/login':
      return warm(() => import('../pages/auth/Login'));
  }
}

export const Navbar = React.memo(function Navbar() {
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const location = useLocation();
  const { currentUser, userProfile, isAdmin } = useAuth();
  const { settings } = useWebsiteSettings();

  // Hide public Navbar on Admin and User Dashboard Portal routes where workspace layouts manage their own header
  if (location.pathname.startsWith('/admin') || location.pathname.startsWith('/dashboard')) {
    return null;
  }

  const toggleMobileMenu = () => setIsMobileMenuOpen((prev) => !prev);
  const closeMobileMenu = () => setIsMobileMenuOpen(false);

  const primaryColor = settings?.theme?.primary || '#F5B800';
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
        <div
          className="w-full text-xs py-1.5 px-3 transition-colors border-b border-white/10"
          style={{
            backgroundColor: announcement.bgColor || '#1D2939',
            color: announcement.textColor || '#FFFFFF',
          }}
        >
          <Container>
            <div className="flex items-center justify-center gap-2 text-center flex-wrap font-medium">
              <span>{announcement.text}</span>
              {announcement.linkText && (
                <Link
                  to={announcement.linkUrl || '/careers'}
                  onMouseEnter={() => preloadPublicRoute(announcement.linkUrl || '/careers')}
                  className="underline underline-offset-4 font-bold inline-flex items-center gap-1 hover:opacity-90 transition-opacity ml-1 text-[#F5B800]"
                >
                  {announcement.linkText}
                  <ArrowRight className="w-3.5 h-3.5 inline" />
                </Link>
              )}
            </div>
          </Container>
        </div>
      )}

      <header className="sticky top-0 left-0 right-0 z-50 w-full max-w-[100vw] border-b border-[var(--border-color)] bg-[var(--bg-navbar)] backdrop-blur-md transition-colors">
        <Container>
          <div className="flex h-16 items-center justify-between gap-2 sm:gap-4 min-w-0">
            {/* Brand Identity Lockup */}
            <div className="flex items-center shrink-0">
              <Link
                to="/"
                onMouseEnter={() => preloadPublicRoute('/')}
                className="flex items-center gap-2 sm:gap-2.5 focus:outline-none shrink-0"
                onClick={closeMobileMenu}
              >
                <img
                  src={settings?.logoUrl || '/logo.png'}
                  alt={settings?.brandName || 'Sricore Solutions Logo'}
                  className="h-8 sm:h-9 w-auto object-contain shrink-0"
                  decoding="async"
                  onError={(e) => {
                    (e.target as HTMLElement).style.display = 'none';
                  }}
                />
                <span className="text-base sm:text-lg md:text-xl font-extrabold tracking-tight text-[var(--text-primary)] flex items-baseline gap-1 whitespace-nowrap">
                  {(() => {
                    const { primary, accent } = formatBrandParts(settings?.brandName);
                    return (
                      <>
                        <span>{primary}</span>
                        {accent && (
                          <span style={{ color: primaryColor }}>{accent}</span>
                        )}
                      </>
                    );
                  })()}
                </span>
              </Link>
            </div>

            {/* Desktop Navigation Links (Home, Services, About, Contact & Practice Areas) */}
            <nav
              aria-label="Primary Navigation"
              className="hidden md:flex items-center space-x-1 lg:space-x-2"
            >
              {PRIMARY_NAV_LINKS.map((item) => {
                if (item.children) {
                  const isChildActive = item.children.some(
                    (child) => location.pathname === child.href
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
                            ? 'font-bold text-[var(--text-primary)] border-b-2 border-[#F5B800] rounded-none'
                            : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] rounded-md hover:bg-[var(--bg-hover)]'
                        )}
                      >
                        <span>{item.name}</span>
                        <ChevronDown className="h-4 w-4 opacity-75" />
                      </button>
                      <div className="absolute left-0 mt-1 w-52 bg-[var(--bg-card)] border border-[var(--border-color)] rounded-lg shadow-lg opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all duration-150 z-50">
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
                                    ? 'font-bold text-[var(--text-primary)] dark:text-[#F5B800] bg-[var(--bg-hover)]'
                                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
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
                        ? 'font-bold text-[var(--text-primary)] border-b-2 border-[#F5B800] rounded-none'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] rounded-md hover:bg-[var(--bg-hover)]'
                    )}
                  >
                    {item.name}
                  </Link>
                );
              })}
            </nav>

            {/* Desktop Utility & Auth Actions */}
            <div className="hidden md:flex items-center space-x-2.5 shrink-0">
              {currentUser ? (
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
                      className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-md bg-[#F5B800] hover:bg-[#DCA500] text-[#101828] uppercase tracking-wider transition-colors shadow-xs whitespace-nowrap"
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
                    className="inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-semibold rounded-md text-white bg-[#101828] dark:bg-[#19283D] border border-transparent dark:border-[#263449] hover:bg-[#1D2939] dark:hover:bg-[#24344A] transition-colors whitespace-nowrap"
                  >
                    <UserIcon className="w-4 h-4 text-[#F5B800]" />
                    <span>{userProfile?.firstName || 'Dashboard'}</span>
                  </Link>
                </div>
              ) : (
                <div className="flex items-center gap-2">
                  <Link
                    to="/login"
                    className="inline-flex items-center justify-center px-3.5 py-2 text-sm font-semibold rounded-md text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors whitespace-nowrap"
                  >
                    Sign In
                  </Link>
                  <Link
                    to="/enquiry"
                    className="inline-flex items-center justify-center px-4 py-2 text-xs font-bold uppercase tracking-wider rounded-md bg-[#F5B800] hover:bg-[#DCA500] text-[#101828] shadow-xs transition-colors whitespace-nowrap"
                  >
                    Get a Quote
                  </Link>
                </div>
              )}
            </div>

            {/* Mobile Toggle Controls */}
            <div className="flex md:hidden items-center gap-2 shrink-0 ml-auto">
              <button
                type="button"
                onClick={toggleMobileMenu}
                aria-expanded={isMobileMenuOpen}
                aria-label="Toggle navigation menu"
                className="inline-flex items-center justify-center min-h-[42px] min-w-[42px] p-2 rounded-lg border border-[var(--border-color)] text-[var(--text-primary)] hover:bg-[var(--bg-hover)] focus:outline-none transition-colors"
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
          <div className="md:hidden border-t border-[var(--border-color)] bg-[var(--bg-navbar)] shadow-xl">
            <div className="px-4 pt-3 pb-5 space-y-1 max-h-[82vh] overflow-y-auto">
              {PRIMARY_NAV_LINKS.map((item) => (
                <React.Fragment key={item.name}>
                  {item.children ? (
                    <div className="space-y-1 pt-1">
                      <div className="px-3 py-1.5 text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                        {item.name}
                      </div>
                      <div className="pl-3 space-y-1 border-l border-[var(--border-color)] ml-3">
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
                                  ? 'bg-[var(--bg-hover)] text-[var(--text-primary)] dark:text-[#F5B800] font-bold'
                                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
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
                          ? 'bg-[var(--bg-hover)] text-[var(--text-primary)] dark:text-[#F5B800] font-bold'
                          : 'font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
                      )}
                    >
                      {item.name}
                    </Link>
                  )}
                </React.Fragment>
              ))}

              <div className="pt-4 mt-2 border-t border-[var(--border-color)] space-y-2">
                {currentUser ? (
                  <>
                    {isAdmin && (
                      <Link
                        to="/admin"
                        onClick={closeMobileMenu}
                        className="block w-full text-center px-4 py-2.5 rounded-md bg-[#F5B800] text-[#101828] text-sm font-bold uppercase tracking-wider"
                      >
                        Admin Portal
                      </Link>
                    )}
                    <Link
                      to="/dashboard"
                      onClick={closeMobileMenu}
                      className="block w-full text-center px-4 py-2.5 bg-[#101828] dark:bg-[#19283D] border border-transparent dark:border-[#263449] rounded-md text-sm font-semibold text-white"
                    >
                      Dashboard
                    </Link>
                  </>
                ) : (
                  <div className="grid grid-cols-2 gap-2.5">
                    <Link
                      to="/login"
                      onClick={closeMobileMenu}
                      className="block w-full text-center px-4 py-2.5 border border-[var(--border-color)] rounded-md text-sm font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                    >
                      Sign In
                    </Link>
                    <Link
                      to="/enquiry"
                      onClick={closeMobileMenu}
                      className="block w-full text-center px-4 py-2.5 rounded-md text-sm font-bold bg-[#F5B800] text-[#101828]"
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
