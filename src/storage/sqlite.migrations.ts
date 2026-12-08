import type { DatabaseSync } from 'node:sqlite';

export interface SqliteMigration {
  readonly version: number;
  up(database: DatabaseSync): void;
}

export const sqliteMigrations: readonly SqliteMigration[] = [
  {
    version: 1,
    up(database) {
      for (const table of ['solidjobs_offers', 'theprotocol_offers', 'justjoin_offers']) {
        database.exec(`
          CREATE TABLE ${table} (
            external_id TEXT PRIMARY KEY CHECK (length(trim(external_id)) > 0),
            payload_json TEXT NOT NULL CHECK (json_valid(payload_json)),
            scraped_at TEXT NOT NULL
          ) STRICT;
        `);
      }
    },
  },
  {
    version: 2,
    up(database) {
      database.exec(`
        ALTER TABLE theprotocol_offers
        ADD COLUMN is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1));
      `);
    },
  },
  {
    version: 3,
    up(database) {
      database.exec(`
        ALTER TABLE justjoin_offers
        ADD COLUMN is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1));
      `);
    },
  },
];

function readSchemaVersion(database: DatabaseSync, latestVersion: number): number {
  const version = database.prepare('PRAGMA user_version').get()?.user_version;
  if (typeof version !== 'number' || !Number.isInteger(version) || version < 0) {
    throw new Error('SQLite returned an invalid schema version.');
  }
  if (version > latestVersion) {
    throw new Error(`SQLite schema version ${version} is newer than supported version ${latestVersion}.`);
  }
  return version;
}

/**
 * Apply pending schema changes and their version updates in one transaction.
 * An up-to-date database requires no changes.
 */
export function migrateSqliteDatabase(database: DatabaseSync): void {
  const latestVersion = sqliteMigrations.at(-1)?.version ?? 0;
  if (readSchemaVersion(database, latestVersion) === latestVersion) {
    return;
  }

  database.exec('BEGIN IMMEDIATE');
  try {
    // Another connection may have migrated while this one waited for the lock.
    let version = readSchemaVersion(database, latestVersion);
    for (const migration of sqliteMigrations) {
      if (migration.version <= version) {
        continue;
      }
      if (migration.version !== version + 1) {
        throw new Error(`Missing SQLite migration for schema version ${version + 1}.`);
      }

      migration.up(database);
      database.exec(`PRAGMA user_version = ${migration.version}`);
      version = migration.version;
    }
    database.exec('COMMIT');
  } catch (error) {
    if (database.isTransaction) {
      database.exec('ROLLBACK');
    }
    throw error;
  }
}
