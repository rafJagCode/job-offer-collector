import { setTimeout as sleep } from "node:timers/promises";

export class RequestBudgetError extends Error {}
export class IncompleteListingError extends Error {}

export function createRequestBudget(limit: number | undefined): () => void {
  let used = 0;
  return () => {
    if (limit !== undefined && used >= limit) {
      throw new RequestBudgetError("Request budget reached before collection completed.");
    }
    used++;
  };
}

export function createRequestPacer(minimum: number, jitter: number, signal?: AbortSignal): () => Promise<void> {
  let first = true;
  return async () => {
    signal?.throwIfAborted();
    if (!first) {
      await sleep(minimum + Math.floor(Math.random() * (jitter + 1)), undefined, { signal });
    }
    first = false;
  };
}

function retryAfterMs(value: string | undefined): number {
  if (!value) {
    return 0;
  }
  const parsed = /^\d+$/.test(value) ? Number(value) * 1_000 : Date.parse(value) - Date.now();
  return Number.isNaN(parsed) ? 0 : Math.max(0, parsed);
}

/** Return undefined from retryAfter to stop, or an optional header value to schedule a retry. */
export async function retryRequest<T>(
  operation: (attempt: number) => Promise<T>,
  retryAfter: (error: unknown) => string | null | undefined,
  signal?: AbortSignal,
): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    signal?.throwIfAborted();
    try {
      return await operation(attempt);
    } catch (error) {
      signal?.throwIfAborted();
      const after = retryAfter(error);
      if (attempt === 3 || after === undefined) {
        throw error;
      }
      const wait = Math.max(1_000 * 2 ** (attempt - 1) + Math.floor(Math.random() * 501),
        retryAfterMs(after ?? undefined));
      // Stop this run when the required wait exceeds the in-run retry window.
      if (wait > 120_000) {
        throw error;
      }
      await sleep(wait, undefined, { signal });
    }
  }
}
