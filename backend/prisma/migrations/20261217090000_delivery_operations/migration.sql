-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "OnlineOrderStatus" ADD VALUE 'FAILED';
ALTER TYPE "OnlineOrderStatus" ADD VALUE 'RETURNED';

-- AlterTable
ALTER TABLE "OnlineOrder" ADD COLUMN     "assignmentDeadline" TIMESTAMP(3),
ADD COLUMN     "batchId" TEXT,
ADD COLUMN     "cashDue" DECIMAL(10,2) NOT NULL DEFAULT 0,
ADD COLUMN     "deliveredProof" JSONB,
ADD COLUMN     "deliveryPin" TEXT,
ADD COLUMN     "kitchenReadyAt" TIMESTAMP(3),
ADD COLUMN     "packageCount" INTEGER NOT NULL DEFAULT 1,
ADD COLUMN     "paymentStatus" TEXT NOT NULL DEFAULT 'UNCONFIRMED',
ADD COLUMN     "proofAttempts" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "scheduledAt" TIMESTAMP(3),
ADD COLUMN     "stopPosition" INTEGER,
ADD COLUMN     "subscriptionDeliveryReference" TEXT,
ADD COLUMN     "subscriptionPeriodReference" TEXT,
ADD COLUMN     "subscriptionReference" TEXT,
ADD COLUMN     "windowEnd" TIMESTAMP(3),
ADD COLUMN     "zone" TEXT;

-- AlterTable
ALTER TABLE "DeliveryAgent" ADD COLUMN     "accountStatus" TEXT NOT NULL DEFAULT 'INVITED',
ADD COLUMN     "activationAttempts" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "activationExpiresAt" TIMESTAMP(3),
ADD COLUMN     "activationHash" TEXT,
ADD COLUMN     "capacity" INTEGER NOT NULL DEFAULT 8,
ADD COLUMN     "compensationPerDelivery" DECIMAL(10,2),
ADD COLUMN     "email" TEXT,
ADD COLUMN     "emergencyContact" TEXT,
ADD COLUMN     "employmentType" TEXT NOT NULL DEFAULT 'INDEPENDENT',
ADD COLUMN     "residentialArea" TEXT,
ADD COLUMN     "sessionVersion" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "userId" TEXT,
ADD COLUMN     "zones" TEXT[] DEFAULT ARRAY[]::TEXT[];

-- AlterTable
ALTER TABLE "Notification" ADD COLUMN     "agentId" TEXT;

-- AlterTable
ALTER TABLE "AppSettings" ADD COLUMN     "deliveryConfig" JSONB NOT NULL DEFAULT '{}';

-- CreateTable
CREATE TABLE "DeliveryBatch" (
    "id" TEXT NOT NULL,
    "reference" TEXT NOT NULL,
    "agentId" TEXT NOT NULL,
    "zone" TEXT NOT NULL,
    "pickupLocation" TEXT NOT NULL,
    "scheduledAt" TIMESTAMP(3) NOT NULL,
    "windowEnd" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DeliveryBatch_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DeliveryShift" (
    "id" TEXT NOT NULL,
    "agentId" TEXT NOT NULL,
    "startsAt" TIMESTAMP(3) NOT NULL,
    "endsAt" TIMESTAMP(3) NOT NULL,
    "zone" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DeliveryShift_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DeliveryLedger" (
    "id" TEXT NOT NULL,
    "reference" TEXT NOT NULL,
    "agentId" TEXT NOT NULL,
    "orderId" TEXT,
    "type" TEXT NOT NULL,
    "amount" DECIMAL(10,2) NOT NULL,
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "actorId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DeliveryLedger_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DeliveryIncident" (
    "id" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "agentId" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "resolution" TEXT,
    "resolvedBy" TEXT,
    "resolvedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DeliveryIncident_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DeliveryAudit" (
    "id" TEXT NOT NULL,
    "actorId" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "resourceId" TEXT NOT NULL,
    "details" JSONB NOT NULL DEFAULT '{}',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DeliveryAudit_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "DeliveryBatch_reference_key" ON "DeliveryBatch"("reference");

-- CreateIndex
CREATE INDEX "DeliveryBatch_agentId_scheduledAt_idx" ON "DeliveryBatch"("agentId", "scheduledAt");

-- CreateIndex
CREATE INDEX "DeliveryShift_agentId_startsAt_endsAt_idx" ON "DeliveryShift"("agentId", "startsAt", "endsAt");

-- CreateIndex
CREATE UNIQUE INDEX "DeliveryLedger_reference_key" ON "DeliveryLedger"("reference");

-- CreateIndex
CREATE INDEX "DeliveryLedger_agentId_type_createdAt_idx" ON "DeliveryLedger"("agentId", "type", "createdAt");

-- CreateIndex
CREATE INDEX "DeliveryIncident_agentId_createdAt_idx" ON "DeliveryIncident"("agentId", "createdAt");

-- CreateIndex
CREATE INDEX "DeliveryIncident_resolvedAt_idx" ON "DeliveryIncident"("resolvedAt");

-- CreateIndex
CREATE INDEX "DeliveryAudit_resourceId_createdAt_idx" ON "DeliveryAudit"("resourceId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "OnlineOrder_subscriptionDeliveryReference_key" ON "OnlineOrder"("subscriptionDeliveryReference");

-- CreateIndex
CREATE INDEX "OnlineOrder_deliveryAgentId_scheduledAt_status_idx" ON "OnlineOrder"("deliveryAgentId", "scheduledAt", "status");

-- CreateIndex
CREATE INDEX "OnlineOrder_batchId_stopPosition_idx" ON "OnlineOrder"("batchId", "stopPosition");

-- CreateIndex
CREATE UNIQUE INDEX "DeliveryAgent_userId_key" ON "DeliveryAgent"("userId");

-- CreateIndex
CREATE INDEX "Notification_agentId_createdAt_idx" ON "Notification"("agentId", "createdAt");

-- AddForeignKey
ALTER TABLE "OnlineOrder" ADD CONSTRAINT "OnlineOrder_batchId_fkey" FOREIGN KEY ("batchId") REFERENCES "DeliveryBatch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DeliveryAgent" ADD CONSTRAINT "DeliveryAgent_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DeliveryBatch" ADD CONSTRAINT "DeliveryBatch_agentId_fkey" FOREIGN KEY ("agentId") REFERENCES "DeliveryAgent"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DeliveryShift" ADD CONSTRAINT "DeliveryShift_agentId_fkey" FOREIGN KEY ("agentId") REFERENCES "DeliveryAgent"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DeliveryLedger" ADD CONSTRAINT "DeliveryLedger_agentId_fkey" FOREIGN KEY ("agentId") REFERENCES "DeliveryAgent"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DeliveryLedger" ADD CONSTRAINT "DeliveryLedger_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "OnlineOrder"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DeliveryIncident" ADD CONSTRAINT "DeliveryIncident_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "OnlineOrder"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DeliveryIncident" ADD CONSTRAINT "DeliveryIncident_agentId_fkey" FOREIGN KEY ("agentId") REFERENCES "DeliveryAgent"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
