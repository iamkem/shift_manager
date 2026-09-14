# Notification MVP Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a secure in-app Notification Center plus selective native Web Push for important Worker/Business events, including iPhone/iPad Home Screen support, durable retry, 24-hour and 30-minute reminders, material shift-change alerts, and Business verification alerts.

**Architecture:** Existing Supabase domain RPCs remain the source of truth and create recipient-specific notification rows inside the same database transaction as the domain change. In-app notification history is RPC-only; important notifications fan out to per-device `push_jobs`, dispatched by a Supabase Edge Function using native Web Push/VAPID with pg_net fast-path delivery and cron recovery. React owns bell/center/read state and push opt-in UX; a root-scope service worker only handles push display/click behavior, not offline caching.

**Tech Stack:** React 19.2.8, Vite 8.2.2, TypeScript 7.0.2, Node test runner, Supabase Postgres/RPC/RLS, pg_cron, pg_net, Supabase Vault, Supabase Edge Functions/Deno, native Push API + Service Worker + VAPID, `web-push` in the Edge Function only.

**Spec:** `docs/superpowers/specs/2026-09-14-notification-mvp-design.md`

## Global Constraints

- Native Web Push only: do not add Firebase Cloud Messaging, OneSignal, or another notification provider.
- In-app notification history is the source of truth; push is delivery for approved important events only.
- Do not invoke `Notification.requestPermission()` on page load, login, or unrelated navigation; permission requires an explicit user action.
- iPhone/iPad support is first-class: non-standalone iOS gets Add-to-Home-Screen guidance, not a permission request.
- Keep Notification Center usable when push is unsupported, denied, or unavailable.
- Do not add Supabase Realtime solely for notifications; authenticated foreground unread polling is every 60 seconds and pauses while hidden where practical.
- Normal clients cannot directly create notifications, choose recipients, read raw push subscription keys, or read push job errors.
- `notifications` remains RPC-only; `push_subscriptions` and `push_jobs` remain server-private.
- Important events enqueue one push job per active subscription; standard events create no push job.
- Reminder scheduler cadence is exactly `*/5 * * * *`; push recovery cadence is exactly `* * * * *`.
- Reminder dedupe keys include the current `starts_at` so a rescheduled shift can receive reminders for the new schedule.
- Logout must best-effort disable the server subscription and locally call `PushSubscription.unsubscribe()`; sign-out must still complete if cleanup fails.
- Push payloads must not expose phone numbers, verification evidence, internal admin notes, report details, or other private data.
- `action_url` must be a same-origin internal path beginning with one `/` and never `//`.
- Production smoke uses normal UI/domain flows; SQL is read-only for production verification.
- Keep existing Vietnamese product-copy style: direct, short, non-technical, and avoid machine-translated wording.
- No notification delete/archive, marketing broadcast, preference categories, cross-account device UI, email, or SMS in this phase.

## File Structure

### New backend files

- `supabase/migrations/20260914181000_notification_core.sql` — `notifications`, internal create/fanout helpers, read/count/read-state RPCs, grants.
- `supabase/migrations/20260914182000_notification_domain_events.sql` — booking/cancellation/attendance/completion/no-show event integration and shared reminder helpers.
- `supabase/migrations/20260914183000_push_subscriptions.sql` — server-private subscription table and register/disable RPCs.
- `supabase/migrations/20260914184000_push_dispatch.sql` — `push_jobs`, transactional enqueue extension, claim/result RPCs, pg_net trigger, recovery cron.
- `supabase/migrations/20260914185000_notification_reminders.sql` — 5-minute 24h/30m reminder cron.
- `supabase/migrations/20260914190000_notification_material_shift_changes.sql` — material edit detection inside `save_business_shift`.
- `supabase/migrations/20260914191000_notification_verification_events.sql` — Owner verification notifications.
- `supabase/functions/dispatch-web-push/index.ts` — private dispatcher using `web-push` and service-role RPCs.

### New frontend files

- `src/domain/notifications.ts` — notification types, badge/time grouping helpers, push capability types.
- `src/data/notificationData.ts` — notification/read/subscription RPC adapter and row mapping.
- `src/lib/pushNotifications.ts` — service-worker registration, platform detection, permission/subscription lifecycle, soft-prompt snooze helpers.
- `src/components/NotificationBell.tsx` — topbar bell + unread badge.
- `src/components/NotificationCenter.tsx` — desktop popover/mobile sheet, list/read actions, push status/install guidance.
- `src/components/PushPrompt.tsx` — non-browser soft prompt after meaningful actions.
- `public/sw.js` — root-scope push and notification-click handlers only.
- `public/icons/shifthue-192.svg` — 192×192 ShiftHuế Home Screen/notification icon.
- `public/icons/shifthue-512.svg` — 512×512 ShiftHuế install icon.
- `public/icons/shifthue-badge.svg` — compact monochrome badge asset.

### Existing files to modify

- `src/App.tsx` — authenticated notification state, bell/center wiring, polling/focus/service-worker refresh, meaningful-action push prompt triggers, logout cleanup.
- `src/styles.css` — topbar bell, badge, center popover/sheet, prompt/install/help states.
- `src/lib/supabase.ts` — no new table API; only keep RPC-compatible types if necessary.
- `public/manifest.webmanifest` — `id`, `scope`, icons.
- `index.html` — app icon metadata if required by install smoke.
- `supabase/config.toml` — reproducible `dispatch-web-push` function JWT setting.
- `package.json` — local notification-smoke command only; do not add `web-push` to frontend dependencies.

### New tests / local smoke files

- `tests/notification-core-migration.test.ts`
- `tests/notification-data.test.ts`
- `tests/notification-ui.test.ts`
- `tests/notification-domain-events.test.ts`
- `tests/push-subscriptions.test.ts`
- `tests/service-worker-notifications.test.ts`
- `tests/push-dispatch.test.ts`
- `tests/notification-reminders.test.ts`
- `tests/notification-material-shifts.test.ts`
- `tests/notification-verification-events.test.ts`
- `tests/notification-local-smoke.test.ts`
- `scripts/smoke-notifications.mjs`
- `supabase/fixtures/notification-smoke.sql`

---

### Task 1: Notification Persistence, Idempotency, and Read APIs

**Files:**
- Create: `supabase/migrations/20260914181000_notification_core.sql`
- Create: `tests/notification-core-migration.test.ts`

**Interfaces:**
- Produces SQL helper:
  ```sql
  public.create_user_notification(
    p_user_id uuid,
    p_event_type text,
    p_title text,
    p_body text,
    p_action_url text,
    p_importance text,
    p_dedupe_key text,
    p_business_id uuid default null,
    p_shift_id uuid default null,
    p_booking_id uuid default null,
    p_push_expires_at timestamptz default null
  ) returns uuid
  ```
- Produces authenticated RPCs: `get_my_notifications`, `get_my_unread_notification_count`, `mark_notification_read`, `mark_all_notifications_read`.
- `p_push_expires_at` is accepted now so domain RPC signatures do not need to change when push dispatch arrives; Task 6 extends helper internals to enqueue jobs.

- [ ] **Step 1: Write failing static migration tests**

Create `tests/notification-core-migration.test.ts` that reads the migration and asserts the approved schema/security surface:

```ts
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

const migration = await readFile(
  new URL('../supabase/migrations/20260914181000_notification_core.sql', import.meta.url),
  'utf8',
)

test('notification core is recipient-owned and RPC-only', () => {
  assert.match(migration, /create table public\.notifications/i)
  assert.match(migration, /unique\s*\(user_id,\s*dedupe_key\)/i)
  assert.match(migration, /alter table public\.notifications enable row level security/i)
  assert.match(migration, /revoke all on table public\.notifications from anon, authenticated/i)
  assert.match(migration, /create or replace function public\.get_my_notifications/i)
  assert.match(migration, /auth\.uid\(\)/i)
  assert.doesNotMatch(migration, /get_my_notifications\s*\(\s*p_user_id/i)
})

test('normal clients cannot invoke the internal create helper', () => {
  assert.match(migration, /create or replace function public\.create_user_notification/i)
  assert.match(migration, /revoke all on function public\.create_user_notification[\s\S]*from public, anon, authenticated/i)
  assert.match(migration, /action_url[\s\S]*(left\(|like|substring)/i)
})
```

