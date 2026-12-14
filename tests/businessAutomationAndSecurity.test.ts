import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  computeBusinessControlMetrics,
  computeEmployeeProductivity,
  computeLostLeadBreakdown,
  computeMonthlyFinancialSeries,
  computeMonthlyRecurringEquivalent,
  computeProjectProfitability,
  computeQuotationTotals,
  computeSalesFunnelMetrics,
  evaluateAutomationAlerts,
  isVerifiedRevenuePayment,
  normalizePipelineStage,
  recalculateInvoiceFromPayments,
} from '../src/lib/businessAutomationEngine';
import {
  evaluateQuotaHealth,
  FREE_TIER_LIMITS,
} from '../src/lib/resourceQuotaTracker';

const rootDir = process.cwd();

function testFinancialRevenueSafeguardAndInvoices() {
  // Unverified / screenshot-only customer payments MUST NEVER count as revenue
  assert.equal(
    isVerifiedRevenuePayment({
      amount: 50000,
      status: 'PENDING',
      verificationStatus: 'pending',
      proofUrl: 'https://drive.google.com/file/d/fake-screenshot',
    }),
    false
  );
  assert.equal(
    isVerifiedRevenuePayment({
      amount: 50000,
      status: 'SUCCESS',
      verificationStatus: 'pending',
    }),
    false
  );
  assert.equal(
    isVerifiedRevenuePayment({
      amount: 50000,
      status: 'REFUNDED',
      verificationStatus: 'verified',
    }),
    false
  );

  // Only explicitly Admin-verified SUCCESS payments count
  assert.equal(
    isVerifiedRevenuePayment({
      amount: 50000,
      status: 'SUCCESS',
      verificationStatus: 'verified',
    }),
    true
  );

  const invoice = {
    id: 'inv-1',
    invoiceNumber: 'SCS-INV-2026-101',
    totalAmount: 100000,
    dueDate: '2026-01-01',
    status: 'issued' as const,
  };

  // Customer uploaded screenshot claiming ₹100,000 paid -> invoice MUST stay overdue & unpaid
  const afterUnverifiedScreenshot = recalculateInvoiceFromPayments(
    invoice,
    [
      {
        id: 'pay-unverified',
        invoiceId: 'inv-1',
        amount: 100000,
        status: 'PENDING',
        verificationStatus: 'pending',
        proofUrl: 'https://drive.google.com/file/d/screenshot',
      },
    ],
    new Date('2026-06-01T00:00:00Z')
  );
  assert.equal(afterUnverifiedScreenshot.verifiedPaidAmount, 0);
  assert.equal(afterUnverifiedScreenshot.outstandingAmount, 100000);
  assert.equal(afterUnverifiedScreenshot.status, 'overdue');

  // Partial Admin-verified payment
  const afterPartialVerified = recalculateInvoiceFromPayments(
    invoice,
    [
      {
        id: 'pay-adv',
        invoiceId: 'inv-1',
        amount: 40000,
        status: 'SUCCESS',
        verificationStatus: 'verified',
      },
      {
        id: 'pay-pending-rest',
        invoiceId: 'inv-1',
        amount: 60000,
        status: 'PENDING',
        verificationStatus: 'pending',
      },
    ],
    new Date('2026-06-01T00:00:00Z')
  );
  assert.equal(afterPartialVerified.verifiedPaidAmount, 40000);
  assert.equal(afterPartialVerified.outstandingAmount, 60000);
  assert.equal(afterPartialVerified.status, 'partially_paid');

  // Full Admin-verified settlement
  const afterFullVerified = recalculateInvoiceFromPayments(invoice, [
    {
      id: 'pay-adv',
      invoiceId: 'inv-1',
      amount: 40000,
      status: 'SUCCESS',
      verificationStatus: 'verified',
    },
    {
      id: 'pay-final',
      invoiceNumber: 'SCS-INV-2026-101',
      amount: 60000,
      status: 'SUCCESS',
      verificationStatus: 'verified',
    },
  ]);
  assert.equal(afterFullVerified.verifiedPaidAmount, 100000);
  assert.equal(afterFullVerified.outstandingAmount, 0);
  assert.equal(afterFullVerified.status, 'paid');
}

