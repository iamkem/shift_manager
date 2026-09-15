# ShiftHuế — Public Beta Release / Cleanup Runbook

Date: 2026-09-12

## Purpose

This runbook governs the one-time transition from pre-beta test data to an empty real marketplace while preserving login identities, Worker profile content, the dedicated Admin role/MFA, verification infrastructure, Vault credentials, the private verification bucket, and migration history.

The cleanup is not a reusable Admin feature. After the first real post-cleanup marketplace row exists, never replay the broad delete logic manually.

## 1. Approved pre-beta data boundary

The user confirmed that all currently existing marketplace data is test/pre-beta data and may be removed:

- Businesses: Bếp Nhà Gạo, Huế Event Crew, Mây Coffee, Kem Coffee;
- all current shifts/bookings/reviews;
- all current analytics events;
- all current Business verification cases/submissions/evidence/checks/flags/events;
- the accepted pre-beta Business invite and memberships.

This approval authorizes **authoring** the cleanup migration. A second destructive confirmation is still required immediately before deleting Storage objects / applying the migration.

## 2. Current non-sensitive inventory snapshot

Snapshot captured after Trust QA and after the synthetic retention row/object were fully cleaned up:

| Table / state | Count |
| --- | ---: |
| Auth users | 3 |
| Public users | 3 |
| Worker profiles | 3 |
| Admin accounts | 1 |
| Businesses | 4 |
| Business members | 3 |
| Business invites | 1 |
| Shifts | 9 |
| Shift bookings | 5 |
| Reviews | 2 |
| Reports | 0 |
| Analytics events | 57 |
| Verification cases | 1 |
| Verification submissions | 2 |
| Verification evidence rows | 1 |
| Submission/evidence links | 2 |
| Verification checks | 4 |
| Verification flags | 1 |
| Verification events | 15 |

The release migration additionally contains privacy-safe SHA-256 fingerprints of the preserved identity sets and the complete marketplace/trust row state. Raw account UUIDs are intentionally not documented here.

## 3. Preservation set

The cleanup must preserve:

- every row in `auth.users`;
- every row in `public.users`, including the dedicated Admin role;
- every row in `public.worker_profiles` and its identity/profile content such as school and skills;
- Admin TOTP/MFA enrollment;
- Supabase Vault entries and Edge Function secrets;
- `cleanup-business-verification-evidence` Edge Function;
- active cleanup cron configuration;
- the `business-verification` Storage bucket itself;
- all schema and migration history.

Only Worker reliability aggregates are reset:

- `completed_shifts = 0`;
- `punctuality_rate = null`.

## 4. Cleanup migration safety fuse

Migration: `supabase/migrations/20260909120000_public_beta_cleanup.sql`

It accepts exactly two modes.

### Mode A — linked approved pre-beta environment

Requires simultaneously:

- exact table counts from the final fingerprint;
- exact SHA-256 hash of Auth IDs;
- exact SHA-256 hash of public user IDs;
- exact SHA-256 hash of user ID + role tuples;
- exact SHA-256 hash of Business IDs;
- exact SHA-256 hash of the complete marketplace/trust row state;
- exactly one Admin;
- exact Auth/public identity parity.

Any app activity that changes the approved dataset after the fingerprint — including a new analytics event — causes `PUBLIC_BETA_CLEANUP_ABORTED`. This is intentional. Re-fingerprint and review instead of weakening the fuse.

### Mode B — zero-user fresh migration replay

Allows only the historical fixed sample Businesses and four original sample shifts. It requires zero Auth/public users, zero Worker profiles, zero members/invites/bookings/reviews/reports/analytics/verification state, and no unexpected Business/shift IDs.

The old beta no-show fixture was explicitly patched to skip when no eligible member exists, allowing a zero-user replay to reach this cleanup migration.

## 5. Dependency-safe database cleanup order

The migration explicitly deletes:

1. `analytics_events`
2. `business_verification_submission_evidence`
3. `business_verification_events`
4. `business_verification_flags`
5. `business_verification_checks`
6. `business_verification_evidence`
7. `business_verification_submissions`
8. `business_verification_cases`
9. `reviews`
10. `reports`
11. `shift_bookings`
12. `shifts`
13. `business_invites`
14. `business_members`
15. `businesses`

Then it resets Worker reliability aggregates and asserts all marketplace/trust/analytics tables are empty.

It must never contain:

- `DELETE FROM auth.users`;
- `DELETE FROM public.users`;
- `DELETE FROM public.worker_profiles`;
- `TRUNCATE ... CASCADE`.

## 6. Verification Storage cleanup

The private bucket currently contains one real pre-beta QA evidence object for Kem Coffee. It must be deleted separately using the supported Storage API **before** database cleanup.

Immediately before deletion:

```bash
supabase storage ls --experimental --linked -r ss:///business-verification
```

Expected before cleanup: only the approved pre-beta verification evidence. If any new or unrecognized object appears, stop.

Final destructive confirmation is required from the user before deletion. Delete only the explicitly inventoried object path(s), never the bucket root:

```bash
supabase storage rm --experimental --linked --yes ss:///business-verification/<approved-object-path>
```

Important CLI behavior observed during the 2026-09-12 release: `storage rm -r ss:///business-verification` deleted the bucket itself after removing its contents. The bucket was immediately recreated as private with the original 10 MB limit and PDF/JPEG/PNG MIME allowlist; all four existing Storage RLS policies remained intact. Do not use recursive bucket-root removal for this bucket.

Then verify both object count and bucket metadata. Expected: zero objects while the private bucket still exists.

If Storage deletion is incomplete or bucket metadata/policies differ, stop before database cleanup.

## 7. Final fingerprint recheck immediately before DB push

Re-run the exact release fingerprint used to author the migration. The counts and hashes must still match Mode A exactly.

