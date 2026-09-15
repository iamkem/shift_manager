# ShiftHuế — Public Home Design

Date: 2026-09-15

## Goal

Create a public entry experience that helps a first-time visitor understand ShiftHuế within a few seconds while still exposing real open shifts immediately.

Public Home is not a marketing gate in front of the marketplace. It is a guided version of the existing public Worker feed for unauthenticated visitors.

The experience must answer three questions quickly:

1. What is ShiftHuế?
2. What can I do here right now?
3. Where do I go if I need workers instead of looking for a shift?

The implementation must preserve the current navigation contract, public shift-detail access, booking flow, Business onboarding flow, and authenticated Worker experience.

## Product decision

Use a **hybrid Public Home**:

- unauthenticated `/` → Public Home with product explanation and real open shifts;
- authenticated `/` → existing Worker feed;
- public shift details remain available at `/shifts/<shiftId>`;
- booking still asks for authentication only when the user takes the booking action;
- Business CTAs lead into the existing `/business` flow.

Do not introduce a separate `/home`, `/jobs`, `/for-business`, or role-selection route in this phase.

## Why this direction

ShiftHuế is still a small local marketplace. The homepage should build trust by showing the real product rather than by claiming scale.

The design therefore favors:

- real shift cards over stock photography;
- clear pay/time/workplace information over generic benefit statements;
- short guidance over a long landing page;
- two clear intents — find a shift or post a shift — without forcing a role choice;
- verification and transparent shift information as trust signals;
- existing navigation and booking behavior over a route rewrite.

The public experience must not feel like a startup pitch, a traditional job board, or a SaaS marketing site.

## Product principles

- **Show the product early.** Open shifts appear near the top of the page.
- **Do not gate browsing.** Visitors can browse, filter, and open shift details before signing in.
- **Ask for identity only at the action boundary.** Authentication is required when booking a shift or entering Business workflows that require an account.
- **Use local, direct Vietnamese.** Avoid English product vocabulary and translated HR terminology.
- **Do not fake social proof.** No invented testimonials, user counts, partner logos, fill rates, or marketplace statistics.
- **Do not amplify low marketplace volume.** Anonymous hero content does not emphasize the total number of open shifts.
- **Preserve one-account behavior.** A user may both take shifts and manage a workplace; Public Home does not force a permanent Worker/Business role.
- **Keep Public Home useful on mobile first.** The first open-shift content should be reachable after only a short scroll.
- **Reuse real product UI.** Shift cards, filters, auth, booking, and Business onboarding remain first-party product surfaces rather than duplicated landing-page versions.

## Scope

### In scope

- Public Home for unauthenticated visitors on `/`.
- Hero with Worker and Business entry actions.
- Compact trust strip.
- Real open-shift browsing with existing filters and ShiftCard presentation.
- Public shift-detail navigation.
- Short “how ShiftHuế works” section for both sides of the marketplace.
- Final Business CTA.
- Anonymous topbar Business CTA.
- Intent-preserving auth entry for booking and Business workflows.
- Public Home analytics needed for controlled beta evaluation.
- Responsive desktop and mobile layouts.
- Loading, error, filtered-empty, and marketplace-empty states.
- Accessibility and keyboard behavior consistent with existing ShiftHuế patterns.

### Explicitly out of scope

- Separate marketing routes such as `/home`, `/for-business`, or `/about`.
- A role picker during signup.
- Testimonials or customer-logo sections.
- Fake or manually curated marketplace statistics.
- Search by district, map view, geolocation, or distance sorting.
- SEO content pages, blog, FAQ library, or content marketing.
- Referral flows.
- Pricing/monetization presentation.
- Business subscription plans.
- Public reviews or Worker profiles.
- A redesigned authenticated Worker feed.
- A redesign of shift-detail information architecture.
- Account MVP work.
- New Business onboarding states.

## Route and authentication behavior

### `/`

The route remains `feed` in the existing navigation model.

Rendering depends on session state:

```text
route.kind === 'feed'
        │
        ├── no session  ──► PublicHome
        │
        └── session     ──► existing ShiftFeed
```

This is deliberately a rendering decision rather than a routing decision.

Benefits:

- `buildFeedUrl()` remains unchanged;
- `/?job=...` remains valid;
- `/shifts/<shiftId>` remains unchanged;
- existing back fallbacks remain correct;
- authenticated users do not gain an extra landing screen;
- production deep links and notification destinations are unaffected.

