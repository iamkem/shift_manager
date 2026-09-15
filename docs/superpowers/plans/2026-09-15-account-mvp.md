# Account MVP Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a lightweight authenticated `Tài khoản` hub that becomes the canonical account entry, preserves one-account/multiple-capability behavior, and surfaces real account/work state without inventing payout truth.

**Architecture:** Add `/account` as a first-class app route and keep `App` responsible for auth/session/navigation. Render a focused `AccountHub` component that receives already-resolved data through props. A1 uses session-only identity and existing navigation/sign-out handlers; A2 adds one narrow self-summary RPC for profile fields; A3 derives completed-shift money/workplace/push summaries from already loaded state; A4 locks responsive/copy/navigation regressions.

**Tech Stack:** React 19, TypeScript, Vite, Node test runner, Supabase Postgres/RPC, existing ShiftHuế CSS tokens and navigation helpers.

**Spec:** `docs/superpowers/specs/2026-09-15-account-mvp-design.md`

## Global Constraints

- One account may remain both Worker and workplace Owner/Manager; do not add a role switcher or separate account identity.
- `/account` is a page route, not a modal overlay.
- The authenticated avatar/account control opens `/account`; `Đăng xuất` moves into the Account hub.
- Do not add a wallet, payout ledger, bank account, withdrawal, or claim completed-shift money is `đã thanh toán`.
- Reuse existing `Ca của tôi`, `Nơi làm việc`, phone verification, notification/push, and sign-out behavior instead of duplicating those flows.
- Keep visible Vietnamese short and natural; avoid technical/HR/SaaS wording.
- Do not flash the anonymous login gate while auth restoration is unresolved.
- A1 adds no Account-specific backend read or migration.

---

### Task 1 / A1: Account route, hub shell, and topbar entry

**Files:**
- Modify: `src/domain/navigation.ts`
- Create: `src/components/AccountHub.tsx`
- Modify: `src/App.tsx`
- Modify: `src/styles.css`
- Modify: `tests/navigation.test.ts`
- Create: `tests/account-mvp-ui.test.ts`

**Interfaces:**
- Produces: `buildAccountUrl(): string` returning `/account`.
- Produces: `AppRoute` member `{ kind: 'account' }`.
- Produces: `getActiveTopbarSection(route)` result `'account'` for Account routes.
- Produces component:

```ts
interface AccountHubProps {
  email?: string
  displayName?: string
  onOpenMyShifts: () => void
  onOpenBusiness: () => void
  onSignOut: () => void
}
```

- `AccountHub` remains presentation-only: no Supabase calls, route parsing, or sign-out logic inside the component.

- [ ] **Step 1: Add failing route tests**

Update `tests/navigation.test.ts` imports to include `buildAccountUrl`, then add:

```ts
test('account route is first class and owns its topbar section', () => {
  const route = parseAppRoute('/account', '')
  assert.deepEqual(route, { kind: 'account' })
  assert.equal(buildAccountUrl(), '/account')
  assert.equal(getActiveTopbarSection(route), 'account')
  assert.equal(getRouteBackFallback(route), null)
})
```

- [ ] **Step 2: Run the navigation test and verify RED**

Run:

```bash
node --test tests/navigation.test.ts
```

Expected: FAIL because `buildAccountUrl` and the Account route do not exist yet.

- [ ] **Step 3: Add failing Account UI/integration tests**

Create `tests/account-mvp-ui.test.ts`:

```ts
import assert from 'node:assert/strict'
import fs from 'node:fs'
import test from 'node:test'

const appSource = fs.readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8')
const accountSource = fs.existsSync(new URL('../src/components/AccountHub.tsx', import.meta.url))
  ? fs.readFileSync(new URL('../src/components/AccountHub.tsx', import.meta.url), 'utf8')
  : ''
const stylesSource = fs.readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8')

test('authenticated account control opens Account instead of signing out immediately', () => {
  assert.match(appSource, /onClick=\{\(\) => navigate\(buildAccountUrl\(\)\)\}/)
  assert.match(appSource, /account-button__label">Tài khoản</)
  assert.doesNotMatch(appSource, /className="account-button"[^>]*onClick=\{\(\) => void handleSignOut\(\)\}/)
})

test('Account hub keeps canonical Worker and workplace navigation plus sign out', () => {
  assert.match(accountSource, /Tài khoản/)
  assert.match(accountSource, /Thông tin của bạn/)
  assert.match(accountSource, /Ca của tôi/)
  assert.match(accountSource, /Nơi làm việc/)
  assert.match(accountSource, /Đăng xuất/)
  assert.match(accountSource, /onOpenMyShifts/)
  assert.match(accountSource, /onOpenBusiness/)
  assert.match(accountSource, /onSignOut/)
  assert.doesNotMatch(accountSource, /Ví|Số dư|Đã thanh toán|Account Center|Profile Dashboard/)
})

test('Account route waits for auth readiness and gates anonymous users', () => {
  assert.match(appSource, /route\.kind === 'account'/)
  assert.match(appSource, /!authReady/)
  assert.match(appSource, /Đang mở ShiftHuế…/)
  assert.match(appSource, /Đăng nhập để xem tài khoản/)
  assert.match(appSource, /<AccountHub/)
})

test('Account hub reuses existing sign-out cleanup path', () => {
  assert.match(appSource, /onSignOut=\{\(\) => void handleSignOut\(\)\}/)
})

test('Account hub has compact responsive styling', () => {
  assert.match(stylesSource, /\.account-hub\b/)
  assert.match(stylesSource, /\.account-hub__identity\b/)
  assert.match(stylesSource, /\.account-hub__links\b/)
  assert.match(stylesSource, /@media[^]*\.account-hub/s)
})
```

- [ ] **Step 4: Run the Account UI test and verify RED**

Run:

```bash
node --test tests/account-mvp-ui.test.ts
```

Expected: FAIL because `AccountHub.tsx`, Account wiring, and Account styles do not exist.

- [ ] **Step 5: Implement Account route helpers**

Modify `src/domain/navigation.ts`:

```ts
export type AppRoute =
  | { kind: 'feed'; job: WorkerJobFilter }
  | { kind: 'feed_shift'; shiftId: string; job: WorkerJobFilter }
  | { kind: 'my_shifts'; tab: WorkerMyShiftTab }
  | { kind: 'my_shift'; shiftId: string; tab: WorkerMyShiftTab }
  | { kind: 'account' }
  // existing routes remain unchanged
```

In `parseAppRoute` after Worker routes and before Business routes:

```ts
if (path === '/account') return { kind: 'account' }
```

Add builder:

```ts
export function buildAccountUrl() {
  return '/account'
}
```

Extend active section return type and branch:

```ts
export function getActiveTopbarSection(route: AppRoute): 'my_shifts' | 'business' | 'admin' | 'account' | null {
  if (route.kind === 'account') return 'account'
  if (route.kind === 'my_shifts' || route.kind === 'my_shift') return 'my_shifts'
  if (route.kind.startsWith('business_') || route.kind.startsWith('legacy_business_')) return 'business'
  if (route.kind === 'admin_queue' || route.kind === 'admin_case') return 'admin'
  return null
}
```

Do not add an Account back fallback; normal browser/app history should own page-level back behavior.

- [ ] **Step 6: Create the presentation-only Account hub**

Create `src/components/AccountHub.tsx`:

```tsx
interface AccountHubProps {
  email?: string
  displayName?: string
  onOpenMyShifts: () => void
  onOpenBusiness: () => void
  onSignOut: () => void
}

function getAccountName(displayName: string | undefined, email: string | undefined) {
  const cleanName = displayName?.trim()
  if (cleanName) return cleanName
  const emailName = email?.split('@')[0]?.trim()
  return emailName || 'Tài khoản ShiftHuế'
}

export function AccountHub({
  email,
  displayName,
  onOpenMyShifts,
  onOpenBusiness,
  onSignOut,
}: AccountHubProps) {
  const name = getAccountName(displayName, email)
  const initial = name.charAt(0).toUpperCase() || 'S'

  return (
    <main className="page-container account-hub">
      <section className="account-hub__identity" aria-labelledby="account-heading">
        <div className="account-hub__avatar" aria-hidden="true">{initial}</div>
        <div>
          <p className="eyebrow">Tài khoản</p>
          <h1 id="account-heading">Thông tin của bạn</h1>
          <strong>{name}</strong>
          {email ? <p className="account-hub__email">{email}</p> : null}
        </div>
      </section>

      <section className="account-hub__section" aria-labelledby="account-links-heading">
        <div className="account-hub__section-heading">
          <h2 id="account-links-heading">Đi nhanh</h2>
        </div>
        <div className="account-hub__links">
          <button className="account-hub__link" type="button" onClick={onOpenMyShifts}>
            <span><strong>Ca của tôi</strong><small>Xem các ca đã đặt và lịch sử làm ca.</small></span>
            <span aria-hidden="true">→</span>
          </button>
          <button className="account-hub__link" type="button" onClick={onOpenBusiness}>
            <span><strong>Nơi làm việc</strong><small>Đăng ca hoặc quản lý nơi bạn phụ trách.</small></span>
            <span aria-hidden="true">→</span>
          </button>
        </div>
      </section>

      <section className="account-hub__section account-hub__controls" aria-labelledby="account-controls-heading">
        <div className="account-hub__section-heading">
          <h2 id="account-controls-heading">Tài khoản</h2>
        </div>
        <button className="danger-outline-button" type="button" onClick={onSignOut}>Đăng xuất</button>
      </section>
    </main>
  )
}
```

Keep copy short. Do not add phone/payment/profile-edit placeholders in A1.

- [ ] **Step 7: Wire Account in `App.tsx`**

Import:

```ts
import { AccountHub } from './components/AccountHub.tsx'
```

and `buildAccountUrl` from `./domain/navigation.ts`.

Change authenticated account control to:

```tsx
<button
  className={activeTopbarSection === 'account' ? 'account-button account-button--active' : 'account-button'}
  type="button"
  onClick={() => navigate(buildAccountUrl())}
  title="Tài khoản"
>
  <span>{session.user.email?.charAt(0).toUpperCase() ?? 'S'}</span>
  <span className="account-button__label">Tài khoản</span>
</button>
```

Add Account route rendering after `my_shifts` and before Admin/Business branches:

```tsx
) : route.kind === 'account' ? (
  !authReady ? (
    <main className="page-container empty-state">
      <h1>Đang mở ShiftHuế…</h1>
    </main>
  ) : !session ? (
    <main className="page-container empty-state">
      <p className="eyebrow">Tài khoản</p>
      <h1>Đăng nhập để xem tài khoản</h1>
      <button className="primary-button" type="button" onClick={openGenericAuth}>Đăng nhập</button>
    </main>
  ) : (
    <AccountHub
      email={session.user.email}
      displayName={typeof session.user.user_metadata?.display_name === 'string' ? session.user.user_metadata.display_name : undefined}
      onOpenMyShifts={() => navigate(buildMyShiftsUrl())}
      onOpenBusiness={() => navigate('/business')}
      onSignOut={() => void handleSignOut()}
    />
  )
```

Do not duplicate sign-out cleanup inside `AccountHub`.

- [ ] **Step 8: Add Account styles using existing tokens**

Add focused styles to `src/styles.css`:

```css
.account-button--active {
  border-color: rgba(31, 90, 61, 0.22);
  background: rgba(31, 90, 61, 0.09);
  color: var(--green);
}

.account-hub {
  width: min(100%, 760px);
  padding-top: 38px;
  padding-bottom: 72px;
}

.account-hub__identity,
.account-hub__section {
  border: 1px solid var(--line);
  border-radius: 20px;
  background: var(--surface);
}

.account-hub__identity {
  display: flex;
  align-items: center;
  gap: 16px;
  padding: 22px;
}

.account-hub__identity h1,
.account-hub__section h2,
.account-hub__identity p {
  margin: 0;
}

.account-hub__avatar {
  display: grid;
  width: 52px;
  height: 52px;
  flex: 0 0 auto;
  place-items: center;
  border-radius: 16px;
  background: #e8efe8;
  color: var(--green);
  font-size: 1.1rem;
  font-weight: 850;
}

.account-hub__email {
  margin-top: 4px !important;
  color: var(--muted);
}

.account-hub__section {
  margin-top: 16px;
  padding: 20px;
}

.account-hub__section-heading {
  margin-bottom: 12px;
}

.account-hub__links {
  display: grid;
  gap: 10px;
}

.account-hub__link {
  display: flex;
  width: 100%;
  min-height: 64px;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 12px 14px;
  border: 1px solid var(--line);
  border-radius: 14px;
  background: transparent;
  color: inherit;
  text-align: left;
  cursor: pointer;
}

.account-hub__link > span:first-child {
  display: grid;
  gap: 3px;
}

.account-hub__link small {
  color: var(--muted);
  font-size: 0.85rem;
}

.account-hub__controls {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
}

.account-hub__controls .account-hub__section-heading {
  margin-bottom: 0;
}

@media (max-width: 700px) {
  .account-hub {
    padding-top: 22px;
    padding-bottom: 48px;
  }

  .account-hub__identity,
  .account-hub__section {
    border-radius: 16px;
  }

  .account-hub__identity,
  .account-hub__section {
    padding: 16px;
  }

  .account-hub__controls {
    align-items: stretch;
    flex-direction: column;
  }

  .account-hub__controls .danger-outline-button {
    width: 100%;
  }
}
```

