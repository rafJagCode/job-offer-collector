import { z } from "zod";
import type { TheProtocolOffer } from "../../collectors/theprotocol/theprotocol.collector.types.ts";
import { cleanStringArray, sanitizeCompanyLogoUrl } from "../normalizer.utils.ts";
import type { CleanedTheProtocolOffer } from "./theprotocol.cleaner.types.ts";

const httpUrlSchema = z.url({ protocol: /^https?$/ });
const sectionElementsSchema = z.array(z.string());

const descriptionSections = new Set([
  "responsibilities",
  "requirements-expected",
  "requirements-optional",
  "about-project",
  "benefits",
  "about-us-description",
  "technologies-expected",
  "technologies-optional",
  "technologies-os",
  "work-organization-work-style",
  "offered",
]);

function parsePayload<T>(schema: z.ZodType<T>, value: unknown, label: string): T {
  const result = schema.safeParse(value);
  if (!result.success) {
    const path = result.error.issues[0]?.path.join(".");
    throw new Error(`The Protocol schema drift at ${label}${path ? `.${path}` : ""}.`);
  }
  return result.data;
}

function canonicalizeUrl(value: string | null | undefined): string {
  const url = new URL(parsePayload(httpUrlSchema, value, "offer URL"));
  url.searchParams.delete("s");
  url.searchParams.delete("searchId");
  url.hash = "";
  return url.href;
}

export function clean(offer: TheProtocolOffer): CleanedTheProtocolOffer {
  const detail = offer.payload;
  const employment = detail.attributes.employment;
  const sections = (detail.textSections ?? []).flatMap(({ type, elements }, index) => {
    if (!descriptionSections.has(type)) {
      return [];
    }
    const lines = parsePayload(sectionElementsSchema, elements, `detail.offer.textSections.${index}.elements`)
      .map((line) => line.trim())
      .filter(Boolean);
    return lines.length === 0 ? [] : [{ type, lines }];
  });
  const workModes = employment?.detailedWorkModes?.filter(({ code }) => code.length > 0) ?? [];

  return {
    externalId: offer.externalId,
    url: canonicalizeUrl(offer.url.trim() || detail.offerUrl),
    title: detail.attributes.title.value,
    company: detail.attributes.employer.name,
    companyLogoUrl: sanitizeCompanyLogoUrl(detail.logo?.uri),
    description: sections.map(({ lines }) => lines.join("\n")).join("\n\n"),
    benefits: cleanStringArray(sections.flatMap(({ type, lines }) => type === "benefits" ? lines : [])),
    workplaces: detail.attributes.workplaces ?? [],
    detailedWorkModes: workModes,
    specializations: detail.attributes.specializations ?? [],
    positionLevelIds: employment?.positionLevelIds ?? [],
    typesOfContracts: employment?.typesOfContracts ?? [],
    technologies: {
      expected: detail.technologies?.expected ?? [],
      optional: detail.technologies?.optional ?? [],
    },
    publicationDetails: detail.publicationDetails ?? null,
  };
}
