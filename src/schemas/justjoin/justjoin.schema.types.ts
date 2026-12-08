import type { z } from "zod";
import type { justJoinCollectionPageSchema, justJoinJobPostingSchema } from "./justjoin.schema.ts";

export type JustJoinCollectionPage = z.infer<typeof justJoinCollectionPageSchema>;
export type JustJoinJobPosting = z.infer<typeof justJoinJobPostingSchema>;
