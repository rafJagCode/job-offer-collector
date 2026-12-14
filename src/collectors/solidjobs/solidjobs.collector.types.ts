import type { SolidJobsOfferDto } from "../../schemas/solidjobs/solidjobs.schema.ts";
import type { CollectionRunOptions, CollectionSummary } from "../collector.types.ts";

export type SolidJobsDivision =
  | "IT"
  | "Engineering"
  | "Marketing"
  | "Sales"
  | "HR"
  | "Logistics"
  | "Finances"
  | "Other";

export interface SolidJobsFilters {
  cities?: readonly string[];
  categories?: readonly string[];
  subCategories?: readonly string[];
  experiences?: readonly ("Intern" | "Junior" | "Regular" | "Senior")[];
  searchTerm?: readonly string[];
  minimumSalary?: number;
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
