# ShiftHuế — Notification MVP Design

Date: 2026-09-14

## Goal

Add a reliable notification system for Worker and Business users that has two coordinated delivery surfaces:

1. an in-app Notification Center that is the durable source of truth; and
2. browser Web Push for events that require timely attention.

The MVP must support desktop browsers, Android browsers, and iPhone/iPad Home Screen web apps without adding Firebase, OneSignal, native applications, chat, or a general-purpose messaging subsystem.

## Product principles

- In-app notification history is the source of truth.
- Push is a delivery channel, not a second source of truth.
- Only important, time-sensitive events may generate browser push.
- Domain actions create notifications on the server, never in trusted client code.
- Notification creation belongs in the same database transaction as the domain change that caused it.
- Push delivery is asynchronous and must never block booking, shift, attendance, or verification transactions.
- A failed push does not make the underlying notification disappear.
- Users can use ShiftHuế normally without enabling browser push.
- ShiftHuế never asks for browser notification permission immediately after login.
- Sensitive verification evidence, phone numbers, report details, and other private data never appear in push payloads.
- Existing booking and shift lifecycle states remain the source of truth; Notification MVP does not introduce parallel workflow states.

## Scope

### In scope

- Notification bell and unread badge.
- Notification Center for authenticated users.
- Mark-one-read and mark-all-read behavior.
- Canonical deep links from notifications into the existing Worker, Business, and verification routes.
- Native Web Push using Push API, service workers, and VAPID.
- Multiple browser/device subscriptions per user.
- iPhone/iPad Home Screen installation guidance before push permission.
- Desktop and Android push opt-in.
- Important event push delivery with durable retry.
- 24-hour reconfirmation reminder.
- 30-minute pre-shift reminder.
- Material shift-change notifications.
- Business verification status notifications.
- Local automated coverage and controlled production smoke testing.

### Explicitly out of scope

- Email or SMS notifications.
- Firebase Cloud Messaging.
- OneSignal or another third-party notification provider.
- Native iOS/Android applications.
- In-app chat or arbitrary user-authored messages.
- Marketing broadcasts.
- Admin-created broadcast notifications.
- Notification preference categories or per-event mute settings.
- Public review/report notifications in this phase.
- Supabase Realtime solely for unread badge updates.
- Notification delete/archive UI.
- Cross-account device management UI.

## Architecture decision

ShiftHuế will use native Web Push on top of the existing Supabase backend.

Rejected alternatives:

- **OneSignal:** fastest managed delivery, but adds another vendor, another user/subscription identity mapping, and unnecessary dependency for the current beta scale.
- **Firebase Cloud Messaging:** attractive for a future native Android stack, but adds Firebase to a product whose current auth, database, authorization, cron, and Edge Functions already live in Supabase.

Chosen architecture:

```text
Worker / Business / Admin domain action
                │
                ▼
          existing Supabase RPC
                │
                ├── writes domain state
                │
                └── creates notification in same transaction
                          │
                          ├── standard notification
                          │       └── in-app only
                          │
                          └── important notification
                                  └── creates push_jobs
                                          │
                               SQL-managed pg_net webhook
                                          │
                                          ▼
                              dispatch-web-push Edge Function
                                          │
                                          ▼
                                   Web Push / VAPID
                                          │
                              ┌───────────┴───────────┐
                              ▼                       ▼
                       iOS/iPadOS PWA         Desktop / Android
```

A recovery cron periodically retries due `push_jobs` so the webhook is a fast path rather than a single point of failure.

## Event matrix

The following matrix is the approved MVP scope.

| Event | Recipient | In-app | Push |
| --- | --- | ---: | ---: |
| Worker successfully books a shift | Worker | yes | no |
| A Worker books a Business shift | Current Business owner/manager users | yes | yes |
| Worker cancels a booking | Current Business owner/manager users | yes | yes |
| Business cancels a shift | Workers with an affected active booking | yes | yes |
| Business materially changes time, address, or pay on a booked shift | Workers with an affected active booking | yes | yes |
| Booking enters the 24-hour reconfirmation window while still `booked` | Worker | yes | yes |
| Worker confirms attendance intent | Current Business owner/manager users | yes | no |
| Confirmed booking enters the 30-minute pre-shift window | Worker | yes | yes |
| Worker checks in | Current Business owner/manager users | yes | no |
| Worker checks out and waits for Business completion | Current Business owner/manager users | yes | yes |
| Business confirms booking completion | Worker | yes | yes |
| Business marks Worker no-show | Worker | yes | yes |
| Verification requires more information | Business owner | yes | yes |
| Verification is rejected | Business owner | yes | yes |
| Business becomes verified | Business owner | yes | yes |
| Verification is put under review | Business owner | yes | yes |
| Verification is revoked | Business owner | yes | yes |
| Other low-urgency status/history updates added later | Relevant user | yes | no by default |

