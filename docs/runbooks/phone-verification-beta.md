# ShiftHuế — Phone Verification Beta Runbook

Date: 2026-09-10

## Purpose

Phone verification is the account-level trust baseline for ShiftHuế public beta. It proves only that the signed-in user controls the submitted phone number. It does not prove legal identity, Business ownership, or hiring authority.

The product code is not release-ready for real OTP delivery until every release check below is completed against the linked production Supabase project and the selected SMS provider.

## Release owner

Only the ShiftHuế operator with access to the Supabase project and SMS-provider account should change provider credentials, spend limits, or Auth security settings.

Never paste SMS-provider credentials into chat, source code, screenshots, issue descriptions, or Vite environment variables.

## 1. Supabase phone Auth

Before inviting beta users:

- Enable phone-based identity updates/OTP delivery for the linked Supabase project.
- Configure one supported SMS provider in Supabase Auth.
- Keep provider credentials only in the provider/Supabase secret configuration, never in the browser bundle.
- Confirm the project still supports the existing email/password login flow after phone Auth is enabled.
- Confirm an existing account can add a phone without creating a second ShiftHuế account.
- Confirm a new signup can return after email confirmation and continue to phone verification.

Release evidence to record privately:

- date/time of configuration check;
- operator who checked it;
- provider name;
- whether production delivery test passed.

Do not record provider secrets in the evidence.

## 2. Vietnamese SMS delivery test

Before public beta, use real Vietnamese mobile numbers controlled by the test team.

Required minimum:

1. Send OTP to one Vietnamese carrier number.
2. Complete the OTP successfully.
3. Repeat with a number on a second carrier.
4. Confirm OTP arrives within a practical onboarding window.
5. Confirm the final Auth user has a canonical phone and non-null `phone_confirmed_at`.
6. Confirm resending does not create a second user/account.

If either carrier cannot receive OTP reliably, do not open public beta until delivery is understood or the provider is changed.

## 3. OTP expiry and rate limits

Review the production Supabase Auth settings immediately before beta and record the effective values privately.

Verify:

- OTP expiry is finite and short enough for account security;
- repeated SMS requests are rate limited;
- repeated invalid OTP attempts cannot be spammed indefinitely;
- the UI's 60-second resend cooldown is not treated as the security boundary;
- server/provider limits remain authoritative if the browser is bypassed.

The application must continue to use generic error messages for rate limiting and duplicate/existing phone conditions.

## 4. CAPTCHA / bot protection

Enable CAPTCHA/bot protection for Auth flows where supported by the selected Supabase configuration.

Preferred beta option: Cloudflare Turnstile if it is supported by the active Auth flow/configuration.

Verify:

- bot protection is enabled in production, not only locally;
- any public site key is treated as public configuration;
- the CAPTCHA secret remains server-side/Supabase-side;
- phone OTP can still be completed from the production origin;
- failed CAPTCHA cannot trigger SMS delivery.

If the chosen phone-change API path cannot apply CAPTCHA directly, document that limitation before beta and compensate with strict Supabase/provider SMS rate/spend limits rather than pretending CAPTCHA protects that call.

## 5. SMS spend and abuse controls

Configure provider-side controls before beta:

- a conservative daily/monthly SMS spend ceiling;
- billing alerts where available;
- geographic sending restricted to Vietnam where supported and appropriate;
- provider logs/alerts sufficient to identify an OTP flood;
- a process for immediately disabling phone OTP sending if abuse occurs.

The product must remain browseable if SMS delivery is temporarily disabled; sensitive actions stay blocked until phone verification is available again.

## 6. Privacy checks

Confirm:

- no full account phone is shown to Workers or unrelated Businesses;
- no `phone_verified` client-writable database field exists;
- `auth.users.phone` + `phone_confirmed_at` remain the server source of truth;
- no SMS-provider credential appears in `VITE_*` variables;
- logs/screenshots used for beta support mask phone numbers where full value is unnecessary.

Repository check:

```bash
grep -RIniE 'twilio_auth_token|messagebird.*secret|vonage.*secret|sms.*secret' . \
  --exclude-dir=.git --exclude-dir=node_modules --exclude-dir=dist
```

Expected: no real provider credential or secret committed to the repository.

## 7. Server authorization smoke

After every phone-gate migration change, verify against the linked project:

- signed-out caller → `AUTH_REQUIRED`;
- signed-in user with no confirmed phone → `PHONE_VERIFICATION_REQUIRED` for booking;
- same unverified user → `PHONE_VERIFICATION_REQUIRED` for Business creation;
- same unverified user → `PHONE_VERIFICATION_REQUIRED` for Manager-invite acceptance;
- confirmed-phone user passes the phone gate and then hits the normal downstream authorization/state rules;
- `anon` and `authenticated` roles cannot execute `require_verified_phone()` directly.

Use transactions/rollback for temporary Auth/test-state changes.

## 8. UI smoke

Manually test production or a production-equivalent origin at mobile and desktop widths:

- new signup with immediate session → phone step opens;
- new signup requiring email confirmation → returning/signing in resumes phone step in the same browser;
- legacy account can log in normally and is prompted only when starting a sensitive action;
- logged-out Worker: Book → Login → Phone → OTP → Booking confirmation;
- unverified user: Create Business → Phone → OTP → Business form;
- unverified invitee: Accept Manager invite → Phone → OTP → invitation accepted;
- closing an action-triggered phone modal does not perform the pending action;
- wrong/expired OTP uses concise Vietnamese error copy;
- resend stays disabled for 60 seconds in the UI;
- duplicate/existing phone copy does not reveal another account's identity.

## 9. SMS-provider outage procedure

If production SMS delivery becomes unavailable:

1. Do not bypass `require_verified_phone()` or manually set `phone_confirmed_at` for ordinary users.
2. Keep public browsing available.
3. Surface a concise temporary verification error when users attempt a sensitive action.
4. Check provider status/logs and Supabase Auth delivery errors.
5. Pause paid acquisition that depends on successful onboarding if the outage persists.
6. Restore provider delivery and run one real OTP smoke before declaring recovery.

Do not create a hidden "skip OTP" client flag for support.

## 10. Go / no-go checklist

Public beta is **GO** only when all are true:

- [ ] Production Supabase phone Auth is enabled.
- [ ] SMS provider is configured with no client-exposed secret.
- [ ] OTP succeeds on at least two Vietnamese carrier numbers.
- [ ] OTP expiry and server-side rate limits were reviewed and recorded.
- [ ] CAPTCHA/bot protection is enabled where technically supported, or the unsupported path is explicitly documented with compensating SMS limits.
- [ ] Provider spend/abuse ceiling is configured.
- [ ] Server authorization smoke passes.
- [ ] Mobile + desktop phone/OTP UI smoke passes.
- [ ] Existing email/password authentication still works.
- [ ] No ordinary-user support path bypasses phone verification.

If any required item is unchecked, Phone Trust remains a beta blocker rather than being silently bypassed.
