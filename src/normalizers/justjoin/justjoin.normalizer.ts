import { SalaryPeriodSchema, UnifiedOfferSchema } from "../../schemas/unified/unified-offer.schema.ts";
import type {
  EmploymentType,
  UnifiedOffer,
  UnifiedSalary,
} from "../../schemas/unified/unified-offer.schema.types.ts";
import type { NormalizeOptions } from "../normalizer.types.ts";
import { calculateMonthlySalary, toUtcIso } from "../normalizer.utils.ts";
import { clean } from "./justjoin.cleaner.ts";
import type { CleanedJustJoinOffer } from "./justjoin.cleaner.types.ts";
import type { JustJoinRawOffer } from "./justjoin.normalizer.types.ts";

const employmentTypesByValue = new Map<string, EmploymentType>([
  ["CONTRACTOR", "B2B"],
  ["FULL_TIME", "EMPLOYMENT"],
  ["PART_TIME", "EMPLOYMENT"],
  ["TEMPORARY", "MANDATE"],
  ["PER_DIEM", "MANDATE"],
  ["INTERN", "INTERNSHIP"],
]);

function normalizeSalary(
  salary: NonNullable<CleanedJustJoinOffer["baseSalary"]>,
  employmentType: EmploymentType | null,
): UnifiedSalary {
  const period = SalaryPeriodSchema.safeParse(salary.value.unitText.toUpperCase());
  if (!period.success) {
    throw new Error("Just Join IT schema drift at detail.baseSalary.value.unitText: unsupported salary period.");
  }

  return {
    min: salary.value.minValue,
    max: salary.value.maxValue,
    currency: salary.currency,
    period: period.data,
    employmentType,
    taxType: "UNKNOWN",
  };
}

export function normalize(offer: JustJoinRawOffer, options?: NormalizeOptions): UnifiedOffer | null {
  const cleaned = clean(offer);
  if (cleaned === null) {
    return null;
  }

  const employmentTypes = [...new Set(cleaned.employmentTypes.map((value) =>
    employmentTypesByValue.get(value) ?? "OTHER"))];
  const salaryEmploymentType = employmentTypes.length === 1 ? employmentTypes[0] ?? null : null;
  const salaries = cleaned.baseSalary === null ? [] : [normalizeSalary(cleaned.baseSalary, salaryEmploymentType)];

  return UnifiedOfferSchema.parse({
    externalId: cleaned.externalId,
    source: "justjoin",
    url: cleaned.url,
    title: cleaned.title,
    company: cleaned.company,
    companyLogoUrl: cleaned.companyLogoUrl,
    description: cleaned.description,
    locations: cleaned.locations,
    workMode: cleaned.jobLocationType === "TELECOMMUTE" ? "remote" : "unknown",
    categories: [],
    experienceLevels: [],
    employmentTypes,
    salaries,
    ...calculateMonthlySalary(salaries[0] ?? null),
    skills: [],
    languages: [],
    benefits: [],
    isActive: true,
    publishedAt: toUtcIso(cleaned.datePosted),
    expiresAt: toUtcIso(cleaned.validThrough),
    updatedAt: null,
    scrapedAt: options?.scrapedAt ?? new Date().toISOString(),
  });
}

export function normalizeMany(offers: readonly JustJoinRawOffer[], options?: NormalizeOptions): UnifiedOffer[] {
  const scrapedAt = options?.scrapedAt ?? new Date().toISOString();
  return offers.map((offer) => normalize(offer, { scrapedAt })).filter((offer) => offer !== null);
}
