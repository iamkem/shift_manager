# E3 Business Experience Polish Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Polish the first E3 Business experience slice so an Owner/Manager can move from workplace dashboard through shift creation/editing and roster actions using natural Vietnamese with no Worker-side English/internal product jargon.

**Architecture:** Keep all business logic and data contracts unchanged. This slice is presentation-only: update existing user-facing copy in Business dashboard/shift/roster/completion/no-show surfaces plus their domain/data error text, and lock the wording with source-level regression tests consistent with the existing Phase E test style.

**Tech Stack:** React 19, TypeScript 7, Vite 8, Node test runner.

**Spec:** `docs/runbooks/product-copy-guidelines.md`

## Global Constraints

- Write Vietnamese as product copy, not translated English.
- Do not expose technical/internal terms such as `worker-shift`, `booking`, `reliability`, `Dashboard`, `Roster`, `check-in`, or `check-out` in this Business slice.
- Keep business logic, RPC names, model names, and persisted status values unchanged.
- Do not expand this slice into Business verification or Admin UI.
- Team/invite visual polish was included after manual QA feedback; Business verification/Admin behavior remains outside this slice except local QA-enabling fixes.

---

### Task 1: Lock E3 core Business copy expectations

**Files:**
- Create: `tests/e3-business-polish.test.ts`

**Interfaces:**
- Consumes: existing React component/domain/data source files.
- Produces: regression checks for user-facing Business copy only.

- [x] **Step 1: Write failing tests**

Create source assertions covering:

```ts
assert.doesNotMatch(businessDashboardSource, /Khu vực doanh nghiệp|Worker-shift| worker/)
assert.doesNotMatch(businessRosterSource, /Dashboard|Roster|worker|Check-in|Check-out/)
assert.doesNotMatch(businessShiftEditorSource, /Setup \/ dọn sự kiện|Roster ca|Dashboard|worker/)
assert.doesNotMatch(businessCompletionSource, /Worker|worker-shift|check-out/)
assert.doesNotMatch(noShowSource, /worker|check-in|reliability/)
assert.doesNotMatch(businessCompletionDomainSource, /Booking|Worker|check-in|check-out/)
assert.doesNotMatch(businessDataSource, /Số lượng worker|Worker này|check-out|Booking này|booking này/)
assert.doesNotMatch(businessShiftFormSource, /worker/)
```

Also assert the replacement vocabulary such as `Quản lý nơi làm việc`, `Danh sách người làm`, `Số người`, `Đến nơi`, `Kết thúc ca`, and `Lượt đặt ca`.

- [x] **Step 2: Run the focused test and verify RED**

Run:

```bash
node --test tests/e3-business-polish.test.ts
```

Expected: FAIL because the current Business UI still contains the English/internal wording above.

### Task 2: Polish the Business dashboard and shift editor

**Files:**
- Modify: `src/components/BusinessDashboard.tsx`
- Modify: `src/components/BusinessShiftEditor.tsx`
- Modify: `src/domain/businessShiftForm.ts`

**Interfaces:**
- Consumes: existing props and form values unchanged.
- Produces: natural Vietnamese copy; no behavior/API changes.

- [x] **Step 1: Replace Business dashboard wording**

Use direct terms such as:

```text
Quản lý nơi làm việc
Lượt làm đã hoàn thành
{booked}/{total} người
```

Replace the empty permission copy with a clear workplace-management state.

- [x] **Step 2: Replace shift editor wording**

Use:

```text
Chuẩn bị / dọn sự kiện
Nơi làm việc
Danh sách người làm
Số người
Tiền công / người
Cần chuẩn bị
```

Remove `worker` from explanatory copy and validation messages while preserving all form behavior.

- [x] **Step 3: Run the focused test**

Run:

```bash
node --test tests/e3-business-polish.test.ts
```

Expected: remaining failures should now be limited to roster/completion/no-show/data wording.

### Task 3: Polish roster lifecycle actions and errors

**Files:**
- Modify: `src/components/BusinessRoster.tsx`
- Modify: `src/components/BusinessCompletionModal.tsx`
- Modify: `src/components/NoShowModal.tsx`
- Modify: `src/domain/businessCompletion.ts`
- Modify: `src/data/businessData.ts`

**Interfaces:**
- Consumes: existing booking/shift states unchanged.
- Produces: Vietnamese lifecycle labels while internal status names remain untouched.

- [x] **Step 1: Replace roster shell wording**

Use `Danh sách người làm`, `Đang tải danh sách người làm…`, `Chưa có ai đặt ca`, `Đến nơi`, and `Kết thúc ca`; remove `Dashboard`, `Roster`, `worker`, `check-in`, and `check-out` from visible copy.

- [x] **Step 2: Replace completion/no-show wording**

Describe the person and action directly, for example `Người làm`, `Xác nhận đã hoàn thành`, and a plain-language 90-day attendance-history explanation. Do not mention `worker-shift` or `reliability`.

- [x] **Step 3: Replace domain/data error wording**

Use `lượt đặt ca`, `người làm`, `đã đến`, and `đã kết thúc ca` while leaving internal error codes and RPC calls unchanged.

- [x] **Step 4: Verify GREEN**

Run:

```bash
node --test tests/e3-business-polish.test.ts
```

Expected: PASS.

### Task 4: Regression verification

**Files:**
- No production changes unless a regression is found.

**Interfaces:**
- Produces: evidence that the slice is safe to hand off for manual QA.

- [x] **Step 1: Run full tests**

```bash
npm test
```

Expected: zero failures.

- [x] **Step 2: Run typecheck**

```bash
npm run typecheck
```

Expected: exit 0.

- [x] **Step 3: Run production build**

```bash
npm run build
```

Expected: exit 0.

- [x] **Step 4: Review diff and status**

```bash
git diff --check
git status --short
git diff --stat
```

Expected: no whitespace errors; only E3 core Business copy/test/plan files changed.
