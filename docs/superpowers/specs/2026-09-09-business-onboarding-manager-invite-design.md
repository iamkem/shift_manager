# ShiftHuế — Business Onboarding + Manager Invite Design

Date: 2026-09-09

## Goal

Remove the beta-only/manual `business_members` setup by letting a normal ShiftHuế account create a workplace, become its Owner, invite Managers, and manage those Managers from inside the product.

The same ShiftHuế account may continue to act as a Worker elsewhere. Business capability is additive; it is not a separate account type.

This slice also closes the current self-booking loophole: an Owner or Manager must never be able to book a shift belonging to a business they manage.

## Product principles

1. **One account, multiple capabilities.** A user does not choose a permanent Worker or Business account type.
2. **Worker remains available by default.** A normal authenticated account can browse/book eligible shifts.
3. **Business capability is membership-based.** Creating a workplace or accepting an invite adds business capability through `business_members`.
4. **Owner and Manager are the only business roles exposed in beta.** Existing `member` remains in the database for future use but is not offered in onboarding/invite UI.
5. **Verification stays separate from onboarding.** A newly-created workplace can use its dashboard and create drafts immediately, but cannot publish until ShiftHuế verifies it.
6. **No self-dealing.** A user cannot book a shift from any business where they are Owner or Manager.
7. **Server owns authorization.** UI hiding is convenience only; every sensitive action is enforced by RPC/database checks.
8. **No automated invite email in this slice.** Invite state is stored by email and appears in-app to the matching signed-in account. Owners can communicate the invitation separately during beta.

## Account and capability model

### Identity

`auth.users` + `public.users` remain the single login identity.

A user can simultaneously have:

- a `worker_profiles` row → worker capability;
- one or more `business_members` rows → business capability for those workplaces;
- `public.users.role = 'admin'` → system-wide admin capability.

### `users.role`

The current enum contains `worker | business | admin`. This slice does **not** remove or migrate that field because doing so is not required to deliver onboarding.

New product logic must not use `users.role = 'business'` to decide whether someone can access a workplace. Business access is derived from `business_members`.

For beta:

- signup continues to create a worker-capable account;
- creating/accepting a business membership does not need to change `users.role`;
- admin authorization may continue to use `users.role = 'admin'` where already established.

A later cleanup can simplify the enum after real beta usage proves the capability model.

## Role model

Only these roles are product-visible:

### Owner

The creator of a workplace becomes Owner automatically.

Owner can:

- view business dashboard and roster;
- create/edit/publish eligible shifts;
- cancel shifts;
- confirm completed worker-shifts;
- mark no-shows;
- review/report workers;
- invite Managers;
- revoke pending Manager invites;
- remove Managers.

Owner cannot:

- book a shift from their own workplace;
- remove themselves through the Manager removal flow;
- transfer ownership in this slice.

### Manager

Manager can perform daily shift operations:

- view business dashboard and roster;
- create/edit/publish eligible shifts;
- cancel shifts;
- confirm completed worker-shifts;
- mark no-shows;
- review/report workers.

Manager cannot:

- invite another Manager;
- revoke invites;
- remove Managers;
- change Owner;
- book a shift from that workplace.

### Member

The existing schema value `member` remains reserved and hidden.

It is not:

- selectable in invite UI;
- created by new onboarding RPCs;
- part of the beta permission matrix.

Existing beta fixture rows using `member`, if any, must not receive Owner/Manager-only mutations after the permission audit in this slice.

## Permission audit

Existing business RPCs are not perfectly consistent: some check membership existence while newer ones check `owner/manager`.

This slice standardizes **daily business mutation authority** to:

`member_role in ('owner', 'manager')`

The audit covers at minimum:

- `get_business_shifts()` — readable by Owner/Manager; hidden member role is not treated as an operator;
- `get_business_shift_roster()` — readable by Owner/Manager;
- `complete_business_booking()` — Owner/Manager only;
- `save_business_shift()` — already Owner/Manager; preserve;
- `cancel_business_shift()` — already Owner/Manager; preserve;
- `mark_business_no_show()` — already Owner/Manager; preserve;
- business-side review/report RPC authorization — already Owner/Manager; preserve.

`get_my_businesses()` may still return all membership rows owned by the current user for backward compatibility, but new onboarding creates only Owner/Manager. UI business operating actions are shown only when the selected membership is Owner/Manager.

## Workplace creation

### Entry point

The **Doanh nghiệp** area must no longer dead-end when the user has no membership.

If the authenticated user belongs to no workplace, show an onboarding state with:

- `Tạo nơi làm việc`
- pending invitations for the signed-in email, when any exist.

If the user already belongs to one or more workplaces, pending invitations may still be surfaced in a secondary area so one account can join another workplace.

### Form fields

Create-workplace form:

- `Tên nơi làm việc` — required;
- `Địa chỉ` — required;
- `Tên người liên hệ` — required;
- `Số điện thoại` — required.

Beta intentionally avoids business-category/tax/license fields here. Verification is a separate concierge/admin process.

### Creation behavior

Add RPC conceptually:

`create_business(p_name text, p_address text, p_contact_name text, p_contact_phone text) returns uuid`

Server behavior:

1. require authenticated user;
2. trim and validate required fields;
3. create `businesses` row with `is_verified = false`;
4. create `business_members` row for caller with `member_role = 'owner'`;
5. perform both writes atomically;
6. return business id.

Creating a business does not change worker capability and does not remove the user from the Worker area.

### After creation

Redirect/show the new business dashboard.

The business should display a calm `Chờ xác minh` state when `is_verified = false`.

Unverified Owner/Manager can:

- view dashboard;
- invite Manager;
- create/save draft shifts.

They cannot publish a shift because the existing `BUSINESS_NOT_VERIFIED` server gate remains authoritative.

## Manager invitation model

### Table

Create `business_invites` with a narrow lifecycle:

- `id uuid primary key default gen_random_uuid()`
- `business_id uuid not null references businesses(id) on delete cascade`
- `invited_email text not null`
- `role text not null default 'manager' check (role = 'manager')`
- `status text not null default 'pending' check (status in ('pending','accepted','revoked','expired'))`
- `invited_by uuid not null references users(id) on delete cascade`
- `expires_at timestamptz not null`
- `accepted_by uuid null references users(id) on delete set null`
- `accepted_at timestamptz null`
- `revoked_at timestamptz null`
- `created_at timestamptz not null default now()`
- `updated_at timestamptz not null default now()`

Normalize `invited_email` as `lower(trim(email))` at the server boundary.

Use a partial unique index so one business cannot have multiple active pending invites for the same normalized email.

### Expiration

Invite lifetime: **7 days** from creation.

Expiration is treated authoritatively by server time.

No background job is required. Read/accept RPCs treat a pending invite with `expires_at <= now()` as expired. They may update its status to `expired` opportunistically.

### Invite Manager

Add RPC conceptually:

`invite_business_manager(p_business_id uuid, p_email text) returns uuid`

Rules:

- caller must be Owner of that business;
- email is required and normalized;
- role is always Manager; client does not submit role;
- caller cannot invite their own authenticated email;
- if the email already corresponds to an Owner/Manager membership for that business, reject;
- before duplicate checking, mark matching stale `pending` invites with `expires_at <= now()` as `expired` so an old row cannot block a new invitation;
- if an unexpired pending invite already exists, return stable duplicate error rather than creating another;
- if the invited user has only a legacy hidden `member` membership, a new Owner-issued Manager invite is allowed and acceptance upgrades that membership to `manager`;
- create invite with `expires_at = now() + interval '7 days'`.

No email is sent in this slice.

Owner-facing success copy should make beta behavior explicit, e.g.:

`Đã tạo lời mời. Người được mời sẽ thấy lời mời khi đăng nhập ShiftHuế bằng đúng email này.`

## Matching invites to signed-in users

The public `users` table does not need a new email column for this feature.

Invite matching must use the authenticated JWT email on the server, e.g. the normalized email claim from `auth.jwt()`.

Client must never submit a user id or email to claim an invitation.

This lets an invite exist before the target has created a ShiftHuế account. Once they sign up/login with the exact invited email, the pending invite becomes visible.

## Reading pending invitations

Add RPC conceptually:

`get_my_business_invites()`

Returns only active invitations whose normalized `invited_email` equals the caller's authenticated email.

Fields needed by UI:

- invite id;
- business id/name/address;
- inviter display name if appropriate;
- expires at;
- status if needed.

Expired invitations should not appear as actionable pending invites.

Normal users cannot list invitations sent to other emails.

## Accepting an invitation

Add RPC:

`accept_business_invite(p_invite_id uuid) returns uuid`

Server flow:

