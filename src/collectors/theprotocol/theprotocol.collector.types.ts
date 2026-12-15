import type { TheProtocolOfferDetail } from "../../schemas/theprotocol/theprotocol.schema.types.ts";
import type { TheProtocolOfferLink, TheProtocolScraperOptions } from "../../scrapers/theprotocol/theprotocol.scraper.types.ts";
import type { CollectionRunOptions } from "../collector.types.ts";

export interface TheProtocolCollectOptions extends CollectionRunOptions {
  /** Optional /praca or /filtry/ URL with verified filter parameters. */
  listingUrl?: string;
  /** Listing URLs or paths to collect in order. Takes precedence over listingUrl when populated. */
  urls?: readonly string[];
  /** Maximum number of listing pages per URL. */
  maxListingPages?: number;
  /** Maximum number of listing and detail page navigations combined. */
  maxNavigations?: number;
  scraper?: TheProtocolScraperOptions;
  onDetailError?: (externalId: string, message: string) => void;
}

export interface TheProtocolOffer extends TheProtocolOfferLink {
  payload: TheProtocolOfferDetail;
}
