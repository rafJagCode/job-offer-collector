import { z } from "zod";
import type {
  TheProtocolListingPayload,
  TheProtocolOfferPayload,
  TheProtocolPayloadLayout,
} from "./theprotocol.schema.types.ts";

const jsonValueSchema = z.json();
type JsonValue = z.infer<typeof jsonValueSchema>;

export const theProtocolOfferPayloadSchema = z.record(z.string(), jsonValueSchema);

const nextDataSchema = z.object({
  props: z.object({ pageProps: theProtocolOfferPayloadSchema }),
});

const listingSchema = z.object({
  pageNumber: z.int().positive(),
  totalPages: z.int().nonnegative(),
  offerUrls: z.array(z.string().trim().min(1)),
});

function parsePayload<T>(schema: z.ZodType<T>, value: unknown, label: string): T {
  const result = schema.safeParse(value);
  if (!result.success) {
    const path = result.error.issues[0]?.path.join(".");
    throw new Error(`The Protocol schema drift at ${label}${path ? `.${path}` : ""}.`);
  }
  return result.data;
}

function readPath(root: JsonValue, path: readonly string[]): JsonValue | undefined {
  let value: JsonValue | undefined = root;
  for (const key of path) {
    if (value === undefined || value === null || typeof value !== "object" || Array.isArray(value)) {
      return undefined;
    }
    value = Object.hasOwn(value, key) ? value[key] : undefined;
  }
  return value;
}

export function readTheProtocolPageProps(payload: unknown, label: string): TheProtocolOfferPayload {
  return parsePayload(nextDataSchema, payload, label).props.pageProps;
}

export function parseTheProtocolListing(
  payload: unknown,
  layout: TheProtocolPayloadLayout["listing"],
): TheProtocolListingPayload {
  const pageProps = readTheProtocolPageProps(payload, "listing");
  const offers = parsePayload(
    z.array(jsonValueSchema),
    readPath(pageProps, layout.offersPath),
    "listing offers",
  );
  return parsePayload(listingSchema, {
    pageNumber: readPath(pageProps, layout.pageNumberPath),
    totalPages: readPath(pageProps, layout.totalPagesPath),
    offerUrls: offers.map((offer) => readPath(offer, layout.offerUrlPath)),
  }, "listing");
}

export function parseTheProtocolDetail(
  payload: unknown,
  layout: TheProtocolPayloadLayout["detail"],
): TheProtocolOfferPayload {
  const pageProps = readTheProtocolPageProps(payload, "detail");
  const offer = parsePayload(theProtocolOfferPayloadSchema, readPath(pageProps, layout.offerPath), "detail offer");
  // Validate provider fields while retaining the original JSON for inspection.
  parsePayload(layout.offerSchema, offer, "detail offer");
  return offer;
}
