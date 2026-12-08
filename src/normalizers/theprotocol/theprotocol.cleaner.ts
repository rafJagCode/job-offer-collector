import { z } from "zod";
import { cleanStringArray } from "../normalizer.utils.ts";
import type { CleanedTheProtocolOffer } from "./theprotocol.cleaner.types.ts";
import type { TheProtocolRawOffer } from "./theprotocol.normalizer.types.ts";

const technologySchema = z.union([z.string(), z.object({ name: z.string() })]);
const httpUrlSchema = z.url({ protocol: /^https?$/ });
const sectionElementsSchema = z.array(z.string());

const listingSchema = z.object({
  logoUrl: z.string().nullish(),
  workModes: z.array(z.string()).nullish(),
}).nullish();

const pagePropsSchema = z.object({ offer: z.unknown().optional() }).nullish();

const offerSchema = z.object({
  offerUrl: z.string().nullish(),
  logo: z.object({ uri: z.string().nullish() }).nullish(),
  textSections: z.array(z.object({ type: z.string(), elements: z.unknown().optional() })).nullish(),
  attributes: z.object({
    title: z.object({ value: z.string() }),
    employer: z.object({ name: z.string() }),
    workplaces: z.array(z.object({
      city: z.string().nullish(),
      location: z.string().nullish(),
    })).nullish(),
    specializations: z.array(z.object({ name: z.string() })).nullish(),
    employment: z.object({
      detailedWorkModes: z.array(z.object({ code: z.string().trim() })).nullish(),
      positionLevelIds: z.array(z.string()).nullish(),
      // The saved samples do not establish the structure of a non-null salary.
      typesOfContracts: z.array(z.object({ name: z.string(), salary: z.null().default(null) })).nullish(),
    }).nullish(),
  }),
  technologies: z.object({
    expected: z.array(technologySchema).nullish(),
    optional: z.array(technologySchema).nullish(),
  }).nullish(),
  publicationDetails: z.object({
    isActive: z.boolean().nullish(),
    dateOfInitialPublicationUtc: z.string().nullish(),
    archivizationDateUtc: z.string().nullish(),
    lastPublishedUtc: z.string().nullish(),
  }).nullish(),
});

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

export function clean(offer: TheProtocolRawOffer): CleanedTheProtocolOffer | null {
  if ("detailError" in offer && offer.detailError !== null) {
    return null;
  }

  const rawDetail = "payload" in offer
    ? offer.payload
    : parsePayload(pagePropsSchema, offer.detailData, "detail")?.offer;
  if (rawDetail == null) {
    return null;
  }

  const detail = parsePayload(offerSchema, rawDetail, "detail.offer");
  const listing = parsePayload(listingSchema, "listingData" in offer ? offer.listingData : null, "listing");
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
    companyLogoUrl: detail.logo?.uri ?? listing?.logoUrl ?? null,
    description: sections.map(({ lines }) => lines.join("\n")).join("\n\n"),
    benefits: cleanStringArray(sections.flatMap(({ type, lines }) => type === "benefits" ? lines : [])),
    workplaces: detail.attributes.workplaces ?? [],
    detailedWorkModes: workModes.length > 0
      ? workModes
      : cleanStringArray(listing?.workModes ?? []).map((code) => ({ code })),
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
