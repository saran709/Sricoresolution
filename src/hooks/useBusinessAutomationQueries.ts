import { useQuery } from '@tanstack/react-query';
import { collection, getDocs, limit, orderBy, query } from 'firebase/firestore';
import { auth, db } from '../lib/firebase';
import { handleFirestoreError, OperationType } from '../lib/firebaseError';
import { queryClient } from '../lib/queryClient';
import { isLowReadModeActive, trackFirestoreRead } from '../lib/resourceQuotaTracker';
import {
  AutomationLog,
  BusinessExpense,
  InternshipApplication,
  Invoice,
  PayrollRecord,
  Quotation,
  ResourceUsageSnapshot,
  ServiceSubscription,
} from '../types';

export const businessQueryKeys = {
  quotations: ['admin', 'quotations'] as const,
  invoices: ['admin', 'invoices'] as const,
  expenses: ['admin', 'expenses'] as const,
  payrollRecords: ['admin', 'payrollRecords'] as const,
  subscriptions: ['admin', 'subscriptions'] as const,
  automationLogs: ['admin', 'automationLogs'] as const,
  resourceUsage: ['admin', 'resourceUsage'] as const,
  internshipApplications: ['admin', 'internship_applications'] as const,
};

function getStaleTime(baseMs: number): number {
  return isLowReadModeActive() ? baseMs * 3 : baseMs;
}

async function safeBoundedList<T>(
  collectionName: string,
  orderField: string,
  maxDocs: number
): Promise<T[]> {
  try {
    try {
      const snap = await getDocs(
        query(collection(db, collectionName), orderBy(orderField, 'desc'), limit(maxDocs))
      );
      trackFirestoreRead(Math.max(1, snap.size));
      return snap.docs.map((d) => ({ id: d.id, ...d.data() } as T));
    } catch {
      const fallbackSnap = await getDocs(query(collection(db, collectionName), limit(maxDocs)));
      trackFirestoreRead(Math.max(1, fallbackSnap.size));
      return fallbackSnap.docs.map((d) => ({ id: d.id, ...d.data() } as T));
    }
  } catch (error: any) {
    const code = String(error?.code || error?.message || '').toLowerCase();
    if (code.includes('permission-denied') || code.includes('unavailable')) {
      return [];
    }
    handleFirestoreError(error, OperationType.LIST, collectionName, auth);
  }
}

export function fetchAdminQuotations() {
  return safeBoundedList<Quotation>('quotations', 'createdAt', 250);
}

export function fetchAdminInvoices() {
  return safeBoundedList<Invoice>('invoices', 'createdAt', 300);
}

export function fetchAdminExpenses() {
  return safeBoundedList<BusinessExpense>('expenses', 'expenseDate', 300);
}

export function fetchAdminPayrollRecords() {
  return safeBoundedList<PayrollRecord>('payrollRecords', 'periodMonth', 300);
}

export function fetchAdminSubscriptions() {
  return safeBoundedList<ServiceSubscription>('subscriptions', 'renewalDate', 200);
}

export function fetchAdminAutomationLogs() {
  return safeBoundedList<AutomationLog>('automationLogs', 'executedAt', 100);
}

export function fetchAdminResourceUsage() {
  return safeBoundedList<ResourceUsageSnapshot>('resourceUsage', 'dateKey', 30);
}

export function fetchAdminInternshipApplications() {
  return safeBoundedList<InternshipApplication>('internship_applications', 'createdAt', 300);
}

export function useAdminQuotations(enabled = true) {
  return useQuery({
    queryKey: businessQueryKeys.quotations,
    enabled,
    queryFn: fetchAdminQuotations,
    staleTime: getStaleTime(1000 * 60 * 5),
  });
}

export function useAdminInvoices(enabled = true) {
  return useQuery({
    queryKey: businessQueryKeys.invoices,
    enabled,
    queryFn: fetchAdminInvoices,
    staleTime: getStaleTime(1000 * 60 * 5),
  });
}

export function useAdminExpenses(enabled = true) {
  return useQuery({
    queryKey: businessQueryKeys.expenses,
    enabled,
    queryFn: fetchAdminExpenses,
    staleTime: getStaleTime(1000 * 60 * 5),
  });
}

export function useAdminPayrollRecords(enabled = true) {
  return useQuery({
    queryKey: businessQueryKeys.payrollRecords,
    enabled,
    queryFn: fetchAdminPayrollRecords,
    staleTime: getStaleTime(1000 * 60 * 5),
  });
}

export function useAdminSubscriptions(enabled = true) {
  return useQuery({
    queryKey: businessQueryKeys.subscriptions,
    enabled,
    queryFn: fetchAdminSubscriptions,
    staleTime: getStaleTime(1000 * 60 * 5),
  });
}

export function useAdminAutomationLogs(enabled = true) {
  return useQuery({
    queryKey: businessQueryKeys.automationLogs,
    enabled,
    queryFn: fetchAdminAutomationLogs,
    staleTime: getStaleTime(1000 * 60 * 3),
  });
}

export function useAdminResourceUsage(enabled = true) {
  return useQuery({
    queryKey: businessQueryKeys.resourceUsage,
    enabled,
    queryFn: fetchAdminResourceUsage,
    staleTime: getStaleTime(1000 * 60 * 5),
  });
}

export function useAdminInternshipApplications(enabled = true) {
  return useQuery({
    queryKey: businessQueryKeys.internshipApplications,
    enabled,
    queryFn: fetchAdminInternshipApplications,
    staleTime: getStaleTime(1000 * 60 * 5),
  });
}

export function invalidateBusinessCaches(
  keys: Array<keyof typeof businessQueryKeys> = [
    'quotations',
    'invoices',
    'expenses',
    'payrollRecords',
    'subscriptions',
    'automationLogs',
    'resourceUsage',
    'internshipApplications',
  ]
) {
  keys.forEach((key) => {
    void queryClient.invalidateQueries({ queryKey: businessQueryKeys[key] });
  });
}
