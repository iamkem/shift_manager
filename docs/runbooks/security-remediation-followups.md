# Security remediation — apply later

This runbook is the operator checklist for the low-trust marketplace hold. Nothing in this file has been executed against production. Do not ban accounts, enable dispatch, change Auth settings, rotate keys, or deploy edge functions from this document until the owner approves that specific step.

No personal data belongs here. The October 18 cohort is selected only through `private.marketplace_abuse_email_domains`.

## Product decision

A normal new Huế café on a clean session IP can create a shop and publish without waiting. Drafts stay available in every status. Phone OTP is the fast path out of `pending_review`. Shared session IPs are held, not blocked, until five other owners have created shops on that exact IP in seven days.

`pending_review` copy shown to the owner: "Nơi làm việc đang được duyệt, thường trong vài giờ."

### C1 — not applied literally

The review asked for every shop without a verified phone to start in `pending_review`. That would stop a real café that signs up with email and publishes before OTP. The shipped rule holds a shop only when there is a suspicious signal:

- exact session IP shared with at least one other owner in 7 days, and the owner has no verified phone;
- or the IPv4 /24 is shared with 8 or more other owners in 7 days (carrier NAT: hold, never a hard block);
- or an existing automatic rule already restricts the shop (abuse-domain list, cross-account burst, repeated shift text).

Phone-verified owners stay `active` below the exact-IP hard cap. Google signup with a clean IP is `active` for the same reason any clean IP is `active`. Google does not bypass a shared IP.

Admins approve a hold with the existing `restore_business_marketplace` action. Confirming a phone moves that owner's `pending_review` shops back to `active`.

### H2 — phone OTP step-up, not Turnstile on create

Option (b). Turnstile already sits on email signup and password sign-in. The October 18 traffic still created accounts after that check, so another captcha on shop creation would add friction for every café without closing the path that was actually used.

Option (a), an edge function in front of `create_business` plus revoking `authenticated` execute, cannot ship in the same change as the database migration. Applying the revoke before that function is deployed would stop every owner from creating a shop.

Flagged shops already cannot publish. The owner sees the pending-review copy and can confirm a phone number to publish immediately. That is the step-up, and it applies only after a suspicious signal.

## Apply later, in this order

Do these only with the owner's approval, against the production project, after the migration files in this change have been reviewed. Do not run them as part of CI.

### 1. [SEC] Create the listing-report IP HMAC key before the migrations

Create this in the Supabase Dashboard Vault UI before applying the migrations below. Do not create it with SQL. A `vault.create_secret` statement would put the value in the database query logs.

Name: `listing_report_ip_hmac_key`

Generate the value outside the repo and paste it into that Dashboard form. The migration reads the secret and does not create it. Without the key, listing reports are stored and never hold a shop: the IP hash stays null, so the three-reporter hold never counts them.

### 2. [DB] Apply the new migration files before the frontend

Apply the database first, then the frontend. The client falls back if it is deployed before the database: `get_open_shifts(p_limit, p_offset)` on a PGRST202 retries `get_open_shifts()` with no arguments, and the listing-report button shows that reporting is not ready yet. The other direction matters too: do not leave the new database live for long without this frontend, because a publish that is held now returns a draft shift id instead of an error.

Apply, in filename order:

1. `supabase/migrations/20261115120000_low_trust_marketplace_hold.sql`
2. `supabase/migrations/20261115120100_security_signal_followups.sql`
3. `supabase/migrations/20261115140000_security_review_fixes.sql`

This adds `pending_review`, the session-IP signal, listing reports, the alert rules, the Telegram outbox (disabled), feed pagination, and the index/RLS changes. It does not ban users and does not enable email or Telegram delivery.

Shops that already existed are backfilled into `private.business_creation_signals` from the owner and the earliest `auth.sessions` IP. A historical shop with no session IP is not part of a shared-IP cluster. That is the only gap in the 7-day window.

A new shop with no session id or no gateway IP is held unless the owner phone is already verified. A normal browser session has both, so a unique IP still publishes.

Confirm on a disposable local database first. `node scripts/run-local-trust-scenarios.mjs` replays the scenarios as `authenticated`, with commits between steps. It refuses any non-loopback database. GitHub Actions runs the same file against `supabase start` in `.github/workflows/marketplace-hold-db.yml`.

### 3. [DB] Enable critical email dispatch only after a Resend key exists

Leave `private.security_email_dispatch_configuration.enabled` false until the Resend key and the verified sender are stored in Supabase, and `security_alert_dispatch_secret` exists in Vault. Prepared statement, not run by this change:

```sql
update private.security_email_dispatch_configuration
set enabled = true, updated_at = now()
where singleton;
```

Email remains critical-only. Warning alerts stay on the in-app/push notification and, once enabled, Telegram.

### 4. [SEC] Deploy the Telegram function, then enable it

Deploy `security-telegram-alerts` only when ready. Set these Edge secrets outside the repo and outside this change. Do not commit them:

- `TELEGRAM_BOT_TOKEN`
- `TELEGRAM_CHAT_ID`
- `SECURITY_ALERT_DISPATCH_SECRET` (the same Vault secret the email dispatcher already uses)

Messages are the alert kind, a count, and `https://shifthue.vn/admin/businesses`. No email address, phone number, or IP is included.

