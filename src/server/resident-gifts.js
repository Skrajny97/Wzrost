// Gifts for the Osada's residents and presents from friends (the author's
// 818.1 and 818.2; resident-gifts.js in the engine has the rules). On a
// resident's place, "Podaruj" gives them, once a narrator's day, one piece
// of what they like, from the character's goods or, with none of its own, from
// the Skrzynia Konta's (a player, 28.12.2026), or gold to those who like gold,
// for relation with them; a resident at the standing of a friend
// leaves a present once a narrator's week, which "Odbierz" takes. Both are
// kept in the character's Osada (`gifts` in characters.settlement), so they
// need no table of their own, and both work also while the character is
// away, as the trade at Jagna's does (the bag stays at hand).

import {
  addQuestProgress,
  GIFT_COLUMNS,
  friendPresent,
  giftGoods,
  giftLiked,
  giftRelation,
  givenToday,
  goldGift,
  likedKinds,
  materialView,
  residentGift,
  standingPresent,
  wantsOf,
  withGiven,
  withOnce,
  withTaken,
} from '../engine/index.js';
import { goodsAtHand } from './at-hand.js';
import { characterView, knowingCharacter, loadPlayer, questsNow, requirePlayer, settlementBoard } from './characters.js';
import { content } from './content.js';
import { ApiError, json, readJson } from './http.js';
import { counted, foreign } from './market.js';
import { relationAcorn } from './oak.js';
import { afterGift, relationNow } from './relations.js';
import { chestForOsada, placeOf, requireOpen, settlementOf, settlementView } from './settlement.js';

// A JSON path for a key with a hyphen or a colon ("wolf-pelt:rare").
const jsonPath = (key) => `$."${key}"`;
const changed = () => new ApiError(409, 'character_changed', 'Postać zmieniła się w międzyczasie. Spróbuj jeszcze raz.');
const rules = () => content().settlement.gifts;
const filled = (text, vars) => text.replace(/\{(\w+)\}/g, (_, name) => String(vars[name] ?? ''));

// The goods each gift's kind is kept as on the page (its picture): herbs,
// potions, minerals for the ores and gems, materials, and the Spiżarnia's.
const GOODS_KINDS = { herb: 'herb', potion: 'potion', ore: 'mineral', gem: 'mineral', material: 'material', pantry: 'pantry' };

// A piece as the page shows it: its goods' kind, key and name, and for a
// material the name with its rarity when above its species', the material
// for its picture and the rarity.
function pieceView(kind, key) {
  const goods = GOODS_KINDS[kind];
  if (goods === 'material') {
    const material = materialView(key, 1, content());
    return { kind: goods, key, name: material.label.charAt(0).toUpperCase() + material.label.slice(1), material, rarity: material.rarity };
  }
  const name = { herb: content().herbsById, potion: content().potionsById, mineral: content().mineralsById, pantry: content().pantryById }[goods][key].name;
  return { kind: goods, key, name };
}

// A present as the page shows it: a friend's, its kind, count and, for
// goods, the piece's name; the potions given once at a standing, all their
// names in one.
function presentView(present) {
  if (!present) return null;
  if (present.potions) {
    return { kind: 'potion', count: 1, name: Object.entries(present.potions).map(([id, count]) => `${content().potionsById[id].name}${count > 1 ? ` ×${count}` : ''}`).join(', ') };
  }
  const { kind, count, key } = present;
  return { kind, count, ...(key && { name: pieceView(kind, key).name }) };
}

// The present the resident has for the character now, or null: the potions
// given once at a standing first (standingPresent, 3043 A), then the week's.
const presentOf = (row, stored, residentId, now, character = knowingCharacter(row)) =>
  standingPresent(residentId, { points: stored.relations[residentId] ?? 0, gifts: stored.gifts }, content()) ??
  friendPresent(residentId, { character, points: stored.relations[residentId] ?? 0, gifts: stored.gifts, seed: `${row.id}:settlement` }, now, content());

// The relation a gift gives, and how much of the oak's acorn that is.
const worthOf = (row, relation) => ({ relation, acorn: relationAcorn(row, relation) });
// The pieces of `kind` among goods by column (`held`), as the page shows them, the
// commonest first.
const giftPieces = (row, kind, held) =>
  giftGoods(kind, held, content()).map((good) => ({ ...pieceView(kind, good.key), count: good.count, step: good.step, ...worthOf(row, good.relation) }));

