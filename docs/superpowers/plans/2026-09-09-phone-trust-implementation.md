# ShiftHuế Phone Trust Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Require a server-verifiable phone OTP before Worker booking, Business creation, and Manager-invite acceptance without turning phone verification into identity/KYB verification.

**Architecture:** Supabase Auth remains the source of truth through `auth.users.phone` and `auth.users.phone_confirmed_at`. The client owns phone-entry/OTP UX and pending-action retry, while Postgres RPCs call one shared `require_verified_phone()` helper so UI bypasses cannot create marketplace obligations.

**Tech Stack:** React 19, TypeScript 7, Vite 8, Supabase Auth JS v2 loaded from CDN, Supabase Postgres migrations/RPCs, Node test runner.

**Spec:** `docs/superpowers/specs/2026-09-09-public-beta-trust-verification-design.md`

## Global Constraints

- A verified phone proves only control of that phone number.
- Do not add a client-writable `phone_verified` public-table field.
- Normalize Vietnamese numbers to E.164 before submitting to Supabase Auth.
- Full account phone stays private.
- Sensitive marketplace actions must be gated on the server even if the UI is bypassed.
- Existing accounts are preserved and verify their phone lazily on the next sensitive action.
- One account keeps Worker and Business capabilities; phone verification happens once per account.
- No heavy Worker KYC/CCCD in this plan.
- Do not push git unless explicitly requested by the user.

---

## File Structure

- Create `src/domain/phoneVerification.ts` — pure phone normalization, readiness, OTP validation, and UI-safe error mapping.
- Create `src/data/phoneVerificationData.ts` — Supabase Auth adapter for sending/verifying phone-change OTP.
- Create `src/components/PhoneVerificationModal.tsx` — phone + OTP modal with resend state.
- Modify `src/lib/supabase.ts` — type the Auth fields/methods needed by phone verification.
- Modify `src/components/AuthModal.tsx` — mark newly-created Auth user IDs for the post-email phone-onboarding step.
- Modify `src/App.tsx` — resume new-signup phone onboarding and route sensitive actions through one pending-action phone gate.
- Modify `src/styles.css` — phone modal layout using existing design tokens only.
- Create `tests/phone-verification.test.ts` — pure domain behavior.
- Create `tests/phone-verification-data.test.ts` — payload/error adapter behavior.
- Modify `tests/styles.test.ts` only if new CSS custom-property usage requires regression coverage.
- Create migration `supabase/migrations/20260909103000_phone_verification_gate.sql` — shared server helper + RPC enforcement.
- Create `docs/runbooks/phone-verification-beta.md` — required Supabase Auth/SMS/CAPTCHA configuration and smoke checklist.

---

### Task 1: Phone Verification Domain Contract

**Files:**
- Create: `src/domain/phoneVerification.ts`
- Test: `tests/phone-verification.test.ts`

**Interfaces:**
- Produces: `normalizeVietnamPhone(input: string): string | null`
- Produces: `isPhoneVerified(user: { phone?: string; phoneConfirmedAt?: string } | null): boolean`
- Produces: `validateOtpToken(token: string): string | null`
- Produces: `getPhoneVerificationErrorMessage(error: unknown): string`

- [ ] **Step 1: Write failing domain tests**

```ts
import assert from 'node:assert/strict'
import test from 'node:test'
import {
  getPhoneVerificationErrorMessage,
  isPhoneVerified,
  normalizeVietnamPhone,
  validateOtpToken,
} from '../src/domain/phoneVerification.ts'

test('normalizes common Vietnam mobile input to E.164', () => {
  assert.equal(normalizeVietnamPhone('0905 123 456'), '+84905123456')
  assert.equal(normalizeVietnamPhone('+84 905 123 456'), '+84905123456')
  assert.equal(normalizeVietnamPhone('84-905-123-456'), '+84905123456')
})

test('rejects malformed phone input', () => {
  assert.equal(normalizeVietnamPhone(''), null)
  assert.equal(normalizeVietnamPhone('12345'), null)
  assert.equal(normalizeVietnamPhone('+12025550123'), null)
})

test('phone is verified only when both phone and confirmation time exist', () => {
  assert.equal(isPhoneVerified(null), false)
  assert.equal(isPhoneVerified({ phone: '+84905123456' }), false)
  assert.equal(isPhoneVerified({ phone: '+84905123456', phoneConfirmedAt: '2026-09-09T10:00:00Z' }), true)
})

test('OTP token must contain six digits', () => {
  assert.equal(validateOtpToken('123456'), null)
  assert.equal(validateOtpToken('12 34'), 'OTP_INVALID')
})

test('maps phone auth errors without exposing account ownership', () => {
  assert.equal(
    getPhoneVerificationErrorMessage(new Error('User already registered')),
    'Số điện thoại này chưa thể dùng. Hãy thử số khác hoặc liên hệ ShiftHuế.',
  )
})
```

