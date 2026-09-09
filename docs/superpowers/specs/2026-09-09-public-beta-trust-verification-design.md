# ShiftHuế — Public Beta Trust, Phone Verification, and Business Verification Design

Date: 2026-09-09

## Goal

Build the trust boundary required before ShiftHuế invites real Workers and Businesses into the public beta.

The design must make it difficult for a fake, impersonated, abusive, or misleading Business to publish a real shift, while keeping Worker onboarding light enough for students and short-shift workers to try the product.

The core trust promise is intentionally narrow:

> A verified Business is a workplace whose existence, representative, hiring authority, and work location have been manually checked by ShiftHuế.

`Verified` is **not** a guarantee that no future dispute, bad behavior, or fraud can ever occur. Verification can be reviewed or revoked when risk changes.

## Scope

This design adds four connected trust layers:

1. phone verification for user accounts;
2. progressive Worker trust based on verified contact plus real marketplace behavior;
3. manual Business verification with evidence, hard gates, red flags, and audit history;
4. a one-time public-beta cleanup that removes development marketplace data without deleting existing login identities.

The implementation order is deliberately staged so the existing test data remains available until the new trust flows have been tested end to end.

## Product principles

1. **One account, multiple capabilities.** A single authenticated account may be a Worker, an Owner/Manager of one or more Businesses, and—when manually provisioned—a system Admin.
2. **Phone verification is an account-level trust baseline, not Business verification.** It proves control of a phone number, not legal identity or hiring authority.
3. **Business verification is manual for beta.** No automatic approval based on a score, document upload, social profile, or one data source.
4. **Every Business hard gate must pass.** Strong evidence in one area never compensates for an unresolved failure in another.
5. **Hiring authority is critical.** A real Business can still be impersonated; ShiftHuế must establish that the applicant is allowed to recruit under that Business name.
6. **Independent evidence is preferred.** Applicant-provided evidence must not be allowed to prove itself when an independent source can be used.
7. **Server owns trust decisions.** The client cannot directly make a Business verified or bypass phone/verification requirements.
8. **Verification is reversible.** A previously verified Business can be placed under review or have verification revoked.
9. **Sensitive evidence is private and retained minimally.** ShiftHuế stores verification results and audit metadata longer than sensitive identity documents.
10. **No pay-to-work.** A Business must not require a Worker to transfer money or place a deposit in order to receive a shift.
11. **Public-beta data starts clean.** Test Businesses, shifts, bookings, trust events, and analytics are removed immediately before public beta.

## Identity and capability model

The existing account model remains authoritative:

- `auth.users` — login identity;
- `public.users` — product user record;
- `worker_profiles` — Worker capability/profile;
- `business_members` — Owner/Manager capability for a Business;
- `public.users.role = 'admin'` — system Admin capability.

Creating or joining a Business does not remove Worker capability.

Phone verification happens once at the account level. An account that is both Worker and Business Owner does not verify the same number separately for each capability.

## Phone verification

### Purpose

Phone verification answers only:

> Does this authenticated account currently control this phone number?

It does not prove:

- that the displayed name is a legal name;
- that the user owns a Business;
- that the user works for a Business;
- that the user is authorized to recruit Workers.

Those questions belong to Business verification or later identity escalation.

### Signup flow

For new accounts, the intended onboarding is:

`Email + password → email confirmation as currently required → phone number → OTP → account onboarding complete`

The public Worker feed may remain browseable without a completed account, but marketplace actions that create real obligations require a verified phone.

Existing accounts created before this feature are not deleted or recreated. On their next sensitive action, they are routed through phone verification if no verified phone exists yet.

### Sensitive actions requiring verified phone

At minimum:

- book a shift;
- create a Business;
- submit a Business verification case;
- accept a Manager invitation.

The server gate is authoritative even if the UI accidentally exposes an action.

### Source of truth

Do not add a client-writable `phone_verified` boolean in public tables.

