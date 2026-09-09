# Reviews & Reports Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add two-sided post-completion reviews and private issue reports for ShiftHuế worker-shifts without public ratings, numeric reputation scores, or automatic penalties.

**Architecture:** A focused `trust` domain module owns eligibility, option sets, validation, and Vietnamese labels. Supabase owns authorization, target derivation, review upsert, and report uniqueness through RPCs; React consumes enriched booking/roster reads and opens shared review/report modals. Existing worker and business read mappers remain the source of UI state, while a new `trustData.ts` owns write RPCs and error mapping.

**Tech Stack:** React 19.2.8, TypeScript 7.0.2, Vite 8.2.2, Supabase Postgres/Auth/RLS/RPC, Node built-in test runner.

**Spec:** `docs/superpowers/specs/2026-09-09-reviews-and-reports-design.md`

## Global Constraints

- Reviews use `good | okay | problem`; no stars or aggregate numeric score.
- Reviews/reports exist only for `completed` bookings.
- Worker reviews/reports the business; business `owner/manager` reviews/reports the worker.
- Client supplies only `actorSide: 'worker' | 'business'` to disambiguate legitimate dual-role accounts; server validates that side and derives target side. Client never supplies arbitrary target IDs/type.
- Worker review tags: `accurate_description`, `paid_as_agreed`, `easy_to_work_with`, `work_changed`, `payment_delayed`.
- Business review tags: `on_time`, `good_work`, `proactive`, `late`, `needed_guidance`.
- Worker report categories: `unpaid`, `work_mismatch`, `safety`, `behavior`, `other`.
- Business report categories: `behavior`, `agreement_breach`, `damage`, `other`.
- `other` requires non-empty details.
- One review per `(booking_id, reviewer_id, target_type)`, editable during beta.
- One report per `(booking_id, reporter_id, target_type)`, append-once during beta.
- Reports are private and must not alter reliability, payout, booking state, or account access.
- No public review display, admin moderation UI, appeal flow, notifications, or cross-side review visibility in this slice.

---

## File Structure

### Create
- `src/domain/trust.ts` — review/report enums, side-specific option sets, eligibility helpers, validation, display labels.
- `src/data/trustData.ts` — `saveBookingReview()`, `createBookingReport()`, and trust-specific error copy.
- `src/components/ReviewModal.tsx` — shared worker/business review create/edit modal.
- `src/components/ReportModal.tsx` — shared worker/business private-report modal.
- `tests/trust.test.ts` — domain eligibility/validation/edit-state coverage.
- `tests/trust-data.test.ts` — trust write error-copy coverage.
- `supabase/migrations/20260909070000_reviews_reports.sql` — tables, RLS/grants, RPCs, enriched read contracts.

### Modify
- `src/domain/models.ts` — add review/report read-state types attached to `ShiftBooking`.
- `src/data/supabaseData.ts:24-109` — preserve worker-authored review + report-exists fields from `get_my_bookings()`.
- `src/data/businessData.ts:39-163` — preserve business-authored review + report-exists fields from roster RPC.
- `src/App.tsx:120-160, 360-470, 680-850, 1070+` — trust modal state, write handlers, refresh behavior, worker trust actions.
- `src/components/BusinessRoster.tsx:8+` — completed-booking business review/report controls.
- `src/styles.css` — trust action row, sentiment/tag controls, responsive modal layout.
- `tests/supabase-data.test.ts` — worker read-state mapping.
- `tests/business-data.test.ts` — business roster read-state mapping.
- `README.md` — checkpoint and migration list.

---

### Task 1: Trust Domain Contract

**Files:**
- Create: `src/domain/trust.ts`
- Modify: `src/domain/models.ts`
- Test: `tests/trust.test.ts`

**Interfaces:**
- Produces:
  - `type ReviewSentiment = 'good' | 'okay' | 'problem'`
  - `type TrustSide = 'worker' | 'business'`
  - `interface BookingReviewState { sentiment: ReviewSentiment; tags: string[]; comment?: string }`
  - `interface BookingTrustState { review?: BookingReviewState; hasReport: boolean }`
  - `getReviewOptions(side: TrustSide)`
  - `getReportOptions(side: TrustSide)`
  - `validateReviewInput({ side, bookingStatus, sentiment, tags, comment })`
  - `validateReportInput({ side, bookingStatus, category, details })`
  - `getReviewActionLabel(review?: BookingReviewState)`
