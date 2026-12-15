import { describe, expect, test, vi } from "vitest";
import { normalize as normalizeJustJoin } from "../src/normalizers/justjoin/justjoin.normalizer.ts";
import { normalize as normalizeSolidJobs } from "../src/normalizers/solidjobs/solidjobs.normalizer.ts";
import { normalize as normalizeTheProtocol } from "../src/normalizers/theprotocol/theprotocol.normalizer.ts";
import {
  syntheticJustJoinOffer,
  syntheticSolidJobsOffer,
  syntheticTheProtocolOffer,
  syntheticTimestamp,
} from "./fixtures/synthetic-offers.ts";

const options = { scrapedAt: syntheticTimestamp };
const noSalary = { salaries: [], salaryMonthlyMin: null, salaryMonthlyMax: null, salaryCurrency: null };

describe("SOLID.Jobs normalization", () => {
  test("keeps both contracts and preserves unknown tax bases", () => {
    const offer = normalizeSolidJobs(syntheticSolidJobsOffer({
      salary: { from: 100, to: 150, currency: "PLN", period: "Hour", employmentType: "b2b" },
      secondarySalary: { from: 10_000, to: 13_000, currency: "PLN", period: "Month", employmentType: "uop" },
    }), options);

    expect(offer.employmentTypes).toEqual(["B2B", "EMPLOYMENT"]);
    expect(offer.salaries).toEqual([
      { min: 100, max: 150, currency: "PLN", period: "HOUR", employmentType: "B2B", taxType: "UNKNOWN" },
      { min: 10_000, max: 13_000, currency: "PLN", period: "MONTH", employmentType: "EMPLOYMENT", taxType: "UNKNOWN" },
    ]);
  });

  test("distinguishes NiceToHave from proficiency-only skills", () => {
    const offer = normalizeSolidJobs(syntheticSolidJobsOffer({
      skills: [{ name: "Synthetic skill A", level: "NiceToHave" }, { name: "Synthetic skill B", level: "Advanced" }],
    }), options);

    expect(offer.skills).toEqual([
      { name: "Synthetic skill A", requirement: "nice_to_have", level: "NiceToHave" },
      { name: "Synthetic skill B", requirement: "unknown", level: "Advanced" },
    ]);
  });

  test("preserves boundless contracts with no salary entries or monthly fallback", () => {
    const offer = normalizeSolidJobs(syntheticSolidJobsOffer({
      salary: { from: null, to: null, employmentType: "b2b" },
      secondarySalary: { employmentType: "uop" },
    }), options);

    expect(offer.employmentTypes).toEqual(["B2B", "EMPLOYMENT"]);
    expect(offer).toMatchObject(noSalary);
  });

  test.each(["", "not a URL"])("normalizes logo %j to null", (companyLogoUrl) => {
    expect(normalizeSolidJobs(syntheticSolidJobsOffer({ companyLogoUrl }), options).companyLogoUrl).toBeNull();
  });
});

