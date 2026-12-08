import type { TheProtocolSalary } from "../../schemas/theprotocol/theprotocol.schema.types.ts";

type TheProtocolTechnology = string | { name: string };

export interface CleanedTheProtocolOffer {
  externalId: string;
  url: string;
  title: string;
  company: string;
  companyLogoUrl: string | null;
  description: string;
  benefits: string[];
  workplaces: { city?: string | null | undefined; location?: string | null | undefined }[];
  detailedWorkModes: { code: string }[];
  specializations: { name: string }[];
  positionLevelIds: string[];
  typesOfContracts: { name: string; salary: TheProtocolSalary | null }[];
  technologies: {
    expected: TheProtocolTechnology[];
    optional: TheProtocolTechnology[];
  };
  publicationDetails: {
    isActive?: boolean | null | undefined;
    dateOfInitialPublicationUtc?: string | null | undefined;
    archivizationDateUtc?: string | null | undefined;
    lastPublishedUtc?: string | null | undefined;
  } | null;
}
