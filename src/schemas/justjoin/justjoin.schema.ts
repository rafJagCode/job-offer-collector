import { z } from "zod";

const jsonValueSchema = z.json();
const nonemptyText = z.string().refine((value) => value.trim().length > 0, "Expected nonempty text.");

export const justJoinListItemSchema = z.object({
  "@type": z.literal("ListItem"),
  url: nonemptyText,
}).catchall(jsonValueSchema);

export const justJoinCollectionPageSchema = z.object({
  "@type": z.literal("CollectionPage"),
  mainEntity: z.object({
    "@type": z.literal("ItemList"),
    numberOfItems: z.int().nonnegative().optional(),
    itemListElement: z.array(justJoinListItemSchema),
  }).catchall(jsonValueSchema),
}).catchall(jsonValueSchema);

export const justJoinJobPostingSchema = z.object({
  "@type": z.literal("JobPosting"),
  title: nonemptyText,
  description: z.string(),
  datePosted: z.string().nullish(),
  validThrough: z.string().nullish(),
  employmentType: z.union([z.string(), z.array(z.string())]).nullish(),
  jobLocationType: z.string().nullish(),
  hiringOrganization: z.object({
    name: nonemptyText,
    logo: jsonValueSchema.nullish(),
  }).catchall(jsonValueSchema),
  // Retain provider variants until more location and salary samples are available.
  jobLocation: jsonValueSchema.nullish(),
  applicantLocationRequirements: jsonValueSchema.nullish(),
  baseSalary: jsonValueSchema.nullish(),
}).catchall(jsonValueSchema);

export function parseJustJoinPayload<T>(schema: z.ZodType<T>, payload: unknown, label: string): T {
  const result = schema.safeParse(payload);
  if (!result.success) {
    const path = result.error.issues[0]?.path.join(".");
    throw new Error(`Just Join IT schema drift at ${label}${path ? `.${path}` : ""}.`);
  }
  return result.data;
}
