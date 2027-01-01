// „Obniżanie poziomu” in the Pustelnik's Przestrzeń Czasu (the engine's
// lowering.js; DECISIONS.md, „Obniżanie poziomu u Pustelnika”): an item of the
// bag brought down to the level of a character of the account, for gold and
// Punkty Czasu. The page asks for the account's characters and the items some of
// them could have so; then for one item as it is and as each of them would get
// it; and the work is one batch: paid for, the item lowered, bound and put into
// the Skrzynia Konta for its character, or left in the bag when that is the one
// being played. It is done at the level and the price the player saw and agreed
// to, or not at all. Each one grows the relation with him, as his other
// services do.

import { itemLines, lowerCost, lowerFor, lowerLevel, mainNumber, powerJudge, wearLevelFor } from '../engine/index.js';
import { assertion, atomically, sameVersion } from './atomic.js';
import { bagItems, characterView, chestSlots, engineCharacter, equippedItems, loadCharacter, loadPlayer, lookOfRow, requireNotInSetting, requireOffRack, requirePlayer, simpleOn } from './characters.js';
import { content } from './content.js';
import { withoutFavorites } from './favorites.js';
import { requireNoChoice } from './forge.js';
import { requireQualityChosen } from './hermit-quality.js';
import { ApiError, json } from './http.js';
import { t } from './i18n.js';
import { withRelation } from './relations.js';
import { OWN_CHARACTERS } from './roles.js';
import { requireOpen, settlementOf } from './settlement.js';

// The account's characters, the one being played last, as the Pustelnik needs them.
async function accountOf(db, row) {
  const { results } = await db
    .prepare(`SELECT id, name, class_id, appearance, skin, evolution, cosmetics, level, class_level FROM characters WHERE user_id = ? AND ${OWN_CHARACTERS} ORDER BY id = ?, id`)
    .bind(row.user_id, row.id)
    .all();
  return results;
}
const forWhom = (item, person) => lowerFor(item, { level: person.level, classLevel: person.class_level, classId: person.class_id, evolution: person.evolution }, content());

// How many more items the Skrzynia Konta takes from the character being played.
async function chestFree(db, player, now) {
  const { count } = await db.prepare('SELECT COUNT(*) AS count FROM chest_items WHERE user_id = ?').bind(player.row.user_id).first();
  return Math.max(0, chestSlots(player, now) - count);
}

// What the page opens with: the characters with their faces, the items of the
// bag that at least one of them could have brought down (`items`, their ids),
// and the free places of the Skrzynia Konta.
async function pageView(db, player, now) {
  const [people, free] = await Promise.all([accountOf(db, player.row), chestFree(db, player, now)]);
  return {
    people: people.map((row) => ({
      id: row.id,
      name: row.name,
      classId: row.class_id,
      appearance: row.appearance,
      skin: row.skin ?? content().defaultSkin,
      evolution: content().evolutionsById[row.evolution] ? row.evolution : null,
      ...lookOfRow(row),
      level: row.level,
      own: row.id === player.row.id,
    })),
    items: bagItems(player)
      .filter((item) => people.some((person) => forWhom(item, person).to))
      .map((item) => item.id),
    free,
  };
}

// An item of the bag that the Pustelnik can take.
function bagItem(player, id) {
  const item = player.items.find((one) => String(one.id) === String(id));
  if (!item) throw new ApiError(404, 'item_not_found', 'Tego przedmiotu nie ma już w plecaku.');
  if (item.equippedSlot) throw new ApiError(409, 'equipped', 'Najpierw zdejmij ten przedmiot.');
  requireOffRack(player, item);
  return item;
}

// Why an item is not for a character, in a sentence: the page shows it when its
// face is tapped, and the server refuses with it.
function notFor({ name }, { why, from }) {
  if (why === 'chest') return t('{name} ma jeszcze zamkniętą Skrzynię Konta. Otworzy się na {level}. poziomie.', { name, level: content().balance.account.chestLevel });
  if (why === 'class') return t('{name} nie nosi takich przedmiotów.', { name });
  if (why === 'rank') return t('{name} założy przedmiot tej Rangi od {level}. poziomu klasy.', { name, level: from });
  return t('{name} może go założyć już teraz.', { name });
}

// The item as it would be for each character (`people`, by id): the level it
// comes to, the price and its numbers, one by one and the main one, or why it is
// not for them, in short (`why`, `from`) and in a sentence (`says`); beside what
// it is now. In the simplified mode also the Moc it has for that character now,
// as if it could wear it (`power.now`), and at its level, with the change from
// what it wears (`power.item`, `power.change`).
async function offerView(db, player, item) {
  const simple = simpleOn(player.row);
  const lines = itemLines(item, content());
  const people = await Promise.all(
    (await accountOf(db, player.row)).map(async (person) => {
      const fit = forWhom(item, person);
      if (!fit.to) return [person.id, { why: fit.why, ...(fit.why === 'chest' ? { from: content().balance.account.chestLevel } : fit.from && { from: fit.from }), says: notFor(person, fit) }];
      const lowered = lowerLevel(item, fit.to, content());
      const after = new Map(itemLines(lowered, content()).map((line) => [line.id, line.text]));
      return [
        person.id,
        {
          to: fit.to,
          ...lowerCost(item, fit.to, content()),
          main: mainNumber(lowered, content()).text,
          lines: lines.map(({ id, label, text }) => ({ label, was: text, will: after.get(id) ?? '–' })),
          ...(simple && { power: powerFor(person.id === player.row.id ? player : await loadCharacter(db, person.id), item, lowered) }),
        },
      ];
    }),
  );
  return { itemId: item.id, level: item.level, wear: wearLevelFor(item.level, content()), ...mainNumber(item, content()), bound: Boolean(item.bound), people: Object.fromEntries(people) };
}