### Events intentionally not pushed

Worker confirmation and check-in are useful Business history but can happen many times for one shift. Pushing each of them would create unnecessary noise for Businesses with several workers.

Worker checkout is pushed because it creates a concrete next action for Business: confirm completion.

## Notification content rules

Each notification is written for the recipient and remains useful when viewed later in Notification Center.

Examples:

- Business: `Có người vừa đặt ca của bạn` — `Nguyễn A đã đặt ca Phục vụ cà phê lúc 12:30 ngày 16/09.`
- Worker: `Ca làm đã thay đổi` — `Ca Phục vụ cà phê chuyển sang 13:00–18:00.`
- Worker: `Xác nhận bạn vẫn tham gia ca` — `Ca Phục vụ cà phê bắt đầu lúc 12:30 ngày mai.`
- Owner: `Hồ sơ cần bổ sung thông tin` — `Mở ShiftHuế để xem nội dung cần bổ sung.`

Push copy is intentionally shorter than in-app copy. Push is a call to action; Notification Center is the durable history.

No push payload may include:

- phone number;
- verification evidence filename/content;
- identity document data;
- report details;
- review free text;
- internal admin notes;
- raw backend error or state codes.

## Notification Center UX

### Bell

Authenticated users get one bell button immediately before the account/avatar control in the current topbar.

Desktop:

- compact square icon button aligned with existing 40px controls;
- unread badge when unread count is greater than zero;
- badge shows exact count for 1–9 and `9+` above that.

Mobile:

- icon only;
- same unread badge behavior;
- no additional navigation label that competes for topbar width.

Unauthenticated users do not see the bell.

### Desktop presentation

Clicking the bell opens a compact popover anchored below the bell, roughly 380–420px wide.

The panel contains:

- heading `Thông báo`;
- optional `Đánh dấu tất cả đã đọc` action when unread notifications exist;
- notifications grouped by `Hôm nay` and `Trước đó`;
- a quiet push-status/enable area at the bottom when relevant.

### Mobile presentation

The same content opens as a bottom sheet with a large touch target and safe-area padding rather than as a narrow desktop-style dropdown.

### Read semantics

Opening Notification Center does **not** mark every notification as read.

A notification becomes read when the user opens that notification. The navigation action and read mutation are treated as one user action: mark read, then navigate to its canonical destination.

`Đánh dấu tất cả đã đọc` is explicit and clears the unread badge.

Unread items use a subtle background and indicator dot; read items remain visible as history.

### Empty state

Use concise copy such as:

`Chưa có thông báo mới.`

Do not add explanatory product prose when the list is empty.

## Deep links

Notifications use existing first-party canonical navigation builders rather than inventing a new route system.

Examples:

- Worker booking/shift event → `/my-shifts/<shiftId>` with the appropriate current/default tab.
- Business booking/roster event → `/business/<businessId>/shifts/<shiftId>`.
- Business verification event → `/business/<businessId>/verification`.

`action_url` must always be an internal ShiftHuế path. Server-side notification helpers reject absolute URLs or URLs outside the app route space.

If the target object becomes unavailable, existing route fallback/not-found behavior handles it safely.

## Push opt-in UX

### General rule

Do not invoke `Notification.requestPermission()` on page load, login, or an unrelated navigation event.

ShiftHuế first shows its own soft prompt after the user has completed an action that makes notifications clearly useful.

Worker example trigger:

- after the first successful booking on the current device/account.

Business example trigger:

- after first successful published shift, or after the first Worker books one of its shifts.

Soft prompt copy:

`Đừng bỏ lỡ thay đổi về ca`

`ShiftHuế có thể báo khi ca bị thay đổi, sắp bắt đầu hoặc bị huỷ.`

