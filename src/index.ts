import { parseArgs } from "node:util";
import { collect as collectJustJoin } from "./collectors/justjoin/justjoin.collector.ts";
import { createRequestBudget, createRequestPacer, IncompleteListingError } from "./collectors/collector.requests.ts";
import type { CollectionRepository, CollectionRunOptions, CollectionSummary } from "./collectors/collector.types.ts";
import { collect as collectSolidJobs } from "./collectors/solidjobs/solidjobs.collector.ts";
import { collect as collectTheProtocol } from "./collectors/theprotocol/theprotocol.collector.ts";
import { loadCollectorConfig } from "./config/collector.config.ts";
import type { CollectorConfig } from "./config/collector.config.ts";
import { normalizeSolidJobsOffers } from "./normalizers/index.ts";
import { JobSourceSchema } from "./schemas/unified/unified-offer.schema.ts";
import type { JobSource } from "./schemas/unified/unified-offer.schema.types.ts";
import { createSupabaseClient, OfferRepository } from "./storage/index.ts";

const sources = ["solidjobs", "justjoin", "theprotocol"] as const;
type RunStatus = "not run" | "complete" | "partial" | "failed" | "interrupted";
const dryRunRepository: CollectionRepository = {
  findActiveExternalIds: () => Promise.resolve([]),
  upsertMany: () => Promise.resolve(0),
  markMissingAsInactive: () => Promise.resolve(0),
};

function positiveInteger(value: string | undefined, flag: string): number | undefined {
  if (value === undefined) {
    return undefined;
  }
  const parsed = Number(value);
  if (!/^\d+$/.test(value) || !Number.isSafeInteger(parsed) || parsed < 1) {
    throw new Error(`${flag} must be a positive integer.`);
  }
  return parsed;
}

async function collectConfiguredDivisions(
  config: CollectorConfig["solidjobs"],
  { maxRequests, ...options }: CollectionRunOptions & { campaign: string; maxRequests: number | undefined },
  repository: CollectionRepository,
  summary: CollectionSummary,
): Promise<void> {
  const pace = createRequestPacer(500, 0, options.signal);
  const useRequest = createRequestBudget(maxRequests);
  const seenExternalIds = new Set<string>();
  const incompleteDivisions: string[] = [];
  for (const division of config.divisions) {
    options.signal?.throwIfAborted();
    if (options.limit !== undefined && seenExternalIds.size >= options.limit) {
      break;
    }
    console.log(`[solidjobs] Collecting ${division}.`);
    try {
      await collectSolidJobs({
        ...options,
        division,
        ...(config.filters && { filters: config.filters }),
        seenExternalIds,
        summary,
        beforeRequest: async () => {
          useRequest();
          await pace();
        },
        async onBatch(batch) {
          const normalized = normalizeSolidJobsOffers(batch);
          summary.normalized += normalized.length;
          summary.failed += batch.length - normalized.length;
          summary.upserted += await repository.upsertMany(normalized);
          console.log(`[solidjobs] ${division}: ${summary.discovered} discovered, ${summary.upserted} saved.`);
        },
      });
    } catch (error) {
      if (!(error instanceof IncompleteListingError)) {
        throw error;
      }
      incompleteDivisions.push(division);
      console.warn(`[solidjobs] ${division}: ${error.message}`);
    }
  }
  if (incompleteDivisions.length > 0) {
    throw new Error(`Incomplete pagination for ${incompleteDivisions.join(", ")}.`);
  }
  if (summary.failed === 0 && options.limit === undefined && maxRequests === undefined) {
    options.signal?.throwIfAborted();
    summary.markedInactive = await repository.markMissingAsInactive("solidjobs", [...seenExternalIds]);
  }
}

