import type { JustJoinOffer } from "../../collectors/justjoin/justjoin.collector.types.ts";
import type {
  EmploymentType,
  SalaryPeriod,
  UnifiedOffer,
  UnifiedSalary,
} from "../../schemas/unified/unified-offer.schema.types.ts";
import type { NormalizeOptions } from "../normalizer.types.ts";
import { calculateMonthlySalary, normalizeBatch, normalizeCurrency, parseNormalizedOffer, toUtcIso } from "../normalizer.utils.ts";
import { clean } from "./justjoin.cleaner.ts";
import type { CleanedJustJoinOffer } from "./justjoin.cleaner.types.ts";

const employmentTypesByValue = new Map<string, EmploymentType>([
  ["CONTRACTOR", "B2B"],
  ["TEMPORARY", "OTHER"],
  ["PER_DIEM", "OTHER"],
  ["INTERN", "INTERNSHIP"],
]);

const salaryPeriodsByUnitText = new Map<string, SalaryPeriod>([
  ["HOUR", "HOUR"],
  ["HOURS", "HOUR"],
  ["HOURLY", "HOUR"],
  ["DAY", "DAY"],
  ["DAYS", "DAY"],
  ["DAILY", "DAY"],
  ["MONTH", "MONTH"],
  ["MONTHS", "MONTH"],
  ["MONTHLY", "MONTH"],
  ["YEAR", "YEAR"],
  ["YEARS", "YEAR"],
  ["YEARLY", "YEAR"],
]);

function normalizeSalary(
  salary: NonNullable<CleanedJustJoinOffer["baseSalary"]>,
  employmentType: EmploymentType | null,
  externalId: string,
): UnifiedSalary | null {
  const { unitText } = salary.value;
  const period = salaryPeriodsByUnitText.get(unitText.toUpperCase());
  if (period === undefined) {
    console.warn(`[justjoin] Omitted salary for ${externalId} because unitText ${JSON.stringify(unitText)} is unsupported.`);
    return null;
  }

  return {
    min: salary.value.minValue,
    max: salary.value.maxValue,
    currency: normalizeCurrency(salary.currency),
    period,
    employmentType,
    taxType: "UNKNOWN",
  };
}

export function normalize(offer: JustJoinOffer, options?: NormalizeOptions): UnifiedOffer {
  const cleaned = clean(offer);

  const employmentTypes = [...new Set(cleaned.employmentTypes
    .map((value) => employmentTypesByValue.get(value.toUpperCase()))
    .filter((employmentType) => employmentType !== undefined))];
  const salaryEmploymentType = employmentTypes.length === 1 ? employmentTypes[0] ?? null : null;
  const salary = cleaned.baseSalary === null
    ? null
    : normalizeSalary(cleaned.baseSalary, salaryEmploymentType, cleaned.externalId);

  return parseNormalizedOffer({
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
    salaries: salary === null ? [] : [salary],
    ...calculateMonthlySalary(salary),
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

export function normalizeMany(offers: readonly JustJoinOffer[], options?: NormalizeOptions): UnifiedOffer[] {
  return normalizeBatch("justjoin", offers, (offer) => offer.externalId, normalize, options);
}
