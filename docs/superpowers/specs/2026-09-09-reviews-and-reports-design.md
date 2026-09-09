# ShiftHuế — Reviews & Reports Design

Date: 2026-09-09

## Goal

Add a lightweight two-sided trust layer after a completed worker-shift without introducing public star ratings, opaque reputation scores, automatic penalties, or heavy moderation workflows.

The feature should collect useful beta evidence about both workers and businesses while keeping all destructive or disciplinary decisions manual.

## Product principles

- Reviews are human-readable, not score-driven.
- Reports are private operational signals, not public reputation data.
- A review never automatically changes reliability, blocks an account, or changes payout state.
- A report never automatically changes reliability, blocks an account, or changes payout state.
- Only participants in the completed booking can review or report that transaction.
- Each participant can review the same booking once, with edits allowed during beta.
- Public reputation display is out of scope for this slice.

## Review model

Each review belongs to one completed booking and one reviewer.

### Worker reviews business

Sentiment:
- `good` → Tốt
- `okay` → Ổn
- `problem` → Có vấn đề

Suggested tags:
- `accurate_description` → Đúng mô tả
- `paid_as_agreed` → Trả công đúng
- `easy_to_work_with` → Dễ làm việc
- `work_changed` → Công việc khác mô tả
- `payment_delayed` → Thanh toán chậm

Optional comment: free text.

### Business reviews worker

Sentiment:
- `good` → Tốt
- `okay` → Ổn
- `problem` → Có vấn đề

Suggested tags:
- `on_time` → Đúng giờ
- `good_work` → Làm việc tốt
- `proactive` → Chủ động
- `late` → Đi muộn
- `needed_guidance` → Cần hướng dẫn nhiều

Optional comment: free text.

## Report model

Reports are separate from reviews. A user may submit a review, a report, both, or neither.

### Worker reports business

Categories:
- `unpaid` → Chưa được trả công
- `work_mismatch` → Công việc khác mô tả
- `safety` → An toàn
- `behavior` → Ứng xử
- `other` → Khác

### Business reports worker

Categories:
- `behavior` → Ứng xử
- `agreement_breach` → Không làm đúng thỏa thuận
- `damage` → Thiệt hại
- `other` → Khác

Details are required for `other` and optional for other categories.

Report status:
- `open`
- `resolved`
- `dismissed`

Only admin/concierge workflows may later change report status. Status management UI is out of scope for this slice.

## Data model

### `reviews`

Fields:
- `id uuid primary key`
- `booking_id uuid not null references shift_bookings(id)`
- `reviewer_id uuid not null references users(id)`
- `target_type text not null check in ('worker','business')`
- `sentiment text not null check in ('good','okay','problem')`
- `tags text[] not null default '{}'`
- `comment text`
- `created_at timestamptz not null default now()`
- `updated_at timestamptz not null default now()`

Uniqueness:
- unique `(booking_id, reviewer_id, target_type)`

This supports legitimate dual-role accounts that may participate as both a worker and an owner/manager, while still allowing only one review per side for the booking.

### `reports`

Fields:
- `id uuid primary key`
- `booking_id uuid not null references shift_bookings(id)`
- `reporter_id uuid not null references users(id)`
- `target_type text not null check in ('worker','business')`
- `category text not null`
- `details text`
- `status text not null default 'open' check in ('open','resolved','dismissed')`
- `created_at timestamptz not null default now()`
- `updated_at timestamptz not null default now()`

For beta, multiple reports by the same reporter on the same booking and target side are not needed. Enforce unique `(booking_id, reporter_id, target_type)` so legitimate dual-role accounts can still report independently from each side.

## Authorization and server contracts

All write paths must be RPC-owned and server-authorized.

### Review eligibility

A review may be created or updated only when:
- caller is authenticated;
- booking exists;
- booking status is `completed`;
- caller is either the booking worker or an `owner/manager` member of the booking's business;
- worker reviewer must target `business`;
- business reviewer must target `worker`.

Suggested RPC:
- `save_booking_review(p_booking_id, p_actor_side, p_sentiment, p_tags, p_comment)`

`p_actor_side` is only an interaction-context hint (`worker` or `business`). The server must verify that the caller actually holds that role for this booking, then derive target type itself. Client must not be allowed to choose arbitrary target IDs or target type. This explicit side is necessary for legitimate dual-role accounts. The server also validates that submitted tags belong to the allowed tag set for that reviewer side.

