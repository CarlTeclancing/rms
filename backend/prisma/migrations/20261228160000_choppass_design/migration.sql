-- Adapted from the supplied bigint-based design to the existing text-ID Prisma schema.
-- Existing purchased records remain intact; new plans are drafts without eligible meals.
UPDATE "ChopPassPlan" SET "state" = 'PUBLISHED' WHERE "published" = true;
ALTER TABLE "ChopPassPlanMeal" ADD COLUMN "isDefault" BOOLEAN NOT NULL DEFAULT false, ADD COLUMN "isActive" BOOLEAN NOT NULL DEFAULT true;

INSERT INTO "ChopPassSubscriptionMeal" ("subscriptionId", "menuItemId", "productName", "isActive")
SELECT DISTINCT s.id, pm."menuItemId", m.name, true
FROM "ChopPassSubscription" s
JOIN "ChopPassPlanMeal" pm ON pm."planId" = s."planId"
JOIN "MenuItem" m ON m.id = pm."menuItemId"
ON CONFLICT DO NOTHING;

INSERT INTO "ChopPassDeliveryMeal" (id, "deliveryId", "subscriptionId", "menuItemId", quantity, "updatedAt")
SELECT 'legacy-' || d.id, d.id, d."subscriptionId", d."menuItemId", 1, NOW()
FROM "ChopPassDelivery" d
JOIN "ChopPassSubscriptionMeal" sm ON sm."subscriptionId" = d."subscriptionId" AND sm."menuItemId" = d."menuItemId"
WHERE NOT EXISTS (SELECT 1 FROM "ChopPassDeliveryMeal" dm WHERE dm."deliveryId" = d.id)
ON CONFLICT DO NOTHING;

ALTER TABLE "ChopPassDeliveryMeal" ADD CONSTRAINT "ChopPassDeliveryMeal_quantity_positive" CHECK (quantity > 0);
ALTER TABLE "ChopPassPlan" ADD CONSTRAINT "ChopPassPlan_quantities_positive" CHECK ("mealCount" > 0 AND "mealsPerDelivery" > 0 AND "mealsPerDelivery" <= "mealCount" AND beneficiaries > 0 AND "durationDays" > 0);
ALTER TABLE "ChopPassPlan" ADD CONSTRAINT "ChopPassPlan_state_valid" CHECK (state IN ('DRAFT','PUBLISHED','SUSPENDED','ARCHIVED'));
ALTER TABLE "ChopPassPlan" ADD CONSTRAINT "ChopPassPlan_currency_xaf" CHECK (currency = 'XAF');
ALTER TABLE "ChopPassDeliveryPreference" ADD CONSTRAINT "ChopPassPreference_day_valid" CHECK ("dayOfWeek" BETWEEN 0 AND 6);
ALTER TABLE "ChopPassDeliveryPreference" ADD CONSTRAINT "ChopPassPreference_time_valid" CHECK ("deliveryTime" ~ '^(1[0-8]):(00|30)$');

CREATE OR REPLACE FUNCTION choppass_protect_purchased_terms() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW."purchaseOrderId" IS DISTINCT FROM OLD."purchaseOrderId"
     OR NEW."customerId" IS DISTINCT FROM OLD."customerId"
     OR NEW."planId" IS DISTINCT FROM OLD."planId"
     OR NEW."planSnapshot" IS DISTINCT FROM OLD."planSnapshot"
     OR NEW.configuration IS DISTINCT FROM OLD.configuration
     OR NEW.allocated IS DISTINCT FROM OLD.allocated
     OR NEW."startsAt" IS DISTINCT FROM OLD."startsAt"
     OR NEW."endsAt" IS DISTINCT FROM OLD."endsAt" THEN
    RAISE EXCEPTION 'Purchased ChopPass terms are immutable';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER choppass_protect_purchased_terms BEFORE UPDATE ON "ChopPassSubscription"
FOR EACH ROW EXECUTE FUNCTION choppass_protect_purchased_terms();

