import { chromium } from "playwright";
import type { PlaywrightBrowserOptions, PlaywrightSession } from "./playwright.types.ts";

/** Open one browser, one context and one page for the lifetime of the session. */
export async function openPlaywrightSession(
  options: PlaywrightBrowserOptions = {},
): Promise<PlaywrightSession> {
  const { headless = true, javaScriptEnabled = false, ...contextOptions } = options;
  const browser = await chromium.launch({ channel: "chrome", headless });

  try {
    const context = await browser.newContext({
      ...contextOptions,
      javaScriptEnabled,
      serviceWorkers: "block",
    });

    try {
      const page = await context.newPage();
      let closing: Promise<void> | undefined;
      return {
        page,
        close() {
          return closing ??= context.close().finally(() => browser.close());
        },
      };
    } catch (error) {
      await context.close().catch(() => undefined);
      throw error;
    }
  } catch (error) {
    await browser.close().catch(() => undefined);
    throw error;
  }
}
