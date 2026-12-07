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

export interface SolidJobsCollectOptions {
  division: SolidJobsDivision;
  campaign: string;
  filters?: SolidJobsFilters;
  sortActive?: "validFrom" | "validTo" | "title" | "company" | "salaryFrom" | "salaryTo" | "experienceLevel";
  sortDirection?: "asc" | "desc";
  /** Number of offers requested per API page. The API allows up to 500. */
  pageSize?: number;
  /** Maximum number of unique offers to return across all pages. */
  limit?: number;
  /** Maximum number of page requests. Reaching it before completion rejects the run. */
  maxRequests?: number;
}

/** Raw provider record. The collector uses the offer key for deduplication. */
export interface SolidJobsOffer {
  jobOfferKey: string;
  [field: string]: unknown;
}

export interface SolidJobsOffersPage {
  pageIndex: number;
  pageSize: number;
  totalCount: number;
  totalPages: number;
  jobs: SolidJobsOffer[];
}

export interface SolidJobsResponseError extends Error {
  code: "bad-request" | "access-denied" | "challenge" | "rate-limited" | "http-error";
  status: number;
  retryAfter?: string;
}