- [ ] **Step 2: Run the failing test**

Run: `node --test tests/phone-verification.test.ts`

Expected: FAIL because `src/domain/phoneVerification.ts` does not exist.

- [ ] **Step 3: Implement the pure domain functions**

Use this contract:

```ts
export interface PhoneVerificationUser {
  phone?: string
  phoneConfirmedAt?: string
}

export function normalizeVietnamPhone(input: string): string | null {
  const digits = input.replace(/\D/g, '')
  const national = digits.startsWith('84') ? `0${digits.slice(2)}` : digits
  if (!/^0\d{9}$/.test(national)) return null
  return `+84${national.slice(1)}`
}

export function isPhoneVerified(user: PhoneVerificationUser | null): boolean {
  return Boolean(user?.phone && user.phoneConfirmedAt)
}

export function validateOtpToken(token: string): string | null {
  return /^\d{6}$/.test(token) ? null : 'OTP_INVALID'
}
```

Map duplicate/rate-limit/expired/invalid-token failures to concise Vietnamese. The duplicate-number branch must use generic copy and must not identify another account.

- [ ] **Step 4: Run the domain test**

Run: `node --test tests/phone-verification.test.ts`

Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/domain/phoneVerification.ts tests/phone-verification.test.ts
git commit -m "feat: add phone verification domain contract"
```

---

### Task 2: Supabase Auth Phone Adapter

**Files:**
- Modify: `src/lib/supabase.ts`
- Create: `src/data/phoneVerificationData.ts`
- Test: `tests/phone-verification-data.test.ts`

**Interfaces:**
- Consumes: `normalizeVietnamPhone()` and `validateOtpToken()` from Task 1.
- Produces: `sendPhoneVerificationOtp(rawPhone: string): Promise<string>` returning canonical phone.
- Produces: `verifyPhoneOtp(phone: string, token: string): Promise<void>`.
- Produces: `getCurrentPhoneVerificationState(): Promise<{ phone?: string; phoneConfirmedAt?: string; verified: boolean }>`.

- [ ] **Step 1: Write failing adapter tests for payload builders**

Keep SDK calls thin by testing exported pure builders:

```ts
assert.deepEqual(buildPhoneUpdatePayload('0905123456'), { phone: '+84905123456' })
assert.deepEqual(buildPhoneOtpPayload('+84905123456', '123456'), {
  phone: '+84905123456',
  token: '123456',
  type: 'phone_change',
})
```

Also test that invalid phone/token throws stable local codes `PHONE_INVALID` and `OTP_INVALID` before an SDK call.

- [ ] **Step 2: Run the adapter test and verify failure**

Run: `node --test tests/phone-verification-data.test.ts`

Expected: FAIL because the adapter/builders do not exist.

- [ ] **Step 3: Extend Supabase client types**

In `src/lib/supabase.ts`:

```ts
export interface AppUser {
  id: string
  email?: string
  phone?: string
  phone_confirmed_at?: string
  user_metadata?: Record<string, unknown>
}
```

Add Auth methods with the SDK-compatible signatures used by the app:

```ts
updateUser: (attributes: { phone: string }) => Promise<AuthResult>
verifyOtp: (params: { phone: string; token: string; type: 'phone_change' }) => Promise<AuthResult>
getUser: () => Promise<{ data: { user: AppUser | null }; error: SupabaseErrorLike | null }>
```

Do not store the verified flag elsewhere.

- [ ] **Step 4: Implement the data adapter**

`sendPhoneVerificationOtp()` calls `auth.updateUser({ phone })`. `verifyPhoneOtp()` calls `auth.verifyOtp({ phone, token, type: 'phone_change' })`. `getCurrentPhoneVerificationState()` calls `auth.getUser()` and maps `phone_confirmed_at` to `phoneConfirmedAt` before calling `isPhoneVerified()`.

- [ ] **Step 5: Run adapter and full unit tests**

Run: `node --test tests/phone-verification-data.test.ts && npm test`

Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add src/lib/supabase.ts src/data/phoneVerificationData.ts tests/phone-verification-data.test.ts
git commit -m "feat: add phone otp auth adapter"
```

