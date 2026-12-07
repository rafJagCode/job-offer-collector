import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const DEFAULT_DATABASE_PATH = 'data/offers.db';
const BUSY_TIMEOUT_MS = 5_000;

export interface SqliteClientOptions {
  /** Defaults to `data/offers.db`. Use `:memory:` for an isolated database. */
  readonly databasePath?: string;
}

export interface SqliteClient {
  /**
   * Return the current connection or open and configure it on first use.
   * Create the parent directory for file-backed databases before opening.
   * Enable WAL for file-backed databases. Enable foreign keys and set a busy
   * timeout for every connection.
   */
  getDatabase(): DatabaseSync;

  /** Close the connection if open. A later getDatabase() opens a fresh connection. */
  close(): void;
}

export function createSqliteClient(options: SqliteClientOptions = {}): SqliteClient {
  const requestedPath = options.databasePath ?? DEFAULT_DATABASE_PATH;
  const inMemory = requestedPath === ':memory:';
  const databasePath = inMemory ? requestedPath : resolve(requestedPath);
  let database: DatabaseSync | undefined;

  return {
    getDatabase() {
      if (database?.isOpen) {
        return database;
      }

      if (!inMemory) {
        mkdirSync(dirname(databasePath), { recursive: true });
      }

      const connection = new DatabaseSync(databasePath);
      try {
        connection.exec(`PRAGMA busy_timeout = ${BUSY_TIMEOUT_MS}; PRAGMA foreign_keys = ON;`);
        if (!inMemory) {
          const journalMode = connection.prepare('PRAGMA journal_mode = WAL').get();
          if (journalMode?.journal_mode !== 'wal') {
            throw new Error('SQLite did not enable WAL journal mode.');
          }
        }
      } catch (error) {
        connection.close();
        throw error;
      }

      database = connection;
      return database;
    },

    close() {
      if (database?.isOpen) {
        database.close();
      }
      database = undefined;
    },
  };
}