// What the residents like of the Skrzynia Konta's goods (`chest`: chestStocks, null
// while it is shut), by the kind they like, each as in their `goods` below: the page
// adds them to the character's own (src/client/resident-gifts.js).
export function chestGifts(row, chest) {
  if (!rules() || !chest) return {};
  const held = Object.fromEntries(Object.entries(GIFT_COLUMNS).map(([kind, column]) => [column, chest[GOODS_KINDS[kind]]]));
  return Object.fromEntries(Object.keys(GIFT_COLUMNS).map((kind) => [kind, giftPieces(row, kind, held)]));
}

// What each resident's place shows of the gifts, for settlementView: a
// function of the resident's id, giving { gift, present }. `gift`: what
// they like (`kind`), whether today's gift is given, and the gold of the
// gift for gold, or the pieces of what they like among the character's
// goods, each with the relation it gives and how much of the oak's acorn that
// is (`goods`, the commonest first), and
// the relation of an ordinary one (for the rule). `present`: the friend's
// present waiting this week, or null.
export function residentGiftsView(player, stored, now) {
  if (!rules()) return () => ({ gift: null, present: null });
  const { row } = player;
  const held = Object.fromEntries(['herbs', 'potions', 'minerals', 'materials', 'pantry'].map((column) => [column, JSON.parse(row[column] ?? '{}')]));
  const character = knowingCharacter(row);
  const ordinary = rules().relation[0];
  return (residentId) => {
    const entry = residentGift(residentId, content());
    if (!entry) return { gift: null, present: null };
    const given = givenToday(stored.gifts, residentId, now, content());
    const gift =
      entry.kind === 'gold'
        ? { kind: 'gold', given, gold: goldGift(row.level, content()), ...worthOf(row, giftRelation('gold', null, content())) }
        : {
            kind: entry.kind,
            ...(entry.kinds && { kinds: likedKinds(entry) }),
            given,
            relation: ordinary,
            goods: likedKinds(entry)
              .flatMap((kind) => giftPieces(row, kind, held))
              .sort((a, b) => a.step - b.step || a.name.localeCompare(b.name, 'pl')),
          };
    return { gift, present: presentView(presentOf(row, stored, residentId, now, character)) };
  };
}

// The words of the gifts on the page (data/settlement.json gifts.texts).
export const giftWords = () => rules()?.texts ?? null;

// The resident a request names and what they like, or a 404.
function residentOf(body) {
  const resident = content().settlement.residents.find((one) => one.id === body.resident);
  const entry = resident && residentGift(resident.id, content());
  if (!entry) throw new ApiError(404, 'no_resident', rules().texts.unknown);
  return { resident, entry };
}

// What every answer has: the Osada and the character after the change, and after a
// piece of the Skrzynia Konta (`fromChest`) what is left there.
async function answer(context, session, next, result) {
  const db = context.env.DB;
  const after = await loadPlayer(db, session.userId);
  const board = settlementBoard(after.row, next, context.now);
  return json({
    ...result,
    settlement: settlementView(after, next, board, context.now),
    character: characterView(after, context.now),
    ...(result.fromChest && (await chestForOsada(db, session.userId, after, board))),
  });
}