1. require auth;
2. lock invite row;
3. require `status = 'pending'`;
4. reject with `BUSINESS_INVITE_EXPIRED` when `expires_at <= now()`; stale pending rows are persisted as `expired` by invite-read and invite-create RPCs, because an exception inside acceptance would roll back an in-function status update;
5. compare normalized JWT email with `invited_email`;
6. reject on mismatch;
7. if caller already has `owner`, preserve Owner; if caller has legacy `member`, upgrade to `manager`; otherwise insert `manager`; an existing Manager membership makes the invite effectively already satisfied and must not create a duplicate membership;
8. mark invite `accepted`, set `accepted_by`, `accepted_at`, `updated_at`;
9. return business id.

Acceptance must be atomic.

If the same user is already Owner of the business, acceptance must not downgrade them to Manager.

## Revoking an invitation

Add RPC:

`revoke_business_invite(p_invite_id uuid) returns void`

Rules:

- Owner of the invite's business only;
- pending invite only;
- set `status = 'revoked'`, `revoked_at = now()`;
- accepted/revoked/expired invitations are terminal for this flow.

Manager cannot revoke invites.

## Manager list and removal

Owner needs a lightweight team management area on the business dashboard.

Add an **Owner-only** server read contract for the selected business, conceptually:

`get_business_team(p_business_id uuid)`

Returns Owner/Manager rows only:

- user id;
- display name;
- member role.

Return pending Manager invites through a separate **Owner-only** invite-list RPC. Keeping active membership and invitation lifecycle distinct is required for this slice.

### Remove Manager

Add RPC:

`remove_business_manager(p_business_id uuid, p_manager_user_id uuid) returns void`

Rules:

- caller must be Owner;
- target membership must exist and be `manager`;
- cannot remove Owner through this RPC;
- cannot remove caller's Owner membership;
- deletion removes only business capability for that workplace;
- worker profile/account remains untouched.

No Manager self-leave flow is required in this beta slice.

## Self-business booking protection

### Product rule

A user may be both Worker and Owner/Manager, but cannot work a marketplace shift from a business they manage.

Example:

- Owner of Mây Coffee cannot book a Mây Coffee shift;
- Manager of Mây Coffee cannot book a Mây Coffee shift;
- either user may still book eligible shifts from another business.

### Feed behavior

For an authenticated user, `get_open_shifts()` must exclude shifts whose `business_id` has a `business_members` row for `auth.uid()` with role `owner` or `manager`.

Anonymous feed remains unchanged because there is no identity to compare.

This is a UX filter, not the security boundary.

### Booking guard

`book_shift()` must independently check the shift's business before inserting a booking.

If caller is Owner/Manager of that business, raise stable error:

`SELF_BUSINESS_BOOKING_NOT_ALLOWED`

This protects against stale clients or direct RPC calls.

The client maps it to concise copy such as:

`Bạn đang quản lý nơi làm việc này nên không thể tự đặt ca.`

### Existing beta self-booking data

Do not automatically delete historical beta bookings created while testing with a dual-role account. They are existing test fixtures/history.

The new rule applies to future booking attempts. Beta fixture cleanup remains a separate pre-public-beta migration/task.

## Business dashboard UX

### No membership

Replace the current dead-end copy with actionable onboarding.

Suggested structure:

- eyebrow: `Dành cho nơi làm việc`
- title: `Tuyển người theo từng ca`
- short explanation focused on getting a workplace onto ShiftHuế;
- primary CTA: `Tạo nơi làm việc`;
- pending invite cards below when available.

Do not ask `Bạn là Worker hay Business?` during account signup.

### Has membership

Keep current business dashboard structure.

Add:

- verification state (`Đã xác minh` or `Chờ xác minh`);
- Owner-only `Quản lý` / `Đội ngũ` area;
- Manager list;
- pending invites;
- `Mời Manager` action for Owner only.

Manager sees operational dashboard but not team-management mutations.

### Pending invite card

For an invite addressed to current user:

- business name;
- address;
- `Được mời làm Quản lý`;
- expiry information in human-readable form;
- primary CTA `Chấp nhận`.

No decline action is required in the first beta slice. An ignored invite expires after 7 days; Owner can revoke it.

## Error contracts

Use stable server errors and natural Vietnamese mapping.

Workplace creation:

- `BUSINESS_FIELDS_REQUIRED`
- `AUTH_REQUIRED`

Invitation:

- `BUSINESS_OWNER_REQUIRED`
- `INVITE_EMAIL_REQUIRED`
- `INVITE_SELF_NOT_ALLOWED`
- `BUSINESS_MEMBER_ALREADY_EXISTS`
- `BUSINESS_INVITE_ALREADY_PENDING`
- `BUSINESS_INVITE_NOT_FOUND`
- `BUSINESS_INVITE_EXPIRED`
- `BUSINESS_INVITE_EMAIL_MISMATCH`
- `BUSINESS_INVITE_NOT_PENDING`

