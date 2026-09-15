# Public Home Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a compact Public Home for unauthenticated visitors at `/` that explains ShiftHuế, exposes real open shifts immediately, preserves current Worker/Business flows, and adds first-party beta analytics for the new entry funnel.

**Architecture:** Keep `/` as the existing `feed` route and switch rendering by resolved auth state: anonymous visitors receive a new `PublicHome`, authenticated users keep `ShiftFeed`. Extract the existing filter/list/show-more behavior into a shared `ShiftBrowseSection`, keep `ShiftCard` canonical, and let `App` continue owning data, routing, auth overlays, booking intent, Business intent, and analytics dispatch. Extend the existing analytics event whitelist with Public Home events and add one admin-only session funnel RPC rather than introducing a new analytics subsystem.

**Tech Stack:** React + TypeScript, Vite, Supabase/Postgres migrations and RPCs, existing custom navigation layer, Node test runner, CSS in `src/styles.css`.

**Spec:** `docs/superpowers/specs/2026-09-15-public-home-design.md`

## Global Constraints

- Unauthenticated `/` renders Public Home; authenticated `/` renders the existing Worker feed.
- `/` remains `route.kind === 'feed'`; do not add `/home`, `/jobs`, `/for-business`, or a role-picker route.
- `/shifts/<shiftId>` remains public and existing back/filter behavior must not change.
- Browsing, filtering, and opening shift details remain available without authentication.
- Authentication is required only at the action boundary: booking or Business workflow.
- Business CTAs all enter the existing `/business` flow and preserve that route while auth is open.
- Existing `pendingBooking` remains the authoritative booking-intent continuation mechanism.
- A single account may both take shifts and manage a workplace; do not persist a Worker/Business role choice.
- `ShiftCard` remains the canonical listing card; do not create `PublicShiftCard`.
- Extract and reuse one `ShiftBrowseSection`; do not duplicate filter/list/show-more logic between Public Home and Worker feed.
- Public Home uses real `feedItems`; no new content API or table is required.
- Do not show fake testimonials, partner logos, marketplace statistics, availability claims, or unsupported trust claims.
- Do not emphasize total open-shift count on Public Home.
- Approved Vietnamese copy from the spec is authoritative; avoid Worker, Business, Marketplace, Matching, ứng viên, nhà tuyển dụng, workforce, nguồn lực, and tối ưu nhân sự in the Public Home UI.
- No decorative stock-photo/illustration hero; real shift inventory is the visual proof.
- Public Home must remain compact on mobile; open shifts come before “how it works”.
- Public Home analytics remain first-party, privacy-safe, and carry no caller-supplied user id.
- New analytics events: `public_home_viewed`, `public_home_worker_cta_clicked`, `public_home_business_cta_clicked`.
- Public Home route activation must emit either `public_home_viewed` or existing `feed_viewed`, never both.
- Full repository tests, TypeScript checking, production build, and `git diff --check` are required before completion.

---

## File Structure

### Create

- `src/components/ShiftBrowseSection.tsx` — shared open-shift filter/list/show-more/state UI used by both Worker feed and Public Home.
- `src/components/PublicHome.tsx` — anonymous `/` composition: hero, trust strip, shared browse section, how-it-works, final Business CTA, footer.
- `tests/public-home-ui.test.ts` — source-level product/copy/integration regression coverage for Public Home and shared browse behavior.
- `supabase/migrations/20260915210000_public_home_analytics.sql` — expand analytics event whitelist, replace event shape guard, add admin-only Public Home session funnel RPC.

### Modify

- `src/App.tsx` — import new components, remove inline browse duplication, choose PublicHome vs ShiftFeed after auth readiness, add anonymous topbar `Đăng ca`, preserve Business auth intent, wire Public Home analytics callbacks.
- `src/components/AuthModal.tsx` — accept a narrow presentation context and render context-specific heading/supporting text without owning navigation.
- `src/domain/analytics.ts` — add Public Home event types/helpers and make route analytics audience-aware so anonymous `/` and authenticated `/` emit different events.
- `src/styles.css` — shared browse extraction compatibility plus Public Home desktop/mobile styles using existing design tokens.
- `tests/analytics.test.ts` — route audience and CTA analytics unit tests.
- `tests/analytics-data.test.ts` — RPC payload coverage for new no-shift events.
- `tests/navigation-integration.test.ts` — prove `/` route contract stays intact and Business intent uses `/business`.
- `tests/e1-product-polish.test.ts` — Public Home/Auth copy guard against technical/HR/startup wording where appropriate.

---

### Task 1: Extract the shared shift browser without changing authenticated Worker behavior

**Files:**
- Create: `src/components/ShiftBrowseSection.tsx`
- Modify: `src/App.tsx` around current `ShiftFeed` implementation and feed constants
- Test: `tests/public-home-ui.test.ts`
- Test: existing `tests/e1-product-polish.test.ts`

**Interfaces:**
- Consumes: `ShiftFeedItem` from `src/data/supabaseData.ts`, `WorkerJobFilter` from `src/domain/navigation.ts`, existing `ShiftCard`.
- Produces:

```ts
export interface ShiftBrowseCopy {
  kicker: string
  heading: string
  loading: string
  loadErrorHeading: string
  loadErrorBody?: string
  marketplaceEmptyHeading: string
  marketplaceEmptyBody: string
  filteredEmptyHeading: string
  filteredEmptyBody: string
  showCount: boolean
}

export interface ShiftBrowseSectionProps {
  items: ShiftFeedItem[]
  loading: boolean
  errorMessage: string | null
  filter: WorkerJobFilter
  copy: ShiftBrowseCopy
  onFilterChange: (filter: WorkerJobFilter) => void
  onOpenShift: (item: ShiftFeedItem) => void
  onRetry: () => void
  sectionId?: string
}

export function ShiftBrowseSection(props: ShiftBrowseSectionProps): JSX.Element
```

- `ShiftFeed` remains an App-local wrapper for now, but its filter/list/state markup must delegate to `ShiftBrowseSection`.

- [ ] **Step 1: Write the failing shared-browse source test**

Create `tests/public-home-ui.test.ts` with a first test that proves the shared component exists, owns filtering/show-more, and uses `ShiftCard` while `App.tsx` no longer owns duplicate card-list logic.

