# ShiftHuế — Workplace & Worker Identity V2 Design

Date: 2026-09-16

## Goal

Evolve ShiftHuế from a mostly text-based shift marketplace into a marketplace built around recognizable workplaces, real locations, useful visual context, and human Worker identities, while reducing Business onboarding friction without removing trust protections.

The design must make it easier for a new workplace to post its first real shift, give Workers enough information to make their own judgment before booking, and preserve the current privacy, reporting, notification, attendance, and admin-enforcement foundations.

This is a product and architecture change, not a cosmetic card redesign.

## Product decisions

The following decisions are approved:

1. **Business verification is no longer a hard gate for publishing a shift.**
2. **An unverified workplace may have at most 3 future open shifts at the same time.** Verified workplaces do not have that verification-based limit.
3. **Verification becomes an optional trust signal and escalation path, not the entry ticket to the marketplace.**
4. **A workplace may publish without images.** Images are strongly encouraged but never required to create a workplace or publish a shift.
5. **Each workplace represents one physical operating location.** A user may own/manage multiple workplaces. Brand/company hierarchy is deferred.
6. **Workplace profiles are public.** Anonymous visitors may view public workplace information and open shifts.
7. **Worker profiles are not public on the Internet.** They are available only to authorized Business users after authentication, under server-enforced access rules.
8. **Workplace and Worker identities both gain avatars/media.** Workplace additionally gains cover/gallery media.
9. **A shift inherits the workplace visual and location by default.** A Business may optionally attach one shift-specific image and may override the location for that shift.
10. **Shift location is a snapshot.** Published shift address/coordinates do not automatically change when the workplace profile is edited later.
11. **Unverified workplaces remain bookable.** Workers receive clear, non-alarmist trust information and a one-time acknowledgement before their first booking with an unverified workplace.
12. **The existing verification/admin system remains the enforcement foundation.** The Business-facing flow is simplified; the private evidence, admin checks, flags, audit events, and retention behavior are not discarded.

## Why this direction

The current ShiftHuế trust model is safe but too verification-first for a marketplace that still needs initial supply. A new Business can create a workplace and draft shifts, but cannot publish until full verification succeeds. At the same time, Worker-facing workplace identity is thin: name, address, verification state, and an initial-letter avatar.

That combination creates two product problems:

- supply is blocked before a new workplace can test the core value of posting a shift;
- Workers receive too little contextual information to independently judge a workplace beyond the verification badge.

V2 distributes trust across several visible and enforceable signals:

- verified phone ownership;
- complete workplace profile;
- real workplace imagery;
- exact location/map;
- public activity/history signals;
- optional ShiftHuế verification;
- existing review/report and no-deposit protections;
- admin restriction when risk is detected.

The principle is **add trust without adding unnecessary friction**.

## Product principles

- **Identity before decoration.** Photos and maps exist to help users recognize people and workplaces, not to make the UI look busy.
- **Verification is a signal, not a prerequisite.** Unverified means “not yet checked by ShiftHuế”, not “unsafe”.
- **Safety restrictions are separate from verification.** A workplace may be unverified but active; a problematic workplace may be restricted regardless of previous verification.
- **Workers keep agency.** ShiftHuế clearly states what has or has not been verified and gives enough information for the Worker to decide.
- **Do not replace one onboarding gate with another.** Media, biography, website, Facebook, and verification remain optional unless explicitly required for a narrow safety reason.
- **Public data is intentionally public.** Workplace marketing/profile media and public workplace data must never be mixed with private contact or verification evidence.
- **Worker privacy is server-enforced.** Hiding a route in React is not a privacy boundary.
- **Published shifts preserve historical truth.** Location and key shift information are stored on the shift rather than dynamically inheriting future workplace edits.
- **One workplace equals one physical location.** This keeps location, media, shifts, and trust understandable during beta.
- **Natural Vietnamese first.** Avoid internal verification terminology, KYC language, SaaS jargon, and punitive wording in user-facing UI.

## Scope

### In scope

