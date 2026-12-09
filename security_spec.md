# Security Specification — Restaurant Table Reservation System

## 1. Data Invariants

1. **Verified Identity Gate**: Every read and write operation requires an authenticated user with `request.auth.token.email_verified == true` and an active staff or admin profile in `/users/{uid}` (or the bootstrapped admin email `mandalvivek173@gmail.com`).
2. **No Privilege Escalation**: Regular users creating their own `/users/{uid}` profile may only create with `role == 'staff'` and `status == 'active'`. Only verified Admins can assign `role == 'admin'`, deactivate users, or update other user profiles.
3. **Referential Integrity**:
   - A reservation cannot be created unless its referenced `customerId` exists in `/customers/{customerId}` and `tableId` exists in `/tables/{tableId}`.
   - An order cannot be created unless its referenced `tableId` exists in `/tables/{tableId}`.
   - A bill cannot be created unless its referenced `orderId` exists in `/orders/{orderId}`.
   - A payment cannot be created unless its referenced `billId` exists in `/bills/{billId}`.
4. **Immutable Audit & Temporal Integrity**: `createdBy`/`recordedBy` must match `request.auth.uid` on create and remain immutable on update. `createdAt` must equal `request.time` on create and remain immutable on update; `updatedAt` must equal `request.time` on create and update.
5. **Terminal State Locking**:
   - Reservations in `Completed` or `Cancelled` status cannot be modified by non-admin staff.
   - Orders in `Cancelled` status cannot be modified by non-admin staff.
   - Bills in `Paid` status cannot be modified by non-admin staff.
   - Payments are immutable ledger records (no client updates; Admin-only delete).
6. **Strict Schema & Bounds**: All collections enforce exact key allowlists (`hasAll` + `hasOnly` on create, `affectedKeys().hasOnly(...)` on update), bounded string lengths, bounded arrays (`items.size() >= 1 && items.size() <= 50`), and path ID regex validation (`^[a-zA-Z0-9_\-]+$`).

## 2. The "Dirty Dozen" Adversarial Payloads

1. **Unverified Admin Email Spoof**: `{ auth: { uid: "u1", token: { email: "mandalvivek173@gmail.com", email_verified: false } } }` attempting to read `/customers`. Must be DENIED.
2. **Self-Assigned Admin Role Escalation**: Non-admin user creating `/users/{uid}` with `{ role: "admin", status: "active", ... }`. Must be DENIED.
3. **Shadow Field Injection on Customer Create**: Creating `/customers/c1` with extra ghost field `{ isVipBypass: true }`. Must be DENIED.
4. **Cross-User PII Read**: Staff user attempting `get` on another user's `/users/{otherUid}` document. Must be DENIED.
5. **Orphaned Reservation**: Creating `/reservations/r1` referencing a non-existent `tableId: "nonexistent_tbl"`. Must be DENIED.
6. **Orphaned Payment**: Creating `/payments/p1` referencing a non-existent `billId: "fake_bill"`. Must be DENIED.
7. **Terminal Reservation Tampering**: Staff updating a `Cancelled` reservation back to `Confirmed`. Must be DENIED.
8. **Paid Bill Tampering**: Staff reducing `grandTotal` on a `Paid` bill. Must be DENIED.
9. **Identity Spoofing on Order Create**: Staff creating an order with `createdBy: "someone_else_uid"`. Must be DENIED.
10. **Client Timestamp Forgery**: Creating a customer with a backdated `createdAt` instead of `request.time`. Must be DENIED.
11. **Path ID Poisoning**: Creating a table at `/tables/invalid$$id!!withSpaces` or >128 chars. Must be DENIED.
12. **Array / Payload Exhaustion**: Creating an order with `items: []` (empty) or `items.length > 50` or `notes` > 300 chars. Must be DENIED.
