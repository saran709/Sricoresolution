import { useQuery } from '@tanstack/react-query';
import { collection, getDocs, limit, orderBy, query, where } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { queryClient } from '../lib/queryClient';
import { trackFirestoreRead } from '../lib/resourceQuotaTracker';
import {
  CommissionRecord,
  ConsultationBooking,
  ConsultationService,
  DigitalEntitlement,
  DigitalProduct,
  MaintenancePlan,
  ProductOrder,
  Quotation,
  ReferralPartner,
  ReferralTransaction,
  ServiceSubscription,
  SoftwareProduct,
  TrainingEnrolment,
  TrainingProgram,
} from '../types';
import {
  DEFAULT_CONSULTATION_SERVICES,
  DEFAULT_DIGITAL_PRODUCTS,
  DEFAULT_MAINTENANCE_PLANS,
  DEFAULT_SOFTWARE_PRODUCTS,
  DEFAULT_TRAINING_PROGRAMS,
} from '../data/revenueCatalogData';

export const revenueQueryKeys = {
  softwareProducts: ['revenue', 'software_products'] as const,
  digitalProducts: ['revenue', 'digital_products'] as const,
  maintenancePlans: ['revenue', 'maintenance_plans'] as const,
  trainingPrograms: ['revenue', 'training_programs'] as const,
  consultationServices: ['revenue', 'consultation_services'] as const,
  customerWorkspace: (uid: string) => ['revenue', 'customer', uid] as const,
  adminOrders: ['revenue', 'admin', 'product_orders'] as const,
  adminBookings: ['revenue', 'admin', 'consultation_bookings'] as const,
  adminEnrolments: ['revenue', 'admin', 'training_enrolments'] as const,
  adminEntitlements: ['revenue', 'admin', 'digital_entitlements'] as const,
  adminPartners: ['revenue', 'admin', 'referral_partners'] as const,
  adminReferralTx: ['revenue', 'admin', 'referral_transactions'] as const,
  adminCommissions: ['revenue', 'admin', 'commission_records'] as const,
};

export function invalidateRevenueCaches(uid?: string) {
  queryClient.invalidateQueries({ queryKey: ['revenue'] });
  if (uid) {
    queryClient.invalidateQueries({ queryKey: revenueQueryKeys.customerWorkspace(uid) });
  }
}

async function fetchCatalogWithFallback<T extends { id?: string; slug: string }>(
  collectionName: string,
  defaults: T[],
  activeStatuses: string[] = ['active']
): Promise<T[]> {
  try {
    const q = query(
      collection(db, collectionName),
      where('status', 'in', activeStatuses),
      limit(50)
    );
    const snap = await getDocs(q);
    trackFirestoreRead(Math.max(1, snap.size));
    if (snap.empty) return defaults;
    const firestoreItems = snap.docs.map((d) => ({ id: d.id, ...(d.data() as any) } as T));
    const slugSet = new Set(firestoreItems.map((i) => i.slug));
    // Merge defaults that haven't been customized yet so public catalog is always complete
    return [...firestoreItems, ...defaults.filter((d) => !slugSet.has(d.slug))];
  } catch {
    return defaults;
  }
}

export function useSoftwareProductsCatalog() {
  return useQuery({
    queryKey: revenueQueryKeys.softwareProducts,
    queryFn: () =>
      fetchCatalogWithFallback<SoftwareProduct>(
        'software_products',
        DEFAULT_SOFTWARE_PRODUCTS,
        ['active', 'coming_soon']
      ),
    staleTime: 10 * 60 * 1000,
  });
}

export function useDigitalProductsCatalog() {
  return useQuery({
    queryKey: revenueQueryKeys.digitalProducts,
    queryFn: () =>
      fetchCatalogWithFallback<DigitalProduct>(
        'digital_products',
        DEFAULT_DIGITAL_PRODUCTS,
        ['active']
      ),
    staleTime: 10 * 60 * 1000,
  });
}

