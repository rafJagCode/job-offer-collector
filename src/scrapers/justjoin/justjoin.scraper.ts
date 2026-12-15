import { z } from "zod";
import {
  blockPageResources,
  fetchJsonLdScripts,
  openPlaywrightSession,
  pauseBetweenRequests,
  PlaywrightNavigationError,
} from "../../playwright/index.ts";
import {
  justJoinCollectionPageSchema,
  justJoinJobPostingSchema,
  justJoinListItemSchema,
  parseJustJoinPayload,
} from "../../schemas/justjoin/justjoin.schema.ts";
import type { JustJoinOfferLink, JustJoinScraper, JustJoinScraperOptions } from "./justjoin.scraper.types.ts";

const ORIGIN = "https://justjoin.it";
const DEFAULT_LISTING_PATH = "/job-offers/all-locations";
const LISTING_PATH = /^\/job-offers\/[^/]+(?:\/[^/]+)*\/?$/;
const DETAIL_PATH = /^\/job-offer\/([^/]+)\/?$/;
const MIN_REQUEST_DELAY_MS = 1_500;
const REQUEST_DELAY_JITTER_MS = 2_000;

const collectionWrapperSchema = justJoinCollectionPageSchema.extend({
  mainEntity: justJoinCollectionPageSchema.shape.mainEntity.extend({ itemListElement: z.array(z.unknown()) }),
});

export class JustJoinDetailUnavailableError extends Error {
  constructor(message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = "JustJoinDetailUnavailableError";
  }
}

function readOfferLink(input: string): JustJoinOfferLink {
  const url = URL.parse(input, ORIGIN);
  const externalId = url && DETAIL_PATH.exec(url.pathname)?.[1];
  if (!url || url.origin !== ORIGIN || url.username || url.password || !externalId) {
    throw new Error("Just Join IT schema drift: expected a same-origin offer URL with a slug.");
  }
  return { externalId, url: new URL(`/job-offer/${externalId}`, ORIGIN).href };
}

export function resolveListingUrl(input?: string): URL {
  const url = URL.parse(input ?? DEFAULT_LISTING_PATH, ORIGIN);
  if (!url || url.origin !== ORIGIN || !LISTING_PATH.test(url.pathname) || url.username || url.password) {
    throw new Error("Expected a Just Join IT /job-offers listing URL.");
  }
  if (url.searchParams.has("page")) {
    throw new Error("Just Join IT listing URL must leave pagination to the collector.");
  }
  url.pathname = url.pathname.replace(/\/$/, "");
  url.hash = "";
  url.searchParams.sort();
  return url;
}

function readJsonLd(scripts: readonly string[], type: "CollectionPage" | "JobPosting"): {
  matches: unknown[];
  malformed: boolean;
} {
  const pending: unknown[] = [];
  let malformed = false;
  for (const script of scripts) {
    try {
      const payload: unknown = JSON.parse(script);
      pending.push(payload);
    } catch (error) {
      if (!(error instanceof SyntaxError)) {
        throw error;
      }
      malformed = true;
    }
  }

  const matches: unknown[] = [];
  while (pending.length > 0) {
    const node = pending.pop();
    if (Array.isArray(node)) {
      for (const entry of node) {
        pending.push(entry);
      }
    } else if (node !== null && typeof node === "object") {
      if ("@type" in node && node["@type"] === type) {
        matches.push(node);
      }
      if ("@graph" in node) {
        pending.push(node["@graph"]);
      }
    }
  }
  return { matches, malformed };
}

export async function openJustJoinScraper(
  baseUrl: string | undefined,
  options: JustJoinScraperOptions = {},
): Promise<JustJoinScraper> {
  const baseListing = resolveListingUrl(baseUrl);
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
  async function fetchScripts(url: URL): Promise<string[]> {
    if (!firstNavigation) {
      const jitter = Math.floor(Math.random() * (REQUEST_DELAY_JITTER_MS + 1));
      await pauseBetweenRequests(MIN_REQUEST_DELAY_MS + jitter, signal);
    }
    firstNavigation = false;
    return fetchJsonLdScripts(page, url, options.navigation);
  }

  return {
    hasListingFilters: baseListing.pathname !== DEFAULT_LISTING_PATH || baseListing.searchParams.size > 0,
    async fetchListing(pageNumber, listingUrl) {
      const listing = listingUrl === undefined ? baseListing : resolveListingUrl(listingUrl);
      const url = new URL(listing);
      if (pageNumber > 1) {
        url.searchParams.set("page", String(pageNumber));
      }
      const scripts = await fetchScripts(url);
      const loaded = new URL(page.url());
      const loadedPage = loaded.searchParams.get("page") ?? "1";
      loaded.searchParams.delete("page");
      loaded.searchParams.sort();
      if (loaded.pathname.replace(/\/$/, "") !== listing.pathname
        || loaded.searchParams.toString() !== listing.searchParams.toString()) {
        throw new Error("Just Join IT listing navigation changed the requested scope.");
      }
      if (loadedPage !== String(pageNumber)) {
        return null;
      }

      const { matches, malformed } = readJsonLd(scripts, "CollectionPage");
      if (matches.length === 0 && !malformed) {
        return null;
      }
      if (matches.length !== 1) {
        throw new Error("Just Join IT schema drift: expected one valid CollectionPage JSON-LD node.");
      }
      const wrapper = parseJustJoinPayload(collectionWrapperSchema, matches[0], "CollectionPage");
      const offers: JustJoinOfferLink[] = [];
      const issues: string[] = [];
      const itemListElement = wrapper.mainEntity.itemListElement.flatMap((item, index) => {
        const parsed = justJoinListItemSchema.safeParse(item);
        if (!parsed.success) {
          const issue = parsed.error.issues[0]?.path.join(".") || "item";
          issues.push(`Invalid listing offer at position ${index + 1} (${issue}).`);
          return [];
        }
        try {
          offers.push(readOfferLink(parsed.data.url));
          return [parsed.data];
        } catch {
          issues.push(`Invalid offer URL at listing position ${index + 1}.`);
          return [];
        }
      });
      const payload = parseJustJoinPayload(justJoinCollectionPageSchema, {
        ...wrapper, mainEntity: { ...wrapper.mainEntity, itemListElement },
      }, "CollectionPage");
      return { payload, offers, issues };
    },
    async fetchDetail(offer) {
      let scripts: string[];
      try {
        scripts = await fetchScripts(new URL(offer.url));
      } catch (error) {
        if (error instanceof PlaywrightNavigationError && (
          error.code === "timeout" || (error.code === "http-error" && error.status !== undefined
            && (error.status === 404 || error.status === 410 || error.status >= 500))
        )) {
          throw new JustJoinDetailUnavailableError(error.message, { cause: error });
        }
        throw error;
      }

      const { matches, malformed } = readJsonLd(scripts, "JobPosting");
      if (matches.length === 0) {
        const message = malformed
          ? "Unable to parse JobPosting JSON-LD."
          : "JobPosting JSON-LD is missing.";
        throw new JustJoinDetailUnavailableError(message, {
          cause: new PlaywrightNavigationError(malformed ? "invalid-json" : "missing-data", message),
        });
      }
      if (matches.length !== 1 || readOfferLink(page.url()).externalId !== offer.externalId) {
        throw new Error("Just Join IT schema drift: expected one JobPosting for the requested offer.");
      }
      return parseJustJoinPayload(justJoinJobPostingSchema, matches[0], "JobPosting");
    },
    close: () => session.close(),
  };
}