describe("Just Join IT normalization", () => {
  test.each(["FULL_TIME", "PART_TIME"])("leaves %s without an employment contract", (employmentType) => {
    const offer = normalizeJustJoin(syntheticJustJoinOffer({ employmentType }), options);
    expect(offer.employmentTypes).toEqual([]);
  });

  test("maps an explicit contractor label to B2B", () => {
    const offer = normalizeJustJoin(syntheticJustJoinOffer({ employmentType: ["FULL_TIME", "CONTRACTOR"] }), options);
    expect(offer.employmentTypes).toEqual(["B2B"]);
  });

  test("maps TELECOMMUTE to remote and leaves absent or unrecognized work modes unknown", () => {
    const remote = syntheticJustJoinOffer({ jobLocationType: "TELECOMMUTE" });
    const unspecified = syntheticJustJoinOffer();
    const unrecognized = syntheticJustJoinOffer({ jobLocationType: "OTHER" });

    expect(normalizeJustJoin(remote, options).workMode).toBe("remote");
    expect(normalizeJustJoin(unspecified, options).workMode).toBe("unknown");
    expect(normalizeJustJoin(unrecognized, options).workMode).toBe("unknown");
  });

  test("uses empty salaries and null monthly fallbacks when salary is absent", () => {
    const offer = normalizeJustJoin(syntheticJustJoinOffer(), options);
    expect(offer).toMatchObject(noSalary);
  });

  test("keeps the offer and warns when the salary period is unsupported", () => {
    const fixture = syntheticJustJoinOffer({
      baseSalary: { currency: "PLN", value: { minValue: 1_000, maxValue: 2_000, unitText: "WEEK" } },
    });
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);

    try {
      const offer = normalizeJustJoin(fixture, options);

      expect(offer).toMatchObject({ externalId: fixture.externalId, ...noSalary });
      expect(warn).toHaveBeenCalledExactlyOnceWith(
        `[justjoin] Omitted salary for ${fixture.externalId} because unitText "WEEK" is unsupported.`,
      );
    } finally {
      warn.mockRestore();
    }
  });

  test.each([
    ["HOUR", "HOUR"],
    ["hours", "HOUR"],
    ["Hourly", "HOUR"],
    ["DAY", "DAY"],
    ["days", "DAY"],
    ["Daily", "DAY"],
    ["MONTH", "MONTH"],
    ["months", "MONTH"],
    ["MONTHLY", "MONTH"],
    ["YEAR", "YEAR"],
    ["years", "YEAR"],
    ["Yearly", "YEAR"],
  ])("maps salary unitText %s to %s", (unitText, period) => {
    const offer = normalizeJustJoin(syntheticJustJoinOffer({
      baseSalary: { currency: "PLN", value: { minValue: 1_000, maxValue: 2_000, unitText } },
    }), options);

    expect(offer.salaries).toEqual([
      { min: 1_000, max: 2_000, currency: "PLN", period, employmentType: null, taxType: "UNKNOWN" },
    ]);
  });

  test.each(["", "not a URL"])("normalizes logo %j to null", (logo) => {
    const offer = syntheticJustJoinOffer({ hiringOrganization: { name: "Synthetic Company", logo } });
    expect(normalizeJustJoin(offer, options).companyLogoUrl).toBeNull();
  });
});

describe("The Protocol normalization", () => {
  test.each([
    { kindCode: "net (+ vat)", longForm: "hourly", id: 1, taxType: "NET", period: "HOUR", multiplier: 168 },
    { kindCode: "net", longForm: "monthly", id: 0, taxType: "NET", period: "MONTH", multiplier: 1 },
    { kindCode: "gross", longForm: "monthly", id: 0, taxType: "GROSS", period: "MONTH", multiplier: 1 },
  ])("maps $kindCode with a $longForm period and scales the fallback", ({ kindCode, longForm, id, taxType, period, multiplier }) => {
    const fixture = syntheticTheProtocolOffer();
    const offer = normalizeTheProtocol(syntheticTheProtocolOffer({
      attributes: {
        ...fixture.payload.attributes,
        employment: {
          typesOfContracts: [{
            name: "B2B",
            salary: { from: 100, to: 150, currencyCode: "PLN", timeUnitId: id, timeUnit: { id, longForm }, kindCode },
          }],
        },
      },
    }), options);

    expect(offer.salaries).toEqual([{ min: 100, max: 150, currency: "PLN", period, employmentType: "B2B", taxType }]);
    expect(offer).toMatchObject({
      salaryMonthlyMin: 100 * multiplier,
      salaryMonthlyMax: 150 * multiplier,
      salaryCurrency: "PLN",
    });
  });

  test("maps expected and optional technologies to their explicit requirements", () => {
    const offer = normalizeTheProtocol(syntheticTheProtocolOffer({
      technologies: { expected: [{ name: "Synthetic technology A" }], optional: ["Synthetic technology B"] },
    }), options);

    expect(offer.skills).toEqual([
      { name: "Synthetic technology A", requirement: "required", level: null },
      { name: "Synthetic technology B", requirement: "nice_to_have", level: null },
    ]);
  });

  test.each(["", "not a URL"])("normalizes logo %j to null", (uri) => {
    expect(normalizeTheProtocol(syntheticTheProtocolOffer({ logo: { uri } }), options).companyLogoUrl).toBeNull();
  });
});