async function main(): Promise<void> {
  const { values } = parseArgs({
    options: {
      source: { type: "string" },
      limit: { type: "string" },
      campaign: { type: "string" },
      config: { type: "string" },
      "max-requests": { type: "string" },
      "dry-run": { type: "boolean" },
      help: { type: "boolean" },
    },
  });
  if (values.help) {
    console.log([
      "Usage: pnpm collect [--source=solidjobs|justjoin|theprotocol] [--limit=10]",
      "                    [--config=<path>] [--campaign=identifier] [--max-requests=number] [--dry-run]",
      "Configuration defaults to collector.config.json when present.",
      "Without --source, only sources enabled in the config run.",
      "SOLID.Jobs campaign can also be set with SOLIDJOBS_CAMPAIGN.",
      "Request caps apply per source and include retries.",
      "Dry runs collect and normalize offers without accessing Supabase.",
    ].join("\n"));
    return;
  }
  const source = values.source === undefined ? undefined : JobSourceSchema.safeParse(values.source);
  if (source && !source.success) {
    throw new Error("--source must be solidjobs, justjoin, or theprotocol.");
  }
  const limit = positiveInteger(values.limit, "--limit");
  const maxRequests = positiveInteger(values["max-requests"], "--max-requests");
  const config = await loadCollectorConfig(values.config);
  const selected = source?.success ? [source.data] : sources.filter((name) => config[name].enabled);
  if (selected.length === 0) {
    console.log("No sources are enabled.");
    return;
  }
  const controller = new AbortController();
  const { signal } = controller;
  const runOptions = { signal, ...(limit !== undefined && { limit }) };
  const browserOptions = { ...runOptions, ...(maxRequests !== undefined && { maxNavigations: maxRequests }) };
  const reports = selected.map((name): { name: JobSource; status: RunStatus; stats: CollectionSummary } => ({
    name,
    status: "not run",
    stats: { discovered: 0, alreadyActive: 0, scraped: 0, normalized: 0, failed: 0, upserted: 0, markedInactive: 0 },
  }));
  const stop = (name: "SIGINT" | "SIGTERM") => {
    if (!signal.aborted) {
      process.exitCode = name === "SIGINT" ? 130 : 143;
      console.warn(`Received ${name}. Stopping collection.`);
      controller.abort();
    }
  };
  const onInterrupt = () => stop("SIGINT");
  const onTerminate = () => stop("SIGTERM");
  process.on("SIGINT", onInterrupt);
  process.on("SIGTERM", onTerminate);
  try {
    const repository = values["dry-run"] ? dryRunRepository : new OfferRepository(createSupabaseClient());
    const campaign = values.campaign ?? process.env.SOLIDJOBS_CAMPAIGN ?? "job-offer-collector";
    if (values["dry-run"]) {
      console.log("Dry run enabled. Normalized offers will be discarded.");
    }
    for (const report of reports) {
      if (signal.aborted) {
        break;
      }
      const { name, stats } = report;
      console.log(`[${name}] Starting collection.`);
      try {
        if (name === "solidjobs") {
          await collectConfiguredDivisions(config.solidjobs, { ...runOptions, campaign, maxRequests }, repository, stats);
        } else if (name === "justjoin") {
          await collectJustJoin({ ...browserOptions, urls: config.justjoin.urls }, repository, stats);
        } else {
          await collectTheProtocol({ ...browserOptions, urls: config.theprotocol.urls }, repository, stats);
        }
        report.status = signal.aborted ? "interrupted" : stats.failed > 0 ? "partial" : "complete";
      } catch (error) {
        report.status = signal.aborted ? "interrupted" : stats.discovered > 0 ? "partial" : "failed";
        if (!signal.aborted) {
          console.warn(`[${name}] ${error instanceof Error ? error.message : "Collection failed."}`);
        }
      }
    }
  } finally {
    process.off("SIGINT", onInterrupt);
    process.off("SIGTERM", onTerminate);
    console.log("Collection summary");
    for (const { name, status, stats } of reports) {
      console.log(`[${name}] ${status} | discovered ${stats.discovered} | already active ${stats.alreadyActive}`
        + ` | scraped ${stats.scraped} | normalized ${stats.normalized} | offer errors ${stats.failed}`
        + ` | upserted ${stats.upserted} | marked inactive ${stats.markedInactive}`);
    }
  }
  if (!signal.aborted && reports.some(({ status }) => status !== "complete")) {
    process.exitCode = 1;
  }
}

try {
  await main();
} catch (error) {
  console.error(error instanceof Error ? error.message : "Collection failed.");
  process.exitCode = 1;
}
