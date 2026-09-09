# ShiftHuế — Beta Analytics Design

Date: 2026-09-09

## Goal

Add a small first-party analytics layer that tells us whether real beta users can move from discovering a shift to completing a worker-shift, without adding an external analytics SDK or turning the product into a click-tracking system.

Analytics must support product decisions before public beta while keeping lifecycle data authoritative in the existing marketplace tables.

## Product questions

This slice should answer:

1. Are workers finding and opening shifts?
2. Do workers who inspect a shift attempt to book it?
3. How many bookings become completed worker-shifts?
4. Where do bookings fail between booking, reconfirmation, attendance, and completion?
5. How often do no-shows and late cancellations occur?
6. Are workers returning to book another shift?
7. Are businesses returning to publish another shift?
8. Are started shifts actually filled close to their intended capacity?

The primary product metric remains **completed worker-shifts**.

## Architecture

Use a hybrid first-party model:

- Supabase/Postgres remains the analytics source of truth.
- Existing lifecycle timestamps on `shift_bookings` are used for booking, reconfirmation, check-in, check-out, cancellation, and no-show metrics.
- Add exact `completed_at` on bookings because the current schema does not store when a business confirms completion.
- Add `published_at` on shifts so repeat-business and publishing cohorts do not have to infer publication time from `created_at`.
- A tiny client-event table records only behavior that marketplace state cannot infer: feed view, shift-detail view, and booking CTA click.
- No PostHog, Google Analytics, Mixpanel, Segment, or other third-party analytics SDK is introduced in this slice.
- No analytics dashboard UI is built in this slice. Aggregated server contracts are prepared for a later `/admin/analytics` screen.

## Client event contract

### Event names

Only these client events are accepted:

- `feed_viewed`
- `shift_viewed`
- `booking_cta_clicked`

Do not track scroll depth, hover, filter clicks, modal opens, review text, report details, email addresses, display names, or arbitrary UI clicks.

### Event fields

Create `analytics_events`:

- `id uuid primary key default gen_random_uuid()`
- `event_name text not null`
- `session_id uuid not null`
- `user_id uuid null references users(id) on delete set null`
- `shift_id uuid null references shifts(id) on delete set null`
- `occurred_at timestamptz not null default now()`

No generic `metadata jsonb` is needed for the beta slice. Keeping the schema narrow prevents accidental collection of unnecessary personal data.

Validation:

- `feed_viewed` requires `shift_id is null`.
- `shift_viewed` requires a valid `shift_id`.
- `booking_cta_clicked` requires a valid `shift_id`.
- `user_id` is always derived from `auth.uid()` by the server and is never accepted from the client.

## Analytics session

The browser owns a random analytics session UUID generated with `crypto.randomUUID()`.

Session behavior:

- store only the random UUID and last-activity timestamp locally;
- rotate the UUID after 30 minutes of inactivity;
- anonymous and authenticated page events can share the same session while the browser session remains active;
- the identifier has no embedded user information.

The session is used for anonymous top-of-funnel counts. User-level conversion metrics must rely on authenticated events or authoritative booking rows rather than assuming an anonymous session uniquely identifies a person.

## Event write path

Add RPC:

`track_analytics_event(p_event_name text, p_session_id uuid, p_shift_id uuid default null)`

Behavior:

1. validate event name and shift requirements;
2. derive `user_id = auth.uid()` when authenticated, otherwise store null;
3. insert one row in `analytics_events`;
4. return without exposing table access.

The RPC may be executable by both `anon` and `authenticated` because feed/detail usage exists before login. Direct table read/write privileges remain revoked.

### Best-effort requirement

Analytics must never block product behavior.

Client event calls are fire-and-forget/best-effort:

- if analytics insert fails, the feed/detail/booking UI continues normally;
- `booking_cta_clicked` failure must never stop the booking modal or booking RPC;
- analytics errors are not surfaced as user-facing product errors.

## Authoritative lifecycle timestamps

