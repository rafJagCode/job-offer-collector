export interface SqliteClientOptions {
  /** Defaults to data/offers.db. */
  dbPath?: string;
  busyTimeoutMs?: number;
  enableWal?: boolean;
}
