# ShiftHuế Security Hardening Phase 2 — 2026-10-19

## Executive status

**Production backend protections deployed, local integration tests passed, frontend share-preview optimization released when Git/Vercel deploy completes.** One external dependency remains: real security alert **email delivery requires a Resend API key** in Supabase Edge Secrets. It has deliberately **not** been claimed live or marked as sent.

Supabase project: `svzywsimibnedhamyhaq`. No live test accounts created, no bulk load or destructive changes to evidence.

## Shipped backend migration list

1. `20261018175531_share_preview_single_shift.sql`
   - New `get_public_shift_share_preview(p_shift_id uuid)` returns only safe public metadata for a single open, future shift belonging to an active workplace, or null.
   - Prevents repeatedly fetching the entire open-feed from the Vercel social-preview function. Has safe anon EXECUTE, excludes staff/private fields.
2. `20261018175532_business_invite_rate_limit.sql`
   - Owner-only invitations limited per owner to five in one hour, twelve in 24 hours, and five concurrent pending invitations across owned workplaces. Serialized by account advisory lock. Format/bound checks added. UI displays a friendly Vietnamese limit message.
3. `20261018175533_cross_business_shift_content_review.sql`
   - New AFTER INSERT/UPDATE shift trigger uses server-authoritative rows and an advisory lock keyed by normalized description. When an unverified phone owner with a new unverified workplace posts the fourth identical description in 48 hours across four distinct Businesses, the posting Business is placed in `marketplace_status='restricted'` before transaction commit. Existing bookings/listings are retained for review but hidden from public discovery. Admin case + event reason `repeated_cross_business_shift_content` created.
   - Fail-open by design for verified phone and verified workplace, older (>48h) Businesses; intentional conservative false-positive tradeoff. Exact/reduced-form string matching is bypassable with large paraphrases. This is defense-in-depth, not a bot-proof guarantee.
4. `20261018175534_security_email_alert_queue.sql`
   - Private durable outbox populated automatically on new `critical` security alerts, unique per alert/admin, with bounded retries and SKIP LOCKED service-role-only claim/ack RPCs. No raw sensitive alert metadata is sent.
5. `20261018180518_schedule_critical_email_dispatch.sql`
   - `pg_cron` job exists every five minutes; default `enabled=false` in private config means it performs **no outgoing email requests** until delivery is configured.

Edge function `security-email-alerts` deployed with `verify_jwt=false` but requires `SECURITY_ALERT_DISPATCH_SECRET` request header. A fresh random shared secret was configured in Supabase Edge Secrets and encrypted Vault (`security_alert_dispatch_secret`). Its sender configuration is `ShiftHuế Security <hello@shifthue.vn>`. No credentials committed to Git.

## Required one-time provider action before email can be enabled

The project **does not** currently expose a `RESEND_API_KEY` Edge Secret. Auth SMTP configured in Supabase does not automatically make a Resend API token available to Edge Functions. Do not copy a key into the frontend or commit it to source.

1. Set `RESEND_API_KEY` as a Supabase **Edge Secret** on project `svzywsimibnedhamyhaq` using the Dashboard (or `supabase secrets set --project-ref svzywsimibnedhamyhaq RESEND_API_KEY=...` in a private terminal).
2. Verify the Resend sender `hello@shifthue.vn` is permitted for sending via the new API key.
3. Enable the scheduler with a trusted, admin-only SQL session:
   `UPDATE private.security_email_dispatch_configuration SET enabled=true, updated_at=now() WHERE singleton=true;`
4. Create one synthetic **critical** alert in a nonproduction test DB, or manually trigger through a controlled production alert process with consent; confirm `security_email_outbox.status='sent'`, Resend delivery and duplicate suppression. Do not simulate a production attack or send spam.
5. For incident response, subscribe at least one trusted admin browser to Web Push; current admin has zero active push subscriptions. Email is intended as a fallback, not a replacement for in-app alerts.

To pause email safely, set `enabled=false` through trusted SQL. Outbox records remain durable and retry at most four attempts when re-enabled.

## Local test results

- 579/579 Node tests PASS; Vite production build PASS.
- `tests/sql/security_phase2_e2e.sql`: rolled-back real PostgreSQL scenario with four independent accounts creating four Businesses and four matching descriptions; only the fourth is restricted; targeted anon preview returns public first shift and hides fourth; five manager invitations allowed but sixth denied; critical event queued, and `service_role` can claim (regular app role has no EXECUTE).
- SQL local fixture cleanup via `ROLLBACK`: zero test user records, zero Business fixtures, zero persistent queue items.
- `supabase db lint --local`: only four previously documented `STABLE`/VOLATILE warnings, unrelated to the Phase 2 migrations.
- Production read-only smoke after migrations: content trigger and critical queue trigger enabled; anon share RPC accessible; unauthorized email queue execution disallowed; email scheduler installed with enabled=false; no public shifts; 29 October 18 Businesses still restricted; 57 original shift records retained; no new Auth accounts in the last hour at snapshot.
- Unauthenticated call to `/functions/v1/security-email-alerts` returned 401 as designed.

## Remaining abuse risk and operational follow-ups

- Distinct content and rate-limited long-running Sybil accounts can still evade an exact-description threshold; do not rely on this rule as the only trust signal. Reuse phone/contact clues, human review for high-risk accounts, and consider trusted edge-level IP/reputation throttling without blocking normal shared networks.
- Email dispatch remains disabled until a real Resend API key is supplied and verified; do not claim emails were delivered.
- Any browser push subscription from admin requires their explicit permission on that browser.
- Provider billing controls (Vonage OTP spend), abuse reports, and continued review of accessible `SECURITY DEFINER` RPCs remain part of security operations.
- Error notifications and owner-facing review appeals should be monitored after launch; avoid false positives for legitimate similar job descriptions across businesses.
