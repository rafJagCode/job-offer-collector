import { readFile } from "node:fs/promises";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { CollectionRepository } from "../src/collectors/collector.types.ts";
import { justJoinCollectionPageSchema } from "../src/schemas/justjoin/justjoin.schema.ts";
import { openJustJoinScraper } from "../src/scrapers/justjoin/justjoin.scraper.ts";
import type { JustJoinScraper } from "../src/scrapers/justjoin/justjoin.scraper.types.ts";
import { openTheProtocolScraper } from "../src/scrapers/theprotocol/theprotocol.scraper.ts";
import type { TheProtocolScraper } from "../src/scrapers/theprotocol/theprotocol.scraper.types.ts";
import { syntheticJustJoinOffer, syntheticSolidJobsOffer, syntheticTheProtocolOffer } from "./fixtures/synthetic-offers.ts";

vi.mock("node:fs/promises", () => ({ readFile: vi.fn() }));
vi.mock("node:timers/promises", () => ({ setTimeout: vi.fn(() => Promise.resolve()) }));
vi.mock("playwright", () => ({
  chromium: { launch: () => { throw new Error("Browser launch is blocked in offline tests."); } },
}));

vi.mock(import("../src/scrapers/justjoin/justjoin.scraper.ts"), async (original) => ({
  ...await original(), openJustJoinScraper: vi.fn<typeof openJustJoinScraper>(),
}));
vi.mock(import("../src/scrapers/theprotocol/theprotocol.scraper.ts"), async (original) => ({
  ...await original(), openTheProtocolScraper: vi.fn<typeof openTheProtocolScraper>(),
}));
vi.mock("../src/storage/index.ts", () => ({
  createSupabaseClient: vi.fn(),
  OfferRepository: class {
    findActiveExternalIds = repository.findActiveExternalIds;
    upsertMany = repository.upsertMany;
    markMissingAsInactive = repository.markMissingAsInactive;
  },
}));

const repository = {
  findActiveExternalIds: vi.fn<CollectionRepository["findActiveExternalIds"]>(),
  upsertMany: vi.fn<CollectionRepository["upsertMany"]>(),
  markMissingAsInactive: vi.fn<CollectionRepository["markMissingAsInactive"]>(),
};
const fetchOffers = vi.fn<typeof fetch>();
const justJoinScraper = {
  hasListingFilters: true,
  fetchListing: vi.fn<JustJoinScraper["fetchListing"]>(),
  fetchDetail: vi.fn<JustJoinScraper["fetchDetail"]>(),
  close: vi.fn<JustJoinScraper["close"]>(),
};
const protocolScraper = {
  hasListingFilters: true,
  fetchListing: vi.fn<TheProtocolScraper["fetchListing"]>(),
  fetchDetail: vi.fn<TheProtocolScraper["fetchDetail"]>(),
  close: vi.fn<TheProtocolScraper["close"]>(),
};

const justJoinUrls = ["https://justjoin.it/job-offers/warszawa", "https://justjoin.it/job-offers/krakow"];
const protocolUrls = ["https://theprotocol.it/filtry/node.js;t", "https://theprotocol.it/filtry/next.js;t"];
const syntheticConfig = {
  solidjobs: { enabled: true, divisions: ["IT", "Engineering"], filters: { searchTerm: ["synthetic"] } },
  justjoin: { enabled: true, urls: justJoinUrls },
  theprotocol: { enabled: true, urls: protocolUrls },
};

const solidJobsIds = ["synthetic-solidjobs-shared", "synthetic-solidjobs-second"];
const justJoinLinks = ["synthetic-justjoin-shared", "synthetic-justjoin-second"].map((externalId) => ({
  externalId, url: `https://justjoin.example.invalid/job-offer/${externalId}`,
}));
const protocolLinks = [1, 2].map((suffix) => {
  const externalId = `00000000-0000-4000-8000-00000000000${suffix}`;
  return { externalId, url: `https://theprotocol.example.invalid/synthetic-role,oferta,${externalId}` };
});

