# Business Onboarding + Manager Invite Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let any signed-in ShiftHuế account create a workplace, become Owner, invite/manage Managers, accept Manager invitations, and keep Worker capability while preventing Owner/Manager self-booking.

**Architecture:** `business_members` remains the source of business capability; `users.role` is not used to distinguish Worker vs Business. A dedicated `business_invites` lifecycle is owned by security-definer RPCs, while the React app consumes narrow onboarding/team data contracts. Self-booking is prevented twice: authenticated feed filtering for UX and `book_shift()` authorization for security.

**Tech Stack:** React 19.2.8, TypeScript 7.0.2, Vite 8.2.2, Supabase Auth/Postgres/RLS/RPC, Node built-in test runner.

**Spec:** `docs/superpowers/specs/2026-09-09-business-onboarding-manager-invite-design.md`

## Global Constraints

- One login identity may be both Worker and Owner/Manager.
- Do not introduce separate Worker/Business account types or signup choice.
- Business capability comes from `business_members`, not `users.role = 'business'`.
- Beta UI exposes only `owner` and `manager`; legacy `member` remains hidden/reserved.
- Workplace creator becomes Owner atomically and workplace starts `is_verified = false`.
- Unverified Owner/Manager may use dashboard and save draft shifts but may not publish.
- Manager invite role is server-derived and always `manager`.
- Invite lifetime is exactly 7 days by server time.
- No automated email/Resend/SMS/link-token invite delivery in this slice.
- Only Owner may invite/revoke/remove Managers or read team-management data.
- Owner/Manager may not see or book shifts belonging to a business they manage.
- Raw `business_invites` access remains unavailable to normal clients; use RPCs.
- Existing business lifecycle, trust, reliability, analytics, and worker lifecycle must remain intact.
- Do not automatically delete historical beta self-booking fixtures.
- Do not push Git remote unless explicitly requested.

---

## File Structure

### Create
- `src/domain/businessOnboarding.ts` — create-workplace validation, role/capability helpers, invite expiry helpers.
- `tests/business-onboarding.test.ts` — pure business onboarding/permission tests.
- `src/data/businessOnboardingData.ts` — onboarding/invite/team Supabase wrappers and row mapping.
- `tests/business-onboarding-data.test.ts` — narrow payload/mapping/error-copy tests.
- `src/components/BusinessOnboarding.tsx` — no-membership business entry state + incoming invite cards.
- `src/components/BusinessCreateModal.tsx` — create-workplace form.
- `src/components/BusinessIncomingInvites.tsx` — reusable invitations addressed to current account.
- `src/components/BusinessInviteModal.tsx` — Owner email invite form.
- `src/components/BusinessTeamPanel.tsx` — Owner-only Owner/Manager list + pending outgoing invites.
- `src/components/BusinessTeamActionModal.tsx` — confirmation modal for revoke/remove.
- `supabase/migrations/20260909100000_business_onboarding_invites.sql` — invite table + create/invite/accept/team RPCs.
- `supabase/migrations/20260909101000_business_permissions_self_booking.sql` — operator permission audit + self-book protection.

### Modify
- `src/data/businessData.ts` — precise membership role typing and operator-read error mapping.
- `tests/business-data.test.ts` — permission/error regressions.
- `src/data/supabaseData.ts` — self-book booking error copy.
- `tests/supabase-data.test.ts` — self-book error regression.
- `src/components/BusinessDashboard.tsx` — verification state, incoming invite area, Owner team panel slot.
- `src/components/BusinessShiftEditor.tsx` — disable publish for unverified workplace while retaining Save draft.
- `src/App.tsx` — always expose Business area to signed-in users; onboarding/invite/team state and mutations.
- `src/styles.css` — responsive onboarding/team/modal styles.
- `README.md` — checkpoint and migration list.

No signup/auth schema change and no new route dependency are required.

---

### Task 1: Business Onboarding Domain Contract

**Files:**
- Create: `src/domain/businessOnboarding.ts`
- Create: `tests/business-onboarding.test.ts`
- Modify: `src/data/businessData.ts`

**Interfaces:**
- Produces:
```ts
export type BusinessMemberRole = 'owner' | 'manager' | 'member'
export type BusinessOperatorRole = 'owner' | 'manager'

export interface BusinessCreateValues {
  name: string
  address: string
  contactName: string
  contactPhone: string
}

export interface BusinessCapabilities {
  canOperate: boolean
  canManageTeam: boolean
  canPublish: boolean
}

export function isBusinessOperatorRole(role: string): role is BusinessOperatorRole
export function getBusinessCapabilities(input: {
  memberRole: string
  isVerified: boolean
}): BusinessCapabilities
export function validateBusinessCreateInput(values: BusinessCreateValues): string | null
export function normalizeManagerInviteEmail(email: string): string
export function isBusinessInviteExpired(expiresAt: string, nowMs?: number): boolean
```
- `BusinessMembership.memberRole` becomes `BusinessMemberRole` instead of unrestricted `string`.
- Consumed by Tasks 4–6.

