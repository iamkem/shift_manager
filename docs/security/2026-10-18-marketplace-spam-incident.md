# ShiftHuế — Incident investigation: coordinated signup and fake listings (2026-10-18)

Status: **INVESTIGATED / CONTAINED LISTINGS** (initial incident report; backend review gate deployed in the 2026-10-19 follow-up).
Investigation date: 2026-10-18 (Asia/Ho_Chi_Minh).
Production: Supabase project `svzywsimibnedhamyhaq`.
Source baseline: `master`, commit `58d5e36`.
Scope: read-only forensic review of Supabase records/logs and local source; *the separate containment action on affected Business rows was performed before this report*. No Auth deletions, source deployment, or new DB migrations performed by this investigation.

## Executive assessment

**High confidence** that the October 18 wave is coordinated, scripted, and synthetic rather than genuine marketplace demand. **Moderate confidence** that the actor was probing/automating the onboarding/publishing workflow or deliberately polluting marketplace data. **Insufficient evidence** for admin compromise, RLS bypass, database exfiltration, phishing conversion, a named attacker, or a competitor-driven attack. The exact motive is unknown.

The relevant failure mode is an **identity-churn / sybil attack on business workflows**: account-level throttles and a three-open-shift cap are scoped to an authenticated user; creating many independently confirmed temporary-email accounts works around those per-account limits. The anomaly scanner did detect aggregate spikes but only alerted.

## Grounded production observations

- **35** new Auth accounts on 2026-10-18 local date. All had confirmed email and none had confirmed phone, all had `worker` role in `public.users`.
- Email domains: **18** at `bbjbinin.mn`, **17** at `manornewtech.org`; no Gmail accounts in this cohort. VerifyMail classifies these as disposable mail domains associated with Barid Temp Mail (third-party classification; not an assertion about the operator).
- **29** Businesses created on October 18, all unverified, one per 29 of these accounts; **6** cohort accounts own no Business.
- **57** shifts created (29 Businesses: 28 with two shifts, one with one), all published/open at observation and future-dated, **0** bookings. Business names use a numbered synthetic series (e.g. `Quán Cà Phê Huế 002`, `Tiệm Bánh Huế 026`).
- **27 distinct descriptions** across 57 shifts and **6 distinct pay amounts**. Text repeats `Cao 1/Cao 2 cần người phụ việc tại ... TP Huế. Làm theo ca, trả công sau ca theo thỏa thuận.` (representative verbatim sample). This is template-generated-looking content, not evidence of an LLM specifically.
- The 57 shifts contain **55 distinct address strings** and **57 distinct geocoordinate pairs**, all concentrated around Huế (lat ~16.414–16.513; long ~107.566–107.665). All have requirements and benefits; no images, no location notes.
- Business contact fields: **29 distinct numbers, 29 distinct contact names**, none of the Businesses had website/Facebook URLs.
- Pattern scan of shift descriptions found **0** explicit links or strings for Telegram/Zalo, deposits, bank transfer. This **reduces**, but cannot rule out, recruitment fraud risk; the contact phone field could still be exploited and was not authenticated.
- In `analytics_events` for the 35-user cohort: `auth_signed_in` 30 times and `business_onboarding_viewed` 8 times, from only **2 users**; no `business_created` or `business_shift_published` tracked for the cohort. Analytics is lossy; however this is consistent with bypassing normal UI flow and using RPCs directly.
- Logs in 2026-10-18 09:00–11:15 UTC window: successful `POST /auth/v1/signup`, `GET /auth/v1/verify`, `POST /auth/v1/token`, `POST /rest/v1/rpc/create_business`, `POST /rest/v1/rpc/save_business_shift_v2`. Several initial `curl/8.18.0` RPC requests got HTTP 401/400 before some HTTP 200; later high-volume success mainly advertised Linux Chrome 131 for RPC/verification and Android Chrome 155 for registration/token. User-agent headers are client-controlled and not reliable proof of actual platform.
- Request source observed on successful Business/shift calls: **116.98.249.132**, Cloudflare metadata Viettel Group / VN / Huế. Some signup rate-limit rejections also came from Cloudflare network IP **104.28.217.54**. IP-based geolocation does not identify a person, device, or real physical location; dynamic/shared/VPN/proxy use is possible.
- Auth rate-limits did eventually apply: many `429 over_email_send_rate_limit` failures. A `captcha_failed` event also exists, while 35 registrations succeeded. **Do not claim a CAPTCHA software vulnerability** from these signals; accepted tokens, solver/browser automation, configuration gaps, or other flows require separate verification.
- Security monitoring recorded **9** alert records on Oct 18: account-creation, Business-creation, and shift-creation spike warnings/criticals; **9** admin in-app `security_alert` notifications. Existing detector is *observe-and-notify only*, not an enforcement gate.
- No evidence in this limited investigation that `public.users.role` was escalated, admin MFA was bypassed, or the identity/ownership guard of `create_business` / `save_business_shift_v2` was broken.
- The earlier Oct 6 security incident had 15 accounts / 45 shifts before CAPTCHA cutover per `docs/security/2026-10-06-security-audit.md`. Similar attack *class*, but there is not enough retained identity evidence to attribute both waves to the same actor.