- Public Workplace Profile.
- Workplace avatar/logo, cover, and small gallery.
- Optional Worker avatar and profile introduction.
- Optional one-image shift override.
- Workplace category and public description.
- Workplace latitude/longitude and map presentation.
- Shift latitude/longitude/location-note snapshot.
- Business profile editor.
- Worker profile editor.
- Business-authenticated Worker profile viewer.
- Updated shift cards and shift detail with visual workplace identity.
- Public navigation from shift to workplace.
- Progressive Business verification UX.
- Unverified publishing with a server-enforced 3-open-shift limit.
- One-time Worker acknowledgement for booking an unverified workplace.
- Active/restricted marketplace safety state separated from verification state.
- Public/private Supabase Storage separation and ownership policies.
- Forward-only migration of existing production data.
- Regression coverage for existing booking, attendance, notifications, trust, and admin behavior.

### Explicitly out of scope

- Brand/company hierarchy above workplaces.
- Public Worker pages or indexable Worker URLs.
- Public Worker phone/email.
- Public Business operator phone/email.
- Public text reviews or star ratings.
- Opaque reputation scores.
- Followers, likes, comments, or social feeds.
- Workplace favorites/bookmarks.
- In-app chat.
- Citywide map discovery.
- Distance sorting or background user geolocation.
- Geofenced attendance.
- Automatic document/identity verification vendor integration.
- Automated image moderation pipeline.
- Multiple images per shift.
- Requiring photos before first publish.
- Replacing Google Maps with a custom GIS stack during this phase.

## Domain model

### Workplace

The existing database entity `businesses` remains the persistence model. Product UI uses the term **Nơi làm việc / Workplace**.

Do not rename the `businesses` table during this phase. Existing RPCs, memberships, verification, analytics, notifications, and migration history already depend on it. A table rename creates broad risk without meaningful user value.

A Workplace represents one physical operating location.

Approved public profile fields:

- name;
- category;
- short description;
- public address;
- latitude/longitude;
- optional Facebook URL;
- optional website URL;
- verification presentation;
- marketplace availability state;
- workplace media;
- created/joined date where useful;
- currently open shifts.

Private fields remain private:

- contact name;
- contact phone;
- owner/manager identities;
- invite state;
- verification submissions/evidence;
- admin checks/flags/notes;
- internal enforcement history.

### Worker Profile

Extend the existing `worker_profiles` concept rather than introducing a second identity table.

Worker-facing editable fields:

- avatar;
- short introduction/bio;
- existing skills;
- existing school field;
- explicit control over whether school is visible to Business viewers.

System-derived signals may include:

- completed shifts;
- punctuality/recent attendance signals;
- recent no-show behavior expressed in concrete language;
- relationship/history with the caller's workplace where permitted.

Do not expose an opaque Worker score.

### Shift

A Shift continues to belong to exactly one Workplace.

Additional V2 fields:

- optional shift image path;
- latitude;
- longitude;
- optional location note.

A newly created shift defaults to the current Workplace address and coordinates. The Business may override them for a particular event/temporary work site.

Once published, those values are the shift's own snapshot. Later changes to the Workplace location do not rewrite historical or future already-published shifts automatically.

## Trust model

### Verification presentation

Worker-facing presentation uses only simple trust language:

- `Chưa xác minh`
- `Đang xác minh`
- `Đã xác minh`

Approved mapping from the existing internal verification lifecycle:

- `verified` → `Đã xác minh`;
- `pending`, `under_review`, `needs_info` → `Đang xác minh`;
- `draft`, `rejected`, `revoked` → `Chưa xác minh` unless the separate marketplace enforcement state is `restricted`.

Internal states remain authoritative inside the verification subsystem; public UI must not expose those internal labels directly.

`Chưa xác minh` must not be styled as a danger state. It means ShiftHuế has not completed verification.

### Marketplace enforcement state

Add a separate marketplace state on Workplace:

- `active`
- `restricted`

This state answers a different question from verification:

- verification: has ShiftHuế checked this workplace?
- marketplace state: may this workplace currently participate in the marketplace?

An unverified active workplace may publish and receive bookings.

A restricted workplace may not publish new shifts and should not have its shifts discoverable/bookable according to the enforcement rules implemented in the migration.

The Admin restriction/revocation path must remain authoritative. Verification revocation and marketplace restriction may be related operationally, but they are not represented by the same boolean.

### Unverified publish limit

A Workplace that is not currently verified may have at most **3 future open shifts** simultaneously.

This limit is enforced inside the authoritative server RPC, not in React.