export function useMaintenancePlansCatalog() {
  return useQuery({
    queryKey: revenueQueryKeys.maintenancePlans,
    queryFn: () =>
      fetchCatalogWithFallback<MaintenancePlan>(
        'maintenance_plans',
        DEFAULT_MAINTENANCE_PLANS,
        ['active']
      ),
    staleTime: 10 * 60 * 1000,
  });
}

export function useTrainingProgramsCatalog() {
  return useQuery({
    queryKey: revenueQueryKeys.trainingPrograms,
    queryFn: () =>
      fetchCatalogWithFallback<TrainingProgram>(
        'training_programs',
        DEFAULT_TRAINING_PROGRAMS,
        ['active', 'upcoming']
      ),
    staleTime: 10 * 60 * 1000,
  });
}

export function useConsultationServicesCatalog() {
  return useQuery({
    queryKey: revenueQueryKeys.consultationServices,
    queryFn: () =>
      fetchCatalogWithFallback<ConsultationService>(
        'consultation_services',
        DEFAULT_CONSULTATION_SERVICES,
        ['active']
      ),
    staleTime: 10 * 60 * 1000,
  });
}

export interface CustomerRevenueWorkspace {
  orders: ProductOrder[];
  entitlements: DigitalEntitlement[];
  enrolments: TrainingEnrolment[];
  bookings: ConsultationBooking[];
  quotations: Quotation[];
  subscriptions: ServiceSubscription[];
  partnerProfile: ReferralPartner | null;
  referralTransactions: ReferralTransaction[];
  commissionRecords: CommissionRecord[];
}

export function useCustomerRevenueWorkspace(uid?: string) {
  return useQuery<CustomerRevenueWorkspace>({
    queryKey: revenueQueryKeys.customerWorkspace(uid || 'anonymous'),
    enabled: Boolean(uid),
    staleTime: 2 * 60 * 1000,
    queryFn: async () => {
      if (!uid) {
        return {
          orders: [],
          entitlements: [],
          enrolments: [],
          bookings: [],
          quotations: [],
          subscriptions: [],
          partnerProfile: null,
          referralTransactions: [],
          commissionRecords: [],
        };
      }

      const safeGet = async <T,>(qRef: ReturnType<typeof query>): Promise<T[]> => {
        try {
          const snap = await getDocs(qRef);
          trackFirestoreRead(Math.max(1, snap.size));
          return snap.docs.map((d) => ({ id: d.id, ...(d.data() as any) } as T));
        } catch {
          return [];
        }
      };

      const [
        orders,
        entitlements,
        enrolments,
        bookings,
        quotations,
        subscriptions,
        partners,
        referralTransactions,
        commissionRecords,
      ] = await Promise.all([
        safeGet<ProductOrder>(
          query(collection(db, 'product_orders'), where('userId', '==', uid), limit(60))
        ),
        safeGet<DigitalEntitlement>(
          query(
            collection(db, 'digital_entitlements'),
            where('userId', '==', uid),
            where('status', '==', 'active'),
            limit(60)
          )
        ),
        safeGet<TrainingEnrolment>(
          query(collection(db, 'training_enrolments'), where('userId', '==', uid), limit(40))
        ),
        safeGet<ConsultationBooking>(
          query(collection(db, 'consultation_bookings'), where('userId', '==', uid), limit(40))
        ),
        safeGet<Quotation>(
          query(collection(db, 'quotations'), where('clientId', '==', uid), limit(40))
        ),
        safeGet<ServiceSubscription>(
          query(collection(db, 'subscriptions'), where('clientId', '==', uid), limit(40))
        ),
        safeGet<ReferralPartner>(
          query(collection(db, 'referral_partners'), where('userId', '==', uid), limit(1))
        ),
        safeGet<ReferralTransaction>(
          query(collection(db, 'referral_transactions'), where('partnerUserId', '==', uid), limit(60))
        ),
        safeGet<CommissionRecord>(
          query(collection(db, 'commission_records'), where('partnerUserId', '==', uid), limit(40))
        ),
      ]);

      const sortDesc = <T extends { createdAt?: any }>(arr: T[]) =>
        [...arr].sort((a, b) => {
          const msA = a.createdAt?.toMillis?.() || 0;
          const msB = b.createdAt?.toMillis?.() || 0;
          return msB - msA;
        });

      return {
        orders: sortDesc(orders),
        entitlements,
        enrolments: sortDesc(enrolments),
        bookings: sortDesc(bookings),
        quotations: sortDesc(quotations),
        subscriptions: sortDesc(subscriptions),
        partnerProfile: partners[0] || null,
        referralTransactions: sortDesc(referralTransactions),
        commissionRecords: sortDesc(commissionRecords),
      };
    },
  });
}

