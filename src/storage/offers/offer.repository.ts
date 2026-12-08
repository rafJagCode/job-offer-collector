import type { DatabaseSync } from 'node:sqlite';
import { migrateSqliteDatabase } from '../sqlite.migrations.ts';

const offerTables = {
  solidjobs: 'solidjobs_offers',
  theprotocol: 'theprotocol_offers',
  justjoin: 'justjoin_offers',
} as const;

const activeOfferSourceNames = {
  theprotocol: 'The Protocol',
  justjoin: 'Just Join IT',
};

type JsonValue = null | boolean | number | string | readonly JsonValue[] | JsonObject;
type JsonObject = { readonly [key: string]: JsonValue | undefined };

export type OfferSource = keyof typeof offerTables;
type ActiveOfferSource = keyof typeof activeOfferSourceNames;

export interface OfferToSave {
  readonly externalId: string;
  /** Offer validated by the source-specific schema. */
  readonly payload: JsonObject;
  readonly scrapedAt: string;
}

export interface OfferRepository {
  saveOffers(source: OfferSource, offers: readonly OfferToSave[]): void;
  removeOffer(source: OfferSource, externalId: string): void;
  getActiveTheProtocolOfferIds(): Set<string>;
  getActiveOfferIds(source: ActiveOfferSource): Set<string>;
  getChangeToken(): number;
  markMissingAsInactive(
    seenExternalIds: ReadonlySet<string>,
    changeToken: number,
    source?: ActiveOfferSource,
  ): void;
}

function getChangeToken(database: DatabaseSync): number {
  const token = database.prepare('PRAGMA data_version').get()?.data_version;
  if (typeof token !== 'number') {
    throw new Error('SQLite returned an invalid change token.');
  }
  return token;
}

function getActiveOfferIds(database: DatabaseSync, source: ActiveOfferSource): Set<string> {
  const rows = database.prepare(`SELECT external_id FROM ${offerTables[source]} WHERE is_active = 1`).all();
  const ids = new Set<string>();
  for (const { external_id } of rows) {
    if (typeof external_id !== 'string') {
      throw new Error(`SQLite returned an invalid ${activeOfferSourceNames[source]} offer ID.`);
    }
    ids.add(external_id);
  }
  return ids;
}

export function createOfferRepository(database: DatabaseSync): OfferRepository {
  migrateSqliteDatabase(database);

  return {
    saveOffers(source, offers) {
      if (offers.length === 0) {
        return;
      }

      const activeUpdate = source === 'solidjobs'
        ? ''
        : `, is_active = 1 WHERE excluded.scraped_at >= ${offerTables[source]}.scraped_at`;
      const upsert = database.prepare(`
        INSERT INTO ${offerTables[source]} (external_id, payload_json, scraped_at)
        VALUES (?, ?, ?)
        ON CONFLICT (external_id) DO UPDATE SET
          payload_json = excluded.payload_json,
          scraped_at = excluded.scraped_at${activeUpdate}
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

    getActiveTheProtocolOfferIds() {
      return getActiveOfferIds(database, 'theprotocol');
    },

    getActiveOfferIds(source) {
      return getActiveOfferIds(database, source);
    },

    getChangeToken() {
      return getChangeToken(database);
    },

    markMissingAsInactive(seenExternalIds, changeToken, source = 'theprotocol') {
      database.exec('BEGIN IMMEDIATE');
      try {
        // A concurrent connection might have changed which offers were active during discovery.
        if (getChangeToken(database) !== changeToken) {
          throw new Error(`SQLite changed during ${activeOfferSourceNames[source]} collection. Inactive offers were not updated.`);
        }
        const deactivate = database.prepare(`UPDATE ${offerTables[source]} SET is_active = 0 WHERE external_id = ?`);
        for (const externalId of getActiveOfferIds(database, source)) {
          if (!seenExternalIds.has(externalId)) {
            deactivate.run(externalId);
          }
        }
        database.exec('COMMIT');
      } catch (error) {
        if (database.isTransaction) {
          database.exec('ROLLBACK');
        }
        throw error;
      }
    },
  };
}
