import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { z } from "zod";
import { SOLID_JOBS_DIVISIONS, SOLID_JOBS_EXPERIENCES } from "../collectors/solidjobs/solidjobs.collector.types.ts";
import { resolveListingUrl as resolveJustJoinListing } from "../scrapers/justjoin/justjoin.scraper.ts";
import { resolveListingUrl as resolveTheProtocolListing } from "../scrapers/theprotocol/theprotocol.scraper.ts";

const DEFAULT_CONFIG_PATH = "collector.config.json";
const filterValues = z.array(z.string().trim().min(1));

function listingUrls(resolveListing: (input?: string) => URL) {
  const listingUrl = z.string().trim().min(1).transform((input, ctx) => {
    try {
      return resolveListing(input).href;
    } catch (error) {
      ctx.addIssue({
        code: "custom",
        message: error instanceof Error ? error.message : "Invalid listing URL.",
      });
      return z.NEVER;
    }
  });
  return z.array(listingUrl).default([]).transform((urls) =>
    urls.length > 0 ? [...new Set(urls)] : [resolveListing().href],
  );
}

const collectorConfigSchema = z.strictObject({
  solidjobs: z.strictObject({
    enabled: z.boolean(),
    divisions: z.array(z.enum(SOLID_JOBS_DIVISIONS)).min(1).transform((divisions) => [...new Set(divisions)]),
    filters: z.strictObject({
      cities: filterValues.optional(),
      categories: filterValues.optional(),
      subCategories: filterValues.optional(),
      experiences: z.array(z.enum(SOLID_JOBS_EXPERIENCES)).optional(),
      searchTerm: filterValues.optional(),
      minimumSalary: z.int().optional(),
    }).optional(),
  }),
  justjoin: z.strictObject({
    enabled: z.boolean(),
    urls: listingUrls(resolveJustJoinListing),
  }),
  theprotocol: z.strictObject({
    enabled: z.boolean(),
    urls: listingUrls(resolveTheProtocolListing),
  }),
});

export type CollectorConfig = z.infer<typeof collectorConfigSchema>;

const defaultConfig = {
  solidjobs: { enabled: true, divisions: SOLID_JOBS_DIVISIONS },
  justjoin: { enabled: true },
  theprotocol: { enabled: true },
};

export async function loadCollectorConfig(customPath?: string): Promise<CollectorConfig> {
  if (customPath !== undefined && customPath.trim() === "") {
    throw new Error("--config must specify a file path.");
  }
  const path = resolve(customPath ?? DEFAULT_CONFIG_PATH);
  let contents: string;
  try {
    contents = await readFile(path, "utf8");
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "ENOENT") {
      if (customPath === undefined) {
        return collectorConfigSchema.parse(defaultConfig);
      }
      throw new Error(`Collector config file specified by --config was not found: ${path}`, { cause: error });
    }
    throw new Error(`Could not read collector config file ${path}: ${error instanceof Error ? error.message : "Read failed."}`, { cause: error });
  }

  let config: unknown;
  try {
    config = JSON.parse(contents.replace(/^\uFEFF/, ""));
  } catch (error) {
    throw new Error(`Collector config file ${path} contains invalid JSON.`, { cause: error });
  }
  const parsed = collectorConfigSchema.safeParse(config);
  if (!parsed.success) {
    const issues = parsed.error.issues.map(({ path, message }) => `  ${path.join(".") || "config"}: ${message}`);
    throw new Error(`Invalid collector config file ${path}:\n${issues.join("\n")}`);
  }
  return parsed.data;
}