- [ ] **Step 2: Run the test and verify RED**

Run:

```bash
node --test tests/notification-core-migration.test.ts
```

Expected: FAIL because the migration does not exist.

- [ ] **Step 3: Implement `notifications` table and indexes**

In `20260914181000_notification_core.sql`, create the table exactly around these constraints:

```sql
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  event_type text not null check (event_type in (
    'worker_booking_created',
    'business_booking_received',
    'worker_booking_cancelled',
    'business_shift_cancelled',
    'shift_materially_changed',
    'booking_reconfirm_due',
    'worker_booking_confirmed',
    'shift_start_soon',
    'worker_checked_in',
    'worker_checked_out',
    'booking_completed',
    'worker_no_show',
    'verification_info_requested',
    'verification_rejected',
    'verification_verified',
    'verification_under_review',
    'verification_revoked'
  )),
  title text not null,
  body text not null,
  action_url text not null,
  importance text not null default 'standard' check (importance in ('standard', 'important')),
  business_id uuid references public.businesses(id) on delete set null,
  shift_id uuid references public.shifts(id) on delete set null,
  booking_id uuid references public.shift_bookings(id) on delete set null,
  dedupe_key text not null,
  read_at timestamptz,
  created_at timestamptz not null default now(),
  unique (user_id, dedupe_key),
  check (action_url ~ '^/[^/]')
);

create index notifications_user_created_idx
  on public.notifications (user_id, created_at desc);

create index notifications_user_unread_idx
  on public.notifications (user_id, created_at desc)
  where read_at is null;

alter table public.notifications enable row level security;
revoke all on table public.notifications from anon, authenticated;
```

The regex `^/[^/]` accepts internal paths such as `/my-shifts/shift-id?tab=upcoming` and rejects protocol-relative paths such as `//evil.example/path`.

- [ ] **Step 4: Implement the internal idempotent create helper**

Use `security definer`, fixed `search_path = public`, validate recipient and route, and return the existing row id when the dedupe key already exists:

```sql
create or replace function public.create_user_notification(
  p_user_id uuid,
  p_event_type text,
  p_title text,
  p_body text,
  p_action_url text,
  p_importance text,
  p_dedupe_key text,
  p_business_id uuid default null,
  p_shift_id uuid default null,
  p_booking_id uuid default null,
  p_push_expires_at timestamptz default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
begin
  if p_user_id is null or not exists (select 1 from public.users where id = p_user_id) then
    raise exception using errcode = 'P0001', message = 'NOTIFICATION_RECIPIENT_INVALID';
  end if;

  if p_action_url is null or p_action_url !~ '^/[^/]' then
    raise exception using errcode = 'P0001', message = 'NOTIFICATION_ACTION_URL_INVALID';
  end if;

  insert into public.notifications (
    user_id, event_type, title, body, action_url, importance,
    business_id, shift_id, booking_id, dedupe_key
  ) values (
    p_user_id, p_event_type, p_title, p_body, p_action_url, p_importance,
    p_business_id, p_shift_id, p_booking_id, p_dedupe_key
  )
  on conflict (user_id, dedupe_key) do nothing
  returning id into v_id;

  if v_id is null then
    select id into v_id
    from public.notifications
    where user_id = p_user_id and dedupe_key = p_dedupe_key;
  end if;

  return v_id;
end;
$$;

revoke all on function public.create_user_notification(
  uuid, text, text, text, text, text, text, uuid, uuid, uuid, timestamptz
) from public, anon, authenticated;
```

Task 6 will preserve this signature and add push job fanout only when this insert created a new row.

- [ ] **Step 5: Implement narrow authenticated read-state RPCs**

`get_my_notifications` must keyset-page newest first with `p_limit` clamped to `1..100` and optional `p_before`; return only recipient-safe notification fields. `get_my_unread_notification_count` returns a scalar integer count. `mark_notification_read` scopes `UPDATE` by both id and `auth.uid()`. `mark_all_notifications_read` only updates current-user unread rows.

Use this authorization form in every user RPC:

```sql
if auth.uid() is null then
  raise exception using errcode = 'P0001', message = 'AUTH_REQUIRED';
end if;
```

Grant only these four RPCs to `authenticated`; do not grant table access.

- [ ] **Step 6: Run targeted and full database-static tests**

Run:

```bash
node --test tests/notification-core-migration.test.ts
npm test
```

Expected: targeted PASS and existing suite remains green.

- [ ] **Step 7: Commit Task 1**

```bash
git add supabase/migrations/20260914181000_notification_core.sql tests/notification-core-migration.test.ts
git commit -m "feat: add notification core"
```

---

### Task 2: In-App Notification Domain, Data Adapter, Bell, and Notification Center

**Files:**
- Create: `src/domain/notifications.ts`
- Create: `src/data/notificationData.ts`
- Create: `src/components/NotificationBell.tsx`
- Create: `src/components/NotificationCenter.tsx`
- Modify: `src/App.tsx`
- Modify: `src/styles.css`
- Create: `tests/notification-data.test.ts`
- Create: `tests/notification-ui.test.ts`

**Interfaces:**
- Produces `AppNotification`, `NotificationEventType`, `NotificationImportance`.
- Produces data functions `fetchMyNotifications`, `fetchUnreadNotificationCount`, `markNotificationRead`, `markAllNotificationsRead`.
- Produces `NotificationBell` and `NotificationCenter`; Task 5 adds push-status props without changing notification list semantics.

- [ ] **Step 1: Write failing domain/data mapping tests**

Create `tests/notification-data.test.ts` with concrete row mapping and badge expectations:

```ts
import assert from 'node:assert/strict'
import test from 'node:test'
import { formatNotificationBadge, mapNotificationRow } from '../src/domain/notifications.ts'

test('maps notification RPC row without backend-only data', () => {
  const item = mapNotificationRow({
    notification_id: 'n1',
    event_type: 'business_shift_cancelled',
    title: 'Ca làm đã bị huỷ',
    body: 'Nơi làm việc đã huỷ ca Phục vụ cà phê.',
    action_url: '/my-shifts/s1?tab=upcoming',
    importance: 'important',
    read_at: null,
    created_at: '2026-09-14T10:00:00Z',
  })
  assert.equal(item.id, 'n1')
  assert.equal(item.readAt, undefined)
  assert.equal(item.actionUrl, '/my-shifts/s1?tab=upcoming')
})

test('unread badge caps at 9+', () => {
  assert.equal(formatNotificationBadge(0), null)
  assert.equal(formatNotificationBadge(3), '3')
  assert.equal(formatNotificationBadge(10), '9+')
})
```

- [ ] **Step 2: Run targeted test and verify RED**

```bash
node --test tests/notification-data.test.ts
```

Expected: FAIL because notification domain/data files do not exist.

- [ ] **Step 3: Implement notification domain types/helpers**

In `src/domain/notifications.ts`, define the exact event union from the spec and this UI shape:

```ts
export type NotificationImportance = 'standard' | 'important'

export interface AppNotification {
  id: string
  eventType: NotificationEventType
  title: string
  body: string
  actionUrl: string
  importance: NotificationImportance
  readAt?: string
  createdAt: string
}

export function formatNotificationBadge(count: number) {
  if (count <= 0) return null
  return count > 9 ? '9+' : String(count)
}
```

