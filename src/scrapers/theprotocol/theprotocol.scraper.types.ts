import type { PlaywrightBrowserOptions, PlaywrightNavigationOptions } from "../../playwright/index.ts";
import type { TheProtocolOfferDetail } from "../../schemas/theprotocol/theprotocol.schema.types.ts";

export interface TheProtocolScraperOptions {
  browser?: Pick<PlaywrightBrowserOptions, "viewport" | "locale">;
  navigation?: PlaywrightNavigationOptions;
}

export interface TheProtocolOfferLink {
  externalId: string;
  url: string;
}

export interface TheProtocolListingPage {
  offers: TheProtocolOfferLink[];
  pageNumber: number;
  totalPages: number;
  issues: string[];
}

export interface TheProtocolScraper {
  readonly hasListingFilters: boolean;
  fetchListing(pageNumber: number, listingUrl?: string): Promise<TheProtocolListingPage>;
  fetchDetail(offer: TheProtocolOfferLink): Promise<TheProtocolOfferDetail>;
  close(): Promise<void>;
}
