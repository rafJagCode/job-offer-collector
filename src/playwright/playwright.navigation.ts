import { setTimeout as sleep } from "node:timers/promises";
import { performance } from "node:perf_hooks";
import { errors } from "playwright";
import type { Page } from "playwright";
import type { PlaywrightNavigationErrorCode, PlaywrightNavigationOptions } from "./playwright.types.ts";

const NEXT_DATA_SELECTOR = 'script#__NEXT_DATA__[type="application/json"]';
const JSON_LD_SELECTOR = 'script[type="application/ld+json"]';
const BLOCKED_RESOURCES = new Set(["image", "font", "stylesheet", "media"]);
const DEFAULT_TIMEOUT_MS = 15_000;

export class PlaywrightNavigationError extends Error {
  readonly code: PlaywrightNavigationErrorCode;
  readonly status: number | undefined;
  readonly retryAfter: string | undefined;

  constructor(code: PlaywrightNavigationErrorCode, message: string, status?: number, retryAfter?: string) {
    super(message);
    this.name = "PlaywrightNavigationError";
    this.code = code;
    this.status = status;
    this.retryAfter = retryAfter;
  }
}

/** Register once on a page. Tracker entries match the host and its subdomains. */
export async function blockPageResources(
  page: Page,
  trackerHostsOrMode: readonly string[] | "document-only" = [],
): Promise<void> {
  await page.route("**/*", async (route) => {
    const request = route.request();
    const resourceType = request.resourceType();
    if (trackerHostsOrMode === "document-only") {
      let isMainDocument = false;
      if (resourceType === "document") {
        try {
          isMainDocument = request.frame() === page.mainFrame();
        } catch {
          // A navigation request can arrive before its frame is attached.
        }
      }
      await (isMainDocument ? route.continue() : route.abort());
      return;
    }

    const host = new URL(request.url()).hostname;
    const tracker = trackerHostsOrMode.some((domain) => host === domain || host.endsWith(`.${domain}`));
    if (BLOCKED_RESOURCES.has(resourceType) || tracker) {
      await route.abort();
      return;
    }
    await route.continue();
  });
}

async function navigate(page: Page, url: URL, options: PlaywrightNavigationOptions): Promise<void> {
  const { timeoutMs = DEFAULT_TIMEOUT_MS, signal } = options;
  signal?.throwIfAborted();
  if (!Number.isSafeInteger(timeoutMs) || timeoutMs < 1) {
    throw new RangeError("Navigation timeout must be a positive safe integer.");
  }
  const deadline = performance.now() + timeoutMs;

  try {
    let response;
    try {
      response = await page.goto(url.href, { waitUntil: "commit", timeout: timeoutMs });
    } catch (error) {
      if (error instanceof Error && /net::ERR_(?:CONNECTION_(?:RESET|CLOSED|ABORTED|TIMED_OUT)|TIMED_OUT|NETWORK_CHANGED)\b/.test(error.message)) {
        throw new PlaywrightNavigationError("network-error", "Transient network error during navigation.");
      }
      if (error instanceof errors.TimeoutError) {
        throw error;
      }
      const code = error instanceof Error ? /net::ERR_[A-Z_]+/.exec(error.message)?.[0] : undefined;
      throw new PlaywrightNavigationError("navigation-error", `Browser navigation failed${code ? ` (${code})` : ""}.`);
    }
    const status = response?.status();
    if (response?.headers()["cf-mitigated"] === "challenge") {
      throw new PlaywrightNavigationError("challenge", "The page requires an access challenge.", status);
    }
    if (status === 401 || status === 403 || status === 451) {
      throw new PlaywrightNavigationError("access-denied", `Access denied (HTTP ${status}).`, status);
    }
    if (status === 429) {
      throw new PlaywrightNavigationError("rate-limited", "Request rate limited (HTTP 429).", status,
        response?.headers()["retry-after"]);
    }
    if (status === undefined || status < 200 || status >= 300) {
      throw new PlaywrightNavigationError("http-error", `Unexpected HTTP status: ${status ?? "none"}.`, status,
        response?.headers()["retry-after"]);
    }
    if (new URL(page.url()).origin !== url.origin) {
      throw new PlaywrightNavigationError("unexpected-origin", "Navigation left the requested origin.");
    }

    await page.waitForLoadState("domcontentloaded", {
      timeout: Math.max(1, Math.ceil(deadline - performance.now())),
    });
    const waitingTitle = /^just a moment[.!…]*$/i;
    if (waitingTitle.test((await page.title()).trim())) {
      await sleep(Math.max(0, Math.min(1_500, Math.floor(deadline - performance.now()))), undefined, { signal });
      if (waitingTitle.test((await page.title()).trim())) {
        throw new PlaywrightNavigationError("challenge", "The page requires an access challenge.", status);
      }
    }
    if (new URL(page.url()).origin !== url.origin) {
      throw new PlaywrightNavigationError("unexpected-origin", "Navigation left the requested origin.");
    }
  } catch (error) {
    if (error instanceof errors.TimeoutError) {
      throw new PlaywrightNavigationError("timeout", "Page navigation timed out.");
    }
    throw error;
  }
}

export async function fetchPageHtml(page: Page, url: URL, options: PlaywrightNavigationOptions = {}): Promise<string> {
  await navigate(page, url, options);
  return page.content();
}

export async function fetchJsonLdScripts(
  page: Page,
  url: URL,
  options: PlaywrightNavigationOptions = {},
): Promise<string[]> {
  await navigate(page, url, options);
  return page.locator(JSON_LD_SELECTOR).allTextContents();
}

export async function fetchNextData(page: Page, url: URL, options: PlaywrightNavigationOptions = {}): Promise<unknown> {
  await navigate(page, url, options);
  const scripts = await page.locator(NEXT_DATA_SELECTOR).allTextContents();
  const [script] = scripts;
  if (scripts.length !== 1 || !script?.trim()) {
    throw new PlaywrightNavigationError("missing-data", "Expected one nonempty __NEXT_DATA__ script.");
  }
  try {
    const payload: unknown = JSON.parse(script);
    return payload;
  } catch (error) {
    if (error instanceof SyntaxError) {
      throw new PlaywrightNavigationError("invalid-json", "__NEXT_DATA__ is not valid JSON.");
    }
    throw error;
  }
}

/** Pace requests at a fixed interval. */
export async function pauseBetweenRequests(milliseconds: number, signal?: AbortSignal): Promise<void> {
  if (!Number.isInteger(milliseconds) || milliseconds < 0 || milliseconds > 2_147_483_647) {
    throw new RangeError("Request delay must be an integer from 0 to 2147483647 milliseconds.");
  }
  await sleep(milliseconds, undefined, { signal });
}