### Public shift details

An unauthenticated visitor may:

- open `/shifts/<shiftId>`;
- see the same core shift details available today;
- go back to the same public feed/filter context;
- click `Đặt ca này`.

Clicking `Đặt ca này` uses the existing booking/auth flow. The current `pendingBooking` behavior already preserves the booking intent across authentication and should remain the authoritative mechanism.

The auth context shown to the user should explain the immediate reason for signing in:

- heading/context: `Đăng nhập để đặt ca này`;
- supporting copy: `Bạn sẽ quay lại đúng ca này sau khi đăng nhập.`

No separate booking-intent store is required unless implementation evidence shows the existing mechanism cannot support the copy cleanly.

### Business intent

The following anonymous actions share the same destination intent:

- topbar `Đăng ca`;
- hero `Tôi cần người làm`;
- final CTA `Đăng ca cần người`.

The cleanest flow is:

1. navigate to `/business`;
2. open auth if there is no session;
3. leave the route at `/business` while auth is open;
4. after authentication, the existing Business route naturally resolves to onboarding or the relevant dashboard state.

This preserves intent without adding a general-purpose pending-intent framework.

Auth context for this flow reads `Đăng nhập để đăng ca` rather than a generic “continue” message.

`AuthModal` gains a narrow optional presentation context such as `generic | book_shift | business`. This context changes heading/supporting copy only; it must not own navigation or post-auth business logic. `App` remains responsible for selecting the context from the user action that opened auth.

## Information architecture

Public Home is ordered by product value, not by marketing convention.

```text
Topbar
Hero
Trust strip
Open shifts at Huế
How ShiftHuế works
Business CTA
Minimal footer
```

The open-shift section appears before the explanatory “how it works” content because real inventory is the strongest proof that the product is useful.

## Topbar

### Anonymous content

- ShiftHuế brand.
- Current area: `Huế`.
- `Đăng ca` action.
- `Đăng nhập` action.

### Behavior

- Brand still navigates to `/`.
- `Đăng ca` enters the Business intent flow described above.
- `Đăng nhập` opens generic auth without changing the current route.

### Mobile

Keep the header compact. Do not add a hamburger menu or extra navigation categories for Public Home MVP.

If width is constrained, visual priority is:

1. brand;
2. login/account action;
3. Business CTA;
4. location label.

The implementation should follow existing mobile topbar conventions rather than introduce a second header system.

## Hero

### Approved copy

Eyebrow:

`Ca làm linh hoạt tại Huế`

Heading:

`Rảnh ca nào, làm ca đó.`

Supporting copy:

`Xem rõ công việc, thời gian và tiền công trước khi nhận ca.`

Primary CTA:

`Xem ca đang mở`

Secondary CTA:

`Tôi cần người làm`

### Primary CTA behavior

`Xem ca đang mở` scrolls to the open-shift section on the same page.

It does not:

- open auth;
- navigate to another route;
- reset the current job filter.

Use normal focus-safe in-page navigation behavior. Reduced-motion users must not be forced through animated scrolling.

### Secondary CTA behavior

`Tôi cần người làm` enters the `/business` intent flow.

### Hero visual

For MVP, do not add a separate decorative hero illustration or mock shift-card composition. The real open-shift inventory immediately below the trust strip is the product visual proof.

Rules:

- no stock-photo people;
- no invented businesses presented as real production listings;
- no fake marketplace counts;
- no testimonial-style quotes;
- no large illustration that pushes actual shifts far below the fold.

This keeps the hero compact and avoids maintaining a second, decorative representation of shift data.

### Mobile

The hero must stay compact. It should not consume a full viewport.

The user should reach the beginning of `Ca đang mở` after roughly one short scroll on common iPhone-sized screens.

## Trust strip

Approved messages:

- `Rõ tiền công trước khi nhận`
- `Nơi làm việc đã xác minh`
- `Không thu phí đặt ca`

The strip is reassurance, not a marketing-card grid.

Use a quiet horizontal/stacked treatment consistent with existing design tokens. Icons are optional and should not dominate the text.

Do not add claims such as `an toàn`, `uy tín`, `nhanh chóng`, or guaranteed availability.

## Open-shift section

### Heading

Kicker:

`Ca làm tại Huế`

Heading:

`Ca đang mở`

Anonymous Public Home does not use `Ca dành cho bạn`, because the product is not personalizing results at this stage.

### Inventory