- [ ] **Step 1: Write failing validation and capability tests**

Create `tests/business-onboarding.test.ts`:
```ts
import assert from 'node:assert/strict'
import test from 'node:test'
import {
  getBusinessCapabilities,
  isBusinessInviteExpired,
  isBusinessOperatorRole,
  normalizeManagerInviteEmail,
  validateBusinessCreateInput,
} from '../src/domain/businessOnboarding.ts'

test('create workplace requires all four beta fields', () => {
  assert.equal(validateBusinessCreateInput({
    name: 'Mây Coffee',
    address: '12 Lê Lợi',
    contactName: '',
    contactPhone: '0905000000',
  }), 'BUSINESS_FIELDS_REQUIRED')
})

test('owner can operate and manage team but cannot publish before verification', () => {
  assert.deepEqual(getBusinessCapabilities({ memberRole: 'owner', isVerified: false }), {
    canOperate: true,
    canManageTeam: true,
    canPublish: false,
  })
})

test('manager can operate but cannot manage team', () => {
  assert.deepEqual(getBusinessCapabilities({ memberRole: 'manager', isVerified: true }), {
    canOperate: true,
    canManageTeam: false,
    canPublish: true,
  })
})

test('legacy member is not a beta business operator', () => {
  assert.equal(isBusinessOperatorRole('member'), false)
  assert.equal(getBusinessCapabilities({ memberRole: 'member', isVerified: true }).canOperate, false)
})

test('manager invite email is normalized', () => {
  assert.equal(normalizeManagerInviteEmail('  Manager@Example.COM '), 'manager@example.com')
})

test('invite is expired at its exact server deadline', () => {
  assert.equal(isBusinessInviteExpired('2026-09-10T10:00:00.000Z', Date.parse('2026-09-10T10:00:00.000Z')), true)
})
```

- [ ] **Step 2: Run RED**

```bash
npm test -- --test-name-pattern="create workplace|owner can operate|manager can operate|legacy member|invite email|invite is expired"
```
Expected: fail because `businessOnboarding.ts` does not exist.

- [ ] **Step 3: Implement minimal pure domain helpers**

Use these rules:
```ts
export function isBusinessOperatorRole(role: string): role is BusinessOperatorRole {
  return role === 'owner' || role === 'manager'
}

export function getBusinessCapabilities({ memberRole, isVerified }: {
  memberRole: string
  isVerified: boolean
}): BusinessCapabilities {
  const canOperate = isBusinessOperatorRole(memberRole)
  return {
    canOperate,
    canManageTeam: memberRole === 'owner',
    canPublish: canOperate && isVerified,
  }
}
```
`validateBusinessCreateInput()` returns `BUSINESS_FIELDS_REQUIRED` when any trimmed field is empty and otherwise `null`.
`normalizeManagerInviteEmail()` returns `email.trim().toLowerCase()`.
`isBusinessInviteExpired()` compares parsed expiry with `nowMs` using `<=`.

- [ ] **Step 4: Tighten `BusinessMembership.memberRole` typing**

In `src/data/businessData.ts` import `BusinessMemberRole` and change:
```ts
memberRole: BusinessMemberRole
```
for both mapped membership rows/models. Keep runtime mapping as-is because legacy `member` is still a valid database value.

- [ ] **Step 5: Run full verification for Task 1**

```bash
npm test
npm run typecheck
```
Expected: all green.

- [ ] **Step 6: Commit**

```bash
git add src/domain/businessOnboarding.ts src/data/businessData.ts tests/business-onboarding.test.ts
git -c commit.gpgsign=false commit -m "feat: add business onboarding domain contract"
```

---

### Task 2: Workplace Creation and Manager Invite Storage/RPCs

**Files:**
- Create: `supabase/migrations/20260909100000_business_onboarding_invites.sql`

**Interfaces:**
- Produces table `business_invites`.
- Produces RPCs:
```text
create_business(text,text,text,text) returns uuid
invite_business_manager(uuid,text) returns uuid
get_my_business_invites()
accept_business_invite(uuid) returns uuid
get_business_team(uuid)
get_business_pending_invites(uuid)
revoke_business_invite(uuid) returns void
remove_business_manager(uuid,uuid) returns void
```
- Consumed by Task 4.

- [ ] **Step 1: Create invite table with narrow lifecycle**

