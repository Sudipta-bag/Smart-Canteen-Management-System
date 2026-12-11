-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Customer" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "accountType" TEXT NOT NULL DEFAULT 'STUDENT',
    "email" TEXT,
    "phone" TEXT,
    "passwordHash" TEXT,
    "studentOrStaffId" TEXT,
    "rollNumber" TEXT,
    "department" TEXT,
    "semester" TEXT,
    "branchId" TEXT,
    "loyaltyPoints" INTEGER NOT NULL DEFAULT 0,
    "walletBalance" REAL NOT NULL DEFAULT 500,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Customer_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "Branch" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_Customer" ("accountType", "createdAt", "department", "email", "id", "loyaltyPoints", "name", "passwordHash", "phone", "rollNumber", "semester", "studentOrStaffId", "updatedAt", "walletBalance") SELECT "accountType", "createdAt", "department", "email", "id", "loyaltyPoints", "name", "passwordHash", "phone", "rollNumber", "semester", "studentOrStaffId", "updatedAt", "walletBalance" FROM "Customer";
DROP TABLE "Customer";
ALTER TABLE "new_Customer" RENAME TO "Customer";
CREATE UNIQUE INDEX "Customer_email_key" ON "Customer"("email");
CREATE UNIQUE INDEX "Customer_phone_key" ON "Customer"("phone");
CREATE UNIQUE INDEX "Customer_studentOrStaffId_key" ON "Customer"("studentOrStaffId");
CREATE INDEX "Customer_branchId_idx" ON "Customer"("branchId");
CREATE TABLE "new_Inventory" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "itemName" TEXT NOT NULL,
    "sku" TEXT,
    "category" TEXT NOT NULL,
    "quantity" REAL NOT NULL DEFAULT 0,
    "unit" TEXT NOT NULL DEFAULT 'pcs',
    "minThreshold" REAL NOT NULL DEFAULT 5,
    "costPerUnit" REAL NOT NULL DEFAULT 0,
    "supplier" TEXT,
    "status" TEXT NOT NULL DEFAULT 'IN_STOCK',
    "branchId" TEXT,
    "menuItemId" TEXT,
    "lastRestocked" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Inventory_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "Branch" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "Inventory_menuItemId_fkey" FOREIGN KEY ("menuItemId") REFERENCES "MenuItem" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_Inventory" ("category", "costPerUnit", "createdAt", "id", "itemName", "lastRestocked", "menuItemId", "minThreshold", "quantity", "sku", "status", "supplier", "unit", "updatedAt") SELECT "category", "costPerUnit", "createdAt", "id", "itemName", "lastRestocked", "menuItemId", "minThreshold", "quantity", "sku", "status", "supplier", "unit", "updatedAt" FROM "Inventory";
DROP TABLE "Inventory";
ALTER TABLE "new_Inventory" RENAME TO "Inventory";
CREATE INDEX "Inventory_branchId_idx" ON "Inventory"("branchId");
CREATE INDEX "Inventory_status_idx" ON "Inventory"("status");
CREATE INDEX "Inventory_category_idx" ON "Inventory"("category");
CREATE UNIQUE INDEX "Inventory_branchId_itemName_key" ON "Inventory"("branchId", "itemName");
CREATE TABLE "new_Table" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "tableNumber" INTEGER NOT NULL,
    "label" TEXT,
    "capacity" INTEGER NOT NULL DEFAULT 4,
    "status" TEXT NOT NULL DEFAULT 'AVAILABLE',
    "location" TEXT,
    "branchId" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Table_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "Branch" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_Table" ("capacity", "createdAt", "id", "label", "location", "status", "tableNumber", "updatedAt") SELECT "capacity", "createdAt", "id", "label", "location", "status", "tableNumber", "updatedAt" FROM "Table";
DROP TABLE "Table";
ALTER TABLE "new_Table" RENAME TO "Table";
CREATE INDEX "Table_branchId_idx" ON "Table"("branchId");
CREATE UNIQUE INDEX "Table_branchId_tableNumber_key" ON "Table"("branchId", "tableNumber");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

-- Backfill branchId for any existing Canteen Managers matched by branch name
UPDATE "Customer"
SET "branchId" = (
  SELECT "Branch"."id" FROM "Branch" WHERE "Branch"."name" = "Customer"."department" LIMIT 1
)
WHERE "accountType" = 'CANTEEN_MANAGER' AND "branchId" IS NULL AND "department" IS NOT NULL;

-- Backfill existing tables and inventory to Main Block Cafeteria if present
UPDATE "Table"
SET "branchId" = 'branch-main-block'
WHERE "branchId" IS NULL AND EXISTS (SELECT 1 FROM "Branch" WHERE "id" = 'branch-main-block');

UPDATE "Inventory"
SET "branchId" = 'branch-main-block'
WHERE "branchId" IS NULL AND EXISTS (SELECT 1 FROM "Branch" WHERE "id" = 'branch-main-block');