Use the verified phone state in Supabase Auth as the source of truth, conceptually:

- `auth.users.phone`;
- `auth.users.phone_confirmed_at`.

Sensitive RPCs use a shared server helper conceptually named `require_verified_phone()`.

### Phone rules

- Normalize Vietnamese phone numbers to a single canonical/E.164 representation before submission.
- One verified phone number belongs to one Auth identity.
- Changing the phone requires OTP verification again.
- The full account phone is private and is never exposed to Workers or unrelated Businesses.
- OTP resend and verification are rate limited.
- Add CAPTCHA/Turnstile protection where supported to reduce SMS abuse.
- Use generic duplicate/error copy so the product does not reveal which account owns an existing phone number.

### Account phone vs Business contact phone

These are different concepts and must remain distinct.

**Account phone**

- belongs to the authenticated user;
- is verified by OTP;
- proves control of that phone only;
- remains private.

**Business contact phone**

- is a contact channel for the workplace;
- may be supplied during Business onboarding/verification;
- is not automatically trusted because the Owner's account phone is verified;
- may be compared with an independently discovered official Business contact channel.

The Admin review UI must make this distinction obvious.

## Worker trust model

### Beta baseline

Workers are not required to upload a citizen ID or complete heavy KYC before joining the marketplace.

A Worker begins with:

- authenticated account;
- verified phone;
- no marketplace reliability history yet.

Trust then grows from real behavior:

- completed shifts;
- late cancellations;
- no-shows;
- Business feedback/reports.

### Worker-facing trust signals for Businesses

Prefer concrete signals over a synthetic score, for example:

- phone verified;
- number of completed shifts;
- recent no-show behavior where appropriate;
- review tags or trust history already supported by the product.

Do not expose the Worker's phone number merely because it is verified.

### Identity escalation

Government-ID/selfie verification is not mandatory for all Workers in public beta.

It may be introduced later for situations such as:

- repeated risk reports;
- suspected duplicate/fraud accounts;
- inconsistent identity information;
- sensitive shift categories;
- an optional stronger identity badge if product evidence later supports it.

This is explicitly out of the initial public-beta implementation unless required by a specific high-risk case during manual operations.

## Business lifecycle before verification

Creating a Business still creates:

- a `businesses` row with `is_verified = false`;
- an Owner membership for the creator.

An unverified Owner/Manager may:

- open the Business dashboard;
- invite Managers;
- create and edit draft shifts.

An unverified Business may not:

- publish new shifts;
- appear as an eligible verified workplace in Worker discovery.

The existing server-side `BUSINESS_NOT_VERIFIED` publishing gate remains conceptually authoritative and is strengthened by this subsystem.

## Business verification hard gates

A Business can become verified only when all five gates pass. Four gates are explicit reviewer evidence checks; the fifth safety gate is derived from the absence of unresolved critical flags so there is no duplicate source of truth.

### 1. Business exists

Admin must establish that the workplace/business is real.

Possible evidence includes:

- legal/business/household-business registration details where applicable;
- official registry information;
- consistent name and address;
- legitimate Maps/website/social presence;
- direct/local observation when necessary.

A social page alone is not sufficient proof of hiring authority.

### 2. Contact person is credible and reachable

Admin checks:

- the submitting account has a verified phone;
- the contact identity is internally consistent;
- the contact can be reached when review requires it;
- supplied information does not materially contradict other evidence.

Phone OTP alone is not sufficient to pass the other hard gates.

### 3. Hiring/representation authority

This is the critical gate.

Admin must be able to answer:

> Why does ShiftHuế believe this person is authorized to recruit Workers under this Business name?

Strong evidence includes:

- the submitter matches the legal owner/representative in trusted records;
- an authorized Business representative confirms the submitter through an independent official contact channel;
- a credible authorization/assignment document;
- another independently verifiable method that clearly establishes hiring authority.