Migration must create:
```sql
create table public.business_invites (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  invited_email text not null,
  role text not null default 'manager' check (role = 'manager'),
  status text not null default 'pending' check (status in ('pending','accepted','revoked','expired')),
  invited_by uuid not null references public.users(id) on delete cascade,
  expires_at timestamptz not null,
  accepted_by uuid references public.users(id) on delete set null,
  accepted_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index business_invites_one_pending_email
  on public.business_invites (business_id, invited_email)
  where status = 'pending';

create index business_invites_email_status_idx
  on public.business_invites (invited_email, status, expires_at);

alter table public.business_invites enable row level security;
revoke all on table public.business_invites from public, anon, authenticated;
```
Do not add direct client policies.

- [ ] **Step 2: Implement atomic `create_business()`**

Required behavior:
```sql
create or replace function public.create_business(
  p_name text,
  p_address text,
  p_contact_name text,
  p_contact_phone text
) returns uuid
```
- require `auth.uid()`;
- trim all four fields and reject empties with `BUSINESS_FIELDS_REQUIRED`;
- insert business with `is_verified = false`;
- insert caller membership as `owner` in same transaction;
- never accept owner id or verification flag from client;
- return business id.

- [ ] **Step 3: Implement Owner-only invite creation**

`invite_business_manager(p_business_id uuid, p_email text)` must:
1. require auth and Owner membership;
2. normalize `lower(trim(p_email))`;
3. reject empty → `INVITE_EMAIL_REQUIRED`;
4. derive caller email from `lower(trim(auth.jwt() ->> 'email'))` and reject self → `INVITE_SELF_NOT_ALLOWED`;
5. mark matching `pending` rows with `expires_at <= now()` as `expired` before duplicate check;
6. if matching auth account already has Owner/Manager membership for business → `BUSINESS_MEMBER_ALREADY_EXISTS`;
7. if unexpired pending exists → `BUSINESS_INVITE_ALREADY_PENDING`;
8. insert role `manager`, `invited_by = auth.uid()`, expiry `now() + interval '7 days'`;
9. return invite id.

When checking whether the email belongs to an existing account, query `auth.users` inside the security-definer function; do not add email to `public.users`.

- [ ] **Step 4: Implement invite reads scoped by JWT email/Owner**

`get_my_business_invites()`:
- require auth and non-empty JWT email;
- opportunistically mark caller-email stale pending invites expired;
- return only caller-email pending, unexpired rows with `invite_id`, `business_id`, `business_name`, `business_address`, `inviter_display_name`, `expires_at`.

`get_business_pending_invites(p_business_id uuid)`:
- Owner-only;
- opportunistically expire stale rows for business;
- return only active pending rows with `invite_id`, `invited_email`, `expires_at`, `created_at`.

- [ ] **Step 5: Implement atomic acceptance**

`accept_business_invite(p_invite_id uuid)`:
- lock invite `for update`;
- pending only, otherwise `BUSINESS_INVITE_NOT_PENDING`;
- if `expires_at <= now()`: raise `BUSINESS_INVITE_EXPIRED`; do not attempt an update in the same failing transaction because the exception would roll it back. `get_my_business_invites()`, `get_business_pending_invites()`, and invite creation persist stale `pending` rows as `expired` opportunistically;
- compare normalized JWT email; mismatch → `BUSINESS_INVITE_EMAIL_MISMATCH`;
- inspect current `business_members` row for caller/business;
- existing Owner stays Owner;
- existing Manager stays Manager;
- existing legacy Member upgrades to Manager;
- no row inserts Manager;
- mark invite accepted with `accepted_by`, `accepted_at`, `updated_at`;
- return business id.

Do not use an `on conflict ... do update set member_role = 'manager'` that could downgrade Owner.

- [ ] **Step 6: Implement Owner-only team list, revoke, and remove**

`get_business_team(p_business_id uuid)` returns only Owner/Manager rows and fields:
```text
user_id, display_name, member_role
```
Caller must be Owner.

`revoke_business_invite(p_invite_id uuid)`:
- lock invite;
- Owner of invite business only;
- pending only;
- set `revoked`, `revoked_at`, `updated_at`.

`remove_business_manager(p_business_id uuid, p_manager_user_id uuid)`:
- Owner caller only;
- target row must be `manager`;
- delete exactly that membership;
- missing/non-manager → `BUSINESS_MANAGER_NOT_FOUND`;
- no account/worker-profile deletion.

- [ ] **Step 7: Lock function grants**

Revoke all from `public, anon, authenticated`, then grant execute to `authenticated` for all eight RPCs. Raw table stays inaccessible.

- [ ] **Step 8: Pre-push migration verification**