### Report eligibility

A report may be created only when:
- caller is authenticated;
- booking exists;
- booking status is `completed`;
- caller is either the booking worker or an `owner/manager` member of the booking's business;
- worker reporter targets `business`;
- business reporter targets `worker`;
- category belongs to the allowed category set for the caller side;
- details are non-empty for `other`.

Suggested RPC:
- `create_booking_report(p_booking_id, p_actor_side, p_category, p_details)`

As with reviews, `p_actor_side` is validated server-side and only disambiguates legitimate dual-role callers; target type is still derived by the server.

Reports are append-once for the reporter/booking pair in this beta slice. Editing or deleting reports is out of scope.

### Read contracts

Worker `get_my_bookings()` should additionally expose the current worker-authored review for each booking and whether a worker-authored report exists.

Business roster RPC should additionally expose the current business-authored review for each booking and whether a business-authored report exists.

No cross-side review content is shown in this slice. A worker does not see the business's review of them, and a business does not see the worker's review of the workplace yet.

## UX

### Worker — `Ca của tôi`

For `completed` bookings:
- show `Đánh giá nơi làm việc` when no review exists;
- show `Đã đánh giá · Chỉnh sửa` when a review exists;
- show `Báo vấn đề` unless a report already exists;
- once reported, show a quiet `Đã gửi báo cáo` state instead of another submit CTA.

Review modal:
- sentiment selector with three options: `Tốt`, `Ổn`, `Có vấn đề`;
- suggested tags as toggles;
- optional comment;
- primary action `Gửi đánh giá` or `Lưu thay đổi`.

Report modal:
- category selection;
- optional details except required for `Khác`;
- explanatory copy that the report is private and will be reviewed manually;
- destructive-looking styling is not required because this is not a punishment action, but confirmation should be explicit.

### Business — roster

For `completed` bookings:
- show `Đánh giá worker` / `Đã đánh giá · Chỉnh sửa`;
- show `Báo vấn đề` / `Đã gửi báo cáo`;
- retain existing completion/reliability information.

The review/report controls should remain secondary to the booking lifecycle state and should not visually dominate completion actions.

## Error handling

User-facing errors should distinguish:
- booking not found;
- booking not completed yet;
- access denied;
- invalid sentiment/category/tag;
- report already submitted;
- missing details for `other`;
- generic retryable failure.

If a review save fails, keep the modal open and preserve inputs.
If a report submit fails, keep the modal open and preserve inputs.

## Testing

### Domain tests

- worker completed booking can review business;
- business owner/manager can review worker;
- non-completed booking cannot be reviewed;
- review sentiment/tag validation;
- report category validation by reporter side;
- `other` requires details;
- existing review maps to edit mode;
- existing report disables another report CTA.

### Data mapping tests

- worker booking mapper preserves worker-authored review/report state;
- business roster mapper preserves business-authored review/report state;
- review/report server errors map to natural Vietnamese copy.

### Database checks

- RPCs reject unrelated users;
- RPCs derive target side server-side;
- business review/report requires `owner/manager`;
- review upsert respects one-review-per-reviewer-per-booking;
- report uniqueness prevents duplicate report submission;
- RLS/grants do not expose all reviews/reports directly to clients.

### UI checks

- completed worker booking exposes worker review/report actions;
- completed business roster item exposes business review/report actions;
- edit review pre-fills prior sentiment/tags/comment;
- report CTA becomes submitted state after success;
- responsive modal layout works on mobile.

## Out of scope

- Public review pages or public review text.
- Star ratings or aggregate numeric scores.
- Automatic reliability penalties from review sentiment.
- Automatic business or worker suspension.
- Admin moderation UI.
- Appeals or dispute workflow.
- Payment escrow or wage enforcement.
- Notifications triggered by reviews/reports.
- Cross-side visibility of submitted reviews.

## Success criteria for this slice

The slice is complete when:
1. both worker and business can review a completed worker-shift;
2. both sides can submit one private report for that booking;
3. existing reviews can be edited;
4. review/report actions are server-authorized and scoped to actual participants;
5. worker and business UI refresh immediately after a successful write;
6. tests, typecheck, build, Supabase dry-run, and DB lint all pass.
