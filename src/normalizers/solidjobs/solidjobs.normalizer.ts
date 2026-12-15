import type { SolidJobsSalaryDto } from "../../schemas/solidjobs/solidjobs.schema.ts";
import { SalaryPeriodSchema } from "../../schemas/unified/unified-offer.schema.ts";
import type {
  ExperienceLevel,
  UnifiedOffer,
  UnifiedSalary,
} from "../../schemas/unified/unified-offer.schema.types.ts";
import type { NormalizeOptions } from "../normalizer.types.ts";
import {
  calculateMonthlySalary,
  cleanStringArray,
  htmlToPlainText,
  normalizeBatch,
  normalizeCurrency,
  parseNormalizedOffer,
  sanitizeCompanyLogoUrl,
  toUtcIso,
} from "../normalizer.utils.ts";
import type { SolidJobsOffer } from "./solidjobs.normalizer.types.ts";

const experienceLevels = new Map<string, ExperienceLevel>([
  ["intern", "intern"],
  ["staż", "intern"],
  ["junior", "junior"],
  ["regular", "mid"],
  ["mid", "mid"],
  ["senior", "senior"],
  ["lead", "lead"],
  ["expert", "expert"],
]);

type SalaryEmployment = Pick<UnifiedSalary, "employmentType" | "taxType">;

const salaryEmployment = new Map<string, SalaryEmployment>([
  ["b2b", { employmentType: "B2B", taxType: "NET" }],
  ["uop", { employmentType: "EMPLOYMENT", taxType: "GROSS" }],
  ["uz", { employmentType: "MANDATE", taxType: "UNKNOWN" }],
  ["uod", { employmentType: "SPECIFIC_TASK", taxType: "UNKNOWN" }],
  ["internship", { employmentType: "INTERNSHIP", taxType: "UNKNOWN" }],
  ["staż", { employmentType: "INTERNSHIP", taxType: "UNKNOWN" }],
]);

function normalizeSalary(salary: SolidJobsSalaryDto): UnifiedSalary {
  const period = SalaryPeriodSchema.safeParse(salary.period.trim().toUpperCase());
  if (!period.success) {
    throw new Error("SOLID.Jobs schema drift at salary.period: unsupported salary period.");
  }

  const employment = salaryEmployment.get(salary.employmentType.trim().toLowerCase());
  return {
    min: salary.from,
    max: salary.to,
    currency: normalizeCurrency(salary.currency),
    period: period.data,
    employmentType: employment?.employmentType ?? "OTHER",
    taxType: employment?.taxType ?? "UNKNOWN",
  };
}

export function normalize(offer: SolidJobsOffer, options?: NormalizeOptions): UnifiedOffer {
  const salaries = [offer.salary, offer.secondarySalary]
    .filter((salary) => salary != null)
    .map(normalizeSalary);
  const employmentTypes = [...new Set(salaries
    .map((salary) => salary.employmentType)
    .filter((employmentType) => employmentType !== null))];
  const experienceLevel = experienceLevels.get(offer.experienceLevel.trim().toLowerCase());

  return parseNormalizedOffer({
    externalId: offer.jobOfferKey,
    source: "solidjobs",
    url: offer.url,
    title: offer.title.trim(),
    company: offer.company.trim(),
    companyLogoUrl: sanitizeCompanyLogoUrl(offer.companyLogoUrl),
    description: htmlToPlainText(offer.description),
    locations: cleanStringArray(offer.locations),
    workMode: offer.isRemote === true ? "remote" : offer.isHybrid === true ? "hybrid" : "onsite",
    categories: cleanStringArray([offer.category, offer.subCategory]),
    experienceLevels: experienceLevel === undefined ? [] : [experienceLevel],
    employmentTypes,
    salaries,
    ...calculateMonthlySalary(salaries[0] ?? null),
    skills: offer.skills.map((skill) => ({
      name: skill.name,
      requirement: skill.level === "NiceToHave" ? "nice_to_have" : "required",
      level: skill.level.trim() === "" ? null : skill.level,
    })),
    languages: offer.languages.map(({ name, level }) => ({ name, level })),
    benefits: cleanStringArray(offer.benefits),
    isActive: true,
    publishedAt: toUtcIso(offer.validFrom),
    expiresAt: toUtcIso(offer.validTo),
    updatedAt: toUtcIso(offer.updatedAt),
    scrapedAt: options?.scrapedAt ?? new Date().toISOString(),
  });
}

export function normalizeMany(offers: readonly SolidJobsOffer[], options?: NormalizeOptions): UnifiedOffer[] {
  return normalizeBatch("solidjobs", offers, (offer) => offer.jobOfferKey, normalize, options);
}
