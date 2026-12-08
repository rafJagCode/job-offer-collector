import type { DatabaseSync } from "node:sqlite";
import { upgradeLegacyOfferTables } from "../sqlite.migrations.ts";

const unifiedSchemaVersion = 1;
const legacyUpgradeVersion = 4;

const createOffersSchema = `
  CREATE TABLE offers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    external_id TEXT NOT NULL,
    source TEXT NOT NULL,
    url TEXT NOT NULL,
    title TEXT NOT NULL,
    company TEXT NOT NULL,
    company_logo_url TEXT,
    description TEXT NOT NULL,
    locations TEXT NOT NULL DEFAULT '[]',
    work_mode TEXT NOT NULL,
    categories TEXT NOT NULL DEFAULT '[]',
    experience_levels TEXT NOT NULL DEFAULT '[]',
    employment_types TEXT NOT NULL DEFAULT '[]',
    salaries TEXT NOT NULL DEFAULT '[]',
    salary_monthly_min REAL,
    salary_monthly_max REAL,
    salary_currency TEXT,
    skills TEXT NOT NULL DEFAULT '[]',
    languages TEXT NOT NULL DEFAULT '[]',
    benefits TEXT NOT NULL DEFAULT '[]',
    is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
    published_at TEXT,
    expires_at TEXT,
    updated_at TEXT,
    scraped_at TEXT NOT NULL,
    db_created_at TEXT NOT NULL,
    db_updated_at TEXT NOT NULL,
    UNIQUE (source, external_id)
  ) STRICT;

  CREATE INDEX offers_source_is_active_idx ON offers (source, is_active);
  CREATE INDEX offers_work_mode_idx ON offers (work_mode);
  CREATE INDEX offers_salary_monthly_max_idx ON offers (salary_monthly_max);
  CREATE INDEX offers_scraped_at_idx ON offers (scraped_at);
`;

function readSchemaVersion(database: DatabaseSync): number {
  const version = database.prepare("PRAGMA user_version").get()?.user_version;
  if (typeof version !== "number" || !Number.isInteger(version) || version < 0) {
    throw new Error("SQLite returned an invalid schema version.");
  }
  if (version > legacyUpgradeVersion) {
    throw new Error(`SQLite schema version ${version} is newer than supported version ${legacyUpgradeVersion}.`);
  }
  return version;
}

function hasTable(database: DatabaseSync, name: string): boolean {
  return database.prepare("SELECT 1 FROM sqlite_schema WHERE type = 'table' AND name = ?").get(name) !== undefined;
}

function schemaIsCurrent(database: DatabaseSync, version: number): boolean {
  return (version === unifiedSchemaVersion || version === legacyUpgradeVersion) && hasTable(database, "offers");
}

export function migrateSqliteDatabase(database: DatabaseSync): void {
  if (schemaIsCurrent(database, readSchemaVersion(database))) {
    return;
  }

  database.exec("BEGIN IMMEDIATE");
  try {
    // Recheck after acquiring the write lock in case another connection migrated first.
    const version = readSchemaVersion(database);
    if (!schemaIsCurrent(database, version)) {
      if (version === 0) {
        database.exec(createOffersSchema);
        database.exec(`PRAGMA user_version = ${unifiedSchemaVersion}`);
      } else if (version < legacyUpgradeVersion && hasTable(database, "theprotocol_offers")) {
        upgradeLegacyOfferTables(database, version);
        database.exec(createOffersSchema);
        database.exec(`PRAGMA user_version = ${legacyUpgradeVersion}`);
      } else {
        throw new Error(`SQLite schema version ${version} does not match the expected offers tables.`);
      }
    }
    database.exec("COMMIT");
  } catch (error) {
    if (database.isTransaction) {
      database.exec("ROLLBACK");
    }
    throw error;
  }
}