function testQuotationsMrrAndControlMetrics() {
  const quoteTotals = computeQuotationTotals(
    [{ id: '1', description: 'IoT Platform', quantity: 2, unitPrice: 25000, amount: 50000 }],
    18
  );
  assert.equal(quoteTotals.subtotal, 50000);
  assert.equal(quoteTotals.taxAmount, 9000);
  assert.equal(quoteTotals.totalAmount, 59000);

  assert.equal(computeMonthlyRecurringEquivalent(12000, 'monthly'), 12000);
  assert.equal(computeMonthlyRecurringEquivalent(30000, 'quarterly'), 10000);
  assert.equal(computeMonthlyRecurringEquivalent(120000, 'annual'), 10000);

  const metrics = computeBusinessControlMetrics({
    enquiries: [
      { id: 'e1', email: 'a@x.com', status: 'NEW', enquiryType: 'commercial', createdAt: '2026-06-01' },
      { id: 'e2', email: 'b@x.com', status: 'QUALIFIED', enquiryType: 'commercial', createdAt: '2026-06-01' },
      { id: 'e3', email: 'c@x.com', status: 'WON', enquiryType: 'commercial', createdAt: '2026-06-01' },
      { id: 'e4', email: 'd@x.com', status: 'LOST', lostReason: 'Budget', enquiryType: 'commercial', createdAt: '2026-06-01' },
    ],
    users: [
      { uid: 'u1', email: 'emp@sricore.com', role: 'EMPLOYEE', firstName: 'A', lastName: 'B', isActive: true, createdAt: null, updatedAt: null },
      { uid: 'u2', email: 'mentor@sricore.com', role: 'MENTOR', firstName: 'C', lastName: 'D', isActive: true, createdAt: null, updatedAt: null },
      { uid: 'u3', email: 'intern@sricore.com', role: 'INTERN_STUDENT', firstName: 'E', lastName: 'F', isActive: true, createdAt: null, updatedAt: null },
      { uid: 'u4', email: 'client@acme.com', role: 'CLIENT', firstName: 'G', lastName: 'H', isActive: true, createdAt: null, updatedAt: null },
    ],
    projects: [
      { id: 'p1', name: 'Smart Grid', description: '', projectType: 'iot', status: 'in_progress', projectStatus: 'in_progress', budget: 150000, createdAt: null, updatedAt: null },
      { id: 'p2', name: 'AI Vision', description: '', projectType: 'ai_ml', status: 'completed', projectStatus: 'completed', budget: 90000, createdAt: null, updatedAt: null },
    ],
    payments: [
      { id: 'pay1', clientId: 'u4', projectId: 'p1', amount: 80000, date: '2026-06-02', status: 'SUCCESS', verificationStatus: 'verified', paymentType: 'advance' },
      { id: 'pay2', clientId: 'u4', projectId: 'p1', amount: 50000, date: '2026-06-03', status: 'PENDING', verificationStatus: 'pending', paymentType: 'milestone' },
    ],
    invoices: [
      {
        id: 'inv1',
        invoiceNumber: 'SCS-INV-1',
        clientName: 'Acme',
        billingType: 'milestone',
        items: [],
        subtotal: 50000,
        taxPercent: 0,
        taxAmount: 0,
        totalAmount: 50000,
        verifiedPaidAmount: 0,
        outstandingAmount: 50000,
        currency: 'INR',
        issueDate: '2026-05-01',
        dueDate: '2026-05-15',
        status: 'overdue',
        createdBy: 'admin',
      },
    ],
    expenses: [
      {
        id: 'exp1',
        title: 'PCB Fab',
        category: 'hardware_components',
        amount: 15000,
        currency: 'INR',
        expenseDate: '2026-06-03',
        projectId: 'p1',
        status: 'approved',
        recordedBy: 'admin',
      },
    ],
    payrollRecords: [
      {
        id: 'pr1',
        userId: 'u1',
        userName: 'A B',
        roleType: 'EMPLOYEE',
        recordType: 'salary',
        periodMonth: '2026-06',
        baseAmount: 25000,
        bonusAmount: 0,
        deductions: 0,
        netAmount: 25000,
        currency: 'INR',
        status: 'paid',
        createdBy: 'admin',
      },
      {
        id: 'pr2',
        userId: 'u3',
        userName: 'E F',
        roleType: 'INTERN_STUDENT',
        recordType: 'stipend',
        periodMonth: '2026-06',
        baseAmount: 8000,
        bonusAmount: 0,
        deductions: 0,
        netAmount: 8000,
        currency: 'INR',
        status: 'pending_approval',
        createdBy: 'admin',
      },
    ],
    subscriptions: [
      {
        id: 'sub1',
        planName: 'Cloud SLA',
        serviceType: 'maintenance',
        clientName: 'Acme',
        billingCycle: 'quarterly',
        amount: 30000,
        mrrEquivalent: 10000,
        currency: 'INR',
        startDate: '2026-01-01',
        renewalDate: '2026-06-10',
        status: 'active',
        autoRemind: true,
        createdBy: 'admin',
      },
    ],
    internshipApplications: [
      { id: 'app1', candidateId: 'cand1', programId: 'prog1', status: 'registration', createdAt: null },
    ],
  });

  assert.equal(metrics.totalEnquiries, 4);
  assert.equal(metrics.qualifiedLeads, 2);
  assert.equal(metrics.convertedCustomers, 1);
  assert.equal(metrics.activeProjects, 1);
  assert.equal(metrics.completedProjects, 1);
  assert.equal(metrics.totalVerifiedRevenue, 80000);
  assert.equal(metrics.outstandingInvoices, 50000);
  assert.equal(metrics.businessExpenses, 40000); // 15k expense + 25k paid salary (pending stipend excluded!)
  assert.equal(metrics.netProfit, 40000);
  assert.equal(metrics.monthlyRecurringRevenue, 10000);
  assert.equal(metrics.employeeCount, 2);
  assert.equal(metrics.internshipApplications, 1);
  assert.equal(metrics.salesConversionRate, 25);
  assert.equal(metrics.pendingPaymentsCount, 1);

  // Profitability & Monthly Series & Productivity
  const prof = computeProjectProfitability(
    [{ id: 'p1', name: 'Smart Grid', description: '', projectType: 'iot', status: 'in_progress', budget: 150000, createdAt: null, updatedAt: null }],
    [{ id: 'pay1', clientId: 'u4', projectId: 'p1', amount: 80000, date: '2026-06-02', status: 'SUCCESS', verificationStatus: 'verified', paymentType: 'advance' }],
    [{ id: 'exp1', title: 'PCB', category: 'hardware_components', amount: 15000, currency: 'INR', expenseDate: '2026-06-03', projectId: 'p1', status: 'approved', recordedBy: 'admin' }]
  );
  assert.equal(prof[0].netProfit, 65000);

  const series = computeMonthlyFinancialSeries([], [], [], 6, new Date('2026-06-15T00:00:00Z'));
  assert.equal(series.length, 6);

  const prod = computeEmployeeProductivity({
    users: [{ uid: 'u1', email: 'emp@sricore.com', role: 'EMPLOYEE', firstName: 'Dev', lastName: 'One', isActive: true, createdAt: null, updatedAt: null }],
    tasks: [
      { id: 't1', projectId: 'p1', title: 'Build', description: '', assignedTo: 'u1', status: 'COMPLETED' },
      { id: 't2', projectId: 'p1', title: 'Test', description: '', assignedTo: 'u1', status: 'TODO' },
    ],
    attendances: [{ id: 'a1', userId: 'u1', date: '2026-06-01', checkIn: '09:00', status: 'present' }],
  });
  assert.equal(prod[0].completionRate, 50);
  assert.equal(prod[0].attendanceRate, 100);
}

