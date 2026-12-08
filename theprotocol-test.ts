import { mkdir, writeFile } from "node:fs/promises";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";
import { blockPageResources, fetchNextData, openPlaywrightSession, pauseBetweenRequests } from "./src/playwright/index.ts";
import { readTheProtocolPageProps } from "./src/schemas/theprotocol/theprotocol.schema.ts";
import type { TheProtocolOfferPayload } from "./src/schemas/theprotocol/theprotocol.schema.types.ts";
import {
  fetchTheProtocolDetailPayload,
  parseTheProtocolOfferLink,
  TheProtocolDetailUnavailableError,
} from "./src/scrapers/theprotocol/theprotocol.scraper.ts";
import type { TheProtocolOfferLink } from "./src/scrapers/theprotocol/theprotocol.scraper.types.ts";

const listingUrl = new URL("https://theprotocol.it/praca");
const usage = "Usage: node --experimental-strip-types theprotocol-test.ts";
const SAMPLE_LIMIT = 5;
const DETAIL_DELAY_MS = 750;

interface PreviewOffer extends TheProtocolOfferLink {
  listingText: string;
  listingData: TheProtocolOfferPayload | null;
  detailData: TheProtocolOfferPayload | null;
  detailError: string | null;
}

function findListingRecords(
  root: TheProtocolOfferPayload,
  offerIds: ReadonlySet<string>,
): Map<string, TheProtocolOfferPayload | null> {
  const matches = new Map<string, TheProtocolOfferPayload | null>();

  function visit(value: TheProtocolOfferPayload[string]): void {
    if (value === null || typeof value !== "object") {
      return;
    }
    if (!Array.isArray(value)) {
      Object.values(value).forEach(visit);
      return;
    }
    for (const row of value) {
      if (row === null || typeof row !== "object" || Array.isArray(row)) {
        visit(row);
        continue;
      }
      const rowIds = new Set<string>();
      for (const field of Object.values(row)) {
        if (typeof field !== "string") {
          continue;
        }
        const id = field.includes(",oferta,")
          ? parseTheProtocolOfferLink(field)?.externalId
          : field.toLowerCase();
        if (id && offerIds.has(id)) {
          rowIds.add(id);
        }
      }
      for (const id of rowIds) {
        // A matched row must refer to exactly one sampled offer and be unique in the payload.
        matches.set(id, rowIds.size === 1 && !matches.has(id) ? row : null);
      }
      visit(row);
    }
  }

  visit(root);
  return matches;
}

async function previewListing(): Promise<void> {
  const session = await openPlaywrightSession({ headless: false, javaScriptEnabled: false, locale: "pl-PL" });
  const { page } = session;
  try {
    await blockPageResources(page);
    console.log(`Opening ${listingUrl.href} in Chrome…`);
    const payload = await fetchNextData(page, listingUrl);
    const pageProps = readTheProtocolPageProps(payload, "listing preview");
    console.log(`Loaded ${await page.title()}`);
    console.log("__NEXT_DATA__ pageProps keys:", Object.keys(pageProps));

    const offersById = new Map<string, TheProtocolOfferLink & { listingText: string }>();
    for (const link of await page.locator('a[href*=",oferta,"]').all()) {
      const href = await link.getAttribute("href");
      const offer = href ? parseTheProtocolOfferLink(href) : null;
      if (offer && !offersById.has(offer.externalId)) {
        const listingText = (await link.textContent() ?? "").replace(/\s+/g, " ").trim();
        offersById.set(offer.externalId, { ...offer, listingText });
      }
      if (offersById.size === SAMPLE_LIMIT) {
        break;
      }
    }
    if (offersById.size === 0) {
      throw new Error("The listing page did not contain links matching the expected The Protocol offer URLs.");
    }

    const records = findListingRecords(pageProps, new Set(offersById.keys()));
    const offers: PreviewOffer[] = [...offersById.values()].map((offer) => ({
      ...offer,
      listingData: records.get(offer.externalId) ?? null,
      detailData: null,
      detailError: null,
    }));
    let stopError: Error | undefined;
    for (const [index, offer] of offers.entries()) {
      await pauseBetweenRequests(DETAIL_DELAY_MS);
      console.log(`Opening offer detail ${index + 1} of ${offers.length}…`);
      try {
        const detailPayload = await fetchTheProtocolDetailPayload(page, offer);
        const detailData = readTheProtocolPageProps(detailPayload, "detail preview");
        if (Object.keys(detailData).length === 0) {
          throw new Error("The Protocol schema drift: detail pageProps is empty.");
        }
        offer.detailData = detailData;
      } catch (error) {
        const failure = error instanceof Error ? error : new Error("The Protocol detail preview failed.");
        offer.detailError = failure.message;
        if (!(error instanceof TheProtocolDetailUnavailableError)) {
          stopError = failure;
          break;
        }
        console.warn(`Offer detail ${index + 1}: ${failure.message}`);
      }
    }

    const collectedAt = new Date().toISOString();
    const directory = new URL("./data/", import.meta.url);
    const output = new URL(`theprotocol-sample-${collectedAt.replaceAll(":", "-")}.json`, directory);
    await mkdir(directory, { recursive: true });
    await writeFile(output, JSON.stringify({ listingUrl: listingUrl.href, collectedAt, offers }, null, 2) + "\n", {
      encoding: "utf8",
      flag: "wx",
    });
    const detailCount = offers.filter(({ detailData }) => detailData !== null).length;
    console.log(`Saved ${offers.length} offers with ${detailCount} detail payloads to ${fileURLToPath(output)}`);
    if (stopError) {
      throw stopError;
    }
    if (detailCount !== offers.length) {
      process.exitCode = 1;
    }

    if (process.stdin.isTTY && !page.isClosed()) {
      const input = createInterface({ input: process.stdin, output: process.stdout });
      await new Promise<void>((resolve) => {
        const closePrompt = () => input.close();
        page.once("close", closePrompt);
        input.once("line", closePrompt);
        input.once("close", () => {
          page.off("close", closePrompt);
          resolve();
        });
        input.setPrompt("Press Enter or close Chrome to finish. ");
        input.prompt();
      });
    }
  } finally {
    await session.close();
  }
}

const args = process.argv.slice(2);
try {
  if (args.length === 0) {
    await previewListing();
  } else if (args.length === 1 && args[0] === "--help") {
    console.log(usage);
  } else {
    throw new Error(usage);
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : "The Protocol preview failed.");
  process.exitCode = 1;
}
