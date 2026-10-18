# ShiftHuế — Full abuse and security threat review (19 October 2026)

Status: **Audit executed; one confirmed input-validation defect fixed and deployed; additional operational and abuse risks remain.**

Production: Supabase project `svzywsimibnedhamyhaq`, site `https://shifthue.vn`. Starting source commit `423d64c`. No production users or Business rows were changed during this audit. All adversarial tests ran on Docker-backed local Supabase and were rolled back.

## Executive view

**No demonstrated P0 remote account takeover or admin/RLS bypass.** A determined adversary can still create realistic fake listings using distinct, well-spaced accounts and fresh email domains, because existing trust admission relies mainly on identity, time-window and domain risk signals. This is a **marketplace authenticity/abuse problem**, not evidence of SQL injection, leaked service role keys or compromised administrator accounts.

### Priority and evidence matrix

| Severity | Vector | Evidence / assessment | State and action |
| --- | --- | --- | --- |
| **High — mitigated this audit** | Authenticated user controls outbound Web Push URL (server-origin request / potential SSRF) | Directly reproduced local pre-patch: `register_push_subscription` accepted `http://127.0.0.1:9055/...`; no HTTPS/provider hostname check. Edge `dispatch-web-push` sends to stored endpoint. This proves invalid endpoint admission, **not** real SSRF or credential exfiltration. | `20261018174158_web_push_endpoint_hardening.sql` was applied to **local and production**. Exact trusted host table in `private`, HTTPS + path required; allowed Apple `web.push.apple.com`, Mozilla `updates.push.services.mozilla.com`, Chrome `fcm.googleapis.com`. Retest: invalid URLs rejected; all three providers accepted. In production 5/5 existing active subscriptions remain valid, and table is private. Explicitly review vendor host changes / Safari-Firefox-Chrome-Edge compatibility. |
| **High — unresolved** | Cross-account fake Business and job-listing pollution | The 2026-10-18 incident produced 35 temporary-email accounts, 29 Businesses, 57 shifts. The trigger currently checks two abused domains, or for a normal domain: newly created owner (within 2h) AND >=5 accounts/10m AND >=4 Businesses/10m. Actor can switch domains, age accounts, or post slowly to evade. Per-account limits do not stop Sybil identities. | Build a trust/abuse score checked in every public publish path, **not only UI**, considering authoritative signup-to-publish timing, phone, contact reuse, near-duplicate titles, fingerprints/network velocity at a trusted edge, and a human review queue for high-risk only. Do not mandate OTP for every honest first Business; allow draft and appeals. |
| **High — unresolved operational** | Critical security alerts lack immediate admin delivery | Production: 7 `critical` alerts over last 7 days, 1 admin account, **0 active admin push devices** and **0 security push jobs**. Alerts exist in DB/in-app only, so operator might only see them on login. | Enable push with the admin's browser and add authenticated transactional Resend-email fallback for `critical` incidents, with per-fingerprint deduplication / notification caps. Test delivery from a synthetic local event and actual delivery in admin environment. |
| **Medium–High — unresolved** | Preview/SSR amplification via public share links | `api/share-shift.js::fetchOpenShift` POSTs to `rpc/get_open_shifts` without an ID filter, downloads the **whole public feed**, then searches in JS. Every new uncached share ID triggers database and serialized JSON work. No UUID validation or request timeout in this source. | Replace with a narrow, least-privilege `get_public_shift_share_preview(p_shift_id uuid)` RPC that reads only one eligible public shift, returns only metadata fields, has an index-supported plan; validate UUID before RPC, cap request latency, and apply reasonable edge/CDN rate limiting. Avoid caching private/managed records. |
| **Medium — unresolved** | Business-manager invitation/table abuse | `invite_business_manager` checks owner and pending duplicate by email, but source has no per-owner/per-Business creation velocity or daily pending count cap. A malicious new Business owner may fill `business_invites` with distinct addresses. It does not itself prove outbound email abuse. | Cap pending invites and invitations/hour/day; enforce server-side, bound and normalize email; consider independent per-IP rate limit at trusted ingress. |
| **Medium — unresolved** | SMS OTP billing abuse | Browser permits phone change/OTP, while provider-level quotas and per-destination billing protection were **not audited live** here. Signup's per-IP cap does not imply SMS spend cap across identities. | Confirm Vonage/Supabase SMS quotas, country allowlist, cost/volume alerts, per-number resend cooldown, and spend cap before next large campaign. |
| **Medium — unresolved** | Source-IP / session analytics poisoning | `track_analytics_event` accepts a caller-supplied session UUID; per-IP limit reads `request.headers` and `x-forwarded-for`. Header provenance/trust cannot be proven solely from SQL. An attacker can send false marketing events even if bounded per-session/user. | Mark `auth_signed_in` and Business conversion events as non-authoritative; reconcile with server-created Businesses, shifts and distinct identity cohorts. Verify edge's trusted IP forwarding before treating database-header IP as an abuse signal. |
| **Medium — operational** | New-supplier safety and fraud | Business contact phone/location is not verified by the act of creating a Business; a fully formatted fake job description is easy to generate. With off-platform contact links/numbers, malicious actors could attempt recruitment fraud. No confirmed deposit fraud in the October incident. | Make trust state visible, add/report suspicious contact and deposit requests, review newly registered high-risk Businesses before Worker discovery, and give workers practical safeguards. |
| **Low / monitoring** | Dependency supply chain | `yarn audit --groups dependencies --level high` reported 0 low/moderate/high/critical findings for 17 production dependencies at audit time. This is not a complete SCA or review of all dev dependencies. | Keep `yarn.lock`, pin deploy/build tooling, monitor advisories and audit dev dependencies separately. |

