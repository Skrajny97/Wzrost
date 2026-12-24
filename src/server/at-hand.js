// The Skrzynia Konta's goods at hand (DECISIONS.md, "Skrzynia Konta pod
// ręką (22.12.2026)"; a player's idea, the author: „nie zamykaj opcji za
// Punktami Systemu, zrób żeby to było domyślnie dostępne za darmo”): what a
// character uses up itself (a work of the Profesje, the Kowadło, the
// Kuźnia, the Zaklinaczka, a build of the camp...) may lie in the chest and
// needs no taking out. The character's own goods go first, then the
// chest's. What a character gives away, sells or drinks still goes from its
// own alone.
//
// goodsAtHand is asked with what the action uses up (`wants`) before the
// action counts it. While the character's own goods are enough it reads
// nothing and changes nothing. Otherwise one query reads the chest's rows
// of the goods lacking, and the answer's `player` holds them already, so
// the action's checks and its columns written whole see them as the
// character's own. `run` puts the move out of the chest at the head of the
// action's own batch: the pieces leave the chest and are used up together
// or not at all, only while the character and those rows are as read
// (atomic.js), so two characters or two devices at once never use a piece
// twice, and none is left in the bag by an action that was not made.
// `told` is the answer's `fromChest`, the pieces taken by kind and good, by
// which the page corrects its own count (chest-goods.js). The pieces are
// used up in that batch, so the Encyklopedia never sees them as found.

import { chestGives, lackingWants, stackKey } from '../engine/index.js';
import { assertion, atomically, characterChanged } from './atomic.js';
import { chestLock } from './characters.js';
import { GOODS_COLUMNS } from './chest.js';
import { content } from './content.js';
import { counted } from './market.js';
import { partsAt } from './professions-view.js';
import { SCROLL_COLUMNS, scrollAdds, scrollHeld } from './scroll-goods.js';

// `count` pieces of materials of a rarity, any of them added up, as
// piecesOfRarity in the engine takes them; no want without a need.
export const wantOfRarity = (need) => (need ? [{ kind: 'material', ids: content().materials.map((material) => stackKey(material.id, need.rarity)), count: need.count }] : []);

// The character's own pieces of a good, the parts with those of the Stół
// rozbiórki's orders done by `now`.
function ownStocks(row, now) {
  const stocks = {};
  return (kind, id) => {
    if (kind === 'scroll') return scrollHeld(row, id);
    stocks[kind] ??= kind === 'part' ? partsAt(row, now) : JSON.parse(row[GOODS_COLUMNS[kind]] ?? '{}');
    return stocks[kind][id] ?? 0;
  };
}

// The row with the pieces taken from the chest among its own.
function rowWith(row, taken) {
  const next = { ...row };
  for (const [kind, counts] of Object.entries(taken)) {
    for (const [id, count] of Object.entries(counts)) {
      if (kind === 'scroll') next[SCROLL_COLUMNS[id]] = (next[SCROLL_COLUMNS[id]] ?? 0) + count;
      else {
        const stock = JSON.parse(next[GOODS_COLUMNS[kind]] ?? '{}');
        next[GOODS_COLUMNS[kind]] = JSON.stringify({ ...stock, [id]: (stock[id] ?? 0) + count });
      }
    }
  }
  return next;
}

// The statements that move `takes` out of the chest to the character, with
// the assertion that the character and those rows are as read at their
// head. The character's version stays: the action's own statements, which
// come after, move it.
function chestMove(db, row, { takes, taken }) {
  const seen = JSON.stringify(takes.map((take) => [take.row.id, take.row.count, take.row.traded]));
  const gone = takes.filter((take) => take.gone).map((take) => take.row.id);
  const { scroll: scrolls, ...goods } = taken;
  const columns = Object.entries(goods).map(([kind, counts]) => [GOODS_COLUMNS[kind], counted(GOODS_COLUMNS[kind], counts)]);
  const scrolled = scrollAdds(scrolls);
  return [
    assertion(
      db,
      `(SELECT version FROM characters WHERE id = ?) = ?
         AND NOT EXISTS (SELECT 1 FROM json_each(?) AS s WHERE NOT EXISTS (SELECT 1 FROM chest_goods g
           WHERE g.id = json_extract(s.value, '$[0]') AND g.user_id = ? AND g.count = json_extract(s.value, '$[1]') AND g.traded = json_extract(s.value, '$[2]')))`,
      [row.id, row.version, seen, row.user_id],
    ),
    ...(gone.length > 0 ? [db.prepare('DELETE FROM chest_goods WHERE user_id = ? AND id IN (SELECT value FROM json_each(?))').bind(row.user_id, JSON.stringify(gone))] : []),
    ...takes.filter((take) => !take.gone).map((take) => db.prepare('UPDATE chest_goods SET count = count - ?, traded = traded - ? WHERE id = ?').bind(take.count, take.traded, take.row.id)),
    // (Not `id = id`: setting the id made the database look for it in every
    // table that names a character, some 150 ms each time.)
    db
      .prepare(`UPDATE characters SET version = version${columns.map(([column, { sql }]) => `, ${column} = ${sql}`).join('')}${scrolled.sql} WHERE id = ?`)
      .bind(...columns.flatMap(([, { binds }]) => binds), ...scrolled.binds, row.id),
  ];
}

/**
 * @param {any} db
 * @param {any} player the character as read (loadPlayer)
 * @param {{ kind: string, ids: string[], count: number }[]} wants what the action uses up (wantsOf, wantOfRarity)
 * @param {number} now
 */
export async function goodsAtHand(db, player, wants, now) {
  const { row } = player;
  // As the action made its batch before: nothing of the chest in it.
  const alone = { player, told: {}, run: (statements, changed = characterChanged) => atomically(db, statements, changed) };
  if (chestLock(row)) return alone;
  const lacking = lackingWants(wants, ownStocks(row, now));
  if (lacking.length === 0) return alone;
  const goods = JSON.stringify(lacking.flatMap((want) => want.ids.map((id) => [want.kind, id])));
  const rows = (
    await db
      .prepare(
        `SELECT g.id, g.character_id, g.kind, g.good, g.count, g.traded FROM json_each(?) AS s
         JOIN chest_goods g ON g.user_id = ? AND g.kind = json_extract(s.value, '$[0]') AND g.good = json_extract(s.value, '$[1]') ORDER BY g.id`,
      )
      .bind(goods, row.user_id)
      .all()
  ).results.map((one) => ({ id: one.id, characterId: one.character_id, kind: one.kind, good: one.good, count: one.count, traded: one.traded }));
  const given = chestGives(lacking, rows, row.id);
  if (given.takes.length === 0) return alone;
  return {
    player: { ...player, row: rowWith(row, given.taken) },
    told: { fromChest: given.taken },
    // The results of the action's own statements, in their order. An action
    // that found the character changed after all leaves its version as it
    // was, and the last assertion then undoes the move too.
    async run(statements, changed = characterChanged) {
      const move = chestMove(db, row, given);
      const results = await atomically(db, [...move, ...statements, assertion(db, '(SELECT version FROM characters WHERE id = ?) <> ?', [row.id, row.version])], changed);
      return results.slice(move.length, move.length + statements.length);
    },
  };
}