Actions:

- `Bật thông báo`
- `Để sau`

`Để sau` suppresses automatic soft prompts on that device for seven days. The Notification Center may still expose a quiet enable action during that period.

### Permission states

- `default`: ShiftHuế may show its soft prompt at an eligible moment.
- `granted`: ensure an active Push subscription exists and show quiet status `Thông báo quan trọng đang bật`.
- `denied`: do not call permission APIs repeatedly; show a quiet `Xem cách bật lại` help action in Notification Center.
- unsupported browser: keep the in-app Notification Center and hide useless push CTAs.

## iPhone/iPad flow

Web Push on iPhone/iPad is treated as first-class MVP behavior.

When ShiftHuế detects iOS/iPadOS and the app is not running in standalone/Home Screen mode, it does not request notification permission. Instead it offers:

`Nhận thông báo trên iPhone`

`Đưa ShiftHuế ra Màn hình chính để nhận nhắc ca kể cả khi Safari đang đóng.`

Action: `Xem cách thêm`.

The install help is intentionally short:

`Safari → Chia sẻ → Thêm vào Màn hình chính → mở ShiftHuế từ biểu tượng vừa thêm.`

The user may dismiss this guidance and keep using ShiftHuế normally.

Once opened from Home Screen/standalone mode, the normal `Bật thông báo` action becomes available.

Older/unsupported iOS versions fall back to in-app notifications only.

Standalone detection should account for both `matchMedia('(display-mode: standalone)')` and the iOS-specific standalone signal when available.

## PWA baseline

Notification MVP completes the minimum PWA foundation required for Web Push without introducing a PWA framework dependency.

Required pieces:

- existing `manifest.webmanifest` retained and expanded with `id`, `scope`, and application icons;
- appropriate 192px and 512px app icons;
- service worker registered from the app;
- service worker scope at `/`;
- service worker `push` handler;
- service worker `notificationclick` handler;
- no offline application caching requirement in this phase.

The service worker is for push delivery and notification click handling, not an offline-first rewrite.

## Data model

### `notifications`

Purpose: durable user-facing notification history.

Fields:

- `id uuid primary key default gen_random_uuid()`
- `user_id uuid not null references public.users(id) on delete cascade`
- `event_type text not null`
- `title text not null`
- `body text not null`
- `action_url text not null`
- `importance text not null default 'standard' check (importance in ('standard','important'))`
- `business_id uuid references public.businesses(id) on delete set null`
- `shift_id uuid references public.shifts(id) on delete set null`
- `booking_id uuid references public.shift_bookings(id) on delete set null`
- `dedupe_key text not null`
- `read_at timestamptz`
- `created_at timestamptz not null default now()`

Indexes/constraints:

- unique `(user_id, dedupe_key)`;
- index `(user_id, created_at desc)`;
- partial index `(user_id, created_at desc) where read_at is null`.

`action_url` is persisted so historical notification navigation does not have to reconstruct a route from mutable client state.

`business_id`, `shift_id`, and `booking_id` are nullable references for audit/debugging and recipient-safe routing context. They use `on delete set null` so deleting a related domain object does not erase the recipient's notification history. They are not exposed as authorization primitives.

### Event types

Initial event keys:

- `worker_booking_created`
- `business_booking_received`
- `worker_booking_cancelled`
- `business_shift_cancelled`
- `shift_materially_changed`
- `booking_reconfirm_due`
- `worker_booking_confirmed`
- `shift_start_soon`
- `worker_checked_in`
- `worker_checked_out`
- `booking_completed`
- `worker_no_show`
- `verification_info_requested`
- `verification_rejected`
- `verification_verified`
- `verification_under_review`
- `verification_revoked`

`event_type` remains `text` and is validated by a database check constraint covering the approved MVP keys. Adding a later event requires an explicit migration that updates that constraint; it does not use a Postgres enum.

### `push_subscriptions`

Purpose: server-private Web Push subscription material for one browser/device.

Fields:

- `id uuid primary key default gen_random_uuid()`
- `user_id uuid not null references public.users(id) on delete cascade`
- `endpoint text not null unique`
- `p256dh text not null`
- `auth text not null`
- `expiration_time timestamptz`
- `last_seen_at timestamptz not null default now()`
- `disabled_at timestamptz`
- `created_at timestamptz not null default now()`
- `updated_at timestamptz not null default now()`