Keep grouping/time display helpers pure so UI tests do not depend on browser APIs.

- [ ] **Step 4: Implement `src/data/notificationData.ts` using RPC only**

Define `NotificationRow` matching Task 1 return columns and use the existing RPC adapter pattern from `src/data/supabaseData.ts`:

```ts
export async function fetchMyNotifications(limit = 50, before?: string) {
  const { data, error } = await getSupabaseClient().rpc('get_my_notifications', {
    p_limit: limit,
    p_before: before ?? null,
  })
  if (error) throw new Error(error.message)
  return (Array.isArray(data) ? data : []).map((row) => mapNotificationRow(row as NotificationRow))
}

export async function fetchUnreadNotificationCount() {
  const { data, error } = await getSupabaseClient().rpc('get_my_unread_notification_count')
  if (error) throw new Error(error.message)
  return Number(data ?? 0)
}
```

Implement read-one/read-all wrappers with no caller-supplied user id.

- [ ] **Step 5: Write failing source-level UI behavior tests**

Create `tests/notification-ui.test.ts` and assert all approved behavior before implementation:

```ts
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

const app = await readFile(new URL('../src/App.tsx', import.meta.url), 'utf8')
const center = await readFile(new URL('../src/components/NotificationCenter.tsx', import.meta.url), 'utf8')
const bell = await readFile(new URL('../src/components/NotificationBell.tsx', import.meta.url), 'utf8')
const styles = await readFile(new URL('../src/styles.css', import.meta.url), 'utf8')

test('bell belongs to authenticated topbar and caps unread display', () => {
  assert.match(app, /<NotificationBell/)
  assert.match(bell, /formatNotificationBadge/)
})

test('opening center does not mark all notifications read', () => {
  assert.doesNotMatch(center, /onOpen[\s\S]{0,300}markAll/i)
  assert.match(center, /Đánh dấu tất cả đã đọc/)
})

test('notification center has desktop popover and mobile sheet behavior', () => {
  assert.match(styles, /\.notification-center/)
  assert.match(styles, /@media\s*\(max-width:\s*760px\)[\s\S]*notification-center/)
})
```

- [ ] **Step 6: Run the UI test and verify RED**

```bash
node --test tests/notification-ui.test.ts
```

Expected: FAIL because components do not exist.

- [ ] **Step 7: Implement bell and center components**

`NotificationBell` props:

```ts
interface NotificationBellProps {
  unreadCount: number
  open: boolean
  onToggle: () => void
}
```

`NotificationCenter` props:

```ts
interface NotificationCenterProps {
  open: boolean
  items: AppNotification[]
  unreadCount: number
  loading: boolean
  loadingMore: boolean
  hasMore: boolean
  errorMessage: string | null
  onClose: () => void
  onOpenItem: (item: AppNotification) => void
  onMarkAllRead: () => void
  onLoadMore: () => void
  onRetry: () => void
}
```

Render `Thông báo`, grouped `Hôm nay` / `Trước đó`, unread styling, concise relative time, explicit retry, `Đánh dấu tất cả đã đọc`, and `Xem thêm` when `hasMore` is true. Do not auto-mark on open.

- [ ] **Step 8: Wire authenticated notification state into `App.tsx`**

Add state for `notifications`, `notificationUnreadCount`, `notificationOpen`, first-page/loading-more/error, and `notificationHasMore`. On authenticated session initialize unread count. When bell opens, fetch first page + refresh count. Fetch pages with a limit of 50; `hasMore` is true when a page returns 50 rows. `onLoadMore` uses the last item's `createdAt` as `p_before`, appends only unseen ids, and updates `hasMore`. When an item is clicked:

```ts
await markNotificationRead(item.id)
setNotifications((current) => current.map((candidate) => (
  candidate.id === item.id ? { ...candidate, readAt: new Date().toISOString() } : candidate
)))
setNotificationUnreadCount((count) => Math.max(count - (item.readAt ? 0 : 1), 0))
setNotificationOpen(false)
navigate(item.actionUrl)
```

Add a 60-second foreground poll for unread count while authenticated; skip work when `document.visibilityState === 'hidden'`. Refresh on `focus`. Clear notification state on sign-out/session loss.

- [ ] **Step 9: Add compact topbar/desktop/mobile styles**

Keep bell at 40px to match current controls. Desktop center is an anchored 380–420px surface below the bell. Under 760px, render as bottom sheet with safe-area padding. On 430px topbar, bell remains icon-only and does not reintroduce hidden text.

- [ ] **Step 10: Run targeted + typecheck + full suite**

```bash
node --test tests/notification-data.test.ts tests/notification-ui.test.ts
npm run typecheck
npm test
```

Expected: PASS.

- [ ] **Step 11: Commit Task 2**

```bash
git add src/domain/notifications.ts src/data/notificationData.ts src/components/NotificationBell.tsx src/components/NotificationCenter.tsx src/App.tsx src/styles.css tests/notification-data.test.ts tests/notification-ui.test.ts
git commit -m "feat: add notification center"
```

---

### Task 3: Core Booking, Cancellation, Attendance, Completion, and No-Show Events

**Files:**
- Create: `supabase/migrations/20260914182000_notification_domain_events.sql`
- Create: `tests/notification-domain-events.test.ts`

**Interfaces:**
- Consumes the `create_user_notification` function from Task 1 with the exact signature documented there.
- Produces internal helper `notify_business_operators(p_business_id uuid, p_event_type text, p_title text, p_body text, p_action_url text, p_importance text, p_dedupe_key text, p_shift_id uuid default null, p_booking_id uuid default null, p_push_expires_at timestamptz default null)` for owner/manager fanout.
- Produces internal helpers `notify_booking_reconfirm_due(p_booking_id uuid)` and `notify_shift_start_soon(p_booking_id uuid)` reused by Task 7 scheduler.
- Replaces latest current definitions without removing authorization/analytics/reliability behavior. Copy anchors before editing: `book_shift` from `20260909103000_phone_verification_gate.sql`; `cancel_worker_booking`, `cancel_business_shift`, `mark_business_no_show` from `20260909020000_worker_reliability.sql`; `confirm_booking`, `check_in_booking`, `check_out_booking` from `20260908150000_worker_attendance.sql`; `complete_business_booking` from `20260909101000_business_permissions_self_booking.sql`.

- [ ] **Step 1: Write failing static integration tests**

Create `tests/notification-domain-events.test.ts` and require all approved event keys/function integrations:

```ts
const expected = [
  ['book_shift', 'worker_booking_created'],
  ['book_shift', 'business_booking_received'],
  ['cancel_worker_booking', 'worker_booking_cancelled'],
  ['cancel_business_shift', 'business_shift_cancelled'],
  ['confirm_booking', 'worker_booking_confirmed'],
  ['check_in_booking', 'worker_checked_in'],
  ['check_out_booking', 'worker_checked_out'],
  ['complete_business_booking', 'booking_completed'],
  ['mark_business_no_show', 'worker_no_show'],
] as const
```

Also assert `notify_business_operators` filters `member_role in ('owner','manager')` and not `member`.

- [ ] **Step 2: Verify RED**

```bash
node --test tests/notification-domain-events.test.ts
```

Expected: FAIL because migration is missing.

- [ ] **Step 3: Add Business operator fanout helper**

Use a server-only helper whose contract accepts the Business id plus final notification content and loops only current owner/manager memberships:

```sql
for v_user_id in
  select bm.user_id
  from public.business_members bm
  where bm.business_id = p_business_id
    and bm.member_role in ('owner', 'manager')
loop
  perform public.create_user_notification(
    v_user_id,
    p_event_type,
    p_title,
    p_body,
    p_action_url,
    p_importance,
    p_dedupe_key,
    p_business_id,
    p_shift_id,
    p_booking_id,
    p_push_expires_at
  );
end loop;
```

