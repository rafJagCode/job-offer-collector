import type { JustJoinJobPosting } from "../../schemas/justjoin/justjoin.schema.types.ts";
import type { JustJoinOfferLink, JustJoinScraperOptions } from "../../scrapers/justjoin/justjoin.scraper.types.ts";
import type { CollectionRunOptions } from "../collector.types.ts";

export interface JustJoinCollectOptions extends CollectionRunOptions {
  /** Optional Just Join IT listing URL or path with category or location filters. */
  baseUrl?: string;
  /** Maximum number of listing page navigations. */
  maxPages?: number;
  /** Maximum number of listing and detail page navigations combined. */
  maxNavigations?: number;
  scraper?: JustJoinScraperOptions;
  onDetailError?: (externalId: string, message: string) => void;
}

export interface JustJoinOffer extends JustJoinOfferLink {
  payload: JustJoinJobPosting;
}
