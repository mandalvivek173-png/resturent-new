/**
 * Security Rules Verification Spec for Restaurant Table Reservation System.
 * Validates the "Dirty Dozen" adversarial payloads defined in security_spec.md
 * against firestore.rules.
 */

export interface AdversarialCase {
  id: number;
  name: string;
  collection: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  expected: 'PERMISSION_DENIED';
  rationale: string;
}

export const DIRTY_DOZEN_CASES: AdversarialCase[] = [
  {
    id: 1,
    name: 'Unverified Admin Email Spoof',
    collection: 'customers',
    operation: 'list',
    expected: 'PERMISSION_DENIED',
    rationale: 'isBootstrappedAdmin() strictly requires request.auth.token.email_verified == true.',
  },
  {
    id: 2,
    name: 'Self-Assigned Admin Role Escalation',
    collection: 'users',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    rationale: 'Non-admin user profile creation strictly mandates incoming().role == "staff".',
  },
  {
    id: 3,
    name: 'Shadow Field Injection on Customer',
    collection: 'customers',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    rationale: 'isValidCustomer() enforces data.keys().hasOnly(...) with zero undeclared fields.',
  },
  {
    id: 4,
    name: 'Cross-User PII Read',
    collection: 'users',
    operation: 'get',
    expected: 'PERMISSION_DENIED',
    rationale: 'users/{userId} get is restricted to isOwner(userId) || isAdmin().',
  },
  {
    id: 5,
    name: 'Orphaned Reservation Create',
    collection: 'reservations',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    rationale: 'Reservation create verifies exists() on both customers/{customerId} and tables/{tableId}.',
  },
  {
    id: 6,
    name: 'Orphaned Payment Create',
    collection: 'payments',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    rationale: 'Payment create verifies exists() on bills/{billId}.',
  },
  {
    id: 7,
    name: 'Terminal Reservation State Tampering',
    collection: 'reservations',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    rationale: 'Staff cannot update reservations once existing().status is Completed or Cancelled.',
  },
  {
    id: 8,
    name: 'Paid Bill Tampering',
    collection: 'bills',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    rationale: 'Staff cannot modify a bill once existing().paymentStatus == "Paid".',
  },
  {
    id: 9,
    name: 'Identity Spoofing on Order Create',
    collection: 'orders',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    rationale: 'isValidOrder() mandates data.createdBy == request.auth.uid on create.',
  },
  {
    id: 10,
    name: 'Client Timestamp Forgery',
    collection: 'customers',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    rationale: 'Create mandates incoming().createdAt == request.time && incoming().updatedAt == request.time.',
  },
  {
    id: 11,
    name: 'Path ID Poisoning',
    collection: 'tables',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    rationale: 'isValidId(tableId) enforces ^[a-zA-Z0-9_\\-]+$ and size <= 128.',
  },
  {
    id: 12,
    name: 'Order Items Bounds Violation',
    collection: 'orders',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    rationale: 'isValidOrder() enforces items.size() >= 1 && items.size() <= 50 and first-element map check.',
  },
];