```bash
supabase db push --linked --dry-run
supabase db lint --linked --schema public --level error --fail-on error
git diff --check
```
Expected: only `20260909100000_business_onboarding_invites.sql` pending at this point; remote current schema lint clean.

- [ ] **Step 9: Commit**

```bash
git add supabase/migrations/20260909100000_business_onboarding_invites.sql
git -c commit.gpgsign=false commit -m "feat: add business onboarding and manager invites"
```

---

### Task 3: Operator Permission Audit and Self-Booking Protection

**Files:**
- Create: `supabase/migrations/20260909101000_business_permissions_self_booking.sql`
- Modify: `src/data/supabaseData.ts`
- Modify: `tests/supabase-data.test.ts`
- Modify: `src/data/businessData.ts`
- Modify: `tests/business-data.test.ts`

**Interfaces:**
- Replaces existing RPC signatures without client signature changes:
```text
get_open_shifts()
book_shift(uuid)
get_business_shifts(uuid)
get_business_shift_roster(uuid)
complete_business_booking(uuid)
```
- Adds booking error `SELF_BUSINESS_BOOKING_NOT_ALLOWED`.
- Existing save/cancel/no-show/trust RPCs keep their current Owner/Manager checks.

- [ ] **Step 1: Write failing self-book error-copy test**

Add to `tests/supabase-data.test.ts`:
```ts
test('maps self-business booking guard into useful copy', () => {
  assert.equal(
    getBookingErrorMessage(new Error('SELF_BUSINESS_BOOKING_NOT_ALLOWED')),
    'Bạn đang quản lý nơi làm việc này nên không thể tự đặt ca.',
  )
})
```

- [ ] **Step 2: Write failing operator-access error-copy test**

Add to `tests/business-data.test.ts`:
```ts
test('maps operator access denial into useful copy', () => {
  assert.equal(
    getBusinessErrorMessage(new Error('BUSINESS_ACCESS_DENIED')),
    'Tài khoản này không có quyền quản lý nơi làm việc này.',
  )
})
```
This preserves the current copy while the DB audit tightens who receives the error.

- [ ] **Step 3: Run targeted RED for self-book mapping**

```bash
npm test -- --test-name-pattern="self-business booking guard|operator access denial"
```
Expected: self-book copy fails until mapping is added; operator copy may already pass and therefore serves as regression coverage rather than RED.

- [ ] **Step 4: Recreate authenticated feed with self-business exclusion**

`get_open_shifts()` retains the existing public/anonymous behavior and all columns. Add to the WHERE clause:
```sql
and not exists (
  select 1
  from public.business_members own_business
  where own_business.business_id = s.business_id
    and own_business.user_id = auth.uid()
    and own_business.member_role in ('owner', 'manager')
)
```
With `auth.uid() is null`, anonymous feed remains unchanged.

- [ ] **Step 5: Add authoritative self-book guard to `book_shift()`**

After the shift row has been locked/read and before booking insert/state validation that could allow self-dealing, add:
```sql
if exists (
  select 1
  from public.business_members bm
  where bm.business_id = v_shift.business_id
    and bm.user_id = v_user_id
    and bm.member_role in ('owner', 'manager')
) then
  raise exception using errcode = 'P0001', message = 'SELF_BUSINESS_BOOKING_NOT_ALLOWED';
end if;
```
Do not treat legacy `member` as managed-business self-booking for this beta rule because it is not an exposed operator role.

- [ ] **Step 6: Tighten business read/completion RPCs to Owner/Manager**

For `get_business_shifts()`, `get_business_shift_roster()`, and `complete_business_booking()`, replace plain membership-exists checks with:
```sql
... and bm.member_role in ('owner', 'manager')
```
Keep every existing lifecycle/locking/return-column behavior intact, including review state and analytics `completed_at` behavior in the latest definitions.

- [ ] **Step 7: Preserve later-function behavior when recreating RPCs**

When copying function bodies into this migration, source the **latest** definitions:
- `complete_business_booking()` from `20260909090000_beta_analytics.sql` so `completed_at` remains exact/idempotent;
- `get_business_shift_roster()` from `20260909080000_review_edit_window.sql` so `review_created_at` remains present;
- `get_business_shifts()` from the current business completion flow/latest unchanged signature;
- `get_open_shifts()` / `book_shift()` from initial booking flow plus only the new guard/filter.

- [ ] **Step 8: Restore function grants and client copy**

Grant unchanged public contracts:
- `get_open_shifts()` → `anon, authenticated`;
- `book_shift(uuid)` → `authenticated`;
- business read/completion RPCs → `authenticated`.

In `src/data/supabaseData.ts`, map `SELF_BUSINESS_BOOKING_NOT_ALLOWED` to the approved Vietnamese copy.

