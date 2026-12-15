import { z } from "zod";
import type {
  TheProtocolListingPayload,
  TheProtocolOfferPayload,
  TheProtocolOfferDetail,
} from "./theprotocol.schema.types.ts";

const jsonValueSchema = z.json();

export const theProtocolOfferPayloadSchema = z.record(z.string(), jsonValueSchema);

const nextDataSchema = z.object({
  props: z.object({ pageProps: theProtocolOfferPayloadSchema }),
});

const listingSchema = z.object({
  offersResponse: z.object({
    page: z.object({
      number: z.int().positive(),
      size: z.int().positive(),
      count: z.int().nonnegative(),
    }),
    offers: z.array(z.unknown()),
  }),
});

export const theProtocolListingOfferSchema = z.object({
  id: z.guid(),
  offerUrlName: z.string().trim().min(1),
});

const technologySchema = z.union([z.string(), z.object({ name: z.string() })]);

export const theProtocolSalarySchema = z.object({
  from: z.number().nonnegative().nullish(),
  to: z.number().nonnegative().nullish(),
  currencyCode: z.string().trim().min(1),
  timeUnitId: z.int().nonnegative().nullish(),
  timeUnit: z.object({
    id: z.int().nonnegative().nullish(),
    longForm: z.string().trim().min(1),
  }),
  kindCode: z.string().trim().nullish(),
});

const boundlessSalarySchema = z.object({
  from: z.null().optional(),
  to: z.null().optional(),
}).transform(() => null);

export const theProtocolDetailSchema = z.object({
  offerUrl: z.string().nullish(),
  logo: z.object({ uri: jsonValueSchema.nullish() }).nullish(),
  textSections: z.array(z.object({ type: z.string(), elements: z.unknown().optional() })).nullish(),
  attributes: z.object({
    title: z.object({ value: z.string() }),
    employer: z.object({ name: z.string() }),
    workplaces: z.array(z.object({
      city: z.string().nullish(),
      location: z.string().nullish(),
    })).nullish(),
    specializations: z.array(z.object({ name: z.string() })).nullish(),
    employment: z.object({
      detailedWorkModes: z.array(z.object({ code: z.string().trim() })).nullish(),
      positionLevelIds: z.array(z.string()).nullish(),
      typesOfContracts: z.array(z.object({
        name: z.string(),
        salary: z.union([boundlessSalarySchema, theProtocolSalarySchema]).nullable().default(null),
      })).nullish(),
    }).nullish(),
  }),
  technologies: z.object({
    expected: z.array(technologySchema).nullish(),
    optional: z.array(technologySchema).nullish(),
  }).nullish(),
  publicationDetails: z.object({
    isActive: z.boolean().nullish(),
    dateOfInitialPublicationUtc: z.string().nullish(),
    archivizationDateUtc: z.string().nullish(),
    lastPublishedUtc: z.string().nullish(),
  }).nullish(),
});

const detailPageSchema = z.object({ offer: theProtocolDetailSchema.extend({ id: z.guid() }).nullish() });

function parsePayload<T>(schema: z.ZodType<T>, value: unknown, label: string): T {
  const result = schema.safeParse(value);
  if (!result.success) {
    const path = result.error.issues[0]?.path.join(".");
    throw new Error(`The Protocol schema drift at ${label}${path ? `.${path}` : ""}.`);
  }
  return result.data;
}

function readTheProtocolPageProps(payload: unknown, label: string): TheProtocolOfferPayload {
  return parsePayload(nextDataSchema, payload, label).props.pageProps;
}

export function parseTheProtocolListing(payload: unknown): TheProtocolListingPayload {
  const pageProps = readTheProtocolPageProps(payload, "listing");
  const { offersResponse: { page, offers } } = parsePayload(listingSchema, pageProps, "listing");
  if (offers.length > page.size) {
    throw new Error("The Protocol schema drift at listing.offersResponse: offer count exceeds page size.");
  }
  return { pageNumber: page.number, totalPages: page.count, offers };
}

export function parseTheProtocolDetail(payload: unknown, externalId: string): TheProtocolOfferDetail | null {
  const pageProps = readTheProtocolPageProps(payload, "detail");
  const { offer } = parsePayload(detailPageSchema, pageProps, "detail");
  if (offer == null) {
    return null;
  }
  if (offer.id.toLowerCase() !== externalId) {
    throw new Error("The Protocol schema drift: detail payload returned a different offer ID.");
  }
  return offer;
}