Use the same production `feedItems` data source used by the existing Worker feed.

Use the existing `ShiftCard` component for each listing.

Public Home must not maintain a second representation of shift data.

### Filtering

Use the existing Worker job filters and existing `?job=` route query.

Changing a filter:

- updates the canonical feed URL using the existing navigation builder;
- resets any local “show more” state;
- does not require authentication.

### Count

Do not show total open-shift count in the Public Home hero.

For MVP, omit the count from the Public Home section as well unless visual implementation clearly needs it for orientation. Inventory itself is sufficient.

The authenticated feed may retain its existing count behavior.

### Pagination/show more

Reuse the existing small-feed strategy rather than creating infinite scroll.

If the current Worker feed shows a bounded initial number and `Xem thêm`, Public Home should follow the same interaction unless extracting shared behavior makes a simpler equivalent preferable.

### Loading state

`Đang tải ca đang mở…`

Do not replace the whole homepage with a loader. Hero/trust content remains visible while inventory loads.

### Data-load error

Heading:

`Chưa tải được danh sách ca`

Supporting copy:

`Thử lại sau một chút nhé.`

Action:

`Thử lại`

### Marketplace empty state

When there are zero open shifts before applying a job filter:

Heading:

`Chưa có ca nào đang mở`

Supporting copy:

`Bạn có thể quay lại sau để xem ca mới.`

The rest of Public Home remains visible, including the Business CTA.

### Filtered empty state

When inventory exists but the selected category has no result:

Heading:

`Không có ca phù hợp với lựa chọn này`

Supporting copy:

`Thử xem loại công việc khác.`

This state must be distinguishable from an actually empty marketplace.

## “How ShiftHuế works” section

Heading:

`Dùng ShiftHuế rất đơn giản`

The section contains two compact paths.

### Find-a-shift path

Title:

`Bạn muốn tìm ca`

Steps:

1. **Xem ca** — `Xem công việc, giờ làm và tiền công.`
2. **Chọn ca phù hợp** — `Nhận ca hợp với thời gian của bạn.`
3. **Đi làm** — `Hoàn thành ca và nhận tiền công trực tiếp từ nơi làm việc.`

### Need-workers path

Title:

`Bạn cần người làm`

Steps:

1. **Đăng ca** — `Ghi rõ việc cần làm, thời gian và tiền công.`
2. **Có người nhận ca** — `Theo dõi những người đã nhận ca.`
3. **Hoàn tất ca** — `Xác nhận khi công việc đã xong.`

### Language rules

Do not use these terms in this surface:

- Worker;
- Business;
- Marketplace;
- Matching;
- ứng viên;
- nhà tuyển dụng;
- workforce;
- nguồn lực;
- tối ưu nhân sự.

`Nhận ca` is preferred over `ứng tuyển` because it reflects the ShiftHuế interaction model.

## Final Business CTA

Eyebrow:

`Dành cho nơi làm việc`

Heading:

`Thiếu người cho một ca?`

Body:

`Đăng công việc, thời gian và tiền công. Người phù hợp tại Huế có thể nhận ca.`

Primary CTA:

`Đăng ca cần người`

Supporting note:

`Chỉ đăng được ca sau khi nơi làm việc được xác minh.`

This note should present verification as a trust requirement, not as backend/process jargon.

## Footer

MVP footer copy:

`ShiftHuế — Ca làm linh hoạt tại Huế`

Only link to destinations that actually exist and are ready for users.

Do not add placeholder Terms, Privacy, About, Blog, social-media, or support links simply to make the footer look complete.

## Component architecture

`App.tsx` is already large. Public Home should not add another full page inline.

Recommended boundaries:

### `PublicHome`

A new focused component responsible for:

- hero;
- trust strip;
- open-shift section composition;
- how-it-works section;
- Business CTA;
- footer.

Inputs should remain product-level and narrow, for example:

- feed items;
- loading/error state;
- active job filter;
- filter callback;
- open-shift callback;
- retry callback;
- Business-intent callback.

It should not own Supabase calls, session state, router internals, auth state, or booking mutations.

### Shared shift-browse UI

Extract a small shared `ShiftBrowseSection` instead of duplicating the existing filtering/list/show-more logic between `ShiftFeed` and `PublicHome`.

The shared component owns only:

- filtering the supplied feed items by the active job filter;
- filter controls;
- bounded initial results plus the existing show-more behavior;
- `ShiftCard` rendering;
- loading, retry, marketplace-empty, and filtered-empty presentation.

