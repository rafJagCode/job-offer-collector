import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { UnifiedOfferSchema } from "../src/schemas/unified/unified-offer.schema.ts";
import { OfferRepository, type OffersDatabase } from "../src/storage/offers/offer.repository.ts";
import { createSupabaseClient } from "../src/storage/supabase.client.ts";
import { syntheticTimestamp } from "./fixtures/synthetic-offers.ts";

type OfferTable = OffersDatabase["public"]["Tables"]["offers"];

const upsert = vi.fn<(rows: OfferTable["Insert"][], options: { onConflict: string; defaultToNull: boolean; count: "exact" }) => Promise<{ count: number; error: null }>>();
const activeFilter = vi.fn().mockReturnThis();
const order = vi.fn().mockReturnThis();
const range = vi.fn().mockReturnThis();
const afterId = vi.fn().mockReturnThis();
const select = vi.fn<(column: string) => PromiseLike<{ data: { external_id: string }[]; error: null }>>();
const updateFilter = vi.fn().mockReturnThis();
const updateIds = vi.fn<(column: string, ids: string[]) => Promise<{ count: number; error: null }>>();
const updateQuery = { eq: updateFilter, in: updateIds };
const update = vi.fn<(row: OfferTable["Update"], options: { count: "exact" }) => typeof updateQuery>(() => updateQuery);
const tableMethods = { upsert, select, update };
const from = vi.fn<(table: string) => typeof tableMethods>(() => tableMethods);
const sdkCreateClient = vi.hoisted(() => vi.fn(() => ({ from })));

vi.mock("@supabase/supabase-js", () => ({ createClient: sdkCreateClient }));
vi.mock(import("node:fs"), async (original) => ({ ...await original(), existsSync: () => false }));

const dbUpdatedAt = "2025-02-03T04:05:06.000Z";
const syntheticSupabaseUrl = "https://supabase.example.invalid";
const syntheticServiceRoleKey = "synthetic-key";
const offer = UnifiedOfferSchema.parse({
  externalId: "synthetic-offer",
  source: "solidjobs",
  url: "https://example.invalid/synthetic-offer",
  title: "Synthetic engineer",
  company: "Synthetic Company",
  companyLogoUrl: "https://example.invalid/synthetic-logo.png",
  description: "Synthetic job description",
  locations: ["Warsaw"],
  workMode: "hybrid",
  categories: ["Synthetic category"],
  experienceLevels: ["mid"],
  employmentTypes: ["B2B"],
  salaries: [{ min: 12_000, max: 14_000, currency: "PLN", period: "MONTH", employmentType: "B2B", taxType: "UNKNOWN" }],
  salaryMonthlyMin: 12_000,
  salaryMonthlyMax: 14_000,
  salaryCurrency: "PLN",
  skills: [{ name: "Synthetic skill", requirement: "unknown", level: null }],
  languages: [{ name: "English", level: "B2" }],
  benefits: ["Synthetic benefit"],
  isActive: false,
  publishedAt: syntheticTimestamp,
  expiresAt: null,
  updatedAt: syntheticTimestamp,
  scrapedAt: syntheticTimestamp,
});

function mockActivePage(ids: readonly string[]): void {
  select.mockReturnValueOnce(Object.assign(Promise.resolve({
    data: ids.map((external_id) => ({ external_id })),
    error: null,
  }), { eq: activeFilter, order, range, gt: afterId }));
}