Publishing logic must be concurrency-safe. The Business/Workplace row should be locked before evaluating the count so simultaneous publish requests cannot both pass a stale count.

The limit applies to open future marketplace inventory, not all historical shifts or drafts.

When the limit is reached, server returns a stable domain error such as:

`UNVERIFIED_OPEN_SHIFT_LIMIT`

User-facing copy:

- heading: `Bạn đang có 3 ca đang mở`
- support: `Xác minh nơi làm việc để có thể đăng thêm ca.`
- actions: `Xác minh nơi làm việc` and `Đóng`

Do not silently disable `Đăng ca` without explanation.

### Worker warning for unverified workplaces

Feed cards show a quiet trust label only. Do not put a warning banner on every card.

Shift Detail shows a visible but non-alarmist notice:

**Nơi làm việc này chưa được ShiftHuế xác minh**

`Hãy xem kỹ thông tin nơi làm việc, địa điểm và công việc trước khi nhận ca. Không chuyển tiền hoặc đặt cọc để được nhận ca.`

Before the first booking a Worker makes with an unverified Workplace, show a short confirmation:

- `Xem lại`
- `Vẫn nhận ca`

Persist acknowledgement by `(worker_id, business_id)` so the prompt is not repeated for every shift from the same Workplace.

This acknowledgement does not waive safety rules and is not proof that the Workplace is safe. It only records that the Worker saw the trust notice.

## Verification UX V2

The current four-section Business verification form feels like a prerequisite. V2 changes the order of operations.

### Workplace creation

Creating a Workplace remains lightweight. Required data should stay close to what is needed to identify and operate the Workplace, with verified account phone remaining the account-level trust baseline where current server rules require it.

After creation, the Business can immediately:

- edit its profile;
- add photos;
- choose a precise location;
- create shifts;
- publish within the unverified limit.

### Profile completion

Business is encouraged, not forced, to add:

- avatar/logo;
- cover/photo gallery;
- category;
- short description;
- map location;
- Facebook/website.

Profile-completion prompts should explain Worker value rather than verification bureaucracy, e.g.:

`Thêm ảnh để người tìm ca dễ nhận biết nơi làm việc hơn.`

### Optional verification

Workplace Dashboard provides a secondary trust section:

**Tăng độ tin cậy**

`Xác minh nơi làm việc để người tìm ca biết ShiftHuế đã kiểm tra thông tin này.`

The verification action should prefill available information from Workplace profile and account state.

Business-facing questions focus on:

- relationship to the Workplace;
- how ShiftHuế may confirm authority to post shifts.

Evidence upload becomes conditional. ShiftHuế/Admin requests evidence only when existing information is not enough to make the required checks.

### Admin verification

Preserve the existing private verification foundation:

- case/submission history;
- evidence storage;
- `business_exists` check;
- `contact_identity` check;
- `representation_right` check;
- `location_exists` check;
- critical flags;
- AAL2 admin requirement;
- self-verification denial;
- evidence retention/audit behavior.

The V2 goal is to simplify Business-facing collection, not to remove admin safety controls.

## Media architecture

### Public marketplace media

Create a public bucket dedicated to media that is intentionally visible to anonymous marketplace visitors, for example:

`marketplace-media`

Contains:

- Workplace avatar/logo;
- Workplace cover;
- Workplace gallery;
- Shift-specific image.

Public read is intentional. Upload/update/delete remain authenticated and ownership-controlled.

Recommended storage layout:

```text
workplaces/{businessId}/avatar/{uuid}.webp
workplaces/{businessId}/cover/{uuid}.webp
workplaces/{businessId}/gallery/{uuid}.webp
shifts/{shiftId}/{uuid}.webp
```

Do not accept arbitrary client-supplied external storage paths as authoritative ownership data.

### Private Worker media

Create a private Worker-media bucket, for example:

`worker-media`

Worker avatar is not intentionally public and must not use a globally public object URL.

Worker may upload/replace/delete their own avatar. Authorized Business viewers receive access through an authenticated/signed read path consistent with the chosen implementation.

### Verification media

Keep the existing private `business-verification` bucket unchanged in purpose.

Never place verification documents or identity evidence in `marketplace-media` or `worker-media`.

### Media limits

V2 limits:

Workplace:
- one avatar;
- one cover;
- up to six gallery images.

Shift:
- zero or one shift-specific image.

Worker:
- zero or one avatar.

Allow raster image formats only for marketplace/profile media: JPEG, PNG, WebP. Do not add SVG upload support.

Apply file-size limits at Storage policy/bucket level and validate before upload. Client should resize/compress unusually large phone-camera images before upload so normal profile imagery is not stored at original multi-megabyte dimensions unnecessarily.

## Workplace media model

Use a normalized Workplace media table rather than adding `photo_1_url`, `photo_2_url`, etc. to `businesses`.

Suggested shape:

```text
workplace_media
- id uuid
- business_id uuid
- kind text          -- avatar | cover | gallery
- storage_path text
- sort_order integer
- created_by uuid
- created_at timestamptz
```

Constraints/policies enforce:

- at most one active avatar per Workplace;
- at most one active cover per Workplace;
- maximum gallery count for V2;
- only current Owner/Manager can mutate media for their Workplace;
- public reads expose only marketplace-approved media metadata.

Shift may keep a nullable image path/reference because V2 allows exactly one image.

Worker profile may keep one nullable private avatar path/reference.

## Location and map model

### Provider-independent location data

Do not store only a Google Maps URL.

Workplace stores at minimum:

- `address text`
- `latitude`
- `longitude`

Optional provider metadata such as provider/place ID may be stored if useful, but core ShiftHuế location must remain usable without it.

### Shift location snapshot

Shift stores:

- `address`
- `latitude`
- `longitude`
- optional `location_note`

Default on creation is copied from Workplace.

Changing Workplace address later does not mutate existing Shift location.

### Map provider strategy

Use a lightweight Google-based approach for V2:

- public Shift/Workplace pages use a compact embedded map where appropriate;
- `Mở Google Maps` opens the external map destination;
- Business editor loads richer Maps/Places functionality only when the user explicitly chooses or changes a location;
- do not load a heavy interactive map SDK on every marketplace card.

Keep stored coordinates/provider-independent data authoritative so a future provider change does not require rewriting marketplace entities.

### Location UX

Workplace editor:

```text
Địa chỉ
[ 14 Nguyễn Huệ, Huế ]

[ Chọn vị trí trên bản đồ ]

[ compact map preview ]
```

Shift editor defaults to:

`KEM Coffee — 14 Nguyễn Huệ, Huế`

and offers:

`Đổi địa điểm cho ca này`

Only then expose shift-specific location editing.

## Public Workplace Profile

Route:

`/workplaces/:businessId`

Anonymous access is allowed for active Workplace public profile data.

### Information architecture

1. Cover/media hero.
2. Avatar + Workplace name + verification presentation.
3. Category and short description.
4. Address/location/map.
5. Optional public Facebook/website.
6. Current open shifts.
7. Small Workplace gallery.

Do not expose contact phone/email or manager identity.

### Empty inventory

A valid Workplace Profile remains useful when no shifts are open.

Use concise copy such as:

`Hiện chưa có ca nào đang cần người.`

Do not remove the profile route simply because inventory is empty.

## Shift Card V2

Shift card gains a compact image/identity layer while preserving scannability.

Image resolution priority:

1. shift-specific image;
2. Workplace cover/profile image;
3. category/initial placeholder.

Information priority remains:

1. Workplace identity/trust;
2. shift title;
3. pay;
4. date/time/duration;
5. remaining slots;
6. location.

The image must not dominate the card or turn the feed into a social photo grid.

Workplace name/avatar opens Workplace Profile. The main card action opens Shift Detail.

## Shift Detail V2

Preserve the current useful structure for work description, preparation, benefits, pay, slots, and booking.

Add:

- shift/workplace image near the top;
- clickable Workplace identity;
- unverified trust notice when relevant;
- location section with mini map and external map action;
- richer Workplace preview card linking to `/workplaces/:id`.

Booking/pay copy remains explicit that the Workplace pays the Worker directly and ShiftHuế does not require a deposit to receive a shift.

## Business Workplace Dashboard / Editor

Dashboard identity header includes:

- cover;
- avatar;
- Workplace name;
- public address;
- verification presentation;
- `Chỉnh sửa thông tin`;
- optional `Xác minh nơi làm việc`.

