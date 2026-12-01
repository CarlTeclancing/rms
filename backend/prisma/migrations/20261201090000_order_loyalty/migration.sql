ALTER TABLE "OnlineOrder"
  ADD COLUMN "loyaltyCompletedAt" TIMESTAMP(3),
  ADD COLUMN "pointsAwarded" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "pointsRedeemed" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "monthlyRewardMonth" TEXT,
  ADD COLUMN "mealDiscount" DECIMAL(10,2) NOT NULL DEFAULT 0,
  ADD COLUMN "deliveryDiscount" DECIMAL(10,2) NOT NULL DEFAULT 0;

CREATE TABLE "CustomerLoyaltyMonth" (
  "customerId" TEXT NOT NULL,
  "month" TEXT NOT NULL,
  "completedOrders" INTEGER NOT NULL DEFAULT 0,
  "rewardOrderId" TEXT,
  CONSTRAINT "CustomerLoyaltyMonth_pkey" PRIMARY KEY ("customerId", "month"),
  CONSTRAINT "CustomerLoyaltyMonth_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "CustomerLoyaltyMonth_rewardOrderId_key" ON "CustomerLoyaltyMonth"("rewardOrderId");

-- Preserve existing point balances; do not award historical orders a second time.
UPDATE "OnlineOrder" o SET "loyaltyCompletedAt" = COALESCE(
  (SELECT MIN(e."createdAt") FROM "DeliveryTrackingEvent" e WHERE e."onlineOrderId" = o.id AND e.status = 'DELIVERED'),
  o."driverDeliveredAt", o."updatedAt"
) WHERE o.status = 'DELIVERED';
INSERT INTO "CustomerLoyaltyMonth" ("customerId", "month", "completedOrders")
SELECT "customerId", to_char("loyaltyCompletedAt" + interval '1 hour', 'YYYY-MM'), COUNT(*)::INTEGER
FROM "OnlineOrder" WHERE status = 'DELIVERED' AND "customerId" IS NOT NULL
GROUP BY "customerId", to_char("loyaltyCompletedAt" + interval '1 hour', 'YYYY-MM');
