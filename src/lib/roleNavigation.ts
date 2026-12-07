import { CanonicalRole, normalizeToCanonicalRole } from './rbac';
import { SidebarCategory } from './sidebarConfig';

export type WorkspaceRole = Exclude<CanonicalRole, 'ADMIN'>;

export const WORKSPACE_ROLE_PATHS: Record<CanonicalRole, string> = {
  ADMIN: '/admin',
  CLIENT: '/dashboard/client',
  EMPLOYEE: '/dashboard/employee',
  MENTOR: '/dashboard/mentor',
  INTERN_STUDENT: '/dashboard/student',
};

export const WORKSPACE_ROLE_DESCRIPTIONS: Record<
  WorkspaceRole,
  {
    portalName: string;
    heading: string;
    summary: string;
  }
> = {
  CLIENT: {
    portalName: 'Client Workspace',
    heading: 'Client Portal',
    summary: 'Projects, deliverable approvals, invoices, documents, and support.',
  },
  EMPLOYEE: {
    portalName: 'Employee Workspace',
    heading: 'Employee Portal',
    summary: 'Sprint tasks, assigned projects, attendance, leave, and performance.',
  },
  MENTOR: {
    portalName: 'Mentor Workspace',
    heading: 'Mentor Portal',
    summary: 'Assigned interns, assignment reviews, evaluations, and mentoring sessions.',
  },
  INTERN_STUDENT: {
    portalName: 'Intern / Student Workspace',
    heading: 'Student & Intern Portal',
    summary: 'Assignments, attendance, mentor evaluations, certificates, and applications.',
  },
};

/**
 * Returns the canonical workspace base route for any user role.
 */
export function getRoleDashboardBasePath(role?: string | null): string {
  const canonical = normalizeToCanonicalRole(role);
  return WORKSPACE_ROLE_PATHS[canonical] || '/dashboard/client';
}

/**
 * Identifies which WorkspaceRole a /dashboard/* pathname targets, if any.
 */
export function resolveRoleFromDashboardPath(pathname: string): WorkspaceRole | null {
  const normalized = (pathname || '').toLowerCase();
  if (normalized.startsWith('/dashboard/client')) return 'CLIENT';
  if (normalized.startsWith('/dashboard/employee')) return 'EMPLOYEE';
  if (normalized.startsWith('/dashboard/mentor')) return 'MENTOR';
  if (
    normalized.startsWith('/dashboard/student') ||
    normalized.startsWith('/dashboard/intern')
  ) {
    return 'INTERN_STUDENT';
  }
  return null;
}

/**
 * Evaluates whether a user with the given actual/effective canonical role is
 * authorized to enter a dedicated role workspace route.
 */
export function canAccessRoleWorkspace(params: {
  requiredRole: WorkspaceRole;
  actualRole: CanonicalRole;
  simulatedRole?: CanonicalRole | null;
  allowAdminSimulation?: boolean;
}): boolean {
  const {
    requiredRole,
    actualRole,
    simulatedRole = null,
    allowAdminSimulation = true,
  } = params;

  if (actualRole === requiredRole) {
    return true;
  }

  if (
    allowAdminSimulation &&
    actualRole === 'ADMIN' &&
    (!simulatedRole || simulatedRole === requiredRole)
  ) {
    return true;
  }

  return false;
}

/**
 * Collects the permitted ?tab= keys from a role's RBAC-resolved sidebar categories.
 */
export function extractAuthorizedTabs(categories: SidebarCategory[]): Set<string> {
  const allowed = new Set<string>(['overview', 'profile']);
  for (const category of categories) {
    for (const item of category.items) {
      if (item.tab) {
        allowed.add(item.tab);
      }
    }
  }
  return allowed;
}

/**
 * Checks whether a requested ?tab= parameter is authorized for the current workspace.
 */
export function isTabAuthorizedForWorkspace(
  requestedTab: string | null | undefined,
  allowedTabs: Set<string>
): boolean {
  if (!requestedTab || requestedTab === 'overview') return true;
  return allowedTabs.has(requestedTab);
}
