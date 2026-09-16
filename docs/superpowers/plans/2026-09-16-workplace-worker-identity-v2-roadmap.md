# Workplace & Worker Identity V2 — Implementation Roadmap

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans. Execute the three child plans in order. Do not skip directly to the trust-policy flip. Each child plan must leave production deployable before the next begins.

**Goal:** Deliver the approved Workplace & Worker Identity V2 design without opening unverified inventory before Worker-facing identity/location context is in place.

**Architecture:** The work is split into three independently reviewable plans. Plan A builds the Workplace identity/media/location foundation while preserving the current verified-only publish policy. Plan B upgrades Shift identity/location and then performs the trust-policy flip with the concurrency-safe three-open-shift limit and Worker acknowledgement. Plan C adds private Worker identity/media and the Business-only Worker profile viewer, then simplifies the Business-facing verification experience.

**Tech Stack:** React 19, TypeScript 7, Vite 8, Supabase Postgres/RPC/RLS/Storage, existing first-party navigation layer, Google Maps Embed + lazily loaded Maps JavaScript for explicit location picking.

**Spec:** `docs/superpowers/specs/2026-09-16-workplace-worker-identity-v2-design.md`

## Global Constraints

- Keep the database entity name `businesses`; product UI calls it `Nơi làm việc` / Workplace.
- One Workplace equals one physical location.
- Do not rerun `20260909120000_public_beta_cleanup.sql` or destructively reset production data.
- Use forward-only nullable-first migrations.
- Workplace/Shift marketplace media is intentionally public; Worker media and verification evidence remain private.
- Worker phone/email/auth metadata must never enter public or Business Worker-profile contracts.
- Verification is a trust signal, not a publish prerequisite after Plan B completes.
- Active unverified Workplace limit is exactly 3 future open shifts and must be enforced transactionally in the server RPC.
- Restricted marketplace state is independent of verification state.
- Existing phone gate, booking capacity, self-business protection, attendance, cancellation, no-show, completion, reviews/reports, notifications, push privacy, Admin AAL2 verification, analytics privacy and back-navigation behavior must remain intact.
- Do not add public Worker routes.
- Do not add Brand/company hierarchy, star ratings, public text reviews, social features, chat, citywide map discovery or distance sorting.
- Natural Vietnamese copy only; avoid KYC/SaaS/internal-state terminology.

---

## Execution Order

### Plan A — Workplace Identity Foundation

File: `docs/superpowers/plans/2026-09-16-workplace-identity-foundation.md`

Delivers:

- additive Workplace profile/location schema;
- public `marketplace-media` storage with ownership-safe write policies;
- normalized Workplace media metadata;
- public Workplace read RPCs;
- `/workplaces/:businessId` route and page;
- Shift Card / Shift Detail Workplace identity links and image fallbacks;
- Business Workplace profile editor;
- explicit location picker and public map preview;
- one privacy-safe session event `workplace_profile_viewed`;
- verified-only publishing remains unchanged during this plan.

**Production gate before Plan B:** anonymous Workplace Profile works, private contacts do not leak, media ownership policies pass, existing verified shifts still browse/book normally, and existing Business/verification flows remain green.

### Plan B — Shift Identity & Trust Policy V2

File: `docs/superpowers/plans/2026-09-16-shift-trust-policy-v2.md`

Consumes Plan A interfaces and delivers:

- Shift image/location snapshot fields;
- Shift editor inheritance + optional location/image override;
- material location-change notification preservation;
- public feed/detail presentation for verified and unverified Workplace trust states;
- `active | restricted` marketplace enforcement;
- removal of verified-only publish/discovery gate;
- exact concurrency-safe 3-open-shift limit for unverified Workplaces;
- one-time Worker acknowledgement per unverified Workplace;
- booking protection for restricted Workplaces;
- production smoke for verified/unverified/restricted behavior.

**Trust-policy flip gate:** do not apply the migration that exposes unverified inventory until Plan A UI/data is already deployed and Worker-facing Workplace identity/location is available.

### Plan C — Worker Profile & Progressive Verification

File: `docs/superpowers/plans/2026-09-16-worker-profile-v2.md`

Consumes Plans A+B and delivers:

- private `worker-media` storage;
- Worker avatar/bio/school-visibility editing from Account;
- authenticated Business Worker profile RPC;
- richer signals only when caller manages a Workplace with legitimate booking/work history with that Worker;
- roster identity cards + Worker profile route under Business context;
- no unrelated Business booking history leakage;
- Business-facing verification form simplified around relationship/authority and existing Workplace profile data while retaining all Admin hard gates/evidence retention.

**Completion gate:** full regression + production smoke, then Controlled Beta acquisition can resume.

---

## Deployment Checkpoints

1. **Checkpoint A1 — Schema only:** new nullable columns/tables/bucket exist; no user-visible behavior changes.
2. **Checkpoint A2 — Workplace reads/UI:** public profile and media/location presentation deploy while verified-only feed remains authoritative.
3. **Checkpoint A3 — Workplace editing:** Business can enrich profile/media/location; existing Workplaces need no manual migration.
4. **Checkpoint B1 — Shift snapshot foundation:** Shift data contracts/editor understand image/location but discovery policy is still verified-only.
5. **Checkpoint B2 — Trust-policy flip:** unverified active Workplaces can publish/browse/book under the 3-open-shift limit and acknowledgement flow.
6. **Checkpoint C1 — Worker identity:** private Worker profile editing/viewing and roster integration.
7. **Checkpoint C2 — Verification UX:** Business-facing flow simplified without weakening Admin verification checks.
8. **Checkpoint Final — V2 smoke:** production privacy, trust, media, map, booking, notifications and navigation all verified.

## Analytics Scope Decision

V2 adds exactly one new client analytics event: `workplace_profile_viewed`, session-level with no shift/business identity payload. Do not add photo/map click events. Unverified acknowledgement adoption is measured from the authoritative `worker_workplace_acknowledgements` table, and verification friction is measured from existing verification submissions/events rather than duplicate client telemetry.

## Rollback Philosophy

- Every schema change is additive; reverting frontend behavior must not require dropping columns/tables.
- Trust-policy flip is isolated to its own migration/RPC replacements so a targeted corrective migration can restore stricter publishing if beta evidence requires it.
- Storage buckets remain separate by privacy intent; never move verification files into public media as a rollback shortcut.
- Existing records with null media/coordinates continue to render with current address/initial placeholders.

## Global Verification After Every Child Plan

Run:

```bash
yarn typecheck
yarn test
yarn build
git diff --check
```

Before any production migration/deploy, also run the relevant migration/RPC source tests and a linked database lint when available. After deployment, smoke the exact new route/actions plus `/`, `/account`, `/business`, one existing shift detail, and Admin verification access.