When photos are missing, show an encouraging lightweight prompt rather than a blocker.

Workplace profile editing owns:

- avatar;
- cover;
- gallery;
- name;
- category;
- description;
- address/location;
- public Facebook URL;
- public website URL.

Contact/admin data should remain separate from the public profile editor where possible.

## Shift Editor V2

Keep the existing three-section rhythm to avoid form bloat.

### Section 1 — Công việc

Existing fields remain.

Add optional image control:

`Ảnh ca · Không bắt buộc`

Default explanation:

`Mặc định ShiftHuế sẽ dùng ảnh của {Workplace}.`

Allow one override image and removal.

### Section 2 — Thời gian & tiền công

Preserve existing schedule/pay behavior.

### Section 3 — Nơi làm & chuẩn bị

Show inherited Workplace location and compact map preview.

Allow `Đổi địa điểm cho ca này` for exceptional shifts.

Then keep requirements and benefits fields.

## Worker Profile and Business roster

Business roster should show a compact human identity card rather than only a booking/lifecycle row:

- avatar or initial placeholder;
- display name;
- completed-shift signal;
- concise reliability signal;
- `Xem hồ sơ`.

Worker profile view is authenticated Business-only.

Suggested sections:

- avatar/name;
- optional bio;
- skills;
- school only when Worker has opted to show it;
- concrete ShiftHuế activity/reliability signals;
- history relevant to the Workplace(s) caller manages.

Do not show Worker bookings at unrelated Businesses.

## Privacy and access contracts

### Public Workplace reads

Do not grant anonymous raw `SELECT` access to all `businesses` columns merely to build a profile page.

Use narrow public server contracts, for example:

```text
get_public_workplace(business_id)
get_public_workplace_open_shifts(business_id)
```

Return only fields intentionally public.

### Worker Profile reads

Use an authenticated server contract such as:

`get_worker_profile_for_business(worker_id)`

The function must validate the caller's current Owner/Manager membership before returning Worker profile data.

At minimum it must never return:

- auth email;
- account phone;
- auth metadata;
- identity verification evidence;
- bookings at unrelated Businesses;
- private admin/trust notes.

Any current authenticated Owner/Manager may view the approved **basic** Worker profile subset. Richer reliability/relationship/history fields are returned only when the Worker has a legitimate booking/work history with a Workplace the caller currently manages. This is the approved privacy boundary; implementation must not broaden it through client-side routing alone.

### Public shift feed

Update `get_open_shifts()` rather than opening raw Shift/Business tables.

It may return additional approved presentation fields such as:

- Workplace avatar/cover reference;
- verification presentation;
- category;
- Shift image;
- Shift coordinates/location note as needed for detail display.

It must continue to exclude private contacts and admin data.

## Unverified booking acknowledgement

Add a narrow persistence model such as:

```text
worker_workplace_acknowledgements
- worker_id uuid
- business_id uuid
- acknowledged_at timestamptz
```

Primary key/unique constraint is `(worker_id, business_id)`.

The acknowledgement is owned by the Worker and written only for the current authenticated Worker.

Booking behavior:

1. Worker requests booking of an unverified Workplace shift.
2. UI checks/receives whether acknowledgement is required.
3. If needed, show trust confirmation.
4. Worker confirms.
5. Persist acknowledgement and proceed with normal authoritative booking flow.

Server booking rules remain authoritative. The acknowledgement must not bypass phone verification, capacity, time, self-booking, restricted Workplace, or other existing guards.

## Publishing and discoverability changes

Current behavior that must change:

- `save_business_shift()` rejects publishing when `business.is_verified = false`;
- `get_open_shifts()` excludes unverified Businesses.

V2 behavior:

- active unverified Workplace may publish up to the approved limit;
- active verified Workplace may publish without that verification-based limit;
- active unverified shifts appear in public discovery with trust presentation;
- restricted Workplace shifts are not newly publishable/discoverable/bookable according to final enforcement semantics.

Existing self-business booking protection remains unchanged.

## Notifications and material shift changes

Adding media/profile/location must not weaken current notification behavior.

Existing material Shift change semantics currently focus on schedule/address/pay. V2 implementation must explicitly decide how coordinate/location-note changes interact with that rule.

Approved intent:

