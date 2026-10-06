# ShiftHuế Security Audit — 2026-10-06

## Scope

Production security pass covering:

- Supabase Auth abuse controls
- browser auth flow and CAPTCHA readiness
- SECURITY DEFINER RPC authorization
- table grants and RLS
- Storage exposure
- Business / shift abuse controls
- account / marketplace anomaly monitoring
- push notification abuse
- server-rendered share endpoint
- browser response headers
- dependency vulnerabilities
- secret exposure in tracked/browser code

Production project: `svzywsimibnedhamyhaq`.

## Current status

### Fixed and deployed

- Business creation is account-rate-limited and serialized against parallel bypass.
- Shift creation is account-rate-limited and unverified accounts are limited to three future open shifts.
- A user can see their own workplace shift in Worker discovery but authoritative self-booking is blocked.
- Raw public `shifts` reads now honor `businesses.marketplace_status = 'active'`; restricted workplaces cannot bypass the public RPC through direct REST reads.
- Internal event-trigger helper `rls_auto_enable()` is no longer executable by app roles.
- Legacy `save_business_shift(...)` and internal `is_business_operator(uuid)` are no longer exposed to normal clients.
- Push subscriptions are limited to 10 active subscriptions per account, registration is serialized, and endpoint/key payload sizes are bounded.
- Security anomaly scanner runs every five minutes and records alerts for:
  - 5+ accounts / 10 minutes
  - 5+ Businesses / 10 minutes
  - 10+ shifts / 10 minutes
  - 3+ Businesses from one account / 60 minutes
  - 8+ shifts from one account / 10 minutes
- Security alerts are private, admin-readable only through the hardened admin gate, and fan out through the existing important notification pipeline.
- Admin authorization now requires all three server-side conditions: the account is a DB admin, the JWT is AAL2, and the account has exactly one verified MFA factor — the pinned trusted TOTP. Enrolling and verifying an additional factor causes the trusted-admin gate to fail.
- Admin reads of private `business-verification` Storage objects now use the same pinned trusted-MFA gate. The Storage predicate lives in the non-exposed `private` schema, so this hardening does not make `is_trusted_admin_session()` callable through the public Data API.
- A separate five-minute admin-MFA scanner raises a critical alert if the pinned factor disappears/becomes unverified or any additional verified MFA factor appears.
- Analytics-admin RPCs now inherit the same trusted AAL2 admin gate instead of accepting an AAL1 admin session.
- Public analytics ingestion is rate-limited server-side at 20 events / 10 minutes / analytics session, 60 / 10 minutes / authenticated account, and 120 / 10 minutes / source IP. Rate-limit state lives in the non-exposed `private` schema, stores only short-lived hashed keys, and is cleaned hourly.
- Direct client UPDATE access to `public.users` has been removed completely; profile/admin role changes cannot be made through raw table updates.
- Share preview no longer trusts arbitrary `Host` / `X-Forwarded-Host` values for production redirects.
- HSTS, clickjacking, MIME sniffing, referrer, camera, and microphone response protections are present.
- Runtime dependency audit is clean. The transitive `source-map-js` high-severity build-chain advisory was pinned to the patched release.
- No service-role key, private key, or server secret is present in tracked browser source. `.env` remains ignored.
- All public application tables have RLS enabled.
- The 21 Supabase “RLS enabled with no policy” INFO findings are intentional private/RPC-only tables; none has direct `anon` or `authenticated` table grants.
- SECURITY DEFINER functions use an explicit `search_path`. The sensitive mutation/admin functions reviewed have explicit self/operator/admin guards.
- Verification evidence and Worker media remain private buckets. Marketplace media is intentionally public-read and restricted for writes by operator policies.

### CAPTCHA / bot protection is active in production

The email/password Auth modal passes a Cloudflare Turnstile `captchaToken` to Supabase for signup and password sign-in. Production has the Turnstile site key in the Vercel-built bundle and the matching provider secret is enabled in Supabase Auth.

Production Auth logs confirm enforcement: direct `/signup` requests without `captcha_token` are rejected with `captcha_failed` before an account is created.

During activation, the existing bot created 15 final accounts immediately before enforcement (15 Businesses / 45 shifts, no bookings and no `business_validation_v3` analytics). The anomaly scanner raised account, Business and shift spike alerts. Those 15 accounts and their marketplace data were removed with a targeted safety-fused cleanup while preserving all Round 3 analytics.

After CAPTCHA enforcement began, the same no-token signup pattern continued but was rejected; no further accounts were created by that vector.

### Auth rate limits are configured

Production **sign-up + sign-in** is set to **10 requests / 5 minutes / IP**. Token refresh, token verification, email/SMS send limits and anonymous-user limits remain near the existing Supabase defaults to avoid false positives for users sharing café/workplace Wi-Fi.

IP Address Forwarding remains disabled because the browser talks directly to Supabase Auth; ShiftHuế is not proxying end-user Auth through a trusted secret-key backend.

The application handles Auth 429 responses with user-facing Vietnamese copy.

### Password hardening

Client signup and production Supabase Auth both require at least **8 characters**. **Secure password change** is enabled. Secure email change remains enabled.

Supabase Security Advisor still reports **Leaked Password Protection Disabled** because that control is not available on the current project plan. This is an accepted plan limitation rather than a missing application configuration.