- [ ] **Step 9: Run targeted/full tests and migration dry-run**

```bash
npm test -- --test-name-pattern="self-business booking guard|operator access denial"
npm test
npm run typecheck
supabase db push --linked --dry-run
git diff --check
```
Expected: both onboarding migrations pending and all tests green.

- [ ] **Step 10: Commit**

```bash
git add supabase/migrations/20260909101000_business_permissions_self_booking.sql src/data/supabaseData.ts tests/supabase-data.test.ts src/data/businessData.ts tests/business-data.test.ts
git -c commit.gpgsign=false commit -m "feat: enforce business operator permissions"
```

---

### Task 4: Onboarding/Invite Data Client

**Files:**
- Create: `src/data/businessOnboardingData.ts`
- Create: `tests/business-onboarding-data.test.ts`

**Interfaces:**
- Produces:
```ts
export interface BusinessIncomingInvite {
  id: string
  businessId: string
  businessName: string
  businessAddress: string
  inviterDisplayName?: string
  expiresAt: string
}

export interface BusinessTeamMember {
  userId: string
  displayName: string
  memberRole: 'owner' | 'manager'
}

export interface BusinessPendingInvite {
  id: string
  invitedEmail: string
  expiresAt: string
  createdAt: string
}

export async function createBusiness(values: BusinessCreateValues): Promise<string>
export async function fetchMyBusinessInvites(): Promise<BusinessIncomingInvite[]>
export async function acceptBusinessInvite(inviteId: string): Promise<string>
export async function fetchBusinessTeam(businessId: string): Promise<BusinessTeamMember[]>
export async function fetchBusinessPendingInvites(businessId: string): Promise<BusinessPendingInvite[]>
export async function inviteBusinessManager(businessId: string, email: string): Promise<string>
export async function revokeBusinessInvite(inviteId: string): Promise<void>
export async function removeBusinessManager(businessId: string, managerUserId: string): Promise<void>
export function getBusinessOnboardingErrorMessage(error: unknown): string
```

- [ ] **Step 1: Write failing payload/mapping tests**

Create `tests/business-onboarding-data.test.ts` with pure exported RPC-arg builders so payloads can be tested without mocking Supabase:
```ts
test('create business payload contains no owner or verification fields', () => {
  assert.deepEqual(buildCreateBusinessRpcArgs({
    name: ' Mây Coffee ',
    address: ' 12 Lê Lợi ',
    contactName: ' Kem ',
    contactPhone: ' 0905000000 ',
  }), {
    p_name: 'Mây Coffee',
    p_address: '12 Lê Lợi',
    p_contact_name: 'Kem',
    p_contact_phone: '0905000000',
  })
})

test('manager invite payload cannot submit role or inviter identity', () => {
  assert.deepEqual(buildInviteManagerRpcArgs('business-1', ' Manager@Example.com '), {
    p_business_id: 'business-1',
    p_email: 'manager@example.com',
  })
})

test('accept invite payload contains invite id only', () => {
  assert.deepEqual(buildAcceptInviteRpcArgs('invite-1'), { p_invite_id: 'invite-1' })
})
```
Also add row-mapping tests for incoming invite, team member, and pending outgoing invite.

- [ ] **Step 2: Write failing stable error-copy tests**

Cover at minimum:
```ts
BUSINESS_FIELDS_REQUIRED
BUSINESS_OWNER_REQUIRED
INVITE_EMAIL_REQUIRED
INVITE_SELF_NOT_ALLOWED
BUSINESS_MEMBER_ALREADY_EXISTS
BUSINESS_INVITE_ALREADY_PENDING
BUSINESS_INVITE_EXPIRED
BUSINESS_INVITE_EMAIL_MISMATCH
BUSINESS_INVITE_NOT_PENDING
BUSINESS_MANAGER_NOT_FOUND
AUTH_REQUIRED
```
Use concise Vietnamese and preserve form inputs on client errors.

- [ ] **Step 3: Run RED**

```bash
npm test -- --test-name-pattern="business payload|manager invite payload|accept invite payload|business onboarding error"
```
Expected: missing module/functions.

- [ ] **Step 4: Implement narrow row models/builders/mappers**

RPC row field expectations:
```text
incoming: invite_id, business_id, business_name, business_address, inviter_display_name, expires_at
team: user_id, display_name, member_role
pending: invite_id, invited_email, expires_at, created_at
```
Never add `role`, `invited_by`, `accepted_by`, verification state, or user id to write payloads unless the server RPC explicitly requires the target manager id for removal.

- [ ] **Step 5: Implement Supabase wrappers**