```ts
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import test from 'node:test'

const appSource = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8')
const browseUrl = new URL('../src/components/ShiftBrowseSection.tsx', import.meta.url)
const publicHomeUrl = new URL('../src/components/PublicHome.tsx', import.meta.url)
const browseSource = existsSync(browseUrl) ? readFileSync(browseUrl, 'utf8') : ''
const publicHomeSource = existsSync(publicHomeUrl) ? readFileSync(publicHomeUrl, 'utf8') : ''

test('worker feed delegates reusable shift browsing to one shared component', () => {
  assert.match(appSource, /<ShiftBrowseSection/)
  assert.match(browseSource, /items\.filter/)
  assert.match(browseSource, /WORKER_FEED_PAGE_SIZE\s*=\s*8/)
  assert.match(browseSource, /<ShiftCard/)
  assert.match(browseSource, /aria-pressed=\{filter === item\.value\}/)
  assert.match(browseSource, /setShowAll\(false\)/)

  const shiftFeed = appSource.slice(
    appSource.indexOf('function ShiftFeed'),
    appSource.indexOf('interface ShiftDetailProps'),
  )
  assert.doesNotMatch(shiftFeed, /visibleItems\.map/)
  assert.doesNotMatch(shiftFeed, /<ShiftCard/)
})
```

- [ ] **Step 2: Run the new test and verify RED**

Run:

```bash
node --test tests/public-home-ui.test.ts
```

Expected: FAIL on the `browseSource` assertions with an empty source string because `src/components/ShiftBrowseSection.tsx` does not exist yet; the test process itself must not crash with `ENOENT`.

- [ ] **Step 3: Implement `ShiftBrowseSection` with current behavior preserved**

Create `src/components/ShiftBrowseSection.tsx`. Move the existing filter definitions and page-size constant with the behavior they serve, rather than exporting page-specific UI state from `App.tsx`.

Core implementation shape:

```tsx
import { useState } from 'react'
import type { ShiftFeedItem } from '../data/supabaseData.ts'
import type { WorkerJobFilter } from '../domain/navigation.ts'
import { ShiftCard } from './ShiftCard.tsx'

const WORKER_FEED_PAGE_SIZE = 8

const filters: Array<{ value: WorkerJobFilter; label: string }> = [
  { value: 'all', label: 'Tất cả' },
  { value: 'service', label: 'Phục vụ' },
  { value: 'kitchen_support', label: 'Phụ bếp' },
  { value: 'event_setup', label: 'Chuẩn bị sự kiện' },
  { value: 'event_staff', label: 'Sự kiện' },
]

export interface ShiftBrowseCopy {
  kicker: string
  heading: string
  loading: string
  loadErrorHeading: string
  loadErrorBody?: string
  marketplaceEmptyHeading: string
  marketplaceEmptyBody: string
  filteredEmptyHeading: string
  filteredEmptyBody: string
  showCount: boolean
}

export interface ShiftBrowseSectionProps {
  items: ShiftFeedItem[]
  loading: boolean
  errorMessage: string | null
  filter: WorkerJobFilter
  copy: ShiftBrowseCopy
  onFilterChange: (filter: WorkerJobFilter) => void
  onOpenShift: (item: ShiftFeedItem) => void
  onRetry: () => void
  sectionId?: string
}

export function ShiftBrowseSection({
  items,
  loading,
  errorMessage,
  filter,
  copy,
  onFilterChange,
  onOpenShift,
  onRetry,
  sectionId,
}: ShiftBrowseSectionProps) {
  const [showAll, setShowAll] = useState(false)
  const matchingItems = items
    .filter((item) => filter === 'all' || item.shift.jobType === filter)
    .sort((left, right) => new Date(left.shift.startsAt).getTime() - new Date(right.shift.startsAt).getTime())
  const visibleItems = showAll ? matchingItems : matchingItems.slice(0, WORKER_FEED_PAGE_SIZE)
  const marketplaceEmpty = !loading && !errorMessage && items.length === 0
  const filteredEmpty = !loading && !errorMessage && items.length > 0 && matchingItems.length === 0

  const headingId = `${sectionId ?? 'available-shifts'}-title`

  return (
    <section className="shift-section" id={sectionId} aria-labelledby={headingId}>
      <div className="section-heading">
        <div>
          <p className="section-kicker">{copy.kicker}</p>
          <h2 id={headingId} tabIndex={sectionId ? -1 : undefined}>{copy.heading}</h2>
        </div>
        {copy.showCount ? <span className="section-count">{matchingItems.length} ca</span> : null}
      </div>

      <div className="filter-row" aria-label="Lọc theo công việc">
        {filters.map((item) => (
          <button
            className={`filter-chip${filter === item.value ? ' filter-chip--active' : ''}`}
            type="button"
            key={item.value}
            aria-pressed={filter === item.value}
            onClick={() => {
              setShowAll(false)
              onFilterChange(item.value)
            }}
          >
            {item.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="data-state"><strong>{copy.loading}</strong></div>
      ) : errorMessage ? (
        <div className="data-state data-state--error">
          <strong>{copy.loadErrorHeading}</strong>
          <span>{copy.loadErrorBody ?? errorMessage}</span>
          <button className="secondary-button" type="button" onClick={onRetry}>Thử lại</button>
        </div>
      ) : marketplaceEmpty ? (
        <div className="data-state">
          <strong>{copy.marketplaceEmptyHeading}</strong>
          <span>{copy.marketplaceEmptyBody}</span>
        </div>
      ) : filteredEmpty ? (
        <div className="data-state">
          <strong>{copy.filteredEmptyHeading}</strong>
          <span>{copy.filteredEmptyBody}</span>
        </div>
      ) : (
        <>
          <div className="shift-list">
            {visibleItems.map((item) => (
              <ShiftCard
                key={item.shift.id}
                shift={item.shift}
                business={item.business}
                remainingSlots={item.remainingSlots}
                onOpen={() => onOpenShift(item)}
              />
            ))}
          </div>
          {matchingItems.length > WORKER_FEED_PAGE_SIZE ? (
            <button
              className="secondary-button worker-feed-more"
              type="button"
              onClick={() => setShowAll((current) => !current)}
            >
              {showAll ? 'Thu gọn' : `Xem thêm ${matchingItems.length - WORKER_FEED_PAGE_SIZE} ca`}
            </button>
          ) : null}
        </>
      )}
    </section>
  )
}
```

Important implementation details:

- keep the existing item sort order;
- reset `showAll` when the filter changes;
- use `items.length === 0` to distinguish an empty marketplace from a filtered empty result;
- `copy.showCount` controls only the small section count, not filtering or pagination;
- do not move routing into this component.

Update `ShiftFeed` in `App.tsx` to render its existing hero and then:

```tsx
<ShiftBrowseSection
  items={items}
  loading={loading}
  errorMessage={errorMessage}
  filter={filter}
  copy={workerFeedBrowseCopy}
  onFilterChange={onFilterChange}
  onOpenShift={onOpenShift}
  onRetry={onRetry}
/>
```

Define `workerFeedBrowseCopy` near `ShiftFeed` with the current authenticated labels so this extraction causes no visible product change in Task 1:

