import { readFile } from "node:fs/promises";
import type { DatabaseSync } from "node:sqlite";
import { parseArgs } from "node:util";
import { z } from "zod";
import { collect as collectJustJoin } from "./collectors/justjoin/justjoin.collector.ts";
import { createRequestBudget, createRequestPacer, IncompleteListingError } from "./collectors/collector.requests.ts";
import type { CollectionRepository, CollectionRunOptions, CollectionSummary } from "./collectors/collector.types.ts";
import { collect as collectSolidJobs } from "./collectors/solidjobs/solidjobs.collector.ts";
import type { SolidJobsDivision } from "./collectors/solidjobs/solidjobs.collector.types.ts";
import { collect as collectTheProtocol } from "./collectors/theprotocol/theprotocol.collector.ts";
import { normalizeSolidJobsOffers } from "./normalizers/index.ts";
import { theProtocolOfferPayloadSchema } from "./schemas/theprotocol/theprotocol.schema.ts";
import { JobSourceSchema } from "./schemas/unified/unified-offer.schema.ts";
import type { JobSource } from "./schemas/unified/unified-offer.schema.types.ts";
import { closeDatabase, createDatabase, OfferRepository } from "./storage/index.ts";

const sources = ["solidjobs", "justjoin", "theprotocol"] as const;
const divisions: readonly SolidJobsDivision[] = [
  "IT", "Engineering", "Marketing", "Sales", "HR", "Logistics", "Finances", "Other",
];
const pathSchema = z.array(z.string().trim().min(1)).min(1);
const protocolLayoutSchema = z.strictObject({
  offersPath: pathSchema,
  offerUrlPath: pathSchema,
  pageNumberPath: pathSchema,
  totalPagesPath: pathSchema,
});

type RunStatus = "not run" | "complete" | "partial" | "failed" | "interrupted";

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

function withReconciliationGuard(database: DatabaseSync, repository: OfferRepository): CollectionRepository {
  const changeToken = database.prepare("PRAGMA data_version");
  const start = changeToken.get()?.data_version;
  return {
    upsertMany: (offers) => repository.upsertMany(offers),
    findActiveExternalIds: (source) => repository.findActiveExternalIds(source),
    markMissingAsInactive(source, activeIds) {
      database.exec("BEGIN IMMEDIATE");
      try {
        if (typeof start !== "number" || changeToken.get()?.data_version !== start) {
          throw new Error("SQLite changed on another connection during collection. Reconciliation was skipped.");
        }
        const changed = repository.markMissingAsInactive(source, activeIds);
        database.exec("COMMIT");
        return changed;
      } catch (error) {
        if (database.isTransaction) {
          database.exec("ROLLBACK");
        }
        throw error;
      }
    },
  };
}

async function collectAllDivisions(
  options: CollectionRunOptions,
  campaign: string,
  maxRequests: number | undefined,
  repository: CollectionRepository,
  summary: CollectionSummary,
): Promise<void> {
  const pace = createRequestPacer(500, 0, options.signal);
  const useRequest = createRequestBudget(maxRequests);
  const seenExternalIds = new Set<string>();
  const incompleteDivisions: string[] = [];
  for (const division of divisions) {
    if (options.limit !== undefined && seenExternalIds.size >= options.limit) {
      break;
    }
    console.log(`[solidjobs] Collecting ${division}.`);
    try {
      await collectSolidJobs({
        ...options,
        campaign,
        division,
        seenExternalIds,
        summary,
        beforeRequest: async () => {
          useRequest();
          await pace();
        },
        onBatch(batch) {
          const normalized = normalizeSolidJobsOffers(batch);
          summary.normalized += normalized.length;
          summary.failed += batch.length - normalized.length;
          summary.upserted += repository.upsertMany(normalized);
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
}

async function main(): Promise<void> {
  const { values } = parseArgs({
    options: {
      source: { type: "string" },
      limit: { type: "string" },
      campaign: { type: "string" },
      "max-requests": { type: "string" },
      "protocol-layout": { type: "string" },
      help: { type: "boolean" },
    },
  });
  if (values.help) {
    console.log([
      "Usage: pnpm collect [--source=solidjobs|justjoin|theprotocol] [--limit=10]",
      "                    [--campaign=identifier] [--max-requests=number] [--protocol-layout=path]",
      "SOLID.Jobs campaign can also be set with SOLIDJOBS_CAMPAIGN.",
      "The Protocol requires a verified listing layout file (or THEPROTOCOL_LAYOUT).",
      "Request caps apply per source and include retries.",
    ].join("\n"));
    return;
  }
  const source = values.source === undefined ? undefined : JobSourceSchema.safeParse(values.source);
  if (source && !source.success) {
    throw new Error("--source must be solidjobs, justjoin, or theprotocol.");
  }
  const selected: readonly JobSource[] = source?.success ? [source.data] : sources;
  const limit = positiveInteger(values.limit, "--limit");
  const maxRequests = positiveInteger(values["max-requests"], "--max-requests");
  const campaign = values.campaign ?? process.env.SOLIDJOBS_CAMPAIGN ?? "job-offer-collector";
  const protocolLayout = values["protocol-layout"] ?? process.env.THEPROTOCOL_LAYOUT;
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
      console.warn(`Received ${name}. Closing the current source and database.`);
      controller.abort();
    }
  };
  const onInterrupt = () => stop("SIGINT");
  const onTerminate = () => stop("SIGTERM");
  process.on("SIGINT", onInterrupt);
  process.on("SIGTERM", onTerminate);
  try {
    const database = createDatabase();
    try {
      const repository = new OfferRepository(database);
      for (const report of reports) {
        if (signal.aborted) {
          break;
        }
        const { name, stats } = report;
        console.log(`[${name}] Starting collection.`);
        try {
          const storage = withReconciliationGuard(database, repository);
          if (name === "solidjobs") {
            await collectAllDivisions(runOptions, campaign, maxRequests, storage, stats);
          } else if (name === "justjoin") {
            await collectJustJoin(browserOptions, storage, stats);
          } else {
            if (!protocolLayout) {
              throw new Error("Set --protocol-layout or THEPROTOCOL_LAYOUT to a verified listing layout file.");
            }
            const json: unknown = JSON.parse(await readFile(protocolLayout, { encoding: "utf8", signal }));
            const listing = protocolLayoutSchema.safeParse(json);
            if (!listing.success) {
              const keys = listing.error.issues.map(({ path }) => path.join(".") || "layout");
              throw new Error(`Invalid The Protocol listing layout: ${keys.join(", ")}.`);
            }
            await collectTheProtocol({
              ...browserOptions,
              payloadLayout: {
                listing: listing.data,
                detail: { offerPath: ["offer"], offerSchema: theProtocolOfferPayloadSchema },
              },
            }, storage, stats);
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
      closeDatabase(database);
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
