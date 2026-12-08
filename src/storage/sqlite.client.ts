import type { DatabaseSync } from "node:sqlite";
import { closeDatabase, createDatabase } from "./db/sqlite.client.ts";

export interface SqliteClientOptions {
  readonly databasePath?: string;
}

export interface SqliteClient {
  getDatabase(): DatabaseSync;
  close(): void;
}

/** Keep the lazy connection interface used by the existing raw collectors. */
export function createSqliteClient(options: SqliteClientOptions = {}): SqliteClient {
  let database: DatabaseSync | undefined;

  return {
    getDatabase() {
      if (!database?.isOpen) {
        const { databasePath } = options;
        database = databasePath === undefined ? createDatabase() : createDatabase({ dbPath: databasePath });
      }
      return database;
    },
    close() {
      if (database !== undefined) {
        closeDatabase(database);
        database = undefined;
      }
    },
  };
}