A user may have several active subscriptions. One browser endpoint belongs to at most one current ShiftHuế user at a time.

When a user explicitly enables push, `register_push_subscription` reassigns an existing matching endpoint to `auth.uid()` because endpoint ownership is asserted by the browser subscription presented during that authenticated action.

### `push_jobs`

Purpose: durable per-device push-delivery outbox.

Fields:

- `id uuid primary key default gen_random_uuid()`
- `notification_id uuid not null references public.notifications(id) on delete cascade`
- `subscription_id uuid not null references public.push_subscriptions(id) on delete cascade`
- `status text not null default 'pending' check (status in ('pending','retry','sent','failed','cancelled'))`
- `attempt_count integer not null default 0`
- `next_attempt_at timestamptz not null default now()`
- `last_error text`
- `sent_at timestamptz`
- `expires_at timestamptz not null`
- `created_at timestamptz not null default now()`
- `updated_at timestamptz not null default now()`

Constraints/indexes:

- unique `(notification_id, subscription_id)`;
- due-job index on `(status, next_attempt_at)` for `pending/retry` rows.

The push payload is not stored separately. Dispatcher reads the canonical notification row and constructs a privacy-safe payload server-side.

## Database authorization

### Direct table access

Normal clients must not receive direct insert/update/delete grants on any notification table.

`push_subscriptions` and `push_jobs` are server-private; authenticated clients never select raw subscription keys or delivery errors.

`notifications` remains RPC-only so read/write semantics stay narrow and consistent with the existing ShiftHuế backend style.

### User RPC surface

Add narrow authenticated RPCs:

- `get_my_notifications(p_limit integer default 50, p_before timestamptz default null)`
- `get_my_unread_notification_count()`
- `mark_notification_read(p_notification_id uuid)`
- `mark_all_notifications_read()`
- `register_push_subscription(p_endpoint text, p_p256dh text, p_auth text, p_expiration_time timestamptz default null)`
- `disable_push_subscription(p_endpoint text)`

All user identity comes from `auth.uid()`. No RPC accepts a caller-supplied target user id.

`mark_notification_read` only updates rows owned by `auth.uid()`.

`register_push_subscription` validates required values, normalizes/upserts the endpoint, and binds it only to the authenticated user.

### Internal notification helper

Create an internal helper such as:

`create_user_notification(...)`

Inputs include recipient user id, event type, title/body, action URL, importance, related ids, dedupe key, and optional push expiry.

Behavior:

1. validate recipient and internal action URL;
2. insert notification using `(user_id, dedupe_key)` idempotency;
3. if the insert actually created a new row and importance is `important`, create one `push_jobs` row for every currently active subscription of that user;
4. return the notification id when useful to the calling domain RPC.

The helper is not executable by `anon` or normal `authenticated` clients.

### Business recipient helper

Business events notify the current active owner/manager users individually.

One event therefore creates one notification per current Business operator user, preserving independent read state and device delivery.

Legacy `member` rows are not treated as beta Business operators.

## Domain integration

Notification creation is added to the existing server RPCs rather than triggered from React after success.

### Booking

`book_shift`:

- creates `worker_booking_created` for the Worker, in-app only;
- creates `business_booking_received` for each Business owner/manager, important;
- if the booked shift already falls within the 24-hour reconfirmation window, it also creates the due reconfirmation notification using the same dedupe rule as the scheduler.

### Worker cancellation

`cancel_worker_booking`:

- after the booking cancellation update succeeds, creates `worker_booking_cancelled` for Business owner/manager users, important.

### Business cancellation

`cancel_business_shift`:

- creates `business_shift_cancelled` for every Worker with an affected active booking, important.

### Worker confirmation

`confirm_booking`:

- creates `worker_booking_confirmed` for Business owner/manager users, standard;
- if the confirmed booking is already within 30 minutes of start, it creates the due start reminder immediately using scheduler-compatible idempotency.

### Check-in/check-out

`check_in_booking`:

- creates `worker_checked_in` for Business owner/manager users, standard.

`check_out_booking`:

- creates `worker_checked_out` for Business owner/manager users, important because Business has a pending completion action.

### Completion/no-show

`complete_business_booking`:

- creates `booking_completed` for the Worker, important.