```ts
const workerFeedBrowseCopy: ShiftBrowseCopy = {
  kicker: 'Ca dành cho bạn',
  heading: 'Ca sắp tới',
  loading: 'Đang tải các ca đang mở…',
  loadErrorHeading: 'Chưa tải được ca',
  marketplaceEmptyHeading: 'Không có ca phù hợp với bộ lọc này',
  marketplaceEmptyBody: 'Thử chọn loại công việc khác.',
  filteredEmptyHeading: 'Không có ca phù hợp với bộ lọc này',
  filteredEmptyBody: 'Thử chọn loại công việc khác.',
  showCount: true,
}
```

Leave `loadErrorBody` undefined for the authenticated feed so the shared component continues to show the existing `errorMessage`; Public Home will provide its intentionally quieter fixed error body.

- [ ] **Step 4: Run targeted tests**

Run:

```bash
node --test tests/public-home-ui.test.ts tests/e1-product-polish.test.ts
npm run typecheck
```

Expected: PASS; authenticated feed source still contains its current hero copy, while shared browse behavior is now centralized.

- [ ] **Step 5: Commit the extraction**

```bash
git add src/components/ShiftBrowseSection.tsx src/App.tsx tests/public-home-ui.test.ts
git commit -m "refactor: share shift browsing UI"
```

---

### Task 2: Build the Public Home component and responsive visual treatment

**Files:**
- Create: `src/components/PublicHome.tsx`
- Modify: `src/styles.css`
- Modify: `tests/public-home-ui.test.ts`
- Test: `tests/e1-product-polish.test.ts`

**Interfaces:**
- Consumes: `ShiftBrowseSection`, `ShiftFeedItem`, `WorkerJobFilter`.
- Produces:

```ts
export interface PublicHomeProps {
  items: ShiftFeedItem[]
  loading: boolean
  errorMessage: string | null
  filter: WorkerJobFilter
  onFilterChange: (filter: WorkerJobFilter) => void
  onOpenShift: (item: ShiftFeedItem) => void
  onRetry: () => void
  onWorkerCta: () => void
  onBusinessIntent: () => void
}

export function PublicHome(props: PublicHomeProps): JSX.Element
```

- The open-shift section id is `public-open-shifts` so the hero CTA can focus/scroll to a stable target.

- [ ] **Step 1: Add failing Public Home copy/structure tests**

Append to `tests/public-home-ui.test.ts` using the `publicHomeSource` fallback declared in Task 1:

```ts
test('public home leads with approved local copy and real shift inventory', () => {
  assert.match(publicHomeSource, /Ca làm linh hoạt tại Huế/)
  assert.match(publicHomeSource, /Rảnh ca nào, làm ca đó\./)
  assert.match(publicHomeSource, /Xem rõ công việc, thời gian và tiền công trước khi nhận ca\./)
  assert.match(publicHomeSource, /Xem ca đang mở/)
  assert.match(publicHomeSource, /Tôi cần người làm/)
  assert.match(publicHomeSource, /Rõ tiền công trước khi nhận/)
  assert.match(publicHomeSource, /Nơi làm việc đã xác minh/)
  assert.match(publicHomeSource, /Không thu phí đặt ca/)
  assert.match(publicHomeSource, /<ShiftBrowseSection/)
  assert.match(publicHomeSource, /sectionId="public-open-shifts"/)
})

test('public home keeps real inventory before explanatory and business sections', () => {
  const browse = publicHomeSource.indexOf('<ShiftBrowseSection')
  const how = publicHomeSource.indexOf('Dùng ShiftHuế rất đơn giản')
  const business = publicHomeSource.indexOf('Thiếu người cho một ca?')
  assert.ok(browse >= 0 && how > browse && business > how)
})

test('public home avoids fake social proof and user-facing HR or SaaS wording', () => {
  assert.doesNotMatch(publicHomeSource, /testimonials?|10\.000|logo đối tác/i)
  assert.doesNotMatch(publicHomeSource, /['"`](ứng viên|nhà tuyển dụng|workforce|nguồn lực|tối ưu nhân sự)['"`]/i)
  assert.doesNotMatch(publicHomeSource, />\s*(Worker|Business|Marketplace|Matching)\s*</i)
})
```

- [ ] **Step 2: Run test and verify RED**

Run:

```bash
node --test tests/public-home-ui.test.ts
```

Expected: FAIL on Public Home source assertions with `publicHomeSource === ''`; the test runner must stay healthy rather than erroring on a missing file.

- [ ] **Step 3: Implement `PublicHome` with approved copy**

Create `src/components/PublicHome.tsx` with this composition order:

```tsx
<main className="page-container public-home">
  <section className="public-home__hero" aria-labelledby="public-home-title">
    <div>
      <p className="eyebrow">Ca làm linh hoạt tại Huế</p>
      <h1 id="public-home-title">Rảnh ca nào, làm ca đó.</h1>
      <p>Xem rõ công việc, thời gian và tiền công trước khi nhận ca.</p>
      <div className="public-home__hero-actions">
        <button type="button" className="primary-button" onClick={onWorkerCta}>Xem ca đang mở</button>
        <button type="button" className="secondary-button" onClick={onBusinessIntent}>Tôi cần người làm</button>
      </div>
    </div>
  </section>

  <section className="public-home__trust" aria-label="Điểm cần biết">
    <span>Rõ tiền công trước khi nhận</span>
    <span>Nơi làm việc đã xác minh</span>
    <span>Không thu phí đặt ca</span>
  </section>

  <ShiftBrowseSection
    sectionId="public-open-shifts"
    items={items}
    loading={loading}
    errorMessage={errorMessage}
    filter={filter}
    copy={publicHomeBrowseCopy}
    onFilterChange={onFilterChange}
    onOpenShift={onOpenShift}
    onRetry={onRetry}
  />

  <section className="public-home__how" aria-labelledby="public-home-how-title">
    <p className="eyebrow">Cách hoạt động</p>
    <h2 id="public-home-how-title">Dùng ShiftHuế rất đơn giản</h2>
    <div className="public-home__paths">
      <article className="public-home__path">
        <h3>Bạn muốn tìm ca</h3>
        <ol>
          <li><strong>Xem ca</strong><span>Xem công việc, giờ làm và tiền công.</span></li>
          <li><strong>Chọn ca phù hợp</strong><span>Nhận ca hợp với thời gian của bạn.</span></li>
          <li><strong>Đi làm</strong><span>Hoàn thành ca và nhận tiền công trực tiếp từ nơi làm việc.</span></li>
        </ol>
      </article>
      <article className="public-home__path">
        <h3>Bạn cần người làm</h3>
        <ol>
          <li><strong>Đăng ca</strong><span>Ghi rõ việc cần làm, thời gian và tiền công.</span></li>
          <li><strong>Có người nhận ca</strong><span>Theo dõi những người đã nhận ca.</span></li>
          <li><strong>Hoàn tất ca</strong><span>Xác nhận khi công việc đã xong.</span></li>
        </ol>
      </article>
    </div>
  </section>

  <section className="public-home__business-cta" aria-labelledby="public-home-business-title">
    <div>
      <p className="eyebrow">Dành cho nơi làm việc</p>
      <h2 id="public-home-business-title">Thiếu người cho một ca?</h2>
      <p>Đăng công việc, thời gian và tiền công. Người phù hợp tại Huế có thể nhận ca.</p>
      <small>Chỉ đăng được ca sau khi nơi làm việc được xác minh.</small>
    </div>
    <button type="button" className="primary-button" onClick={onBusinessIntent}>Đăng ca cần người</button>
  </section>

  <footer className="public-home__footer">ShiftHuế — Ca làm linh hoạt tại Huế</footer>
