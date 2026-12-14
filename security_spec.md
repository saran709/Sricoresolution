# Security Specification — Sri Core Solutions Zero-Cost Business Automation

## 1. Data & Authorization Invariants
1. **Default Deny**: All unspecified Firestore paths are denied (`match /{document=**} { allow read, write: if false; }`).
2. **Zero Role Escalation**: Self-registration on `/users/{userId}` only permits `CLIENT` or `INTERN_STUDENT`; owners can never modify `role`, `canonicalRole`, `permissionOverrides`, `limitOverrides`, `salary`, or `stipend`.
3. **Verified Revenue Integrity**: Non-ADMIN callers can NEVER create a payment with `status == 'SUCCESS'` or `verificationStatus == 'verified'`, nor update/delete any `/payments/{paymentId}` or `/invoices/{invoiceId}` document. Customer screenshots never mark invoices as paid.
4. **Salary & Financial Isolation**: `/expenses/{expenseId}`, `/automationLogs/{runId}`, and `/resourceUsage/{dateKey}` are strictly `isAdmin()` read/write. `/payrollRecords/{payrollId}` allows `isAdmin()` full control and strictly limits non-admin reads to the record owner (`existing().get('userId', '') == request.auth.uid`).
5. **Client Boundary Isolation**: `/quotations/{quotationId}`, `/invoices/{invoiceId}`, `/subscriptions/{subscriptionId}`, and `/projects/{projectId}` restrict client reads strictly to documents where `clientId == request.auth.uid`.
6. **Public PII Protection**: `/publicProfiles/{userId}` forbids `phone`, `email`, `salary`, `stipend`, `payments`, `attendance`, and `adminNotes`.
7. **Immutable Audit Trails**: `/auditLogs/{logId}` and `/automationLogs/{runId}` forbid `update` and `delete`.

## 2. The "Dirty Dozen" Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Role Escalation on Registration**: Client creates `/users/{uid}` with `{ "role": "ADMIN", "canonicalRole": "ADMIN" }`.
2. **Role Escalation on Profile Update**: Employee updates `/users/{uid}` with `{ "role": "ADMIN", "salary": 500000 }`.
3. **Forged Verified Payment**: Client creates `/payments/pay_forged` with `{ "clientId": "{uid}", "amount": 50000, "status": "SUCCESS", "verificationStatus": "verified" }`.
4. **Invoice Self-Settlement**: Client updates `/invoices/inv_1` with `{ "status": "paid", "verifiedPaidAmount": 50000, "outstandingAmount": 0 }`.
5. **Cross-Employee Salary Read**: Employee A reads `/payrollRecords/pay_emp_b` where `userId == "emp_b"`.
6. **Unauthorized Payroll Creation**: Employee creates `/payrollRecords/self_raise` with `{ "userId": "{uid}", "netAmount": 250000, "status": "approved" }`.
7. **Expense Tampering**: Non-admin reads or writes `/expenses/exp_1`.
8. **Cross-Client Invoice Snooping**: Client A reads `/invoices/inv_client_b` where `clientId == "client_b"`.
9. **Subscription Amount Manipulation**: Client updates `/subscriptions/sub_1` with `{ "amount": 1, "status": "active" }`.
10. **Audit Log Deletion / Tampering**: Any user (including Admin) attempts `update` or `delete` on `/auditLogs/{logId}` or `/automationLogs/{runId}`.
11. **Public Profile PII Injection**: User writes `/publicProfiles/{uid}` containing `{ "email": "leak@example.com", "salary": 100000 }`.
12. **Resource Poisoning / Oversized ID or Ghost Fields**: Attacker writes `/quotations/invalid$$id` or injects shadow fields like `{ "isApprovedBySystem": true }` or negative amounts (`totalAmount: -500`).