export function useAdminProductOrders(enabled = true) {
  return useQuery<ProductOrder[]>({
    queryKey: revenueQueryKeys.adminOrders,
    enabled,
    staleTime: 60 * 1000,
    queryFn: async () => {
      const snap = await getDocs(
        query(collection(db, 'product_orders'), orderBy('createdAt', 'desc'), limit(200))
      );
      trackFirestoreRead(Math.max(1, snap.size));
      return snap.docs.map((d) => ({ id: d.id, ...(d.data() as any) } as ProductOrder));
    },
  });
}

export function useAdminConsultationBookings(enabled = true) {
  return useQuery<ConsultationBooking[]>({
    queryKey: revenueQueryKeys.adminBookings,
    enabled,
    staleTime: 2 * 60 * 1000,
    queryFn: async () => {
      const snap = await getDocs(
        query(collection(db, 'consultation_bookings'), orderBy('createdAt', 'desc'), limit(150))
      );
      trackFirestoreRead(Math.max(1, snap.size));
      return snap.docs.map((d) => ({ id: d.id, ...(d.data() as any) } as ConsultationBooking));
    },
  });
}

export function useAdminReferralPartners(enabled = true) {
  return useQuery<ReferralPartner[]>({
    queryKey: revenueQueryKeys.adminPartners,
    enabled,
    staleTime: 2 * 60 * 1000,
    queryFn: async () => {
      const snap = await getDocs(
        query(collection(db, 'referral_partners'), orderBy('createdAt', 'desc'), limit(150))
      );
      trackFirestoreRead(Math.max(1, snap.size));
      return snap.docs.map((d) => ({ id: d.id, ...(d.data() as any) } as ReferralPartner));
    },
  });
}

export function useAdminReferralTransactions(enabled = true) {
  return useQuery<ReferralTransaction[]>({
    queryKey: revenueQueryKeys.adminReferralTx,
    enabled,
    staleTime: 2 * 60 * 1000,
    queryFn: async () => {
      const snap = await getDocs(
        query(collection(db, 'referral_transactions'), orderBy('createdAt', 'desc'), limit(200))
      );
      trackFirestoreRead(Math.max(1, snap.size));
      return snap.docs.map((d) => ({ id: d.id, ...(d.data() as any) } as ReferralTransaction));
    },
  });
}

export function useAdminCommissionRecords(enabled = true) {
  return useQuery<CommissionRecord[]>({
    queryKey: revenueQueryKeys.adminCommissions,
    enabled,
    staleTime: 2 * 60 * 1000,
    queryFn: async () => {
      const snap = await getDocs(
        query(collection(db, 'commission_records'), orderBy('createdAt', 'desc'), limit(150))
      );
      trackFirestoreRead(Math.max(1, snap.size));
      return snap.docs.map((d) => ({ id: d.id, ...(d.data() as any) } as CommissionRecord));
    },
  });
}

export function useAdminTrainingEnrolments(enabled = true) {
  return useQuery<TrainingEnrolment[]>({
    queryKey: revenueQueryKeys.adminEnrolments,
    enabled,
    staleTime: 2 * 60 * 1000,
    queryFn: async () => {
      const snap = await getDocs(
        query(collection(db, 'training_enrolments'), orderBy('createdAt', 'desc'), limit(150))
      );
      trackFirestoreRead(Math.max(1, snap.size));
      return snap.docs.map((d) => ({ id: d.id, ...(d.data() as any) } as TrainingEnrolment));
    },
  });
}
