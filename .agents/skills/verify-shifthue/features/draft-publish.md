# Business shift draft and publishing

## Sub-features

- Open Business shift editor and save a draft.
- Publish a draft without creating a duplicate shift.
- Show published shifts to an eligible Worker; keep drafts out of the Worker feed.
- Validate future start/end time, slots and data input.

## How to get to it (user POV)

1. In local `qa:dev`, sign in to a disposable Business Owner/Manager account with a local test workplace.
2. Open Business management and choose `+ Tạo ca mới`.
3. Fill title, job type, pay, date/time and address; choose `Lưu nháp`.
4. Reopen the draft and choose `Đăng ca`; verify that the existing shift is updated instead of a duplicate being created.
5. As a different local Worker account, verify published shift visibility in the feed and draft invisibility.

## Driving it with local Node tests and a browser

- Offline: `npm run verify:business` runs `tests/business-draft-publish-ui.test.ts` and `tests/business-shift-form.test.ts`.
- Local authenticated RPC: only after Docker/Supabase is running on the strict loopback API, run `npm run verify:business -- --local-rpc`. Existing smoke verifies legitimate publish/discovery with local Auth JWTs; it does not exercise edit-existing-draft in a browser.
- UI: `npm run verify:business:ui` runs the above draft → publish path in Edge against local Supabase; checks same route/ID, local DB `draft`→`open`, browser network RPC responses, and logged-out Worker feed.

## Gotchas

- Static assertions do not prove the click path or DB persistence.
- Local smoke creates test users and workplaces; it cleans them in `finally`, but verify cleanup results after exceptions.
- Saving/publishing can upload images or call external services; keep the local test image-free.
- Respect business trust restrictions; don't bypass them to make the test green.
