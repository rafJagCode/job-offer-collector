import { normalizeJustJoinOffers } from "../../normalizers/index.ts";
import { PlaywrightNavigationError } from "../../playwright/index.ts";
import { openJustJoinScraper } from "../../scrapers/justjoin/justjoin.scraper.ts";
import { collectBrowserOffers, validateBrowserLimits } from "../collector.browser.ts";
import { IncompleteListingError } from "../collector.requests.ts";
import type { CollectionRepository, CollectionSummary } from "../collector.types.ts";
import type { JustJoinCollectOptions, JustJoinOffer } from "./justjoin.collector.types.ts";

export async function collect(
  options: JustJoinCollectOptions,
  repository: CollectionRepository,
  summary: CollectionSummary,
): Promise<void> {
  validateBrowserLimits(options);
  const navigation = options.signal
    ? { ...options.scraper?.navigation, signal: options.signal }
    : options.scraper?.navigation;
  const scraper = await openJustJoinScraper(options.urls?.length ? undefined : options.baseUrl, {
    ...options.scraper,
    ...(navigation && { navigation }),
  });
  await collectBrowserOffers<JustJoinOffer>({
    ...options,
    source: "justjoin",
    repository,
    summary,
    async fetchListing(pageNumber, listingUrl) {
      try {
        const listing = await scraper.fetchListing(pageNumber, listingUrl);
        if (!listing) {
          throw new IncompleteListingError("Listing redirected or had no CollectionPage JSON-LD.");
        }
        return { ...listing, last: listing.offers.length === 0 && listing.issues.length === 0 };
      } catch (error) {
        if (pageNumber > 1 && error instanceof PlaywrightNavigationError
          && error.code === "http-error" && error.status === 404) {
          return { offers: [], issues: [], last: true, confirmEmpty: false };
        }
        throw error;
      }
    },
    async fetchDetail(offer) {
      return { ...offer, payload: await scraper.fetchDetail(offer) };
    },
    normalize: (offers, scrapedAt) => normalizeJustJoinOffers(offers, { scrapedAt }),
    close: () => scraper.close(),
  });
}