### Booking completion

Add nullable `completed_at timestamptz` to `shift_bookings`.

`complete_business_booking()` must:

- set `status = 'completed'`;
- set `completed_at = coalesce(completed_at, now())`;
- remain idempotent;
- continue incrementing `worker_profiles.completed_shifts` exactly once.

Existing completed beta rows should be backfilled with `checked_out_at` when available. This historical value is approximate; future completions use exact server time.

### Shift publication

Add nullable `published_at timestamptz` to `shifts`.

`save_business_shift()` must:

- set `published_at = coalesce(published_at, now())` the first time `p_publish = true`;
- never reset publication time when an already-published shift is edited;
- keep drafts at `published_at = null` until first publication.

Existing non-draft beta shifts should be backfilled with `created_at` as the best available historical approximation.

## Funnel definition

The beta funnel is:

`feed_viewed → shift_viewed → booking_cta_clicked → booked → confirmed → checked_in → completed`

The first three steps come from `analytics_events`.

The last four steps come from `shift_bookings` lifecycle timestamps/status:

- `booked`: `booked_at`
- `confirmed`: `confirmed_at`
- `checked_in`: `checked_in_at`
- `completed`: `completed_at`

### Funnel identity rules

Top-of-funnel session reporting may count distinct `session_id`.

User conversion reporting uses authenticated `user_id` for client events and `worker_id` for booking lifecycle rows. Anonymous views that occurred before login are not silently attributed to a user unless the event itself was authenticated. This makes the funnel conservative rather than inventing identity linkage.

A later analytics iteration may add explicit anonymous-to-auth attribution if beta data shows it is necessary.

## Beta metrics

Prepare server-side aggregate contracts for a caller-selected time window.

### Core counts

- completed worker-shifts
- published shifts
- unique workers who booked
- unique businesses that published

### Conversion

- authenticated shift viewers → workers who booked the same viewed shift
- bookings → confirmed
- bookings → checked in
- bookings → completed

For `viewer_to_booking_rate`, the numerator is the number of distinct authenticated users who both generated `shift_viewed` for a shift and later booked that same shift inside the selected window. The denominator is distinct authenticated users who generated at least one `shift_viewed` event in the window. This keeps the rate cohort-safe and prevents unrelated bookings from making conversion exceed 100%.

### Reliability

- no-show rate
- worker late-cancellation rate

Definitions:

- `no-show rate = no_show bookings / bookings whose shift start is within the selected window and reached a terminal attendance outcome (completed or no_show)`
- `late-cancellation rate = worker late cancellations / all worker cancellations in the selected window`

Keep the numerator/denominator available alongside percentages so low-volume beta data is not misleading.

### Fill rate

For shifts whose `starts_at` falls in the selected window:

`slot fill rate = non-cancelled worker bookings for those shifts / total published slots`

Statuses considered occupying/served slots after a shift starts include `booked`, `confirmed`, `checked_in`, `completed`, and `no_show`; cancelled bookings do not count.

This is a beta operational fill metric, not a reconstruction of minute-by-minute historical capacity.

### Repeat behavior

- repeat worker rate: workers with at least 2 bookings / workers with at least 1 booking in the window
- repeat business rate: businesses with at least 2 shifts first-published / businesses with at least 1 shift first-published in the window

Again, expose counts as well as rates.

## Aggregate server contracts

Add two admin-only RPCs.

### `get_beta_funnel(p_since timestamptz, p_until timestamptz)`

Returns one row per step:

- `step_name text`
- `actor_count integer`

Expected steps:

- `feed_viewed`
- `shift_viewed`
- `booking_cta_clicked`
- `booked`
- `confirmed`
- `checked_in`
- `completed`

For client steps, `actor_count` means distinct authenticated users for user funnel reporting. For lifecycle steps, count distinct workers only when the relevant booking can be matched to an authenticated `shift_viewed` event for the same worker and shift earlier in the selected window. Later lifecycle steps must belong to that matched booking cohort. This keeps funnel steps comparable and prevents later counts from exceeding earlier authenticated viewer counts.