---

### Task 3: Phone Verification Modal

**Files:**
- Create: `src/components/PhoneVerificationModal.tsx`
- Modify: `src/styles.css`
- Modify: `src/domain/phoneVerification.ts`
- Test: `tests/phone-verification.test.ts`

**Interfaces:**
- Consumes: `sendPhoneVerificationOtp()`, `verifyPhoneOtp()`, `getPhoneVerificationErrorMessage()`.
- Produces component props:

```ts
interface PhoneVerificationModalProps {
  onVerified: () => void
  onClose: () => void
  requiredActionLabel?: string
}
```

- [ ] **Step 1: Add failing tests for modal copy/state helpers**

Add a pure helper `getPhoneVerificationStepCopy(step: 'phone' | 'otp', requiredActionLabel?: string)` and assert:

```ts
assert.equal(
  getPhoneVerificationStepCopy('phone', 'đặt ca').title,
  'Xác thực số điện thoại để đặt ca',
)
assert.equal(getPhoneVerificationStepCopy('otp').title, 'Nhập mã xác thực')
```

- [ ] **Step 2: Run the focused test**

Run: `node --test tests/phone-verification.test.ts`

Expected: FAIL for the missing helper.

- [ ] **Step 3: Implement the modal**

Behavior:

1. phone step accepts Vietnamese number and normalizes before submit;
2. successful send switches to OTP step and displays the masked/canonical destination;
3. OTP step accepts six digits;
4. successful verification calls `onVerified()`;
5. resend is disabled for 60 seconds on the client as UX protection, while Supabase/server rate limits remain authoritative;
6. Escape/backdrop close is disabled while a request is in flight;
7. error copy comes only from the domain mapper.

Use existing `.modal-backdrop`, `.primary-button`, `.form-message` patterns and existing CSS variables (`--surface`, `--surface-soft`, `--line`, `--muted`, etc.). Do not introduce undefined custom properties.

- [ ] **Step 4: Run tests, typecheck, and build**

Run: `npm test && npm run typecheck && npm run build`

Expected: all PASS.

- [ ] **Step 5: Manual UI checkpoint**

Run: `npm run dev` and verify phone/OTP states at narrow mobile and desktop widths. Confirm modal contrast in light/dark/system appearance if the browser is configured accordingly.

- [ ] **Step 6: Commit**

```bash
git add src/components/PhoneVerificationModal.tsx src/domain/phoneVerification.ts src/styles.css tests/phone-verification.test.ts
git commit -m "feat: add phone verification modal"
```

---

### Task 4: Sensitive-Action Phone Gate in App

**Files:**
- Modify: `src/components/AuthModal.tsx`
- Modify: `src/App.tsx`
- Modify: `src/domain/phoneVerification.ts`
- Test: `tests/phone-verification.test.ts`

**Interfaces:**
- Consumes: `PhoneVerificationModal`, `getCurrentPhoneVerificationState()`.
- Produces: one pending action queue owned by `App`, not duplicated per feature.

Use this pure action contract:

```ts
export type PhoneGatedAction =
  | { kind: 'complete_signup_phone' }
  | { kind: 'book_shift'; shiftId: string }
  | { kind: 'create_business' }
  | { kind: 'accept_business_invite'; inviteId: string }

export function getPhoneRequiredActionLabel(action: PhoneGatedAction): string
```

- [ ] **Step 1: Write failing tests for gated-action labels**