Dedupe keys for Business fanout must be event-instance based and identical across operators except recipient ownership is already part of the unique key.

- [ ] **Step 4: Add shared immediate reminder helper functions**

`notify_booking_reconfirm_due(p_booking_id)` checks current booking is `booked`, shift is future, and start is within 24 hours; dedupe:

```sql
'booking:' || b.id || ':start:' || s.starts_at::text || ':reconfirm-24h'
```

`notify_shift_start_soon(p_booking_id)` checks current booking is `confirmed`, shift is future, and start is within 30 minutes; dedupe:

```sql
'booking:' || b.id || ':start:' || s.starts_at::text || ':start-30m'
```

Both create important notifications for the Worker with `/my-shifts/<shift_id>?tab=upcoming` and `p_push_expires_at = s.starts_at`.

- [ ] **Step 5: Replace each domain RPC by copying its latest current definition and adding notification calls after successful state mutation**

Use these event rules/copy anchors:

```text
book_shift
  Worker: worker_booking_created / standard
  Business owners+managers: business_booking_received / important
  Then call notify_booking_reconfirm_due(new_booking.id)

cancel_worker_booking
  Business owners+managers: worker_booking_cancelled / important

cancel_business_shift
  Each affected non-terminal Worker: business_shift_cancelled / important

confirm_booking
  Business owners+managers: worker_booking_confirmed / standard
  Then call notify_shift_start_soon(booking.id)

check_in_booking
  Business owners+managers: worker_checked_in / standard

check_out_booking
  Business owners+managers: worker_checked_out / important

complete_business_booking
  Worker: booking_completed / important

mark_business_no_show
  Worker: worker_no_show / important
```

Preserve every current guard from the latest migration that owns the function. Do not regress self-business booking protection, verified-phone gates, booking status guards, reliability fields, or analytics writes.

Use safe Vietnamese content containing only display name/title/time/business name needed by the recipient; do not include phone numbers.

- [ ] **Step 6: Run regression tests for all replaced flows**

```bash
node --test tests/notification-domain-events.test.ts tests/booking.test.ts tests/attendance.test.ts tests/cancellation.test.ts tests/business-completion.test.ts tests/reliability.test.ts tests/phone-verification-migration.test.ts
npm test
```

Expected: PASS.

- [ ] **Step 7: Commit Task 3**

```bash
git add supabase/migrations/20260914182000_notification_domain_events.sql tests/notification-domain-events.test.ts
git commit -m "feat: create core notification events"
```

---

### Task 4: PWA Baseline, Service Worker, and Push Capability Detection

**Files:**
- Create: `src/lib/pushNotifications.ts`
- Create: `public/sw.js`
- Create: `public/icons/shifthue-192.svg`
- Create: `public/icons/shifthue-512.svg`
- Create: `public/icons/shifthue-badge.svg`
- Modify: `public/manifest.webmanifest`
- Modify: `index.html`
- Modify: `src/App.tsx`
- Create: `tests/service-worker-notifications.test.ts`

**Interfaces:**
- Produces `getPushPlatformState`, `registerShiftHueServiceWorker`, `getCurrentPushSubscription`, `unsubscribeCurrentPushSubscription`, `urlBase64ToUint8Array`.
- Does not request Notification permission yet; Task 5 owns explicit subscription enablement.

- [ ] **Step 1: Write failing platform/service-worker tests**

Create `tests/service-worker-notifications.test.ts` with source/static assertions plus pure platform-state tests. Require:

```ts
assert.match(serviceWorker, /addEventListener\(['"]push['"]/)
assert.match(serviceWorker, /addEventListener\(['"]notificationclick['"]/)
assert.match(serviceWorker, /notification:\$\{notificationId\}/)
assert.match(serviceWorker, /clients\.matchAll/)
assert.match(serviceWorker, /openWindow/)
assert.match(serviceWorker, /actionUrl/)
assert.doesNotMatch(serviceWorker, /caches\.open|fetch['"]/)
```

Manifest test requires `id: "/"`, `scope: "/"`, 192/512 icon entries, and standalone display.

- [ ] **Step 2: Verify RED**

```bash
node --test tests/service-worker-notifications.test.ts
```

Expected: FAIL.

- [ ] **Step 3: Implement pure platform detection in `pushNotifications.ts`**

Expose a testable input-driven helper and a browser wrapper:

```ts
export interface PushPlatformState {
  supported: boolean
  permission: NotificationPermission | 'unsupported'
  isIos: boolean
  standalone: boolean
  needsIosInstall: boolean
}
```

Detect iOS/iPadOS using user agent/platform/touch capability, standalone using both `matchMedia('(display-mode: standalone)')` and `navigator.standalone` when present. `needsIosInstall = supported-or-potential-iOS && isIos && !standalone`; never request permission in this helper.

- [ ] **Step 4: Register root-scope service worker after app startup**

Implement:

```ts
export async function registerShiftHueServiceWorker() {
  if (!('serviceWorker' in navigator)) return null
  return navigator.serviceWorker.register('/sw.js', { scope: '/' })
}
```

Call it from app initialization as best-effort; failure must not block core UI.

- [ ] **Step 5: Implement service worker push/click behavior**

`public/sw.js` must validate `actionUrl` as an internal single-slash path before using it. Push payload shape:

```js
{
  notificationId,
  title,
  body,
  actionUrl
}
```

Show with:

```js
self.registration.showNotification(title, {
  body,
  icon: '/icons/shifthue-192.svg',
  badge: '/icons/shifthue-badge.svg',
  tag: `notification:${notificationId}`,
  data: { notificationId, actionUrl },
})
```

After showing, `clients.matchAll({ type: 'window', includeUncontrolled: true })` and `postMessage({ type: 'shifthue:notification-received' })` to open clients.

On click, focus a same-origin ShiftHuế window and navigate it to `actionUrl`; otherwise `clients.openWindow(actionUrl)`.

- [ ] **Step 6: Expand manifest and install metadata**

Set `id` and `scope` to `/`; add 192 and 512 icon resources and keep `display: "standalone"`, Vietnamese name/description/theme. Add a matching app icon link in `index.html` so iOS install smoke has a stable brand asset.

- [ ] **Step 7: Listen for service-worker refresh messages in `App.tsx`**

When authenticated and receiving `{ type: 'shifthue:notification-received' }`, refresh unread count and, if Notification Center is open, refresh first-page history. Remove listener on cleanup/session loss.

- [ ] **Step 8: Run targeted/full verification**

```bash
node --test tests/service-worker-notifications.test.ts tests/notification-ui.test.ts
npm run typecheck
npm run build
npm test
```

Expected: PASS; build emits `public/sw.js` unchanged at `/sw.js`.

- [ ] **Step 9: Commit Task 4**

```bash
git add src/lib/pushNotifications.ts public/sw.js public/icons public/manifest.webmanifest index.html src/App.tsx tests/service-worker-notifications.test.ts
git commit -m "feat: add push service worker foundation"
```

---

### Task 5: Push Subscription Persistence and Opt-In UX

**Files:**
- Create: `supabase/migrations/20260914183000_push_subscriptions.sql`
- Modify: `src/data/notificationData.ts`
- Modify: `src/lib/pushNotifications.ts`
- Create: `src/components/PushPrompt.tsx`
- Modify: `src/components/NotificationCenter.tsx`
- Modify: `src/App.tsx`
- Modify: `src/styles.css`
- Create: `tests/push-subscriptions.test.ts`
- Modify: `tests/notification-ui.test.ts`

**Interfaces:**
- Produces authenticated RPCs `register_push_subscription` and `disable_push_subscription`.
- Produces frontend `enablePushForCurrentBrowser`, `refreshGrantedPushSubscription`, `disablePushForCurrentBrowser`.
- Produces device/account snooze helpers with exactly seven-day suppression.