Manager removal:

- `BUSINESS_MANAGER_NOT_FOUND`
- `BUSINESS_OWNER_REQUIRED`

Self-booking:

- `SELF_BUSINESS_BOOKING_NOT_ALLOWED`

Errors from onboarding/invite should stay inside their respective forms/modals and preserve entered values when appropriate.

## Security and RLS

`business_invites` must have RLS enabled.

Normal clients should not receive direct table insert/update/delete privileges. Prefer RPC-owned writes.

Direct read can also remain revoked; invite/team read RPCs provide only scoped data needed by UI.

Security-definer RPC requirements:

- `set search_path = public`;
- derive caller identity from `auth.uid()`;
- derive invite claimant email from authenticated JWT, never client parameters;
- derive target role server-side as Manager;
- lock invite/membership rows where race-sensitive;
- do not accept arbitrary `invited_by`, `accepted_by`, member role, or owner ids from client.

## Concurrency and idempotency

- create business + Owner membership is one transaction;
- duplicate active invite prevented by unique constraint plus stable RPC error;
- accepting an invite locks it and is single-terminal transition;
- accepting must never downgrade Owner to Manager;
- revocation and acceptance race resolves through invite row lock/status check;
- manager removal is safe to retry only as an explicit not-found/error result; client refreshes team after success;
- self-book guard executes inside `book_shift()` after locking/reading target shift and before booking insert.

## Testing

### Domain/UI tests

- business onboarding form requires four fields;
- owner/manager permission helpers expose operations correctly;
- Manager never receives team-management actions;
- self-business booking error maps to worker-friendly copy;
- pending invite expiry formatting/state is non-actionable when expired if represented client-side.

### Data mapping tests

- create-business wrapper sends only business fields, no Owner id or verification flag;
- invite wrapper sends only business id + email, no role or invited-by id;
- accept wrapper sends invite id only;
- manager removal wrapper sends business id + manager user id;
- team/invite rows map into narrow UI models.

### Database contract checks

- create business creates exactly one Owner membership for caller and leaves `is_verified = false`;
- creating business does not remove worker profile/capability;
- Manager invitation is Owner-only;
- Manager cannot invite/revoke/remove another Manager;
- invite email is normalized;
- invite expires after seven days by server time;
- signed-in email mismatch cannot accept invite;
- accepted invite creates Manager membership atomically;
- Owner is never downgraded by accepting an invite;
- raw invite table is unavailable to normal client roles;
- self-managed business shifts are hidden from authenticated feed;
- direct `book_shift()` self-business attempt fails with `SELF_BUSINESS_BOOKING_NOT_ALLOWED`;
- same dual-role user can still book another business's shift;
- all audited business mutation RPCs require Owner/Manager rather than any membership row.

### Regression checks

Existing validated lifecycle must remain intact:

`business publish → worker from another business sees/books → reconfirm → check-in → check-out → business completes`

Both cancellation paths, no-show/reliability, reviews/reports, and analytics must continue passing.

## Out of scope

- Separate Worker and Business login accounts.
- Mandatory account-type selection at signup.
- Ownership transfer.
- Manager self-leave.
- `member` role UI.
- Fine-grained custom permissions.
- Automated invite emails/Resend.
- Invite links/tokens embedded in email.
- SMS invites.
- Business verification admin UI.
- Business documents/tax/license upload.
- Multi-owner workplaces.
- Deleting a workplace.
- Public business profile editing beyond creation fields.
- Automatically cleaning historical beta self-booking fixtures.

## Success criteria

The slice is complete when:

1. a normal signed-in account with no membership can create a workplace and automatically become Owner;
2. the same account remains worker-capable and can book shifts from unrelated businesses;
3. Owner can invite a Manager by email, revoke a pending invite, see the team, and remove a Manager;
4. a user signed in with the invited email can see and accept an active invite and become Manager;
5. Manager can operate shifts but cannot manage Managers/invites;
6. unverified workplaces can use dashboard/drafts but cannot publish;
7. Owner/Manager cannot see or book their own business's open shifts as Worker, and backend rejects direct attempts;
8. legacy hidden `member` does not inherit daily business mutation authority after the permission audit;
9. normal clients cannot directly read/write raw invitation rows;
10. existing worker/business lifecycle, trust, analytics, tests, typecheck, build, Supabase dry-run, and DB lint remain green;
11. no automated email, ownership transfer, member-role UI, or verification admin UI is introduced.
