# Business Completion Flow Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add the first Business vertical slice so an authorized business member can view its shifts, inspect the worker roster, and confirm a checked-out worker as a completed worker-shift.

**Architecture:** Business access is derived from `business_members`. Supabase RPCs own authorization and lifecycle writes; React only consumes RPC results and triggers explicit confirmation actions. Business onboarding, invites, create-shift, reviews, and analytics stay outside this slice.

**Tech Stack:** React 19, Vite, TypeScript, Supabase Auth/Postgres/RLS/RPC, Node test runner.

**Spec:** `docs/superpowers/specs/2026-09-08-shifthue-mvp-design.md`

## Global Constraints

- Responsive/PWA-first.
- Business verification remains manual in beta.
- Completed worker-shifts are the primary transaction metric.
- No direct client writes to booking lifecycle fields.
- Preserve already-applied beta timing migrations so local and remote migration history stays aligned.

---

### Task 1: Business completion lifecycle helper

**Files:** create `src/domain/businessCompletion.ts`, create `tests/business-completion.test.ts`.

**Produces:** `getBusinessCompletionState(booking)` with `canComplete`, `label`, and `detail`.

- [ ] Write tests proving: a checked-in booking with `checkedOutAt` can be completed; a checked-in booking without checkout cannot; a completed booking is terminal.
- [ ] Run the focused test and confirm it fails because the helper does not exist.
- [ ] Implement the pure helper with Vietnamese state copy.
- [ ] Run the focused test and full `npm test`.

### Task 2: Supabase business boundary

**Files:** create `supabase/migrations/20260908164000_business_completion_flow.sql`, create `src/data/businessData.ts`, create `tests/business-data.test.ts`.

**Produces:** RPCs `get_my_businesses()`, `get_business_shifts(uuid)`, `get_business_shift_roster(uuid)`, and `complete_business_booking(uuid)` plus matching client functions.

- [ ] Write failing mapper/error tests for membership, shift summary, roster rows, and completion errors.
- [ ] Implement read RPCs that return only businesses the current user belongs to and reject cross-business access.
- [ ] Implement completion RPC that locks the booking, verifies business membership, is idempotent for an already-completed booking, requires checkout, updates booking to `completed`, and increments `worker_profiles.completed_shifts` once.
- [ ] Revoke default function execution and grant these RPCs only to authenticated users.
- [ ] Implement TypeScript row mappers and RPC wrappers.
- [ ] Run focused tests and full `npm test`.
- [ ] Dry-run, push, and lint the migration on the linked ShiftHue project.

### Task 3: Business dashboard and roster UI

**Files:** create `src/components/BusinessDashboard.tsx`, `src/components/BusinessRoster.tsx`, `src/components/BusinessCompletionModal.tsx`; modify `src/App.tsx`, `src/styles.css`.

- [ ] Load business memberships after login without blocking worker screens.
- [ ] Show `Doanh nghiệp` in the topbar only for users with a business membership.
- [ ] Add `/business` with business identity and shift summaries: worker count, completed count, pending-completion count.
- [ ] Add `/business/shifts/:shiftId` roster with worker name, lifecycle status, check-in/out times, prior completed shifts, and completion CTA only when allowed.
- [ ] Add a confirmation modal for business completion with inline server errors and duplicate-submit protection.
- [ ] Refresh dashboard/roster after completion.
- [ ] Run `npm test`, `npm run typecheck`, and `npm run build`.

### Task 4: Handoff and checkpoint

**Files:** modify `README.md`.

- [ ] Document the Business Dashboard → roster → completion slice and migrations.
- [ ] Verify Supabase migration history and that remote is up to date.
- [ ] Run final `npm test && npm run typecheck && npm run build && git diff --check`.
- [ ] Commit only after fresh verification with `feat: add business completion flow`.
