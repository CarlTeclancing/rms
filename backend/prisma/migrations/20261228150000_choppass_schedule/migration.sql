-- AlterTable
ALTER TABLE "OnlineOrder" ADD COLUMN     "deliveryAddressId" TEXT;

-- AlterTable
ALTER TABLE "ChopPassPlan" ADD COLUMN     "availableOnMobile" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "availableOnWeb" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "beneficiaries" INTEGER NOT NULL DEFAULT 1,
ADD COLUMN     "currency" TEXT NOT NULL DEFAULT 'XAF',
ADD COLUMN     "deliveryFeeIncluded" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "displayOrder" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "durationUnit" TEXT NOT NULL DEFAULT 'week',
ADD COLUMN     "durationValue" INTEGER NOT NULL DEFAULT 1,
ADD COLUMN     "maxSubscribers" INTEGER,
ADD COLUMN     "mealsPerDelivery" INTEGER NOT NULL DEFAULT 1,
ADD COLUMN     "originalPrice" DECIMAL(10,2),
ADD COLUMN     "slug" TEXT,
ADD COLUMN     "state" TEXT NOT NULL DEFAULT 'DRAFT',
ADD COLUMN     "termsAndConditions" TEXT;

-- AlterTable
ALTER TABLE "ChopPassDelivery" ADD COLUMN     "addressId" TEXT,
ADD COLUMN     "addressSnapshot" TEXT,
ADD COLUMN     "recipientName" TEXT,
ADD COLUMN     "recipientPhone" TEXT,
ADD COLUMN     "windowEnd" TIMESTAMP(3),
ADD COLUMN     "zone" TEXT;

-- CreateTable
CREATE TABLE "ChopPassSubscriptionMeal" (
    "subscriptionId" TEXT NOT NULL,
    "menuItemId" TEXT NOT NULL,
    "productName" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "ChopPassSubscriptionMeal_pkey" PRIMARY KEY ("subscriptionId","menuItemId")
);

-- CreateTable
CREATE TABLE "ChopPassDeliveryMeal" (
    "id" TEXT NOT NULL,
    "deliveryId" TEXT NOT NULL,
    "subscriptionId" TEXT NOT NULL,
    "menuItemId" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL DEFAULT 1,
    "specialInstructions" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ChopPassDeliveryMeal_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ChopPassDeliveryPreference" (
    "id" TEXT NOT NULL,
    "subscriptionId" TEXT NOT NULL,
    "dayOfWeek" INTEGER NOT NULL,
    "deliveryTime" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ChopPassDeliveryPreference_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CustomerAddress" (
    "id" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "line" TEXT NOT NULL,
    "zone" TEXT,
    "latitude" DECIMAL(10,7),
    "longitude" DECIMAL(10,7),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CustomerAddress_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ChopPassActivity" (
    "id" TEXT NOT NULL,
    "subscriptionId" TEXT NOT NULL,
    "actorCustomerId" TEXT,
    "actorUserId" TEXT,
    "action" TEXT NOT NULL,
    "before" JSONB,
    "after" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ChopPassActivity_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ChopPassDeliveryMeal_subscriptionId_idx" ON "ChopPassDeliveryMeal"("subscriptionId");

-- CreateIndex
CREATE UNIQUE INDEX "ChopPassDeliveryMeal_deliveryId_menuItemId_key" ON "ChopPassDeliveryMeal"("deliveryId", "menuItemId");

-- CreateIndex
CREATE UNIQUE INDEX "ChopPassDeliveryPreference_subscriptionId_dayOfWeek_deliver_key" ON "ChopPassDeliveryPreference"("subscriptionId", "dayOfWeek", "deliveryTime");

-- CreateIndex
CREATE INDEX "CustomerAddress_customerId_idx" ON "CustomerAddress"("customerId");

-- CreateIndex
CREATE INDEX "ChopPassActivity_subscriptionId_createdAt_idx" ON "ChopPassActivity"("subscriptionId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "ChopPassPlan_slug_key" ON "ChopPassPlan"("slug");

-- AddForeignKey
ALTER TABLE "OnlineOrder" ADD CONSTRAINT "OnlineOrder_deliveryAddressId_fkey" FOREIGN KEY ("deliveryAddressId") REFERENCES "CustomerAddress"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChopPassDelivery" ADD CONSTRAINT "ChopPassDelivery_menuItemId_fkey" FOREIGN KEY ("menuItemId") REFERENCES "MenuItem"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChopPassDelivery" ADD CONSTRAINT "ChopPassDelivery_addressId_fkey" FOREIGN KEY ("addressId") REFERENCES "CustomerAddress"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChopPassSubscriptionMeal" ADD CONSTRAINT "ChopPassSubscriptionMeal_subscriptionId_fkey" FOREIGN KEY ("subscriptionId") REFERENCES "ChopPassSubscription"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChopPassSubscriptionMeal" ADD CONSTRAINT "ChopPassSubscriptionMeal_menuItemId_fkey" FOREIGN KEY ("menuItemId") REFERENCES "MenuItem"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChopPassDeliveryMeal" ADD CONSTRAINT "ChopPassDeliveryMeal_deliveryId_fkey" FOREIGN KEY ("deliveryId") REFERENCES "ChopPassDelivery"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChopPassDeliveryMeal" ADD CONSTRAINT "ChopPassDeliveryMeal_subscriptionId_menuItemId_fkey" FOREIGN KEY ("subscriptionId", "menuItemId") REFERENCES "ChopPassSubscriptionMeal"("subscriptionId", "menuItemId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChopPassDeliveryMeal" ADD CONSTRAINT "ChopPassDeliveryMeal_menuItemId_fkey" FOREIGN KEY ("menuItemId") REFERENCES "MenuItem"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChopPassDeliveryPreference" ADD CONSTRAINT "ChopPassDeliveryPreference_subscriptionId_fkey" FOREIGN KEY ("subscriptionId") REFERENCES "ChopPassSubscription"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CustomerAddress" ADD CONSTRAINT "CustomerAddress_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChopPassActivity" ADD CONSTRAINT "ChopPassActivity_subscriptionId_fkey" FOREIGN KEY ("subscriptionId") REFERENCES "ChopPassSubscription"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChopPassActivity" ADD CONSTRAINT "ChopPassActivity_actorCustomerId_fkey" FOREIGN KEY ("actorCustomerId") REFERENCES "Customer"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChopPassActivity" ADD CONSTRAINT "ChopPassActivity_actorUserId_fkey" FOREIGN KEY ("actorUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

