# ShiftHuế — Admin Verification Beta Runbook

Date: 2026-09-11

## Purpose

This runbook covers the dedicated ShiftHuế Admin account, strong sign-in confirmation for Business verification, evidence retention, and emergency review actions before public beta.

The Admin account is an operating account, not a normal Worker or Business account. Never use it as Owner/Manager of a real Business.

## 1. Dedicated Admin account

Before public beta:

1. Create a separate Auth account used only for ShiftHuế administration.
2. Confirm the account exists in `public.users`.
3. Manually set only that account's `public.users.role = 'admin'` using a privileged operator path.
4. Do not expose any UI/RPC that lets a signed-in user promote itself to Admin.
5. Confirm the Admin account is not present in `business_members` for any Business it may review.

After bootstrap, verify `get_admin_context()` reports Admin access but does not allow verification review until the stronger sign-in step is completed.

## 2. Authenticator setup

The Admin must enroll an authenticator app before reviewing evidence.

Required manual smoke:

- open `/admin/businesses` while signed in as the dedicated Admin;
- enroll the authenticator from the QR shown by ShiftHuế;
- enter a valid 6-digit code;
- confirm the verification queue loads only after the extra security step;
- sign out/sign back in and confirm a fresh authenticator code is required before review data is visible;
- confirm a normal Worker/Owner/Manager receives no Admin review access.

Do not screenshot or store the authenticator secret outside the intended authenticator setup flow.

## 3. Review checklist

For every Business verification decision, the Admin reviews these four checks against the current submission:

- nơi làm việc tồn tại;
- người liên hệ đáng tin cậy và có thể đối chiếu;
- quyền đại diện/tuyển người đã được xác nhận;
- địa điểm làm việc tồn tại.

Each check needs a concise source/note. Verification may proceed only when all four pass and there is no unresolved critical red flag.

The verified badge means ShiftHuế checked workplace information and the recruiting account's management/hiring authority. It is not a guarantee of future safety, conduct, or payment.

## 4. Conflict rule

An Admin who is Owner or Manager of the target Business must not verify or re-verify that Business.

The backend must return `ADMIN_SELF_VERIFICATION_DENIED`. Do not work around this by editing membership or verification tables from the browser.

## 5. Emergency review procedure

If a serious report or new evidence appears after a Business was verified:

1. Open the Business in Admin review.
2. Move it to **Đang xem xét** with a concise reason.
3. Confirm `businesses.is_verified` becomes false immediately.
4. Existing bookings/history remain intact; new verified-only discovery/publishing stays blocked.
5. Preserve active evidence while the review is open.
6. Resolve/re-review and verify again only when all four current checks pass and no critical flag remains; otherwise revoke.

Never delete historical submissions/events to make a case look clean.

## 6. Evidence retention policy

Verification evidence is private and temporary:

- identity evidence: normally due 7 days after a final decision;
- other verification evidence: normally due 30 days after a final decision;
- evidence under active investigation has `preservation_hold = true` and must not be deleted;
- deleted Storage objects keep their database metadata, submission links, checks, and audit events.

The cleanup worker claims at most 100 due objects per run. Claims expire after 30 minutes so failed Storage deletions can be retried safely.

## 7. Cleanup secret setup

Generate one long random value for `CLEANUP_CRON_SECRET` outside source control.

Store the same value in:

- Supabase Edge Function secret `CLEANUP_CRON_SECRET`;
- Supabase Vault entry used by the scheduler request.

Never commit, log, paste into screenshots, or expose this value through `VITE_*` variables.

The Edge Function also uses Supabase runtime values `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`. The service-role key must never enter the browser bundle.

## 8. Deploy cleanup Edge Function

Deploy `cleanup-business-verification-evidence` with normal JWT verification enabled.

The scheduled request must:

- use `POST`;
- include a valid project Authorization header for Edge Function invocation;
- include `x-cleanup-secret` whose value comes from Vault;
- never hard-code either credential in source or scheduler SQL text.

Recommended schedule for beta: once daily. The migration creates the cron job but the follow-up guard leaves it disabled by default; enable it only after both Vault credentials are configured and a manual cleanup invocation succeeds.

## 9. Retention smoke test

Before enabling the daily schedule, use synthetic verification evidence and prove:

1. one non-held row with `delete_after` in the past is claimed;
2. its private Storage object is deleted;
3. metadata remains and `deleted_at` is recorded;
4. linked submission/check/event rows remain;
5. a row with `preservation_hold = true` is not claimed;
6. running cleanup again does not reprocess an already deleted row;
7. two claimers cannot receive the same actively claimed row;
8. a simulated failed deletion becomes claimable again after the 30-minute stale-claim window.

Use synthetic/test evidence only. Do not deliberately expire a real pending Business document to test cleanup.

## 10. Public-beta go/no-go

Admin verification is **GO** only when all are true:

- [ ] Dedicated Admin account exists and is not a real Business member.
- [ ] Admin authenticator setup works and review data is inaccessible before the stronger sign-in step.
- [ ] Normal Worker/Owner/Manager cannot read Admin queue/detail/evidence.
- [ ] Four-check + critical-flag hard gate is confirmed server-side.
- [ ] Self-verification conflict rule is confirmed.
- [ ] Under-review immediately removes verified publishing/discovery eligibility without deleting existing bookings.
- [ ] Private Business contact/evidence does not leak through raw table access.
- [ ] Cleanup Edge Function is deployed with private secrets only.
- [ ] Daily scheduler is configured from Vault.
- [ ] Synthetic retention smoke passes.

Do not run public-beta marketplace cleanup until Trust QA has been manually accepted.
