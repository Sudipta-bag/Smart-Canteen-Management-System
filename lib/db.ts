import crypto from "crypto";
import { Prisma, PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
  sqlitePragmaPromise?: Promise<void>;
  sqliteWriteTail?: Promise<void>;
};

/**
 * Shared PrismaClient singleton to prevent exhausting database connections
 * during Next.js hot module reloading in development.
 */
export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === "development" ? ["error", "warn"] : ["error"],
  });

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}

export function isSqliteDatabase(): boolean {
  const url = (process.env.DATABASE_URL || "").trim();
  return url.startsWith("file:");
}

/**
 * Ensures SQLite WAL mode, memory cache, and busy_timeout are configured once
 * per process before concurrent transaction bursts. No-op on PostgreSQL.
 */
export function ensureSqliteReady(): Promise<void> {
  if (!isSqliteDatabase()) {
    return Promise.resolve();
  }
  if (!globalForPrisma.sqlitePragmaPromise) {
    globalForPrisma.sqlitePragmaPromise = prisma
      .$queryRawUnsafe("PRAGMA journal_mode = WAL;")
      .then(() => prisma.$queryRawUnsafe("PRAGMA synchronous = NORMAL;"))
      .then(() => prisma.$queryRawUnsafe("PRAGMA busy_timeout = 10000;"))
      .then(() => prisma.$queryRawUnsafe("PRAGMA temp_store = MEMORY;"))
      .then(() => prisma.$queryRawUnsafe("PRAGMA cache_size = -16000;"))
      .then(() => undefined)
      .catch(() => undefined);
  }
  return globalForPrisma.sqlitePragmaPromise;
}

void ensureSqliteReady();

function isRetryableDbError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const errObj = error as { code?: string; message?: string };
  const code = errObj.code || "";
  const msg = (errObj.message || "").toLowerCase();
  return (
    code === "P2034" || // Transaction write conflict / deadlock
    code === "P2028" || // Interactive transaction wait timeout
    code === "P1008" || // Operations timed out
    code === "P2002" || // Rare generated code unique constraint collision
    msg.includes("database is locked") ||
    msg.includes("sqlite_busy") ||
    msg.includes("write conflict") ||
    msg.includes("transaction already closed") ||
    msg.includes("deadlock")
  );
}

/**
 * Serializes write operations through a lightweight in-process FIFO queue so
 * simultaneous multi-canteen bursts drain cleanly without SQLite write-lock thrashing.
 * Read queries remain 100% concurrent via SQLite WAL mode.
 */
function enqueueWrite<T>(task: () => Promise<T>): Promise<T> {
  const previous = globalForPrisma.sqliteWriteTail ?? Promise.resolve();
  const current = previous.catch(() => undefined).then(task);
  globalForPrisma.sqliteWriteTail = current.then(
    () => undefined,
    () => undefined
  );
  return current;
}

/**
 * Retries transient SQLite lock/write-conflict errors with jittered exponential backoff
 * while serializing writes through an in-process FIFO queue for zero lock contention.
 */
export async function runWithDbRetry<T>(
  operation: () => Promise<T>,
  maxRetries = 5
): Promise<T> {
  await ensureSqliteReady();
  const executeWithRetries = async () => {
    let attempt = 0;
    while (true) {
      try {
        return await operation();
      } catch (error) {
        if (attempt >= maxRetries || !isRetryableDbError(error)) {
          throw error;
        }
        attempt += 1;
        const baseMs = 15 * Math.pow(2, attempt - 1);
        const jitterMs = crypto.randomInt(5, 25);
        await new Promise((resolve) => setTimeout(resolve, baseMs + jitterMs));
      }
    }
  };

  // Serialize writes on SQLite; PostgreSQL uses native MVCC concurrent writes
  return isSqliteDatabase()
    ? enqueueWrite(executeWithRetries)
    : executeWithRetries();
}

/**
 * Runs an interactive Prisma transaction with serialized FIFO queuing, automatic
 * retry on transient lock/collision errors, and an extended 15s transaction window.
 */
export function runWriteTransaction<T>(
  fn: (tx: Prisma.TransactionClient) => Promise<T>,
  maxRetries = 5
): Promise<T> {
  return runWithDbRetry(
    () =>
      prisma.$transaction(fn, {
        maxWait: 15_000,
        timeout: 15_000,
      }),
    maxRetries
  );
}

export function generateUniqueOrderNumber(): string {
  const tsPart = Date.now().toString(36).toUpperCase().slice(-4);
  const randPart = crypto.randomBytes(3).toString("hex").toUpperCase();
  return `ORD-${tsPart}${randPart}`;
}

export function generateCouponToken(prefix = "CX"): string {
  const cleanPrefix =
    prefix.replace(/[^a-zA-Z0-9]/g, "").slice(0, 3).toUpperCase() || "CX";
  const tsPart = Date.now().toString(36).toUpperCase().slice(-2);
  const randPart = crypto.randomBytes(2).toString("hex").toUpperCase();
  return `${cleanPrefix}-${tsPart}${randPart}`;
}

export function generateGatewayOrderId(prefix = "PAY"): string {
  const tsPart = Date.now().toString(36).toUpperCase();
  const randPart = crypto.randomBytes(3).toString("hex").toUpperCase();
  return `${prefix}-${tsPart}-${randPart}`;
}

export function generateTxRef(prefix = "UTR"): string {
  const tsPart = Date.now().toString(36).toUpperCase().slice(-5);
  const randPart = crypto.randomBytes(3).toString("hex").toUpperCase();
  return `${prefix}${tsPart}${randPart}`;
}

export default prisma;
