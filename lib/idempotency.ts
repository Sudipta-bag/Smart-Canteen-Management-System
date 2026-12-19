interface IdempotencyEntry<T> {
  promise: Promise<T>;
  expiresAt: number;
}

const globalForIdempotency = globalThis as unknown as {
  idempotencyStore?: Map<string, IdempotencyEntry<unknown>>;
};

const store =
  globalForIdempotency.idempotencyStore ??
  new Map<string, IdempotencyEntry<unknown>>();

if (process.env.NODE_ENV !== "production") {
  globalForIdempotency.idempotencyStore = store;
}

function pruneExpired(now: number) {
  if (store.size < 200) return;
  for (const [k, entry] of store.entries()) {
    if (entry.expiresAt <= now) {
      store.delete(k);
    }
  }
}

/**
 * Coalesces simultaneous or rapid duplicate requests sharing the same idempotency key
 * onto a single execution promise, preventing double-orders or double-charges.
 */
export function coalesceIdempotentRequest<T>(
  key: string | null | undefined,
  executor: () => Promise<T>,
  ttlMs = 20_000
): Promise<T> {
  const normalized = key?.trim();
  if (!normalized) {
    return executor();
  }

  const now = Date.now();
  pruneExpired(now);

  const existing = store.get(normalized);
  if (existing && existing.expiresAt > now) {
    return existing.promise as Promise<T>;
  }

  const promise = executor().catch((err) => {
    // Allow retries if execution failed
    store.delete(normalized);
    throw err;
  });

  store.set(normalized, {
    promise,
    expiresAt: now + ttlMs,
  });

  return promise;
}