```ts
assert.equal(getPhoneRequiredActionLabel({ kind: 'complete_signup_phone' }), 'hoàn tất đăng ký')
assert.equal(getPhoneRequiredActionLabel({ kind: 'book_shift', shiftId: 's1' }), 'đặt ca')
assert.equal(getPhoneRequiredActionLabel({ kind: 'create_business' }), 'tạo nơi làm việc')
assert.equal(getPhoneRequiredActionLabel({ kind: 'accept_business_invite', inviteId: 'i1' }), 'nhận quyền quản lý')
```

- [ ] **Step 2: Run focused test**

Run: `node --test tests/phone-verification.test.ts`

Expected: FAIL for missing action types/helpers.

- [ ] **Step 3: Mark new signups for the post-email phone step**

In `AuthModal.tsx`, after a successful `auth.signUp`, if `data.user?.id` exists, store only that Auth user ID under the localStorage key `shifthue:phone-onboarding-user-id`. Do not store the phone number or password.

If signup returns a session immediately, normal auth state handling proceeds and App opens the phone step at once. If email confirmation is required and no session exists, keep the email-confirmation success message but explain that phone verification follows after the user returns/signs in.

- [ ] **Step 4: Implement one pending-action gate in `App.tsx`**

When an authenticated session becomes ready, if the localStorage onboarding user id exactly matches `session.user.id`, check current phone state. If not verified, open `PhoneVerificationModal` with `{ kind: 'complete_signup_phone' }`; if already verified, clear the marker. This gives new signups the intended `email confirmation → phone → OTP` flow while legacy accounts remain lazy-gated.

Before opening booking confirmation, Business create form, or accepting an invite:

1. require an authenticated session;
2. call/read current verified-phone state;
3. if verified, continue normal action;
4. if not verified, record the intended action and open `PhoneVerificationModal`;
5. after successful OTP, refresh session/user state and resume exactly that pending action once;
6. when the pending action is `complete_signup_phone`, clear the localStorage onboarding marker after success and do not start another marketplace action;
7. clear action-specific pending state on sign-out or explicit modal close; keep the signup marker until verification succeeds so the flow can resume later.

Do not consider client state authoritative. A race/stale client still receives the backend `PHONE_VERIFICATION_REQUIRED` error after Task 5.

- [ ] **Step 5: Route server error back into phone verification UX**

When `bookShift`, `createBusiness`, or `acceptBusinessInvite` returns `PHONE_VERIFICATION_REQUIRED`, open the phone modal rather than showing a generic error. Other errors keep their existing mappings.

- [ ] **Step 6: Run regression suite**

Run: `npm test && npm run typecheck && npm run build`

Expected: all PASS with existing booking/onboarding behavior unchanged for verified users.

- [ ] **Step 7: Manual checkpoint**

Verify these UI paths without relying on browser devtools mutations:

- new signup with immediate session → phone verification opens before onboarding is considered complete;
- new signup requiring email confirmation → after returning/signing in on the same browser, phone verification resumes from the stored Auth user id;
- existing legacy account is not forcibly interrupted at login but is gated on the next sensitive action;
- logged-out booking → auth → phone verify → booking confirmation;
- signed-in unverified account → create Business → phone modal → create form;
- signed-in unverified invitee → accept invite → phone modal → accepted invite;
- closing an action-triggered phone modal does not accidentally perform the pending action.

- [ ] **Step 8: Commit**

```bash
git add src/components/AuthModal.tsx src/App.tsx src/domain/phoneVerification.ts tests/phone-verification.test.ts
git commit -m "feat: gate marketplace actions on verified phone"
```

---

### Task 5: Server-Enforced Verified Phone Gate

**Files:**
- Create: `supabase/migrations/20260909103000_phone_verification_gate.sql`
- Modify no prior migration files.

**Interfaces:**
- Produces: `public.require_verified_phone() returns void`.
- Updates: `public.book_shift(uuid)`, `public.create_business(text,text,text,text)`, `public.accept_business_invite(uuid)` to invoke the helper.

- [ ] **Step 1: Read the latest definitions of the three RPCs**

Use these exact latest definitions as the starting point so prior security behavior is preserved:

- `book_shift` from `supabase/migrations/20260909101000_business_permissions_self_booking.sql`;
- `create_business` from `supabase/migrations/20260909100000_business_onboarding_invites.sql`;
- `accept_business_invite` from `supabase/migrations/20260909100000_business_onboarding_invites.sql`.

