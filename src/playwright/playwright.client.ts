import { chromium } from "playwright";
import type { PlaywrightBrowserOptions, PlaywrightSession } from "./playwright.types.ts";

/** Open one browser, one context and one page for the lifetime of the session. */
export async function openPlaywrightSession(
  options: PlaywrightBrowserOptions = {},
  signal?: AbortSignal,
): Promise<PlaywrightSession> {
  const { headless = true, javaScriptEnabled = false, ...contextOptions } = options;
  signal?.throwIfAborted();
  const browser = await chromium.launch({
    channel: "chrome", headless,
    handleSIGINT: signal === undefined,
    handleSIGTERM: signal === undefined,
  });

  try {
    const context = await browser.newContext({
      ...contextOptions,
      javaScriptEnabled,
      serviceWorkers: "block",
    });

    try {
      const page = await context.newPage();
      let closing: Promise<void> | undefined;
      const onAbort = () => { void close().catch(() => undefined); };
      function close(): Promise<void> {
        signal?.removeEventListener("abort", onAbort);
        return (closing ??= context.close().finally(() => browser.close()));
      }
      signal?.throwIfAborted();
      signal?.addEventListener("abort", onAbort, { once: true });
      return { page, close };
    } catch (error) {
      await context.close().catch(() => undefined);
      throw error;
    }
  } catch (error) {
    await browser.close().catch(() => undefined);
    throw error;
  }
}