Each wrapper calls exactly one RPC and throws `new Error(error.message)` on failure. String-returning RPCs must validate `typeof data === 'string'`.

- [ ] **Step 6: Run targeted/full tests and typecheck**

```bash
npm test -- --test-name-pattern="business payload|manager invite payload|accept invite payload|business onboarding error"
npm test
npm run typecheck
```
Expected: green.

- [ ] **Step 7: Commit**

```bash
git add src/data/businessOnboardingData.ts tests/business-onboarding-data.test.ts
git -c commit.gpgsign=false commit -m "feat: add business onboarding data client"
```

---

### Task 5: Business Onboarding and Team UI Components

**Files:**
- Create: `src/components/BusinessIncomingInvites.tsx`
- Create: `src/components/BusinessOnboarding.tsx`
- Create: `src/components/BusinessCreateModal.tsx`
- Create: `src/components/BusinessInviteModal.tsx`
- Create: `src/components/BusinessTeamPanel.tsx`
- Create: `src/components/BusinessTeamActionModal.tsx`
- Modify: `src/components/BusinessDashboard.tsx`
- Modify: `src/components/BusinessShiftEditor.tsx`
- Modify: `src/styles.css`

**Interfaces:**
- Components remain presentation-focused; App owns data mutations.
- `BusinessIncomingInvites` accepts invite list + accepting id + `onAccept(invite)`.
- `BusinessOnboarding` accepts incoming invites + `onCreateBusiness()` + accept callback.
- `BusinessTeamPanel` accepts current team/outgoing invites + callbacks for invite/revoke/remove.
- `BusinessDashboard` receives optional Owner team section and incoming invitations.

- [ ] **Step 1: Implement `BusinessIncomingInvites`**

Render each active invite as:
- business name;
- address;
- `Được mời làm Quản lý`;
- human-readable expiry;
- `Chấp nhận` CTA.

Use `isBusinessInviteExpired()` defensively to disable an invite that became expired while the page stayed open. No decline button.

- [ ] **Step 2: Replace the no-membership dead-end with `BusinessOnboarding`**

Required copy:
```text
Dành cho nơi làm việc
Tuyển người theo từng ca
Tạo nơi làm việc
```
Explain briefly that creation starts a workplace dashboard and ShiftHuế verifies it before public posting. Show incoming invites below when present.

- [ ] **Step 3: Implement `BusinessCreateModal`**

Four controlled fields only:
- Tên nơi làm việc
- Địa chỉ
- Tên người liên hệ
- Số điện thoại

Run `validateBusinessCreateInput()` before `onSubmit(values)`. Preserve values on server error. Disable backdrop/ESC/submit while submitting, following existing modal patterns.

- [ ] **Step 4: Implement Owner invite/team UI**

`BusinessInviteModal` has one email field and copy explaining no automatic email is sent in beta:
`Người được mời sẽ thấy lời mời khi đăng nhập ShiftHuế bằng đúng email này.`

`BusinessTeamPanel`:
- show Owner and Managers;
- show active pending invite emails + expiry;
- only Owner gets `Mời Manager`, `Thu hồi`, `Gỡ khỏi nơi làm việc` actions because panel itself is Owner-only.

- [ ] **Step 5: Implement destructive confirmation modal**

`BusinessTeamActionModal` supports two explicit modes:
```ts
type BusinessTeamAction =
  | { kind: 'revoke_invite'; inviteId: string; label: string }
  | { kind: 'remove_manager'; managerUserId: string; label: string }
```
Copy must state that removing a Manager removes only business access and does not delete their ShiftHuế/Worker account.

- [ ] **Step 6: Add verification UX to dashboard/editor**

`BusinessDashboard` heading:
- verified → `✓ Đã xác minh`;
- unverified → `Chờ xác minh`.

In `BusinessShiftEditor` derive `canPublish` from `getBusinessCapabilities()`:
- unverified draft: keep `Lưu nháp` enabled;
- disable `Đăng ca` button;
- show `Chờ ShiftHuế xác minh để đăng ca.`;
- already-published legacy shift remains editable only according to existing lock rules; do not unpublish it client-side.
Server `BUSINESS_NOT_VERIFIED` remains authoritative.

- [ ] **Step 7: Add responsive styling**

Add focused classes for onboarding card/grid, invite cards, verification pending badge, team list, pending invite list, and mobile bottom-sheet modals. Reuse existing button/form/card tokens; do not introduce a new visual system.

- [ ] **Step 8: Typecheck/build component checkpoint**

```bash
npm run typecheck
npm run build
git diff --check
```
Expected: green.

- [ ] **Step 9: Commit**

