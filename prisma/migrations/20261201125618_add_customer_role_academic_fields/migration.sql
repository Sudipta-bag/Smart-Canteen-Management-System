-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Customer" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "accountType" TEXT NOT NULL DEFAULT 'STUDENT',
    "email" TEXT,
    "phone" TEXT,
    "studentOrStaffId" TEXT,
    "rollNumber" TEXT,
    "department" TEXT,
    "semester" TEXT,
    "loyaltyPoints" INTEGER NOT NULL DEFAULT 0,
    "walletBalance" REAL NOT NULL DEFAULT 500,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);
INSERT INTO "new_Customer" ("createdAt", "email", "id", "loyaltyPoints", "name", "phone", "studentOrStaffId", "updatedAt", "walletBalance") SELECT "createdAt", "email", "id", "loyaltyPoints", "name", "phone", "studentOrStaffId", "updatedAt", "walletBalance" FROM "Customer";
DROP TABLE "Customer";
ALTER TABLE "new_Customer" RENAME TO "Customer";
CREATE UNIQUE INDEX "Customer_email_key" ON "Customer"("email");
CREATE UNIQUE INDEX "Customer_phone_key" ON "Customer"("phone");
CREATE UNIQUE INDEX "Customer_studentOrStaffId_key" ON "Customer"("studentOrStaffId");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
