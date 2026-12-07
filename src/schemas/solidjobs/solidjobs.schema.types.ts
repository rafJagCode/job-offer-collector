import type { z } from "zod";
import type { solidJobsOfferSchema, solidJobsSalarySchema } from "./solidjobs.schema.ts";

export type SolidJobsOfferDto = z.infer<typeof solidJobsOfferSchema>;
export type SolidJobsSalaryDto = z.infer<typeof solidJobsSalarySchema>;
