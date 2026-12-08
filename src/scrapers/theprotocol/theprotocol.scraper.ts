import {
  blockPageResources,
  fetchNextData,
  openPlaywrightSession,
  pauseBetweenRequests,
  PlaywrightNavigationError,
} from "../../playwright/index.ts";
import type { PlaywrightNavigationOptions, PlaywrightSession } from "../../playwright/index.ts";
import { parseTheProtocolDetail, parseTheProtocolListing } from "../../schemas/theprotocol/theprotocol.schema.ts";
import type { TheProtocolPayloadLayout } from "../../schemas/theprotocol/theprotocol.schema.types.ts";
import type {
  TheProtocolOfferLink,
  TheProtocolScraper,
  TheProtocolScraperOptions,
} from "./theprotocol.scraper.types.ts";

const ORIGIN = "https://theprotocol.it";
const LISTING_PATH = "/praca";
const DETAIL_PATH = /^\/szczegoly\/praca\/[^/]+,oferta,([\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12})\/?$/i;
const MIN_REQUEST_DELAY_MS = 1_500;
const REQUEST_DELAY_JITTER_MS = 2_000;

export class TheProtocolDetailUnavailableError extends Error {
  constructor(message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = "TheProtocolDetailUnavailableError";
  }
}

export function parseTheProtocolOfferLink(input: string): TheProtocolOfferLink | null {
  const url = URL.parse(input, ORIGIN);
  const externalId = url && DETAIL_PATH.exec(url.pathname)?.[1]?.toLowerCase();
  if (!url || url.origin !== ORIGIN || url.username || url.password || !externalId) {
    return null;
  }
  url.searchParams.delete("s");
  url.searchParams.delete("searchId");
  url.hash = "";
  return { externalId, url: url.href };
}

function readOfferLink(input: string): TheProtocolOfferLink {
  const offer = parseTheProtocolOfferLink(input);
  if (!offer) {
    throw new Error("The Protocol schema drift: expected a same-origin offer URL with a UUID.");
  }
  return offer;
}

function resolveListingUrl(input: string | undefined): URL {
  const url = URL.parse(input ?? LISTING_PATH, ORIGIN);
  if (!url || url.origin !== ORIGIN || url.pathname !== LISTING_PATH || url.username || url.password) {
    throw new Error("Expected a The Protocol /praca listing URL.");
  }
  if (url.searchParams.has("pageNumber")) {
    throw new Error("The Protocol listing URL must leave pagination to the collector.");
  }
  url.hash = "";
  return url;
}

async function readNextData(
  page: PlaywrightSession["page"],
  url: URL,
  options?: PlaywrightNavigationOptions,
): Promise<unknown> {
  try {
    return await fetchNextData(page, url, options);
  } catch (error) {
    if (error instanceof PlaywrightNavigationError && (error.code === "missing-data" || error.code === "invalid-json")) {
      throw new Error(`The Protocol schema drift: ${error.message}`, { cause: error });
    }
    throw error;
  }
}

export async function fetchTheProtocolDetailPayload(
  page: PlaywrightSession["page"],
  offer: TheProtocolOfferLink,
  options?: PlaywrightNavigationOptions,
): Promise<unknown> {
  const expected = readOfferLink(offer.url);
  if (expected.externalId !== offer.externalId) {
    throw new Error("The Protocol offer URL does not match the requested ID.");
  }
  let payload: unknown;
  try {
    payload = await readNextData(page, new URL(expected.url), options);
  } catch (error) {
    if (error instanceof PlaywrightNavigationError && (
      error.code === "timeout" || (error.code === "http-error" && error.status !== undefined
        && (error.status === 404 || error.status === 410 || error.status >= 500))
    )) {
      throw new TheProtocolDetailUnavailableError(error.message, { cause: error });
    }
    throw error;
  }
  if (readOfferLink(page.url()).externalId !== expected.externalId) {
    throw new Error("The Protocol schema drift: detail navigation returned a different offer ID.");
  }
  return payload;
}

export async function openTheProtocolScraper(
  layout: TheProtocolPayloadLayout,
  listingUrl: string | undefined,
  options: TheProtocolScraperOptions = {},
): Promise<TheProtocolScraper> {
  const baseListing = resolveListingUrl(listingUrl);
  const signal = options.navigation?.signal;
  const session = await openPlaywrightSession({ locale: "pl-PL", ...options.browser, javaScriptEnabled: false }, signal);
  const { page } = session;
  try {
    await blockPageResources(page, "document-only");
  } catch (error) {
    await session.close().catch(() => undefined);
    throw error;
  }

  let firstNavigation = true;
  async function paceNavigation(): Promise<void> {
    if (!firstNavigation) {
      await pauseBetweenRequests(MIN_REQUEST_DELAY_MS + Math.floor(Math.random() * (REQUEST_DELAY_JITTER_MS + 1)), signal);
    }
    firstNavigation = false;
  }

  return {
    hasListingFilters: baseListing.searchParams.size > 0,
    async fetchListing(pageNumber) {
      const url = new URL(baseListing);
      if (pageNumber > 1) {
        url.searchParams.set("pageNumber", String(pageNumber));
      }
      await paceNavigation();
      const payload = await readNextData(page, url, options.navigation);
      const loaded = new URL(page.url());
      // Compare parsed parameters to allow harmless differences in query encoding or ordering.
      loaded.searchParams.sort();
      url.searchParams.sort();
      if (loaded.origin !== ORIGIN || loaded.pathname !== LISTING_PATH
        || loaded.searchParams.toString() !== url.searchParams.toString()) {
        throw new Error("The Protocol listing navigation changed the requested scope.");
      }
      const listing = parseTheProtocolListing(payload, layout.listing);
      const issues: string[] = [];
      const offers = listing.offerUrls.flatMap((value, index) => {
        const link = typeof value === "string" ? parseTheProtocolOfferLink(value) : null;
        if (!link) {
          issues.push(`Invalid offer URL at listing position ${index + 1}.`);
        }
        return link ? [link] : [];
      });
      return {
        pageNumber: listing.pageNumber,
        totalPages: listing.totalPages,
        offers,
        issues,
      };
    },
    async fetchDetail(offer) {
      await paceNavigation();
      const payload = await fetchTheProtocolDetailPayload(page, offer, options.navigation);
      return parseTheProtocolDetail(payload, layout.detail);
    },
    close: () => session.close(),
  };
}