`mark_business_no_show`:

- creates `worker_no_show` for the Worker, important.

### Business verification

Existing Admin verification mutation RPCs create Owner notifications for:

- requested information;
- rejected;
- verified/reverified;
- put under review;
- revoked.

These are important notifications.

Admin-only verification notes and evidence details are never copied into push text.

## Material shift changes

`save_business_shift` already owns shift mutation and therefore owns material-change notification creation.

For an existing published future shift with affected active bookings, compare the prior row with the new row.

Push-worthy material fields:

- `starts_at`;
- `ends_at`;
- `address`;
- `pay_amount_vnd`.

If any material field changed:

- create one `shift_materially_changed` notification per affected Worker;
- mark it important;
- summarize the change rather than creating one notification per field;
- deep-link to the Worker booking detail.

Title/description/requirements/benefits-only edits create no notification in Notification MVP. A future phase may add a standard in-app event only if beta evidence shows that users need it.

An affected active booking is one whose lifecycle still represents a Worker expected to attend the future shift. Cancelled/completed/no-show bookings are excluded.

## Scheduled reminders

The existing project already uses `pg_cron`; Notification MVP reuses it.

### Scheduler cadence

Run one reminder scheduler every five minutes (`*/5 * * * *`).

It performs two idempotent scans.

### 24-hour reconfirmation

Eligible booking:

- status is `booked`;
- shift starts in the future;
- shift start is now within 24 hours.

Create `booking_reconfirm_due`, important.

Dedupe key is tied to both booking and the current scheduled start, for example:

`booking:<bookingId>:start:<startsAt>:reconfirm-24h`

Including `starts_at` is deliberate. If Business materially changes the shift time, reminders for the new schedule are not accidentally suppressed by a reminder tied to the old schedule.

### 30-minute start reminder

Eligible booking:

- status is `confirmed`;
- shift starts in the future;
- shift start is now within 30 minutes.

Create `shift_start_soon`, important.

Dedupe key similarly includes the current scheduled start:

`booking:<bookingId>:start:<startsAt>:start-30m`

### Late entry into reminder windows

A Worker may book a shift less than 24 hours before start or confirm less than 30 minutes before start.

The action RPC invokes the same reminder helper immediately. Scheduler and action path share the exact same dedupe key, so they cannot produce duplicate notifications.

### Cancelled/terminal bookings

Cancelled, completed, and no-show bookings are never eligible for scheduled reminders.

## Push dispatch

### Fast path

Insertion of a due `push_jobs` row triggers an SQL-managed asynchronous webhook using the existing `pg_net` capability.

The migration owns this behavior so deployment does not depend on a hidden dashboard-only configuration.

The webhook calls the `dispatch-web-push` Edge Function with a private request secret stored in Supabase Vault/Edge Function secrets.

### Recovery path

A cron job every minute (`* * * * *`) invokes the dispatcher for due `pending/retry` jobs.

This handles:

- transient webhook failure;
- Edge Function cold/error response;
- temporary push service failure;
- due retries.

### Claiming jobs

Dispatcher claims a bounded batch of due jobs using retry-safe locking so two concurrent invocations cannot send the same job intentionally.

Use a database claim RPC/function with `FOR UPDATE SKIP LOCKED` so concurrent dispatcher invocations do not claim the same due job.

### Retry policy

Retry backoff:

- first retry: 1 minute;
- second: 5 minutes;
- third: 15 minutes;
- later retries: 60 minutes while the event is still useful.

`expires_at` always wins over retry schedule.

Examples:

- a 30-minute start reminder expires at shift start;
- a cancellation/change notification may remain valid for a longer bounded window;
- verification status notifications can use a much longer expiry because they remain actionable.

Do not deliver an expired push even though the in-app notification remains in history.

### Push endpoint responses

- successful delivery → `sent` and `sent_at`;
- `404`/`410` endpoint gone → disable the subscription and terminate its job;
- `429`/transient `5xx` → retry if not expired;
- permanent malformed/auth error → fail job without infinite retry.

Internal provider errors are not surfaced to end users.

### Duplicate OS display protection

Use a stable notification tag derived from notification id for the browser `showNotification` call. This reduces visible duplication if a delivery outcome is ambiguous and a retry later succeeds.

## Edge Function and VAPID secrets

