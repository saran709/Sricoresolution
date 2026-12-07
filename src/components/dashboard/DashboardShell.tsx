import React from 'react';
import { Navigate, useLocation, useSearchParams } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { useRBAC } from '../../contexts/RBACContext';
import { useWebsiteSettings } from '../../contexts/WebsiteSettingsContext';
import { RoleGreetingHeader } from './RoleGreetingHeader';
import {
  DashboardModuleSkeleton,
  DashboardSuspense,
} from '../ui/DashboardSuspense';
import { CanonicalRole, normalizeToCanonicalRole } from '../../lib/rbac';
import {
  canAccessRoleWorkspace,
  extractAuthorizedTabs,
  getRoleDashboardBasePath,
  isTabAuthorizedForWorkspace,
  resolveRoleFromDashboardPath,
  WORKSPACE_ROLE_DESCRIPTIONS,
  WorkspaceRole,
} from '../../lib/roleNavigation';
import { getRoleSidebarCategories } from '../../lib/sidebarConfig';
import { useSidebarNavigationQuery } from '../../hooks/useDashboardQueries';

// Lazy-load role dashboards and workspace sub-modules so users only download their active chunk
const EmployeeDashboard = React.lazy(() => import('../../pages/dashboard/roles/EmployeeDashboard'));
const MentorDashboard = React.lazy(() => import('../../pages/dashboard/roles/MentorDashboard'));
const InternDashboard = React.lazy(() => import('../../pages/dashboard/roles/InternDashboard'));
const ClientDashboard = React.lazy(() => import('../../pages/dashboard/roles/ClientDashboard'));
const CandidateDashboard = React.lazy(() => import('../../pages/dashboard/roles/CandidateDashboard'));
const UserProfile = React.lazy(() =>
  import('../user/UserProfile').then((m) => ({ default: m.UserProfile }))
);
const ProjectTracker = React.lazy(() =>
  import('./ProjectTracker').then((m) => ({ default: m.ProjectTracker }))
);
const WorkspaceGuide = React.lazy(() =>
  import('./WorkspaceGuide').then((m) => ({ default: m.WorkspaceGuide }))
);
const StructuredOperationsPipeline = React.lazy(() =>
  import('./StructuredOperationsPipeline').then((m) => ({
    default: m.StructuredOperationsPipeline,
  }))
);

export interface DashboardShellProps {
  /**
   * Optional explicit target role when mounted on a dedicated role route
   * (/dashboard/client, /dashboard/employee, /dashboard/mentor, /dashboard/student).
   */
  forcedRole?: WorkspaceRole;
}

/**
 * Core Dashboard Shell for Clients, Employees, Mentors, and Students / Interns.
 * Enforces Firebase AuthContext + RBACContext role-based navigation guards,
 * tab-level permission validation, and unified workspace tab switching.
 */
