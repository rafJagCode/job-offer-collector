import { mkdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import type { JustJoinCollectionPage, JustJoinJobPosting } from "./src/schemas/justjoin/justjoin.schema.types.ts";
import { JustJoinDetailUnavailableError, openJustJoinScraper } from "./src/scrapers/justjoin/justjoin.scraper.ts";
import type { JustJoinOfferLink } from "./src/scrapers/justjoin/justjoin.scraper.types.ts";

const LISTING_URL = "https://justjoin.it/job-offers/all-locations";
const SAMPLE_LIMIT = 5;
const usage = "Usage: node --experimental-strip-types justjoin-test.ts";

interface PreviewOffer extends JustJoinOfferLink {
  listingData: JustJoinCollectionPage["mainEntity"]["itemListElement"][number] | null;
  detailData: JustJoinJobPosting | null;
  detailError: string | null;
}

async function saveSample(): Promise<void> {
  const scraper = await openJustJoinScraper(LISTING_URL, { browser: { headless: false } });
  try {
    console.log(`Opening ${LISTING_URL} in Chrome…`);
    const listing = await scraper.fetchListing(1);
    if (!listing || listing.offers.length === 0) {
      throw new Error("The Just Join IT listing did not return any offers.");
    }

    const offers = new Map<string, PreviewOffer>();
    for (const [index, offer] of listing.offers.entries()) {
      if (offers.has(offer.externalId)) {
        continue;
      }
      offers.set(offer.externalId, {
        ...offer,
        listingData: listing.payload.mainEntity.itemListElement[index] ?? null,
        detailData: null,
        detailError: null,
      });
      if (offers.size === SAMPLE_LIMIT) {
        break;
      }
    }

    let stopError: Error | undefined;
    for (const offer of offers.values()) {
      console.log(`Opening offer detail for ${offer.externalId}…`);
      try {
        offer.detailData = await scraper.fetchDetail(offer);
      } catch (error) {
        const failure = error instanceof Error ? error : new Error("The Just Join IT detail preview failed.");
        offer.detailError = failure.message;
        if (!(error instanceof JustJoinDetailUnavailableError)) {
          stopError = failure;
          break;
        }
        console.warn(failure.message);
      }
    }

    const samples = [...offers.values()];
    const collectedAt = new Date().toISOString();
    const directory = new URL("./data/", import.meta.url);
    const output = new URL(`justjoin-sample-${collectedAt.replaceAll(":", "-")}.json`, directory);
    await mkdir(directory, { recursive: true });
    await writeFile(output, JSON.stringify({ listingUrl: LISTING_URL, collectedAt, offers: samples }, null, 2) + "\n", {
      encoding: "utf8",
      flag: "wx",
    });

    const detailCount = samples.filter(({ detailData }) => detailData !== null).length;
    console.log(`Saved ${samples.length} offers with ${detailCount} detail payloads to ${fileURLToPath(output)}`);
    if (stopError) {
      throw stopError;
    }
    if (detailCount < SAMPLE_LIMIT) {
      process.exitCode = 1;
    }
  } finally {
    await scraper.close();
  }
}

const args = process.argv.slice(2);
try {
  if (args.length === 0) {
    await saveSample();
  } else if (args.length === 1 && args[0] === "--help") {
    console.log(usage);
  } else {
    throw new Error(usage);
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : "The Just Join IT sample failed.");
  process.exitCode = 1;
}
