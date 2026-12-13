// The goods kept by kind and key from before #295 (the author, 12.12.2026:
// one material per rarity, not one for each creature). Migration 0205 moved
// them all to the universal material of their rarity ("wolf-pelt:rare" to
// "material:rare"), but the old version, serving for the seconds between the
// migration and the new Worker, may still have put a creature's own
// material on the Targowisko, into the Skrzynia Konta or into a guild's
// request. The cron moves those the same way at the top of every hour
// (index.js) until the end of January 2027; this file may go after that.
// The characters' own stacks are summed at their first look instead
// (canonicalMaterials in characters.js).
import { content } from './content.js';

const UNTIL = Date.UTC(2027, 0, 31);

// A key of a creature's own material at a rarity the game has, and the
// universal material's at that rarity, in SQL (as in migration 0205).
const LEGACY = (marks) => `(good NOT LIKE 'material:%' AND good NOT LIKE 'any:%' AND instr(good, ':') > 0 AND substr(good, instr(good, ':') + 1) IN (${marks}))`;
const UNIVERSAL = "'material:' || substr(good, instr(good, ':') + 1)";

export async function sweepLegacyMaterials(db, now) {
  if (now >= UNTIL || new Date(now).getUTCMinutes() !== 0) return;
  const rarities = content().rarities.map((rarity) => rarity.id);
  const legacy = LEGACY(rarities.map(() => '?').join(', '));
  await db.batch([
    ...['market_offers', 'market_parcels', 'market_log', 'guild_requests'].map((table) =>
      db.prepare(`UPDATE ${table} SET good = ${UNIVERSAL} WHERE kind = 'material' AND ${legacy}`).bind(...rarities),
    ),
    // The Skrzynia Konta keeps one row of each good for a character: the old
    // ones of a rarity summed into the universal material's.
    db
      .prepare(
        `INSERT INTO chest_goods (user_id, character_id, kind, good, count, traded)
         SELECT user_id, character_id, 'material', ${UNIVERSAL} AS universal, SUM(count), SUM(traded) FROM chest_goods
         WHERE kind = 'material' AND ${legacy}
         GROUP BY user_id, character_id, universal
         ON CONFLICT (user_id, character_id, kind, good) DO UPDATE SET count = count + excluded.count, traded = traded + excluded.traded`,
      )
      .bind(...rarities),
    db.prepare(`DELETE FROM chest_goods WHERE kind = 'material' AND ${legacy}`).bind(...rarities),
  ]);
}
