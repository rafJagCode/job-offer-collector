import type { TheProtocolOffer } from "../../collectors/theprotocol/theprotocol.collector.types.ts";

interface TheProtocolPreviewOffer extends Pick<TheProtocolOffer, "externalId" | "url"> {
  listingData: unknown;
  detailData: unknown;
  detailError: string | null;
}

export type TheProtocolRawOffer = TheProtocolOffer | TheProtocolPreviewOffer;
