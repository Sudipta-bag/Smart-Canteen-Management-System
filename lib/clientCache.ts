"use client";

import type { SessionUser } from "@/types/user";

interface CacheEntry<T> {
  data: T;
  expiresAt: number;
}

const memoryCache = new Map<string, CacheEntry<unknown>>();
const inflightRequests = new Map<string, Promise<unknown>>();

export function getCachedValue<T>(key: string): T | null {
  const entry = memoryCache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    memoryCache.delete(key);
    return null;
  }
  return entry.data as T;
}

export function setCachedValue<T>(key: string, data: T, ttlMs: number): void {
  memoryCache.set(key, { data, expiresAt: Date.now() + ttlMs });
}

export function invalidateClientCache(prefix?: string): void {
  if (!prefix) {
    memoryCache.clear();
    return;
  }
  for (const key of memoryCache.keys()) {
    if (key.startsWith(prefix)) {
      memoryCache.delete(key);
    }
  }
}

/**
 * Deduplicates simultaneous GET requests for the same URL and optionally caches
 * the parsed JSON response for `ttlMs` milliseconds for instant route transitions.
 */
export async function fetchJsonCached<T>(
  url: string,
  ttlMs = 10_000
): Promise<T> {
  if (ttlMs > 0) {
    const cached = getCachedValue<T>(url);
    if (cached !== null) {
      return cached;
    }
  }

  const existing = inflightRequests.get(url);
  if (existing) {
    return existing as Promise<T>;
  }

  const promise = fetch(url, { cache: "no-store" })
    .then(async (res) => {
      if (!res.ok) {
        throw new Error(`Request failed: ${res.status}`);
      }
      const json = (await res.json()) as T;
      if (ttlMs > 0) {
        setCachedValue(url, json, ttlMs);
      }
      return json;
    })
    .finally(() => {
      inflightRequests.delete(url);
    });

  inflightRequests.set(url, promise);
  return promise;
}

export interface AuthSessionResponse {
  authenticated: boolean;
  user: SessionUser | null;
}

export async function fetchAuthSession(
  forceFresh = false
): Promise<AuthSessionResponse> {
  if (forceFresh) {
    invalidateClientCache("/api/auth/login");
  }
  try {
    return await fetchJsonCached<AuthSessionResponse>("/api/auth/login", 15_000);
  } catch {
    return { authenticated: false, user: null };
  }
}

export function updateCachedAuthSession(user: SessionUser | null): void {
  setCachedValue<AuthSessionResponse>(
    "/api/auth/login",
    { authenticated: Boolean(user), user },
    15_000
  );
}