### `get_beta_metrics(p_since timestamptz, p_until timestamptz)`

Returns one row per metric:

- `metric_name text`
- `numerator numeric`
- `denominator numeric null`
- `value numeric`

Metrics:

- `completed_worker_shifts`
- `published_shifts`
- `unique_workers_booked`
- `unique_businesses_published`
- `viewer_to_booking_rate`
- `booking_to_confirmed_rate`
- `booking_to_checkin_rate`
- `booking_to_completed_rate`
- `no_show_rate`
- `late_cancellation_rate`
- `slot_fill_rate`
- `repeat_worker_rate`
- `repeat_business_rate`

For count metrics, `value = numerator` and denominator is null.

## Analytics authorization

Raw analytics events are not exposed directly to normal clients.

- `analytics_events`: RLS enabled; direct privileges revoked from `anon` and `authenticated`.
- `track_analytics_event()`: executable by `anon` and `authenticated`.
- aggregate analytics RPCs: executable only by authenticated users whose `users.role = 'admin'`.
- business memberships do not grant analytics-wide access.

There is no public analytics endpoint in this slice.

## Client instrumentation points

### Feed

Track `feed_viewed` when the feed route becomes active and data has reached a loaded state. Do not emit repeatedly for every filter change.

### Shift detail

Track `shift_viewed` once when a detail route for a shift becomes active in the current component lifecycle.

### Booking CTA

Track `booking_cta_clicked` when a worker activates the booking CTA before the confirmation modal opens.

Do not add lifecycle client events for successful booking, confirmation, check-in, check-out, completion, cancellation, or no-show because those are already recorded authoritatively by the database.

## Error handling

- analytics client failures are swallowed after optional development logging;
- product mutations never wait for analytics success;
- aggregate RPCs reject invalid windows where `p_until <= p_since`;
- aggregate RPCs return zero counts/rates rather than divide-by-zero errors when a denominator is zero;
- admin authorization failures return a stable `ANALYTICS_ACCESS_DENIED` error.

## Testing

### Domain/client tests

- analytics session is reused inside the 30-minute activity window;
- session rotates after 30 minutes of inactivity;
- event payload never accepts user identity from callers;
- feed/detail instrumentation dedupes per active route lifecycle where intended;
- analytics failure does not throw into booking/navigation behavior.

### Data tests

- event wrapper sends only event name, session id, and optional shift id;
- no product error copy is generated for analytics failure;
- completion mapper/read contracts preserve `completed_at` if exposed where needed.

### Database checks

- anonymous caller can write only allowlisted analytics events through RPC;
- invalid event names are rejected;
- event/shift shape mismatch is rejected;
- event `user_id` is derived from auth context;
- raw table privileges remain unavailable;
- completion stores exact `completed_at` once;
- first publication stores `published_at` once;
- aggregate RPCs are admin-only;
- zero-denominator metrics return zero safely.

## Out of scope

- Analytics dashboard UI.
- Third-party analytics SDKs.
- Advertising attribution.
- UTM/campaign attribution.
- Heatmaps/session replay.
- Full anonymous-to-auth identity stitching.
- Per-click behavioral exhaust.
- Review/report content analytics.
- Automated alerts based on analytics thresholds.
- Data warehouse/export pipeline.

## Success criteria

The slice is complete when:

1. feed, shift-detail, and booking-CTA behavior is captured first-party without blocking UX;
2. booking lifecycle metrics continue to come from authoritative marketplace data;
3. exact future `completed_at` and `published_at` timestamps are available;
4. funnel and beta metric RPCs produce stable admin-only aggregate contracts;
5. no raw analytics table access is exposed to normal clients;
6. tests, typecheck, build, Supabase dry-run, and DB lint all pass;
7. no analytics dashboard UI or third-party SDK is introduced.
