import type { TheProtocolSalary } from "../../schemas/theprotocol/theprotocol.schema.types.ts";
import type {
  EmploymentType,
  ExperienceLevel,
  SalaryPeriod,
  UnifiedOffer,
  UnifiedSalary,
  UnifiedSkill,
  WorkMode,
} from "../../schemas/unified/unified-offer.schema.types.ts";
import type { NormalizeOptions } from "../normalizer.types.ts";
import { calculateMonthlySalary, cleanStringArray, normalizeBatch, parseNormalizedOffer, toUtcIso } from "../normalizer.utils.ts";
import { clean } from "./theprotocol.cleaner.ts";
import type { CleanedTheProtocolOffer } from "./theprotocol.cleaner.types.ts";
import type { TheProtocolRawOffer } from "./theprotocol.normalizer.types.ts";

const experienceLevels = new Map<string, ExperienceLevel>([
  ["intern", "intern"],
  ["trainee", "intern"],
  ["junior", "junior"],
  ["assistant", "junior"],
  ["mid", "mid"],
  ["regular", "mid"],
  ["senior", "senior"],
  ["lead", "lead"],
  ["manager", "lead"],
  ["expert", "expert"],
]);

const employmentTypesByName: readonly (readonly [RegExp, EmploymentType])[] = [
  [/b2b/i, "B2B"],
  [/employment|o pracę/i, "EMPLOYMENT"],
  [/mandate|zlecenie/i, "MANDATE"],
  [/specific|dzieło/i, "SPECIFIC_TASK"],
  [/intern|praktyk|staż/i, "INTERNSHIP"],
];

const salaryPeriods = new Map<string, SalaryPeriod>([
  ["hourly", "HOUR"],
  ["daily", "DAY"],
  ["monthly", "MONTH"],
  ["yearly", "YEAR"],
]);

const salaryPeriodsById = new Map<number, SalaryPeriod>([
  [0, "MONTH"],
  [1, "HOUR"],
]);

function normalizeSalaryPeriod({ timeUnitId, timeUnit }: TheProtocolSalary): SalaryPeriod {
  const unitId = timeUnitId ?? timeUnit.id;
  const periodById = unitId == null ? undefined : salaryPeriodsById.get(unitId);
  const periodByLabel = salaryPeriods.get(timeUnit.longForm.toLowerCase());
  const conflictingIds = timeUnitId != null && timeUnit.id != null && timeUnitId !== timeUnit.id;
  const conflictingPeriods = periodByLabel !== undefined && periodById !== undefined && periodByLabel !== periodById;
  const period = periodByLabel ?? periodById;
  if (!period || conflictingIds || conflictingPeriods) {
    const reason = conflictingIds || conflictingPeriods ? "conflicting unit values" : "unsupported period";
    const values = JSON.stringify({ longForm: timeUnit.longForm, timeUnitId, id: timeUnit.id });
    throw new Error(`The Protocol schema drift at detail.offer.attributes.employment.typesOfContracts.salary.timeUnit: ${reason} ${values}.`);
  }
  return period;
}

function normalizeSalary(salary: TheProtocolSalary | null, employmentType: EmploymentType): UnifiedSalary[] {
  const min = salary?.from ?? null;
  const max = salary?.to ?? null;
  if (salary === null || (min === null && max === null)) {
    return [];
  }
  const kindCode = salary.kindCode?.toLowerCase();
  return [{
    min,
    max,
    period: normalizeSalaryPeriod(salary),
    employmentType,
    currency: salary.currencyCode.toLowerCase() === "zł" ? "PLN" : salary.currencyCode.toUpperCase(),
    taxType: kindCode === "net (+ vat)" || kindCode === "net" ? "NET" : kindCode === "gross" ? "GROSS" : "UNKNOWN",
  }];
}

function normalizeWorkMode(workModes: CleanedTheProtocolOffer["detailedWorkModes"]): WorkMode {
  const codes = new Set(workModes.map(({ code }) => code.trim().toLowerCase().replace(/\s+/g, "-")));
  if (codes.has("remote") || codes.has("home-office")) {
    return "remote";
  }
  if (codes.has("hybrid") || codes.has("hybrydowa")) {
    return "hybrid";
  }
  if (codes.has("full-office") || codes.has("office")) {
    return "onsite";
  }
  return "unknown";
}

function normalizeSkills(technologies: CleanedTheProtocolOffer["technologies"]): UnifiedSkill[] {
  const skills = new Map<string, UnifiedSkill>();
  const groups = [
    { items: technologies.expected, requirement: "required" },
    { items: technologies.optional, requirement: "nice_to_have" },
  ] as const;
  for (const { items, requirement } of groups) {
    for (const item of items) {
      const name = (typeof item === "string" ? item : item.name).trim();
      const key = name.toLowerCase();
      if (name.length > 0 && !skills.has(key)) {
        skills.set(key, { name, requirement, level: null });
      }
    }
  }
  return [...skills.values()];
}

export function normalize(offer: TheProtocolRawOffer, options?: NormalizeOptions): UnifiedOffer | null {
  const cleaned = clean(offer);
  if (cleaned === null) {
    return null;
  }

  const levels = cleaned.positionLevelIds
    .map((level) => experienceLevels.get(level.trim().toLowerCase()))
    .filter((level) => level !== undefined);
  const contracts = cleaned.typesOfContracts.map(({ name, salary }) => ({
    employmentType: employmentTypesByName.find(([pattern]) => pattern.test(name))?.[1] ?? "OTHER",
    salary,
  }));
  const employmentTypes = [...new Set(contracts.map(({ employmentType }) => employmentType))];
  const salaries = contracts.flatMap(({ salary, employmentType }) => normalizeSalary(salary, employmentType));
  const publication = cleaned.publicationDetails;

  return parseNormalizedOffer({
    externalId: cleaned.externalId,
    source: "theprotocol",
    url: cleaned.url,
    title: cleaned.title.trim(),
    company: cleaned.company.trim(),
    companyLogoUrl: cleaned.companyLogoUrl?.trim() || null,
    description: cleaned.description,
    locations: cleanStringArray(cleaned.workplaces.map(({ city, location }) => city?.trim() || location)),
    workMode: normalizeWorkMode(cleaned.detailedWorkModes),
    categories: cleanStringArray(cleaned.specializations.map(({ name }) => name)),
    experienceLevels: [...new Set(levels)],
    employmentTypes,
    salaries,
    ...calculateMonthlySalary(salaries[0] ?? null),
    skills: normalizeSkills(cleaned.technologies),
    languages: [],
    benefits: cleaned.benefits,
    isActive: publication?.isActive ?? true,
    publishedAt: toUtcIso(publication?.dateOfInitialPublicationUtc),
    expiresAt: toUtcIso(publication?.archivizationDateUtc),
    updatedAt: toUtcIso(publication?.lastPublishedUtc),
    scrapedAt: options?.scrapedAt ?? new Date().toISOString(),
  });
}

export function normalizeMany(offers: readonly TheProtocolRawOffer[], options?: NormalizeOptions): UnifiedOffer[] {
  return normalizeBatch("theprotocol", offers, (offer) => offer.externalId, normalize, options);
}
