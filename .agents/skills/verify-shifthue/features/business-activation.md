# Business activation

## Sub-features

- Public Business intent through authentication.
- Create first workplace using authenticated account.
- Continue to Business shift creation after workplace creation.
- Activation analytics event contracts.

## How to get to it (user POV)

1. Start the local UI with `npm run qa:dev` after confirming local-only Supabase.
2. Visit the local homepage; activate the public Business CTA labeled `Đăng ca`.
3. Expected navigation intent is `/business?intent=create_shift`.
4. Sign in with a disposable local test account, create a workplace with `Tạo nơi làm việc`, and verify the follow-on shift editor. Do not use production auth, real OTP, or external accounts.

## Driving it with local Node tests and a browser

- Offline: `npm run verify:business` runs `tests/business-activation-flow.test.ts`, which verifies source contracts, not clicks.
- UI: on macOS, `npm run verify:business:ui` launches isolated headless Edge via CDP, tests CTA/auth/new workplace, and asserts automatic navigation to shift editor. No live SMS, and no production endpoints.
- Evidence: before/after route, visible `Tạo nơi làm việc` and editor, local RPC `create_business` response, and row ID/state (redacted). Event contracts alone are not evidence analytics were persisted.

## Gotchas

- Repo README contains historical activation/verification policy; favor current code/tests/migrations when they differ.
- `.env` may refer to a non-local Supabase project: do not use `npm run dev` for QA.
- Missing Docker/local Supabase means local UI/RPC checks are BLOCKED, not PASS.
- Production event attribution and SMS verification are out of scope.