</main>
```

Use this exact `publicHomeBrowseCopy`:

```ts
const publicHomeBrowseCopy: ShiftBrowseCopy = {
  kicker: 'Ca làm tại Huế',
  heading: 'Ca đang mở',
  loading: 'Đang tải ca đang mở…',
  loadErrorHeading: 'Chưa tải được danh sách ca',
  loadErrorBody: 'Thử lại sau một chút nhé.',
  marketplaceEmptyHeading: 'Chưa có ca nào đang mở',
  marketplaceEmptyBody: 'Bạn có thể quay lại sau để xem ca mới.',
  filteredEmptyHeading: 'Không có ca phù hợp với lựa chọn này',
  filteredEmptyBody: 'Thử xem loại công việc khác.',
  showCount: false,
}
```

How-it-works copy must match the spec exactly. Final Business CTA must include:

```text
Dành cho nơi làm việc
Thiếu người cho một ca?
Đăng công việc, thời gian và tiền công. Người phù hợp tại Huế có thể nhận ca.
Đăng ca cần người
Chỉ đăng được ca sau khi nơi làm việc được xác minh.
```

- [ ] **Step 4: Add responsive Public Home CSS using existing tokens**

Add focused classes to `src/styles.css`; do not create a new theme or override global button primitives.

Required shape:

```css
.public-home {
  display: grid;
  gap: 32px;
}

.public-home__hero {
  display: grid;
  gap: 20px;
  padding-block: 32px 8px;
}

.public-home__hero h1 {
  max-width: 720px;
}

.public-home__hero-actions,
.public-home__trust {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
}

.public-home__trust {
  border-block: 1px solid var(--border);
  padding-block: 14px;
}

.public-home__paths {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;
}

.public-home__business-cta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 20px;
  padding: 24px;
  border: 1px solid var(--line);
  border-radius: 20px;
  background: var(--surface);
  box-shadow: var(--shadow);
}

.public-home__path {
  padding: 20px;
  border: 1px solid var(--line);
  border-radius: 18px;
  background: var(--surface);
}

.public-home__path ol {
  display: grid;
  gap: 14px;
  margin: 16px 0 0;
  padding-left: 22px;
}

.public-home__path li span {
  display: block;
  margin-top: 4px;
  color: var(--muted);
}

.public-home__footer {
  padding: 8px 0 32px;
  color: var(--muted);
  font-size: 0.9rem;
}

#public-open-shifts-title:focus-visible {
  outline: 3px solid rgba(31, 90, 61, 0.22);
  outline-offset: 4px;
  border-radius: 6px;
}

@media (max-width: 720px) {
  .public-home {
    gap: 24px;
  }

  .public-home__hero {
    padding-top: 20px;
  }

  .public-home__hero-actions,
  .public-home__trust {
    align-items: stretch;
  }

  .public-home__paths {
    grid-template-columns: 1fr;
  }

  .public-home__business-cta {
    align-items: stretch;
    flex-direction: column;
  }

  .public-home__hero-actions > *,
  .public-home__business-cta > .primary-button {
    width: 100%;
  }
}
```

Before finalizing CSS variable names, inspect the tokens already used in adjacent `feed-hero`, `shift-section`, and Business surfaces and reuse those exact variables. Do not invent undefined tokens.

- [ ] **Step 5: Run targeted tests and typecheck**

Run:

```bash
node --test tests/public-home-ui.test.ts tests/e1-product-polish.test.ts
npm run typecheck
```

Expected: PASS.

- [ ] **Step 6: Commit Public Home presentation**

```bash
git add src/components/PublicHome.tsx src/styles.css tests/public-home-ui.test.ts tests/e1-product-polish.test.ts
git commit -m "feat: add public home presentation"
```

---

### Task 3: Integrate auth-ready rendering, Business intent, contextual auth copy, and anonymous topbar CTA

**Files:**
- Modify: `src/App.tsx`
- Modify: `src/components/AuthModal.tsx`
- Modify: `tests/public-home-ui.test.ts`
- Modify: `tests/navigation-integration.test.ts`
- Modify: `tests/e1-product-polish.test.ts`

**Interfaces:**
- Consumes: `PublicHomeProps` from Task 2.
- Produces in `AuthModal.tsx`:

```ts
export type AuthPresentationContext = 'generic' | 'book_shift' | 'business'

interface AuthModalProps {
  onClose: () => void
  onAuthenticated?: () => void
  context?: AuthPresentationContext
}
```

- `context` changes visible heading/supporting copy only; it must not navigate.
- `App` owns `authContext` state and all route/intent decisions.

- [ ] **Step 1: Add failing route/render/auth-intent tests**

Append to `tests/public-home-ui.test.ts`:

```ts
const authModalSource = readFileSync(new URL('../src/components/AuthModal.tsx', import.meta.url), 'utf8')