- Consumed by Tasks 2–5.

- [ ] **Step 1: Write failing domain tests**

```ts
import assert from 'node:assert/strict'
import test from 'node:test'
import {
  getReviewActionLabel,
  validateReportInput,
  validateReviewInput,
} from '../src/domain/trust.ts'

test('worker can review completed booking with worker-side tags', () => {
  assert.equal(validateReviewInput({
    side: 'worker',
    bookingStatus: 'completed',
    sentiment: 'good',
    tags: ['accurate_description', 'paid_as_agreed'],
    comment: '',
  }), null)
})

test('business cannot submit worker-only review tags', () => {
  assert.equal(validateReviewInput({
    side: 'business',
    bookingStatus: 'completed',
    sentiment: 'good',
    tags: ['paid_as_agreed'],
    comment: '',
  }), 'INVALID_REVIEW_TAG')
})

test('review requires completed booking', () => {
  assert.equal(validateReviewInput({
    side: 'worker',
    bookingStatus: 'confirmed',
    sentiment: 'okay',
    tags: [],
    comment: '',
  }), 'BOOKING_NOT_COMPLETED')
})

test('other report requires details', () => {
  assert.equal(validateReportInput({
    side: 'worker',
    bookingStatus: 'completed',
    category: 'other',
    details: '   ',
  }), 'REPORT_DETAILS_REQUIRED')
})

test('existing review switches CTA to edit state', () => {
  assert.equal(getReviewActionLabel({ sentiment: 'good', tags: [] }), 'Đã đánh giá · Chỉnh sửa')
})
```

- [ ] **Step 2: Run the tests and verify RED**

Run:
```bash
npm test -- --test-name-pattern="review|report|edit state"
```
Expected: failure because `src/domain/trust.ts` does not exist.

- [ ] **Step 3: Implement the domain contract**

```ts
export type ReviewSentiment = 'good' | 'okay' | 'problem'
export type TrustSide = 'worker' | 'business'

export interface BookingReviewState {
  sentiment: ReviewSentiment
  tags: string[]
  comment?: string
}

export interface BookingTrustState {
  review?: BookingReviewState
  hasReport: boolean
}

const reviewTags = {
  worker: ['accurate_description', 'paid_as_agreed', 'easy_to_work_with', 'work_changed', 'payment_delayed'],
  business: ['on_time', 'good_work', 'proactive', 'late', 'needed_guidance'],
} as const

const reportCategories = {
  worker: ['unpaid', 'work_mismatch', 'safety', 'behavior', 'other'],
  business: ['behavior', 'agreement_breach', 'damage', 'other'],
} as const
```

Implement validation so non-completed bookings return `BOOKING_NOT_COMPLETED`, invalid sentiment/tag/category return stable string codes, and `other` with blank details returns `REPORT_DETAILS_REQUIRED`.

- [ ] **Step 4: Run domain tests and full suite**

Run:
```bash
npm test -- --test-name-pattern="review|report|edit state"
npm test
```
Expected: targeted tests PASS, existing suite remains green.

- [ ] **Step 5: Commit**

```bash
git add src/domain/trust.ts src/domain/models.ts tests/trust.test.ts
git commit -m "feat: add trust domain contract"
```

---

### Task 2: Supabase Reviews/Reports Storage and RPC Authorization

**Files:**
- Create: `supabase/migrations/20260909070000_reviews_reports.sql`
- Modify: `src/data/supabaseData.ts`
- Modify: `src/data/businessData.ts`
- Test: `tests/supabase-data.test.ts`
- Test: `tests/business-data.test.ts`

**Interfaces:**
- Produces RPCs:
  - `save_booking_review(p_booking_id uuid, p_actor_side text, p_sentiment text, p_tags text[], p_comment text) returns uuid`
  - `create_booking_report(p_booking_id uuid, p_actor_side text, p_category text, p_details text) returns uuid`
- Extends worker `get_my_bookings()` rows with:
  - `review_sentiment text`
  - `review_tags text[]`
  - `review_comment text`
  - `has_report boolean`
- Extends business roster rows with the same four fields, scoped to the current business-side reviewer.

- [ ] **Step 1: Write failing mapping tests**

