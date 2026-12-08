import { mkdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { z } from "zod";
import { collect } from "./src/collectors/solidjobs/solidjobs.collector.ts";
import { solidJobsOfferSchema } from "./src/schemas/solidjobs/solidjobs.schema.ts";

const SAMPLE_LIMIT = 5;
const DIVISION = "IT";
const CAMPAIGN = "ai-job-matcher-rafjagcode";
const usage = "Usage: node --experimental-strip-types solidjobs-test.ts";

async function saveSample(): Promise<void> {
  const rawOffers = await collect({
    division: DIVISION,
    campaign: CAMPAIGN,
    limit: SAMPLE_LIMIT,
    maxRequests: 1,
  });
  const result = z.array(solidJobsOfferSchema).safeParse(rawOffers);
  if (!result.success) {
    const path = result.error.issues[0]?.path.join(".") || "root";
    throw new Error(`SOLID.Jobs schema drift at offers.${path}.`);
  }

  const collectedAt = new Date().toISOString();
  const directory = new URL("./data/", import.meta.url);
  const output = new URL(`solidjobs-sample-${collectedAt.replaceAll(":", "-")}.json`, directory);
  await mkdir(directory, { recursive: true });
  await writeFile(output, JSON.stringify({
    source: "solidjobs",
    division: DIVISION,
    collectedAt,
    offers: result.data,
  }, null, 2) + "\n", { encoding: "utf8", flag: "wx" });
  console.log(`Saved ${result.data.length} SOLID.Jobs offers to ${fileURLToPath(output)}`);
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
  console.error(error instanceof Error ? error.message : "The SOLID.Jobs sample failed.");
  process.exitCode = 1;
}