function testCrmAutomationAlertsAndQuotas() {
  assert.equal(normalizePipelineStage('PROPOSAL'), 'QUOTATION_SENT');
  assert.equal(normalizePipelineStage('CONVERTED'), 'WON');
  assert.equal(normalizePipelineStage('REJECTED'), 'LOST');

  const funnel = computeSalesFunnelMetrics([
    { id: '1', email: 'a@b.com', status: 'PROPOSAL', enquiryType: 'commercial', createdAt: null },
    { id: '2', email: 'c@d.com', status: 'LOST', lostReason: 'Timeline', enquiryType: 'commercial', createdAt: null },
  ]);
  assert.equal(funnel.find((s) => s.stage === 'QUOTATION_SENT')?.count, 1);
  const lost = computeLostLeadBreakdown([
    { id: '2', email: 'c@d.com', status: 'LOST', lostReason: 'Timeline', enquiryType: 'commercial', createdAt: null },
  ]);
  assert.equal(lost[0].reason, 'Timeline');

  const alerts = evaluateAutomationAlerts({
    now: new Date('2026-06-10T12:00:00Z'),
    enquiries: [
      { id: 'e1', email: 'lead@co.com', company: 'LeadCo', status: 'QUALIFIED', priority: 'high', nextFollowUpDate: '2026-06-09', enquiryType: 'commercial', createdAt: null },
    ],
    invoices: [
      {
        id: 'i1',
        invoiceNumber: 'SCS-INV-99',
        clientName: 'Acme',
        billingType: 'final',
        items: [],
        subtotal: 10000,
        taxPercent: 0,
        taxAmount: 0,
        totalAmount: 10000,
        verifiedPaidAmount: 0,
        outstandingAmount: 10000,
        currency: 'INR',
        issueDate: '2026-05-01',
        dueDate: '2026-06-01',
        status: 'issued',
        createdBy: 'admin',
      },
    ],
    payments: [
      { id: 'p1', clientId: 'c1', amount: 10000, date: '2026-06-09', status: 'PENDING', verificationStatus: 'pending', paymentType: 'final' },
    ],
    tasks: [
      { id: 't1', projectId: 'pr1', title: 'Deploy Firmware', description: '', assignedTo: 'u1', status: 'IN_PROGRESS', dueDate: '2026-06-05' },
    ],
    subscriptions: [
      {
        id: 's1',
        planName: 'Annual AMC',
        serviceType: 'maintenance',
        clientName: 'Acme',
        billingCycle: 'annual',
        amount: 60000,
        mrrEquivalent: 5000,
        currency: 'INR',
        startDate: '2025-06-15',
        renewalDate: '2026-06-15',
        status: 'active',
        autoRemind: true,
        createdBy: 'admin',
      },
    ],
    payrollRecords: [
      {
        id: 'pr1',
        userId: 'u3',
        userName: 'Intern',
        roleType: 'INTERN_STUDENT',
        recordType: 'stipend',
        periodMonth: '2026-06',
        baseAmount: 5000,
        bonusAmount: 0,
        deductions: 0,
        netAmount: 5000,
        currency: 'INR',
        status: 'pending_approval',
        createdBy: 'admin',
      },
    ],
    quotaCounters: {
      dateKey: '2026-06-10',
      reads: 43000,
      writes: 18000,
      deletes: 0,
      automationRuns: 1,
      lastSyncedAt: 0,
      lowReadMode: false,
    },
  });

  const categories = new Set(alerts.map((a) => a.category));
  assert.ok(categories.has('invoice'));
  assert.ok(categories.has('subscription'));
  assert.ok(categories.has('task'));
  assert.ok(categories.has('lead'));
  assert.ok(categories.has('hr'));
  assert.ok(categories.has('quota'));

  assert.equal(evaluateQuotaHealth(1000, FREE_TIER_LIMITS.firestoreDailyReads).level, 'healthy');
  assert.equal(evaluateQuotaHealth(46000, FREE_TIER_LIMITS.firestoreDailyReads).level, 'critical');
}