Add worker mapper expectations:
```ts
const item = mapMyBookingRow({
  ...existingCompletedRow,
  review_sentiment: 'good',
  review_tags: ['paid_as_agreed'],
  review_comment: 'Thanh toán nhanh.',
  has_report: true,
})
assert.equal(item.booking.trust?.review?.sentiment, 'good')
assert.deepEqual(item.booking.trust?.review?.tags, ['paid_as_agreed'])
assert.equal(item.booking.trust?.hasReport, true)
```

Add business roster expectations:
```ts
const item = mapBusinessRosterRow({
  ...existingCompletedRosterRow,
  review_sentiment: 'okay',
  review_tags: ['on_time'],
  review_comment: null,
  has_report: false,
})
assert.equal(item.booking.trust?.review?.sentiment, 'okay')
assert.equal(item.booking.trust?.hasReport, false)
```

- [ ] **Step 2: Run mapping tests and verify RED**

Run:
```bash
npm test -- --test-name-pattern="review state|report state"
```
Expected: compile/assertion failure because read-row interfaces/mappers do not expose trust state yet.

- [ ] **Step 3: Implement migration tables and indexes**

Create `public.reviews` and `public.reports` exactly per spec. Add:
```sql
create unique index reviews_booking_reviewer_target_unique
  on public.reviews (booking_id, reviewer_id, target_type);

create unique index reports_booking_reporter_target_unique
  on public.reports (booking_id, reporter_id, target_type);
```
Enable RLS on both tables, revoke direct table privileges from `anon, authenticated`, and expose only RPC writes/read projections needed by the app.

- [ ] **Step 4: Implement `save_booking_review()`**

Server algorithm:
1. Require `auth.uid()`.
2. Lock/read booking and join shift/business.
3. Require booking status `completed`.
4. Validate `p_actor_side in ('worker','business')`.
5. If `p_actor_side = 'worker'`, require caller equals `booking.worker_id`; derive target `business` and worker-side tag allowlist.
6. If `p_actor_side = 'business'`, require `business_members.member_role in ('owner','manager')` for the booking business; derive target `worker` and business-side tag allowlist.
7. Validate sentiment and every tag.
8. Upsert on `(booking_id, reviewer_id, target_type)`, updating sentiment/tags/comment/updated_at.
9. Return review id.

Do not accept target IDs/type from client parameters.

- [ ] **Step 5: Implement `create_booking_report()`**

Use the same validated `p_actor_side` participant derivation. Validate side-specific category and require `trim(p_details) <> ''` for `other`. Insert once per `(booking_id, reporter_id, target_type)`; if that unique key already exists, raise stable `REPORT_ALREADY_SUBMITTED` instead of silently updating.

- [ ] **Step 6: Enrich read RPCs**

Recreate `get_my_bookings()` to left join only `reviews.reviewer_id = auth.uid()` and calculate `has_report` only for `reports.reporter_id = auth.uid()`.

Recreate `get_business_shift_roster()` so each row exposes only the current authenticated business member's own review/report state. Do not expose worker-authored review content to business.

- [ ] **Step 7: Update TypeScript row interfaces/mappers**

Map absent review as `undefined`, but always map `hasReport` to boolean. Attach the result to `booking.trust`.

- [ ] **Step 8: Verify migration locally against linked project before push**

Run:
```bash
supabase db push --linked --dry-run
```
Expected: only `20260909070000_reviews_reports.sql` pending.

- [ ] **Step 9: Run mapper tests/full suite**

Run:
```bash
npm test -- --test-name-pattern="review state|report state"
npm test
npm run typecheck
```
Expected: all green.

- [ ] **Step 10: Commit**

```bash
git add supabase/migrations/20260909070000_reviews_reports.sql src/data/supabaseData.ts src/data/businessData.ts tests/supabase-data.test.ts tests/business-data.test.ts
git commit -m "feat: add reviews and reports storage"
```

---

### Task 3: Trust Write Client and Error Copy

**Files:**
- Create: `src/data/trustData.ts`
- Test: `tests/trust-data.test.ts`

**Interfaces:**
- Consumes RPCs from Task 2.
- Produces:
```ts
saveBookingReview(input: {
  bookingId: string
  actorSide: TrustSide
  sentiment: ReviewSentiment
  tags: string[]
  comment?: string
}): Promise<void>

createBookingReport(input: {
  bookingId: string
  actorSide: TrustSide
  category: string
  details?: string
}): Promise<void>

getTrustErrorMessage(error: unknown): string
```

- [ ] **Step 1: Write failing error-copy tests**