- [ ] **Step 1: Write failing subscription security tests**

Require `push_subscriptions` to be private and endpoint-upserted to `auth.uid()`:

```ts
assert.match(migration, /create table public\.push_subscriptions/i)
assert.match(migration, /endpoint text not null unique/i)
assert.match(migration, /revoke all on table public\.push_subscriptions from anon, authenticated/i)
assert.match(migration, /register_push_subscription/i)
assert.match(migration, /auth\.uid\(\)/i)
assert.match(migration, /disable_push_subscription/i)
```

- [ ] **Step 2: Verify RED**

```bash
node --test tests/push-subscriptions.test.ts
```

Expected: FAIL.

- [ ] **Step 3: Implement private subscription table and RPCs**

Create fields from the spec. `register_push_subscription` validates non-empty endpoint/p256dh/auth, requires auth, and upserts by endpoint:

```sql
insert into public.push_subscriptions (
  user_id, endpoint, p256dh, auth, expiration_time, last_seen_at, disabled_at, updated_at
) values (
  auth.uid(), p_endpoint, p_p256dh, p_auth, p_expiration_time, now(), null, now()
)
on conflict (endpoint) do update
set user_id = auth.uid(),
    p256dh = excluded.p256dh,
    auth = excluded.auth,
    expiration_time = excluded.expiration_time,
    last_seen_at = now(),
    disabled_at = null,
    updated_at = now();
```

`disable_push_subscription` scopes by both endpoint and `auth.uid()` and sets `disabled_at = now()`. At this task there is no `push_jobs` table yet; Task 6 replaces this RPC after outbox creation so disabling or rebinding also cancels undelivered jobs.

- [ ] **Step 4: Add subscription RPC adapters**

In `notificationData.ts`, implement the adapters with these exact RPC payloads:

```ts
export interface PushSubscriptionInput {
  endpoint: string
  p256dh: string
  auth: string
  expirationTime?: string
}

export async function registerPushSubscription(input: PushSubscriptionInput) {
  const { error } = await getSupabaseClient().rpc('register_push_subscription', {
    p_endpoint: input.endpoint,
    p_p256dh: input.p256dh,
    p_auth: input.auth,
    p_expiration_time: input.expirationTime ?? null,
  })
  if (error) throw new Error(error.message)
}

export async function disablePushSubscription(endpoint: string) {
  const { error } = await getSupabaseClient().rpc('disable_push_subscription', {
    p_endpoint: endpoint,
  })
  if (error) throw new Error(error.message)
}
```

Serialize `PushSubscription.toJSON()` and reject locally if endpoint, `keys.p256dh`, or `keys.auth` is missing.

- [ ] **Step 5: Implement explicit browser enable/refresh/disable lifecycle**

`enablePushForCurrentBrowser(publicKey)` must:

1. check platform support;
2. refuse iOS non-standalone with a typed `IOS_INSTALL_REQUIRED` result;
3. call `Notification.requestPermission()` only inside this explicit function;
4. register/get service worker;
5. `pushManager.subscribe({ userVisibleOnly: true, applicationServerKey })` if none exists;
6. register serialized subscription through the data adapter.

`refreshGrantedPushSubscription` never prompts; if permission is `granted`, get/create subscription and upsert it.

`disablePushForCurrentBrowser` best-effort disables endpoint server-side then calls `.unsubscribe()` locally even when server cleanup throws.

- [ ] **Step 6: Implement seven-day soft-prompt snooze**

Use account-scoped localStorage key `shifthue:push-prompt-snooze:<userId>` containing an ISO expiry. Exact helper contract:

```ts
export function snoozePushPrompt(userId: string, now = new Date()): void
export function isPushPromptSnoozed(userId: string, now = new Date()): boolean
```

Expiry is `now + 7 * 24h`.

- [ ] **Step 7: Add Notification Center push status/install UX**

Extend center with these product states:

```text
iOS + not standalone:
  Nhận thông báo trên iPhone
  Đưa ShiftHuế ra Màn hình chính để nhận nhắc ca kể cả khi Safari đang đóng.
  Xem cách thêm

permission default + supported:
  Bật thông báo

permission granted:
  Thông báo quan trọng đang bật

permission denied:
  Thông báo trình duyệt đang bị tắt.
  Xem cách bật lại

unsupported:
  no push CTA; in-app center remains fully usable
```

The install help copy is exactly:

`Safari → Chia sẻ → Thêm vào Màn hình chính → mở ShiftHuế từ biểu tượng vừa thêm.`

- [ ] **Step 8: Add meaningful-action soft prompt**

`PushPrompt` uses approved copy:

```text
Đừng bỏ lỡ thay đổi về ca
ShiftHuế có thể báo khi ca bị thay đổi, sắp bắt đầu hoặc bị huỷ.
Bật thông báo | Để sau
```

Trigger only after a successful Worker booking or successful Business publish on that account/device when permission is `default`, platform is eligible, and not snoozed. Do not show on login/page load.

- [ ] **Step 9: Integrate startup refresh and logout cleanup**

After authenticated session + service worker readiness, if permission is already `granted`, call `refreshGrantedPushSubscription` without prompting. In `handleSignOut`, capture current subscription and run `disablePushForCurrentBrowser()` before/alongside Supabase sign-out, swallowing cleanup errors so sign-out still succeeds.

- [ ] **Step 10: Run targeted/full verification**

```bash
node --test tests/push-subscriptions.test.ts tests/notification-ui.test.ts tests/service-worker-notifications.test.ts
npm run typecheck
npm run build
npm test
```

Expected: PASS.

- [ ] **Step 11: Commit Task 5**

```bash
git add supabase/migrations/20260914183000_push_subscriptions.sql src/data/notificationData.ts src/lib/pushNotifications.ts src/components/PushPrompt.tsx src/components/NotificationCenter.tsx src/App.tsx src/styles.css tests/push-subscriptions.test.ts tests/notification-ui.test.ts
git commit -m "feat: add push opt in flow"
```

---

### Task 6: Durable Push Outbox, Dispatcher, pg_net Fast Path, and Retry Recovery

**Files:**
- Create: `supabase/migrations/20260914184000_push_dispatch.sql`
- Create: `supabase/functions/dispatch-web-push/index.ts`
- Modify: `supabase/config.toml`
- Create: `tests/push-dispatch.test.ts`

**Interfaces:**
- Extends the Task 1 `create_user_notification` function internally without changing its documented signature.
- Produces service-only RPC `claim_due_push_jobs(p_limit integer default 50)`.
- Produces service-only RPC `record_push_job_result(p_job_id uuid, p_outcome text, p_error text default null)` with outcomes `sent`, `gone`, `transient`, `permanent`.
- Edge Function endpoint: `dispatch-web-push`, POST only, protected by `x-push-dispatch-secret`.

- [ ] **Step 1: Write failing outbox/dispatcher tests**

Require schema, per-device uniqueness, active-only fanout, SKIP LOCKED claim, status handling, secrets, and no VAPID private key in frontend:

```ts
assert.match(migration, /create table public\.push_jobs/i)
assert.match(migration, /unique\s*\(notification_id,\s*subscription_id\)/i)
assert.match(migration, /for update skip locked/i)
assert.match(migration, /disabled_at is null/i)
assert.match(edge, /Deno\.env\.get\(['"]VAPID_PRIVATE_KEY['"]\)/)
assert.match(edge, /Deno\.env\.get\(['"]PUSH_DISPATCH_SECRET['"]\)/)
assert.match(edge, /web-push/)
```

- [ ] **Step 2: Verify RED**

```bash
node --test tests/push-dispatch.test.ts
```

Expected: FAIL.