If anything differs, **do not apply the cleanup migration**. Determine what changed, capture a new approved fingerprint, then author a new guarded migration rather than weakening this one.

## 8. Apply database cleanup

Only after Storage is empty and the final fingerprint still matches:

```bash
supabase db push --linked
```

Expected: `20260909120000_public_beta_cleanup.sql` applies once without `PUBLIC_BETA_CLEANUP_ABORTED`.

Then run:

```bash
supabase db lint --linked --level error --fail-on error
```

## 9. Post-cleanup invariants

Verify every marketplace/trust/analytics count is zero, including both verification checks and the submission/evidence join table.

Verify preserved identity invariants:

- Auth users: same preserved set as before cleanup;
- public users: same preserved set and roles;
- Worker profiles: same profile IDs and profile content;
- dedicated Admin still has role `admin` and MFA enrollment;
- `completed_shifts = 0` for every Worker profile;
- `punctuality_rate is null` for every Worker profile.

UI smoke:

- preserved users can sign in;
- feed is empty, not broken;
- Business workspace contains no fake Business;
- Admin verification queue is empty;
- no pre-beta analytics remain.

## 10. Fresh replay verification

The migration lineage must also resolve to an empty marketplace from zero users.

Local requirement: Docker Desktop / Docker daemon must be running.

Commands:

```bash
supabase start
supabase db reset
```

Then query final local counts for Businesses, members, invites, shifts, bookings, reviews, reports, analytics and all verification tables. Every count must be `0`.

Fresh replay was executed on 2026-09-12 after Docker Desktop was started. `supabase start` and `supabase db reset` both completed through `20260909120000_public_beta_cleanup.sql`. Final local counts were zero for Auth users, public users, Worker profiles, Businesses, memberships, invites, shifts, bookings, reviews, reports, analytics, and every verification table. The private `business-verification` bucket remained present, the local cleanup cron remained disabled with zero Vault cleanup secrets, and no seed file recreated marketplace data.

## 11. Retention infrastructure status

Operational smoke completed before cleanup authoring:

- cron → Edge Function request works using Vault-held credentials;
- default `pg_net` 5-second timeout was insufficient on a cold invocation;
- scheduler was patched to a 20-second timeout;
- synthetic due evidence smoke then returned HTTP 200 with `processed=1`, `deleted=1`;
- Storage object disappeared;
- metadata remained with `deleted_at`;
- submission/evidence link remained;
- real held Kem Coffee evidence remained untouched;
- synthetic metadata was removed afterward so it is not part of the release fingerprint;
- cron was restored to `0 19 * * *` (02:00 Vietnam time).

## 12. First real Business after cleanup

Never create or verify the first real Business with SQL shortcuts.

Required production path:

1. use a non-Admin Owner account with verified phone;
2. create Business through UI;
3. Business starts unverified and can save draft shifts only;
4. submit real verification evidence through UI;
5. dedicated Admin enters AAL2 and reviews all four checks;
6. resolve all critical flags;
7. Admin uses Verify action;
8. publish the first real shift through normal Business UI;
9. Worker feed shows only the narrow verified badge and no private contact/evidence;
10. booking confirmation shows the no-deposit warning;
11. analytics/reliability now represent only post-cleanup usage.

## 13. Go / no-go boundary

### Account MVP smoke

Before final Go/No-Go, verify the Account hub through the normal UI:

1. signed-in user clicks the avatar/account control and reaches `/account`;
2. Account → `Ca của tôi` → Back → Account;
3. Account → `Nơi làm việc` → Back → Account;
4. direct `/account` while signed out shows the login gate only after auth readiness resolves;
5. sign in from `/account` and confirm the hub appears on the same route;
6. a dual-role account sees one Account hub and no Worker/Business role selector;
7. sign out from Account and confirm the existing cleanup returns to `/`;
8. mobile Account has no horizontal overflow and keeps actions easy to tap;
9. `Tiền công từ ca hoàn thành` is informational only: tiền công không được mô tả là `đã thanh toán`, số dư, ví, or money available to withdraw.

Do not mark the Account MVP smoke complete from source tests alone; run this checklist in the deployed beta candidate.

Do not start controlled public beta until all are true:

- [x] Trust QA manual flow completed.
- [x] Dedicated Admin + TOTP/AAL2 works.
- [x] Verification Storage is private.
- [x] Retention worker and daily scheduler work end-to-end.
- [x] User confirmed current marketplace rows are pre-beta test data.
- [x] Cleanup migration reviewed and committed.
- [x] Docker-backed fresh migration replay passes.
- [x] Final Storage deletion confirmation received.
- [x] Storage pre-beta evidence removed; bucket was restored after the CLI root-removal behavior described above and remains private/empty.
- [x] Final linked fingerprint matched the release safety fuse immediately before DB push.
- [x] Database cleanup migration applied successfully.
- [x] Post-cleanup identity + empty marketplace invariants pass.
- [x] First real Business passes production verification and publishes a real shift.
- [x] Account MVP smoke passes on the deployed beta candidate.

Final Go/No-Go audit — 2026-09-16:

- read-only production audit shows one post-cleanup Business with `is_verified = true`, one verification case, two submissions, four checks, zero open flags, five shifts, and five bookings;
- Notification deployment work was performed after the first real Business/shift existed; `dispatch-web-push` and the verification cleanup Edge Function are both active;
- linked Supabase migration history is synchronized through `20260915233000_account_summary.sql`, and linked DB lint passes at error level;
- Account MVP production smoke was completed manually through the deployed UI, including Account navigation/back behavior and sign out;
- Public Home and `/account` are served by the production Vercel deployment.

After the first real Business/shift exists, never rerun broad cleanup logic. Future corrections must be targeted operations.
