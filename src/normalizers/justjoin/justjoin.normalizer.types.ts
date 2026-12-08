import type { JustJoinOffer } from "../../collectors/justjoin/justjoin.collector.types.ts";

interface JustJoinPreviewOffer extends Pick<JustJoinOffer, "externalId" | "url"> {
  listingData: Readonly<Record<string, unknown>> | null;
  detailData: unknown;
  detailError: string | null;
}

export type JustJoinRawOffer = JustJoinOffer | JustJoinPreviewOffer;
