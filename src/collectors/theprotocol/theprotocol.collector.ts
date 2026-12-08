import { openTheProtocolScraper, TheProtocolDetailUnavailableError } from "../../scrapers/theprotocol/theprotocol.scraper.ts";
import type { TheProtocolOfferLink, TheProtocolScraper } from "../../scrapers/theprotocol/theprotocol.scraper.types.ts";
import { createOfferRepository } from "../../storage/offers/offer.repository.ts";
import type { OfferToSave } from "../../storage/offers/offer.repository.ts";
import { createSqliteClient } from "../../storage/sqlite.client.ts";
import type { TheProtocolCollectOptions, TheProtocolOffer } from "./theprotocol.collector.types.ts";

async function discoverOffers(
  scraper: TheProtocolScraper,
  options: TheProtocolCollectOptions,
  useNavigation: () => void,
): Promise<Map<string, TheProtocolOfferLink>> {
  const { limit, maxListingPages } = options;
  const offers = new Map<string, TheProtocolOfferLink>();
  let totalPages: number | undefined;

  for (let pageNumber = 1; totalPages === undefined || pageNumber <= totalPages; pageNumber++) {
    if (maxListingPages !== undefined && pageNumber > maxListingPages) {
      throw new Error("The Protocol collection reached maxListingPages before completing discovery.");
    }
    useNavigation();
    const listing = await scraper.fetchListing(pageNumber);
    totalPages ??= listing.totalPages;
    if (listing.pageNumber !== pageNumber || totalPages !== listing.totalPages) {
      throw new Error(`The Protocol returned inconsistent pagination at page ${pageNumber}.`);
    }
    if (pageNumber === 1 && listing.offers.length === 0 && totalPages <= 1) {
      return offers;
    }
    if (pageNumber > totalPages) {
      throw new Error(`The Protocol returned offers beyond the reported page count at page ${pageNumber}.`);
    }

    const previousCount = offers.size;
    for (const offer of listing.offers) {
      if (!offers.has(offer.externalId)) {
        offers.set(offer.externalId, offer);
      }
      if (limit !== undefined && offers.size >= limit) {
        return offers;
      }
    }
    if (offers.size === previousCount) {
      throw new Error(`The Protocol pagination made no progress at page ${pageNumber}.`);
    }
  }
  return offers;
}

/** Collect and persist validated detail records for offers that need enrichment. */
export async function collect(options: TheProtocolCollectOptions): Promise<TheProtocolOffer[]> {
  const { limit, maxListingPages, maxNavigations } = options;
  for (const [name, value] of Object.entries({ limit, maxListingPages, maxNavigations })) {
    if (value !== undefined && (!Number.isSafeInteger(value) || value < 1)) {
      throw new RangeError(`The Protocol ${name} must be a positive safe integer.`);
    }
  }
  let navigations = 0;
  const useNavigation = () => {
    if (maxNavigations !== undefined && navigations >= maxNavigations) {
      throw new Error("The Protocol collection reached maxNavigations before completing.");
    }
    navigations++;
  };
  const reportDetailError = options.onDetailError ?? ((externalId: string, message: string) => {
    console.warn(`The Protocol detail unavailable for ${externalId}. ${message}`);
  });

  const sqlite = createSqliteClient();
  try {
    const repository = createOfferRepository(sqlite.getDatabase());
    const changeToken = repository.getChangeToken();
    const scraper = await openTheProtocolScraper(options.payloadLayout, options.listingUrl, options.scraper);
    try {
      const discovered = await discoverOffers(scraper, options, useNavigation);
      const activeIds = repository.getActiveTheProtocolOfferIds();
      const collected: TheProtocolOffer[] = [];
      const toSave: OfferToSave[] = [];
      let hadDetailFailures = false;

      for (const offer of discovered.values()) {
        if (activeIds.has(offer.externalId)) {
          continue;
        }
        useNavigation();
        try {
          const payload = await scraper.fetchDetail(offer);
          collected.push({ ...offer, payload });
          toSave.push({ externalId: offer.externalId, payload, scrapedAt: new Date().toISOString() });
        } catch (error) {
          if (!(error instanceof TheProtocolDetailUnavailableError)) {
            throw error;
          }
          hadDetailFailures = true;
          reportDetailError(offer.externalId, error.message);
        }
      }

      repository.saveOffers("theprotocol", toSave);
      if (limit === undefined && !scraper.hasListingFilters && !hadDetailFailures) {
        repository.markMissingAsInactive(new Set(discovered.keys()), changeToken);
      }
      return collected;
    } finally {
      await scraper.close();
    }
  } finally {
    sqlite.close();
  }
}