test('anonymous root waits for auth readiness then renders Public Home instead of Worker feed', () => {
  assert.match(appSource, /route\.kind === 'feed'/)
  assert.match(appSource, /!authReady/)
  assert.match(appSource, /session\s*\?\s*\(/)
  assert.match(appSource, /<PublicHome/)
  assert.match(appSource, /<ShiftFeed/)
})

test('business intent keeps the business route while opening contextual auth', () => {
  assert.match(appSource, /navigate\('\/business'\)/)
  assert.match(appSource, /setAuthContext\('business'\)/)
  assert.match(appSource, /setAuthOpen\(true\)/)
  assert.match(authModalSource, /business/)
  assert.match(authModalSource, /Đăng nhập để đăng ca/)
})

test('booking auth context explains the intended shift and keeps pending booking authoritative', () => {
  assert.match(appSource, /setPendingBooking\(item\)/)
  assert.match(appSource, /setAuthContext\('book_shift'\)/)
  assert.match(authModalSource, /Đăng nhập để đặt ca này/)
  assert.match(authModalSource, /Bạn sẽ quay lại đúng ca này sau khi đăng nhập\./)
})
```

Add to `tests/navigation-integration.test.ts`:

```ts
test('public home does not add a new route and business acquisition uses the existing business entry', () => {
  assert.match(appSource, /navigate\('\/business'\)/)
  assert.doesNotMatch(appSource, /navigate\('\/(home|jobs|for-business)'\)/)
})
```

- [ ] **Step 2: Run targeted tests and verify RED**

Run:

```bash
node --test tests/public-home-ui.test.ts tests/navigation-integration.test.ts tests/e1-product-polish.test.ts
```

Expected: FAIL because Public Home is not wired, there is no `authContext`, and `AuthModal` has no presentation context.

- [ ] **Step 3: Add presentation context to `AuthModal`**

In `src/components/AuthModal.tsx`, add:

```ts
export type AuthPresentationContext = 'generic' | 'book_shift' | 'business'

function getAuthPresentation(context: AuthPresentationContext, mode: AuthMode) {
  if (context === 'book_shift') {
    return {
      heading: mode === 'login' ? 'Đăng nhập để đặt ca này' : 'Đăng ký để đặt ca này',
      body: 'Bạn sẽ quay lại đúng ca này sau khi đăng nhập.',
    }
  }

  if (context === 'business') {
    return {
      heading: mode === 'login' ? 'Đăng nhập để đăng ca' : 'Đăng ký để đăng ca',
      body: 'Tài khoản này cũng có thể dùng để tìm và nhận ca.',
    }
  }

  return {
    heading: mode === 'login' ? 'Đăng nhập' : 'Đăng ký tài khoản',
    body: mode === 'login'
      ? 'Nhập email và mật khẩu để tiếp tục.'
      : 'Tạo tài khoản để tìm ca hoặc quản lý nơi làm việc.',
  }
}
```

Default the optional prop in the component signature so all existing callers stay generic:

```ts
export function AuthModal({
  onClose,
  onAuthenticated,
  context = 'generic',
}: AuthModalProps) {
  // existing form state and auth logic stay unchanged
}
```

Then compute `const presentation = getAuthPresentation(context, mode)` and render `presentation.heading` and `presentation.body` in the existing title/intro positions. Keep the current signup/login tabs and all form behavior unchanged. `context` must not change validation, Supabase auth calls, signup behavior, or `onAuthenticated` behavior.

- [ ] **Step 4: Add `authContext` and intent helpers in `App`**

Near existing auth state:

```ts
const [authContext, setAuthContext] = useState<AuthPresentationContext>('generic')
```

Add narrow helpers:

```ts
function openGenericAuth() {
  setAuthContext('generic')
  setAuthOpen(true)
}

function handleBusinessIntent() {
  navigate('/business')
  if (!session) {
    setAuthContext('business')
    setAuthOpen(true)
  }
}
```

In `requestPhoneGatedAction`, for the existing unauthenticated `book_shift` branch:

```ts
if (!session) {
  if (action.kind === 'book_shift') {
    const item = feedItems.find((candidate) => candidate.shift.id === action.shiftId)
    if (item) setPendingBooking(item)
    setAuthContext('book_shift')
  } else {
    setAuthContext('generic')
  }
  setAuthOpen(true)
  return
}
```

Pass the context into the modal:

```tsx
<AuthModal
  context={authContext}
  onClose={() => closeOverlay('auth')}
/>
```

When generic topbar/login actions open auth, explicitly call `openGenericAuth()` so an old booking/business context cannot leak into a later generic login.

- [ ] **Step 5: Gate root rendering on `authReady` and render Public Home for anonymous users**

Inside the existing `route.kind === 'feed'` rendering branch, replace the current single `<ShiftFeed />` expression with this complete nested expression; keep the following non-feed branches exactly as they are:

```tsx
!authReady ? (
  <main className="page-container empty-state">
    <h1>Đang mở ShiftHuế…</h1>
  </main>
) : session ? (
  <ShiftFeed
    items={feedItems}
    loading={feedLoading}
    errorMessage={feedError}
    filter={route.job}
    onFilterChange={(job) => replace(buildFeedUrl(job))}
    onOpenShift={(item) => navigate(buildFeedShiftUrl(item.shift.id, route.job))}
    onRetry={() => void refreshFeed()}
  />
) : (
  <PublicHome
    items={feedItems}
    loading={feedLoading}
    errorMessage={feedError}
    filter={route.job}
    onFilterChange={(job) => replace(buildFeedUrl(job))}
    onOpenShift={(item) => navigate(buildFeedShiftUrl(item.shift.id, route.job))}
    onRetry={() => void refreshFeed()}
    onWorkerCta={handlePublicWorkerCta}
    onBusinessIntent={handleBusinessIntent}
  />
)
```

The temporary auth-loading state must be visually quiet and must exist only to prevent Public Home flashing before Supabase session restoration finishes. Do not use it once `authReady` is true, even if feed data is still loading.

- [ ] **Step 6: Implement focus-safe Worker CTA and anonymous topbar Business CTA**

Add the worker CTA helper in `App`:

```ts
function handlePublicWorkerCta() {
  const section = document.getElementById('public-open-shifts')
  if (!section) return
  const heading = section.querySelector<HTMLElement>('h2')
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  section.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' })
  heading?.focus({ preventScroll: true })
}
```

`ShiftBrowseSection` from Task 1 already gives its heading `tabIndex={-1}` when `sectionId` is provided. Focus that stable heading exactly as shown above; do not search for an arbitrary interactive descendant.

Update anonymous topbar from only `Đăng nhập` to compact `Đăng ca` + `Đăng nhập` actions. `Đăng ca` calls `handleBusinessIntent`; `Đăng nhập` calls `openGenericAuth`. Both use existing topbar button classes; do not introduce a second header design. This keeps `Đăng ca` available on public shift-detail pages too; Public Home-specific analytics attribution is added separately in Task 4.

- [ ] **Step 7: Preserve `/business` intent when arriving anonymously through direct navigation**

The existing business route currently shows a login empty state when no session. Replace its login button handler with contextual business auth:

```tsx
<button className="primary-button" type="button" onClick={() => {
  setAuthContext('business')
  setAuthOpen(true)
}}>
  Đăng nhập
</button>
```

Do not redirect `/business` back to `/`. After auth state updates, the same route must naturally resolve to `BusinessOnboarding` or the current business dashboard logic.

- [ ] **Step 8: Run targeted tests, typecheck, and build**

Run:

```bash
node --test tests/public-home-ui.test.ts tests/navigation-integration.test.ts tests/e1-product-polish.test.ts
npm run typecheck
npm run build
```

Expected: PASS.

- [ ] **Step 9: Commit integration and auth intent**

```bash
git add src/App.tsx src/components/AuthModal.tsx tests/public-home-ui.test.ts tests/navigation-integration.test.ts tests/e1-product-polish.test.ts
git commit -m "feat: route anonymous users through public home"
```

---

### Task 4: Extend analytics for Public Home discovery and Business/Worker intent

**Files:**
- Modify: `src/domain/analytics.ts`
- Modify: `src/App.tsx`
- Create: `supabase/migrations/20260915210000_public_home_analytics.sql`
- Modify: `tests/analytics.test.ts`
- Modify: `tests/analytics-data.test.ts`
- Create: `tests/public-home-analytics-migration.test.ts`

**Interfaces:**
- Produces event union:

```ts
export type AnalyticsEventName =
  | 'feed_viewed'
  | 'shift_viewed'
  | 'booking_cta_clicked'
  | 'public_home_viewed'
  | 'public_home_worker_cta_clicked'
  | 'public_home_business_cta_clicked'
```

- Produces audience type:

```ts
export type HomeAnalyticsAudience = 'unknown' | 'anonymous' | 'authenticated'
```

- `resolveRouteAnalyticsEvent` gains `audience: HomeAnalyticsAudience`.
- Produces helpers:

```ts
export function getPublicHomeWorkerCtaAnalyticsEvent(): {
  eventName: 'public_home_worker_cta_clicked'
}

export function getPublicHomeBusinessCtaAnalyticsEvent(): {
  eventName: 'public_home_business_cta_clicked'
}
```

- SQL produces admin-only:

```sql
public.get_public_home_funnel(p_since timestamptz, p_until timestamptz)
returns table(step_name text, session_count integer)
```

- [ ] **Step 1: Write failing domain analytics tests**

In `tests/analytics.test.ts`, update existing route calls to pass an audience and add:

```ts
test('anonymous root records public home view but not authenticated feed view', () => {
  assert.deepEqual(resolveRouteAnalyticsEvent({
    previousKey: null,
    pathname: '/',
    feedReady: true,
    audience: 'anonymous',
  }), {
    nextKey: 'feed:public',
    event: { eventName: 'public_home_viewed' },
  })
})

test('authenticated root preserves feed viewed analytics', () => {
  assert.deepEqual(resolveRouteAnalyticsEvent({
    previousKey: null,
    pathname: '/',
    feedReady: true,
    audience: 'authenticated',
  }), {
    nextKey: 'feed:member',
    event: { eventName: 'feed_viewed' },
  })
})

test('unresolved auth does not record a root audience event', () => {
  assert.deepEqual(resolveRouteAnalyticsEvent({
    previousKey: null,
    pathname: '/',
    feedReady: true,
    audience: 'unknown',
  }), { nextKey: null })
})

test('public home CTA analytics contains no shift or identity data', () => {
  assert.deepEqual(getPublicHomeWorkerCtaAnalyticsEvent(), {
    eventName: 'public_home_worker_cta_clicked',
  })
  assert.deepEqual(getPublicHomeBusinessCtaAnalyticsEvent(), {
    eventName: 'public_home_business_cta_clicked',
  })
})
```

- [ ] **Step 2: Write failing analytics RPC payload tests**

In `tests/analytics-data.test.ts` add:

```ts
test('public home analytics events send null shift id and no caller user id', () => {
  assert.deepEqual(buildAnalyticsRpcArgs({
    eventName: 'public_home_viewed',
    sessionId: '11111111-1111-4111-8111-111111111111',
  }), {
    p_event_name: 'public_home_viewed',
    p_session_id: '11111111-1111-4111-8111-111111111111',
    p_shift_id: null,
  })
})
```

Keep the existing assertion that no `p_user_id` exists.

- [ ] **Step 3: Write failing SQL migration tests**

Create `tests/public-home-analytics-migration.test.ts`:

```ts
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import test from 'node:test'

const migrationUrl = new URL('../supabase/migrations/20260915210000_public_home_analytics.sql', import.meta.url)
const migration = existsSync(migrationUrl) ? readFileSync(migrationUrl, 'utf8') : ''

test('public home analytics migration whitelists all three new events', () => {
  assert.match(migration, /public_home_viewed/i)
  assert.match(migration, /public_home_worker_cta_clicked/i)
  assert.match(migration, /public_home_business_cta_clicked/i)
  assert.match(migration, /drop constraint analytics_events_event_name_check/i)
  assert.match(migration, /add constraint analytics_events_event_name_check/i)
})

test('public home no-shift events are accepted while shift events still require a shift', () => {
  assert.match(migration, /public_home_viewed[\s\S]*p_shift_id is not null/i)
  assert.match(migration, /shift_viewed[\s\S]*booking_cta_clicked/i)
  assert.match(migration, /p_shift_id is null/i)
})

test('public home funnel is session based and admin only', () => {
  assert.match(migration, /get_public_home_funnel/i)
  assert.match(migration, /session_id/i)
  assert.match(migration, /perform public\.require_analytics_admin\(\)/i)
  assert.match(migration, /revoke all on function public\.get_public_home_funnel/i)
  assert.match(migration, /grant execute on function public\.get_public_home_funnel[\s\S]*to authenticated/i)
})
```

- [ ] **Step 4: Run analytics tests and verify RED**

Run:

```bash
node --test tests/analytics.test.ts tests/analytics-data.test.ts tests/public-home-analytics-migration.test.ts
```

Expected: FAIL on the new event/audience assertions and on `migration === ''`; the test process itself must not crash because the migration file is not created yet.

- [ ] **Step 5: Implement audience-aware route analytics and CTA helpers**

Update `src/domain/analytics.ts` so `/` logic is explicitly audience-aware:

```ts
if (pathname === '/' && feedReady) {
  if (audience === 'unknown') return { nextKey: null }

  if (audience === 'anonymous') {
    nextKey = 'feed:public'
    event = { eventName: 'public_home_viewed' }
  } else {
    nextKey = 'feed:member'
    event = { eventName: 'feed_viewed' }
  }
} else if (
  shiftId
  && (pathname === `/shifts/${shiftId}` || pathname === `/my-shifts/${shiftId}`)
) {
  nextKey = `shift:${shiftId}`
  event = { eventName: 'shift_viewed', shiftId }
}
```

Do not change the existing 30-minute analytics session behavior.

- [ ] **Step 6: Add the SQL migration**

Create `supabase/migrations/20260915210000_public_home_analytics.sql` with four explicit operations.

First, expand the check constraint:

```sql
alter table public.analytics_events
  drop constraint analytics_events_event_name_check;

alter table public.analytics_events
  add constraint analytics_events_event_name_check
  check (event_name in (
    'feed_viewed',
    'shift_viewed',
    'booking_cta_clicked',
    'public_home_viewed',
    'public_home_worker_cta_clicked',
    'public_home_business_cta_clicked'
  ));
```

Second, replace `track_analytics_event` while preserving its signature and grants. Shape rules must be:

```sql
if p_event_name is null or p_event_name not in (
  'feed_viewed',
  'shift_viewed',
  'booking_cta_clicked',
  'public_home_viewed',
  'public_home_worker_cta_clicked',
  'public_home_business_cta_clicked'
) then
  raise exception using errcode = 'P0001', message = 'ANALYTICS_EVENT_INVALID';
end if;

if p_session_id is null then
  raise exception using errcode = 'P0001', message = 'ANALYTICS_EVENT_SHAPE_INVALID';
end if;

if p_event_name in (
  'feed_viewed',
  'public_home_viewed',
  'public_home_worker_cta_clicked',
  'public_home_business_cta_clicked'
) then
  if p_shift_id is not null then
    raise exception using errcode = 'P0001', message = 'ANALYTICS_EVENT_SHAPE_INVALID';
  end if;
else
  if p_shift_id is null then
    raise exception using errcode = 'P0001', message = 'ANALYTICS_EVENT_SHAPE_INVALID';
  end if;

  if not exists (select 1 from public.shifts s where s.id = p_shift_id) then
    raise exception using errcode = 'P0001', message = 'SHIFT_NOT_FOUND';
  end if;
end if;
```

Keep `auth.uid()` server-owned in the insert.

Third, add `get_public_home_funnel` using `session_id`, not `user_id`, because anonymous users intentionally have `user_id = null`. It should validate the window exactly like current beta reporting RPCs and return these ordered rows:

```text
public_home_viewed
public_home_worker_cta_clicked
public_home_business_cta_clicked
shift_viewed
booking_cta_clicked
```

For downstream `shift_viewed` and `booking_cta_clicked`, only count sessions where the event occurs at or after that session's first `public_home_viewed` in the requested window. Use `count(distinct session_id)`.

Core SQL shape:

```sql
with home_sessions as (
  select ae.session_id, min(ae.occurred_at) as first_home_at
  from public.analytics_events ae
  where ae.event_name = 'public_home_viewed'
    and ae.occurred_at >= p_since
    and ae.occurred_at < p_until
  group by ae.session_id
),
step_counts as (
  select 1 as step_order, 'public_home_viewed'::text as step_name,
    count(*)::integer as session_count
  from home_sessions
  union all
  select 2, 'public_home_worker_cta_clicked', count(distinct ae.session_id)::integer
  from public.analytics_events ae
  join home_sessions hs on hs.session_id = ae.session_id
  where ae.event_name = 'public_home_worker_cta_clicked'
    and ae.occurred_at >= hs.first_home_at
    and ae.occurred_at < p_until

  union all
  select 3, 'public_home_business_cta_clicked', count(distinct ae.session_id)::integer
  from public.analytics_events ae
  join home_sessions hs on hs.session_id = ae.session_id
  where ae.event_name = 'public_home_business_cta_clicked'
    and ae.occurred_at >= hs.first_home_at
    and ae.occurred_at < p_until

  union all
  select 4, 'shift_viewed', count(distinct ae.session_id)::integer
  from public.analytics_events ae
  join home_sessions hs on hs.session_id = ae.session_id
  where ae.event_name = 'shift_viewed'
    and ae.occurred_at >= hs.first_home_at
    and ae.occurred_at < p_until

  union all
  select 5, 'booking_cta_clicked', count(distinct ae.session_id)::integer
  from public.analytics_events ae
  join home_sessions hs on hs.session_id = ae.session_id
  where ae.event_name = 'booking_cta_clicked'
    and ae.occurred_at >= hs.first_home_at
    and ae.occurred_at < p_until
)
select sc.step_name, sc.session_count
from step_counts sc
order by sc.step_order;
```

Fourth, apply least-privilege grants:

```sql
revoke all on function public.get_public_home_funnel(timestamptz, timestamptz)
  from public, anon, authenticated;
grant execute on function public.get_public_home_funnel(timestamptz, timestamptz)
  to authenticated;
```

The function itself must call `perform public.require_analytics_admin();`, so authenticated non-admin users still fail server-side.

- [ ] **Step 7: Wire analytics in `App`**

Update the route analytics effect to pass:

```ts
const analyticsAudience = !authReady
  ? 'unknown'
  : session
    ? 'authenticated'
    : 'anonymous'
```

Then update the existing analytics effect to use the audience and include it in the dependency list so auth restoration/login can transition from no root event → Public Home view or from Public Home → member feed:

```ts
const resolved = resolveRouteAnalyticsEvent({
  previousKey: analyticsRouteKeyRef.current,
  pathname,
  feedReady: !feedLoading && !feedError,
  shiftId: selectedItem?.shift.id,
  audience: analyticsAudience,
})

// effect dependencies
[analyticsAudience, feedError, feedLoading, pathname, selectedItem?.shift.id]
```

Wire Public Home Worker CTA:

```ts
function handlePublicWorkerCta() {
  trackAnalyticsEventBestEffort(getPublicHomeWorkerCtaAnalyticsEvent())
  const section = document.getElementById('public-open-shifts')
  if (!section) return
  const heading = section.querySelector<HTMLElement>('h2')
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  section.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' })
  heading?.focus({ preventScroll: true })
}
```

Keep the untracked `handleBusinessIntent()` from Task 3 for public shift-detail and direct Business entry, then add one tracked wrapper for Public Home acquisition:

```ts
function handlePublicBusinessIntent() {
  trackAnalyticsEventBestEffort(getPublicHomeBusinessCtaAnalyticsEvent())
  handleBusinessIntent()
}
```

Pass `handlePublicBusinessIntent` to `PublicHome`, so hero and final Business CTA clicks are counted exactly once. For the global anonymous topbar, choose the handler by route:

```tsx
onClick={route.kind === 'feed' ? handlePublicBusinessIntent : handleBusinessIntent}
```

This counts topbar `Đăng ca` as Public Home acquisition only on the anonymous root/feed experience. On `/shifts/<id>` it still enters `/business` but does not synthesize a Public Home CTA event. A `/business` login button reached by direct navigation also remains untracked as a Public Home CTA.

- [ ] **Step 8: Run targeted analytics tests and typecheck**

Run:

```bash
node --test tests/analytics.test.ts tests/analytics-data.test.ts tests/public-home-analytics-migration.test.ts tests/public-home-ui.test.ts
npm run typecheck
```

Expected: PASS.

- [ ] **Step 9: Commit analytics**

```bash
git add src/domain/analytics.ts src/App.tsx supabase/migrations/20260915210000_public_home_analytics.sql tests/analytics.test.ts tests/analytics-data.test.ts tests/public-home-analytics-migration.test.ts tests/public-home-ui.test.ts
git commit -m "feat: track public home discovery"
```

---

### Task 5: Final product-language, accessibility, regression, and responsive QA gate

**Files:**
- Review/modify: `src/components/PublicHome.tsx`
- Review/modify: `src/components/ShiftBrowseSection.tsx`
- Review/modify: `src/App.tsx`
- Review/modify: `src/styles.css`
- Modify: `tests/public-home-ui.test.ts`
- Modify: `tests/e1-product-polish.test.ts`

**Interfaces:**
- Consumes all prior tasks.
- Produces no new product API; this task locks the accepted behavior with regression coverage and manual QA evidence.

- [ ] **Step 1: Add final static regression checks before manual QA**

Extend `tests/public-home-ui.test.ts` with explicit edge-state and accessibility checks:

```ts
const styles = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8')

test('public home distinguishes marketplace empty from filtered empty copy', () => {
  assert.match(browseSource, /items\.length === 0/)
  assert.match(browseSource, /items\.length > 0 && matchingItems\.length === 0/)
  assert.match(publicHomeSource, /Chưa có ca nào đang mở/)
  assert.match(publicHomeSource, /Không có ca phù hợp với lựa chọn này/)
})

test('public home keeps inventory usable when loading or feed errors occur', () => {
  assert.match(publicHomeSource, /<ShiftBrowseSection/)
  assert.match(publicHomeSource, /Thiếu người cho một ca\?/)
  assert.match(browseSource, /loading/)
  assert.match(browseSource, /errorMessage/)
})

test('public home worker CTA respects reduced motion and targets the real inventory section', () => {
  assert.match(appSource, /prefers-reduced-motion: reduce/)
  assert.match(appSource, /public-open-shifts/)
  assert.match(appSource, /scrollIntoView/)
})

test('public home has responsive styles without carousel or dominant glass treatment', () => {
  assert.match(styles, /\.public-home/)
  assert.match(styles, /@media[\s\S]*\.public-home/)
  assert.doesNotMatch(styles, /\.public-home[\s\S]{0,500}backdrop-filter/)
})
```

Add copy guard coverage in `tests/e1-product-polish.test.ts` that reads `PublicHome.tsx` and rejects prohibited **visible copy** without matching internal identifiers such as `onBusinessIntent` or `marketplaceEmptyHeading`. Use the same string-literal/JSX-text patterns from the Public Home source test rather than a bare `/Business|Marketplace/` regex.

- [ ] **Step 2: Run the focused Public Home suite**

Run:

```bash
node --test \
  tests/public-home-ui.test.ts \
  tests/navigation-integration.test.ts \
  tests/e1-product-polish.test.ts \
  tests/analytics.test.ts \
  tests/analytics-data.test.ts \
  tests/public-home-analytics-migration.test.ts
```

Expected: PASS. If a test fails, stop at that failure, identify the exact spec mismatch, make the smallest product correction covered by the failing assertion, and rerun this focused suite before continuing.

- [ ] **Step 3: Run the full automated gate**

Run:

```bash
npm test
npm run typecheck
npm run build
git diff --check
```

Expected:

- all repository tests pass;
- TypeScript exits 0;
- Vite production build exits 0;
- `git diff --check` emits no output.

- [ ] **Step 4: Inspect the final diff for scope leaks**

Run:

```bash
git status --short
git diff --stat
git diff -- src/App.tsx src/components/PublicHome.tsx src/components/ShiftBrowseSection.tsx src/components/AuthModal.tsx src/domain/analytics.ts src/styles.css supabase/migrations/20260915210000_public_home_analytics.sql
```

Confirm manually from the diff:

- no new public route was introduced;
- no second shift-card implementation exists;
- no private data fields were added to Public Home;
- no fake counts/testimonials/logos exist;
- Business auth does not redirect to `/`;
- generic login resets auth presentation context;
- booking still uses `pendingBooking`;
- analytics events have no caller-supplied user id;
- Public Home CTA events carry no shift id.

- [ ] **Step 5: Run manual local responsive QA**

Start the local QA/dev workflow with `npm run qa:dev` when fixture-backed states are needed; otherwise use `npm run dev` for the normal local app. Then manually verify these cases at minimum:

```text
Desktop anonymous /
- Public Home appears only after auth readiness.
- Hero is compact; real shifts appear near the top.
- Xem ca đang mở moves focus/viewport to real inventory.
- Filters update ?job= and preserve browser navigation.
- Shift card opens /shifts/<id>; Back returns to same filter.
- Đăng nhập is generic.
- Topbar Đăng ca, hero Tôi cần người làm, and final Đăng ca cần người all enter /business intent.

Mobile anonymous /
- No full-screen hero.
- Trust strip remains readable without horizontal marketing carousel.
- Open shifts appear before How it works.
- Topbar remains usable at narrow width.
- Long Vietnamese workplace and shift names do not break layout.

iPhone/PWA-sized viewport
- Public Home order is unchanged.
- Safe-area/topbar behavior remains consistent with current app.

Auth intent
- Public shift -> Đặt ca này -> contextual auth -> after login existing pending booking continues.
- Public Home business CTA -> /business + contextual auth -> after login Business onboarding/dashboard appears on same route.
- Generic login at / -> authenticated Worker feed, not Business.

Inventory states
- loading affects browse section only;
- feed error keeps hero/how-it-works/Business CTA visible;
- zero total inventory shows marketplace empty copy;
- non-empty inventory + unmatched filter shows filtered empty copy.

Keyboard/accessibility
- tab order reaches hero CTAs, filters, cards, Business CTA;
- focus is visible;
- Worker CTA focus lands in the open-shift section;
- reduced-motion preference disables smooth scroll.
```

Use local/fixture data only for forced empty/error visual states unless the existing QA setup already provides a safe way to simulate them. Do not mutate production merely to test display states.

- [ ] **Step 6: Commit final polish/regression fixes if this task changed files**

If Step 2–5 required fixes:

```bash
git add src tests
git commit -m "test: lock public home experience"
```

If no files changed, skip this commit rather than creating an empty commit.

- [ ] **Step 7: Stop before production deployment and report the checkpoint**

Report:

```text
- commits created in Tasks 1–5
- full test count/result
- typecheck result
- build result
- diff-check result
- local manual QA cases passed/failed
- migration pending deployment: 20260915210000_public_home_analytics.sql
- production deploy not yet performed
```

Do not push/deploy the migration or production frontend until the user explicitly approves the completed local checkpoint.

---

## Production rollout after explicit approval

This is not part of local implementation completion. Once the user approves the local checkpoint:

1. push the reviewed commits to `master`;
2. deploy/apply `20260915210000_public_home_analytics.sql` to the linked production Supabase project using the project's existing safe migration workflow;
3. allow the normal Vercel production build from `master`;
4. verify production `/` anonymous renders Public Home and authenticated `/` renders Worker feed;
5. smoke anonymous `/` → `/shifts/<id>` → Back;
6. smoke booking auth intent without creating duplicate bookings;
7. smoke Business CTA → `/business` → auth/onboarding;
8. verify new analytics RPC accepts each Public Home event and `get_public_home_funnel` is admin-gated;
9. confirm no navigation/deep-link regression;
10. only then mark Public Home complete and move the roadmap to Account MVP.
