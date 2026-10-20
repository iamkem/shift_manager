# Worker booking — local browser verification

## User-visible route
1. Open a published shift in the public feed: `/shifts/<shift-id>`.
2. Select `Đặt ca này` while logged out. Login/register is required.
3. Register a disposable local Worker via the local Auth backend.
4. Without a verified phone, expect the `Xác minh số điện thoại` gate; no booking should exist.
5. The runner sets `phone_confirmed_at` for **its own local disposable QA user only**, mimicking a completed verification fixture without sending SMS.
6. Retry booking. The `Xác nhận đặt ca` button stays disabled until the attendance acknowledgement is selected.
7. For an unverified workplace, expect `Kiểm tra trước khi nhận ca` and explicit `Vẫn nhận ca`.
8. After confirmation, check a real `shift_bookings.status = booked` local row and `Ca của tôi` visibility.

## Execute and evidence

- macOS Edge CDP + loopback Supabase: `npm run verify:phase3`.
- Evidence under ignored `.verification-results/`: `phase3-phone-verification.png`, `phase3-unverified-workplace.png`, `phase3-worker-my-shifts.png`, `phase3-e2e-latest.json`.
- Network RPC/DB assertions back the UI checks. The CLI will fail if the phone gate or workplace acknowledgement is bypassed.
- **Excluded**: real SMS delivery, production OTP provider, Worker check-in/out, cancellation and real attendance on shift date.

## Safety

- Requires already-running local Docker/Supabase; Vite and Edge are launched in separate isolated processes.
- Mutates only a unique disposable local account, test Business, shift, booking, and phone-trust fixture. No remote credentials are used.
- Never represent a local DB phone-trust fixture as verification of the actual SMS/OTP integration.
