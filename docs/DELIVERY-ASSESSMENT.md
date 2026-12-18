# Delivery operations assessment — 17 December 2026

Inspected backend Prisma models/migrations, public/auth/settings controllers and routes, loyalty and realtime services, mobile App/API, administrative OnlineOrders/API/navigation, customer web portal, and the separate marketing website. No subscription fulfillment implementation exists. Existing automated tests cover customer login, loyalty/order input, service area, and errors; delivery behavior had no tests.

| Area | Existing implementation | Required change |
| --- | --- | --- |
| Identity | DeliveryAgent with unique public code; code alone authorizes public driver endpoints | Expiring single-use hashed invitations, password login, scoped JWT, revocation and suspension checks |
| Administration | Agent creation and manual dispatch in OnlineOrders | Account lifecycle, schedules, batch dispatch, finance and operational settings |
| Orders | OnlineOrder, statuses, tracking events, customer ownership, transaction locks | Enforced transitions, readiness independent of assignment, proof, immutable compensation snapshot |
| Mobile | Embedded driver mode, five tabs, manual location, acceptance/completion | Authenticated portal, actual history, schedule and earnings, offline cache, validated actions |
| Tracking | Socket.IO customer rooms and database events | Sanitize payloads, restrict dispatch events, permission-based GPS updates |
| Notifications | Persistent customer in-app notifications | Reuse for agents; deduplicate through transactional state changes. Push transport is absent |
| Finance | Driver commission field; no online order payment ledger/gateway | Explicit payment classification, cash ledger, earnings, manual settlement |
| Subscription | No subscription models, scheduler or entitlement ledger | Define provider contract; do not create another subscription system or claim credit consumption |
| Zones/scheduling | No workforce scheduling or batches | Add operational entities linked to existing agents and orders |

Security findings: unauthenticated driver actions; predictable codes treated as credentials; unconstrained completion from arbitrary states; acceptance can regress status; reads force agents online; raw full agent objects embedded in customer responses; public dispatch socket broadcasts; location request field mismatch in mobile. Production data must be retained. Legacy agents need administrator-issued invitations, not grandfathered public-code authentication.

Reuse the current Express/Prisma/PostgreSQL backend, bcrypt/JWT, sales permissions, AppSettings, OnlineOrder, DeliveryAgent, DeliveryTrackingEvent, Notification, customer loyalty settlement, React/Vite admin and Expo app. Additive migration only. Existing customer shopping, loyalty and administrative workflows remain in place. Preserve the unrelated dirty chopasap-web submodule.

Validation must distinguish unit tests, database integration, web builds, Expo bundling and native builds. Neither a JavaScript bundle nor mocked tests prove native GPS or PostgreSQL concurrency behavior. No production migration or deployment is authorized by this implementation task.
