-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Branch" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "location" TEXT NOT NULL,
    "description" TEXT,
    "image" TEXT,
    "contactPhone" TEXT,
    "prepTimeLabel" TEXT NOT NULL DEFAULT '10-15 mins',
    "acceptDineIn" BOOLEAN NOT NULL DEFAULT true,
    "acceptTakeaway" BOOLEAN NOT NULL DEFAULT true,
    "gstPercent" REAL NOT NULL DEFAULT 5,
    "packagingCharge" REAL NOT NULL DEFAULT 0,
    "rating" REAL NOT NULL DEFAULT 4.5,
    "isOpen" BOOLEAN NOT NULL DEFAULT true,
    "themeColor" TEXT NOT NULL DEFAULT 'peach',
    "iconKey" TEXT NOT NULL DEFAULT 'cafeteria',
    "openHours" TEXT NOT NULL DEFAULT '8:00 AM - 9:00 PM',
    "openTime" TEXT NOT NULL DEFAULT '08:00',
    "closeTime" TEXT NOT NULL DEFAULT '21:00',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);
INSERT INTO "new_Branch" ("closeTime", "createdAt", "iconKey", "id", "isOpen", "location", "name", "openHours", "openTime", "rating", "slug", "themeColor", "updatedAt") SELECT "closeTime", "createdAt", "iconKey", "id", "isOpen", "location", "name", "openHours", "openTime", "rating", "slug", "themeColor", "updatedAt" FROM "Branch";
DROP TABLE "Branch";
ALTER TABLE "new_Branch" RENAME TO "Branch";
CREATE UNIQUE INDEX "Branch_slug_key" ON "Branch"("slug");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

-- Backfill default canteen photos and descriptions
UPDATE "Branch" SET "image" = '/images/canteens/main-cafeteria.jpg', "description" = 'Central multi-cuisine campus dining hall' WHERE "id" = 'branch-main-block' AND "image" IS NULL;
UPDATE "Branch" SET "image" = '/images/canteens/eng-canteen.jpg', "description" = 'Quick bites, Maggi, rolls & cold coffee' WHERE "id" = 'branch-eng-block' AND "image" IS NULL;
UPDATE "Branch" SET "image" = '/images/canteens/library-cafe.jpg', "description" = 'Quiet coffee bar, croissants & study snacks' WHERE "id" = 'branch-library-cafe' AND "image" IS NULL;
UPDATE "Branch" SET "image" = '/images/canteens/sports-stall.jpg', "description" = 'Protein shakes, sprouts & post-workout meals' WHERE "id" = 'branch-sports-stall' AND "image" IS NULL;
UPDATE "Branch" SET "image" = '/images/canteens/hostel-mess.jpg', "description" = 'Homestyle meals, parathas & late-evening chai' WHERE "id" = 'branch-hostel-mess' AND "image" IS NULL;
UPDATE "Branch" SET "image" = '/images/canteens/hostel-mess.jpg', "description" = 'Freshly cooked campus hostel canteen meals' WHERE "image" IS NULL;