### Admin authorization and sensitive API exposure

Production runtime tests were performed under an ordinary authenticated account, including a simulated AAL2 session:

- A normal account remains non-admin at both AAL1 and AAL2.
- An admin account at AAL1 receives `ADMIN_MFA_REQUIRED`.
- An AAL2 admin account only passes the trusted-admin gate when exactly one verified MFA factor exists and it is the pinned trusted TOTP.
- A synthetic AAL2 admin session with that production factor state successfully passes the backend gate.
- `public.users` has no client UPDATE policy or UPDATE column grants; neither `role`, `display_name`, nor `id` can be changed through raw PostgREST table updates.
- RLS prevents an authenticated account from reading another `public.users` row.
- Normal clients cannot directly read `auth.users`, raw Businesses, Worker profiles, verification submissions, or security alerts.
- Admin verification detail intentionally contains sensitive review-only data such as owner email, masked phone, Business contact fields, evidence paths, review notes, flags and reports; these fields are only returned after the server-side trusted-admin MFA gate.
- The anonymous RPC surface is limited to open shift discovery, public workplace reads, public workplace shift reads, and analytics ingestion. It does not return owner email/phone, verification evidence, review notes, security alerts, or admin state.
- Public workplace/shift RPCs no longer expose raw internal verification workflow states such as `draft`, `needs_info`, `rejected`, or `revoked`; they return only normalized `verified`, `pending`, or `null`.

### Alert delivery caveat

There is one admin account, but currently no active Web Push subscription for that admin. Security alerts will still appear in the in-app notification center; browser push will begin only after the admin account explicitly enables notifications.

## Supabase Security Advisor interpretation

Current security advisor findings after the fixes:

- `rls_enabled_no_policy`: 21 INFO — reviewed; intentional private/RPC-only tables, zero direct app-role grants.
- `anon_security_definer_function_executable`: 4 WARN — intentional public API surface:
  - `get_open_shifts()`
  - `get_public_workplace(uuid)`
  - `get_public_workplace_open_shifts(uuid)`
  - `track_analytics_event(...)` — intentionally public for anonymous visit tracking, now bounded by server-side session/account/IP rate limits.
- `authenticated_security_definer_function_executable`: warnings remain because ShiftHuế intentionally exposes RPC-only application actions. These require authorization inside the function and were reviewed as part of this pass.
- `auth_leaked_password_protection`: 1 WARN — accepted current-plan limitation; the control is unavailable on this project plan.

Do not “fix” the RPC warnings mechanically by switching all functions to SECURITY INVOKER; many are intentionally narrow façades over tables that have no direct client grants.

## Residual hardening backlog

These are not launch blockers for the small Round 3 validation, but should be addressed before broader scale:

1. Content-Security-Policy is now enforced in production with explicit allowlists for Turnstile, Google Maps, Supabase and current external imagery. The share preview redirect was moved out of inline JavaScript into a same-origin static script so CSP does not require `unsafe-inline` for scripts.
2. Worker-avatar and shift-image uploads now require short-lived one-time backend upload intents. Workplace and verification uploads have account-level prepare rate limits. A remaining low-level hardening improvement is periodic cleanup of expired unconsumed upload intents/orphan Storage objects.
3. User-controlled Business, shift, Worker profile, invite, support, review/report and verification text/array payloads now have database-level size/count constraints.
4. Consider moving internal authorization predicates used by Storage policies into a non-exposed/private schema where practical.
5. Set Supabase Auth's maximum enrolled MFA factors to **1** if the hosted project exposes that control. The trusted-factor DB gate already blocks additional factors from admin access, but limiting enrollment reduces account-takeover recovery risk further.
6. Review Supabase database SSL enforcement, network restrictions, organization MFA, and backup/PITR settings in the project dashboard.
7. Performance Advisor items (foreign-key indexes and RLS init-plan optimization) are performance work, not current authorization vulnerabilities, but should be handled before traffic grows.

## Validation completed

- TypeScript/Vite production build passes.
- Application security/regression tests pass.
- Supabase linked-project DB lint returns no error-level findings.
- Dependency audit reports zero known vulnerabilities after the `source-map-js` patch.
- Production responds over HTTPS with HSTS and the baseline browser security headers.
- CSP is enforced with `Content-Security-Policy`; `Content-Security-Policy-Report-Only` is no longer used.
- Production marketplace anomaly cron and admin-MFA anomaly cron are active at `*/5 * * * *`; the admin currently has exactly one pinned verified MFA factor and no MFA anomaly alert is active.
- Production anomaly detection successfully caught the CAPTCHA cutover incident with three alerts; these alerts are intentionally retained as incident evidence.
- Production is back to the clean validation baseline: 8 preserved accounts, 0 Businesses, 0 shifts, 0 bookings, 0 Storage objects, and Round 3 analytics preserved.
- Storage insert policies for Worker avatars and shift images now require an active one-time upload intent issued to the authenticated account.
- Database-level payload constraints are validated successfully against current production data.
- Analytics rate-limit runtime probes confirm request 21 for one session, request 61 for one authenticated account, and request 121 for one source IP are rejected with `ANALYTICS_RATE_LIMIT`; probe transactions left production analytics unchanged.
- Production CSP is live in enforcement mode; HSTS and baseline headers remain enforced.