If `--surface` or `--line` do not exist in the current stylesheet, use the existing equivalent tokens already present in the file rather than introducing a second palette.

- [ ] **Step 9: Run focused tests and verify GREEN**

Run:

```bash
node --test tests/navigation.test.ts tests/account-mvp-ui.test.ts tests/navigation-integration.test.ts tests/e1-product-polish.test.ts
```

Expected: all PASS.

- [ ] **Step 10: Run typecheck and full tests**

Run:

```bash
yarn typecheck
yarn test
```

Expected: both PASS with no new warnings/errors.

- [ ] **Step 11: Commit A1**

```bash
git add src/domain/navigation.ts src/components/AccountHub.tsx src/App.tsx src/styles.css tests/navigation.test.ts tests/account-mvp-ui.test.ts
git commit -m "feat: add account hub entry"
```

---

### Task 2 / A2: Real account and Worker summary

**Files:**
- Create: `src/domain/account.ts`
- Create: `src/data/accountData.ts`
- Create: `supabase/migrations/20260915233000_account_summary.sql`
- Modify: `src/components/AccountHub.tsx`
- Modify: `src/App.tsx`
- Create: `tests/account-data.test.ts`
- Modify: `tests/account-mvp-ui.test.ts`

**Interfaces:**

```ts
export interface AccountSummary {
  displayName: string
  school?: string
  completedShifts: number
  punctualityRate?: number
}

export async function fetchMyAccountSummary(): Promise<AccountSummary | null>
```

SQL RPC contract:

```sql
public.get_my_account_summary()
returns table (
  display_name text,
  school text,
  completed_shifts integer,
  punctuality_rate numeric
)
```

- [ ] **Step 1: Add failing mapper/data tests**

Create `tests/account-data.test.ts` with an exported row mapper expectation:

```ts
import assert from 'node:assert/strict'
import test from 'node:test'
import { mapAccountSummaryRow } from '../src/data/accountData.ts'

test('maps the authenticated account summary without inventing values', () => {
  assert.deepEqual(mapAccountSummaryRow({
    display_name: 'Kem',
    school: null,
    completed_shifts: 4,
    punctuality_rate: '97.50',
  }), {
    displayName: 'Kem',
    completedShifts: 4,
    punctualityRate: 97.5,
  })
})
```

Run `node --test tests/account-data.test.ts` and verify RED because the module does not exist.

- [ ] **Step 2: Add the minimal self-only RPC**

Create migration:

```sql
create or replace function public.get_my_account_summary()
returns table (
  display_name text,
  school text,
  completed_shifts integer,
  punctuality_rate numeric
)
language sql
security invoker
set search_path = public
as $$
  select
    u.display_name,
    wp.school,
    wp.completed_shifts,
    wp.punctuality_rate
  from public.users u
  join public.worker_profiles wp on wp.id = u.id
  where u.id = auth.uid();
$$;

revoke all on function public.get_my_account_summary() from public, anon;
grant execute on function public.get_my_account_summary() to authenticated;
```

RLS on `users` and `worker_profiles` remains authoritative because the function uses `security invoker`.

- [ ] **Step 3: Implement account data adapter**

`src/domain/account.ts`:

```ts
export interface AccountSummary {
  displayName: string
  school?: string
  completedShifts: number
  punctualityRate?: number
}
```

`src/data/accountData.ts`:

