import type { JobSource, UnifiedOffer } from "../schemas/unified/unified-offer.schema.types.ts";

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

export interface CollectionRepository {
  findActiveExternalIds(source: JobSource): Promise<string[]>;
  upsertMany(offers: UnifiedOffer[]): Promise<number>;
  markMissingAsInactive(source: JobSource, activeExternalIds: string[]): Promise<number>;
}
