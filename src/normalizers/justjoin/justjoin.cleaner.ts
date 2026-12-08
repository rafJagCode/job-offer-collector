import { z } from "zod";
import { justJoinJobPostingSchema, parseJustJoinPayload } from "../../schemas/justjoin/justjoin.schema.ts";
import { cleanStringArray, htmlToPlainText } from "../normalizer.utils.ts";
import type { CleanedJustJoinOffer } from "./justjoin.cleaner.types.ts";
import type { JustJoinRawOffer } from "./justjoin.normalizer.types.ts";

const detailSchema = justJoinJobPostingSchema
  .omit({ "@type": true, applicantLocationRequirements: true })
  .strip()
  .extend({ title: z.string().nullish() });

const listingNameSchema = z.string().nullish();

const locationsSchema = z.array(z.object({
  address: z.object({ addressLocality: z.string().nullish() }).nullish(),
}));

const baseSalarySchema = z.object({
  currency: z.string().trim().nullish(),
  value: z.object({
    minValue: z.number().nonnegative().nullish(),
    maxValue: z.number().nonnegative().nullish(),
    unitText: z.string().trim().nullish(),
  }).nullish(),
}).nullish();

function cleanBaseSalary(data: unknown): CleanedJustJoinOffer["baseSalary"] {
  const salary = parseJustJoinPayload(baseSalarySchema, data, "detail.baseSalary");
  const minValue = salary?.value?.minValue ?? null;
  const maxValue = salary?.value?.maxValue ?? null;
  if (minValue === null && maxValue === null) {
    return null;
  }

  const currency = salary?.currency;
  const unitText = salary?.value?.unitText;
  if (!currency || !unitText) {
    throw new Error("Just Join IT schema drift at detail.baseSalary: salary bounds require currency and unit text.");
  }
  return { currency, value: { minValue, maxValue, unitText } };
}

export function clean(offer: JustJoinRawOffer): CleanedJustJoinOffer | null {
  if ("detailError" in offer && offer.detailError !== null) {
    return null;
  }
  const detailData = "payload" in offer ? offer.payload : offer.detailData;
  if (detailData == null) {
    return null;
  }

  const detail = parseJustJoinPayload(detailSchema, detailData, "detail");
  const listingName = "listingData" in offer ? offer.listingData?.name : undefined;
  const title = detail.title?.trim() || parseJustJoinPayload(listingNameSchema, listingName, "listing.name")?.trim();
  if (!title) {
    throw new Error("Just Join IT schema drift at detail.title: expected a detail or listing title.");
  }

  const jobLocation = detail.jobLocation;
  const locations = parseJustJoinPayload(
    locationsSchema,
    Array.isArray(jobLocation) ? jobLocation : jobLocation == null ? [] : [jobLocation],
    "detail.jobLocation",
  );
  const employmentType = detail.employmentType;

  return {
    externalId: offer.externalId,
    url: offer.url,
    title,
    company: detail.hiringOrganization.name.trim(),
    companyLogoUrl: detail.hiringOrganization.logo?.trim() || null,
    description: htmlToPlainText(detail.description),
    locations: cleanStringArray(locations.map((location) => location.address?.addressLocality)),
    jobLocationType: detail.jobLocationType?.trim() || null,
    employmentTypes: cleanStringArray(Array.isArray(employmentType) ? employmentType : [employmentType]),
    baseSalary: cleanBaseSalary(detail.baseSalary),
    datePosted: detail.datePosted ?? null,
    validThrough: detail.validThrough ?? null,
  };
}