- [ ] **Step 3: Create `push_jobs` and extend notification creation atomically**

Create spec fields/status constraint/index. Replace `create_user_notification` with the exact Task 1 signature and detect whether the notification insert was new. Only for a newly inserted `important` notification:

```sql
insert into public.push_jobs (notification_id, subscription_id, expires_at)
select v_id, ps.id, coalesce(p_push_expires_at, now() + interval '24 hours')
from public.push_subscriptions ps
where ps.user_id = p_user_id
  and ps.disabled_at is null
  and (ps.expiration_time is null or ps.expiration_time > now())
on conflict (notification_id, subscription_id) do nothing;
```

A dedupe conflict on notification must create no new jobs.

- [ ] **Step 4: Harden subscription reassignment and disable behavior now that jobs exist**

Replace Task 5 `register_push_subscription` and `disable_push_subscription` without changing their public signatures. When an existing endpoint moves to a different authenticated account, lock the subscription row and cancel all `pending/retry` jobs for that subscription before updating `user_id`. When an endpoint is disabled, set `disabled_at` and cancel all of its `pending/retry` jobs in the same transaction.

This prevents queued delivery for a previous account from surviving an endpoint rebind or logout.

- [ ] **Step 5: Implement retry-safe claiming without adding a non-spec status**

`claim_due_push_jobs` must use `FOR UPDATE SKIP LOCKED`, increment `attempt_count`, and lease each claimed row by moving `next_attempt_at` two minutes into the future while leaving it in `retry`. Return job + notification + subscription delivery fields in one server-only RPC. This prevents a second dispatcher invocation from immediately reclaiming the same job after the database transaction releases locks.

Core claim pattern:

```sql
with due as (
  select pj.id
  from public.push_jobs pj
  where pj.status in ('pending', 'retry')
    and pj.next_attempt_at <= now()
    and pj.expires_at > now()
  order by pj.next_attempt_at, pj.created_at
  for update skip locked
  limit greatest(1, least(coalesce(p_limit, 50), 100))
), claimed as (
  update public.push_jobs pj
  set status = 'retry',
      attempt_count = pj.attempt_count + 1,
      next_attempt_at = now() + interval '2 minutes',
      updated_at = now()
  from due
  where pj.id = due.id
  returning pj.*
)
select
  c.id as job_id,
  c.notification_id,
  c.subscription_id,
  c.attempt_count,
  c.expires_at,
  n.title,
  n.body,
  n.action_url,
  ps.endpoint,
  ps.p256dh,
  ps.auth
from claimed c
join public.notifications n on n.id = c.notification_id
join public.push_subscriptions ps on ps.id = c.subscription_id
where ps.disabled_at is null
  and (ps.expiration_time is null or ps.expiration_time > now());
```

Before claiming, mark expired pending/retry jobs `cancelled`. Also cancel jobs whose joined subscription is disabled or expired, and only claim jobs backed by a currently active subscription.

- [ ] **Step 6: Implement server-side result recording and backoff**

`record_push_job_result` verifies job existence and applies:

```text
sent      -> status=sent, sent_at=now(), last_error=null
gone      -> status=cancelled, disable subscription, cancel all other pending/retry jobs for that subscription, last_error=safe truncated error
transient -> retry at +1m for attempt 1, +5m for attempt 2, +15m for attempt 3, +60m thereafter, unless expires_at <= next retry then cancelled
permanent -> status=failed
```

Cap stored error text (for example first 500 chars) and keep RPC service-only.

- [ ] **Step 7: Implement SQL-managed pg_net fast path and one-minute recovery**

Create an AFTER INSERT trigger on `push_jobs`. Its trigger function checks Vault for `push_dispatch_secret`; if unavailable (normal local dev before configuration), return without external call. When configured, `net.http_post` POSTs `{}` to:

`https://svzywsimibnedhamyhaq.supabase.co/functions/v1/dispatch-web-push`

with `Content-Type: application/json` and `x-push-dispatch-secret` from Vault.

Create cron job `dispatch-pending-web-push` at `* * * * *` that performs the same guarded pg_net POST. Unschedule an existing job with the same name before scheduling to keep migration replay deterministic.

- [ ] **Step 8: Implement `dispatch-web-push` Edge Function**

Use:

```ts
import { createClient } from 'npm:@supabase/supabase-js@2'
import webpush from 'npm:web-push@3.6.7'
```

Validate POST + `x-push-dispatch-secret`, require `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`. Configure VAPID once per invocation. Claim at most 50 jobs.

For each claimed row construct only:

```ts
const payload = JSON.stringify({
  notificationId: row.notification_id,
  title: row.title,
  body: row.body,
  actionUrl: row.action_url,
})
```

Send to `{ endpoint, keys: { p256dh, auth } }`. Map `404/410 -> gone`, `429` or `>=500 -> transient`, other failures -> `permanent`, success -> `sent`. Record each through `record_push_job_result`; never expose endpoint/key/error details in HTTP response.

- [ ] **Step 9: Make function auth reproducible**

In `supabase/config.toml` add:

```toml
[functions.dispatch-web-push]
verify_jwt = false
```

Custom secret remains mandatory, so disabling JWT verification does not make the function public in practice.

- [ ] **Step 10: Run targeted/full verification**

```bash
node --test tests/push-dispatch.test.ts
npm test
```

If local Supabase is running, also run:

```bash
supabase functions serve dispatch-web-push --env-file supabase/.env.local
```

and verify an unauthenticated/missing-secret POST returns 401 before attempting any delivery.

- [ ] **Step 11: Commit Task 6**

```bash
git add supabase/migrations/20260914184000_push_dispatch.sql supabase/functions/dispatch-web-push/index.ts supabase/config.toml tests/push-dispatch.test.ts
git commit -m "feat: add durable web push dispatch"
```

---

### Task 7: Idempotent 24-Hour and 30-Minute Reminder Scheduler

**Files:**
- Create: `supabase/migrations/20260914185000_notification_reminders.sql`
- Create: `tests/notification-reminders.test.ts`

**Interfaces:**
- Consumes Task 3 helpers `notify_booking_reconfirm_due` and `notify_shift_start_soon`.
- Produces cron job `create-shift-notification-reminders` at `*/5 * * * *`.

- [ ] **Step 1: Write failing reminder tests**

Assert exact cadence, statuses, windows, schedule-version dedupe, and helper reuse:

```ts
assert.match(migration, /'\*\/5 \* \* \* \*'/)
assert.match(migration, /status\s*=\s*'booked'/i)
assert.match(migration, /interval '24 hours'/i)
assert.match(migration, /status\s*=\s*'confirmed'/i)
assert.match(migration, /interval '30 minutes'/i)
assert.match(migration, /notify_booking_reconfirm_due/i)
assert.match(migration, /notify_shift_start_soon/i)
```

Also test Task 3 helper source contains `s.starts_at::text` in dedupe construction.

- [ ] **Step 2: Verify RED**

```bash
node --test tests/notification-reminders.test.ts
```

Expected: FAIL.

- [ ] **Step 3: Implement one scheduler function with two scans**

Create server-only `enqueue_due_shift_notifications()` that loops ids only:

```sql
for v_booking_id in
  select sb.id
  from public.shift_bookings sb
  join public.shifts s on s.id = sb.shift_id
  where sb.status = 'booked'
    and s.starts_at > now()
    and s.starts_at <= now() + interval '24 hours'
loop
  perform public.notify_booking_reconfirm_due(v_booking_id);
end loop;

for v_booking_id in
  select sb.id
  from public.shift_bookings sb
  join public.shifts s on s.id = sb.shift_id
  where sb.status = 'confirmed'
    and s.starts_at > now()
    and s.starts_at <= now() + interval '30 minutes'
loop
  perform public.notify_shift_start_soon(v_booking_id);
end loop;
```

