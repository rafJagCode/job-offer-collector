import type { z } from "zod";
import type { theProtocolDetailSchema, theProtocolOfferPayloadSchema, theProtocolSalarySchema } from "./theprotocol.schema.ts";

export type TheProtocolOfferPayload = z.infer<typeof theProtocolOfferPayloadSchema>;
export type TheProtocolOfferDetail = z.infer<typeof theProtocolDetailSchema>;
export type TheProtocolSalary = z.infer<typeof theProtocolSalarySchema>;

export interface TheProtocolListingPayload {
  pageNumber: number;
  totalPages: number;
  offers: unknown[];
}