## Timeline (ICT UTC+7)

| Window | Signal |
| --- | --- |
| ~16:07–17:20 | Initial signup/confirmation and smaller number of RPC calls, including failed `curl` probes; first Businesses/shifts appear |
| ~17:30–17:47 | Repeated signup → verify → Business → two shifts workflow; numerous HTTP 200 writes |
| ~17:35–17:50 | Security scanner generated aggregate anomaly alerts (`10:35–10:50Z`) |
| ~17:45–17:53 | Signup `429` from email send rate limit rises; some successful signups still occur |
| After containment | All 29 October 18 Businesses set to `restricted`, 57 shifts retained for forensics. `get_open_shifts()` confirmed **0** of those listings visible; as rechecked, **0** currently public shifts. Earlier Oct 8 Business left unchanged. |

Timeline is assembled from stored row timestamps, sampled unified gateway logs, and alerts. It is not a complete recording of each user interaction.

## Source-level root cause

1. `supabase/migrations/20261006065139_business_anti_abuse.sql`:
   - `create_business` verifies `auth.uid()`, locks **per user**, limits one Business without confirmed phone and checks hourly/daily **per-user** creation.
   - `save_business_shift_v2` verifies operator membership, checks per-account creation and up to three open/future shifts for accounts without confirmed phone, and per-Business cap.
   - Each attacker-controlled account creating one Business and two shifts stays beneath these controls.
2. `supabase/migrations/20261006071656_security_monitoring.sql`:
   - aggregate counts of 5+ accounts / 10 minutes, 5+ Business / 10 minutes, 10+ shifts / 10 minutes do generate `security_alert` records and admin notifications. No built-in automatic publication block.
3. `src/components/AuthModal.tsx`:
   - signup/login pass Turnstile CAPTCHA token via Supabase Auth. Server logs include `captcha_failed` but successful account creation; do not confuse token passage with guaranteed bot prevention.
4. `src/data/businessOnboardingData.ts` and `src/data/businessData.ts`:
   - normal frontend calls exposed authenticated PostgREST RPCs. An automated authenticated client can call the same RPC without routing through UI instrumentation.
5. DB RLS / API:
   - direct mutations of Business/shift tables are not permitted to ordinary app roles; RPCs use `SECURITY DEFINER` but verified owner/operator checks. This incident illustrates *business-logic abuse with valid low-privilege accounts*, not demonstrated privilege escalation.

## Containment and residual risk

- A separate already-performed reversible containment set only the 29 October 18 unverified Businesses belonging to same-day unverified-phone owners to `marketplace_status='restricted'`. All 57 shifts remain in the database, but are filtered from `get_open_shifts()` and public RLS reads. No user accounts deleted or banned.
- **6** still-confirmed temporary-email accounts from this wave have no Business. They could still start onboarding; the actor can also register new mailboxes from other domains.
- Existing `restricted` protection prevents publishing from quarantined workplaces. It does not prevent new registered accounts creating fresh Business profiles. Thus this is temporary containment, **not** a durable anti-sybil fix.
- Monitoring alerts are only in-app without admin browser push enabled (documented prior caveat). No assumption of email/SMS incident alert delivery.
- Do not remove suspect accounts or log evidence until retention/export and any needed investigation are completed.

