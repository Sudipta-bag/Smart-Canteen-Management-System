"use client";

export const ACTION_ERROR_EVENT = "canteenx:action-error";

export function reportActionError(message: string) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(
    new CustomEvent<string | null>(ACTION_ERROR_EVENT, { detail: message })
  );
}

export function clearActionError() {
  if (typeof window === "undefined") return;
  window.dispatchEvent(
    new CustomEvent<string | null>(ACTION_ERROR_EVENT, { detail: null })
  );
}

export async function readApiError(res: Response, fallback: string): Promise<string> {
  try {
    const data = (await res.json()) as { error?: unknown };
    if (typeof data?.error === "string" && data.error.trim().length > 0) {
      return data.error.trim();
    }
  } catch {
    // Ignore non-JSON error responses
  }
  return fallback;
}