beforeEach(() => {
  vi.clearAllMocks();
  select.mockReset();
  upsert.mockImplementation((rows) => Promise.resolve({ count: rows.length, error: null }));
  updateIds.mockImplementation((_column, ids) => Promise.resolve({ count: ids.length, error: null }));
  vi.stubEnv("SUPABASE_URL", syntheticSupabaseUrl);
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", syntheticServiceRoleKey);
  vi.useFakeTimers();
  vi.setSystemTime(new Date(dbUpdatedAt));
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

describe("Supabase offer repository", () => {
  test("maps normalized offers to public.offers columns with native JSONB and boolean values", async () => {
    const repository = new OfferRepository(createSupabaseClient());
    await expect(repository.upsertMany([{ ...offer, companyLogoUrl: "" }])).resolves.toBe(1);

    expect(sdkCreateClient).toHaveBeenCalledExactlyOnceWith(syntheticSupabaseUrl, syntheticServiceRoleKey, {
      db: { schema: "public" }, auth: { persistSession: false, autoRefreshToken: false },
    });
    expect(from).toHaveBeenCalledExactlyOnceWith("offers");
    expect(upsert).toHaveBeenCalledExactlyOnceWith([{
      external_id: "synthetic-offer",
      source: "solidjobs",
      url: "https://example.invalid/synthetic-offer",
      title: "Synthetic engineer",
      company: "Synthetic Company",
      company_logo_url: null,
      description: "Synthetic job description",
      locations: ["Warsaw"],
      work_mode: "hybrid",
      categories: ["Synthetic category"],
      experience_levels: ["mid"],
      employment_types: ["B2B"],
      salaries: [{ min: 12_000, max: 14_000, currency: "PLN", period: "MONTH", employmentType: "B2B", taxType: "UNKNOWN" }],
      salary_monthly_min: 12_000,
      salary_monthly_max: 14_000,
      salary_currency: "PLN",
      skills: [{ name: "Synthetic skill", requirement: "unknown", level: null }],
      languages: [{ name: "English", level: "B2" }],
      benefits: ["Synthetic benefit"],
      is_active: false,
      published_at: syntheticTimestamp,
      expires_at: null,
      updated_at: syntheticTimestamp,
      scraped_at: syntheticTimestamp,
      db_updated_at: dbUpdatedAt,
    }], { onConflict: "source,external_id", defaultToNull: false, count: "exact" });
    expect(upsert.mock.calls[0]?.[0][0]).not.toHaveProperty("db_created_at");
  });

  test("chunks upserts and uses the same conflict target and timestamp for each batch", async () => {
    const offers = Array.from({ length: 205 }, (_, i) => ({ ...offer, externalId: `synthetic-offer-${i}` }));

    await expect(new OfferRepository(createSupabaseClient()).upsertMany(offers)).resolves.toBe(205);

    expect(upsert.mock.calls.map(([rows]) => rows.length)).toEqual([100, 100, 5]);
    expect(upsert.mock.calls.flatMap(([rows]) => rows.map(({ external_id }) => external_id)))
      .toEqual(offers.map(({ externalId }) => externalId));
    for (const [rows, options] of upsert.mock.calls) {
      expect(options.onConflict).toBe("source,external_id");
      expect(new Set(rows.map(({ db_updated_at }) => db_updated_at))).toEqual(new Set([dbUpdatedAt]));
    }
  });

  test("paginates active IDs beyond 1000 rows using the last ID as a cursor", async () => {
    const ids = Array.from({ length: 1_003 }, (_, i) => `synthetic-id-${String(i).padStart(4, "0")}`);
    mockActivePage(ids.slice(0, 1_000));
    mockActivePage(ids.slice(1_000));
    mockActivePage([]);

    await expect(new OfferRepository(createSupabaseClient()).findActiveExternalIds("theprotocol")).resolves.toEqual(ids);

    expect(select.mock.calls).toEqual([["external_id"], ["external_id"], ["external_id"]]);
    expect(activeFilter.mock.calls).toEqual(Array.from({ length: 3 }).flatMap(() => [["source", "theprotocol"], ["is_active", true]]));
    expect(order.mock.calls).toEqual([["external_id"], ["external_id"], ["external_id"]]);
    expect(range.mock.calls).toEqual([[0, 999], [0, 999], [0, 999]]);
    expect(afterId.mock.calls).toEqual([["external_id", "synthetic-id-0999"], ["external_id", "synthetic-id-1002"]]);
  });

  test("returns zero without querying Supabase when no IDs were discovered", async () => {
    await expect(new OfferRepository(createSupabaseClient()).markMissingAsInactive("solidjobs", [])).resolves.toBe(0);
    expect(from).not.toHaveBeenCalled();
  });

  test("deactivates only missing active IDs in bounded chunks", async () => {
    const missingIds = Array.from({ length: 401 }, (_, i) => `synthetic-missing-${String(i).padStart(3, "0")}`);
    const retainedId = "synthetic-retained";
    mockActivePage([...missingIds, retainedId]);
    mockActivePage([]);

    const repository = new OfferRepository(createSupabaseClient());
    await expect(repository.markMissingAsInactive("justjoin", [retainedId, "synthetic-new"])).resolves.toBe(401);

    expect(update.mock.calls).toEqual(Array.from({ length: 3 }, () => [
      { is_active: false, db_updated_at: dbUpdatedAt }, { count: "exact" },
    ]));
    expect(updateFilter.mock.calls).toEqual(Array.from({ length: 3 }).flatMap(() => [["source", "justjoin"], ["is_active", true]]));
    expect(updateIds.mock.calls).toEqual([
      ["external_id", missingIds.slice(0, 200)],
      ["external_id", missingIds.slice(200, 400)],
      ["external_id", missingIds.slice(400)],
    ]);
  });
});