function solidJobsPage(jobs: unknown[], pageIndex = 0): Response {
  return Response.json({ pageIndex, pageSize: 30, totalCount: jobs.length, totalPages: 1, jobs });
}

function solidJobsJobs(url: URL, division: "IT" | "Engineering") {
  expect(url.pathname).toBe(`/public-api/offers/${division}`);
  expect(url.searchParams.get("campaign")).toBe("synthetic-campaign");
  expect(url.searchParams.get("search.searchTerm")).toBe("synthetic");
  const ids = division === "IT" ? solidJobsIds.slice(0, 1) : solidJobsIds;
  return ids.map((jobOfferKey) => syntheticSolidJobsOffer({ jobOfferKey, division }));
}

function justJoinPage(page: number, url?: string, issues: string[] = []) {
  const offers = page > 1 ? [] : url === justJoinUrls[0] ? justJoinLinks.slice(0, 1) : justJoinLinks;
  return {
    offers,
    issues,
    payload: justJoinCollectionPageSchema.parse({
      "@type": "CollectionPage",
      mainEntity: {
        "@type": "ItemList",
        itemListElement: offers.map(({ url }) => ({ "@type": "ListItem", url })),
      },
    }),
  };
}

async function rejectJustJoinListingWith404(): Promise<never> {
  // Use the error class from the module graph loaded after runCli resets it.
  const { PlaywrightNavigationError } = await import("../src/playwright/index.ts");
  throw new PlaywrightNavigationError("http-error", "Unexpected HTTP status: 404.", 404);
}

