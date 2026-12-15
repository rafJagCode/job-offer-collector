import { z } from "zod";

const httpUrl = z.url({ protocol: /^https?$/ });
const timestamp = z.iso.datetime({ offset: true });

export const solidJobsSalarySchema = z.strictObject({
  from: z.number().nullish(),
  to: z.number().nullish(),
  currency: z.string().nullish(),
  period: z.string().nullish(),
  employmentType: z.string().nullish(),
});

const namedLevelSchema = z.strictObject({
  name: z.string(),
  level: z.string(),
});

export const solidJobsOfferSchema = z.strictObject({
  jobOfferKey: z.string().regex(/\S/),
  title: z.string(),
  division: z.string(),
  category: z.string(),
  subCategory: z.string(),
  company: z.string(),
  companyLogoUrl: z.json().nullish(),
  salary: solidJobsSalarySchema.nullish(),
  secondarySalary: solidJobsSalarySchema.nullish(),
  contractTime: z.string(),
  locations: z.array(z.string()),
  benefits: z.array(z.string()),
  isRemote: z.boolean(),
  isHybrid: z.boolean(),
  url: httpUrl,
  experienceLevel: z.string(),
  skills: z.array(namedLevelSchema),
  languages: z.array(namedLevelSchema),
  description: z.string(),
  validFrom: timestamp,
  validTo: timestamp,
  updatedAt: timestamp.nullable(),
});

export type SolidJobsOfferDto = z.infer<typeof solidJobsOfferSchema>;
export type SolidJobsSalaryDto = z.infer<typeof solidJobsSalarySchema>;