```ts
assert.equal(
  getTrustErrorMessage(new Error('BOOKING_NOT_COMPLETED')),
  'Chỉ có thể đánh giá hoặc báo vấn đề sau khi ca đã hoàn thành.',
)
assert.equal(
  getTrustErrorMessage(new Error('REPORT_ALREADY_SUBMITTED')),
  'Bạn đã gửi báo cáo cho ca này rồi.',
)
assert.equal(
  getTrustErrorMessage(new Error('REPORT_DETAILS_REQUIRED')),
  'Hãy mô tả thêm vấn đề khi chọn “Khác”.',
)
assert.equal(
  getTrustErrorMessage(new Error('TRUST_ACCESS_DENIED')),
  'Bạn không có quyền đánh giá hoặc báo vấn đề cho ca này.',
)
```

- [ ] **Step 2: Run and verify RED**

Run:
```bash
npm test -- --test-name-pattern="trust error"
```
Expected: module/function missing.

- [ ] **Step 3: Implement RPC wrappers and copy**

Use `getSupabaseClient().rpc()` with booking id, validated interaction `actorSide`, and review/report input fields. Never send reviewer identity, target ID, or target type.

- [ ] **Step 4: Run tests**

```bash
npm test -- --test-name-pattern="trust error"
npm test
npm run typecheck
```
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/data/trustData.ts tests/trust-data.test.ts
git commit -m "feat: add trust write client"
```

---

### Task 4: Shared Review and Report Modals

**Files:**
- Create: `src/components/ReviewModal.tsx`
- Create: `src/components/ReportModal.tsx`
- Modify: `src/styles.css`

**Interfaces:**
- `ReviewModal` consumes `side`, booking context, optional existing review, submit/loading/error callbacks.
- `ReportModal` consumes `side`, booking context, submit/loading/error callbacks.
- Both use option sets/labels from `src/domain/trust.ts`.

- [ ] **Step 1: Implement modal state using domain option sets**

`ReviewModal` behavior:
- initialize from existing review when editing;
- sentiment required;
- tags are multi-select toggles;
- comment optional;
- preserve local fields when `errorMessage` changes;
- CTA label is `Gửi đánh giá` or `Lưu thay đổi`.

`ReportModal` behavior:
- one category required;
- details textarea optional except `other`;
- explanatory copy: `Báo cáo này chỉ được ShiftHuế dùng để kiểm tra và xử lý thủ công.`;
- preserve local fields on server error;
- CTA `Gửi báo cáo`.

- [ ] **Step 2: Add accessible modal behavior**

Match existing modal conventions:
- `role="dialog"`, `aria-modal="true"`, labelled title;
- ESC/backdrop closes only when not submitting;
- submit buttons disabled while submitting;
- mobile bottom-sheet layout at `max-width: 760px`.

- [ ] **Step 3: Add responsive styles**

Add focused classes for sentiment cards, tag chips, report categories, form textarea, and secondary trust action row. Reuse existing button/modal tokens; do not introduce a new visual system.

- [ ] **Step 4: Verify compile/build**

Run:
```bash
npm run typecheck
npm run build
```
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/components/ReviewModal.tsx src/components/ReportModal.tsx src/styles.css
git commit -m "feat: add trust feedback modals"
```

---

### Task 5: Worker and Business Trust Actions

**Files:**
- Modify: `src/App.tsx:120-160, 360-470, 680-850, 1070+`
- Modify: `src/components/BusinessRoster.tsx:8+`
- Test: `tests/trust.test.ts`

**Interfaces:**
- Consumes Tasks 1–4.
- Produces completed-booking action flow for both sides.

- [ ] **Step 1: Add pure action-state tests before UI wiring**

Extend `trust.ts` with:
```ts
getTrustActionState({ bookingStatus, trust }): {
  canReview: boolean
  reviewLabel: string
  canReport: boolean
  reportLabel: string
}
```

Tests:
```ts
assert.deepEqual(getTrustActionState({
  bookingStatus: 'completed',
  trust: { hasReport: false },
}), {
  canReview: true,
  reviewLabel: 'Đánh giá',
  canReport: true,
  reportLabel: 'Báo vấn đề',
})

assert.equal(getTrustActionState({
  bookingStatus: 'completed',
  trust: { review: { sentiment: 'good', tags: [] }, hasReport: true },
}).reportLabel, 'Đã gửi báo cáo')
```

- [ ] **Step 2: Run and verify RED, then implement helper**