### Defensive checks that passed

- Production table ACL + RLS inventory: direct INSERT/UPDATE/DELETE unavailable to ordinary `anon` and `authenticated` roles on core `public` entities; Business, verification evidence, reports, support, subscriptions, notifications, raw analytics and admin factor tables are not directly readable in normal app roles. 21 Supabase `rls_enabled_no_policy` INFO findings correspond to intentionally RPC-only tables, not data exposures.
- 81 authenticated `SECURITY DEFINER` functions and 4 anonymous `SECURITY DEFINER` functions were flagged by Supabase advisor; this is an **attack-surface inventory**, not proof of 85 vulnerabilities. Reviewed mutation RPCs use DB-stored operator/owner identity or user ID; admin operations require DB admin role, AAL2 and pinned MFA.
- Local SQL in `tests/sql/security_abuse_audit_probes.sql`: an authenticated second user cannot publish a shift for someone else's Business (`BUSINESS_EDIT_DENIED`); a nonadmin cannot obtain privileged admin context by supplying an AAL2 claim; users cannot read another account's `public.users` row.
- `book_shift` enforces verified phone, required Worker profile, lock on the shift row, eligibility, capacity, ownership, and acknowledgement for unverified Businesses; direct booking inserts are revoked. Additional race and booking-spam scenarios still deserve higher-volume local test coverage.
- Storage buckets: `business-verification` and `worker-media` private; `marketplace-media` deliberately public-readable; size/MIME limits are 10 MB (PDF/JPEG/PNG) for verification and 5 MB (JPEG/PNG/WebP) for marketplace/worker media. Storage object policies and upload-intent helpers checked. Mime inspection and hostile-file content handling still warrant isolated adversarial file tests.
- Frontend: no `dangerouslySetInnerHTML` or `eval` usage found in scanned source; `share-shift.js` escapes user-controlled HTML attributes/text and fixes canonical external origin; public JS uses publishable/anon Supabase key, not service role. Cannot rule out all XSS from static grep alone.
- Edge functions `dispatch-web-push` and `cleanup-business-verification-evidence` use server-side secrets before using service-role; missing/wrong secret receives 401. `verify_jwt=false` on push is not *by itself* an open webhook because explicit header-secret checks exist.
- The October 18 cohort remains quarantined: 29 Businesses restricted, 57 shifts kept as forensic evidence and 0 publicly discoverable. No recent new accounts/Businesses/shifts/alerts observed at this audit snapshot. Accounts themselves have not been revoked, so they are not considered eliminated.

### Supabase Security Advisor (production)

- `rls_enabled_no_policy`: 21 INFO (RPC/private-by-design tables; direct app privileges revoked).
- `anon_security_definer_function_executable`: 4 WARN (requires function-by-function review).
- `authenticated_security_definer_function_executable`: 81 WARN (requires function-by-function review).
- `auth_leaked_password_protection`: 1 WARN (feature plan restriction previously confirmed).
- No new advisor category was introduced by the Web Push patch.

### Attack scenarios and test methodology

- **Local only, no external spam**: direct SQL against Docker local database under `BEGIN/ROLLBACK`; verified ownership controls, admin guard, private table reads and Push endpoint filtering.
- **Web Push before patch**: SQL accepted a non-HTTPS loopback endpoint; no notification was sent.
- **After patch**: rejected loopback HTTP, localhost HTTPS, look-alike path, userinfo trick and custom port; accepted valid Apple/Mozilla/FCM patterns, all under rollback. Verified no persistent probe rows. `npm test`: 575/575 PASS; `npm run build`: PASS.
- **Production read-only verification**: confirmed the new `PUSH_ENDPOINT_UNTRUSTED` gate is live, trusted host list count = 3, existing active subscriptions = 5, mismatched existing subscriptions = 0, app-role SELECT to private host list = false.
- No broad SQL fuzzer, load test, HTTP penetration scan, password guessing, or high-volume signup test was run against production.

### Follow-up roadmap / suggested priority

1. **P1**: Make important admin alerts reach a human (browser push and Resend fallback); ensure at least one alert route is exercised and measured.
2. **P1**: Add a server-authoritative, graduated risk/quarantine admission scheme for *new* Business publishing. Keep honest first-time sellers fast; add observable manual-review reasons, appeals, and fail-safe thresholds.
3. **P1/P2**: Replace share-preview all-feed fetch with a single-ID bounded query + timeout and rate controls.
4. **P2**: Cap business invitations; confirm SMS spending guardrails; verify session/IP origin for analytics; run local booking concurrency and storage MIME adversarial tests.
5. **P2**: Evaluate each accessible definer RPC by threat model/role matrix; regression-test user A/user B/worker/Business/admin/AAL1/AAL2 against every sensitive mutation.
6. **Release gates**: QA local → production DB migration → post-migration function/ACL check → Git commit/push → Vercel deployment → static/login/book/business smoke. For the new Web Push migration, only SQL changed, so no frontend Vercel build is necessary to activate the backend gate.

### Current and next-state constraints

- Backend Web Push guard **deployed** and verified on production. Strict allowlist means any future browser push provider with a *new hostname* requires an admin-approved update; it must never fall back to arbitrary HTTPS.
- Risk gate is necessary but cannot guarantee fake listings will never return. A motivated adversary using older accounts, rotating providers, and slower publishing can still evade known heuristics.
- Admin critical notifications are **not** reliably delivered off-screen yet.
- This audit is defensive testing within the project's authorized local and production access. No user data export, user deletion, production flood testing, or malicious exploit attempt was performed.