## Motive hypotheses and confidence

| Hypothesis | Support | Limitation |
| --- | --- | --- |
| Automated workflow testing / anti-abuse probing | **Moderate**: curl error-to-success, segmented browser user agents, rapid account churn, complete valid RPC flow | Cannot know intent; no admission or actor identity |
| Intentional fake-listing/data pollution | **Moderate–high**: numbered Businesses, template text, numerous generated locations; observable consequence | Could be side effect of an automated test, not actual goal |
| Recruitment scam/lead farming | **Low with available evidence**: contact numbers exist, but no outbound links, deposits, or bookings | Off-platform use of phone/contact information untested |
| Admin takeover / sensitive-data exfiltration | **Not supported** by reviewed logs/roles | Negative evidence limited to accessed scope |
| Named local adversary or competitor | **Unsupported** | IP geolocation is not attribution |

**Best supported conclusion:** a coordinated scripted fake-account and fake-listing campaign exploiting the legitimate public Business activation workflow. **Ultimate motive and actor identity unknown**.

## Recommended actions (not implemented in this investigation)

**Immediate:**
- Keep 29 workplaces restricted; consider manually reviewing/suspending the 35 accounts (with a documented evidence/appeal path) before allowing any to publish. Preserve raw identifiers internally, not in public issues.
- Enable real-time admin push/secure notifications; triage security alerts within minutes.
- Build an admin moderation queue / temporary hold for new high-risk workplaces (especially disposable mail, unusually fast signup-to-publish, synthetic template patterns). Avoid blanket OTP requirements for all real Huế businesses.

**Short-term technical hardening:**
- Introduce an authoritative **server-side publication trust gate**, checking account maturity/risk, verified non-disposable email where warranted, known verification status, velocity anomalies, and repeated content signals. Enforce in `save_business_shift_v2` (and equivalent publish entrypoints), not UI alone. Use `restricted` as the existing isolation mechanism.
- Treat disposable email domain detection as **one weighted risk signal**, using a maintained reputation provider/list and manual fallback, not just hardcoding two current domains.
- Implement cross-account, cross-workplace abnormal velocity control at a trusted edge/gateway where real client IP is available; do not trust caller-supplied IP headers in a PostgREST SQL function. If a gateway is introduced, revoke direct access to the old mutation RPCs or the gateway can be bypassed.
- Add replay/regression tests for 35 accounts × 1 Business × 2 shifts and for legitimate new Business onboarding. Tests must not hit live Auth or alter production.
- Verify Turnstile challenge configuration, backend Auth enforcement and token reuse behavior from legitimate test flows, using low-rate isolated test accounts. The current logs alone do not establish a Turnstile defect.

**Operational:**
- Keep immutable samples of gateway/auth logs, alert rows and key DB metadata before retention expires; respect PII minimization.
- Exclude fake accounts/Businesses/shifts from Round 3 conversion metrics; keep them isolated from genuine-market validation.
- Review previous Oct 8 Business separately; do not presume it is part of this cohort.

## Evidence pointers

Internal:
- Supabase `auth.users`, `public.users`, `public.businesses`, `public.business_members`, `public.shifts`, `public.analytics_events`, `public.security_alerts`, `public.notifications`.
- Supabase unified log sources `edge_logs`, `auth_logs`, sampled 2026-10-18 09:00–11:15Z; note log windows are capped at 24 hours and may expire.
- Migration source and `docs/security/2026-10-06-security-audit.md`.

External:
- https://verifymail.io/domain/bbjbinin.mn — third-party disposable-domain classification, Barid.
- https://verifymail.io/domain/manornewtech.org — second domain reported in the same provider family (verify live if needed).
- https://supabase.com/docs/guides/auth/auth-captcha — supported server-side Turnstile/Auth setup.

All attribution, causality, and motives beyond the observed facts are explicitly hypotheses.
