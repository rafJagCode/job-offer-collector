import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { SOLID_JOBS_DIVISIONS } from "../src/collectors/solidjobs/solidjobs.collector.types.ts";
import { loadCollectorConfig } from "../src/config/collector.config.ts";
import { resolveListingUrl as resolveJustJoinListing } from "../src/scrapers/justjoin/justjoin.scraper.ts";
import { resolveListingUrl as resolveTheProtocolListing } from "../src/scrapers/theprotocol/theprotocol.scraper.ts";

vi.mock("node:fs/promises", () => ({ readFile: vi.fn() }));
vi.mock("playwright", () => ({
  chromium: { launch: () => { throw new Error("Browser launch is blocked in offline tests."); } },
}));

const configFile = vi.mocked(readFile);
const syntheticConfig = {
  solidjobs: {
    enabled: true,
    divisions: ["IT", "Engineering", "IT"],
    filters: { cities: [" Warsaw "], experiences: ["Regular"], searchTerm: [" Synthetic "], minimumSalary: 10_000 },
  },
  justjoin: { enabled: false, urls: [
    "/job-offers/warszawa/?radius=40&experience-levels=junior,mid",
    "https://justjoin.it/job-offers/warszawa?experience-levels=junior%2Cmid&radius=40",
  ] },
  theprotocol: { enabled: true, urls: ["/filtry/node.js;t/", "https://theprotocol.it/filtry/node.js;t"] },
};

beforeEach(() => {
  configFile.mockReset();
  configFile.mockRejectedValue(Object.assign(new Error("Synthetic missing file"), { code: "ENOENT" }));
});

describe("collector config", () => {
  test("validates, canonicalizes, and deduplicates configured scopes", async () => {
    configFile.mockResolvedValueOnce(JSON.stringify(syntheticConfig));

    await expect(loadCollectorConfig("synthetic.config.json")).resolves.toEqual({
      solidjobs: {
        enabled: true,
        divisions: ["IT", "Engineering"],
        filters: { cities: ["Warsaw"], experiences: ["Regular"], searchTerm: ["Synthetic"], minimumSalary: 10_000 },
      },
      justjoin: { enabled: false, urls: ["https://justjoin.it/job-offers/warszawa?experience-levels=junior%2Cmid&radius=40"] },
      theprotocol: { enabled: true, urls: ["https://theprotocol.it/filtry/node.js;t"] },
    });
    expect(configFile).toHaveBeenCalledWith(resolve("synthetic.config.json"), "utf8");
  });

  test("falls back to all sources when the default config is missing", async () => {
    await expect(loadCollectorConfig()).resolves.toEqual({
      solidjobs: { enabled: true, divisions: SOLID_JOBS_DIVISIONS },
      justjoin: { enabled: true, urls: ["https://justjoin.it/job-offers/all-locations"] },
      theprotocol: { enabled: true, urls: ["https://theprotocol.it/praca"] },
    });
    expect(configFile).toHaveBeenCalledWith(resolve("collector.config.json"), "utf8");
  });

  test("rejects a missing config path explicitly provided by --config", async () => {
    const path = "synthetic-missing.config.json";
    await expect(loadCollectorConfig(path)).rejects.toThrow(`Collector config file specified by --config was not found: ${resolve(path)}`);
  });

  test("reports invalid JSON separately from schema errors", async () => {
    configFile.mockResolvedValueOnce("{ invalid JSON");
    await expect(loadCollectorConfig()).rejects.toThrow("contains invalid JSON");
  });

  test.each([
    { source: "solidjobs", input: { enabled: "true", divisions: ["Synthetic division"] }, issue: "solidjobs.enabled" },
    { source: "solidjobs", input: { enabled: true, divisions: ["Synthetic division"] }, issue: "solidjobs.divisions.0" },
    { source: "solidjobs", input: { enabled: true, divisions: ["IT"], filters: { cities: [" "] } }, issue: "solidjobs.filters.cities.0" },
    { source: "justjoin", input: { enabled: true, urls: ["https://example.invalid/job-offers/warszawa"] }, issue: "justjoin.urls.0" },
    { source: "theprotocol", input: { enabled: true, urls: ["/praca?pageNumber=2"] }, issue: "theprotocol.urls.0" },
  ])("rejects invalid config at $issue", async ({ source, input, issue }) => {
    configFile.mockResolvedValueOnce(JSON.stringify({ ...syntheticConfig, [source]: input }));

    await expect(loadCollectorConfig()).rejects.toThrow(new RegExp(`Invalid collector config file[\\s\\S]*${issue.replaceAll(".", "\\.")}:`));
  });
});

describe("listing URL validation", () => {
  test("accepts Just Join IT radius, work mode, contract, and experience filters", () => {
    const url = resolveJustJoinListing(
      "/job-offers/warszawa?radius=40&remote-work-options=hybrid&employment-types=b2b,permanent&experience-levels=junior,mid",
    );

    expect(`${url.origin}${url.pathname}`).toBe("https://justjoin.it/job-offers/warszawa");
    expect(Object.fromEntries(url.searchParams)).toEqual({
      radius: "40",
      "remote-work-options": "hybrid",
      "employment-types": "b2b,permanent",
      "experience-levels": "junior,mid",
    });
  });

  test.each([
    "/filtry/node.js;t",
    "/filtry/next.js;t",
    "/filtry/ruby-on-rails;t",
    "/filtry/c%23;t",
    "/filtry/c++;t",
    "/filtry/node.js;t/senior;p/warszawa;c/remote;rw/b2b;wp",
  ])("accepts and preserves The Protocol filter path %s", (path) => {
    expect(resolveTheProtocolListing(`${path}/`).href).toBe(`https://theprotocol.it${path}`);
  });

  test("rejects pagination in configured listing URLs", () => {
    expect(() => resolveJustJoinListing("/job-offers/warszawa?page=2")).toThrow("leave pagination to the collector");
    expect(() => resolveTheProtocolListing("/filtry/node.js;t?pageNumber=2")).toThrow("leave pagination to the collector");
  });
});
