import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { JobSource, UnifiedOffer } from "../../schemas/unified/unified-offer.schema.types.ts";

const UPSERT_BATCH_SIZE = 100;
const ACTIVE_ID_PAGE_SIZE = 1_000;
const DEACTIVATION_BATCH_SIZE = 200;
const activeOfferRowsSchema = z.array(z.object({ external_id: z.string() }));

function toOfferRow(offer: UnifiedOffer, dbUpdatedAt: string) {
  return {
    external_id: offer.externalId,
    source: offer.source,
    url: offer.url,
    title: offer.title,
    company: offer.company,
    company_logo_url: offer.companyLogoUrl?.trim() ? offer.companyLogoUrl : null,
    description: offer.description,
    locations: offer.locations,
    work_mode: offer.workMode,
    categories: offer.categories,
    experience_levels: offer.experienceLevels,
    employment_types: offer.employmentTypes,
    salaries: offer.salaries,
    salary_monthly_min: offer.salaryMonthlyMin,
    salary_monthly_max: offer.salaryMonthlyMax,
    salary_currency: offer.salaryCurrency,
    skills: offer.skills,
    languages: offer.languages,
    benefits: offer.benefits,
    is_active: offer.isActive,
    published_at: offer.publishedAt,
    expires_at: offer.expiresAt,
    updated_at: offer.updatedAt,
    scraped_at: offer.scrapedAt,
    db_updated_at: dbUpdatedAt,
  };
}

type OfferWriteRow = ReturnType<typeof toOfferRow>;

export type OffersDatabase = {
  public: {
    Tables: {
      offers: {
        Row: OfferWriteRow & { id: number; db_created_at: string };
        Insert: OfferWriteRow;
        Update: Partial<OfferWriteRow>;
        Relationships: [];
      };
    };
    Views: Record<string, never>;
    Functions: Record<string, never>;
  };
};

export class OfferRepository {
  readonly #client: SupabaseClient<OffersDatabase>;

  constructor(client: SupabaseClient<OffersDatabase>) {
    this.#client = client;
  }

  async upsertMany(offers: UnifiedOffer[]): Promise<number> {
    if (offers.length === 0) {
      return 0;
    }

    // PostgreSQL can update a conflict key only once per upsert. Keep the last offer for each key.
    const uniqueOffers = [...new Map(offers.map((offer) => [`${offer.source}:${offer.externalId}`, offer])).values()];
    const now = new Date().toISOString();
    let upserted = 0;
    for (let offset = 0; offset < uniqueOffers.length; offset += UPSERT_BATCH_SIZE) {
      const rows = uniqueOffers.slice(offset, offset + UPSERT_BATCH_SIZE).map((offer) => toOfferRow(offer, now));
      const { count, error } = await this.#client.from("offers").upsert(rows, {
        onConflict: "source,external_id",
        defaultToNull: false,
        count: "exact",
      });
      if (error) {
        throw new Error(`Supabase offer upsert failed: ${error.message}`);
      }
      if (count === null) {
        throw new Error("Supabase did not return an upserted offer count.");
      }
      upserted += count;
    }
    return upserted;
  }

  async findActiveExternalIds(source: JobSource): Promise<string[]> {
    const externalIds: string[] = [];
    // Continue from the last ID even when PostgREST caps a page below the requested size.
    let lastId: string | undefined;
    while (true) {
      const page = this.#client.from("offers")
        .select("external_id")
        .eq("source", source)
        .eq("is_active", true)
        .order("external_id")
        .range(0, ACTIVE_ID_PAGE_SIZE - 1);
      if (lastId !== undefined) {
        page.gt("external_id", lastId);
      }
      const { data, error } = await page;
      if (error) {
        throw new Error(`Supabase active offer lookup failed for ${source}: ${error.message}`);
      }
      const pageIds = activeOfferRowsSchema.parse(data).map(({ external_id }) => external_id);
      lastId = pageIds.at(-1);
      if (lastId === undefined) {
        return externalIds;
      }
      externalIds.push(...pageIds);
    }
  }

  async markMissingAsInactive(source: JobSource, activeExternalIds: string[]): Promise<number> {
    if (activeExternalIds.length === 0) {
      return 0;
    }

    const active = new Set(activeExternalIds);
    const currentActiveIds = await this.findActiveExternalIds(source);
    const missingIds = currentActiveIds.filter((id) => !active.has(id));
    const now = new Date().toISOString();
    let updated = 0;
    for (let offset = 0; offset < missingIds.length; offset += DEACTIVATION_BATCH_SIZE) {
      const chunk = missingIds.slice(offset, offset + DEACTIVATION_BATCH_SIZE);
      const { count, error } = await this.#client.from("offers")
        .update({ is_active: false, db_updated_at: now }, { count: "exact" })
        .eq("source", source)
        .eq("is_active", true)
        .in("external_id", chunk);
      if (error) {
        throw new Error(`Supabase offer deactivation failed for ${source}: ${error.message}`);
      }
      if (count === null) {
        throw new Error("Supabase did not return a deactivated offer count.");
      }
      updated += count;
    }
    return updated;
  }
}
