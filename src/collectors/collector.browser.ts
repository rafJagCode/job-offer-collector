import { PlaywrightNavigationError } from "../playwright/index.ts";
import type { JobSource, UnifiedOffer } from "../schemas/unified/unified-offer.schema.types.ts";
import type { CollectionRepository, CollectionRunOptions, CollectionSummary } from "./collector.types.ts";
import { createRequestBudget, IncompleteListingError, RequestBudgetError, retryRequest } from "./collector.requests.ts";

interface OfferLink {
  externalId: string;
  url: string;
}

interface BrowserCollection<T> extends CollectionRunOptions {
  source: JobSource;
  repository: CollectionRepository;
  summary: CollectionSummary;
  urls?: readonly string[];
  maxPages?: number;
  maxNavigations?: number;
  fetchListing: (pageNumber: number, listingUrl?: string) => Promise<{
    offers: OfferLink[];
    issues: string[];
    last: boolean;
    confirmEmpty?: boolean;
  }>;
  fetchDetail: (offer: OfferLink) => Promise<T>;
  normalize: (offers: T[], scrapedAt: string) => UnifiedOffer[];
  close: () => Promise<void>;
  onDetailError?: (externalId: string, message: string) => void;
}

function navigationError(error: unknown): PlaywrightNavigationError | undefined {
  const cause: unknown = error instanceof Error ? error.cause : undefined;
  return error instanceof PlaywrightNavigationError ? error : cause instanceof PlaywrightNavigationError ? cause : undefined;
}

function retryDetail(error: unknown): string | null | undefined {
  const navigation = navigationError(error);
  if (navigation?.code === "missing-data" || navigation?.code === "invalid-json") {
    return null;
  }
  if (
    navigation &&
    (navigation.code === "timeout" || navigation.code === "network-error" || navigation.code === "rate-limited" || (navigation.status !== undefined && navigation.status >= 500 && navigation.code === "http-error"))
  ) {
    return navigation.retryAfter ?? null;
  }
  return undefined;
}

function retryListing(error: unknown): string | null | undefined {
  if (error instanceof IncompleteListingError || (error instanceof Error && /schema drift|listing navigation changed/.test(error.message))) {
    return null;
  }
  return retryDetail(error);
}

function blocksSource(error: unknown): boolean {
  const navigation = navigationError(error);
  return (
    error instanceof RequestBudgetError ||
    navigation?.code === "access-denied" ||
    navigation?.code === "rate-limited" ||
    navigation?.code === "unexpected-origin" ||
    navigation?.code === "navigation-error" ||
    (navigation?.retryAfter !== undefined && retryDetail(error) !== undefined)
  );
}

export function validateBrowserLimits(options: CollectionRunOptions & { maxPages?: number; maxNavigations?: number }): void {
  for (const [name, value] of Object.entries({
    limit: options.limit,
    maxPages: options.maxPages,
    maxNavigations: options.maxNavigations,
  })) {
    if (value !== undefined && (!Number.isSafeInteger(value) || value < 1)) {
      throw new RangeError(`${name} must be a positive safe integer.`);
    }
  }
}

export async function collectBrowserOffers<T>(options: BrowserCollection<T>): Promise<void> {
  const { source, repository, summary, signal, limit, maxPages, maxNavigations } = options;
  const listingUrls = options.urls?.length ? options.urls : [undefined];
  const useRequest = createRequestBudget(maxNavigations);
  let active: Set<string>;
  const discovered = new Set<string>();
  const batch: UnifiedOffer[] = [];
  const flush = async () => {
    if (batch.length > 0) {
      const pending = batch.splice(0);
      summary.upserted += await repository.upsertMany(pending);
    }
  };

  async function collectListing(listingUrl: string | undefined): Promise<boolean> {
    // Pagination must make progress within this URL even when its offers are already discovered.
    const listingIds = new Set<string>();
    for (let pageNumber = 1; maxPages === undefined || pageNumber <= maxPages; pageNumber++) {
      let sawEmpty = false;
      const listing = await retryRequest(
        async () => {
          useRequest();
          const page = await options.fetchListing(pageNumber, listingUrl);
          if (page.confirmEmpty !== false && page.offers.length === 0 && page.last
            && page.issues.length === 0 && pageNumber > 1 && !sawEmpty) {
            sawEmpty = true;
            throw new IncompleteListingError(`Confirming empty listing page ${pageNumber}.`);
          }
          if ((!page.last || page.issues.length > 0 || page.offers.length > 0) && !page.offers.some(({ externalId }) => !listingIds.has(externalId))) {
            throw new IncompleteListingError(`Listing page ${pageNumber} returned no new offer IDs. ${page.issues.join(" ")}`.trim());
          }
          return page;
        },
        retryListing,
        signal,
      );

      for (const issue of listing.issues) {
        summary.failed++;
        console.warn(`[${source}] Listing page ${pageNumber}: ${issue}`);
      }
      for (const offer of listing.offers) {
        signal?.throwIfAborted();
        listingIds.add(offer.externalId);
        if (discovered.has(offer.externalId)) {
          continue;
        }
        discovered.add(offer.externalId);
        summary.discovered++;
        if (active.has(offer.externalId)) {
          summary.alreadyActive++;
        } else {
          let record: T;
          try {
            record = await retryRequest(
              () => {
                useRequest();
                return options.fetchDetail(offer);
              },
              retryDetail,
              signal,
            );
          } catch (error) {
            signal?.throwIfAborted();
            summary.failed++;
            if (blocksSource(error)) {
              throw error;
            }
            const message = error instanceof Error ? error.message : "Offer detail failed.";
            if (options.onDetailError) {
              options.onDetailError(offer.externalId, message);
            } else {
              console.warn(`[${source}] Skipped ${offer.externalId}: ${message}`);
            }
            if (limit !== undefined && discovered.size >= limit) {
              return false;
            }
            continue;
          }
          summary.scraped++;
          const normalized = options.normalize([record], new Date().toISOString());
          summary.normalized += normalized.length;
          summary.failed += 1 - normalized.length;
          batch.push(...normalized);
          if (batch.length >= 20) {
            await flush();
          }
        }
        if (limit !== undefined && discovered.size >= limit) {
          return false;
        }
      }
      await flush();
      console.log(`[${source}] Listing page ${pageNumber}: ${summary.discovered} discovered, ${summary.upserted} saved.`);
      if (listing.last) {
        return true;
      }
    }
    return false;
  }

  let completedListings = 0;
  try {
    active = new Set(await repository.findActiveExternalIds(source));
    for (const listingUrl of listingUrls) {
      if (await collectListing(listingUrl)) {
        completedListings++;
      }
      if (limit !== undefined && discovered.size >= limit) {
        return;
      }
    }
  } finally {
    try {
      await flush();
    } finally {
      await options.close();
    }
  }

  if (completedListings === listingUrls.length && summary.failed === 0
    && limit === undefined && maxPages === undefined && maxNavigations === undefined) {
    signal?.throwIfAborted();
    summary.markedInactive = await repository.markMissingAsInactive(source, [...discovered]);
  }
}