async function runCli(...flags: string[]): Promise<number | string> {
  const { argv, exitCode } = process;
  process.argv = [process.execPath, "src/index.ts", "--config=synthetic.config.json", "--campaign=synthetic-campaign", ...flags];
  process.exitCode = undefined;
  vi.resetModules();
  try {
    await import("../src/index.ts");
    return process.exitCode ?? 0;
  } finally {
    process.argv = argv;
    process.exitCode = exitCode;
  }
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.spyOn(console, "log").mockImplementation(() => undefined);
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  vi.stubGlobal("fetch", fetchOffers);

  vi.mocked(readFile).mockResolvedValue(JSON.stringify(syntheticConfig));
  repository.findActiveExternalIds.mockResolvedValue([]);
  repository.upsertMany.mockImplementation((offers) => Promise.resolve(offers.length));
  repository.markMissingAsInactive.mockResolvedValue(1);
  fetchOffers.mockImplementation((url) => {
    if (!(url instanceof URL)) {
      throw new Error("Expected a URL for synthetic HTTP fetch.");
    }
    const division = url.pathname.endsWith("/IT") ? "IT" : "Engineering";
    return Promise.resolve(solidJobsPage(solidJobsJobs(url, division)));
  });

  vi.mocked(openJustJoinScraper).mockResolvedValue(justJoinScraper);
  justJoinScraper.fetchListing.mockImplementation((page, url) => Promise.resolve(justJoinPage(page, url)));
  justJoinScraper.fetchDetail.mockResolvedValue(syntheticJustJoinOffer().payload);
  justJoinScraper.close.mockResolvedValue(undefined);

  vi.mocked(openTheProtocolScraper).mockResolvedValue(protocolScraper);
  protocolScraper.fetchListing.mockImplementation((pageNumber, url) => Promise.resolve({
    pageNumber, totalPages: 1, offers: url === protocolUrls[0] ? protocolLinks.slice(0, 1) : protocolLinks, issues: [],
  }));
  protocolScraper.fetchDetail.mockResolvedValue(syntheticTheProtocolOffer().payload);
  protocolScraper.close.mockResolvedValue(undefined);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

test("the CLI deduplicates offers and reconciles each source once after its entire configured scope", async () => {
  expect(await runCli()).toBe(0);

  expect(fetchOffers.mock.calls.map(([url]) => url instanceof URL && url.pathname))
    .toEqual(["/public-api/offers/IT", "/public-api/offers/Engineering"]);
  expect(justJoinScraper.fetchListing.mock.calls).toEqual(justJoinUrls.flatMap((url) => [[1, url], [2, url], [2, url]]));
  expect(protocolScraper.fetchListing.mock.calls).toEqual(protocolUrls.map((url) => [1, url]));
  expect(justJoinScraper.fetchDetail.mock.calls).toEqual(justJoinLinks.map((link) => [link]));
  expect(protocolScraper.fetchDetail.mock.calls).toEqual(protocolLinks.map((link) => [link]));

  const expectedIds = [solidJobsIds, justJoinLinks.map(({ externalId }) => externalId), protocolLinks.map(({ externalId }) => externalId)];
  expect(repository.upsertMany.mock.calls.flatMap(([offers]) => offers.map(({ externalId }) => externalId)))
    .toEqual(expectedIds.flat());
  expect(repository.markMissingAsInactive.mock.calls).toEqual([
    ["solidjobs", expectedIds[0]], ["justjoin", expectedIds[1]], ["theprotocol", expectedIds[2]],
  ]);
  const [solidJobsMark, justJoinMark, protocolMark] = repository.markMissingAsInactive.mock.invocationCallOrder;
  expect(solidJobsMark).toBeGreaterThan(Math.max(...fetchOffers.mock.invocationCallOrder));
  expect(justJoinMark).toBeGreaterThan(Math.max(...justJoinScraper.fetchListing.mock.invocationCallOrder));
  expect(protocolMark).toBeGreaterThan(Math.max(...protocolScraper.fetchListing.mock.invocationCallOrder));
  expect(justJoinScraper.close).toHaveBeenCalledTimes(1);
  expect(protocolScraper.close).toHaveBeenCalledTimes(1);
  expect(justJoinMark).toBeGreaterThan(Math.max(...justJoinScraper.close.mock.invocationCallOrder));
  expect(protocolMark).toBeGreaterThan(Math.max(...protocolScraper.close.mock.invocationCallOrder));
});

test("Just Join IT ends pagination on a later listing 404 and reconciles across all configured URLs", async () => {
  const [firstUrl, secondUrl] = justJoinUrls;
  justJoinScraper.fetchListing.mockImplementation((page, url) => {
    if (page === 2 && url === firstUrl) {
      return rejectJustJoinListingWith404();
    }
    return Promise.resolve(justJoinPage(page, url));
  });

  expect(await runCli("--source=justjoin")).toBe(0);

  expect(justJoinScraper.fetchListing.mock.calls).toEqual([
    [1, firstUrl], [2, firstUrl], [1, secondUrl], [2, secondUrl], [2, secondUrl],
  ]);
  expect(repository.markMissingAsInactive).toHaveBeenCalledExactlyOnceWith(
    "justjoin", justJoinLinks.map(({ externalId }) => externalId),
  );
});

test("Just Join IT fails on a first-page listing 404", async () => {
  justJoinScraper.fetchListing.mockImplementationOnce(rejectJustJoinListingWith404);

  expect(await runCli("--source=justjoin")).toBe(1);

  expect(justJoinScraper.fetchListing).toHaveBeenCalledExactlyOnceWith(1, justJoinUrls[0]);
  expect(console.warn).toHaveBeenCalledWith("[justjoin] Unexpected HTTP status: 404.");
  expect(repository.markMissingAsInactive).not.toHaveBeenCalled();
});

test.each(["--limit=10", "--max-requests=30"])("the CLI skips reconciliation with %s even when every scope completes", async (flag) => {
  expect(await runCli(flag)).toBe(0);

  expect(fetchOffers).toHaveBeenCalledTimes(2);
  expect(justJoinScraper.fetchListing).toHaveBeenLastCalledWith(2, justJoinUrls[1]);
  expect(protocolScraper.fetchListing).toHaveBeenLastCalledWith(1, protocolUrls[1]);
  expect(repository.markMissingAsInactive).not.toHaveBeenCalled();
});

test.each([
  { flag: "--limit=1", exitCode: 0 },
  { flag: "--max-requests=1", exitCode: 1 },
])("the CLI skips reconciliation when $flag stops collection early", async ({ flag, exitCode }) => {
  expect(await runCli(flag)).toBe(exitCode);

  expect(fetchOffers).toHaveBeenCalledTimes(1);
  expect(justJoinScraper.fetchListing).toHaveBeenCalledExactlyOnceWith(1, justJoinUrls[0]);
  expect(protocolScraper.fetchListing).toHaveBeenCalledExactlyOnceWith(1, protocolUrls[0]);
  expect(repository.markMissingAsInactive).not.toHaveBeenCalled();
});

test("the CLI skips reconciliation if a later division or listing fails to complete", async () => {
  fetchOffers.mockImplementation((url) => {
    if (!(url instanceof URL)) {
      throw new Error("Expected a URL for synthetic HTTP fetch.");
    }
    return Promise.resolve(url.pathname.endsWith("/IT")
      ? solidJobsPage(solidJobsJobs(url, "IT"))
      : solidJobsPage(solidJobsJobs(url, "Engineering"), 1));
  });
  justJoinScraper.fetchListing.mockImplementation((page, url) => Promise.resolve(url === justJoinUrls[1] ? null : justJoinPage(page, url)));
  protocolScraper.fetchListing.mockImplementation((pageNumber, url) => Promise.resolve({
    pageNumber: url === protocolUrls[1] ? 2 : pageNumber,
    totalPages: 1,
    offers: protocolLinks.slice(0, 1),
    issues: [],
  }));

  expect(await runCli()).toBe(1);

  expect(fetchOffers).toHaveBeenCalledTimes(4);
  expect(justJoinScraper.fetchListing).toHaveBeenLastCalledWith(1, justJoinUrls[1]);
  expect(protocolScraper.fetchListing).toHaveBeenLastCalledWith(1, protocolUrls[1]);
  expect(repository.upsertMany).toHaveBeenCalledTimes(3);
  expect(repository.markMissingAsInactive).not.toHaveBeenCalled();
});

test("the CLI skips reconciliation when a source has offer errors despite reaching the end of its listings", async () => {
  fetchOffers.mockImplementation((url) => {
    if (!(url instanceof URL)) {
      throw new Error("Expected a URL for synthetic HTTP fetch.");
    }
    return Promise.resolve(url.pathname.endsWith("/IT") ? solidJobsPage(solidJobsJobs(url, "IT")) : solidJobsPage([
      ...solidJobsJobs(url, "Engineering"), { jobOfferKey: "synthetic-invalid" },
    ]));
  });
  justJoinScraper.fetchListing.mockImplementation((page, url) => Promise.resolve(
    justJoinPage(page, url, page === 1 && url === justJoinUrls[1] ? ["Synthetic listing issue"] : []),
  ));
  protocolScraper.fetchDetail.mockResolvedValueOnce(syntheticTheProtocolOffer().payload)
    .mockRejectedValueOnce(new Error("Synthetic detail failure"));

  expect(await runCli()).toBe(1);

  expect(fetchOffers).toHaveBeenCalledTimes(2);
  expect(justJoinScraper.fetchListing).toHaveBeenLastCalledWith(2, justJoinUrls[1]);
  expect(protocolScraper.fetchListing).toHaveBeenLastCalledWith(1, protocolUrls[1]);
  expect(repository.upsertMany.mock.calls.flatMap(([offers]) => offers.map(({ source }) => source)))
    .toEqual(["solidjobs", "solidjobs", "justjoin", "justjoin", "theprotocol"]);
  expect(repository.markMissingAsInactive).not.toHaveBeenCalled();
});

test("the CLI skips reconciliation for browser sources whose sessions fail to close", async () => {
  justJoinScraper.close.mockRejectedValueOnce(new Error("Synthetic Just Join IT close failure"));
  protocolScraper.close.mockRejectedValueOnce(new Error("Synthetic The Protocol close failure"));

  expect(await runCli()).toBe(1);

  expect(justJoinScraper.close).toHaveBeenCalledTimes(1);
  expect(protocolScraper.close).toHaveBeenCalledTimes(1);
  expect(repository.markMissingAsInactive).toHaveBeenCalledExactlyOnceWith("solidjobs", solidJobsIds);
});