```bash
git add src/components/BusinessIncomingInvites.tsx src/components/BusinessOnboarding.tsx src/components/BusinessCreateModal.tsx src/components/BusinessInviteModal.tsx src/components/BusinessTeamPanel.tsx src/components/BusinessTeamActionModal.tsx src/components/BusinessDashboard.tsx src/components/BusinessShiftEditor.tsx src/styles.css
git -c commit.gpgsign=false commit -m "feat: add business onboarding and team UI"
```

---

### Task 6: App Orchestration and Capability-Aware Navigation

**Files:**
- Modify: `src/App.tsx`
- Test: `tests/business-onboarding.test.ts`

**Interfaces:**
- Consumes all Task 1/4/5 contracts.
- Adds no new route beyond existing `/business`; modals are local UI state.

- [ ] **Step 1: Add regression test for visible operator memberships**

Extend the domain with:
```ts
export function filterBusinessOperatorMemberships<T extends { memberRole: string }>(items: T[]): T[] {
  return items.filter((item) => isBusinessOperatorRole(item.memberRole))
}
```
Test:
```ts
test('legacy member membership is excluded from beta operator workplaces', () => {
  assert.deepEqual(filterBusinessOperatorMemberships([
    { id: 'a', memberRole: 'member' },
    { id: 'b', memberRole: 'manager' },
  ]), [{ id: 'b', memberRole: 'manager' }])
})
```
Run RED, implement helper, rerun PASS before App changes.

- [ ] **Step 2: Always expose Business area for signed-in users**

Current topbar only renders `Doanh nghiệp` when `businessMemberships.length > 0`. Change it so every authenticated user sees the link. This is required for a Worker-only account to reach create-business and incoming invites.

- [ ] **Step 3: Add onboarding/invite/team state and refresh functions**

State required in `App.tsx`:
```text
incomingBusinessInvites + loading/error + acceptingInviteId
businessCreateOpen/submitting/error
businessTeam + businessTeamLoading/error
businessPendingInvites
businessInviteOpen/submitting/error
businessTeamAction + submitting/error
```

Refresh behavior:
- on authenticated session: refresh Worker bookings, memberships, and incoming invites in parallel;
- on signout: clear all onboarding/team state;
- on selected Owner business: fetch team + outgoing invites;
- on Manager/non-operator selection: clear owner-only team data and do not call Owner-only RPCs.

- [ ] **Step 4: Orchestrate create business**

On success:
1. call `createBusiness(values)`;
2. refresh memberships;
3. select returned business id;
4. refresh feed because the user's managed-business exclusion has changed;
5. close modal only after success;
6. remain at `/business` and show new unverified dashboard.

- [ ] **Step 5: Orchestrate incoming invite acceptance**

On success:
1. call `acceptBusinessInvite(invite.id)`;
2. refresh incoming invites + memberships + feed;
3. select returned business id;
4. show dashboard as Manager.

This keeps Worker capability but immediately removes that business's shifts from Worker feed.

- [ ] **Step 6: Orchestrate Owner team mutations**

Invite success → close invite modal and refresh outgoing invites.
Revoke success → close confirmation and refresh outgoing invites.
Remove Manager success → close confirmation and refresh team.
Errors remain inside modal/action UI and do not wipe list data.

- [ ] **Step 7: Render business route using operator capabilities**

Derive:
```ts
const operatorMemberships = filterBusinessOperatorMemberships(businessMemberships)
const selectedBusinessMembership = operatorMemberships.find(... ) ?? operatorMemberships[0]
```

For `/business`:
- no session → login state;
- memberships/invites loading → loading state;
- zero operator memberships → `BusinessOnboarding` with incoming invites;
- otherwise → `BusinessDashboard` plus incoming invites and Owner-only team panel.

Legacy `member` membership must not unlock create/edit/roster operations.

- [ ] **Step 8: Keep business routes operator-only**

`/business/shifts/new`, edit, roster must require `selectedBusinessMembership` with `canOperate = true`. Owner and Manager both work; legacy Member falls back to no-access state.

Use `getBusinessCapabilities()` for:
- `canMarkNoShow`;
- `canManageTrust`;
- create/edit access;
- Owner team management;
- publish capability UI.

- [ ] **Step 9: Run full front-end verification**

```bash
npm test
npm run typecheck
npm run build
grep -R "memberRole.*owner\|memberRole.*manager\|\['owner', 'manager'\]" -n src/App.tsx src/components src/data
```
Review grep output and replace duplicated role checks with Task 1 helpers where practical in touched code. Do not refactor unrelated historical files.

- [ ] **Step 10: Commit**

```bash
git add src/App.tsx src/domain/businessOnboarding.ts tests/business-onboarding.test.ts
git -c commit.gpgsign=false commit -m "feat: wire business onboarding flow"
```