New Edge Function:

`dispatch-web-push`

Secrets/config:

- VAPID public key: expose to frontend as `VITE_WEB_PUSH_PUBLIC_KEY`;
- VAPID private key: Edge Function secret only;
- VAPID subject/contact identifier: Edge Function config;
- dispatcher request secret: private Edge Function/Vault secret;
- service role key remains server-only.

The private VAPID key is never stored in frontend code, service worker code, or public database rows.

The Edge Function may use a standards-compatible Web Push npm package supported by Supabase Edge Functions. Package/version selection is an implementation detail to verify against current Supabase/Deno compatibility before coding.

## Service worker behavior

### `push`

On a valid push event:

- parse privacy-safe payload;
- show title/body;
- use ShiftHuế icon/badge assets;
- attach `actionUrl` and `notificationId` to notification data;
- use stable tag `notification:<notificationId>`.

### `notificationclick`

On click:

1. close the system notification;
2. inspect existing ShiftHuế window clients;
3. if a suitable client exists, focus it and navigate it to `actionUrl`;
4. otherwise open a new ShiftHuế window at `actionUrl`.

Only same-origin internal paths are accepted.

### Open-app synchronization

When the service worker receives push and an app client is already open, it posts a lightweight message so the page refreshes unread count/list promptly.

This message is an optimization, not the source of truth.

## Frontend data flow

### Initial load

After authenticated session initialization:

- fetch unread count;
- do not fetch a large notification history until needed unless the first page is cheap enough to reuse.

### Opening the bell

- fetch first page of notifications;
- refresh unread count;
- show push capability/status area.

### Refresh behavior

Without Supabase Realtime, refresh notification state when:

- session becomes authenticated;
- Notification Center opens;
- the user completes one of the local domain actions that may generate a notification for them;
- browser/PWA window regains focus;
- a service-worker message indicates a push arrived;
- a lightweight foreground poll runs every 60 seconds while authenticated.

Polling pauses when the page is hidden where practical.

This is sufficient for the controlled beta scale and avoids a new Realtime dependency purely for badge state.

## Push subscription lifecycle

### Enable

1. verify browser capability;
2. on iOS/iPadOS, verify standalone/Home Screen mode first;
3. request permission only from explicit user action;
4. register/obtain service worker;
5. create/get Push subscription with VAPID public key;
6. send endpoint/key material through `register_push_subscription`;
7. reflect enabled state in Notification Center.

### Refresh/upsert

When permission is granted and the authenticated app starts, obtain the browser's current subscription. If one exists, call `register_push_subscription` again so the endpoint is authoritatively bound to the current `auth.uid()` and its keys/`last_seen_at` are refreshed. If permission is granted but no subscription exists, ShiftHuế may recreate it without another permission prompt and register the new endpoint.

`last_seen_at` tracks active use without becoming a behavioral analytics signal.

### Logout

Before/while signing out:

1. best-effort call `disable_push_subscription` for the current browser endpoint belonging to the outgoing account; and
2. locally call `PushSubscription.unsubscribe()` so the browser stops accepting pushes for that endpoint even if the server cleanup request fails.

Do not require successful network delivery of the server cleanup to complete sign-out.

Notification permission remains a browser-level choice. If a user later signs in on that browser and permission is still `granted`, ShiftHuế creates a fresh subscription and registers it to the current authenticated account.

### Subscription invalidation

Dispatcher deactivates gone endpoints (`404`/`410`). A later app startup with granted permission can register a new current subscription.

## Error behavior

Notification failures must not break the user-facing domain action unless notification creation itself is part of the same database transaction and fails due to an internal invariant.

Design preference:

- notification insert logic should be simple enough that it can safely remain transactional;
- external push/network work is always outside the domain transaction;
- push delivery failure is recorded internally and never rolls back a successful booking/cancellation/etc.

Frontend notification fetch/read errors use concise user-facing retry states and do not expose backend codes.

## Data retention

Notification Center fetches recent history with pagination and does not attempt to act as permanent archival storage.

For the first controlled beta, database notification rows may remain retained while usage is small. A retention policy can be added after actual beta volume is known.

`push_jobs` are operational data and may later be cleaned after a bounded retention period once sent/failed. Cleanup is not required to prove the initial Notification MVP flow.

## Security and privacy invariants

