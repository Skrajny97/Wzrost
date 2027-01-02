// The Sklep Systemu (data/cosmetics.json; cosmetics.js in the engine), from
// the stall in the top bar: frames and backgrounds of the portrait, the
// look of the Stajnia's mount, auras, trails and pets (chowańce), bought
// for Punkty Systemu, each for good and for the character that bought it
// (characters.cosmetics), and worn or taken off at will, one of a kind at a
// time, but for the pets: up to three go along on an exploration and one, or
// none, stands on the portrait (choosePets). With a frame worn, the character's name may show in
// the frame's colour wherever names show, as its guild's tag does
// (nameColorOf beside tagAndCrestSql). In the Skórki, besides the outfits,
// the looks of evolution: after its first evolution the character may wear
// for free its class's look from before it or an earlier form's, one look
// at a time with an outfit (formLooks in the engine). And its Rozszerzenia
// (1633 A, 1634 A): the Większy Plecak and the Większa Skrzynia Konta,
// bought once and for good (buySpace).

import { afterWearing, cosmeticBlock, cosmeticsOf, mountView, nameColor, petsBlock, spaceBlock, wearBlock } from '../engine/index.js';
import { assertion, atomically, characterChanged } from './atomic.js';
import { characterView, loadPlayer, lookOfRow, requirePlayer } from './characters.js';
import { content } from './content.js';
import { campBoardOn, epicSkinOn, settlementOn } from './features.js';
import { ApiError, json, readJson } from './http.js';
import { loweredGood } from './friday-sale.js';
import { limitedGood } from './limited-goods.js';
import { winterBought, winterSeason } from './winter.js';

const STATUS = { invalid_cosmetic: 400, invalid_kind: 400, invalid_form: 400, invalid_space: 400, invalid_pets: 400, not_owned: 403, chest_locked: 403 };

// What the character of a row owns and wears.
export const cosmeticsOfRow = (row) => cosmeticsOf(JSON.parse(row.cosmetics ?? '{}'), content());

// The colour of the name of the character whose cosmetics column `text`
// holds (from a list's query), or null.
export const nameColorOf = (text) => nameColor(JSON.parse(text ?? '{}'), content());

// How the character of a row looks on the way, for another player's Walka
// scene (scenes.js): its class, look and skin tone, its evolution's form,
// its Stajnia's mount and the looks it wears from the Sklep Systemu (the
// outfit or the look of evolution among them), as it set out. The members
// of a Drużyna walk side by side (640 A, parties.js): since 1.12.2026 the
// copies beside the one who set out.
export function wayLook(row) {
  const worn = cosmeticsOfRow(row);
  const mount = settlementOn() ? mountView(JSON.parse(row.settlement ?? '{}'), content()) : null;
  return {
    classId: row.class_id,
    appearance: row.appearance,
    skin: row.skin ?? content().defaultSkin,
    evolution: content().evolutionsById[row.evolution] ? row.evolution : null,
    mount: mount?.id ?? null,
    mountSkin: worn.mountSkin,
    aura: worn.aura,
    trail: worn.trail,
    // Its pets on the way, and the first alone for a page from before there
    // were three.
    pets: worn.pets,
    pet: worn.pets[0] ?? null,
    ...lookOfRow(row),
  };
}

const refuse = (block) => new ApiError(STATUS[block.code] ?? 409, block.code, block.message);

// The epic skins (`living`) and „Stary Obóz” are standing goods with a price of
// their own, so the page's not knowing one that is not there (EPIC_SKINS,
// CAMP_BOARD) is not enough: a request with its id hears that there is no such
// thing.
const unheardOf = (id) => {
  const item = content().cosmeticsById[id];
  return (Boolean(item?.living) && !epicSkinOn(item)) || (item?.switch === 'campBoard' && !campBoardOn());
};
const noSuchThing = () => refuse({ code: 'invalid_cosmetic', message: 'Nie ma takiego przedmiotu.' });