- changing the actual work location is material and must notify affected active Workers;
- changing only the Shift image is not material;
- changing Workplace profile imagery is not a Shift change;
- changing Workplace profile address does not mutate already-published Shift snapshots and therefore does not trigger Shift notifications by itself.

Implementation should compare the effective Shift location fields rather than only display text if coordinates can change while address text remains the same.

## Analytics

Do not add analytics events for every photo/map/profile interaction in the first V2 implementation.

Preserve existing beta funnel/lifecycle analytics.

Add new analytics only where it materially answers a beta decision, likely:

- Workplace Profile viewed;
- optional verification started/submitted if current verification analytics do not already answer the friction question;
- unverified booking acknowledgement accepted, if needed to measure trust friction.

Any added public/anonymous analytics must follow existing session-based privacy rules and must not contain phone/email, media paths that reveal private data, or arbitrary user-entered text.

Analytics scope should be finalized in the implementation plan rather than expanding this design into a tracking project.

## Migration strategy

Use **forward-only, nullable-first migrations**. Do not reset production data and never rerun the historical public-beta cleanup.

### Phase 1 — additive schema and storage

Add nullable Workplace profile/location fields, Worker profile fields, Shift location/media fields, Workplace media table, acknowledgement table, marketplace state, buckets, and RLS/storage policies.

Existing production data continues to work:

- no image → placeholder;
- no coordinates → existing address-only presentation remains available until profile is enriched;
- no Worker avatar → initial placeholder;
- existing verification state remains intact.

Do not change publish/discovery policy yet.

### Phase 2 — read contracts

Extend the narrow RPC/data contracts needed by current UI:

- open shifts;
- my bookings where necessary;
- Business memberships/dashboard;
- roster.

Add public Workplace profile RPCs.

Preserve private-field boundaries.

### Phase 3 — Workplace public profile and marketplace identity UI

Introduce `/workplaces/:id`, Workplace media presentation, Shift Card identity links, and Shift Detail Workplace/location sections.

This phase may still run with the old verified-only publish policy while UI/data contracts stabilize.

### Phase 4 — Business profile/media/location editing

Add Workplace editor, media upload flows, and location picker.

Existing Workplaces can enrich profiles without losing current state.

### Phase 5 — Shift media/location inheritance

Update Shift editor to inherit Workplace image/location and allow approved overrides.

Ensure location material-change notifications remain correct.

### Phase 6 — trust policy flip

Only after Workplace identity/location is available to Workers:

- remove verified-only publish rejection;
- add concurrency-safe unverified 3-open-shift limit;
- remove verified-only filtering from public feed;
- enforce active/restricted marketplace state;
- add unverified Worker notice/acknowledgement.

This ordering is intentional: do not expose unverified inventory broadly before Workers have the V2 context needed to evaluate it.

### Phase 7 — Worker Profile

Add Worker avatar/profile editing, Business-authenticated Worker profile viewing, and roster identity upgrades.

### Phase 8 — verification UX simplification

Refactor the Business-facing verification form to prefill profile/account information and request evidence only when needed, while preserving current admin hard gates and evidence retention.

The verification UX may be implemented earlier if development evidence makes it safer, but it must not become a blocker for the trust policy flip.

### Phase 9 — regression and production smoke

Verify at minimum:

- verified and unverified Workplace publish behavior;
- exact 3-open-shift limit and concurrency behavior;
- restricted Workplace blocking;
- public anonymous feed/profile access;
- private contact fields never appear publicly;
- unverified booking acknowledgement;
- normal booking/phone gate/self-business rules;
- attendance, cancellation, no-show, completion;
- material location-change notifications;
- Workplace media ownership/RLS;
- Worker avatar privacy;
- Business Worker-profile authorization;
- admin verification/revocation/restriction behavior;
- existing Public Home, Account, Notification and navigation flows.

## UI tone and visual direction

Keep the approved ShiftHuế visual language:

- warm cream background;
- green primary actions;
- terracotta accents;
- restrained borders/shadows;
- compact typography hierarchy;
- no dominant glass treatment;
- no decorative gradients needed to make pages feel alive.

V2 visual richness should come from real marketplace content:

- Workplace photos;
- Worker avatars;
- maps;
- actual shift information.