Run:
```bash
npm test -- --test-name-pattern="trust action"
```
Expected: FAIL until helper exists. Implement minimal helper and rerun to PASS.

- [ ] **Step 3: Add App-level modal/mutation state**

Add separate state for active review/report target and submitting/error flags. The target object should include `side`, `bookingId`, shift title/business/worker display context, and current review when present.

Implement handlers:
```ts
async function handleSaveTrustReview(input) {
  await saveBookingReview(input)
  if (side === 'worker') await refreshMyBookings()
  else if (businessRosterShiftId) await refreshBusinessRoster(businessRosterShiftId)
}

async function handleCreateTrustReport(input) {
  await createBookingReport(input)
  if (side === 'worker') await refreshMyBookings()
  else if (businessRosterShiftId) await refreshBusinessRoster(businessRosterShiftId)
}
```
Keep modal open and preserve values on failure; close only after success.

- [ ] **Step 4: Add worker actions to `MyShiftsPage`**

For `completed` items only, render secondary trust actions beneath lifecycle info:
- no review: `Đánh giá nơi làm việc`;
- existing review: `Đã đánh giá · Chỉnh sửa`;
- no report: `Báo vấn đề`;
- existing report: static `Đã gửi báo cáo`.

Do not show controls on cancelled/no-show/in-progress bookings.

- [ ] **Step 5: Add business actions to `BusinessRoster`**

For `completed` roster items only:
- `Đánh giá worker` / `Đã đánh giá · Chỉnh sửa`;
- `Báo vấn đề` / static `Đã gửi báo cáo`.

Keep completion/no-show controls higher priority; trust controls should appear as a secondary row after terminal completion.

- [ ] **Step 6: Mount shared modals in `App.tsx`**

Use `ReviewModal` and `ReportModal` for both sides. Pass side-specific labels/context and current review state.

- [ ] **Step 7: Verify UI integration**

Run:
```bash
npm test
npm run typecheck
npm run build
```
Expected: all PASS.

- [ ] **Step 8: Commit**

```bash
git add src/App.tsx src/components/BusinessRoster.tsx src/domain/trust.ts tests/trust.test.ts
git commit -m "feat: add post-shift trust actions"
```

---

### Task 6: Remote Migration, Manual Smoke Test, Documentation, and Final Verification

**Files:**
- Modify: `README.md`

**Interfaces:**
- Consumes the completed slice from Tasks 1–5.

- [ ] **Step 1: Apply migration to linked Supabase**

Run:
```bash
supabase db push --linked
```
Expected: applies `20260909070000_reviews_reports.sql` once.

- [ ] **Step 2: Verify remote schema/migration history**

Run:
```bash
supabase db push --linked --dry-run
supabase db lint --linked --schema public --level error --fail-on error
supabase migration list --linked
```
Expected: remote up to date, no schema errors, local/remote migration versions aligned.

- [ ] **Step 3: Manual worker smoke test**

Using an existing completed booking:
1. Open `Ca của tôi`.
2. Submit `Tốt` + at least one worker-side tag.
3. Confirm CTA changes to `Đã đánh giá · Chỉnh sửa`.
4. Reopen and edit sentiment/tag/comment; verify read state refreshes.
5. Submit one worker report; verify CTA becomes `Đã gửi báo cáo` and cannot submit another.

- [ ] **Step 4: Manual business smoke test**

Using the same completed booking:
1. Open business roster.
2. Submit a business review of worker.
3. Edit the review and verify refresh.
4. Submit one report and verify submitted state.
5. Confirm worker UI does not expose business-authored review content and business UI does not expose worker-authored review content.

- [ ] **Step 5: Update README**

Set current checkpoint to **Reviews & Reports → Two-sided Trust Capture**. Add migration and implemented behaviors. Keep admin moderation/public reputation listed as future scope.

- [ ] **Step 6: Run final verification on the exact final tree**

Run:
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
- all tests PASS;
- typecheck/build exit 0;
- no whitespace errors;
- remote up to date;
- DB lint reports no schema errors.

- [ ] **Step 7: Secret guard before final commit**

Run staged diff checks ensuring `.env`, Supabase anon/service keys, tokens, and credentials are not staged or printed.

- [ ] **Step 8: Commit checkpoint**

```bash
git add README.md
git commit -m "docs: update reviews and reports checkpoint"
```

Do not push Git remote unless the user explicitly requests it.