CREATE OR REPLACE FUNCTION choppass_validate_delivery_meal() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE sub_row "ChopPassSubscription"%ROWTYPE;
delivery_row "ChopPassDelivery"%ROWTYPE;
total_count bigint;
delivery_count bigint;
target_sub text;
target_delivery text;
excluded_id text;
BEGIN
  IF TG_OP = 'DELETE' THEN
    target_sub := OLD."subscriptionId";
    target_delivery := OLD."deliveryId";
  ELSE
    target_sub := NEW."subscriptionId";
    target_delivery := NEW."deliveryId";
  END IF;
  SELECT * INTO sub_row FROM "ChopPassSubscription" WHERE id = target_sub FOR UPDATE;
  SELECT * INTO delivery_row FROM "ChopPassDelivery" WHERE id = target_delivery FOR UPDATE;
  IF delivery_row.id IS NULL OR delivery_row."subscriptionId" <> target_sub THEN RAISE EXCEPTION 'Delivery and subscription do not match'; END IF;
  IF delivery_row.status NOT IN ('HELD','SCHEDULED') OR delivery_row."fulfillmentOrderId" IS NOT NULL THEN RAISE EXCEPTION 'Delivery meals are locked'; END IF;
  IF TG_OP = 'UPDATE' THEN
    excluded_id := OLD.id;
    IF NEW."deliveryId" <> OLD."deliveryId" OR NEW."subscriptionId" <> OLD."subscriptionId" THEN RAISE EXCEPTION 'Meal selections cannot be transferred'; END IF;
  END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  IF NOT EXISTS (SELECT 1 FROM "ChopPassSubscriptionMeal" WHERE "subscriptionId" = target_sub AND "menuItemId" = NEW."menuItemId" AND "isActive" = true) THEN RAISE EXCEPTION 'Meal is not in purchased catalog'; END IF;
  SELECT COALESCE(SUM(dm.quantity),0) INTO total_count FROM "ChopPassDeliveryMeal" dm JOIN "ChopPassDelivery" d ON d.id = dm."deliveryId" WHERE dm."subscriptionId" = target_sub AND d.status NOT IN ('CANCELLED','SKIPPED') AND dm.id IS DISTINCT FROM excluded_id;
  SELECT COALESCE(SUM(quantity),0) INTO delivery_count FROM "ChopPassDeliveryMeal" WHERE "deliveryId" = target_delivery AND id IS DISTINCT FROM excluded_id;
  IF total_count + NEW.quantity > sub_row.allocated THEN RAISE EXCEPTION 'Purchased meal allowance exceeded'; END IF;
  IF delivery_count + NEW.quantity > COALESCE((sub_row."planSnapshot"->>'mealsPerDelivery')::int,1) THEN RAISE EXCEPTION 'Per-delivery meal allowance exceeded'; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER choppass_validate_delivery_meal BEFORE INSERT OR UPDATE OR DELETE ON "ChopPassDeliveryMeal"
FOR EACH ROW EXECUTE FUNCTION choppass_validate_delivery_meal();

CREATE OR REPLACE FUNCTION choppass_validate_delivery_slot() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE sub_row "ChopPassSubscription"%ROWTYPE;
local_at timestamp;
local_day date;
local_time time;
allowed_days jsonb;
BEGIN
  SELECT * INTO sub_row FROM "ChopPassSubscription" WHERE id = NEW."subscriptionId";
  IF sub_row.id IS NULL THEN RAISE EXCEPTION 'Subscription does not exist'; END IF;
  IF TG_OP = 'UPDATE' THEN
    IF NEW."subscriptionId" <> OLD."subscriptionId" THEN RAISE EXCEPTION 'Delivery cannot be transferred'; END IF;
    IF OLD.status = 'DELIVERED' AND NEW.status <> 'DELIVERED' THEN RAISE EXCEPTION 'Completed delivery cannot be reopened'; END IF;
    IF (NEW."scheduledAt", NEW."addressId", NEW."menuItemId") IS DISTINCT FROM (OLD."scheduledAt", OLD."addressId", OLD."menuItemId")
      AND (OLD.status <> 'SCHEDULED' OR OLD."fulfillmentOrderId" IS NOT NULL) THEN RAISE EXCEPTION 'Dispatched delivery cannot be edited'; END IF;
  END IF;
  local_at := (NEW."scheduledAt" AT TIME ZONE 'UTC') AT TIME ZONE 'Africa/Douala';
  local_day := local_at::date;
  local_time := local_at::time;
  IF local_time < TIME '10:00' OR local_time > TIME '18:30' OR EXTRACT(MINUTE FROM local_time) NOT IN (0,30) OR EXTRACT(SECOND FROM local_time) <> 0 THEN RAISE EXCEPTION 'Delivery must start on a 30-minute slot between 10:00 and 18:30 Africa/Douala'; END IF;
  IF sub_row.configuration ? 'startDate' THEN
    IF local_day < (sub_row.configuration->>'startDate')::date OR local_day >= (sub_row.configuration->>'startDate')::date + COALESCE((sub_row."planSnapshot"->>'durationDays')::int,1) THEN RAISE EXCEPTION 'Delivery date is outside purchased plan'; END IF;
  END IF;
  allowed_days := sub_row."planSnapshot"->'rules'->'deliveryDays';
  IF jsonb_typeof(allowed_days) = 'array' AND NOT allowed_days @> to_jsonb(ARRAY[EXTRACT(DOW FROM local_day)::int]) THEN RAISE EXCEPTION 'Delivery weekday is not allowed'; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER choppass_validate_delivery_slot BEFORE INSERT OR UPDATE ON "ChopPassDelivery"
FOR EACH ROW EXECUTE FUNCTION choppass_validate_delivery_slot();

REVOKE ALL ON "ChopPassPlan", "ChopPassPlanMeal", "ChopPassSubscription", "ChopPassDelivery",
  "ChopPassSubscriptionMeal", "ChopPassDeliveryMeal", "ChopPassDeliveryPreference", "ChopPassActivity", "CustomerAddress" FROM PUBLIC;

CREATE INDEX "ChopPassPlan_state_displayOrder_idx" ON "ChopPassPlan"(state, "displayOrder");
CREATE INDEX "ChopPassSubscription_planId_status_idx" ON "ChopPassSubscription"("planId", status);
CREATE INDEX "ChopPassDelivery_subscriptionId_status_idx" ON "ChopPassDelivery"("subscriptionId", status);
CREATE INDEX "ChopPassDelivery_pending_fulfillment_idx" ON "ChopPassDelivery"("scheduledAt") WHERE status = 'SCHEDULED' AND "fulfillmentOrderId" IS NULL;
