import type { DatabaseSync } from "node:sqlite";

/** Create the raw tables only when a collector still using them starts. */
export function createLegacyOfferTables(database: DatabaseSync): void {
  for (const table of ["solidjobs_offers", "theprotocol_offers", "justjoin_offers"]) {
    const activeColumn = table === "solidjobs_offers"
      ? ""
      : ", is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1))";
    database.exec(`
      CREATE TABLE IF NOT EXISTS ${table} (
        external_id TEXT PRIMARY KEY CHECK (length(trim(external_id)) > 0),
        payload_json TEXT NOT NULL CHECK (json_valid(payload_json)),
        scraped_at TEXT NOT NULL
        ${activeColumn}
      ) STRICT;
    `);
  }
}

/** Bring the old raw tables up to their last schema before adding unified storage. */
export function upgradeLegacyOfferTables(database: DatabaseSync, version: number): void {
  if (version === 1) {
    database.exec(`
      ALTER TABLE theprotocol_offers
      ADD COLUMN is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1));
    `);
  }
  if (version < 3) {
    database.exec(`
      ALTER TABLE justjoin_offers
      ADD COLUMN is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1));
    `);
  }
}
