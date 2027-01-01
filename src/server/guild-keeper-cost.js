// What a help or a training of the Opiekun Grodu takes from the member who gives it
// (`takes` of the needs and the skills in data/keeper.json; the author, 31.12.2026: „nie
// powinno być zadnych darmowych pomocy ani nic takiego”): pieces of one kind of goods, the
// simplest the member has, its own first and then those of the Skrzynia Konta (at-hand.js).

import { countedForm, keeperPieces, piecesInTurn, piecesOfRarity, stacksOfRarity } from '../engine/index.js';
import { goodsAtHand, wantOfRarity } from './at-hand.js';
import { assertion } from './atomic.js';
import { GOODS_COLUMNS } from './chest.js';
import { content } from './content.js';
import { numberText } from './i18n.js';
import { takenOff } from './market.js';

const fromSimplest = (list) => [...list].sort((one, other) => one.level - other.level).map(({ id }) => id);
// The goods a price may be paid with, the simplest first, by its kind.
const PAID_WITH = {
  resource: ({ id }) => [id],
  herb: () => fromSimplest(content().herbs),
  mineral: () => fromSimplest(content().minerals),
  fish: () => fromSimplest(content().fish),
};
const stockKind = ({ kind }) => (kind === 'fish' ? 'pantry' : kind);
const columnOf = (takes) => GOODS_COLUMNS[stockKind(takes)];

// The pieces of `takes` out of a stock: null while it has fewer.
const piecesOf = (takes, stock, count) => (takes.kind === 'material' ? piecesOfRarity(stock, { rarity: takes.rarity, count }, content()) : piecesInTurn(stock, PAID_WITH[takes.kind](takes), count));

// The words of so many pieces („13 ziół”, „68 drewna”).
export function costText(takes, count) {
  const forms = content().keeper.texts.pieces[takes.kind];
  const fill = (text) => text.replace('{count}', numberText(count)).replace('{genitive}', takes.kind === 'resource' ? content().resourcesById[takes.id].genitive : '');
  return fill(countedForm(count, forms.split('|')));
}

// A price for the page, with what the character has for it, the chest's goods among them,
// and the good it would give first, for its picture.
export function costView(takes, row, chest) {
  const count = keeperPieces(takes, row.level);
  const stock = { ...JSON.parse(row[columnOf(takes)] ?? '{}') };
  for (const [id, more] of Object.entries(chest?.[stockKind(takes)] ?? {})) stock[id] = (stock[id] ?? 0) + more;
  const ids = takes.kind === 'material' ? stacksOfRarity(stock, takes.rarity, content()).map(([key]) => key) : PAID_WITH[takes.kind](takes);
  const have = ids.reduce((sum, id) => sum + (stock[id] ?? 0), 0);
  // With none of the materials, the picture of any of them.
  const first = ids.find((id) => stock[id] > 0) ?? ids[0] ?? content().materials[0].id;
  return { kind: stockKind(takes), id: takes.kind === 'material' ? first.split(':')[0] : first, rarity: takes.rarity ?? null, count, have, text: costText(takes, count) };
}

// The price as it is paid: `run` for the whole batch (goodsAtHand) and the statements that
// take the goods off; null while the character has too few.
export async function costPaid(db, player, takes, now) {
  const count = keeperPieces(takes, player.row.level);
  const wants = takes.kind === 'material' ? wantOfRarity({ rarity: takes.rarity, count }) : [{ kind: stockKind(takes), ids: PAID_WITH[takes.kind](takes), count }];
  const hand = await goodsAtHand(db, player, wants, now);
  const column = columnOf(takes);
  const pieces = piecesOf(takes, JSON.parse(hand.player.row[column] ?? '{}'), count);
  if (!pieces) return null;
  const gone = takenOff(column, pieces);
  return {
    run: hand.run,
    told: hand.told,
    statements: [
      assertion(db, `(SELECT ${gone.enough} FROM characters WHERE id = ?)`, [...gone.enoughBinds, player.row.id]),
      db.prepare(`UPDATE characters SET ${column} = ${gone.sql}, version = version + 1 WHERE id = ?`).bind(...gone.binds, player.row.id),
    ],
  };
}
