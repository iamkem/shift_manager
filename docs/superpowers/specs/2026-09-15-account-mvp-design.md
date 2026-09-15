# ShiftHuế — Account MVP Design

## Goal

Add a lightweight authenticated **Tài khoản** hub that gives a ShiftHuế user one clear place to understand their account, move into their Worker or workplace activity, see basic trust/account state, and sign out.

Account MVP must simplify navigation. It must not become a second dashboard, a full profile editor, a wallet, or a new role system.

## Product principles

1. **One account, multiple capabilities.** A user may take shifts and also own/manage one or more workplaces. Account MVP must not ask them to choose a permanent Worker/Business identity.
2. **Hub, not dashboard.** The page is a compact orientation surface with summaries and links into existing canonical flows.
3. **Use real existing state.** Reuse session, Worker profile, bookings, workplace memberships/invites, notification/push state, and existing routes where available. Do not create duplicate sources of truth.
4. **Do not invent payment truth.** ShiftHuế currently knows shift pay amounts and completion state, but it does not have a canonical payout ledger. The UI must never label completed-shift money as “đã thanh toán”.
5. **Natural Vietnamese.** Prefer short product language such as `Tài khoản`, `Ca của tôi`, `Nơi làm việc`, `Số điện thoại đã xác thực`, `Đăng xuất`. Avoid HR/SaaS/technical wording.
6. **Mobile-first and visually quiet.** The Account page should feel like the rest of ShiftHuế and stay compact on a phone.

## Entry and route

Add authenticated route:

- `/account` → Account hub.

Topbar behavior changes for authenticated users:

- the current avatar/account control opens `/account`;
- it no longer signs the user out immediately;
- the label should be `Tài khoản` where space allows;
- `Đăng xuất` moves inside the Account hub as a secondary/destructive action near the bottom.

Direct anonymous access to `/account` shows the existing concise sign-in gate. After normal authentication, the route remains `/account` and the Account hub appears.

The Account route becomes its own active topbar section so the account control has a clear selected state without altering `Ca của tôi`, `Nơi làm việc`, or `Quản trị` behavior.

## Account hub structure

Keep the initial page to four compact areas.

### 1. Identity summary

Show only account-level information that is already safe and available:

- display name when available;
- account email;
- avatar initial/fallback;
- phone trust state using concise text such as `Số điện thoại đã xác thực` or `Chưa xác thực số điện thoại`.

Do not expose the full private phone number merely to fill the page. If a masked phone value is already available from an existing safe account endpoint, it may be shown later, but it is not required for A1.

### 2. Activity shortcuts

Provide direct links to canonical product areas instead of recreating their content:

- `Ca của tôi` → `/my-shifts`;
- `Nơi làm việc` → `/business`;
- when the account is an Admin, `Quản trị` may remain in the topbar and does not need a duplicate Account card in MVP.

The hub may include small supporting counts/summaries later, but the primary interaction is navigation to the existing flows.

### 3. Work and money summary

The Account hub can summarize Worker activity from existing data:

- completed shifts;
- punctuality when a real value exists;
- a compact money figure derived only from completed shifts if that data is already loaded/fetched reliably.

If money is shown, label it as a completed-shift amount, for example `Tiền công từ ca đã hoàn thành`. Never say `Đã thanh toán`, `Số dư`, `Ví`, `Có thể rút`, or imply ShiftHuế processed payment.

A dedicated payout/payment ledger is explicitly outside Account MVP.

### 4. Account controls

Keep controls minimal:

- phone verification status and a path to the existing verification flow when verification is needed;
- notification/push status may be summarized if it can reuse existing state without adding a separate settings subsystem;
- `Đăng xuất` at the bottom of the hub.

No password-change UI, account deletion, device management, marketing preferences, or privacy center is required in this MVP.

## Data architecture

Prefer one small account-view adapter rather than adding Account-specific state throughout `App.tsx`.

The Account view can compose data already owned by the app:

- `session.user` for email and authentication identity;
- `public.users` / `worker_profiles` for display name and Worker summary;
- existing `myBookings` for completed-shift activity when appropriate;
- existing `businessMemberships` and incoming invites for workplace orientation;
- existing phone verification helper for account trust state;
- existing push/notification state for a later Account summary.

If A2 needs account profile fields that are not currently loaded elsewhere, add a narrowly scoped client read against existing RLS-protected self rows. Do not introduce a new table or duplicate account profile record.

