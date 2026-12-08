import type { Page } from "playwright";

export interface PlaywrightBrowserOptions {
  headless?: boolean;
  userAgent?: string;
  viewport?: { width: number; height: number };
  locale?: string;
  javaScriptEnabled?: boolean;
}

export interface PlaywrightSession {
  readonly page: Page;
  close(): Promise<void>;
}

export interface PlaywrightNavigationOptions {
  timeoutMs?: number;
  signal?: AbortSignal;
}

export type PlaywrightNavigationErrorCode = "access-denied" | "challenge" | "http-error" | "missing-data"
  | "invalid-json" | "rate-limited" | "timeout" | "network-error" | "navigation-error" | "unexpected-origin";