// POST /api/settlement/residents/gift { resident, key }: today's gift to a
// resident (818.1): a piece of what they like from the character's goods
// (`key`, its stack), or the gold of the gift for those who like gold. With none of
// its own the piece is the Skrzynia Konta's (`fromChest`), taken out and given in
// one batch (at-hand.js). The piece leaves the goods, the relation with the
// resident grows, and the next gift to them waits for the narrator's next day.
// Saved only while the character is as read, so two taps give one.
export async function giveToResident(context) {
  const { session, player } = await requirePlayer(context);
  const { row } = player;
  requireOpen(row, 'settlement');
  const body = await readJson(context.request);
  const { texts } = rules();
  const { resident, entry } = residentOf(body);
  requireOpen(row, placeOf(resident.id));
  const stored = settlementOf(row);
  if (givenToday(stored.gifts, resident.id, context.now, content())) throw new ApiError(409, 'given_today', texts.given);
  const gold = entry.kind === 'gold';
  // Which of the kinds they like the piece is (an id is of one kind alone).
  const kind = gold ? 'gold' : likedKinds(entry).find((one) => giftLiked(one, body.key, content()));
  if (!kind) throw new ApiError(400, 'not_liked', filled(texts.notLiked, { name: resident.name }));
  const relation = relationNow(row, giftRelation(kind, body.key, content()), context.now, `gift:${resident.id}`);
  const next = {
    ...afterGift(row, stored, resident.id, relation),
    gifts: withGiven(stored.gifts, resident.id, context.now, content()),
  };
  // The present counts for the month's quest of them (quests.js).
  const quests = JSON.stringify(addQuestProgress(questsNow(player, context.now), { gifts: 1 }));
  const db = context.env.DB;
  if (gold) {
    const amount = goldGift(row.level, content());
    if (row.gold < amount) throw new ApiError(409, 'not_enough_gold', texts.noGold);
    const result = await db
      .prepare('UPDATE characters SET gold = gold - ?, settlement = ?, quests = ?, version = version + 1 WHERE id = ? AND version = ? AND gold >= ?')
      .bind(amount, JSON.stringify(next), quests, row.id, row.version, amount)
      .run();
    if (result.meta.changes !== 1) throw changed();
    return answer(context, session, next, { given: { resident: resident.id, kind: 'gold', count: amount, relation } });
  }
  const column = GIFT_COLUMNS[kind];
  const piece = pieceView(kind, body.key);
  const hand = await goodsAtHand(db, player, wantsOf(piece.kind, { [body.key]: 1 }), context.now);
  if ((JSON.parse(hand.player.row[column] ?? '{}')[body.key] ?? 0) < 1) throw new ApiError(409, 'not_enough', texts.notHeld);
  const key = jsonPath(body.key);
  const [result] = await hand.run([
    db
      .prepare(
        `UPDATE characters SET settlement = ?, quests = ?,
           ${column} = CASE WHEN json_extract(${column}, ?) > 1 THEN json_set(${column}, ?, json_extract(${column}, ?) - 1) ELSE json_remove(${column}, ?) END,
           version = version + 1
         WHERE id = ? AND version = ? AND COALESCE(json_extract(${column}, ?), 0) >= 1`,
      )
      .bind(JSON.stringify(next), quests, key, key, key, key, row.id, row.version, key),
  ]);
  if (result.meta.changes !== 1) throw changed();
  return answer(context, session, next, { given: { resident: resident.id, kind: piece.kind, name: piece.name, count: 1, relation }, ...hand.told });
}

// POST /api/settlement/residents/present { resident }: the present waiting
// (presentOf: the potions of a standing, 3043 A, or the friend's of this
// week, 818.2) goes to the character: potions into the bag
// while it has room for them (else the present waits), herbs into it always,
// as they take none of its places (29.11.2026), materials to the materials,
// kept out of the Encyklopedia as bought goods are; gold to the purse and
// Punkty Czasu to the character's.
export async function claimResidentPresent(context) {
  const { session, player } = await requirePlayer(context);
  const { row } = player;
  requireOpen(row, 'settlement');
  const body = await readJson(context.request);
  const { texts } = rules();
  const { resident } = residentOf(body);
  requireOpen(row, placeOf(resident.id));
  const stored = settlementOf(row);
  const present = presentOf(row, stored, resident.id, context.now);
  if (!present) throw new ApiError(409, 'no_present', texts.noPresent);
  // A present of potions always goes in: they take none of the bag's places
  // since 15.12.2026 (#337).
  const next = { ...stored, gifts: present.potions ? withOnce(stored.gifts, resident.id, present.standing) : withTaken(stored.gifts, resident.id, present.week) };
  let set = '';
  let binds = [];
  if (present.kind === 'gold') {
    set = 'gold = gold + ?';
    binds = [present.count];
  } else if (present.kind === 'time-points') {
    set = 'time_points = time_points + ?';
    binds = [present.count];
  } else {
    const kind = present.potions ? 'potion' : present.kind;
    const pieces = present.potions ?? { [present.key]: present.count };
    const column = GIFT_COLUMNS[kind];
    const goods = counted(column, pieces);
    const others = foreign({ [kind]: pieces });
    set = `${column} = ${goods.sql}, foreign_stacks = ${others.sql}`;
    binds = [...goods.binds, ...others.binds];
  }
  const result = await context.env.DB.prepare(`UPDATE characters SET ${set}, settlement = ?, version = version + 1 WHERE id = ? AND version = ?`)
    .bind(...binds, JSON.stringify(next), row.id, row.version)
    .run();
  if (result.meta.changes !== 1) throw changed();
  return answer(context, session, next, { present: { resident: resident.id, ...presentView(present) } });
}
