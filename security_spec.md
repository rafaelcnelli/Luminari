# Security Specification — LuminaStage Remote Control (Firestore Rules)

## 1. Master Source of Truth & Data Invariants

1. **Session Ownership (`remoteSessions/{sessionId}`)**:
   - Every remote session is created by an authenticated, email-verified user (`request.auth.uid`), with `ownerId == request.auth.uid` (immutable forever), `status == 'active'`, and `createdAt == request.time`.
   - Once a session transitions to terminal status `status == 'closed'`, NO further updates to the session or any subcollection (`state/live`, `state/config`, `songs`, `members`) are permitted.
   - `list` queries on `/remoteSessions` are strictly gated by `resource.data.ownerId == request.auth.uid` (no cross-user room scraping).

2. **Master Gate Membership (`remoteSessions/{sessionId}/members/{memberId}`)**:
   - Access to `state/live`, `state/config`, and `songs` requires the parent `remoteSessions/{sessionId}` document to exist, have `status == 'active'`, AND the caller must either be `parent.ownerId` or have a membership document at `remoteSessions/{sessionId}/members/{request.auth.uid}`.
   - Revoking (deleting) a member's document immediately and synchronously revokes all subcollection access.
   - Self-joining is only allowed when `parent.status == 'active'` and `parent.allowCollaborators == true`, and the joining user can ONLY set `role == 'controller'` (never `'host'`) with `memberId == request.auth.uid`.
   - Zero PII (`email`, `phone`, `address`) is stored in any session or member document.

3. **Validation Blueprints & Temporal Integrity**:
   - Every `create` and `update` begins with a dedicated `isValid*()` helper enforcing strict keys (`hasAll` + `hasOnly`), type safety, string `.size()` limits, bounded array sizes (`usedFonts <= 20`, `songOrder <= 100`), regex ID guards (`^[a-zA-Z0-9_\-]+$`), and server timestamps (`request.time`).
   - All `update` rules use explicit named Action branches with `incoming().diff(existing()).affectedKeys().hasOnly([...])` and verify immutable fields (`ownerId`, `sessionId`, `createdAt`, `joinedAt`, `role`).

## 2. The "Dirty Dozen" Adversarial Payloads (Must All Return PERMISSION_DENIED)

1. **Identity Spoofing on Session Create**: Creating `/remoteSessions/AB12CD` with `{ ownerId: "victim_uid", ... }` while signed in as `attacker_uid`.
2. **Unverified Email Write**: Creating or updating any document while `request.auth.token.email_verified == false`.
3. **Ghost / Shadow Field Injection**: Updating `/remoteSessions/AB12CD/state/live` with an extra undeclared field `{ isAdmin: true }`.
4. **Privilege Escalation (Self-Assigned Host)**: Non-owner creating `/remoteSessions/AB12CD/members/attacker_uid` with `{ role: "host" }`.
5. **Joining Closed or Locked Session**: Non-owner creating `/remoteSessions/AB12CD/members/attacker_uid` when parent `allowCollaborators == false` or `status == 'closed'`.
6. **Terminal State Violation**: Owner attempting to update `/remoteSessions/AB12CD` (`projectName` or `status: 'active'`) after `existing().status == 'closed'`.
7. **Immutable Field Tampering**: Updating `/remoteSessions/AB12CD` to change `ownerId` or `createdAt`, or updating `/songs/{songId}` to alter `ownerId` or `sessionId`.
8. **Client-Forged Timestamp**: Creating or updating `/state/live` with a forged past/future `updatedAt` instead of `serverTimestamp()` (`request.time`).
9. **ID Poisoning / Resource Exhaustion**: Writing to `/remoteSessions/../../evil$id` or passing a 5,000-character `slideText` or 50-item `usedFonts` array.
10. **Orphaned Subcollection Write**: Creating `/remoteSessions/NOPE99/state/live` or `/remoteSessions/NOPE99/songs/song-1` when parent `/remoteSessions/NOPE99` does not exist.
11. **Value Poisoning on Allowed Key**: Updating `/state/live` with allowed key `isBlackout: "yes"` (wrong type) or `slideIndex: -5` (out of bounds).
12. **Blanket Collection Scraping**: Listing `/remoteSessions` without filtering `where('ownerId', '==', uid)` or listing another user's `/remoteSessions/{otherSession}/songs` without membership.