Copy those current bodies into `20260909103000_phone_verification_gate.sql` and add only the shared phone gate plus any signature-preserving grant/revoke statements required after `create or replace`.

- [ ] **Step 2: Write the migration helper first**

The helper must use server-side Auth state:

```sql
create or replace function public.require_verified_phone()
returns void
language plpgsql
security definer
set search_path = public, auth
as $$
begin
  if auth.uid() is null then
    raise exception using errcode = 'P0001', message = 'AUTH_REQUIRED';
  end if;

  if not exists (
    select 1
    from auth.users au
    where au.id = auth.uid()
      and nullif(au.phone, '') is not null
      and au.phone_confirmed_at is not null
  ) then
    raise exception using errcode = 'P0001', message = 'PHONE_VERIFICATION_REQUIRED';
  end if;
end;
$$;

revoke all on function public.require_verified_phone() from public, anon, authenticated;
```

It is an internal helper; normal clients do not need execute permission.

- [ ] **Step 3: Add the helper call to sensitive RPCs**

Immediately after authentication validation, call:

```sql
perform public.require_verified_phone();
```

Preserve every existing business/self-book/invite authorization rule.

- [ ] **Step 4: Run local static verification**

Run: `npm test && npm run typecheck && npm run build`

Expected: all PASS.

- [ ] **Step 5: Apply migration to linked Supabase and lint**

Run:

```bash
supabase db push --linked
supabase db lint --linked
```

Expected: migration applied once; lint reports no errors.

- [ ] **Step 6: Remote transaction smoke tests**

Using test accounts, prove:

1. authenticated account with `phone_confirmed_at is null` receives `PHONE_VERIFICATION_REQUIRED` for booking, Business creation, and invite acceptance;
2. a phone-confirmed test account passes the phone gate and still must satisfy all previous authorization/business rules;
3. anonymous caller still receives `AUTH_REQUIRED`;
4. no public role can execute `require_verified_phone()` directly.

Use `BEGIN/ROLLBACK` around write tests.

- [ ] **Step 7: Commit**

```bash
git add supabase/migrations/20260909103000_phone_verification_gate.sql
git commit -m "feat: enforce verified phone on marketplace actions"
```

---

### Task 6: SMS/CAPTCHA Production Runbook

**Files:**
- Create: `docs/runbooks/phone-verification-beta.md`

**Interfaces:**
- No runtime interface; this prevents production from shipping with code present but Auth/SMS controls unconfigured.

- [ ] **Step 1: Write the runbook with exact release checks**

Include:

- configured Supabase phone/SMS provider;
- Vietnamese delivery test to at least two carrier numbers before beta;
- Supabase Auth OTP expiry/rate-limit settings recorded from dashboard;
- CAPTCHA/Turnstile enabled where supported by the chosen Auth flow;
- SMS spend/abuse limit configured with provider;
- generic UI copy for duplicate/existing numbers;
- recovery procedure when SMS provider is unavailable;
- confirmation that no SMS provider secret is stored in Vite/client env.

- [ ] **Step 2: Verify runbook has no secrets/placeholders**

Run:

`grep -nE 'SECRET|YOUR_' docs/runbooks/phone-verification-beta.md`

Expected: no output.

- [ ] **Step 3: Commit**

```bash
git add docs/runbooks/phone-verification-beta.md
git commit -m "docs: add phone verification beta runbook"
```

---

### Task 7: Phone Trust Verification Gate

**Files:**
- No new product files unless verification exposes a defect.

- [ ] **Step 1: Run complete automated verification**

Run:

```bash
npm test
npm run typecheck
npm run build
supabase db lint --linked
```

Expected: all PASS.

- [ ] **Step 2: Re-run the three remote phone authorization smoke tests**

Expected: unverified actions fail at server; verified test user continues through existing rules.

- [ ] **Step 3: Review git diff/status**

Run:

```bash
git status --short
git log -7 --oneline
```

Expected: no accidental generated files/secrets and only intended phone-trust commits.

- [ ] **Step 4: Stop for user checkpoint**

Do not continue to Business Verification Core until the user has manually checked the phone flow or explicitly asks to proceed.