```ts
import type { AccountSummary } from '../domain/account.ts'
import { getSupabaseClient } from '../lib/supabase.ts'

export interface AccountSummaryRow {
  display_name: string
  school: string | null
  completed_shifts: number
  punctuality_rate: number | string | null
}

export function mapAccountSummaryRow(row: AccountSummaryRow): AccountSummary {
  const punctuality = row.punctuality_rate == null ? undefined : Number(row.punctuality_rate)
  return {
    displayName: row.display_name,
    school: row.school ?? undefined,
    completedShifts: Math.max(row.completed_shifts, 0),
    punctualityRate: Number.isFinite(punctuality) ? punctuality : undefined,
  }
}

export async function fetchMyAccountSummary(): Promise<AccountSummary | null> {
  const { data, error } = await getSupabaseClient().rpc('get_my_account_summary')
  if (error) throw new Error(error.message)
  const row = Array.isArray(data) ? data[0] as AccountSummaryRow | undefined : undefined
  return row ? mapAccountSummaryRow(row) : null
}
```

- [ ] **Step 4: Load summary only for authenticated Account route**

Add `accountSummary`, `accountSummaryLoading`, and `accountSummaryError` state in `App`. Add a `refreshAccountSummary` callback using `fetchMyAccountSummary`. Trigger it only when `session` exists and `route.kind === 'account'`; clear it on sign-out/session change.

Do not fetch Account summary on every route.

- [ ] **Step 5: Extend Account hub with real trust/Worker summary**

Extend props with:

```ts
summary?: AccountSummary | null
phoneVerified: boolean
summaryLoading: boolean
summaryError?: string | null
onRetrySummary: () => void
```

Render concise rows:

- display name from `summary?.displayName` before session fallback;
- `Ca đã hoàn thành` → `summary.completedShifts`;
- `Đúng giờ` only when `punctualityRate` exists, formatted with at most one decimal place plus `%`;
- phone state from `Boolean(session.user.phone_confirmed_at)` as `Số điện thoại đã xác thực` / `Chưa xác thực số điện thoại`.

A summary fetch error shows a small retry message inside the summary section; canonical navigation shortcuts remain usable.

- [ ] **Step 6: Verify A2**

Run:

```bash
node --test tests/account-data.test.ts tests/account-mvp-ui.test.ts tests/navigation.test.ts
yarn typecheck
yarn test
```

Expected: all PASS.

- [ ] **Step 7: Commit A2**

```bash
git add src/domain/account.ts src/data/accountData.ts src/components/AccountHub.tsx src/App.tsx tests/account-data.test.ts tests/account-mvp-ui.test.ts supabase/migrations/20260915233000_account_summary.sql
git commit -m "feat: show account work summary"
```

---

### Task 3 / A3: Completed-shift money, workplace, and notification orientation

**Files:**
- Modify: `src/domain/account.ts`
- Modify: `src/components/AccountHub.tsx`
- Modify: `src/App.tsx`
- Modify: `tests/account-mvp-ui.test.ts`
- Create: `tests/account-summary.test.ts`

**Interfaces:**

```ts
export interface AccountActivitySummary {
  completedShiftCount: number
  completedShiftPayVnd: number
  workplaceCount: number
}

export function buildAccountActivitySummary(
  bookings: MyBookingItem[],
  memberships: BusinessMembership[],
): AccountActivitySummary
```

- [ ] **Step 1: Add failing domain test for money truth**

Create `tests/account-summary.test.ts` using minimal typed fixtures and assert:

```ts
test('completed shift money counts only bookings with completed status', () => {
  const summary = buildAccountActivitySummary([
    booking('completed', 180_000),
    booking('checked_in', 220_000),
    booking('cancelled', 300_000),
  ], [])

  assert.equal(summary.completedShiftCount, 1)
  assert.equal(summary.completedShiftPayVnd, 180_000)
})
```

The fixture helper must construct real `MyBookingItem` values; do not mock the summary function.

Run `node --test tests/account-summary.test.ts` and verify RED.

- [ ] **Step 2: Implement pure activity summary**

In `src/domain/account.ts`, import types only and implement:

```ts
export function buildAccountActivitySummary(
  bookings: MyBookingItem[],
  memberships: BusinessMembership[],
): AccountActivitySummary {
  let completedShiftCount = 0
  let completedShiftPayVnd = 0

  for (const item of bookings) {
    if (item.booking.status !== 'completed') continue
    completedShiftCount += 1
    completedShiftPayVnd += Math.max(item.shift.payAmountVnd, 0)
  }

  return {
    completedShiftCount,
    completedShiftPayVnd,
    workplaceCount: memberships.length,
  }
}
```

- [ ] **Step 3: Pass derived summary and existing push state into AccountHub**

In `App`, derive with `useMemo` from existing `myBookings` and `businessMemberships`. Do not add another booking or business fetch solely for Account when existing refresh lifecycle already supplies those arrays; if arrays are not yet loaded when Account opens, call the existing refresh helpers in parallel from the Account route effect rather than create new API functions.

Pass push orientation as one of:

- `Đã bật thông báo` when permission is granted and platform state is enabled;
- `Chưa bật thông báo` when eligible but not granted;
- omit the row when platform/browser is ineligible.

No new preference toggles are added in A3.

- [ ] **Step 4: Render truthful work/money/workplace cards**

Use `formatVnd` for the money amount. Visible copy must include:

- `Hoạt động làm ca`;
- `Tiền công từ ca đã hoàn thành`;
- `Nơi đang quản lý` only when `workplaceCount > 0`;
- never `Đã thanh toán`, `Ví`, `Số dư`, `Có thể rút`.

- [ ] **Step 5: Verify A3**

Run:

```bash
node --test tests/account-summary.test.ts tests/account-mvp-ui.test.ts
yarn typecheck
yarn test
```

Expected: all PASS.

- [ ] **Step 6: Commit A3**

```bash
git add src/domain/account.ts src/components/AccountHub.tsx src/App.tsx tests/account-summary.test.ts tests/account-mvp-ui.test.ts
git commit -m "feat: add account activity summary"
```

---

### Task 4 / A4: Account polish and beta regression lock

**Files:**
- Modify: `src/components/AccountHub.tsx`
- Modify: `src/styles.css`
- Modify: `tests/account-mvp-ui.test.ts`
- Modify: `tests/e1-product-polish.test.ts`
- Modify: `docs/runbooks/public-beta-release.md`

**Interfaces:**
- No new product API.
- Account remains a presentation surface over the contracts from A1–A3.

- [ ] **Step 1: Add copy and accessibility regression assertions**

Add tests that require:

- one `h1` Account heading;
- shortcut buttons have visible text and remain actual buttons;
- sign-out remains a button rather than an implicit avatar action;
- Account source contains no `Account Center`, `Profile Dashboard`, `Worker profile`, `Business profile`, `Ví`, `Số dư`, `Đã thanh toán`;
- Account source does not render full `session.user.phone`.

- [ ] **Step 2: Add responsive regression assertions**

Require mobile single-column Account layout, full-width sign-out action on small screens, and no fixed-height content containers that would clip dynamic summaries.

- [ ] **Step 3: Polish only issues revealed by the tests/manual smoke**

Keep changes inside Account CSS/component unless a real shared-token issue is found. Do not redesign existing topbar, Worker pages, Business pages, or notification center during this pass.

- [ ] **Step 4: Run complete verification**

Run:

```bash
yarn typecheck
yarn test
yarn build
git diff --check
```

Expected: all PASS.

- [ ] **Step 5: Manual beta smoke**

Verify in browser:

1. authenticated avatar → `/account`;
2. Account → `Ca của tôi` → Back → Account;
3. Account → `Nơi làm việc` → Back → Account;
4. direct `/account` while signed out → login gate only after auth readiness;
5. sign in from `/account` → hub appears on `/account`;
6. dual-role account sees one Account hub, not a role selector;
7. sign out from Account → current cleanup returns to `/`;
8. mobile Account fits without horizontal overflow;
9. completed-shift money is not described as paid/payout balance.

- [ ] **Step 6: Update beta runbook and commit**

Add the Account smoke checklist to the existing final Go/No-Go section in `docs/runbooks/public-beta-release.md`, then commit:

```bash
git add src/components/AccountHub.tsx src/styles.css tests/account-mvp-ui.test.ts tests/e1-product-polish.test.ts docs/runbooks/public-beta-release.md
git commit -m "test: lock account mvp experience"
```