It receives copy/configuration needed for the authenticated feed versus Public Home, but it does not own routing, Supabase calls, session state, booking state, or analytics.

`ShiftFeed` remains the authenticated wrapper around its existing hero plus `ShiftBrowseSection`.

`PublicHome` owns its hero, trust strip, how-it-works content, Business CTA, footer, and one `ShiftBrowseSection` instance.

Preserve `ShiftCard` as the canonical listing card. Do not create `PublicShiftCard`.

### `App`

`App` remains responsible for:

- choosing Public Home vs authenticated ShiftFeed;
- navigation callbacks;
- auth overlays;
- Business intent navigation;
- feed data lifecycle;
- analytics dispatch.

## Data flow

```text
Supabase open-shift RPC
        │
        ▼
   App feedItems
        │
        ├── authenticated + route feed ──► ShiftFeed
        │
        └── anonymous + route feed ──────► PublicHome
                                              │
                                              └── ShiftCard
                                                    │
                                                    ▼
                                            /shifts/<shiftId>
```

No new API or database table is required for Public Home content.

## Analytics

Public Home must be measurable during controlled beta, but analytics should remain small and privacy-safe.

### Required events

Add enough analytics to distinguish public-home discovery from the existing authenticated feed funnel.

Approved event concepts:

- `public_home_viewed`
- `public_home_worker_cta_clicked`
- `public_home_business_cta_clicked`
- existing `shift_viewed`
- existing `booking_cta_clicked`

A separate generic `auth_opened` event is not required for this phase unless the implementation plan finds a clean way to distinguish actionable auth intent without creating noisy analytics.

Booking success can continue to be inferred from domain data rather than adding a client-only “success” analytics event.

### Event semantics

`public_home_viewed`:

- anonymous only;
- fires once per route activation using the existing route-key/session approach;
- does not refire because loading state or component state changes;
- replaces `feed_viewed` for the anonymous `/` experience, so one route activation never records both events.

Authenticated `/` keeps the existing `feed_viewed` event.

`public_home_worker_cta_clicked`:

- emitted when `Xem ca đang mở` is deliberately clicked;
- no shift id.

`public_home_business_cta_clicked`:

- emitted for Public Home Business-intent CTAs;
- carries no CTA-source dimension in MVP; all Public Home Business CTA surfaces count as the same event.

### Backend constraint

The current analytics migration explicitly whitelists event names. Public Home analytics therefore requires a migration that expands the allowed event-name set and any relevant funnel reporting RPCs.

Do not silently drop new events on the client while leaving the server whitelist unchanged.

### Beta questions this data should answer

- Do anonymous visitors understand enough to move from Public Home into actual shifts?
- Are users primarily interested in finding work or posting work?
- Do visitors open shift details after seeing Public Home?
- Do they reach booking intent after viewing a shift?

The analytics phase should not attempt attribution, ad tracking, demographic profiling, or cross-site tracking.

## Responsive behavior

### Desktop

- Hero may use a two-column composition.
- Main text/CTA remains visually dominant.
- Real shift inventory remains visible near the top of the page.
- How-it-works paths may sit side-by-side.
- Final Business CTA can use a wider panel treatment.

### Mobile

Order remains:

1. compact hero;
2. hero CTAs;
3. trust strip;
4. open shifts;
5. how-it-works;
6. Business CTA;
7. footer.

Do not move explanatory content above inventory on mobile.

Touch targets follow current ShiftHuế minimum sizing and existing button styles.

Avoid horizontally scrolling marketing carousels.

## Visual direction

Public Home must look like ShiftHuế, not like a new microsite.

Keep:

- existing typography hierarchy;
- existing color tokens;
- existing button language;
- existing card radius/shadow conventions;
- restrained use of accent color;
- the current light, practical local-service feel.

Avoid:

- large gradients;
- glassmorphism as the dominant treatment;
- stock photography;
- generic 3D illustrations;
- oversized SaaS hero sections;
- rotating carousels;
- decorative metrics;
- dense icon-card grids.

## Accessibility

- Hero CTAs use real buttons/links with clear accessible names.
- In-page `Xem ca đang mở` movement respects reduced-motion preferences.
- Trust messages do not rely on icon color alone.
- Shift filtering keeps `aria-pressed` or equivalent existing semantics.
- Section headings maintain a logical hierarchy.
- Decorative UI-card compositions are hidden from assistive technology unless they contain meaningful real information.
- Focus remains visible using existing focus styles.
- Auth/modal focus management remains owned by existing overlay behavior.

