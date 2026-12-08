import { z } from "zod";
import { IncompleteListingError } from "../collector.requests.ts";
import type {
  SolidJobsCollectOptions,
  SolidJobsOffersPage,
  SolidJobsResponseError,
} from "./solidjobs.collector.types.ts";

const offersPageSchema = z.object({
  pageIndex: z.int().nonnegative(),
  pageSize: z.int().positive(),
  totalCount: z.int().nonnegative(),
  totalPages: z.int().nonnegative(),
  jobs: z.array(z.unknown()),
});

export function buildOffersPageUrl(
  options: SolidJobsCollectOptions,
  pageIndex: number,
  pageSize: number,
): URL {
  const { campaign, division, filters, sortActive, sortDirection } = options;
  const url = new URL(`https://solid.jobs/public-api/offers/${encodeURIComponent(division)}`);
  const query = url.searchParams;
  query.set("campaign", campaign);
  query.set("pageIndex", String(pageIndex));
  query.set("pageSize", String(pageSize));

  if (sortActive !== undefined) {
    query.set("sortActive", sortActive);
  }
  if (sortDirection !== undefined) {
    query.set("sortDirection", sortDirection);
  }
  if (filters?.cities?.length) {
    query.set("search.cities", filters.cities.join(","));
  }
  if (filters?.minimumSalary !== undefined) {
    if (!Number.isSafeInteger(filters.minimumSalary)) {
      throw new RangeError("SOLID.Jobs minimumSalary must be a safe integer.");
    }
    query.set("search.minimumSalary", String(filters.minimumSalary));
  }
  for (const key of ["categories", "subCategories", "experiences", "searchTerm"] as const) {
    for (const value of filters?.[key] ?? []) {
      query.append(`search.${key}`, value);
    }
  }

  return url;
}

export async function fetchOffersPage(url: URL, signal: AbortSignal): Promise<unknown> {
  const response = await fetch(url, {
    headers: { Accept: "application/json", "X-Api-Version": "1.0" },
    redirect: "manual",
    signal,
  });
  const error = getOffersResponseError(response);
  if (error !== null) {
    await response.body?.cancel().catch(() => undefined);
    throw error;
  }

  try {
    const payload: unknown = await response.json();
    return payload;
  } catch (error) {
    if (error instanceof SyntaxError) {
      throw new IncompleteListingError("SOLID.Jobs schema drift: expected a JSON offers page.");
    }
    throw error;
  }
}

export function getOffersResponseError(
  response: Pick<Response, "status" | "headers">,
): SolidJobsResponseError | null {
  const { status, headers } = response;
  const challenge = headers.get("cf-mitigated") === "challenge";
  if (status === 200 && !challenge) {
    return null;
  }

  let code: SolidJobsResponseError["code"] = "http-error";
  if (challenge) {
    code = "challenge";
  } else if (status === 401 || status === 403) {
    code = "access-denied";
  } else if (status === 429) {
    code = "rate-limited";
  } else if (status === 400) {
    code = "bad-request";
  }

  const error = Object.assign(new Error(`SOLID.Jobs request stopped (HTTP ${status}, ${code}).`), {
    code,
    status,
  });
  const retryAfter = headers.get("Retry-After");
  return retryAfter === null ? error : Object.assign(error, { retryAfter });
}

export function parseOffersPage(payload: unknown): SolidJobsOffersPage {
  const result = offersPageSchema.safeParse(payload);
  if (!result.success) {
    const path = result.error.issues[0]?.path.join(".") || "root";
    throw new IncompleteListingError(`SOLID.Jobs schema drift at ${path}.`);
  }
  return result.data;
}

export function getNextPageIndex(
  requestedPageIndex: number,
  page: SolidJobsOffersPage,
  addedOffers: number,
): number | null {
  if (page.pageIndex !== requestedPageIndex) {
    throw new IncompleteListingError(`SOLID.Jobs pagination returned page ${page.pageIndex} for page ${requestedPageIndex}.`);
  }
  if (page.pageIndex === 0 && page.totalCount === 0 && page.jobs.length === 0 && page.totalPages <= 1) {
    return null;
  }
  if (page.pageIndex >= page.totalPages || page.jobs.length > page.pageSize) {
    throw new IncompleteListingError(`SOLID.Jobs returned inconsistent pagination metadata at page ${page.pageIndex}.`);
  }
  if (addedOffers === 0) {
    throw new IncompleteListingError(`SOLID.Jobs pagination made no progress at page ${page.pageIndex}.`);
  }

  const nextPageIndex = page.pageIndex + 1;
  return nextPageIndex < page.totalPages ? nextPageIndex : null;
}
