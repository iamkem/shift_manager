# Business abuse and trust restrictions

## Sub-features

- Limit repeated Business creation and shift creation.
- Prevent restricted Business from publishing.
- Keep restricted Business shifts out of Worker discovery.
- Require admin review where current policy flags repeated content.

## How to get to it (user POV)

1. Use a disposable local Business account and local `qa:dev`.
2. Create a legitimate shift with a normal local account and observe its Worker feed visibility.
3. Exercise a restricted test case only through the provided local Auth+RPC smoke, not through production or real spam attempts.
4. Confirm a restricted Business may retain draft content but is denied publishing; the restricted Business must not be shown in the Worker feed.

## Driving it with local Node tests and a browser

- Offline: `npm run verify:business` includes `tests/business-anti-abuse.test.ts` and `tests/security-phase2-hardening.test.ts`. These are primarily source/SQL invariant checks.
- Local RPC: `npm run verify:business -- --local-rpc` checks real authenticated calls for allowed and blocked publishing using only the explicitly approved local test stack.
- UI: current Edge CDP runner covers successful publish and Worker visibility, but NOT the restricted Business denial/error copy. Verify that denial flow separately in local isolated tests before claiming UI PASS for abuse.

## Gotchas

- No attack load tests, production spam probes or aggressive rate-limit tests without a separate approval and isolated environment.
- A passing source test is not evidence production RLS policies match the code.
- Never show or store auth tokens, service-role keys, personal phone numbers or production user records in reports.
