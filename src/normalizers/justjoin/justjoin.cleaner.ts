import { z } from "zod";
import type { JustJoinOffer } from "../../collectors/justjoin/justjoin.collector.types.ts";
import { parseJustJoinPayload } from "../../schemas/justjoin/justjoin.schema.ts";
import { cleanStringArray, htmlToPlainText, sanitizeCompanyLogoUrl } from "../normalizer.utils.ts";
import type { CleanedJustJoinOffer } from "./justjoin.cleaner.types.ts";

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

export function clean(offer: JustJoinOffer): CleanedJustJoinOffer {
  const detail = offer.payload;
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
    title: detail.title.trim(),
    company: detail.hiringOrganization.name.trim(),
    companyLogoUrl: sanitizeCompanyLogoUrl(detail.hiringOrganization.logo),
    description: htmlToPlainText(detail.description),
    locations: cleanStringArray(locations.map((location) => location.address?.addressLocality)),
    jobLocationType: detail.jobLocationType?.trim() || null,
    employmentTypes: cleanStringArray(Array.isArray(employmentType) ? employmentType : [employmentType]),
    baseSalary: cleanBaseSalary(detail.baseSalary),
    datePosted: detail.datePosted ?? null,
    validThrough: detail.validThrough ?? null,
  };
}
