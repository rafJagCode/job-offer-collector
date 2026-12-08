import type { DatabaseSync } from 'node:sqlite';
import { migrateSqliteDatabase } from './sqlite.migrations.ts';

const offerTables = {
  solidjobs: 'solidjobs_offers',
  theprotocol: 'theprotocol_offers',
  justjoin: 'justjoin_offers',
} as const;

type JsonValue = null | boolean | number | string | readonly JsonValue[] | JsonObject;
type JsonObject = { readonly [key: string]: JsonValue | undefined };

export type OfferSource = keyof typeof offerTables;

export interface OfferToSave {
  readonly externalId: string;
  /** Offer validated by the source-specific schema. */
  readonly payload: JsonObject;
  readonly scrapedAt: string;
}

export interface OfferRepository {
  saveOffers(source: OfferSource, offers: readonly OfferToSave[]): void;
  removeOffer(source: OfferSource, externalId: string): void;
}

export function createOfferRepository(database: DatabaseSync): OfferRepository {
  migrateSqliteDatabase(database);

  return {
    saveOffers(source, offers) {
      if (offers.length === 0) {
        return;
      }

      const upsert = database.prepare(`
        INSERT INTO ${offerTables[source]} (external_id, payload_json, scraped_at)
        VALUES (?, ?, ?)
        ON CONFLICT (external_id) DO UPDATE SET
          payload_json = excluded.payload_json,
          scraped_at = excluded.scraped_at
      `);

      database.exec('BEGIN IMMEDIATE');
      try {
        for (const { externalId, payload, scrapedAt } of offers) {
          upsert.run(externalId, JSON.stringify(payload), scrapedAt);
        }
        database.exec('COMMIT');
      } catch (error) {
        if (database.isTransaction) {
          database.exec('ROLLBACK');
        }
        throw error;
      }
    },

    removeOffer(source, externalId) {
      database.prepare(`DELETE FROM ${offerTables[source]} WHERE external_id = ?`).run(externalId);
    },
  };
}