The cron `dispatch-security-telegram` is installed by the migration and returns immediately while this row is false. Prepared statement, not run by this change:

```sql
update private.security_telegram_dispatch_configuration
set enabled = true, updated_at = now()
where singleton;
```

The daily digest cron runs at 01:00 UTC (08:00 ICT) and records support-request and alert counts only.

### 5. [PROD] Redeploy the other edge functions

Redeploy these so the constant-time secret compare and the 401 counter are what production runs:

- `dispatch-web-push`
- `security-email-alerts`
- `cleanup-business-verification-evidence`
- `security-telegram-alerts` (after the Telegram function is deployed)

`maintenance-cleanup-test-media-20261006` is not in this repository. Deleting it from the hosted project is a separate production change and was not done.

### 6. [AUTH] Ban the October 18 cohort after an evidence export

Do not edit `auth.users` directly. Use the Auth admin API so the ban, sessions, and refresh tokens are revoked together. Do not run this until an export of matching account ids has been reviewed. The export is by domain membership, not by a pasted address list.

```sql
-- Preview only. Do not update auth.users from this query.
select u.id, u.created_at, u.banned_until
from auth.users u
where lower(split_part(coalesce(u.email, ''), '@', 2)) in (
  select d.domain
  from private.marketplace_abuse_email_domains d
  where d.reason like '2026-10-18%'
)
order by u.created_at;
```

For each reviewed id, with the service role stored outside this repo:

```js
await admin.auth.admin.signOut(userId, 'global')
await admin.auth.admin.updateUserById(userId, { ban_duration: '876000h' })
```

`signOut(..., 'global')` revokes sessions and refresh tokens. `ban_duration` is the Auth admin ban. `876000h` is 100 years and is the stand-in for a permanent ban; pick the duration the owner wants. Do not `UPDATE auth.users SET banned_until`.

### 7. [AUTH] SMS and phone signup

The app adds a phone with `auth.updateUser` and confirms it with `verifyOtp` type `phone_change`. It does not call phone signup or `signInWithOtp`.

In the Supabase Auth and Vonage dashboards, when approved:

- Allow SMS to `+84` only.
- Set a daily Vonage spend cap the owner chooses.
- Lower the Supabase phone/SMS sends-per-hour limit.
- Disable phone signup if that Auth setting is on. Keep phone change so the OTP fast path still works.

### 8. [AUTH] Leaked-password protection and minimum length

In Supabase Auth settings, when approved:

- Enable leaked-password protection.
- Set the minimum password length to at least 8.

The email/password form already collects a password. This change does not alter that UI.

### 9. [PROD] Google Maps key restriction

The app loads the Maps JavaScript API (`maps.googleapis.com/maps/api/js`) and can build an Embed API place URL. Restrict the browser key to the `https://shifthue.vn/*` referrer and to those APIs only. Confirm the allowed referrers also include any approved preview origin the owner still wants. Do not print the key into a ticket.

### 10. [DB] Marketplace restrictions go through the audited RPC

Operators restrict a shop with `restrict_business_marketplace` (trusted admin MFA). That RPC writes the verification event. Do not update `businesses.marketplace_status` to `restricted` by hand. Holds created by the new rules use `pending_review` and are approved with `restore_business_marketplace`.

`restore_business_marketplace` writes one row in `private.marketplace_ip_hold_exemptions`. That exemption is permanent for the shop. A later publish skips the exact-IP cap (`SHIFT_PUBLISH_IP_RATE_LIMIT`) and the missing-session hold, and it does not open a new shared-IP hold. Deleting the shop removes the exemption. There is no expiry.

## What the migration already enforces

- Draft saves do not require `active`.
- Publishing a `pending_review` shop raises `WORKPLACE_PENDING_REVIEW`.
- Five other owners on the same exact session IP in seven days raises `BUSINESS_CREATION_RATE_LIMIT` before the new shop is inserted.
- Listing reports require a verified phone, allow five reports per reporter per day, and one report per reporter per shift. `deposit_request` and `safety` raise a critical alert. Three eligible reporters, one per HMAC of the session IP, put an unverified shop in `pending_review`. A verified case is alerted and not held. Without the Vault key, listing reports never hold a shop.
- Security email stays critical-only. Warning and critical both create the existing important in-app notification, which already enqueues web push, and both enqueue Telegram.
- `public.get_open_shifts` returns at most 200 rows and accepts `p_offset`.
- `public.request_push_dispatch` returns before the Vault read when no push job is due.

## Still not done in this change

- Not every `SECURITY DEFINER` function uses `search_path = ''`. New helpers do. The large product RPCs pin `pg_catalog, public`. A later pass can qualify the rest.
- Analytics keeps events that are not `public_home_viewed`, including direct links and `/business` landings. The global cap is 300 events per minute.
- Analytics uses gateway `X-Real-IP`. The leftmost `X-Forwarded-For` value is not trusted. If `X-Real-IP` is missing, only the rightmost forwarded hop is used.
- A session JWT with no `session_id`, or a session with no IP, is held unless the owner phone is already verified.
- Captcha failures are not scanned from `auth.audit_log_entries`. That table has no rows on this project, so a SQL rule against it cannot fire. Those failures stay in the Auth log explorer.
