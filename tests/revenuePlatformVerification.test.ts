import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  CUSTOM_SOFTWARE_SERVICES,
  DEFAULT_SOFTWARE_PRODUCTS,
  DEFAULT_DIGITAL_PRODUCTS,
  DEFAULT_MAINTENANCE_PLANS,
  DEFAULT_TRAINING_PROGRAMS,
  DEFAULT_CONSULTATION_SERVICES,
} from '../src/data/revenueCatalogData';
import {
  buildConsultationSlotKey,
  computeDailyAndMonthlyCollections,
  computeRevenueByStream,
  evaluateReferralEligibility,
  generateOrderNumber,
  generateEnquiryReference,
  generateReferralCode,
  generateTrainingCertificateCode,
} from '../src/lib/revenueOrderEngine';
import { Payment, ProductOrder, ReferralPartner } from '../src/types';

const rootDir = process.cwd();

function testCatalogCompleteness() {
  assert.equal(CUSTOM_SOFTWARE_SERVICES.length, 12, 'Must define all 12 custom software services');
  const slugs = new Set(CUSTOM_SOFTWARE_SERVICES.map((s) => s.slug));
  assert.equal(slugs.size, 12, 'All 12 custom software service slugs must be unique');
  for (const svc of CUSTOM_SOFTWARE_SERVICES) {
    assert.ok(svc.startingPriceInr > 0);
    assert.ok(svc.deliverables.length >= 3);
  }

  assert.ok(DEFAULT_SOFTWARE_PRODUCTS.length >= 7, 'Must define >= 7 software products');
  assert.ok(DEFAULT_DIGITAL_PRODUCTS.length >= 6, 'Must define >= 6 digital store products');
  assert.equal(DEFAULT_MAINTENANCE_PLANS.length, 3, 'Must define 3 maintenance tiers');
  assert.deepEqual(
    DEFAULT_MAINTENANCE_PLANS.map((p) => p.monthlyPriceInr),
    [499, 999, 2499],
    'Maintenance tiers must be ₹499, ₹999, ₹2,499'
  );
  assert.ok(DEFAULT_TRAINING_PROGRAMS.length >= 5, 'Must define >= 5 paid training programs');
  assert.ok(DEFAULT_CONSULTATION_SERVICES.length >= 5, 'Must define >= 5 consultation services');
}

function testManualPaymentSecurityAndVerifiedRevenueOnly() {
  const payments: Payment[] = [
    {
      id: 'pay-verified-1',
      clientId: 'u1',
      amount: 25000,
      date: '2026-12-10',
      currency: 'INR',
      paymentType: 'advance',
      status: 'SUCCESS',
      verificationStatus: 'verified',
      approvedBy: 'admin-uid',
    },
    {
      id: 'pay-verified-saas',
      clientId: 'u1',
      amount: 999,
      date: '2026-12-10',
      currency: 'INR',
      paymentType: 'software_product',
      status: 'SUCCESS',
      verificationStatus: 'verified',
      approvedBy: 'admin-uid',
    },
    {
      id: 'pay-pending-unverified',
      clientId: 'u2',
      amount: 99999,
      date: '2026-12-10',
      currency: 'INR',
      paymentType: 'final',
      status: 'PENDING',
      verificationStatus: 'pending',
    },
    {
      id: 'pay-rejected-fake',
      clientId: 'u3',
      amount: 50000,
      date: '2026-12-10',
      currency: 'INR',
      paymentType: 'milestone',
      status: 'SUCCESS',
      verificationStatus: 'failed',
    },
  ];

  const orders: ProductOrder[] = [
    {
      id: 'ord-1',
      orderNumber: 'SCS-ORD-2026-AAA111',
      userId: 'u2',
      userName: 'Buyer Pending',
      userEmail: 'buyer2@example.com',
      orderType: 'digital_product',
      itemId: 'dig-1',
      itemName: 'Starter Kit',
      amount: 2499,
      currency: 'INR',
      paymentMethod: 'UPI_QR',
      status: 'payment_submitted',
      transactionRef: '412345678901',
    },
    {
      id: 'ord-2',
      orderNumber: 'SCS-ORD-2026-BBB222',
      userId: 'u3',
      userName: 'Buyer Rejected',
      userEmail: 'buyer3@example.com',
      orderType: 'training_program',
      itemId: 'trn-1',
      itemName: 'React Bootcamp',
      amount: 3999,
      currency: 'INR',
      paymentMethod: 'BANK_TRANSFER',
      status: 'rejected',
    },
  ];

  const breakdown = computeRevenueByStream(payments, orders);
  const byStream = Object.fromEntries(breakdown.map((b) => [b.stream, b]));

  assert.equal(byStream.custom_project.verifiedRevenue, 25000);
  assert.equal(byStream.software_product.verifiedRevenue, 999);
  assert.equal(
    byStream.digital_product.verifiedRevenue,
    0,
    'payment_submitted order MUST NOT count as verified revenue'
  );
  assert.equal(
    byStream.digital_product.pendingOrdersAmount,
    2499,
    'Pending order should appear only in pendingOrdersAmount'
  );
  assert.equal(byStream.training_program.verifiedRevenue, 0);
  assert.equal(byStream.training_program.pendingOrdersAmount, 0);

  const totalVerified = breakdown.reduce((sum, s) => sum + s.verifiedRevenue, 0);
  assert.equal(totalVerified, 25999);
}

