# ShiftHuế — Public Beta Trust QA

Date: 2026-09-12

## Scope

This checklist is the release boundary for Phone Trust, Worker Trust, Business Verification, Admin Enforcement, privacy/evidence handling, and anti-scam behavior before the pre-beta marketplace cleanup.

Statuses:

- **PASS — automated**: covered by project tests and/or linked-project server smoke.
- **PASS — manual**: verified through the real UI/account flow.
- **PASS — operational**: verified through the deployed Edge Function / cron / Storage path.
- **NOTE**: behavior is proven by server implementation/tests but the exact visible data shape was not available for a manual observation.

## Account / phone

- [x] PASS — automated: logged-out Worker can browse the public shift feed.
- [x] PASS — automated + server smoke: unverified account cannot book server-side.
- [x] PASS — automated + server smoke: unverified account cannot create a Business server-side.
- [x] PASS — automated + server smoke: unverified account cannot accept a Manager invite server-side.
- [x] PASS — automated: verified phone passes only the phone gate; downstream authorization still applies.
- [x] PASS — automated: client cannot spoof phone verification state; `auth.users.phone_confirmed_at` is authoritative.
- [x] PASS — automated/manual: duplicate-phone errors use generic copy and do not reveal another account identity.
- [x] PASS — manual: real Vietnamese OTP flow completed successfully during Trust QA.

## Worker trust

- [x] PASS — automated + linked smoke: Business roster exposes only `worker_phone_verified`, never the Worker phone string.
- [x] PASS — automated: completed / late-cancel / no-show signals preserve the existing lifecycle rules.
- [x] PASS — automated: Worker reliability is expressed as concrete signals rather than a hidden trust score.

## Owner verification

- [x] PASS — manual: Owner created and submitted the Kem Coffee verification case through the UI.
- [x] PASS — automated: Manager cannot submit or alter the Owner verification case.
- [x] PASS — automated: pending submission is immutable.
- [x] PASS — manual: reopen after revoke created a second immutable submission version.
- [x] PASS — manual: revoked case required Admin reopen before Owner could submit again.
- [x] PASS — automated: evidence belonging to another case cannot be attached.
- [x] PASS — automated: cleanup of unsubmitted evidence cannot rewrite submitted history.
- [x] PASS — manual: after resubmission, the case returned to `pending`, Business stayed unverified, and all four checks reset to `pending` against the new current submission.

## Admin verification

- [x] PASS — automated/server smoke: non-Admin is denied Admin verification reads and mutations.
- [x] PASS — server smoke: Admin AAL1 is denied verification review.
- [x] PASS — manual + server: dedicated Admin with verified TOTP reaches AAL2 and can review.
- [x] PASS — automated/server smoke: Admin who is Owner/Manager of the target Business cannot verify it.
- [x] PASS — manual: four pass checks + no open critical flag allowed verification.
- [x] PASS — automated: pending, failed, or stale checks block verification.
- [x] PASS — manual: an open critical flag blocked verification.
- [x] PASS — manual: resolving the critical flag removed that blocker.
- [x] PASS — manual + remote readback: Verify atomically set the case to `verified` and `businesses.is_verified = true`.
- [x] PASS — manual + remote readback: Under Review atomically set the case to `under_review`, set `businesses.is_verified = false`, and placed evidence on preservation hold.
- [x] PASS — manual + remote readback: Revoke kept the Business ineligible and recorded the audit event.
- [x] PASS — manual + remote readback: Reopen allowed a new Owner submission without rewriting prior submissions/events.
- [x] PASS — manual + remote readback: audit events exist for verify, flag create/resolve, under-review, revoke, reopen, and new submission.
- [x] NOTE: Kem Coffee had no bookings, so booking preservation was not visually observable on that case. Server mutation code/tests do not delete bookings, and booking tables are not part of the under-review/revoke mutation path.

## Privacy / evidence

- [x] PASS — linked smoke: raw `businesses` SELECT is denied to anon/authenticated roles.
- [x] PASS — linked smoke: supported Worker/Business RPC reads continue to work after raw read revocation.
- [x] PASS — automated/server: private Business contact and verification evidence are not exposed to unrelated users/Managers.
- [x] PASS — automated/server: Admin evidence access requires AAL2.
- [x] PASS — operational: deployed cleanup Edge Function successfully deleted a synthetic due Storage object.
- [x] PASS — operational: after Storage deletion, evidence metadata remained with `deleted_at` and the submission link remained intact.
- [x] PASS — operational: real Kem Coffee evidence remained untouched while `preservation_hold = true`.
- [x] PASS — operational: synthetic cleanup exposed a 5-second `pg_net` timeout; scheduler was fixed to 20 seconds and re-smoked successfully (`processed=1`, `deleted=1`).
- [x] PASS — operational: daily cleanup cron is active at 19:00 UTC / 02:00 Vietnam time and uses Vault-held credentials.

## Anti-scam

- [x] PASS — automated/UI implementation: booking confirmation states that Workers do not need to pay or place a deposit to receive a shift.
- [x] PASS — automated/server smoke: Worker report category `deposit_request` is accepted before shift completion for an owned booking.
- [x] PASS — automated/server smoke: arbitrary/invalid report categories remain rejected.
- [x] PASS — automated/server smoke: Business reporting remains completion-only.

## Automated release baseline

Latest verified baseline before Phase D cleanup authoring:

- project tests: 173/173 passed after cleanup safety-fuse authoring;
- TypeScript typecheck: passed;
- production build: passed;
- linked DB lint: no error-level findings;
- cleanup migration dangerous-pattern check found no user/profile deletes or `TRUNCATE`;
- fresh local migration replay completed through the cleanup migration and ended with zero marketplace/trust/analytics state.

## Historical migration replay exception

The old beta-only migration `20260909050000_beta_test_no_show_window.sql` originally raised `BETA_TEST_BUSINESS_MEMBER_NOT_FOUND` when replayed on a fresh database with no Auth users. The user explicitly approved a narrow exception to the normal "do not edit applied migrations" rule:

- if no eligible Owner/Manager + Worker profile exists, the beta fixture now returns without creating its test shift/booking;
- if eligible beta data exists, the original fixture behavior is unchanged;
- the linked production database does not replay this already-applied migration.

This exception exists only to make a zero-user migration replay possible and must not become a pattern for editing historical production migrations.

## Manual sign-off already completed

The user completed the real UI flow for:

1. phone verification;
2. Owner verification submission;
3. dedicated Admin TOTP enrollment / AAL2 entry;
4. four checks + critical flag block / resolve;
5. verify;
6. under-review;
7. revoke;
8. reopen;
9. Owner resubmission.

Trust QA is accepted for proceeding to **author** the guarded cleanup. Destructive Storage/database cleanup still requires its own final confirmation immediately before execution.