- A normal client cannot create a notification for itself or another user.
- A normal client cannot choose a notification recipient.
- A user can only read and mark their own notifications.
- Raw push endpoint/key material is not readable by normal clients.
- Push job errors and retry metadata are service-only.
- Business events resolve recipients from current server-side membership.
- Legacy `member` membership does not receive beta operator notifications.
- Worker notifications are derived from booking ownership on the server.
- Admin verification notification text excludes private evidence/internal notes.
- Push payload contains only the notification id, safe title/body, same-origin action URL, and fixed display metadata.
- VAPID private key and service role key are never exposed to the browser.
- No action URL may navigate to an arbitrary external origin.

## Testing strategy

### Domain/database tests

Cover at least:

- one domain mutation creates the expected notification exactly once;
- duplicate dedupe key does not create a second notification;
- Business operator fanout creates one row per current owner/manager and excludes legacy members;
- Worker cannot read another user's notification;
- Worker cannot mark another user's notification read;
- clients cannot directly insert notification rows;
- raw subscriptions/jobs remain inaccessible to clients;
- important notification creates jobs for active subscriptions only;
- standard notification creates no push job;
- material shift field changes notify affected Workers;
- non-material edit does not push;
- cancelled/terminal bookings do not receive reminders;
- 24-hour and 30-minute scheduler runs are idempotent;
- reminder dedupe is schedule-version aware through `starts_at`;
- immediate reminder path and cron path cannot duplicate;
- gone endpoint disables subscription;
- retry claim logic prevents concurrent double claim.

### Frontend tests

Cover at least:

- bell hidden when signed out;
- unread badge rules including `9+`;
- opening panel does not mark all read;
- opening one item marks it read and routes correctly;
- mark-all-read updates badge/list state;
- desktop popover vs mobile sheet classes/behavior;
- unsupported browser keeps in-app notifications but hides push enable action;
- permission `denied` does not request again automatically;
- iOS browser-not-standalone shows Home Screen guidance;
- iOS standalone permits explicit push enable flow;
- soft prompt only appears after an eligible meaningful action and respects `Để sau` suppression.

### Service worker tests

Static/unit coverage for:

- same-origin action URL validation;
- push payload mapping;
- stable notification tag;
- notification click focuses/navigates an existing client or opens a new one.

### Local integration smoke

Use local Supabase only for destructive/fixture-driven notification QA.

Prove:

- Worker booking → Worker in-app + Business important notification/jobs;
- cancellation fanout;
- material edit fanout;
- reminder scheduler idempotency;
- read semantics;
- subscription registration authorization.

Push network delivery may require a controlled HTTPS/dev environment rather than localhost-only fixture automation, but database state must be independently testable without live push delivery.

## Production rollout

Roll out in controlled slices rather than enabling every event at once.

Recommended order:

1. notification schema + authorization + read APIs;
2. Notification Center UI without push;
3. core booking/cancellation/completion event generation;
4. PWA/service worker + subscription UX;
5. push outbox + Edge Function + retry;
6. scheduled 24h/30m reminders;
7. material shift changes;
8. verification events;
9. desktop/Android production smoke;
10. iPhone Home Screen production smoke;
11. enable the full approved matrix.

Production smoke must use normal UI/domain flows. Do not mutate booking/shift/verification state directly with SQL merely to prove a notification.

Read-only SQL may be used to verify resulting notification, job, and subscription state.

## Success criteria

Notification MVP is complete when:

- authenticated users have a usable Notification Center with accurate unread state;
- approved domain events create recipient-correct in-app history server-side;
- important events create durable per-device push jobs;
- desktop/Android push succeeds through normal opt-in and deep-links correctly;
- iPhone/iPad Home Screen install guidance and push opt-in work without blocking app use;
- 24-hour and 30-minute reminders are idempotent and lifecycle-aware;
- material shift changes notify affected Workers without spam;
- push failures retry safely without rolling back domain state;
- private data and server secrets are not exposed;
- automated tests, local integration smoke, and controlled production smoke all pass.

## Follow-up after Notification MVP

The roadmap continues with:

1. Public Home;
2. Account MVP;
3. final Go/No-Go;
4. controlled beta.

Notification preferences, email/SMS channels, richer device management, Realtime, and notification analytics should only be added after beta evidence shows a concrete need.