---

### Task 7: Remote Database Verification and End-to-End Contract Checks

**Files:**
- No source creation unless a discovered DB bug requires a forward migration.

**Interfaces:**
- Consumes Tasks 2–6.

- [ ] **Step 1: Apply both onboarding migrations**

```bash
supabase db push --linked
```
Expected: applies only:
```text
20260909100000_business_onboarding_invites.sql
20260909101000_business_permissions_self_booking.sql
```

- [ ] **Step 2: Verify migration history and schema**

```bash
supabase db push --linked --dry-run
supabase db lint --linked --schema public --level error --fail-on error
supabase migration list --linked
```
Expected: remote up to date, no schema errors, local/remote aligned through `20260909101000`.

- [ ] **Step 3: Verify raw invite privileges and RPC grants**

Using `supabase db query --linked`, verify:
- `has_table_privilege('anon','public.business_invites','SELECT') = false`;
- same for `authenticated` SELECT/INSERT/UPDATE/DELETE;
- onboarding RPC execute privileges exist only as designed for authenticated clients.

- [ ] **Step 4: Transaction-smoke create-business atomicity without leaving test data**

Use an existing authenticated beta user context only if the linked SQL tooling can safely impersonate JWT claims; wrap every write smoke check in `BEGIN ... ROLLBACK`.
Verify in transaction:
- one business created `is_verified = false`;
- exactly one Owner membership for caller;
- worker profile still exists.
If auth impersonation is not safely available through linked SQL, verify function definition/privileges automatically and reserve the authenticated behavior for browser E2E; do not mutate real beta account role/data just to force the check.

- [ ] **Step 5: Browser E2E onboarding checklist**

Using normal app auth, manually verify with beta accounts:
1. Worker-only account sees `Doanh nghiệp`.
2. Create workplace → becomes Owner; Worker area remains available.
3. Unverified business can save draft but `Đăng ca` is disabled.
4. Owner invites second-account email.
5. Second account sees incoming invite and accepts → becomes Manager.
6. Manager can operate shifts but sees no team management controls.
7. Owner sees team + can revoke fresh pending invite and remove Manager.
8. Owner/Manager does not see their business's open shift in Worker feed.
9. Direct/stale self-book attempt returns `SELF_BUSINESS_BOOKING_NOT_ALLOWED`.
10. Same dual-role account can still book an unrelated business shift.

Do not require automated invite email because it is out of scope.

- [ ] **Step 6: Permission regression smoke**

Confirm a legacy `member` row, if present, fails operator RPC access after the audit. Also confirm Owner/Manager still pass business shifts/roster/completion access.

- [ ] **Step 7: Existing lifecycle regression**

Run the existing validated path using unrelated business/worker identities where possible:
```text
business publish → eligible worker sees/books → reconfirm → check-in → check-out → business completes
```
Also spot-check cancellation, no-show, reviews/reports, and analytics remain reachable.

---

### Task 8: Documentation and Exact-Final-Tree Verification

**Files:**
- Modify: `README.md`

**Interfaces:**
- Consumes all previous tasks.

- [ ] **Step 1: Update README checkpoint**

Change current slice to:
`Business Onboarding → Owner + Manager`

Document:
- one account / multiple capabilities;
- create workplace → Owner;
- unverified draft-only behavior;
- 7-day in-app Manager invitations;
- Owner team management;
- Owner/Manager self-book protection;
- standardized Owner/Manager operator permissions;
- both new migration files.

Recommended next slice should become **public-beta fixture cleanup + verification/admin concierge** before adding waitlist unless real beta evidence says otherwise.

- [ ] **Step 2: Run exact-final-tree verification**

```bash
npm test
npm run typecheck
npm run build
git diff --check
supabase db push --linked --dry-run
supabase db lint --linked --schema public --level error --fail-on error
git status --short
```
Expected:
- all tests pass;
- typecheck/build exit 0;
- no whitespace errors;
- Supabase remote up to date;
- DB lint clean.

- [ ] **Step 3: Run staged secret guard**

Stage intended README/source files and inspect staged filenames/diff for `.env`, Supabase keys/JWTs/service-role tokens, emails used as real secrets, passwords, or credentials. README placeholders such as `VITE_SUPABASE_ANON_KEY=...` are allowed; actual values are not.

- [ ] **Step 4: Commit checkpoint docs**

```bash
git add README.md
git -c commit.gpgsign=false commit -m "docs: update business onboarding checkpoint"
```

- [ ] **Step 5: Final branch verification**

```bash
npm test
git status --short --branch
git log -8 --oneline
```
Do not push Git remote unless explicitly requested.
