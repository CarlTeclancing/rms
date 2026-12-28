-- AlterTable
ALTER TABLE "OnlineOrder" ADD COLUMN     "chopPassConfiguration" JSONB,
ADD COLUMN     "chopPassPlanId" TEXT;

-- CreateTable
CREATE TABLE "ChopPassPlan" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "imageUrl" TEXT,
    "category" TEXT NOT NULL,
    "price" DECIMAL(10,2) NOT NULL,
    "mealCount" INTEGER NOT NULL,
    "durationDays" INTEGER NOT NULL,
    "featured" BOOLEAN NOT NULL DEFAULT false,
    "published" BOOLEAN NOT NULL DEFAULT false,
    "version" INTEGER NOT NULL DEFAULT 1,
    "rules" JSONB NOT NULL DEFAULT '{}',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ChopPassPlan_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ChopPassPlanMeal" (
    "planId" TEXT NOT NULL,
    "menuItemId" TEXT NOT NULL,

    CONSTRAINT "ChopPassPlanMeal_pkey" PRIMARY KEY ("planId","menuItemId")
);

-- CreateTable
CREATE TABLE "ChopPassSubscription" (
    "id" TEXT NOT NULL,
    "purchaseOrderId" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "planId" TEXT NOT NULL,
    "planSnapshot" JSONB NOT NULL,
    "configuration" JSONB NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "startsAt" TIMESTAMP(3) NOT NULL,
    "endsAt" TIMESTAMP(3) NOT NULL,
    "allocated" INTEGER NOT NULL,
    "delivered" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ChopPassSubscription_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ChopPassDelivery" (
    "id" TEXT NOT NULL,
    "subscriptionId" TEXT NOT NULL,
    "sequence" INTEGER NOT NULL,
    "scheduledAt" TIMESTAMP(3) NOT NULL,
    "menuItemId" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'SCHEDULED',
    "fulfillmentOrderId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ChopPassDelivery_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ChopPassPlan_published_featured_idx" ON "ChopPassPlan"("published", "featured");

-- CreateIndex
CREATE INDEX "ChopPassPlan_category_published_idx" ON "ChopPassPlan"("category", "published");

-- CreateIndex
CREATE UNIQUE INDEX "ChopPassSubscription_purchaseOrderId_key" ON "ChopPassSubscription"("purchaseOrderId");

-- CreateIndex
CREATE INDEX "ChopPassSubscription_customerId_status_idx" ON "ChopPassSubscription"("customerId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "ChopPassDelivery_fulfillmentOrderId_key" ON "ChopPassDelivery"("fulfillmentOrderId");

-- CreateIndex
CREATE INDEX "ChopPassDelivery_status_scheduledAt_idx" ON "ChopPassDelivery"("status", "scheduledAt");

-- CreateIndex
CREATE UNIQUE INDEX "ChopPassDelivery_subscriptionId_sequence_key" ON "ChopPassDelivery"("subscriptionId", "sequence");

-- AddForeignKey
ALTER TABLE "OnlineOrder" ADD CONSTRAINT "OnlineOrder_chopPassPlanId_fkey" FOREIGN KEY ("chopPassPlanId") REFERENCES "ChopPassPlan"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChopPassPlanMeal" ADD CONSTRAINT "ChopPassPlanMeal_planId_fkey" FOREIGN KEY ("planId") REFERENCES "ChopPassPlan"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChopPassPlanMeal" ADD CONSTRAINT "ChopPassPlanMeal_menuItemId_fkey" FOREIGN KEY ("menuItemId") REFERENCES "MenuItem"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChopPassSubscription" ADD CONSTRAINT "ChopPassSubscription_purchaseOrderId_fkey" FOREIGN KEY ("purchaseOrderId") REFERENCES "OnlineOrder"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChopPassSubscription" ADD CONSTRAINT "ChopPassSubscription_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChopPassSubscription" ADD CONSTRAINT "ChopPassSubscription_planId_fkey" FOREIGN KEY ("planId") REFERENCES "ChopPassPlan"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChopPassDelivery" ADD CONSTRAINT "ChopPassDelivery_subscriptionId_fkey" FOREIGN KEY ("subscriptionId") REFERENCES "ChopPassSubscription"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChopPassDelivery" ADD CONSTRAINT "ChopPassDelivery_fulfillmentOrderId_fkey" FOREIGN KEY ("fulfillmentOrderId") REFERENCES "OnlineOrder"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

