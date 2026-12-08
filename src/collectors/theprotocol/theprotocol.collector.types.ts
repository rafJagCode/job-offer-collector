import type {
  TheProtocolOfferPayload,
  TheProtocolPayloadLayout,
} from "../../schemas/theprotocol/theprotocol.schema.types.ts";
import type { TheProtocolOfferLink, TheProtocolScraperOptions } from "../../scrapers/theprotocol/theprotocol.scraper.types.ts";

export interface TheProtocolCollectOptions {
  payloadLayout: TheProtocolPayloadLayout;
  /** Optional /praca URL with verified filter parameters. */
  listingUrl?: string;
  /** Counts unique listing IDs, including offers already active in storage. */
  limit?: number;
  /** Maximum number of listing page navigations. */
  maxListingPages?: number;
  /** Maximum number of listing and detail page navigations combined. */
  maxNavigations?: number;
  scraper?: TheProtocolScraperOptions;
  onDetailError?: (externalId: string, message: string) => void;
}

export interface TheProtocolOffer extends TheProtocolOfferLink {
  payload: TheProtocolOfferPayload;
}
