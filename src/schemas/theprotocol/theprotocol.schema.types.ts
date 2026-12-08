import type { z } from "zod";
import type { theProtocolOfferPayloadSchema } from "./theprotocol.schema.ts";

export type TheProtocolOfferPayload = z.infer<typeof theProtocolOfferPayloadSchema>;

/** Paths from props.pageProps, except offerUrlPath, which is relative to each listing entry. */
export interface TheProtocolPayloadLayout {
  listing: {
    offersPath: readonly string[];
    offerUrlPath: readonly string[];
    pageNumberPath: readonly string[];
    totalPagesPath: readonly string[];
  };
  detail: {
    offerPath: readonly string[];
    /** Provider-specific schema based on a verified detail sample. */
    offerSchema: z.ZodType<TheProtocolOfferPayload>;
  };
}

export interface TheProtocolListingPayload {
  pageNumber: number;
  totalPages: number;
  offerUrls: unknown[];
}