Insufficient evidence includes:

- self-declaration only;
- an unverifiable chat screenshot;
- merely linking the Business's public fanpage;
- calling only a number supplied by the applicant and treating that call as independent verification.

If hiring authority cannot be established, the Business remains unverified even when the Business itself is real.

### 4. Work location exists

Admin establishes that the location Workers will attend is real and coherent with the Business.

Evidence may include:

- address and map pin;
- Maps listing;
- workplace photos;
- Business website/social information;
- independent call;
- local/on-site verification for ambiguous beta cases in Huế.

### 5. No unresolved critical red flag

The case cannot be verified while a critical trust/safety flag remains open.

Examples include:

- requesting money/deposit from Workers in order to receive work;
- Business/brand impersonation;
- unresolved mismatch in legal/business information;
- unresolved hiring-authority mismatch;
- fake or nonexistent location;
- suspicious/tampered evidence;
- multiple accounts attempting to claim the same Business in a suspicious way;
- refusal to cooperate with a necessary verification step.

## Business verification form

Only the Owner manages the Business verification case in beta. Managers may operate the Business after being invited but do not submit or alter the verification case.

The form contains four business-facing sections.

### A. Workplace/business information

Collect as applicable:

- display name;
- legal/registered name;
- organization type, such as company, household business, or other establishment;
- business/tax/household-business registration identifier when available;
- operating address;
- Google Maps link when available;
- official website when available;
- official Facebook/social page when available.

Small Businesses are not rejected merely for lacking a website/social presence.

### B. Representative information

Show/collect:

- contact name;
- authenticated email where appropriate;
- masked verified account phone with `Đã xác thực số điện thoại` status;
- declared relationship to the Business:
  - Owner;
  - legal/official representative;
  - Manager/employee authorized to recruit.

Citizen ID is not requested by default.

### C. Proof of hiring authority

The Owner selects one or more applicable methods, such as:

- I am the registered owner/representative;
- ShiftHuế can confirm through an official Business contact channel;
- I can verify through a Business-domain email;
- I have written authorization/assignment evidence;
- another method with explanation.

At least one sufficiently independent and credible method must be established during review.

### D. Work location evidence

Collect as needed:

- operating address;
- map pin/link;
- one to three workplace photos when needed;
- short directions/context describing where Workers will report.

## Verification case lifecycle

Use a case lifecycle separate from shift/Business operational status:

`draft → pending → needs_info → verified`

Additional review outcomes:

- `rejected` — the current verification request is not approved; this is not an account ban;
- `under_review` — a previously verified Business is temporarily being re-evaluated;
- `revoked` — verification has been withdrawn.

### Submission immutability

When an Owner submits or re-submits after `needs_info`, create a new immutable submission snapshot rather than overwriting the evidence that Admin previously reviewed.

Example:

`Submission v1 → needs hiring-authority evidence`

followed by:

`Submission v2 → authorization added`

Both remain in the case history.

## Verification data model

### `business_verification_cases`

Use one persistent verification lifecycle row per Business, enforced by a unique `business_id`. Immutable submissions and append-only events preserve history while the case status moves through review/re-review over time.

Core fields conceptually include:

- `id`;
- `business_id`;
- `status`;
- `current_submission_id`;
- `reviewed_by` / reviewer assignment metadata as needed;
- `verified_at`;
- `verified_by`;
- `decision_note`;
- `created_at`;
- `updated_at`.

A rejected case may be started again by its Owner using the same case row and a new immutable submission. A revoked Business cannot self-reapply automatically; an Admin must explicitly reopen the case before another submission can become eligible for review.

### `business_verification_submissions`

Immutable snapshot for each Owner submission/re-submission.

Contains normalized verification inputs such as:

- legal name;
- organization type;
- registration/tax identifier where supplied;
- operating address;
- maps/website/social references;
- submitter relationship/role declaration;
- selected hiring-authority proof methods;
- explanation/notes;
- `submitted_by`;
- `submitted_at`.

