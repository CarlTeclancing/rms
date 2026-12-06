ALTER TABLE "Customer"
ADD COLUMN "region" TEXT,
ADD COLUMN "city" TEXT;

ALTER TABLE "AppSettings"
ADD COLUMN "restaurantLocation" TEXT NOT NULL DEFAULT 'Maison Damas, Yaoundé, Cameroon';