function testSecurityRulesAndZeroCostCompliance() {
  const rulesText = fs.readFileSync(path.join(rootDir, 'firestore.rules'), 'utf8');
  const blueprintText = fs.readFileSync(path.join(rootDir, 'firebase-blueprint.json'), 'utf8');
  const workflowText = fs.readFileSync(
    path.join(rootDir, '.github/workflows/sricore-zero-cost-automation.yml'),
    'utf8'
  );
  const routerText = fs.readFileSync(path.join(rootDir, 'src/router.tsx'), 'utf8');
  const sidebarText = fs.readFileSync(path.join(rootDir, 'src/lib/sidebarConfig.ts'), 'utf8');

  // All 7 new business collections secured in firestore.rules & blueprint
  for (const col of [
    'quotations',
    'invoices',
    'expenses',
    'payrollRecords',
    'subscriptions',
    'automationLogs',
    'resourceUsage',
  ]) {
    assert.ok(rulesText.includes(`match /${col}/`), `Missing security rule for /${col}`);
    assert.ok(blueprintText.includes(`/${col}/`), `Missing blueprint path for /${col}`);
  }

  // Critical security invariants in firestore.rules
  assert.ok(rulesText.includes("incoming().get('verificationStatus', 'pending') == 'pending'"));
  assert.ok(rulesText.includes("existing().get('userId', '') == request.auth.uid"));
  assert.ok(rulesText.includes('allow update, delete: if false;'));
  assert.ok(rulesText.includes('isValidQuotation(incoming())'));
  assert.ok(rulesText.includes('isValidInvoice(incoming())'));
  assert.ok(rulesText.includes('isValidExpense(incoming())'));
  assert.ok(rulesText.includes('isValidPayrollRecord(incoming())'));
  assert.ok(rulesText.includes('isValidSubscription(incoming())'));

  // Zero-secret GitHub Actions check
  assert.ok(!workflowText.includes('FIREBASE_SERVICE_ACCOUNT'));
  assert.ok(!workflowText.includes('PRIVATE_KEY'));
  assert.ok(!workflowText.includes('secrets.'));

  // Verify zero paid Cloud Functions or Admin SDK dependencies inside all new automation modules
  const automationFiles = [
    'src/lib/businessAutomationEngine.ts',
    'src/lib/resourceQuotaTracker.ts',
    'src/hooks/useBusinessAutomationQueries.ts',
    'src/pages/admin/Payments.tsx',
    'src/pages/admin/Subscriptions.tsx',
    'src/pages/admin/Automation.tsx',
    'src/pages/admin/ResourceControl.tsx',
    'src/pages/admin/Reports.tsx',
  ];
  for (const relPath of automationFiles) {
    const src = fs.readFileSync(path.join(rootDir, relPath), 'utf8');
    assert.ok(!src.includes('firebase-functions'), `${relPath} must not import firebase-functions`);
    assert.ok(!src.includes('firebase-admin'), `${relPath} must not import firebase-admin`);
  }

  // Routes & Sidebar wired
  assert.ok(routerText.includes('path="subscriptions"'));
  assert.ok(routerText.includes('path="automation"'));
  assert.ok(routerText.includes('path="resources"'));
  assert.ok(sidebarText.includes("'/admin/subscriptions'"));
  assert.ok(sidebarText.includes("'/admin/automation'"));
  assert.ok(sidebarText.includes("'/admin/resources'"));
}

testFinancialRevenueSafeguardAndInvoices();
testQuotationsMrrAndControlMetrics();
testCrmAutomationAlertsAndQuotas();
testSecurityRulesAndZeroCostCompliance();

console.log('✅ All Sri Core Zero-Cost Business Automation & Security verification tests passed.');
