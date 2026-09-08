# ShiftHuế MVP Foundation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Create a downloadable, buildable ShiftHuế web foundation that preserves the approved MVP decisions and is ready for the first Worker → Shift → Booking implementation.

**Architecture:** Keep the initial repository deliberately small: Vite/React/TypeScript for the UI shell, framework-agnostic domain contracts, and a PWA manifest. Backend, routing, query/cache, authentication, and business behavior are deferred until their first concrete flow so dependencies are introduced only when justified.

**Tech Stack:** React 19.2.8, Vite 8.2.2, TypeScript 7.0.2.

**Spec:** `docs/superpowers/specs/2026-09-08-shifthue-mvp-design.md`

## Global Constraints

- Responsive web first; PWA-friendly.
- Worker remains free.
- No payment wallet, payroll payout, in-app chat, or native application in MVP.
- Initial jobs are F&B/event only.
- Completed worker-shifts are the primary metric.
- Business behavior must be test-driven when implementation starts.

---

### Task 1: Repository foundation

**Files:** `package.json`, TypeScript configs, Vite config, `.gitignore`, `.env.example`, `index.html`

- [x] Create a minimal Vite + React + TypeScript foundation.
- [x] Set Node engine requirement compatible with Vite 8.
- [x] Add dev, typecheck, build, and preview scripts.
- [x] Keep Supabase values as environment placeholders only.

**Verification:** `npm run typecheck` and `npm run build`.

### Task 2: Domain contract skeleton

**Files:** `src/domain/models.ts`

- [x] Define role, job type, shift status, and booking status unions from the approved spec.
- [x] Define minimal WorkerProfile, Business, Shift, and ShiftBooking interfaces.
- [x] Do not add runtime business logic yet.

**Verification:** TypeScript build passes.

### Task 3: App/PWA shell

**Files:** `src/main.tsx`, `src/App.tsx`, `src/components/FoundationStatus.tsx`, `src/styles.css`, `public/manifest.webmanifest`

- [x] Render a small foundation screen that clearly labels this as a technical starting point, not the final product UI.
- [x] Include an installable-app manifest baseline.
- [x] Avoid routing, auth, query/cache, state management, and UI libraries until the first concrete flow.

**Verification:** Production build succeeds.

### Task 4: Handoff documentation

**Files:** `README.md`, this plan, product spec

- [x] Record project decisions and commands.
- [x] State the next recommended implementation slice: Worker Shift Feed → Shift Detail → Booking confirmation.
- [x] Preserve beta metrics and out-of-scope decisions so a new chat can resume without re-deciding the product.

**Verification:** README paths and commands match repository contents.
