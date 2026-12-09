# EAGLE OS Portal — Firestore Security Specification (Phase 0 TDD)

## 1. Core Data Invariants
1. **Master Gate Membership**: Every subcollection document under `/brands/{brandId}/...` requires the requesting authenticated, email-verified user to hold an active membership document at `/brands/{brandId}/members/{request.auth.uid}` (or be a verified system admin).
2. **PII Isolation**: User emails, phones, and private preferences live strictly under `/users/{userId}/private/info` and `/brands/{brandId}/invites/{inviteId}` — never readable by non-owner / non-admin users.
3. **Financial RBAC Gate**: `/brands/{brandId}/invoices/{invoiceId}` and `/brands/{brandId}/contracts/{contractId}` require `role in ['admin', 'financial']` on `/brands/{brandId}/members/{request.auth.uid}` (or verified system admin). Approvers and viewers are denied both reads and writes.
4. **Strict Payload & Identity Integrity**: Every write validates document ID (`^[a-zA-Z0-9_\-]+$`, `<= 128`), enforces `hasAll` + `hasOnly` on create, `affectedKeys().hasOnly(...)` on action-based updates, immutable `createdBy`/`brandId`/`createdAt`, and server timestamps (`request.time`).
5. **Terminal State Protection**: Paid invoices (`status == 'paid'`) and published deliverables (`status == 'published'`) cannot be mutated by non-admin users.
6. **Zero Blanket List Queries**: Every `allow list` validates `resource.data` or Master Gate brand membership — never `allow list: if isSignedIn()`.

## 2. The "Dirty Dozen" Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Unverified Admin Email Spoof**: Request with `email: 'lucas.tedx@gmail.com'`, `email_verified: false` reading `/brands/{brandId}/invoices/{id}`.
2. **Shadow Field Injection on Brand Create**: Creating `/brands/b1` with extra field `isVerified: true` not in `hasOnly`.
3. **PII Snooping Across Users**: User A calling `get` on `/users/userB/private/info`.
4. **Blanket User List Scraping**: User A calling `list` on `/users`.
5. **Cross-Brand / Non-Member Project Read**: User not in `/brands/b1/members` attempting `get` or `list` on `/brands/b1/projects`.
6. **Financial Leakage to Viewer/Approver**: Brand member with `role: 'viewer'` or `role: 'approver'` listing `/brands/b1/invoices`.
7. **Self-Role Escalation**: Brand member with `role: 'viewer'` updating `/brands/b1/members/{uid}` to set `role: 'admin'`.
8. **ID Poisoning**: Creating a project with a 300-char ID or invalid characters `../../evil`.
9. **Client Timestamp Forgery**: Creating a conversation with `createdAt: "2020-01-01T00:00:00Z"` instead of `request.time`.
10. **Message Author Impersonation**: Creating a message in `/brands/b1/conversations/c1/messages/m1` where `authorId != request.auth.uid`.
11. **Deleting Another User's Message**: Non-admin user deleting a message where `resource.data.authorId != request.auth.uid`.
12. **Terminal State Tampering**: Non-admin member attempting to downgrade an invoice with `status == 'paid'` back to `status: 'open'`.