function powerFor(wearer, item, lowered) {
  const judge = powerJudge({ ...engineCharacter(wearer.row), lockLevel: item.level }, equippedItems(wearer), content());
  return { now: judge.of(item).item, ...judge.of(lowered) };
}

// GET /api/settlement/hermit/level: what the page opens with (pageView), or with
// ?itemId= that item for each of the account's characters (offerView).
export async function levelOffers(context) {
  const { player } = await requirePlayer(context);
  requireOpen(player.row, 'hermitage');
  const db = context.env.DB;
  const itemId = new URL(context.request.url).searchParams.get('itemId');
  return json(itemId === null ? { level: await pageView(db, player, context.now) } : { offer: await offerView(db, player, bagItem(player, itemId)) });
}

// { service: "level", itemId, characterId, to, gold, timePoints }: an item of the
// bag brought down for that character of the account, at the level and the price
// the page showed.
export async function lowerItem(context, body) {
  const { session, player } = await requirePlayer(context);
  const { row } = player;
  requireOpen(row, 'hermitage');
  const db = context.env.DB;
  const stored = settlementOf(row);
  const item = bagItem(player, body.itemId);
  requireNotInSetting(player, item);
  // An affix or a quality drawn for the item as it is now is chosen first.
  requireNoChoice(stored, player, item.id);
  requireQualityChosen(stored, player, item.id);
  const person = (await accountOf(db, row)).find((one) => one.id === body.characterId);
  if (!person) throw new ApiError(404, 'no_character', 'Nie ma takiej postaci na Twoim koncie.');
  const fit = forWhom(item, person);
  if (!fit.to) throw new ApiError(409, 'not_for_them', notFor(person, fit));
  const cost = lowerCost(item, fit.to, content());
  if (body.to !== fit.to || body.gold !== cost.gold || body.timePoints !== cost.timePoints) throw new ApiError(409, 'offer_changed', 'Poziom albo cena zmieniły się w międzyczasie. Sprawdź je jeszcze raz.');
  if (row.gold < cost.gold) throw new ApiError(409, 'not_enough_gold', 'Brakuje złota.');
  if (row.time_points < cost.timePoints) throw new ApiError(409, 'not_enough_time', 'Brakuje Punktów Czasu.');
  const own = person.id === row.id;
  const places = chestSlots(player, context.now);
  if (!own && (await chestFree(db, player, context.now)) < 1) throw new ApiError(409, 'chest_full', `Skrzynia Konta mieści ${places} przedmiotów. Wyjmij coś, żeby włożyć nowy.`);
  const grown = withRelation(row, stored, { [content().settlement.hermit.resident]: content().settlement.hermit.level.relationGain }, context.now);
  await atomically(db, [
    sameVersion(db, row),
    assertion(db, '(SELECT COUNT(*) FROM characters WHERE id = ? AND gold >= ? AND time_points >= ?) = 1', [row.id, cost.gold, cost.timePoints]),
    assertion(db, '(SELECT COUNT(*) FROM items WHERE id = ? AND character_id = ? AND slot IS NULL) = 1', [item.id, row.id]),
    // For whom, as just read: the level and the class it is lowered by.
    assertion(db, `(SELECT COUNT(*) FROM characters WHERE id = ? AND user_id = ? AND level = ? AND class_level = ? AND evolution IS ? AND ${OWN_CHARACTERS}) = 1`, [
      person.id,
      row.user_id,
      person.level,
      person.class_level,
      person.evolution ?? null,
    ]),
    savedItem(db, row, item, lowerLevel(item, fit.to, content())),
    ...(own ? [] : intoChest(db, row, item, places, context.now)),
    db
      .prepare(`UPDATE characters SET gold = gold - ?, time_points = time_points - ?, settlement = ?${own ? '' : `, favorites = ${withoutFavorites}`}, version = version + 1 WHERE id = ?`)
      .bind(cost.gold, cost.timePoints, JSON.stringify(grown), ...(own ? [] : [JSON.stringify([item.id])]), row.id),
  ]);
  const after = await loadPlayer(db, session.userId);
  return json({ lowered: { itemId: item.id, characterId: person.id, to: fit.to, ...cost }, level: await pageView(db, after, context.now), character: characterView(after, context.now) });
}

// Of the item only what the work changes is written.
function savedItem(db, row, item, lowered) {
  const fields = ['level', 'damage', 'armor', 'implicit', 'affixes', 'bound', 'lowered'].filter((field) => lowered[field] !== undefined);
  return db
    .prepare(`UPDATE items SET data = json_set(data, ${fields.map((field) => `'$.${field}', json(?)`).join(', ')}) WHERE id = ? AND character_id = ?`)
    .bind(...fields.map((field) => JSON.stringify(lowered[field])), item.id, row.id);
}

// The item out of the bag and into the Skrzynia Konta, as the character's own
// hand puts one in (putInChest in chest.js), while it has a place.
const intoChest = (db, row, item, places, now) => [
  assertion(db, '(SELECT COUNT(*) FROM chest_items WHERE user_id = ?) < ?', [row.user_id, places]),
  db
    .prepare('INSERT INTO chest_items (user_id, character_id, item_id, data, created_at, put_at) SELECT ?, character_id, id, data, created_at, ? FROM items WHERE id = ? AND character_id = ?')
    .bind(row.user_id, now, item.id, row.id),
  db.prepare('DELETE FROM items WHERE id = ? AND character_id = ?').bind(item.id, row.id),
];