// Saves the cosmetics only on the row as it was read (its version), with
// `spent` Punkty Systemu taken, never below none: a second tap, or a
// change in between, finds the version moved and changes nothing. The
// points won in the game go first, the bought ones last (payments.js in the
// engine, spentFrom): the bought ones never outnumber the rest. `winter`: the
// character's calendar of Szczodre Gody with the price of a piece of the
// winter set just bought (winterBought), or null to leave it as it is.
export async function save(context, session, row, next, spent = 0, winter = null) {
  const db = context.env.DB;
  const result = await db
    .prepare(
      `UPDATE characters SET system_points = system_points - ?, system_points_paid = MAX(0, MIN(system_points_paid, system_points - ?)), cosmetics = ?${winter ? ', winter = ?' : ''}, version = version + 1
       WHERE id = ? AND version = ? AND system_points >= ?`,
    )
    .bind(spent, spent, JSON.stringify(next), ...(winter ? [winter] : []), row.id, row.version, spent)
    .run();
  if (result.meta.changes !== 1) throw characterChanged();
  return loadPlayer(db, session.userId);
}

// POST /api/cosmetics/buy { id, price }: the cosmetic for its Punkty Systemu,
// once; a mount's look only for a character with a mount from the Stajnia.
// The price is the server's at this moment. `price` is the one the player
// agreed to on the page: where it has gone up since (a Friday's discount is
// over at midnight), nothing is bought and the answer tells the new one.
export async function buyCosmetic(context) {
  const { session, player } = await requirePlayer(context);
  const { row } = player;
  const body = await readJson(context.request);
  if (unheardOf(body.id)) throw noSuchThing();
  const stored = cosmeticsOfRow(row);
  const mount = settlementOn() ? mountView(JSON.parse(row.settlement ?? '{}'), content()) : null;
  // A season's cosmetic only in its season: the winter one in December, as the winter camp.
  const season = winterSeason(context.now) ? 'winter' : null;
  // The winter set and an item with days of its own only while on sale, at
  // that sale's price; a standing one cheaper today at its lowered price.
  const sale = limitedGood(body.id, context.now) ?? loweredGood(body.id, context.now);
  const block = cosmeticBlock(body.id, stored, { systemPoints: row.system_points, mount, classId: row.class_id, evolution: row.evolution ?? null, season, sale }, content());
  const item = content().cosmeticsById[body.id];
  const price = sale?.price ?? item?.price;
  const dearer = Number.isInteger(body.price) && price > body.price;
  if (block && !(dearer && block.code === 'not_enough_points')) throw refuse(block);
  if (dearer) throw new ApiError(409, 'dearer', `Obniżka już się skończyła. Teraz ten przedmiot kosztuje ${price} PS.`);
  const after = await save(context, session, row, { ...stored, owned: [...stored.owned, item.id] }, price, winterBought(row, item.id, price, context.now));
  return json({ bought: { id: item.id, name: item.name, price }, character: characterView(after, context.now) });
}

// POST /api/cosmetics/space { kind }: a Rozszerzenie for its Punkty
// Systemu, once and for good (1633 A, 1634 A; data/cosmetics.json, space):
// "bag" the Większy Plecak of this character (a row of bag_space),
// "queue" its Dłuższa kolejka budowy (a row of queue_space), "chest" the
// Większa Skrzynia Konta of its whole account (users.chest_space), from
// the level the Skrzynia Konta opens at. The points go only from the row
// as it was read, the points won in the game first (save), and only while
// the character has no bag or queue of its own, the account no chest: a
// second tap, or another character of the account buying the chest
// meanwhile, changes nothing.
export async function buySpace(context) {
  const { session, player } = await requirePlayer(context);
  const { row } = player;
  const body = await readJson(context.request);
  const block = spaceBlock(body.kind, { systemPoints: row.system_points, level: row.level, bag: player.bagSpace, chest: player.chestSpace, queue: player.queueSpace }, content());
  if (block) throw refuse(block);
  const offer = content().cosmeticSpace[body.kind];
  const db = context.env.DB;
  const pay = 'system_points = system_points - ?, system_points_paid = MAX(0, MIN(system_points_paid, system_points - ?)), version = version + 1';
  // The bag and the queue are the character's, a row of its own; the chest
  // is its account's.
  const own = { bag: 'bag_space', queue: 'queue_space' }[body.kind];
  const unbought = own ? [`NOT EXISTS (SELECT 1 FROM ${own} WHERE character_id = ?)`, row.id] : ['(SELECT chest_space FROM users WHERE id = ?) = 0', session.userId];
  await atomically(db, [
    assertion(db, `(SELECT version FROM characters WHERE id = ?) = ? AND (SELECT system_points FROM characters WHERE id = ?) >= ? AND ${unbought[0]}`, [
      row.id,
      row.version,
      row.id,
      offer.price,
      unbought[1],
    ]),
    db.prepare(`UPDATE characters SET ${pay} WHERE id = ?`).bind(offer.price, offer.price, row.id),
    own
      ? db.prepare(`INSERT INTO ${own} (character_id, bought_at) VALUES (?, ?)`).bind(row.id, context.now)
      : db.prepare('UPDATE users SET chest_space = 1 WHERE id = ?').bind(session.userId),
  ]);
  const after = await loadPlayer(db, session.userId);
  return json({ bought: { kind: body.kind, name: offer.name, price: offer.price }, character: characterView(after, context.now) });
}