Do not turn ShiftHuế into a social-media feed or image-first discovery app.

## Accessibility and performance

- Images require useful alt text when they communicate identity/context; purely decorative fallback imagery should not create noisy screen-reader output.
- Media upload controls must be keyboard accessible and expose progress/error state.
- Map content must have a text address and external map action; map itself cannot be the only way to understand location.
- Lazy-load below-the-fold gallery/media where possible.
- Do not load interactive map SDK code until needed for editing or an explicitly interactive map experience.
- Provide stable aspect-ratio containers to reduce layout shift while images load.
- Use placeholders/fallbacks without broken-image states.
- Respect existing reduced-motion behavior.

## Security and abuse considerations

- Unverified publishing increases marketplace supply and therefore increases abuse surface; the 3-open-shift limit is a deliberate anti-spam constraint.
- Verified status never grants permission to bypass other marketplace safety rules.
- Restriction must be independently enforceable even for previously verified Workplaces.
- Public media object names must not contain phone numbers, email addresses, or other unnecessary private identifiers.
- Worker media remains private by design.
- Verification evidence remains private and must never be copied into public Workplace media.
- Business public profile editing must not allow a Manager/Owner to write server-owned verification or restriction state.
- Media RLS must validate entity membership/ownership, not trust a business ID in a client request without checking membership.
- Public Workplace RPCs must whitelist output fields rather than serializing entire database rows.

## Compatibility requirements

V2 must preserve these current contracts unless a migration deliberately replaces them with equivalent or stronger behavior:

- one account can be both a Worker and a Workplace operator;
- Owner/Manager capability model;
- self-business booking prevention;
- verified phone requirements on marketplace obligations where currently enforced;
- booking capacity and lifecycle rules;
- reconfirm/check-in/check-out timing;
- worker/business cancellation semantics;
- no-show rules;
- direct workplace-to-worker payment model;
- no-deposit policy/reporting;
- reviews/reports lifecycle;
- notifications and push privacy;
- Admin AAL2 verification controls;
- verification evidence privacy/retention;
- analytics privacy rules;
- current navigation/back behavior.

## Acceptance criteria

The V2 product direction is considered implemented when all of the following are true:

1. Anonymous visitors can browse open shifts from both verified and active unverified Workplaces.
2. An active unverified Workplace can publish but cannot exceed 3 future open shifts concurrently.
3. An active verified Workplace is not subject to that verification-based 3-shift limit.
4. A restricted Workplace cannot participate according to the approved enforcement contract.
5. Every public Shift clearly identifies and links to its Workplace.
6. Workplace Profile is publicly viewable without exposing contact/admin/verification-private data.
7. Workplace photos are optional and gracefully fall back when missing.
8. A Shift can optionally override its inherited Workplace image and location.
9. Shift Detail includes clear location/map affordance and an unverified trust notice when relevant.
10. A Worker acknowledges the unverified state once per Workplace before first booking there.
11. Worker Profile is not anonymously public.
12. Authorized Business users can view the approved Worker profile subset without seeing unrelated booking history or private account identity.
13. Workplace marketing media is public by intent; Worker and verification media remain private by intent.
14. Existing production Workplace/Shift/Worker records migrate without destructive reset or forced manual re-entry.
15. Existing booking, attendance, trust, notification, Account, navigation, and Admin verification regression suites remain green after the migration.

## Success hypothesis for beta

This V2 is successful if it reduces Business activation friction without materially weakening Worker trust.

The important beta questions become:

- Are more real Workplaces willing to post a first shift when verification is optional?
- Do Workers inspect Workplace information and still book unverified shifts when the listing is credible?
- Does Workplace imagery/location reduce uncertainty or support questions?
- Does optional verification become valuable enough that legitimate Workplaces choose it for credibility or to remove the 3-open-shift limit?
- Are abuse/report rates acceptable under the new unverified publishing model?

The feature should be judged by real marketplace behavior during Controlled Beta, not by profile completeness alone.

## Implementation checkpoint

Controlled Beta acquisition is intentionally paused while this V2 is designed and implemented.

After this design is approved in written form, the next artifact is a task-by-task implementation plan. Implementation should be sliced so the marketplace remains deployable between phases and the trust policy flip occurs only after the Worker-facing identity/location foundations are in production.