No Supabase migration is expected for the base Account MVP unless implementation discovers a genuine missing safe read contract.

## Navigation and history behavior

- `/account` is a first-class route, not a modal overlay.
- Opening Account from the topbar uses normal navigation history.
- Back returns to the prior page.
- Account shortcuts push their canonical routes.
- Existing detail-page back behavior remains unchanged.
- Signing out follows the current cleanup behavior and returns to `/`.

## Loading and error behavior

- Do not flash the anonymous sign-in gate while auth restoration is still unresolved.
- A1 should be able to render a useful shell using session-level data while deeper Account data is not yet implemented.
- Later Account-specific fetch errors should degrade individual summaries instead of making the whole app unusable.
- Do not block navigation to `Ca của tôi` or `Nơi làm việc` merely because an Account summary read failed.

## UI direction

Use existing ShiftHuế tokens, spacing, buttons, cards, and typography. Do not create a new visual language.

Desktop:

- one narrow-to-medium content column;
- identity summary first;
- compact shortcut cards/rows;
- account controls last.

Mobile:

- single column;
- large tap targets;
- no dense statistics grid;
- account/avatar control may collapse its text label consistently with the current topbar responsive behavior.

Avoid dominant glass effects, oversized hero treatment, profile-cover imagery, social-style follower UI, and settings-app complexity.

## Copy baseline

Preferred visible labels:

- `Tài khoản`
- `Thông tin của bạn`
- `Ca của tôi`
- `Nơi làm việc`
- `Hoạt động làm ca`
- `Số điện thoại đã xác thực`
- `Chưa xác thực số điện thoại`
- `Đăng xuất`

Avoid:

- `Account Center`
- `Profile Dashboard`
- `Worker profile` / `Business profile` as user-facing primary labels
- `Ví`
- `Số dư`
- `Đã thanh toán` unless a future canonical payment system proves it
- long explanatory paragraphs.

## Implementation slices

### A1 — Account route, hub shell, and topbar entry

Deliver the first usable navigation slice:

- add `/account` to route parsing/builders/topbar section state;
- add a small `AccountHub` component that renders authenticated session identity, canonical shortcut actions, and `Đăng xuất`;
- change the authenticated account/avatar button from immediate sign-out to opening `/account`;
- add sign-in gating for anonymous `/account` without auth flash;
- add focused navigation/UI tests;
- keep all existing Worker, Business, Admin, notification, and sign-out cleanup behavior intact.

A1 intentionally does **not** add a new Account data fetch, payment summary, profile editing, or phone action UI.

### A2 — Real account/Worker summary

Add a narrowly scoped self-profile read only if needed, then show display name, completed-shift count, punctuality, and phone verification status from canonical existing data.

### A3 — Lightweight work/money and notification summary

Reuse completed booking/pay data and existing push state to add concise orientation. Money copy must describe completed-shift amounts, not payout status.

### A4 — Polish and beta regression pass

Audit Vietnamese copy, responsive layout, accessibility, account-route history, dual-role behavior, anonymous gating, and full regression suite before final Go/No-Go.

## Explicitly out of scope

- separate Worker and Business accounts;
- role switcher that changes account identity;
- public profile pages;
- avatar upload;
- full profile editor;
- password reset/change UI inside Account;
- account deletion;
- payout ledger, wallet, bank account, withdrawal, or in-app payment processing;
- transaction receipts;
- new notification preference taxonomy;
- cross-device session management;
- new analytics subsystem solely for Account MVP;
- redesign of `Ca của tôi`, `Nơi làm việc`, or Admin.

## A1 acceptance criteria

A1 is complete when all of the following are true:

1. `parseAppRoute('/account', '')` resolves to the Account route and a `buildAccountUrl()` helper returns `/account`.
2. Account is represented as its own active topbar section.
3. An authenticated user clicking the account/avatar control opens `/account` instead of signing out.
4. `/account` shows a compact Account hub with account identity from the current session, `Ca của tôi`, `Nơi làm việc`, and `Đăng xuất`.
5. `Đăng xuất` from Account reuses the existing `handleSignOut` cleanup path.
6. Anonymous `/account` shows the existing concise login gate only after auth readiness is resolved.
7. Existing topbar links, notification bell, Worker/Business/Admin routes, and sign-out cleanup remain functional.
8. Focused Account/navigation tests, full test suite, and production build pass.
