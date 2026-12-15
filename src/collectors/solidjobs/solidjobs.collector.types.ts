import type { SolidJobsOfferDto } from "../../schemas/solidjobs/solidjobs.schema.ts";
import type { CollectionRunOptions, CollectionSummary } from "../collector.types.ts";

export const SOLID_JOBS_DIVISIONS = [
  "IT", "Engineering", "Marketing", "Sales", "HR", "Logistics", "Finances", "Other",
] as const;
export type SolidJobsDivision = (typeof SOLID_JOBS_DIVISIONS)[number];

export const SOLID_JOBS_EXPERIENCES = ["Intern", "Junior", "Regular", "Senior"] as const;

export interface SolidJobsFilters {
  cities?: readonly string[] | undefined;
  categories?: readonly string[] | undefined;
  subCategories?: readonly string[] | undefined;
  experiences?: readonly (typeof SOLID_JOBS_EXPERIENCES)[number][] | undefined;
  searchTerm?: readonly string[] | undefined;
  minimumSalary?: number | undefined;
}

export interface SolidJobsCollectOptions extends CollectionRunOptions {
  division: SolidJobsDivision;
  campaign: string;
  filters?: SolidJobsFilters;
  sortActive?: "validFrom" | "validTo" | "title" | "company" | "salaryFrom" | "salaryTo" | "experienceLevel";
  sortDirection?: "asc" | "desc";
  /** Number of offers requested per API page. The API allows up to 500. */
  pageSize?: number;
  /** Maximum number of HTTP attempts, including retries. */
  maxRequests?: number;
  onBatch?: (offers: SolidJobsOffer[]) => Promise<void> | void;
  beforeRequest?: () => Promise<void>;
  seenExternalIds?: Set<string>;
  summary?: CollectionSummary;
}

export type SolidJobsOffer = SolidJobsOfferDto;

export interface SolidJobsOffersPage {
  pageIndex: number;
  pageSize: number;
  totalCount: number;
  totalPages: number;
  jobs: unknown[];
}

export interface SolidJobsResponseError extends Error {
  code: "bad-request" | "access-denied" | "rate-limited" | "http-error";
  status: number;
  retryAfter?: string;
}
