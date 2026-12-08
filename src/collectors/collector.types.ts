import type { OfferRepository } from "../storage/index.ts";

export interface CollectionSummary {
  discovered: number;
  alreadyActive: number;
  scraped: number;
  normalized: number;
  failed: number;
  upserted: number;
  markedInactive: number;
}

export interface CollectionRunOptions {
  limit?: number;
  signal?: AbortSignal;
}

export type CollectionRepository = Pick<OfferRepository, "findActiveExternalIds" | "upsertMany" | "markMissingAsInactive">;
