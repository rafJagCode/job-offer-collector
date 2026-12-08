import { JustJoinDetailUnavailableError, openJustJoinScraper } from "../../scrapers/justjoin/justjoin.scraper.ts";
import type { JustJoinOfferLink, JustJoinScraper } from "../../scrapers/justjoin/justjoin.scraper.types.ts";
import { createOfferRepository } from "../../storage/offers/offer.repository.ts";
import type { OfferToSave } from "../../storage/offers/offer.repository.ts";
import { createSqliteClient } from "../../storage/sqlite.client.ts";
import type { JustJoinCollectOptions, JustJoinOffer } from "./justjoin.collector.types.ts";

async function discoverOffers(
  scraper: JustJoinScraper,
  options: JustJoinCollectOptions,
  useNavigation: () => void,
): Promise<{ offers: Map<string, JustJoinOfferLink>; reachedEnd: boolean }> {
  const { limit, maxPages } = options;
  const offers = new Map<string, JustJoinOfferLink>();

  for (let pageNumber = 1; maxPages === undefined || pageNumber <= maxPages; pageNumber++) {
    useNavigation();
    const listing = await scraper.fetchListing(pageNumber);
    if (!listing) {
      console.warn(`Just Join IT stopped at listing page ${pageNumber} after a page redirect or missing CollectionPage.`);
      break;
    }
    if (listing.offers.length === 0) {
      return { offers, reachedEnd: true };
    }

    const previousCount = offers.size;
    for (const offer of listing.offers) {
      offers.set(offer.externalId, offer);
      if (limit !== undefined && offers.size >= limit) {
        return { offers, reachedEnd: false };
      }
    }
    if (offers.size === previousCount) {
      console.warn(`Just Join IT pagination returned no new offers at page ${pageNumber}.`);
      break;
    }
  }
  return { offers, reachedEnd: false };
}

/** Collect and persist validated detail records for offers that need enrichment. */
export async function collect(options: JustJoinCollectOptions = {}): Promise<JustJoinOffer[]> {
  const { limit, maxPages, maxNavigations } = options;
  for (const [name, value] of Object.entries({ limit, maxPages, maxNavigations })) {
    if (value !== undefined && (!Number.isSafeInteger(value) || value < 1)) {
      throw new RangeError(`Just Join IT ${name} must be a positive safe integer.`);
    }
  }
  let navigations = 0;
  const useNavigation = () => {
    if (maxNavigations !== undefined && navigations >= maxNavigations) {
      throw new Error("Just Join IT collection reached maxNavigations before completing.");
    }
    navigations++;
  };
  const reportDetailError = options.onDetailError ?? ((externalId: string, message: string) => {
    console.warn(`Just Join IT detail unavailable for ${externalId}. ${message}`);
  });

  const sqlite = createSqliteClient();
  try {
    const repository = createOfferRepository(sqlite.getDatabase());
    const changeToken = repository.getChangeToken();
    const scraper = await openJustJoinScraper(options.baseUrl, options.scraper);
    try {
      const { offers, reachedEnd } = await discoverOffers(scraper, options, useNavigation);
      const activeIds = repository.getActiveOfferIds("justjoin");
      const collected: JustJoinOffer[] = [];
      const toSave: OfferToSave[] = [];
      let hadDetailFailures = false;

      for (const offer of offers.values()) {
        if (activeIds.has(offer.externalId)) {
          continue;
        }
        useNavigation();
        try {
          const payload = await scraper.fetchDetail(offer);
          collected.push({ ...offer, payload });
          toSave.push({
            externalId: offer.externalId,
            payload: { url: offer.url, jobPosting: payload },
            scrapedAt: new Date().toISOString(),
          });
        } catch (error) {
          if (!(error instanceof JustJoinDetailUnavailableError)) {
            throw error;
          }
          hadDetailFailures = true;
          reportDetailError(offer.externalId, error.message);
        }
      }

      repository.saveOffers("justjoin", toSave);
      if (reachedEnd && limit === undefined && maxPages === undefined && maxNavigations === undefined
        && !scraper.hasListingFilters && !hadDetailFailures) {
        repository.markMissingAsInactive(new Set(offers.keys()), changeToken, "justjoin");
      }
      return collected;
    } finally {
      await scraper.close();
    }
  } finally {
    sqlite.close();
  }
}