function testReferralAntiFraudAndCommissionEngine() {
  const approvedPartner: Pick<ReferralPartner, 'userId' | 'status' | 'commissionRatePercent'> = {
    userId: 'partner-uid-1',
    status: 'approved',
    commissionRatePercent: 10,
  };

  // Self-referral must be blocked
  const selfRef = evaluateReferralEligibility({
    orderStatus: 'verified',
    orderAmount: 10000,
    buyerUserId: 'partner-uid-1',
    partner: approvedPartner,
    alreadyCreditedForOrder: false,
  });
  assert.equal(selfRef.eligible, false);
  assert.equal(selfRef.commissionAmount, 0);
  assert.ok((selfRef.reason || '').toLowerCase().includes('self-referral'));

  // Unverified order must be blocked
  const unverified = evaluateReferralEligibility({
    orderStatus: 'payment_submitted',
    orderAmount: 10000,
    buyerUserId: 'customer-uid-99',
    partner: approvedPartner,
    alreadyCreditedForOrder: false,
  });
  assert.equal(unverified.eligible, false);
  assert.equal(unverified.commissionAmount, 0);

  // Unapproved partner must be blocked
  const pendingPartner = evaluateReferralEligibility({
    orderStatus: 'verified',
    orderAmount: 10000,
    buyerUserId: 'customer-uid-99',
    partner: { ...approvedPartner, status: 'pending' },
    alreadyCreditedForOrder: false,
  });
  assert.equal(pendingPartner.eligible, false);

  // Duplicate payout must be blocked
  const duplicate = evaluateReferralEligibility({
    orderStatus: 'verified',
    orderAmount: 10000,
    buyerUserId: 'customer-uid-99',
    partner: approvedPartner,
    alreadyCreditedForOrder: true,
  });
  assert.equal(duplicate.eligible, false);
  assert.ok((duplicate.reason || '').toLowerCase().includes('duplicate'));

  // Legitimate verified order earns accurate 10% commission
  const valid = evaluateReferralEligibility({
    orderStatus: 'verified',
    orderAmount: 10000,
    buyerUserId: 'customer-uid-99',
    partner: approvedPartner,
    alreadyCreditedForOrder: false,
  });
  assert.equal(valid.eligible, true);
  assert.equal(valid.commissionAmount, 1000);
}

function testDigitalAssetSecurityAndStudentProtection() {
  const forbiddenKeys = [
    'deliveryUrl',
    'downloadUrl',
    'secretKey',
    'privateRepoUrl',
    'privateDriveUrl',
  ];
  for (const prod of DEFAULT_DIGITAL_PRODUCTS) {
    const keys = Object.keys(prod as unknown as Record<string, unknown>);
    for (const forbidden of forbiddenKeys) {
      assert.ok(
        !keys.includes(forbidden),
        `Public digital product "${prod.slug}" must never expose "${forbidden}"`
      );
    }
  }

  for (const prog of DEFAULT_TRAINING_PROGRAMS) {
    assert.equal(prog.isPaidTrainingOnly, true, 'Training programs must be explicitly marked paid-only');
    assert.ok(
      !prog.title.toLowerCase().includes('internship'),
      'Paid training titles must never be confused with free internships'
    );
  }

  assert.match(generateOrderNumber(), /^SCS-ORD-\d{4}-[A-Z0-9]+$/);
  assert.match(generateEnquiryReference(), /^SCS-ENQ-\d{4}-[A-Z0-9]+$/);
  assert.match(generateReferralCode('Saran Ramesh'), /^SCS-[A-Z0-9]+-[A-Z0-9]+$/);
}

