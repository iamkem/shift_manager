# ShiftHuế — Pre-Round 3 validation snapshot

Captured: 2026-10-05, immediately before the approved targeted production cleanup.

Purpose: preserve aggregate Round 1 / Round 2 comparison data before clearing production analytics for a clean Round 3 baseline. This file contains aggregate counts only and no account identifiers.

## Funnel snapshot by campaign/content

| Campaign | Content | LPV events | LPV sessions | Business CTA sessions | Auth sessions | Onboarding sessions | Create started | Business created | Shift editor | Shift published |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| business_validation_v1 | peak_hours | 62 | 55 | 2 | 0 | 0 | 0 | 0 | 0 | 0 |
| business_validation_v1 | staff_absent | 251 | 208 | 3 | 2 | 0 | 0 | 0 | 0 | 0 |
| business_validation_v2 | peak_hours | 76 | 66 | 2 | 1 | 0 | 0 | 0 | 0 | 0 |
| business_validation_v2 | staff_absent | 128 | 106 | 9 | 3 | 1 | 1 | 1 | 2 | 1 |

## Interpretation caveat

The late Round 2 activation events on 2026-10-05 include manual production smoke testing performed after activation fixes. In particular, the Business-created / shift-published events must not be treated as organic paid-traffic conversions.

Round 3 starts only after the cleanup documented by this snapshot, so post-cleanup analytics can be analyzed independently.

## Post-cleanup verification

The approved targeted cleanup completed on 2026-10-05.

Preserved:
- 8 Auth users;
- 8 public users;
- 8 Worker profiles and their profile content;
- 30 push subscriptions;
- the private business-verification Storage bucket;
- schema, migrations, Admin/MFA and system configuration.

Reset to zero:
- Businesses, Business members and invites;
- shifts, bookings, reviews and reports;
- validation analytics;
- Business verification cases/submissions/evidence/checks/flags/events;
- marketplace notifications and push jobs;
- Worker workplace acknowledgements and temporary media access grants;
- workplace media;
- test-derived Worker reliability aggregates;
- Storage objects used by the test verification flow.
