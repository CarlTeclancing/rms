# ChopPass implementation status

ChopPass uses `OnlineOrder` for purchases and scheduled meal fulfillment. It does not add a payment gateway, wallet, or transaction table. A purchase begins as `PENDING`; an administrator accepts it through the existing order status endpoint. That transition creates a subscription and its dated deliveries in one database transaction. Fulfillment orders carry `subscriptionReference`, `subscriptionPeriodReference`, and `subscriptionDeliveryReference`, have zero payable total, and use the existing kitchen and delivery agent workflows. Delivery completion increments the delivered meal count once.

Customers with an active, unexpired ChopPass earn 100 loyalty points per delivered order instead of the standard 50. The points are awarded once through the existing order status service. Web and mobile show a dismissible subscription invitation to signed-in customers without an active plan; the web portal also shows it to guests. The invitation opens the ChopPass tab. The separate saved-address form was removed from ChopPass; the delivery address field in purchase checkout remains required. Administrators create and edit plans in a labeled dialog. Shared meal links use `/?meal=<id>` so the portal opens the meal directly, and old `/share/meal/<id>` links redirect to that route.

## Deployment

1. Back up the PostgreSQL database.
2. The three additive migrations `20261228150000_choppass_schedule`, `20261228160000_choppass_design`, and `20261228170000_choppass_draft_plans` were applied to the configured hosted database on 2026-12-28. Run `cd backend && npm run prisma:generate` before deploying new backend code.
3. Deploy the web app and mobile app. No plans are published automatically.
4. In the admin ChopPass page, create a draft using existing menu meals and delivery windows in `HH:MM-HH:MM` format, then publish it.
5. Staff must confirm each purchase order in the existing Orders page. A `PENDING` purchase does not grant meals.
6. On a persistent backend process, `server.js` generates orders on startup and hourly. It converts deliveries due within 24 hours to existing orders. For serverless deployments, schedule `POST /api/admin/choppass/generate-orders` with a `sales:write` bearer token at least daily. The admin page also provides a manual trigger.

## Customer purchase

Web and mobile show published plans, eligible meals, schedule choices, an address field, and a server quote. They submit to the existing `POST /api/public/orders` endpoint with a `chopPass` object and the normal customer session token. The server calculates the price and delivery fee. The purchase order is visible in the normal order system. No meal stock is deducted until a scheduled fulfillment order is generated.

## API additions

- `GET /api/choppass/plans`, `/categories`, `/plans/:id`, `/plans/:id/quote`: public discovery and current quote.
- `GET /api/choppass/subscriptions`, `/subscriptions/:id`: customer owned subscriptions with deliveries.
- `GET|POST /api/choppass/addresses`: customer owned saved delivery addresses.
- `GET /api/choppass/plans/:id/slots?date=YYYY-MM-DD&addressId=...`: slot capacity for an owned address.
- `PATCH /api/choppass/subscriptions/:id/deliveries/:deliveryId`: edit one eligible delivery.
- `POST /api/choppass/subscriptions/:id/recurring`: apply preferences in one transaction to future eligible deliveries.
- `POST /api/public/orders`: existing order route, accepting `{requestId, chopPass: {planId, menuItemId, startDate, deliveryDays, timeWindow, address}}`.
- `GET|POST /api/admin/choppass/plans`, `PATCH /api/admin/choppass/plans/:id`, `POST /api/admin/choppass/plans/:id/publish|suspend|archive`: plan management.
- `GET /api/admin/choppass/subscribers`: paginated subscriber list.
- `GET /api/admin/choppass/subscribers/:id/activity`: administrative subscription activity history.
- `POST /api/admin/choppass/generate-orders`: generate due fulfillment orders.

## Known gaps before production rollout

The attached PostgreSQL schema was adapted to the existing Prisma architecture. Its bigint `user_id`, `product_id`, `purchase_order_id`, and address IDs map to the app's text-ID `Customer`, `MenuItem`, `OnlineOrder`, and new `CustomerAddress` records. The existing `OnlineOrderItem` already has order and product foreign keys. Category names use the existing `ChopPassPlan.category` field rather than a duplicate category table. The SQL's 20 plans are seeded as unpublished drafts with no eligible meals; administrators must associate actual food products before publishing. `durationDays` represents a month as 30 days. The schema adds purchased eligible meal snapshots and per-delivery quantity rows, plus database triggers for immutable purchase terms, slot validity, and meal allowances. Existing published plans are backfilled to `PUBLISHED`.

Assumptions: a delivery agent's shift capacity counts delivery packages, while kitchen capacity counts individual meals. The current service area is Yaoundé; a saved address needs a matching staffed delivery zone before its slot can be booked. Africa/Douala is UTC+01:00 without a seasonal clock change. The 20 seeded plans stay drafts because their eligible `MenuItem` records cannot be inferred from the supplied SQL's example product IDs.

Customer editing, per-date selection, atomic recurring preference application, saved addresses, and navigable week and month calendars are implemented. Pause, skip, robust zone verification for arbitrary text addresses, complete French ChopPass copy, and database-backed concurrency and workflow regression tests remain unresolved. The mobile and web views use the order endpoint directly rather than the normal cart review. Serverless deployments need a scheduled trigger for generation. Do not publish plans until these dependencies have been reviewed in staging.

## Verification performed

Prisma schema validation and client generation passed. Backend unit tests passed (54/54), the web production build passed, and Android Expo export passed after the multi-meal UI changes. On 2026-12-28, the hosted database rejected a `REVOKE` in the design migration; after verifying that the failed transaction left no design objects behind, the failed migration was marked rolled back, the unsupported statement was removed, and both the design and draft-plan migrations applied successfully. Database-backed concurrency tests and a live delivery-agent run have not yet been completed.

## File inventory

The hosted Prisma database rejects `GRANT` and `REVOKE` statements from its restricted role. The failed design migration was rolled back, its unsupported `REVOKE` removed, and `prisma:migrate` now uses `prisma migrate deploy` for this hosted database. Keep database credentials in trusted backend services only. Database privilege changes need the database provider or an administrator role.

Database and backend: `backend/prisma/schema.prisma`, `backend/prisma/migrations/20261228120000_choppass/migration.sql`, `backend/src/services/chopPass.service.js`, `backend/src/routes/chopPass.routes.js`, `backend/src/routes/public.routes.js`, `backend/src/controllers/public.controller.js`, `backend/src/services/deliveryOperations.service.js`, `backend/src/app.js`, `backend/src/server.js`, `backend/src/docs/openapi.js`, and `backend/test/chopPass.test.js`.

Customer and admin web: `frontend/src/components/ChopPass.jsx`, `frontend/src/pages/PublicPortal.jsx`, `frontend/src/pages/ChopPassAdmin.jsx`, `frontend/src/services/api.js`, `frontend/src/App.jsx`, and `frontend/src/layouts/AppLayout.jsx`.

Mobile: `mobile/src/ChopPass.js`, `mobile/src/api.js`, and `mobile/App.js`.

Existing normal orders, checkout payment handling, order tracking, stock services, kitchen statuses, delivery agent authentication, delivery assignment, and notification tables remain in place. ChopPass calls these existing systems where the implementation above specifies.
