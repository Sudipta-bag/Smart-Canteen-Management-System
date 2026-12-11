-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Branch" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "location" TEXT NOT NULL,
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
INSERT INTO "new_Branch" ("createdAt", "iconKey", "id", "isOpen", "location", "name", "openHours", "rating", "slug", "themeColor", "updatedAt") SELECT "createdAt", "iconKey", "id", "isOpen", "location", "name", "openHours", "rating", "slug", "themeColor", "updatedAt" FROM "Branch";
DROP TABLE "Branch";
ALTER TABLE "new_Branch" RENAME TO "Branch";
CREATE UNIQUE INDEX "Branch_slug_key" ON "Branch"("slug");
CREATE TABLE "new_MenuItem" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "category" TEXT NOT NULL,
    "price" REAL NOT NULL,
    "image" TEXT,
    "iconKey" TEXT NOT NULL DEFAULT 'dish',
    "isAvailable" BOOLEAN NOT NULL DEFAULT true,
    "isArchived" BOOLEAN NOT NULL DEFAULT false,
    "isVeg" BOOLEAN NOT NULL DEFAULT true,
    "prepTimeMins" INTEGER NOT NULL DEFAULT 10,
    "rating" REAL NOT NULL DEFAULT 4.5,
    "branchId" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "MenuItem_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "Branch" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_MenuItem" ("branchId", "category", "createdAt", "description", "iconKey", "id", "image", "isAvailable", "isVeg", "name", "prepTimeMins", "price", "rating", "updatedAt") SELECT "branchId", "category", "createdAt", "description", "iconKey", "id", "image", "isAvailable", "isVeg", "name", "prepTimeMins", "price", "rating", "updatedAt" FROM "MenuItem";
DROP TABLE "MenuItem";
ALTER TABLE "new_MenuItem" RENAME TO "MenuItem";
CREATE INDEX "MenuItem_category_idx" ON "MenuItem"("category");
CREATE INDEX "MenuItem_branchId_idx" ON "MenuItem"("branchId");
CREATE INDEX "MenuItem_isAvailable_idx" ON "MenuItem"("isAvailable");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

-- Backfill IST openTime/closeTime for default campus branches
UPDATE "Branch" SET "openTime" = '07:30', "closeTime" = '20:30' WHERE "id" = 'branch-main-block';
UPDATE "Branch" SET "openTime" = '08:00', "closeTime" = '19:30' WHERE "id" = 'branch-eng-block';
UPDATE "Branch" SET "openTime" = '08:30', "closeTime" = '21:30' WHERE "id" = 'branch-library-cafe';
UPDATE "Branch" SET "openTime" = '16:00', "closeTime" = '20:00', "isOpen" = true WHERE "id" = 'branch-sports-stall';
UPDATE "Branch" SET "openTime" = '07:00', "closeTime" = '22:30' WHERE "id" = 'branch-hostel-mess';