Eligibility is rechecked inside each helper, and notification uniqueness makes repeated runs safe.

- [ ] **Step 4: Schedule exact 5-minute cron**

Unschedule existing `create-shift-notification-reminders`, then schedule:

```sql
select public.enqueue_due_shift_notifications();
```

at `*/5 * * * *`.

- [ ] **Step 5: Run regression suite**

```bash
node --test tests/notification-reminders.test.ts tests/notification-domain-events.test.ts tests/attendance.test.ts
npm test
```

Expected: PASS.

- [ ] **Step 6: Commit Task 7**

```bash
git add supabase/migrations/20260914185000_notification_reminders.sql tests/notification-reminders.test.ts
git commit -m "feat: schedule shift reminders"
```

---

### Task 8: Material Shift-Change Notifications

**Files:**
- Create: `supabase/migrations/20260914190000_notification_material_shift_changes.sql`
- Create: `tests/notification-material-shifts.test.ts`

**Interfaces:**
- Replaces `save_business_shift` by copying its latest definition from `supabase/migrations/20260909090000_beta_analytics.sql`, preserving current validation, permissions, analytics, publish semantics, and draft editing.
- Produces one `shift_materially_changed` important notification per affected active Worker per actual material save.

- [ ] **Step 1: Write failing material-change tests**

Require comparison of exactly `starts_at`, `ends_at`, `address`, `pay_amount_vnd`; require exclusion of terminal/cancelled bookings; require one event key and Worker deep link.

```ts
for (const field of ['starts_at', 'ends_at', 'address', 'pay_amount_vnd']) {
  assert.match(migration, new RegExp(field))
}
assert.match(migration, /shift_materially_changed/)
assert.match(migration, /status\s+not in\s*\(\s*'cancelled'\s*,\s*'completed'\s*,\s*'no_show'/i)
```

- [ ] **Step 2: Verify RED**

```bash
node --test tests/notification-material-shifts.test.ts
```

Expected: FAIL.

- [ ] **Step 3: Replace `save_business_shift` from its latest definition and capture prior row before update**

For edit mode (`p_shift_id is not null`), load the current shift into `v_existing`. After all existing validation and mutation semantics, calculate:

```sql
v_material_changed :=
  v_existing.starts_at is distinct from v_updated.starts_at
  or v_existing.ends_at is distinct from v_updated.ends_at
  or v_existing.address is distinct from v_updated.address
  or v_existing.pay_amount_vnd is distinct from v_updated.pay_amount_vnd;
```

Only notify when the existing/current shift is/was publicly published rather than a pure draft edit, remains future, and active affected bookings exist.

- [ ] **Step 4: Fan out one notification per affected Worker**

Affected booking statuses are those where the Worker is still expected to attend; explicitly exclude `cancelled`, `completed`, and `no_show`. Use one summarized notification, not one per changed field.

Dedupe actual change instances using the updated row timestamp:

```sql
'shift:' || v_updated.id || ':material:' || v_updated.updated_at::text
```

This allows A→B→A changes to notify twice while a client retry that produces no new material change produces none.

Deep link: `/my-shifts/<shift_id>?tab=upcoming`. Push expires no later than the current shift start for schedule/pay/address relevance.

- [ ] **Step 5: Prove non-material edits do not notify**

Tests must assert title/description/requirements/benefits are not part of `v_material_changed`.

- [ ] **Step 6: Run editor/domain regression suite**

```bash
node --test tests/notification-material-shifts.test.ts tests/business-shift-form.test.ts tests/business-shift-schedule.test.ts tests/business-draft-publish-ui.test.ts
npm test
```

Expected: PASS.

- [ ] **Step 7: Commit Task 8**

```bash
git add supabase/migrations/20260914190000_notification_material_shift_changes.sql tests/notification-material-shifts.test.ts
git commit -m "feat: notify material shift changes"
```

---

### Task 9: Business Verification Notifications

**Files:**
- Create: `supabase/migrations/20260914191000_notification_verification_events.sql`
- Create: `tests/notification-verification-events.test.ts`

**Interfaces:**
- Replaces current Admin verification mutation RPCs by copying the latest definitions from `supabase/migrations/20260909107000_admin_business_verification_mutations.sql` for request info, reject, verify/reverify, under-review, and revoke while preserving AAL2/admin/self-verification safeguards.
- Recipients are current Business `owner` users only, not managers/members.

- [ ] **Step 1: Write failing verification-event tests**

Require mapping:

```text
request_business_verification_info -> verification_info_requested
reject_business_verification -> verification_rejected
verify_business_verification -> verification_verified
put_business_verification_under_review -> verification_under_review
revoke_business_verification -> verification_revoked
```

Assert owner-only membership and absence of raw evidence/note text in notification body generation.

- [ ] **Step 2: Verify RED**

```bash
node --test tests/notification-verification-events.test.ts
```

Expected: FAIL.

- [ ] **Step 3: Add an internal owner notification helper**

Resolve recipients from:

```sql
select bm.user_id
from public.business_members bm
where bm.business_id = p_business_id
  and bm.member_role = 'owner';
```

Use `/business/<business_id>/verification?tab=active` for all verification action URLs and safe fixed copy such as:

```text
verification_info_requested: Hồ sơ cần bổ sung thông tin
verification_rejected: Hồ sơ xác minh chưa được chấp nhận
verification_verified: Nơi làm việc đã được xác minh
verification_under_review: Nơi làm việc đang được kiểm tra lại
verification_revoked: Xác minh nơi làm việc không còn hiệu lực
```

Do not copy admin notes, flags, evidence names, storage paths, or contact data into title/body.

- [ ] **Step 4: Replace Admin mutation RPCs by copying latest bodies and adding notification calls after successful state updates**

Preserve `require_verification_admin_aal2()`, hard-gate checks, self-verification denial, case events, evidence retention behavior, and Business `is_verified` synchronization.

Use important notifications and a longer bounded push expiry such as `now() + interval '7 days'`.

- [ ] **Step 5: Run verification regression suite**

```bash
node --test tests/notification-verification-events.test.ts tests/admin-verification-mutations.test.ts tests/admin-verification-migration.test.ts tests/admin-verification-volatility.test.ts tests/business-verification-owner-rpc.test.ts
npm test
```

Expected: PASS.

- [ ] **Step 6: Commit Task 9**

```bash
git add supabase/migrations/20260914191000_notification_verification_events.sql tests/notification-verification-events.test.ts
git commit -m "feat: notify business verification changes"
```

---

### Task 10: Local End-to-End Notification Smoke Harness

**Files:**
- Create: `supabase/fixtures/notification-smoke.sql`
- Create: `scripts/smoke-notifications.mjs`
- Modify: `package.json`
- Create: `tests/notification-local-smoke.test.ts`

**Interfaces:**
- Produces `npm run qa:notifications` that can execute only against loopback local Supabase and leaves production untouched.
- Exercises DB notification semantics without requiring live Web Push network delivery.

- [ ] **Step 1: Write failing safety tests for the runner**

Model safety after `scripts/seed-ui-audit.mjs`. Require:

```ts
assert.match(runner, /QA_LOCAL_ONLY/)
assert.match(runner, /127\.0\.0\.1|localhost/)
assert.doesNotMatch(runner, /--linked/)
assert.match(runner, /notification-smoke\.sql/)
```

Require package script `qa:notifications` points only to this local runner.

- [ ] **Step 2: Verify RED**

```bash
node --test tests/notification-local-smoke.test.ts
```

Expected: FAIL.

- [ ] **Step 3: Implement local-only runner**

Reuse exact safety architecture from `seed-ui-audit.mjs`:

1. `supabase status -o json`;
2. parse API/DB URLs;
3. reject any non-loopback hostname with `QA_LOCAL_ONLY`;
4. resolve only Docker DB container labelled `com.supabase.cli.project=shifthue`;
5. pipe the dedicated SQL fixture through `psql -v ON_ERROR_STOP=1`;
6. never accept `--linked`, remote DB URL, or service-role endpoint parameters.

- [ ] **Step 4: Implement transactional SQL smoke fixture**

The fixture begins a transaction, creates deterministic local-only personas/domain data, sets JWT request claims as needed to call authenticated RPCs, and asserts with `raise exception` on mismatch. It must prove:

```text
Worker booking:
  Worker gets worker_booking_created once
  Business owner/manager gets business_booking_received once
  legacy member gets none

Worker cancellation:
  Business operators get worker_booking_cancelled

Material edit:
  affected active Worker gets exactly one shift_materially_changed
  description-only edit creates none

Reminder functions:
  repeated invocation creates one reconfirm notification per current starts_at
  confirmed booking creates one 30m notification
  cancelled/terminal booking creates none

Read semantics:
  unread count decreases only for the current user's mark-read call
  cross-user mark-read does not update another user's row

Subscription registration:
  endpoint is bound to current auth.uid()
  another authenticated registration of the same endpoint rebinds it

Important vs standard:
  important row creates active-subscription job
  standard row creates no job
```

Finish with `rollback;` so the smoke leaves no fixture state.

- [ ] **Step 5: Add package script**

```json
"qa:notifications": "node scripts/smoke-notifications.mjs"
```

- [ ] **Step 6: Run local integration smoke**

With local Supabase running:

```bash
npm run qa:notifications
```

Expected final line: `ShiftHuế notification smoke passed on local Supabase.`

Then:

```bash
npm test
npm run typecheck
npm run build
```

Expected: all green.

- [ ] **Step 7: Commit Task 10**

```bash
git add supabase/fixtures/notification-smoke.sql scripts/smoke-notifications.mjs package.json tests/notification-local-smoke.test.ts
git commit -m "test: add notification local smoke"
```

---

### Task 11: Controlled Deployment, VAPID Configuration, and Production Smoke

**Files:**
- Modify only if smoke reveals a code defect: files from Tasks 1–10.
- No fixture SQL may target production.

**Interfaces:**
- Consumes complete Notification MVP implementation.
- Produces verified production environment with migrations, Edge Function, Vault/Edge secrets, and browser subscriptions.

- [ ] **Step 1: Run the complete pre-deploy gate**

```bash
npm test
npm run typecheck
npm run build
npm run qa:notifications
git status --short
git diff --check
```

Expected: all automated checks pass; worktree contains only intentional changes/commits.

- [ ] **Step 2: Generate one VAPID key pair outside frontend source**

Use a one-shot pinned CLI matching the Edge Function package:

```bash
npx --yes web-push@3.6.7 generate-vapid-keys --json
```

Do not commit the private key or paste it into tracked files. Public key becomes `VITE_WEB_PUSH_PUBLIC_KEY`; private key becomes Edge Function secret `VAPID_PRIVATE_KEY`.

Before setting `VAPID_SUBJECT`, inspect the actual production HTTPS origin/contact already used by ShiftHuế deployment and use that real origin or an owned `mailto:` contact. Do not invent a domain/contact in code.

- [ ] **Step 3: Configure private dispatcher secrets**

Generate a high-entropy dispatcher secret, set Edge Function secrets:

```text
VAPID_PUBLIC_KEY
VAPID_PRIVATE_KEY
VAPID_SUBJECT
PUSH_DISPATCH_SECRET
```

Store the same dispatcher secret in Supabase Vault as `push_dispatch_secret` for SQL webhook/cron use. Do not expose service-role or VAPID private material in Vite env.

Set production frontend environment `VITE_WEB_PUSH_PUBLIC_KEY` to the matching public VAPID key.

- [ ] **Step 4: Deploy migrations and Edge Function**

Deploy migrations through normal Supabase migration tooling, then deploy:

```bash
supabase functions deploy dispatch-web-push --no-verify-jwt
```

Do not rerun public-beta cleanup. The real Business/shift already exists.

- [ ] **Step 5: Read-only verify production schema/jobs**

Use read-only SQL only to confirm:

```sql
select to_regclass('public.notifications'),
       to_regclass('public.push_subscriptions'),
       to_regclass('public.push_jobs');

select jobname, schedule, active
from cron.job
where jobname in ('create-shift-notification-reminders', 'dispatch-pending-web-push')
order by jobname;
```

Expected schedules: reminder `*/5 * * * *`, dispatcher `* * * * *`.

- [ ] **Step 6: Desktop/Android normal-flow smoke**

Through the UI only:

1. sign in as an eligible test account;
2. open Notification Center and enable browser notifications explicitly;
3. verify one active subscription exists read-only in DB;
4. perform a normal domain action that produces an approved important event using another account/role;
5. verify notification + push job read-only in DB;
6. verify OS push appears;
7. click push and confirm it deep-links to the correct existing ShiftHuế route;
8. confirm in-app unread/read behavior remains correct.

If a smoke event would alter the first real Business/shift undesirably, create a legitimate controlled beta test shift/account through the normal UI rather than direct production SQL.

- [ ] **Step 7: iPhone/iPad Home Screen smoke**

Through Safari/PWA only:

1. open ShiftHuế in Safari while not installed;
2. verify `Xem cách thêm` guidance appears instead of permission request;
3. Add to Home Screen;
4. open ShiftHuế from the Home Screen icon;
5. explicitly enable notifications;
6. trigger an approved important event through normal UI flow;
7. with ShiftHuế not foregrounded, verify push appears;
8. tap push and verify correct deep link and existing-window focus/open behavior.

- [ ] **Step 8: Retry/gone-endpoint smoke without mutating domain state directly**

Use the browser subscription lifecycle rather than SQL domain writes: unsubscribe/remove permission/device subscription, then trigger a legitimate important event via UI. Read-only verify dispatcher marks the gone endpoint disabled/cancelled after 404/410 when the push service returns that outcome. If the provider does not immediately return gone, record this branch as not deterministically reproducible and rely on automated DB/Edge tests; do not fabricate production job states with SQL.

- [ ] **Step 9: Final regression and checkpoint commit only for smoke fixes**

If smoke required code fixes, rerun:

```bash
npm test
npm run typecheck
npm run build
npm run qa:notifications
git diff --check
```

Commit only verified fixes with a focused message. If no code changed during smoke, do not create an empty commit.

---

## Completion Gate

Notification MVP is complete only when all of the following are true:

- `notifications` is recipient-safe, RPC-only, idempotent, and unread state is correct.
- Bell/Notification Center works on desktop and mobile without push dependency.
- All approved booking/cancellation/attendance/completion/no-show events are server-generated with correct recipients.
- Business operator fanout excludes legacy `member` rows.
- Push subscription material is server-private and account/device lifecycle works across enable/startup/logout.
- Service worker shows privacy-safe pushes and deep-links only to same-origin ShiftHuế paths.
- Important notifications create durable per-device jobs; standard notifications do not.
- Edge Function dispatch handles success, gone endpoints, transient retries, permanent failure, and expiry without rolling back domain state.
- 24-hour and 30-minute reminders are idempotent, status-aware, and `starts_at`-versioned.
- Material time/address/pay changes notify active Workers exactly once per actual change; non-material edits do not push.
- Verification request/reject/verified/under-review/revoked events notify Owners without leaking admin evidence/notes.
- Local smoke is strictly loopback-only and passes.
- Desktop/Android production push/deep-link smoke passes.
- iPhone/iPad Add-to-Home-Screen + push/deep-link smoke passes.
- `npm test`, `npm run typecheck`, `npm run build`, and `git diff --check` are green at the final checkpoint.
