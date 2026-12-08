import { normalizeTheProtocolOffers } from "../../normalizers/index.ts";
import { openTheProtocolScraper } from "../../scrapers/theprotocol/theprotocol.scraper.ts";
import { collectBrowserOffers, validateBrowserLimits } from "../collector.browser.ts";
import { IncompleteListingError } from "../collector.requests.ts";
import type { CollectionRepository, CollectionSummary } from "../collector.types.ts";
import type { TheProtocolCollectOptions, TheProtocolOffer } from "./theprotocol.collector.types.ts";

export async function collect(
  options: TheProtocolCollectOptions,
  repository: CollectionRepository,
  summary: CollectionSummary,
): Promise<void> {
  const maxPages = options.maxListingPages;
  const limits = { ...options, ...(maxPages !== undefined && { maxPages }) };
  validateBrowserLimits(limits);
  const navigation = options.signal
    ? { ...options.scraper?.navigation, signal: options.signal }
    : options.scraper?.navigation;
  const scraper = await openTheProtocolScraper(options.payloadLayout, options.listingUrl, {
    ...options.scraper,
    ...(navigation && { navigation }),
  });
  let totalPages: number | undefined;
  try {
    await collectBrowserOffers<TheProtocolOffer>({
      ...limits,
      source: "theprotocol",
      repository,
      summary,
      hasListingFilters: scraper.hasListingFilters,
      async fetchListing(pageNumber) {
        const listing = await scraper.fetchListing(pageNumber);
        const emptySearch = pageNumber === 1 && listing.totalPages <= 1
          && listing.offers.length === 0 && listing.issues.length === 0;
        if (listing.pageNumber !== pageNumber
          || (totalPages !== undefined && listing.totalPages !== totalPages)
          || (!emptySearch && (pageNumber > listing.totalPages || listing.offers.length === 0))) {
          throw new IncompleteListingError(`The Protocol returned inconsistent results at page ${pageNumber}.`);
        }
        totalPages = listing.totalPages;
        return { ...listing, last: emptySearch || pageNumber === totalPages };
      },
      async fetchDetail(offer) {
        return { ...offer, payload: await scraper.fetchDetail(offer) };
      },
      normalize: (offers, scrapedAt) => normalizeTheProtocolOffers(offers, { scrapedAt }),
    });
  } finally {
    await scraper.close();
  }
}
