import type { SolidJobsSalaryDto } from "../../schemas/solidjobs/solidjobs.schema.ts";
import { SalaryPeriodSchema } from "../../schemas/unified/unified-offer.schema.ts";
import type {
  EmploymentType,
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

const employmentTypesByValue = new Map<string, EmploymentType>([
  ["b2b", "B2B"],
  ["uop", "EMPLOYMENT"],
  ["uz", "MANDATE"],
  ["uod", "SPECIFIC_TASK"],
  ["internship", "INTERNSHIP"],
  ["staż", "INTERNSHIP"],
]);

function normalizeSalary(salary: SolidJobsSalaryDto, employmentType: EmploymentType | null): UnifiedSalary[] {
  const min = salary.from ?? null;
  const max = salary.to ?? null;
  if ((min ?? 0) === 0 && (max ?? 0) === 0) {
    return [];
  }

  const period = SalaryPeriodSchema.safeParse(salary.period?.trim().toUpperCase());
  if (!period.success) {
    throw new Error("SOLID.Jobs schema drift at salary.period: unsupported salary period.");
  }

  return [{
    min,
    max,
    currency: normalizeCurrency(salary.currency ?? ""),
    period: period.data,
    employmentType,
    taxType: "UNKNOWN",
  }];
}

export function normalize(offer: SolidJobsOffer, options?: NormalizeOptions): UnifiedOffer {
  const contracts = [offer.salary, offer.secondarySalary]
    .filter((salary) => salary != null)
    .map((salary) => {
      const code = salary.employmentType?.trim().toLowerCase();
      const employmentType = code ? employmentTypesByValue.get(code) ?? "OTHER" : null;
      return { salary, employmentType };
    });
  const employmentTypes = [...new Set(contracts
    .map(({ employmentType }) => employmentType)
    .filter((employmentType) => employmentType !== null))];
  const salaries = contracts.flatMap(({ salary, employmentType }) => normalizeSalary(salary, employmentType));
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
    skills: offer.skills
      .map(({ name, level }) => ({
        name: name.trim(),
        requirement: level.trim().toLowerCase() === "nicetohave" ? "nice_to_have" : "unknown",
        level: level.trim() || null,
      }))
      .filter(({ name }) => name.length > 0),
    languages: offer.languages
      .map(({ name, level }) => ({ name: name.trim(), level: level.trim() || null }))
      .filter(({ name }) => name.length > 0),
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