// POST /api/cosmetics/wear { kind, id }: an owned cosmetic worn in its
// place, in place of the one there; `id` null takes it off. The kind
// "form" wears a look of evolution, free: the id of the character's class
// or of a form of its line; null, or its current form's id, goes back to
// its current form's look. An outfit and a look of evolution take each
// other off (afterWearing).
export async function wearCosmetic(context) {
  const { session, player } = await requirePlayer(context);
  const body = await readJson(context.request);
  const id = body.id ?? null;
  if (unheardOf(id)) throw noSuchThing();
  const stored = cosmeticsOfRow(player.row);
  const character = { classId: player.row.class_id, evolution: player.row.evolution ?? null };
  const block = wearBlock(body.kind, id, stored, content(), character);
  if (block) throw refuse(block);
  const after = await save(context, session, player.row, afterWearing(body.kind, id, stored, character));
  return json({ character: characterView(after, context.now) });
}

// POST /api/cosmetics/pets { pets, portrait }: the character's own pets that
// go along on its explorations, up to three in the player's order, and the
// one on its portrait, whichever of its own, or null for none; each part
// only when it is given.
export async function choosePets(context) {
  const { session, player } = await requirePlayer(context);
  const { pets, portrait } = await readJson(context.request);
  const stored = cosmeticsOfRow(player.row);
  const block =
    (pets === undefined && portrait === undefined ? petsBlock(undefined, stored, content()) : null) ??
    (pets === undefined ? null : petsBlock(pets, stored, content())) ??
    (portrait === undefined ? null : wearBlock('pet', portrait, stored, content()));
  if (block) throw refuse(block);
  const after = await save(context, session, player.row, { ...stored, ...(pets !== undefined && { pets }), ...(portrait !== undefined && { pet: portrait }) });
  return json({ character: characterView(after, context.now) });
}

// POST /api/cosmetics/name-color { from }: the name in the colour of a frame
// the character has, worn or not (its id), in that of whichever is on its
// portrait ("worn"; none while it wears none), or in its own again (null). A
// page from before the choice sends its switch, { on }, for the last two.
export async function setNameColor(context) {
  const { session, player } = await requirePlayer(context);
  const { on, from } = await readJson(context.request);
  if (on !== undefined && typeof on !== 'boolean') throw new ApiError(400, 'invalid_switch', 'Wybierz: włączony albo wyłączony.');
  const { nameFrame: _, ...wears } = cosmeticsOfRow(player.row);
  const choice = on === undefined ? from : on ? 'worn' : null;
  const named = choice !== null && choice !== 'worn';
  if (named && !(typeof choice === 'string' && content().cosmeticsById[choice]?.kind === 'frame')) throw new ApiError(400, 'invalid_cosmetic', 'Nie ma takiej ramki.');
  if (named && !wears.owned.includes(choice)) throw new ApiError(403, 'not_owned', 'Nie masz tej ramki.');
  const after = await save(context, session, player.row, { ...wears, nameFromFrame: choice === 'worn', ...(named && { nameFrame: choice }) });
  return json({ character: characterView(after, context.now) });
}
