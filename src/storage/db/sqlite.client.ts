import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import type { SqliteClientOptions } from "../storage.types.js";
import { migrateSqliteDatabase } from "./sqlite.migrations.ts";

export function createDatabase(options: SqliteClientOptions = {}): DatabaseSync {
  const { dbPath = "data/offers.db", busyTimeoutMs = 5_000, enableWal = true } = options;
  if (!Number.isInteger(busyTimeoutMs) || busyTimeoutMs < 0 || busyTimeoutMs > 2_147_483_647) {
    throw new RangeError("SQLite busy timeout must be a nonnegative 32-bit integer.");
  }

  const inMemory = dbPath === ":memory:";
  const path = inMemory ? dbPath : resolve(dbPath);
  if (!inMemory) {
    mkdirSync(dirname(path), { recursive: true });
  }

  const database = new DatabaseSync(path);
  try {
    database.exec(`PRAGMA busy_timeout = ${busyTimeoutMs}; PRAGMA foreign_keys = ON;`);
    if (enableWal && !inMemory) {
      const journalMode = database.prepare("PRAGMA journal_mode = WAL").get();
      if (journalMode?.journal_mode !== "wal") {
        throw new Error("SQLite did not enable WAL journal mode.");
      }
    }
    migrateSqliteDatabase(database);
    return database;
  } catch (error) {
    closeDatabase(database);
    throw error;
  }
}

export function closeDatabase(database: DatabaseSync): void {
  if (database.isOpen) {
    database.close();
  }
}
