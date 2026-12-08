import type { DatabaseSync } from "node:sqlite";
import type { JobSource, UnifiedOffer } from "../../schemas/unified/unified-offer.schema.types.js";

// The existing collectors still save provider payloads through this factory.
export { createOfferRepository } from "./legacy-offer.repository.ts";
export type { OfferToSave } from "./legacy-offer.repository.js";

const upsertOfferSql = `
  INSERT INTO offers (
    external_id, source, url, title, company, company_logo_url, description,
    locations, work_mode, categories, experience_levels, employment_types,
    salaries, salary_monthly_min, salary_monthly_max, salary_currency,
    skills, languages, benefits, is_active, published_at, expires_at,
    updated_at, scraped_at, db_created_at, db_updated_at
  )
  VALUES (
    $externalId, $source, $url, $title, $company, $companyLogoUrl, $description,
    $locations, $workMode, $categories, $experienceLevels, $employmentTypes,
    $salaries, $salaryMonthlyMin, $salaryMonthlyMax, $salaryCurrency,
    $skills, $languages, $benefits, $isActive, $publishedAt, $expiresAt,
    $updatedAt, $scrapedAt, $now, $now
  )
  ON CONFLICT (source, external_id) DO UPDATE SET
    url = excluded.url,
    title = excluded.title,
    company = excluded.company,
    company_logo_url = excluded.company_logo_url,
    description = excluded.description,
    locations = excluded.locations,
    work_mode = excluded.work_mode,
    categories = excluded.categories,
    experience_levels = excluded.experience_levels,
    employment_types = excluded.employment_types,
    salaries = excluded.salaries,
    salary_monthly_min = excluded.salary_monthly_min,
    salary_monthly_max = excluded.salary_monthly_max,
    salary_currency = excluded.salary_currency,
    skills = excluded.skills,
    languages = excluded.languages,
    benefits = excluded.benefits,
    is_active = excluded.is_active,
    published_at = excluded.published_at,
    expires_at = excluded.expires_at,
    updated_at = excluded.updated_at,
    scraped_at = excluded.scraped_at,
    db_updated_at = excluded.db_updated_at
`;

export class OfferRepository {
  readonly #database: DatabaseSync;

  constructor(database: DatabaseSync) {
    this.#database = database;
  }

  upsertMany(offers: UnifiedOffer[]): number {
    if (offers.length === 0) {
      return 0;
    }

    const upsert = this.#database.prepare(upsertOfferSql);
    this.#database.exec("BEGIN IMMEDIATE");
    try {
      const now = new Date().toISOString();
      let changes = 0;
      for (const offer of offers) {
        const result = upsert.run({
          $externalId: offer.externalId,
          $source: offer.source,
          $url: offer.url,
          $title: offer.title,
          $company: offer.company,
          $companyLogoUrl: offer.companyLogoUrl,
          $description: offer.description,
          $locations: JSON.stringify(offer.locations),
          $workMode: offer.workMode,
          $categories: JSON.stringify(offer.categories),
          $experienceLevels: JSON.stringify(offer.experienceLevels),
          $employmentTypes: JSON.stringify(offer.employmentTypes),
          $salaries: JSON.stringify(offer.salaries),
          $salaryMonthlyMin: offer.salaryMonthlyMin,
          $salaryMonthlyMax: offer.salaryMonthlyMax,
          $salaryCurrency: offer.salaryCurrency,
          $skills: JSON.stringify(offer.skills),
          $languages: JSON.stringify(offer.languages),
          $benefits: JSON.stringify(offer.benefits),
          $isActive: Number(offer.isActive),
          $publishedAt: offer.publishedAt,
          $expiresAt: offer.expiresAt,
          $updatedAt: offer.updatedAt,
          $scrapedAt: offer.scrapedAt,
          $now: now,
        });
        changes += Number(result.changes);
      }
      this.#database.exec("COMMIT");
      return changes;
    } catch (error) {
      if (this.#database.isTransaction) {
        this.#database.exec("ROLLBACK");
      }
      throw error;
    }
  }

  findActiveExternalIds(source: JobSource): string[] {
    const rows = this.#database.prepare(
      "SELECT external_id FROM offers WHERE source = ? AND is_active = 1",
    ).all(source);
    return rows.map(({ external_id }) => {
      if (typeof external_id !== "string") {
        throw new Error("SQLite returned an invalid offer ID.");
      }
      return external_id;
    });
  }

  markMissingAsInactive(source: JobSource, activeExternalIds: string[]): number {
    if (activeExternalIds.length === 0) {
      return 0;
    }

    // Bind the entire ID list once so reconciliation stays within SQLite's parameter limit.
    const result = this.#database.prepare(`
      UPDATE offers
      SET is_active = 0, db_updated_at = ?
      WHERE source = ? AND is_active = 1
        AND external_id NOT IN (SELECT value FROM json_each(?))
    `).run(new Date().toISOString(), source, JSON.stringify(activeExternalIds));
    return Number(result.changes);
  }
}
