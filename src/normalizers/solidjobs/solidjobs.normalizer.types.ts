import type { SolidJobsOfferDto } from "../../schemas/solidjobs/solidjobs.schema.ts";

export type SolidJobsOffer = Omit<SolidJobsOfferDto, "category" | "subCategory" | "salary"> & {
  category: SolidJobsOfferDto["category"] | null;
  subCategory: SolidJobsOfferDto["subCategory"] | null;
  salary?: SolidJobsOfferDto["salary"] | null;
};
