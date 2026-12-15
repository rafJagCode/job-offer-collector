import {
  blockPageResources,
  fetchNextData,
  openPlaywrightSession,
  pauseBetweenRequests,
  PlaywrightNavigationError,
} from "../../playwright/index.ts";
import type { PlaywrightNavigationOptions, PlaywrightSession } from "../../playwright/index.ts";
import {
  parseTheProtocolDetail,
  parseTheProtocolListing,
  theProtocolListingOfferSchema,
} from "../../schemas/theprotocol/theprotocol.schema.ts";
import type {
  TheProtocolOfferLink,
  TheProtocolScraper,
  TheProtocolScraperOptions,
} from "./theprotocol.scraper.types.ts";

const ORIGIN = "https://theprotocol.it";
const LISTING_PATH = "/praca";
const FILTERED_LISTING_PATH = /^\/filtry\/[^/]+(?:\/[^/]+)*$/;
const DETAIL_PREFIX = "/szczegoly/praca/";
const DETAIL_PATH = /^\/(?:(?:szczegoly\/)?praca\/)?([^/]+,oferta,([\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}))\/?$/i;
const MIN_REQUEST_DELAY_MS = 1_500;
const REQUEST_DELAY_JITTER_MS = 2_000;

export class TheProtocolDetailUnavailableError extends Error {
  constructor(message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = "TheProtocolDetailUnavailableError";
  }
}

function parseTheProtocolOfferLink(input: string): TheProtocolOfferLink | null {
  const url = URL.parse(input.trim(), ORIGIN);
  if (!url || url.origin !== ORIGIN || url.username || url.password) {
    return null;
  }
  const match = DETAIL_PATH.exec(url.pathname);
  const slug = match?.[1];
  const externalId = match?.[2]?.toLowerCase();
  if (!slug || !externalId) {
    return null;
  }
  url.pathname = DETAIL_PREFIX + slug;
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

export function resolveListingUrl(input?: string): URL {
  const url = URL.parse(input ?? LISTING_PATH, ORIGIN);
  if (!url || url.origin !== ORIGIN || url.username || url.password || url.href.includes("#")) {
    throw new Error("Expected a same-origin The Protocol listing URL without credentials or a fragment.");
  }
  const path = url.pathname.replace(/\/$/, "");
  if (path !== LISTING_PATH && !FILTERED_LISTING_PATH.test(path)) {
    throw new Error("Expected a The Protocol /praca or /filtry/ listing URL.");
  }
  if (url.searchParams.has("pageNumber")) {
    throw new Error("The Protocol listing URL must leave pagination to the collector.");
  }
  url.pathname = path;
  url.searchParams.sort();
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

async function fetchTheProtocolDetailPayload(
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
  listingUrl: string | undefined,
  options: TheProtocolScraperOptions = {},
): Promise<TheProtocolScraper> {
  const baseListing = resolveListingUrl(listingUrl);
  const signal = options.navigation?.signal;
  const session = await openPlaywrightSession({ locale: "pl-PL", ...options.browser, javaScriptEnabled: false, headless: false }, signal);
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
    hasListingFilters: baseListing.pathname !== LISTING_PATH || baseListing.searchParams.size > 0,
    async fetchListing(pageNumber, listingUrl) {
      const url = new URL(listingUrl === undefined ? baseListing : resolveListingUrl(listingUrl));
      if (pageNumber > 1) {
        url.searchParams.set("pageNumber", String(pageNumber));
      }
      await paceNavigation();
      const payload = await readNextData(page, url, options.navigation);
      const loaded = new URL(page.url());
      // Compare parsed parameters to allow harmless differences in query encoding or ordering.
      loaded.searchParams.sort();
      url.searchParams.sort();
      if (loaded.origin !== ORIGIN || loaded.username || loaded.password || loaded.href.includes("#")
        || loaded.pathname.replace(/\/$/, "") !== url.pathname
        || loaded.searchParams.toString() !== url.searchParams.toString()) {
        throw new Error("The Protocol listing navigation changed the requested scope.");
      }
      const listing = parseTheProtocolListing(payload);
      const issues: string[] = [];
      const offers = listing.offers.flatMap((value, index) => {
        const row = theProtocolListingOfferSchema.safeParse(value);
        if (!row.success) {
          const field = row.error.issues[0]?.path.join(".") || "offer";
          issues.push(`Invalid ${field} at listing position ${index + 1}.`);
          return [];
        }
        const link = parseTheProtocolOfferLink(row.data.offerUrlName);
        if (!link || link.externalId !== row.data.id.toLowerCase()) {
          issues.push(`Invalid detail URL or mismatched ID at listing position ${index + 1}.`);
          return [];
        }
        return [link];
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
      const detail = parseTheProtocolDetail(payload, offer.externalId);
      if (detail === null) {
        const message = "The detail page did not include an offer.";
        throw new TheProtocolDetailUnavailableError(message, {
          cause: new PlaywrightNavigationError("missing-data", message),
        });
      }
      return detail;
    },
    close: () => session.close(),
  };
}
