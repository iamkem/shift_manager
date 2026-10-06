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
- Security alerts are private, AAL2-admin-readable, and fan out through the existing important notification pipeline.
- Share preview no longer trusts arbitrary `Host` / `X-Forwarded-Host` values for production redirects.
- HSTS, clickjacking, MIME sniffing, referrer, camera, and microphone response protections are present.
- Runtime dependency audit is clean. The transitive `source-map-js` high-severity build-chain advisory was pinned to the patched release.
- No service-role key, private key, or server secret is present in tracked browser source. `.env` remains ignored.
- All public application tables have RLS enabled.
- The 19 Supabase “RLS enabled with no policy” INFO findings are intentional RPC-only tables; none has direct `anon` or `authenticated` table grants.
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

### Alert delivery caveat

There is one admin account, but currently no active Web Push subscription for that admin. Security alerts will still appear in the in-app notification center; browser push will begin only after the admin account explicitly enables notifications.

## Supabase Security Advisor interpretation

Current security advisor findings after the fixes:

- `rls_enabled_no_policy`: 19 INFO — reviewed; intentional private RPC-only tables, zero direct app-role grants.
- `anon_security_definer_function_executable`: 4 WARN — intentional public API surface:
  - `get_open_shifts()`
  - `get_public_workplace(uuid)`
  - `get_public_workplace_open_shifts(uuid)`
  - `track_analytics_event(...)`
- `authenticated_security_definer_function_executable`: warnings remain because ShiftHuế intentionally exposes RPC-only application actions. These require authorization inside the function and were reviewed as part of this pass.
- `auth_leaked_password_protection`: 1 WARN — external Auth setting still to enable.

Do not “fix” the RPC warnings mechanically by switching all functions to SECURITY INVOKER; many are intentionally narrow façades over tables that have no direct client grants.

## Residual hardening backlog

These are not launch blockers for the small Round 3 validation, but should be addressed before broader scale:

1. Content-Security-Policy is deployed in Report-Only mode with explicit allowlists for Turnstile, Google Maps, Supabase and current external imagery. Keep it in Report-Only through the current validation smoke; move the same policy to enforcement only after auth/map/feed are manually verified.
2. Worker-avatar and shift-image uploads now require short-lived one-time backend upload intents. Workplace and verification uploads have account-level prepare rate limits. A remaining low-level hardening improvement is periodic cleanup of expired unconsumed upload intents/orphan Storage objects.
3. User-controlled Business, shift, Worker profile, invite, support, review/report and verification text/array payloads now have database-level size/count constraints.
4. Consider moving internal authorization predicates used by Storage policies into a non-exposed/private schema where practical.
5. Review Supabase database SSL enforcement, network restrictions, organization MFA, and backup/PITR settings in the project dashboard.
6. Performance Advisor items (foreign-key indexes and RLS init-plan optimization) are performance work, not current authorization vulnerabilities, but should be handled before traffic grows.

## Validation completed

- TypeScript/Vite production build passes.
- Application security/regression tests pass.
- Supabase linked-project DB lint returns no error-level findings.
- Dependency audit reports zero known vulnerabilities after the `source-map-js` patch.
- Production responds over HTTPS with HSTS and the baseline browser security headers.
- CSP has been staged as `Content-Security-Policy-Report-Only` so policy mistakes cannot interrupt Round 3 while the allowlist is smoke-tested.
- Production anomaly cron is active at `*/5 * * * *`.
- Production anomaly detection successfully caught the CAPTCHA cutover incident with three alerts; these alerts are intentionally retained as incident evidence.
- Production is back to the clean validation baseline: 8 preserved accounts, 0 Businesses, 0 shifts, 0 bookings, 0 Storage objects, and Round 3 analytics preserved.
- Storage insert policies for Worker avatars and shift images now require an active one-time upload intent issued to the authenticated account.
- Database-level payload constraints are validated successfully against current production data.
- Production CSP is live in Report-Only mode; HSTS and baseline headers remain enforced.