export function DashboardShell({ forcedRole }: DashboardShellProps) {
  const {
    userProfile,
    currentUser,
    loading,
    profileLoading,
    isEmailVerified,
    isAccountActivated,
  } = useAuth();
  const {
    activeRole,
    actualRole,
    simulatedRole,
    rbacConfig,
    suspended,
    expired,
  } = useRBAC();
  const { settings } = useWebsiteSettings();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = searchParams.get('tab');

  const routeTargetRole = forcedRole || resolveRoleFromDashboardPath(location.pathname);
  const resolvedRole: CanonicalRole =
    routeTargetRole ||
    activeRole ||
    normalizeToCanonicalRole(userProfile?.canonicalRole || userProfile?.role);

  const { data: cachedSidebar } = useSidebarNavigationQuery({
    role: resolvedRole,
    rbacConfig,
    permissionOverrides:
      simulatedRole && actualRole === 'ADMIN'
        ? undefined
        : (userProfile?.permissionOverrides as Record<string, boolean> | undefined),
    limitOverrides:
      simulatedRole && actualRole === 'ADMIN'
        ? undefined
        : (userProfile?.limitOverrides as Record<string, any> | undefined),
    suspended,
  });

  if (loading || (currentUser && profileLoading)) {
    return (
      <DashboardModuleSkeleton
        variant="page"
        label="Loading role dashboard shell..."
      />
    );
  }

  // 1. Firebase Authentication Guard
  if (!currentUser || currentUser.isAnonymous) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  // 2. Email Verification & Account Activation Guard
  if (
    !isEmailVerified ||
    !isAccountActivated ||
    userProfile?.status === 'pending_verification' ||
    (actualRole !== 'ADMIN' && (suspended || expired))
  ) {
    return <Navigate to="/verify-email" state={{ from: location }} replace />;
  }

  // 3. Dedicated Role Route Navigation Guard (/dashboard/client, /dashboard/employee, /dashboard/mentor, /dashboard/student)
  if (routeTargetRole) {
    const allowed = canAccessRoleWorkspace({
      requiredRole: routeTargetRole,
      actualRole,
      simulatedRole,
      allowAdminSimulation: true,
    });
    if (!allowed) {
      return (
        <Navigate
          to="/unauthorized"
          state={{ from: location, requiredRole: routeTargetRole }}
          replace
        />
      );
    }
  } else if (actualRole === 'ADMIN' && !simulatedRole) {
    // True ADMIN visiting bare /dashboard without simulation redirects to /admin
    return <Navigate to="/admin" replace />;
  }

  // 4. Tab-Level Permission Guard: redirect unauthorized ?tab= queries back to overview
  const roleCategories =
    cachedSidebar?.categories || getRoleSidebarCategories(resolvedRole);
  const allowedTabs = extractAuthorizedTabs(roleCategories);
  if (!isTabAuthorizedForWorkspace(activeTab, allowedTabs)) {
    return (
      <Navigate
        to={`${location.pathname}?tab=overview`}
        replace
      />
    );
  }

  const workspaceRole: WorkspaceRole =
    resolvedRole === 'ADMIN' ? 'CLIENT' : resolvedRole;
  const roleDescriptor = WORKSPACE_ROLE_DESCRIPTIONS[workspaceRole];
  const canonicalRolePath = getRoleDashboardBasePath(workspaceRole);

  const displayName =
    userProfile?.firstName || userProfile?.lastName
      ? `${userProfile?.firstName || ''} ${userProfile?.lastName || ''}`.trim()
      : currentUser?.email || undefined;

  const primaryTabs = roleCategories
    .flatMap((category) => category.items)
    .filter((item) => Boolean(item.tab));

  const currentResolvedTab = activeTab || 'overview';

  const handleSelectTab = (tabKey: string) => {
    const next = new URLSearchParams(searchParams);
    next.set('tab', tabKey);
    setSearchParams(next);
  };

  const renderRoleWorkspace = () => {
    switch (workspaceRole) {
      case 'EMPLOYEE':
        return <EmployeeDashboard />;
      case 'MENTOR':
        return <MentorDashboard />;
      case 'INTERN_STUDENT':
        if (
          activeTab === 'applications' ||
          activeTab === 'documents' ||
          activeTab === 'notifications'
        ) {
          return <CandidateDashboard />;
        }
        return <InternDashboard />;
      case 'CLIENT':
      default:
        return <ClientDashboard />;
    }
  };

  return (
    <div className="space-y-6" data-workspace-role={workspaceRole}>
      {/* Personalized Role Greeting Header */}
      <RoleGreetingHeader
        role={workspaceRole}
        displayName={displayName}
        logoUrl={settings?.logoUrl || '/logo.png'}
        isSimulated={Boolean(simulatedRole || (actualRole === 'ADMIN' && routeTargetRole))}
        rightSlot={
          <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <span className="font-medium text-slate-700 dark:text-slate-200">
              {roleDescriptor.heading}
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
              {canonicalRolePath}
            </span>
          </div>
        }
      />

      {/* Role-Scoped Interactive Module Navigation Strip */}
      {primaryTabs.length > 0 && (
        <nav
          aria-label={`${roleDescriptor.portalName} quick navigation`}
          className="flex items-center gap-1 overflow-x-auto p-1.5 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800"
        >
          {primaryTabs.map((item) => {
            const tabKey = item.tab || 'overview';
            const isSelected = currentResolvedTab === tabKey;
            const Icon = item.icon;
            return (
              <button
                key={tabKey}
                type="button"
                onClick={() => handleSelectTab(tabKey)}
                className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  isSelected
                    ? 'bg-[#101828] text-[#F5B800] dark:bg-[#F5B800] dark:text-[#101828]'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{item.name}</span>
              </button>
            );
          })}
        </nav>
      )}

      {/* Structured 5-Stage Standard Operating Procedure Pipeline (visible on overview) */}
      {(!activeTab || activeTab === 'overview') && (
        <DashboardSuspense variant="panel" moduleName="Structured Operations Pipeline">
          <StructuredOperationsPipeline role={workspaceRole} />
        </DashboardSuspense>
      )}

      {/* Role-Specific Dismissible Quick Start Guide (visible on overview & reopenable anytime) */}
      {(!activeTab || activeTab === 'overview') && (
        <DashboardSuspense variant="panel" moduleName="Quick Start Guide">
          <WorkspaceGuide role={workspaceRole} />
        </DashboardSuspense>
      )}

      {/* Dedicated Sidebar Views: My Profile or Project Tracker */}
      {activeTab === 'profile' ? (
        <DashboardSuspense variant="panel" moduleName="User Profile">
          <UserProfile />
        </DashboardSuspense>
      ) : activeTab === 'portfolio' ? (
        <DashboardSuspense variant="table" moduleName="Project Tracker">
          <ProjectTracker />
        </DashboardSuspense>
      ) : (
        <div className="space-y-6">
          <DashboardSuspense variant="page" moduleName="Role Workspace">
            {renderRoleWorkspace()}
          </DashboardSuspense>

          {/* Show Real-Time Project Tracker on Overview for Organizational Members & Clients */}
          {(!activeTab || activeTab === 'overview') && (
            <div className="pt-2">
              <DashboardSuspense variant="table" moduleName="Project Tracker">
                <ProjectTracker />
              </DashboardSuspense>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default DashboardShell;
