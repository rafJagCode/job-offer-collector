import { z } from "zod";
import { solidJobsOfferSchema } from "../../schemas/solidjobs/solidjobs.schema.ts";
import { createRequestBudget, createRequestPacer, IncompleteListingError, retryRequest } from "../collector.requests.ts";
import type { SolidJobsCollectOptions, SolidJobsOffer } from "./solidjobs.collector.types.ts";
import {
  buildOffersPageUrl,
  fetchOffersPage,
  getNextPageIndex,
  parseOffersPage,
} from "./solidjobs.pages.ts";

const DEFAULT_PAGE_SIZE = 30;
const MAX_PAGE_SIZE = 500;
const REQUEST_TIMEOUT_MS = 15_000;
const PAGE_DELAY_MS = 500;
const offerIdSchema = z.object({ jobOfferKey: z.string().regex(/\S/) });

function retryAfter(error: unknown): string | null | undefined {
  if (error instanceof IncompleteListingError || error instanceof TypeError
    || (error instanceof DOMException && error.name === "TimeoutError")) {
    return null;
  }
  if (error instanceof Error && "status" in error && typeof error.status === "number"
    && "code" in error && error.code !== "challenge" && (error.status === 429 || error.status >= 500)) {
    return "retryAfter" in error && typeof error.retryAfter === "string" ? error.retryAfter : null;
  }
  return undefined;
}

/** Collect pages sequentially from index zero and return the unique raw offers. */
export async function collect(options: SolidJobsCollectOptions): Promise<SolidJobsOffer[]> {
  const { campaign, limit, maxRequests, pageSize = DEFAULT_PAGE_SIZE, signal, summary } = options;

  if (campaign.length === 0 || campaign.length > 64 || /[^a-z0-9-]/.test(campaign)) {
    throw new RangeError("SOLID.Jobs campaign must contain 1 to 64 lowercase letters, digits or hyphens.");
  }
  if (!Number.isInteger(pageSize) || pageSize < 1 || pageSize > MAX_PAGE_SIZE) {
    throw new RangeError(`SOLID.Jobs pageSize must be an integer from 1 to ${MAX_PAGE_SIZE}.`);
  }
  if (limit !== undefined && (!Number.isSafeInteger(limit) || limit < 1)) {
    throw new RangeError("SOLID.Jobs limit must be a positive safe integer.");
  }
  if (maxRequests !== undefined && (!Number.isSafeInteger(maxRequests) || maxRequests < 1)) {
    throw new RangeError("SOLID.Jobs maxRequests must be a positive safe integer.");
  }

  // Use one page size throughout so page offsets stay consistent.
  const requestPageSize = Math.min(pageSize, limit ?? pageSize);
  const offers: SolidJobsOffer[] = [];
  const seen = options.seenExternalIds ?? new Set<string>();
  const divisionIds = new Set<string>();
  const useRequest = createRequestBudget(maxRequests);
  const pace = options.beforeRequest ?? createRequestPacer(PAGE_DELAY_MS, 0, signal);
  let pageIndex: number | null = 0;

  while (pageIndex !== null && (limit === undefined || seen.size < limit)) {
    const index = pageIndex;
    const url = buildOffersPageUrl(options, index, requestPageSize);
    const { entries, nextPage } = await retryRequest(async () => {
      useRequest();
      await pace();
      const timeout = AbortSignal.timeout(REQUEST_TIMEOUT_MS);
      const payload = await fetchOffersPage(url, signal ? AbortSignal.any([signal, timeout]) : timeout);
      const page = parseOffersPage(payload);
      const entries = page.jobs.map((record) => ({ record, id: offerIdSchema.safeParse(record).data?.jobOfferKey }));
      const newIds = entries.filter(({ id }) => id !== undefined && !divisionIds.has(id));
      const nextPage = getNextPageIndex(index, page, newIds.length);
      return { entries, nextPage };
    }, retryAfter, signal);
    const batch: SolidJobsOffer[] = [];
    for (const { id, record } of entries) {
      if (limit !== undefined && seen.size >= limit) {
        break;
      }
      if (id !== undefined) {
        divisionIds.add(id);
        if (seen.has(id)) {
          continue;
        }
        seen.add(id);
        if (summary) {
          summary.discovered++;
        }
      }
      const parsed = solidJobsOfferSchema.safeParse(record);
      if (!parsed.success) {
        if (summary) {
          summary.failed++;
        }
        const issues = parsed.error.issues.map(({ path, code }) => `${path.join(".") || "offer"} (${code})`);
        console.warn(`[solidjobs] Skipped ${id ?? `an offer on page ${index}`}: ${issues.join(", ")}.`);
        continue;
      }
      batch.push(parsed.data);
    }
    if (summary) {
      summary.scraped += batch.length;
    }
    if (options.onBatch) {
      options.onBatch(batch);
    } else {
      offers.push(...batch);
    }
    pageIndex = nextPage;
  }

  return offers;
}
