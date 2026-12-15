import type { PlaywrightBrowserOptions, PlaywrightNavigationOptions } from "../../playwright/index.ts";
import type { JustJoinCollectionPage, JustJoinJobPosting } from "../../schemas/justjoin/justjoin.schema.types.ts";

export interface JustJoinScraperOptions {
  browser?: Pick<PlaywrightBrowserOptions, "headless" | "viewport" | "locale">;
  navigation?: PlaywrightNavigationOptions;
}

export interface JustJoinOfferLink {
  externalId: string;
  url: string;
}

export interface JustJoinListingPage {
  offers: JustJoinOfferLink[];
  payload: JustJoinCollectionPage;
  issues: string[];
}

export interface JustJoinScraper {
  readonly hasListingFilters: boolean;
  fetchListing(pageNumber: number, listingUrl?: string): Promise<JustJoinListingPage | null>;
  fetchDetail(offer: JustJoinOfferLink): Promise<JustJoinJobPosting>;
  close(): Promise<void>;
}