### `business_verification_evidence`

Store metadata for private uploaded evidence without storing file bodies in Postgres.

Core fields conceptually include:

- `id`;
- `case_id`;
- evidence kind/category;
- opaque Storage object path;
- `is_sensitive_identity`;
- `uploaded_by`;
- `created_at`;
- retention/delete-after timestamp;
- `deleted_at` once the Storage object is actually removed.

Deleting a file later must not erase the fact that a particular evidence type existed and was reviewed.

### `business_verification_submission_evidence`

Join immutable submissions to the exact evidence objects included in that submission.

This allows a later submission to reference an existing still-valid Business document plus newly-added evidence without mutating the earlier submission's evidence set.

No normal client API may rewrite the evidence set of a submission after it has been submitted.

### `business_verification_checks`

Store the required hard-gate review results.

Reviewer check keys:

- `business_exists`;
- `contact_identity`;
- `representation_right`;
- `location_exists`.

The fifth displayed gate, `no unresolved critical red flags`, is derived directly from `business_verification_flags`; it is not stored as another mutable check row.

Each reviewer check stores:

- status: `pending | pass | fail`;
- reviewer;
- reviewed timestamp;
- evidence note/source summary;
- submission version to which the check applies.

A new submission invalidates/reopens checks whose evidence has materially changed. The implementation plan must make the reset behavior deterministic rather than relying on Admin memory.

### `business_verification_flags`

Store review/safety flags with fields conceptually including:

- case id;
- flag type;
- severity: `warning | critical`;
- status: `open | resolved`;
- reviewer/creator;
- note;
- created/resolved timestamps.

Critical open flags block verification server-side.

### `business_verification_events`

Append-only audit history.

Examples:

- submission created;
- review started;
- check changed from pending to pass/fail;
- flag opened/resolved;
- case moved to `needs_info`;
- case verified;
- case moved under review;
- verification revoked/reinstated.

There is no product API to edit or delete prior audit events. A correction is represented by a new event.

## Verification evidence storage

### Storage

Use a dedicated private Supabase Storage bucket conceptually named:

`business-verification`

Do not store file bodies/base64 in Postgres.

Use opaque object paths, for example:

`<business-id>/<case-id>/<random-uuid>.<extension>`

Do not place names, citizen-ID numbers, tax identifiers, phone numbers, or other PII in object paths.

Supported beta uploads may be limited to PDF/JPG/PNG with a conservative file-size limit, e.g. 10 MB per file.

### Access

Business verification evidence is accessible only to:

- the Owner of the relevant Business, for permitted upload/read actions;
- authorized system Admins performing verification.

Managers, Workers, anonymous users, and unrelated Businesses have no access.

Use private object access and short-lived signed URLs for previews when needed.

### Sensitive identity evidence

Citizen-ID/selfie evidence is not requested by default.

If an ambiguous case requires identity escalation:

- request only the minimum evidence needed;
- restrict access to authorized Admin review;
- avoid recording full identity-document numbers in free-text notes;
- delete the sensitive identity file no later than 7 days after the case reaches a final review decision unless a documented legal/safety preservation requirement applies.

### Other Business verification evidence

Business registration/authorization/location evidence should also have finite retention.

Public-beta default:

- delete uploaded Business verification files approximately 30 days after a final decision unless a documented active dispute/review requires temporary preservation;
- retain normalized verification result metadata and audit history after files are removed.

These durations are product retention defaults, not claims that the law mandates exactly 7 or 30 days.

### Retention execution

Retention must not depend on an Admin remembering to delete files manually.

Implement a small trusted scheduled cleanup path (for example a Supabase scheduled/Edge Function flow using privileged Storage access) that periodically:

1. finds evidence whose `delete_after` is due and that is not under an active preservation hold;
2. deletes the object through the supported Storage API;
3. records `deleted_at` only after successful object deletion;
4. keeps evidence metadata, submission references, checks, and audit events intact;
5. retries safely when Storage deletion fails.

The job must be idempotent and must never broaden deletion beyond due evidence rows selected by server-side policy.

## Admin verification workspace

### Dedicated Admin capability

Public beta uses a dedicated ShiftHuế Admin account, separate from the real Business Owner account used in the marketplace.

The first Admin is manually bootstrapped by a trusted operator by assigning the existing server-side Admin capability. There is no user-facing self-promotion flow and no `make_me_admin()` RPC.

The dedicated Admin account should not own/manage the real Business it verifies during public beta.

### Admin authentication

Worker/Business baseline:

- normal authentication;
- verified phone.

Admin baseline:

- authenticated Admin capability;
- MFA enabled, preferably TOTP Authenticator;
- sensitive verification/review mutations require an `aal2` (or equivalent sufficiently strong) Supabase Auth session, enforced server-side.

For conflict-of-interest protection, an Admin who is an Owner or Manager of the target Business must not be allowed to verify/re-verify that Business. Public beta operationally uses a dedicated Admin account that is not a member of the real Businesses it reviews.

### `/admin/businesses`

The Admin queue groups verification work by useful state, including:

- pending;
- needs information;
- under review;
- verified;
- revoked/rejected history where needed.

Each queue item shows enough information to triage without exposing unnecessary evidence broadly.

### Case review layout

The Admin case view presents:

- Business submission/evidence;
- account-phone verified state;
- Business-supplied contact channel;
- independently discovered source/contact notes;
- the five hard gates;
- red flags;
- audit timeline;
- allowed decision actions.

### Check behavior

A hard gate is not a simple cosmetic checkbox. Each check has:

`pending → pass | fail`

and requires a concise evidence/source note.

The client may guide the reviewer, but the backend validates whether a case is eligible for verification.

### Independent-source principle

The workspace should remind Admin that evidence should not self-prove.

Example:

If an applicant supplies a phone number and claims it is the official Business number, calling only that number is not independent proof of representation. Admin should prefer a contact channel obtained independently from credible public/official sources when that check is required.

## Admin actions

### Request more information

`pending → needs_info`

Admin records a specific reason/request. The Owner can submit a new version without recreating the Business.

### Reject current request

The current case is not approved. This does not automatically ban the user or delete the Business.

For a normal rejection, the Owner may later start again on the same persistent case after correcting the issue; the next submit creates a new immutable submission and preserves the rejected history. A `revoked` Business is stricter: it cannot self-reopen until an Admin explicitly allows another review cycle.

### Verify

The Verify action is available only when all server conditions pass.

The UI shows a final confirmation summarizing:

- Business exists — pass;
- contact identity — pass;
- hiring authority — pass;
- location — pass;
- no unresolved critical flags — pass.

After confirmation, the backend transaction:

1. verifies caller Admin authorization and `aal2`/strong-session requirements;
2. verifies the Admin is not an Owner/Manager of the target Business;
3. locks/reads the current case and Business state;
4. verifies the current submission is still the reviewed version;
5. verifies all four reviewer hard gates are `pass`;
6. derives the fifth safety gate by verifying no open critical flag exists;
7. sets the case to `verified`;
8. sets `businesses.is_verified = true`;
9. records `verified_at` / `verified_by` and decision metadata;
10. appends an audit event;
11. commits atomically.

Any failed condition aborts the complete transaction.

### Put under review

For a previously verified Business with a serious new risk:

- case becomes `under_review`;
- `businesses.is_verified = false` immediately;
- the Business cannot publish new shifts;
- open verified-only Worker discovery no longer exposes that Business's shifts;
- existing bookings/history are preserved rather than automatically deleted.

After review, Admin may verify again or revoke.

### Revoke verification

Revocation keeps historical Business/shift/booking data but removes verified marketplace capability until a future approved verification path restores it.

