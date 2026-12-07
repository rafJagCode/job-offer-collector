import { execFileSync } from "node:child_process";
import { expect, test } from "vitest";

test("Git ignores raw, normalized, and exported offers", () => {
  const paths = [
    "data/runs/example/solidjobs/raw/page.json",
    "data/runs/example/solidjobs/normalized/offer.json",
    "data/runs/example/solidjobs/export/job-import.json"
  ];

  const ignored = execFileSync("git", ["check-ignore", "--no-index", "--", ...paths], {
    encoding: "utf8"
  });
  expect(ignored.trimEnd().split(/\r?\n/)).toEqual(paths);
});
