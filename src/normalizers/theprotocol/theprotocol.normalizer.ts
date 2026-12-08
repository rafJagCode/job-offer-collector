import { UnifiedOfferSchema } from "../../schemas/unified/unified-offer.schema.ts";
import type {
  EmploymentType,
  ExperienceLevel,
  UnifiedOffer,
  UnifiedSkill,
  WorkMode,
} from "../../schemas/unified/unified-offer.schema.types.ts";
import type { NormalizeOptions } from "../normalizer.types.ts";
import { calculateMonthlySalary, cleanStringArray, toUtcIso } from "../normalizer.utils.ts";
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
  const employmentTypes = [...new Set(cleaned.typesOfContracts.map(({ name }) =>
    employmentTypesByName.find(([pattern]) => pattern.test(name))?.[1] ?? "OTHER"))];
  const publication = cleaned.publicationDetails;

  return UnifiedOfferSchema.parse({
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
    salaries: [],
    ...calculateMonthlySalary(null),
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
  const scrapedAt = options?.scrapedAt ?? new Date().toISOString();
  return offers.map((offer) => normalize(offer, { scrapedAt })).filter((offer) => offer !== null);
}