function testFirestoreAndStorageRulesHardening() {
  const rulesContent = fs.readFileSync(path.join(rootDir, 'firestore.rules'), 'utf-8');
  const requiredCollections = [
    'software_products',
    'digital_products',
    'digital_product_secrets',
    'digital_entitlements',
    'maintenance_plans',
    'training_programs',
    'training_enrolments',
    'consultation_services',
    'consultation_bookings',
    'consultation_slots',
    'product_orders',
    'referral_partners',
    'referral_codes',
    'referral_transactions',
    'commission_records',
  ];
  for (const col of requiredCollections) {
    assert.ok(
      rulesContent.includes(`match /${col}/`),
      `firestore.rules missing collection rule for ${col}`
    );
  }

  assert.ok(
    rulesContent.includes('hasNoPrivateDeliveryFields'),
    'firestore.rules must block private delivery fields in public digital_products'
  );
  assert.ok(
    rulesContent.includes('match /digital_product_secrets/{productId}'),
    'firestore.rules must isolate digital_product_secrets'
  );
  assert.ok(
    rulesContent.includes("existing().get('status', '') == 'active'"),
    'digital_entitlements read must require status == active for buyers'
  );
  assert.ok(
    rulesContent.includes("data.status in ['pending_payment', 'payment_submitted']"),
    'product_orders create must prevent self-verified orders'
  );
  assert.ok(
    rulesContent.includes("!('verifiedBy' in data)"),
    'product_orders create must reject client-supplied verifiedBy'
  );
  assert.ok(
    rulesContent.includes("incoming().get('status', '') == 'reserved'"),
    'consultation_slots create must lock status to reserved'
  );

  const storageRules = fs.readFileSync(path.join(rootDir, 'storage.rules'), 'utf-8');
  assert.ok(
    storageRules.includes('match /digital-assets/{productId}/{document=**}'),
    'storage.rules must lock digital-assets folder to ADMIN only'
  );
}

function testSlotLockingCollectionsAndDocs() {
  assert.equal(
    buildConsultationSlotKey('2026-05-15', '11:00 AM IST'),
    '2026-05-15__11_00_AM_IST',
    'Consultation slot key must normalize cleanly'
  );
  assert.match(generateTrainingCertificateCode(), /^SCS-TRN-\d{4}-[A-Z0-9]+$/);

  const refDate = new Date('2026-05-15T12:00:00Z');
  const samplePayments: Payment[] = [
    {
      id: 'p1',
      clientId: 'c1',
      amount: 5000,
      date: '2026-05-15',
      currency: 'INR',
      paymentType: 'software_product',
      status: 'SUCCESS',
      verificationStatus: 'verified',
      approvedBy: 'admin-1',
    },
    {
      id: 'p2',
      clientId: 'c2',
      amount: 12000,
      date: '2026-05-02',
      currency: 'INR',
      paymentType: 'advance',
      status: 'SUCCESS',
      verificationStatus: 'verified',
      approvedBy: 'admin-1',
    },
    {
      id: 'p3',
      clientId: 'c3',
      amount: 80000,
      date: '2026-05-15',
      currency: 'INR',
      paymentType: 'final',
      status: 'PENDING',
      verificationStatus: 'pending',
    },
  ];

  const summary = computeDailyAndMonthlyCollections(samplePayments, refDate);
  assert.equal(summary.dailyCollectionsInr, 5000, 'Daily collections must include only today verified payments');
  assert.equal(summary.monthlyCollectionsInr, 17000, 'Monthly collections must exclude pending payments');
  assert.equal(summary.monthlySeries.length, 6, 'Must return 6-month verified collection series');

  const engineCode = fs.readFileSync(path.join(rootDir, 'src/lib/revenueOrderEngine.ts'), 'utf-8');
  assert.ok(
    engineCode.includes('checkDuplicateVerifiedTransactionRef'),
    'Revenue engine must guard against duplicate verified UTR reuse'
  );
  assert.ok(
    engineCode.includes('`ref_${order.id}`'),
    'Referral transactions must use deterministic ref_<orderId> doc ID'
  );

  const guidePath = path.join(rootDir, 'docs/REVENUE_PLATFORM_GUIDE.md');
  assert.ok(fs.existsSync(guidePath), 'Operational guide docs/REVENUE_PLATFORM_GUIDE.md must exist');
  const guideText = fs.readFileSync(guidePath, 'utf-8');
  assert.ok(guideText.includes('## 12. Future Upgrade Recommendations'), 'Guide must include all 12 sections');
}

testCatalogCompleteness();
testManualPaymentSecurityAndVerifiedRevenueOnly();
testReferralAntiFraudAndCommissionEngine();
testDigitalAssetSecurityAndStudentProtection();
testFirestoreAndStorageRulesHardening();
testSlotLockingCollectionsAndDocs();

console.log('✅ All multi-revenue platform security & business-logic checks passed.');