## Error and edge cases

### Session resolves after initial load

Avoid a visible Public Home → Worker Feed flash if auth session restoration is still pending.

Rendering should respect the existing auth/session readiness state. Public Home should only be treated as the anonymous experience once auth initialization has resolved.

### Feed fails while Public Home loads

Keep hero, trust, explanatory content, and Business CTA visible. Only the inventory section enters its error state.

### Zero inventory

Do not hide or collapse Public Home. Use the approved marketplace-empty state and leave the Business CTA visible.

### Deep-linked shift disappears

Keep the existing `/shifts/<id>` missing-shift behavior. Public Home does not add a parallel fallback.

### User authenticates from Public Home without a pending action

Remain on the current route. Because `/` becomes authenticated ShiftFeed, the page naturally transitions into the Worker product after login.

### User authenticates from Business CTA

Remain on `/business` and continue into existing onboarding/dashboard behavior.

### User authenticates after booking CTA

Keep the existing pending-booking continuation and return to the intended shift/booking flow.

## Security and privacy

Public Home does not make any currently private data public.

It may only use fields already exposed by the public open-shift RPC and current public `ShiftCard`/shift-detail UI.

Do not expose:

- Worker identities;
- booking rosters;
- Business owner/manager contact details;
- phone numbers;
- verification evidence;
- internal verification status details;
- reviews/reports;
- admin data.

Analytics remains first-party and uses the existing anonymous analytics-session design.

## Testing strategy

### Domain/navigation regression

Add tests proving:

- `/` remains the existing `feed` route;
- no new home route is introduced;
- `/shifts/<id>` back fallback still resolves to the Worker feed URL/filter;
- Business CTA uses `/business` rather than inventing a marketing route.

### Public Home rendering tests

Cover:

- anonymous feed renders Public Home after auth readiness;
- authenticated feed renders existing ShiftFeed;
- approved Vietnamese hero/trust/Business copy is present;
- no prohibited startup/HR copy is introduced;
- real `ShiftCard` usage is retained;
- filtered empty and true marketplace-empty states are distinct;
- loading/error states do not suppress the whole homepage.

### Intent tests

Cover:

- public booking CTA still enters the existing auth/pending-booking flow;
- Business CTA lands on `/business` and can open auth without losing route intent;
- normal login at `/` does not accidentally route the user to Business.

### Analytics tests

Cover:

- Public Home view fires only for anonymous Public Home route activation;
- CTA analytics names are accepted by both TypeScript and SQL whitelist;
- existing feed/shift/booking analytics still work;
- no caller-supplied user id is introduced.

### Visual/manual QA

Check at minimum:

- desktop normal-width browser;
- narrow mobile viewport;
- iPhone Home Screen PWA layout;
- anonymous initial load;
- anonymous → shift detail → back;
- anonymous → booking → auth;
- anonymous → Business CTA → auth → Business flow;
- empty inventory;
- filter with no matches;
- long Vietnamese shift/business names;
- keyboard navigation and visible focus.

Full repository tests, TypeScript checking, production build, and `git diff --check` are required before implementation is considered complete.

## Rollout and success criteria

Public Home is ready for controlled beta when:

- a first-time anonymous visitor can understand that ShiftHuế offers flexible shifts in Huế without signing in;
- real open shifts are visible and browsable immediately;
- a visitor can distinguish the find-work and need-workers paths;
- the Worker booking flow still asks for auth only at booking intent;
- Business intent survives auth and reaches the existing Business flow;
- authenticated users still enter the current Worker feed directly;
- existing navigation/deep links remain unchanged;
- no fake social proof or unsupported trust claim appears;
- the experience is compact and usable on mobile;
- Public Home funnel events are measurable in the existing first-party analytics system;
- production smoke confirms no regression to booking, Business onboarding, or route back behavior.

## Future considerations, not part of this phase

The following may be revisited after controlled beta provides evidence:

- richer Business acquisition page;
- SEO/indexable category pages;
- district/location discovery;
- testimonials from real completed marketplace interactions;
- real aggregate marketplace metrics;
- public trust/review summaries;
- improved search;
- referral loops;
- dedicated acquisition campaigns and landing variants.

These should be driven by observed beta behavior rather than added preemptively.
