import { setTimeout as delay } from "node:timers/promises";
import type { SolidJobsCollectOptions, SolidJobsOffer } from "./solidjobs.collector.types.ts";
import {
  appendUniqueOffers,
  buildOffersPageUrl,
  fetchOffersPage,
  getNextPageIndex,
  parseOffersPage,
} from "./solidjobs.pages.ts";

const DEFAULT_PAGE_SIZE = 30;
const MAX_PAGE_SIZE = 500;
const REQUEST_TIMEOUT_MS = 15_000;
const PAGE_DELAY_MS = 500;

/** Collect pages sequentially from index zero and return the unique raw offers. */
export async function collect(options: SolidJobsCollectOptions): Promise<SolidJobsOffer[]> {
  const { campaign, limit, maxRequests, pageSize = DEFAULT_PAGE_SIZE } = options;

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
  const offersByKey = new Map<string, SolidJobsOffer>();
  let pageIndex: number | null = 0;

  while (pageIndex !== null) {
    if (maxRequests !== undefined && pageIndex >= maxRequests) {
      throw new Error("SOLID.Jobs collection reached maxRequests before completing.");
    }
    if (pageIndex > 0) {
      await delay(PAGE_DELAY_MS);
    }

    const url = buildOffersPageUrl(options, pageIndex, requestPageSize);
    const payload = await fetchOffersPage(url, AbortSignal.timeout(REQUEST_TIMEOUT_MS));
    const page = parseOffersPage(payload);
    const addedOffers = appendUniqueOffers(offersByKey, page.jobs, limit);
    pageIndex = getNextPageIndex(pageIndex, page, addedOffers);

    if (limit !== undefined && offersByKey.size >= limit) {
      break;
    }
  }

  return [...offersByKey.values()];
}
