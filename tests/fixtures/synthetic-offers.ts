import type { JustJoinOffer } from "../../src/collectors/justjoin/justjoin.collector.types.ts";
import type { TheProtocolOffer } from "../../src/collectors/theprotocol/theprotocol.collector.types.ts";
import { justJoinJobPostingSchema } from "../../src/schemas/justjoin/justjoin.schema.ts";
import { solidJobsOfferSchema, type SolidJobsOfferDto } from "../../src/schemas/solidjobs/solidjobs.schema.ts";
import { theProtocolDetailSchema } from "../../src/schemas/theprotocol/theprotocol.schema.ts";

export const syntheticTimestamp = "2025-01-02T03:04:05.000Z";

// Every payload is constructed for these tests from the provider DTO schemas.
export function syntheticSolidJobsOffer(overrides: Partial<SolidJobsOfferDto> = {}): SolidJobsOfferDto {
  return solidJobsOfferSchema.parse({
    jobOfferKey: "synthetic-solidjobs",
    title: "Synthetic engineer",
    division: "IT",
    category: "Synthetic category",
    subCategory: "Synthetic subcategory",
    company: "Synthetic Company",
    contractTime: "FullTime",
    locations: [],
    benefits: [],
    isRemote: false,
    isHybrid: false,
    url: "https://solidjobs.example.invalid/synthetic-offer",
    experienceLevel: "Regular",
    skills: [],
    languages: [],
    description: "<p>Synthetic job description</p>",
    validFrom: syntheticTimestamp,
    validTo: syntheticTimestamp,
    updatedAt: null,
    ...overrides,
  });
}

export function syntheticJustJoinOffer(
  overrides: Partial<JustJoinOffer["payload"]> = {},
): JustJoinOffer {
  return {
    externalId: "synthetic-justjoin",
    url: "https://justjoin.example.invalid/job-offer/synthetic-justjoin",
    payload: justJoinJobPostingSchema.parse({
      "@type": "JobPosting",
      title: "Synthetic engineer",
      description: "<p>Synthetic job description</p>",
      hiringOrganization: { name: "Synthetic Company" },
      ...overrides,
    }),
  };
}

export function syntheticTheProtocolOffer(
  overrides: Partial<TheProtocolOffer["payload"]> = {},
): TheProtocolOffer {
  return {
    externalId: "00000000-0000-4000-8000-000000000001",
    url: "https://theprotocol.example.invalid/synthetic-offer",
    payload: theProtocolDetailSchema.parse({
      attributes: {
        title: { value: "Synthetic engineer" },
        employer: { name: "Synthetic Company" },
      },
      ...overrides,
    }),
  };
}