Account suspension/banning is a separate Trust & Safety action and is not automatically triggered solely because verification failed.

## `businesses.is_verified` compatibility

Keep `businesses.is_verified` because existing publishing/discovery code already uses it as an efficient enforcement flag.

From this subsystem onward:

- verification case/check/event data explains and audits the decision;
- `businesses.is_verified` reflects current marketplace eligibility;
- normal clients have no direct mutation path to set it;
- only trusted verification/review server functions may transition it.

This avoids a broad rewrite of existing shift logic while providing a stronger source of decision evidence.

## Privacy hardening

The current schema contains `businesses.contact_name` and `businesses.contact_phone`. Public beta must not rely on raw-table client access for Business discovery because a verified Business row contains contact information that is not intended to be public.

Before public beta:

- remove/restrict raw client access that can expose private Business contact fields;
- expose Worker-facing Business/shift data through narrow RPCs/views returning only required public fields;
- keep Owner/Admin-only contact and verification data behind server authorization;
- never expose verification documents, Admin notes, or private account phone data to Workers.

Public Worker-facing Business information should be limited to what the product needs, such as:

- Business display name;
- verified state/badge;
- relevant shift/workplace address.

## Worker-facing verified badge

Worker UI may show:

`Đã xác minh`

Its explanatory copy should communicate the narrow meaning, for example:

> ShiftHuế đã kiểm tra thông tin nơi làm việc và quyền quản lý của tài khoản tuyển dụng.

Do not imply a guarantee that all future behavior is safe or dispute-free.

No verification evidence is exposed through the badge.

## No-deposit / anti-scam policy

Public beta policy:

> A Worker does not need to transfer money or place a deposit in order to receive a shift through ShiftHuế.

Surface concise copy around booking/confirmation:

`Bạn không cần trả tiền hoặc đặt cọc để nhận ca trên ShiftHuế.`

The existing report flow should gain or preserve a prominent category equivalent to:

`Business yêu cầu chuyển tiền / đặt cọc`

A credible severe report may cause Admin to place the Business under review immediately. Automatic suspension/scoring is not part of this beta slice.

## Public-beta cleanup

### Purpose

Current remote marketplace records are development/E2E fixtures. They must not contaminate public-beta trust signals, analytics, Worker history, or visible Businesses.

The chosen cleanup strategy is:

> Remove all current marketplace test data while preserving existing login/user identities and Worker profile content.

Cleanup occurs **after** the complete trust subsystem has passed end-to-end QA, immediately before public beta.

### Preserve

Keep:

- `auth.users`;
- `public.users`;
- login credentials/Auth identities;
- display names;
- `worker_profiles` rows;
- user-entered Worker profile content such as `school` and `skills`;
- Admin capability assignments intentionally made for release operations.

Do not delete or recreate the existing test login accounts merely to clean marketplace state.

### Reset Worker aggregates

Reset test-derived Worker reliability aggregates:

- `completed_shifts = 0`;
- `punctuality_rate = null`.

Other future persisted reliability aggregates must be reviewed and reset if they were derived from pre-beta test bookings.

### Delete marketplace test state

At the cleanup boundary, remove all then-current test data from:

- Businesses;
- Business memberships;
- Business invites;
- shifts;
- shift bookings;
- reviews;
- reports;
- analytics events;
- Business verification cases/submissions/checks/flags/events/evidence created solely during pre-beta testing.

Foreign-key cascades may assist, but the migration should be explicit enough that the intended final state is verifiable.

### Preserve migration history

Do not edit, delete, or rewrite already-applied beta/test migrations.

Create a new forward cleanup migration after all trust migrations are complete.

This keeps local/remote migration history aligned and ensures a fresh database replay ends without old marketplace fixtures after the cleanup migration is applied.

### Transactional database cleanup

The database portion runs in one transaction conceptually:

1. preflight safety checks;
2. remove analytics/trust/marketplace test rows in a safe dependency order;
3. reset Worker aggregates;
4. run post-cleanup assertions;
5. commit only if all checks pass.

Any failed assertion aborts the database transaction.

### Verification Storage cleanup

Supabase Storage objects are not treated as ordinary Postgres rows for release cleanup. Do not assume a SQL `DELETE` of Storage metadata safely removes the underlying file object.

The release procedure therefore has a separate trusted Storage step:

1. run the same pre-beta environment preflight before any destructive operation;
2. enumerate verification objects known to belong to pre-beta testing;
3. delete them through the supported Supabase Storage API/service-role path;
4. verify the test evidence prefix/bucket state is empty as expected;
5. then apply/verify the guarded database cleanup.

If no verification files exist, the Storage step is a no-op. No broad Storage purge is permitted after public beta begins.

### Safety fuse

The cleanup must never be a reusable broad `DELETE FROM businesses` operation that can accidentally run after real users exist.

Immediately before writing/running the release cleanup migration:

- query the remote environment read-only;
- capture the expected pre-beta account/marketplace fingerprint;
- define explicit safety predicates proving the environment is still the intended pre-beta environment;
- abort with a stable error such as `PUBLIC_BETA_CLEANUP_ABORTED` when those predicates do not hold.

The guard must also support a fresh migration replay where no real users exist but historical seed fixtures were created by older migrations.

The exact row counts/known test identifiers are intentionally **not frozen in this design spec** because additional QA data will be created before release. The implementation/release step must derive the final guard from the actual pre-beta state immediately before cleanup.

### Post-cleanup invariant

After cleanup:

- marketplace Businesses = 0;
- Business memberships/invites = 0;
- shifts = 0;
- bookings = 0;
- reviews = 0;
- reports = 0;
- analytics events = 0;
- pre-beta verification records/evidence = 0;
- existing intended login identities remain;
- each preserved Worker profile has clean reliability aggregates.

The exact preserved account count is confirmed immediately before release rather than hard-coded from this spec.

### Dev/test fixtures after cleanup

Future fake Businesses/shifts should be opt-in development/local fixtures, not automatically-created production marketplace data.

Production migration replay should finish with a clean marketplace after the public-beta cleanup migration.

## Release flow

Implementation/release order:

### Phase A — Phone verification

- OTP onboarding/gating;
- canonical phone handling;
- server verification helper;
- SMS abuse controls.

### Phase B — Verification persistence

- cases;
- submissions;
- evidence metadata/submission mappings;
- checks;
- flags;
- audit events;
- private evidence storage contract;
- retention metadata.

### Phase C — Business verification submission UI

- Owner verification form;
- evidence upload;
- submit/resubmit states;
- `needs_info` experience.

### Phase D — Admin verification workspace

- dedicated Admin account/bootstrap process;
- MFA requirement;
- queue/case review;
- checks/flags;
- verification/review/revoke actions.

### Phase E — Enforcement

- verified-state transition RPCs;
- current-submission/concurrency checks;
- publish/discovery integration;
- Owner-only verification permissions;
- phone gates on sensitive actions.

### Phase F — Privacy and safety hardening

- remove unnecessary raw Business-table exposure;
- signed/private evidence access;
- idempotent scheduled evidence retention/deletion;
- no-deposit warning/report category.

### Phase G — End-to-end Trust QA

Use test accounts/fixtures to exercise normal and adversarial cases before cleanup.

### Phase H — Public-beta cleanup

- derive final remote preflight fingerprint;
- apply guarded forward cleanup migration;
- verify clean-state invariants.

### Phase I — First real Business production smoke test

The first real Business after cleanup must use the real flow:

`verified phone → create Business → submit verification → Admin review → all hard gates pass → verified → publish shift`

Do not seed/SQL-bypass the first real verified Business.

### Phase J — Invite real Workers

