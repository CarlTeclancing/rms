# ChopPass implementation status

ChopPass uses `OnlineOrder` for purchases and scheduled meal fulfillment. It does not add a payment gateway, wallet, or transaction table. A purchase begins as `PENDING`; an administrator accepts it through the existing order status endpoint. That transition creates a subscription and its dated deliveries in one database transaction. Fulfillment orders carry `subscriptionReference`, `subscriptionPeriodReference`, and `subscriptionDeliveryReference`, have zero payable total, and use the existing kitchen and delivery agent workflows. Delivery completion increments the delivered meal count once.

## Deployment

1. Back up the PostgreSQL database.
2. Review `backend/prisma/migrations/20261228150000_choppass_schedule/migration.sql` against the attached PostgreSQL schema, then run `cd backend && npx prisma migrate deploy && npx prisma generate` before deploying the new backend code. This migration has been created but has not been applied to the live database.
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
- `POST /api/admin/choppass/generate-orders`: generate due fulfillment orders.

## Known gaps before production rollout

The new migration adds owned saved addresses, delivery address and product relations, per-delivery recipient and window fields, plan state, and subscription activity history. Existing published plans are backfilled to `PUBLISHED`. No live migration was run. Existing `Customer.address` remains text because the inspected database has no saved address table. The submitted SQL schema is still pending comparison.

Customer editing, per-date selection, and atomic recurring preference application are implemented. A detailed entitlement ledger, a full calendar grid, robust zone verification for arbitrary text addresses, translated ChopPass copy, and database-backed concurrency and workflow regression tests remain unresolved. The mobile and web views use the order endpoint directly rather than the normal cart review. Serverless deployments need a scheduled trigger for generation. Do not publish plans until the migration and these dependencies have been reviewed in staging.

## Verification performed

Prisma schema validation and client generation passed. Backend unit tests passed (53/53), the web production build passed, and Android Expo export passed. Database-backed tests and a live delivery-agent run have not yet been completed for this revision.

## File inventory

Database and backend: `backend/prisma/schema.prisma`, `backend/prisma/migrations/20261228120000_choppass/migration.sql`, `backend/src/services/chopPass.service.js`, `backend/src/routes/chopPass.routes.js`, `backend/src/routes/public.routes.js`, `backend/src/controllers/public.controller.js`, `backend/src/services/deliveryOperations.service.js`, `backend/src/app.js`, `backend/src/server.js`, `backend/src/docs/openapi.js`, and `backend/test/chopPass.test.js`.

Customer and admin web: `frontend/src/components/ChopPass.jsx`, `frontend/src/pages/PublicPortal.jsx`, `frontend/src/pages/ChopPassAdmin.jsx`, `frontend/src/services/api.js`, `frontend/src/App.jsx`, and `frontend/src/layouts/AppLayout.jsx`.

Mobile: `mobile/src/ChopPass.js`, `mobile/src/api.js`, and `mobile/App.js`.

Existing normal orders, checkout payment handling, order tracking, stock services, kitchen statuses, delivery agent authentication, delivery assignment, and notification tables remain in place. ChopPass calls these existing systems where the implementation above specifies.
