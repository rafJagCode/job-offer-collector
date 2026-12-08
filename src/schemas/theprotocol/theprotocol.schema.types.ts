import type { z } from "zod";
import type { theProtocolDetailSchema, theProtocolOfferPayloadSchema } from "./theprotocol.schema.ts";

export type TheProtocolOfferPayload = z.infer<typeof theProtocolOfferPayloadSchema>;
export type TheProtocolOfferDetail = z.infer<typeof theProtocolDetailSchema>;

export interface TheProtocolListingPayload {
  pageNumber: number;
  totalPages: number;
  offers: unknown[];
}