Only after the complete production smoke test passes does ShiftHuế begin public-beta Worker acquisition.

## Trust QA requirements

The implementation plan must include automated tests and remote transaction smoke tests for at least the following classes.

### Phone authorization

- unverified account cannot book;
- unverified account cannot create Business;
- unverified account cannot accept Manager invite;
- verified phone allows the action when all other authorization passes;
- client cannot spoof verified phone state.

### Business verification permissions

- Manager cannot submit/alter Owner verification case;
- Worker/unrelated Business cannot read case/evidence;
- non-Admin cannot execute Admin review mutations;
- Admin authorization is checked server-side;
- Admin verification mutation enforces the required strong-auth/MFA state;
- there is no user self-promotion path to Admin.

### Hard-gate enforcement

- any missing/failing reviewer check blocks Verify;
- stale submission version blocks Verify;
- open critical flag makes the derived safety gate fail and blocks Verify;
- resolved critical flags plus all four passing reviewer checks may satisfy the five-gate requirement;
- an Admin who manages the target Business cannot verify/re-verify it;
- direct RPC invocation cannot bypass checks;
- verify transition atomically updates case and Business flag.

### Re-review/revocation

- under-review immediately removes verified publishing/discovery eligibility;
- existing booking/history is preserved;
- verification can be restored only through authorized review;
- revoked Business cannot publish.

### Evidence privacy

- evidence bucket is private;
- unrelated users cannot list/read objects;
- Manager cannot read Owner verification evidence;
- authorized Owner/Admin access is scoped to the correct Business/case;
- signed preview URLs are short-lived;
- sensitive files can be deleted without deleting audit metadata;
- retention cleanup deletes only due evidence and is idempotent.

### Business contact privacy

- Worker RPCs do not return private contact phone/email;
- raw table grants/policies do not expose those fields unintentionally;
- public/anonymous paths receive only intended public Business fields.

### Cleanup

- safety fuse aborts against an unexpected environment fingerprint;
- cleanup preserves auth/users/Worker profile content;
- cleanup resets test-derived reliability aggregates;
- cleanup removes all marketplace/test analytics/trust state;
- post-cleanup assertions prove the marketplace is clean.

## Success criteria for public beta

Trust readiness is complete when:

1. every account performing a real marketplace action has a server-verifiable phone state;
2. no Business can publish without an approved verification decision;
3. every verified Business has four passing reviewer checks plus the derived no-critical-flag safety gate;
4. every verification decision is attributable to an Admin and auditable;
5. verification evidence is private and minimally retained;
6. a severe new risk can remove Business marketplace eligibility without deleting historical records;
7. Worker-facing Business/contact data does not leak private verification/contact information;
8. the public-beta database starts with clean marketplace/reliability/analytics state;
9. the first real Business can complete the full verification flow without a SQL bypass;
10. Worker UI clearly states that receiving a ShiftHuế shift does not require paying a deposit.

## Explicitly out of scope for this public-beta slice

- automatic KYB approval;
- paid external KYC/KYB provider integration;
- OCR-based document approval;
- face matching/liveness;
- AI fraud/trust scoring;
- mandatory citizen-ID verification for every Worker;
- public trust scores such as `87/100`;
- automatic Business suspension solely from a score;
- automatic periodic re-verification jobs;
- ownership transfer;
- broad Admin console for user management, analytics, or report moderation beyond what Business verification requires;
- payroll, deposit handling, wallet, or ShiftHuế-held Worker payments.

## Later extensions

The architecture intentionally leaves room for later additions without changing the public-beta trust contract:

- verified Worker identity tier;
- automated registry/KYB lookup;
- risk-triggered re-verification;
- Business verification renewal cadence;
- structured Admin evidence-source types;
- verification SLA/queue analytics;
- broader Trust & Safety case management;
- business ownership transfer/reverification;
- third-party eKYC/KYB integration when volume justifies it.
