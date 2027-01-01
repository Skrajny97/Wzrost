// The Laboratorium Gildii (the author's 1349 A, 1354, 1387.2 and 1390; the
// engine's guild-laboratory.js has the rules, data/guilds.json `laboratory`
// the numbers and the words; DECISIONS.md, "Nowa Gildia: Laboratorium,
// Skrzynia Sławy i Tablica"), where the Gildia is a board (GUILD_BOARD,
// features.js), in the Siedziba's place (guild-seat.js): eight
// technologies of a guild, each raised by what the members donate to it, as
// the Siedziba's buildings were. Four of them are the Siedziba's buildings
// under their new names, by the same ids, so they keep the very rows of
// guild_seat (all the gold and the resource ever donated) and their levels
// with them: those follow from the donations at the same costs up to the
// 10th level, whenever the board is turned on, and nothing is copied that
// could miss a donation made in between. The new four have rows of their
// own in the same table; the Werbunek's levels give the guild room for more
// members (guilds.js, memberCaps). Every donation is kept with its giver and its week
// (guild_seat_donations, for the members' ranking, 897), in one batch with
// an assertion at its head, as the Siedziba's: the gold and the pieces leave
// the character only while it holds them and is in the guild, and a
// technology takes no more than its top level needs. A level reached is
// told by the guild's Kronika (guild-chronicle.js), once.
//
// The bonuses come with the character (characters.js: guildPerks): where the
// board is on, the Laboratorium's; else the Siedziba's, as before. An
// exploration keeps those of its start (hunts.js), the Kowadło takes those
// of the upgrade (perks.js), a work in a profession those of its start
// (workHaste: professions.js and the professions' own), the camp's
// buildings those of the collection (campShare: camp.js, characters.js).

import {
  guildAnvilDiscount,
  laboratoryBonuses,
  laboratoryEffect,
  laboratoryHuntBonus,
  laboratoryLevelCost,
  laboratoryLevels,
  laboratoryProgress,
  laboratoryTechnologies,
  laboratoryTechnology,
  questPeriod,
  technologyCostTo,
  technologyMaxLevel,
  seatBonuses,
  seatHuntBonus,
  seatLevels,
} from '../engine/index.js';
import { goodsAtHand } from './at-hand.js';
import { assertion } from './atomic.js';
import { characterView, loadPlayer, walletOf } from './characters.js';
import { chestStocks } from './chest.js';
import { content } from './content.js';
import { guildBoardOn } from './features.js';
import { chronicle } from './guild-chronicle.js';
import { keeperDearer } from './guild-keeper.js';
import { mayIn, mayNow, requireRight, rightRefused } from './guild-rights.js';
import { guildPlayer, requireMember } from './guild-trials.js';
import { ApiError, json, readJson } from './http.js';
import { numberText } from './i18n.js';
import { mountFor } from './mounts.js';

const lab = () => content().guilds.laboratory;
const seat = () => content().guilds.seat;
// The Laboratorium's words: the Siedziba's, with its own in their place.
const words = () => ({ ...seat().texts, ...lab().texts, errors: { ...seat().texts.errors, ...lab().texts.errors } });
const errors = () => words().errors;
const filled = (text, vars) => text.replace(/\{(\w+)\}/g, (_, name) => String(vars[name] ?? ''));
const number = (value) => numberText(value);
const path = (id) => `$."${id}"`;
const changed = () => new ApiError(409, 'changed', errors().changed);
const minLevel = () => content().community.trade.minLevel;

function requireBoard() {
  if (!guildBoardOn()) throw new ApiError(404, 'not_found', 'Nie znaleziono.');
}

// --- The bonuses ---------------------------------------------------------

// The guild's levels and bonuses for a character, from the donations to its
// guild's rows (guildSeatSql, by id: { gold, resource }), as characters.js
// loads them: where the board is on, the Laboratorium's (its technologies'
// levels, its bonuses and those an exploration takes along); else the
// Siedziba's, its four bonuses and nothing of the new ones.
export function guildPerks(donated) {
  if (guildBoardOn()) {
    const levels = laboratoryLevels(donated, content());
    return { levels, bonuses: laboratoryBonuses(levels, content()), hunt: laboratoryHuntBonus(levels, content()) };
  }
  const levels = seatLevels(donated, content());
  return { levels, bonuses: { ...seatBonuses(levels, content()), materials: 0, work: 0, camp: 0, classXp: 0 }, hunt: seatHuntBonus(levels, content()) };
}

// The Kowadło's discount for a character (as loaded by loadPlayer) after
// another one (`discount`, the Bractwo Kowali's, 590): the guild's off what
// that leaves, never past the half (guildAnvilDiscount).
export const anvilDiscountWith = (player, discount) => guildAnvilDiscount(discount, player.guildBonuses?.anvil ?? 0, content());

// How much sooner a work in a profession the character (or its Awatar) begins
// now is done: the Mechanika's share and its mount's (`work`, stable.js in the
// engine) added up, so that the two the screens tell make the one they count
// with; none of a Kultywacja's (`kind`), which is no profession.
export const workHaste = (player, kind = null) => (kind === 'cultivation' ? 0 : Math.round(((player.guildBonuses?.work ?? 0) + (mountFor(player.row)?.work ?? 0)) * 10000) / 10000);

// The Gospodarka's share more of what a camp's production building gives
// at its collection: of the resources' buildings, not the Staw Midasa's
// gold.
export const campShare = (player, building) => (building?.effect?.resource && building.effect.resource !== 'gold' ? (player.guildBonuses?.camp ?? 0) : 0);

// --- The Laboratorium's page --------------------------------------------

// "5000 złota", "300 drewna": gold, or pieces of the technology's resource.
const goldText = (count) => filled(words().goldAmount, { count: number(count) });
const resourceText = (technology, count) => filled(words().resourceAmount, { count: number(count), genitive: content().resourcesById[technology.resource].genitive });

// "5000 złota i 300 drewna": what a donation gives, the parts above nothing.
function amountsText(technology, gold, resource) {
  const parts = [gold > 0 && goldText(gold), resource > 0 && resourceText(technology, resource)].filter(Boolean);
  return parts.length === 2 ? filled(words().both, { first: parts[0], second: parts[1] }) : parts[0];
}

// The card's words, with the rules' numbers filled in (all but the answers'
// errors): the Werbunek's too, its top level, the most members it brings a
// guild to and the levels of the others its levels cost as.
function cardTexts() {
  const { maxLevel, boostFrom, costGrowth } = lab();
  const { errors: _, ...texts } = words();
  const first = laboratoryLevelCost(1, content());
  const last = laboratoryLevelCost(maxLevel, content());
  const recruitment = laboratoryTechnologies(content()).find((technology) => technology.bonus === 'members');
  const recruitMax = technologyMaxLevel(recruitment, content());
  const recruitFrom = recruitment?.costFrom ?? 1;
  const vars = {
    max: maxLevel,
    boost: boostFrom,
    growth: Math.round((costGrowth - 1) * 100),
    firstGold: number(first.gold),
    firstResource: number(first.resource),
    lastGold: number(last.gold),
    lastResource: number(last.resource),
    level: minLevel(),
    recruitMax,
    recruitSize: content().guilds.size + (recruitment ? recruitment.perLevel * recruitMax : 0),
    recruitFrom,
    recruitTo: recruitFrom + recruitMax - 1,
  };
  return { ...texts, how: texts.how.map((line) => filled(line, vars)), donateLevel: filled(texts.donateLevel, vars) };
}

// The donations to a guild's technologies, by id ({ gold, resource }), and
// those marked as preferred: the Siedziba's rows.
async function rowsOf(db, guildId) {
  const { results } = await db.prepare('SELECT building_id, gold, resource, preferred FROM guild_seat WHERE guild_id = ?').bind(guildId).all();
  return {
    donated: Object.fromEntries(results.map((row) => [row.building_id, { gold: row.gold, resource: row.resource }])),
    preferred: new Set(results.filter((row) => row.preferred).map((row) => row.building_id)),
  };
}

// The Laboratorium in a rage of the guild's Opiekun (guild-keeper.js): `dear` times
// the gold and the resource for the same level, so what is collected stands for
// as large a part of it as before, and a donation counts for that much less.
function atPrice(progress, dear) {
  if (dear === 1) return progress;
  const up = ({ gold, resource }) => ({ gold: Math.ceil(gold * dear), resource: Math.ceil(resource * dear) });
  const down = ({ gold, resource }) => ({ gold: Math.floor(gold * dear), resource: Math.floor(resource * dear) });
  const { next, room } = progress;
  return { ...progress, room: up(room), next: next && { ...next, cost: up(next.cost), collected: down(next.collected), surplus: down(next.surplus) } };
}

// The Laboratorium for the page, in the Siedziba's shape (guild-seat.js,
// seatView; src/client/guild-seat.js draws both): each technology (as
// `buildings`) with its icon (`art`), its level, what it gives every member
// now and at its next level, that level's cost with what is collected for
// it and the surplus beyond, the most that can still be donated, its mark
// and what the character holds of its gold and resource, with what lies of the
// resource in the Skrzynia Konta; whether the
// character may mark (its right "laboratory", guild-rights.js); the guild's bonuses, in
// a line of words too; the quick amounts and the words.
async function labView(db, player, guild, now) {
  const wallet = walletOf(player.row);
  const [{ donated, preferred }, chest, dearer] = await Promise.all([rowsOf(db, guild.id), chestStocks(db, player.row.user_id, player.row), keeperDearer(db, guild.id, now)]);
  const technologies = laboratoryTechnologies(content()).map((technology) => {
    const progress = atPrice(laboratoryProgress(donated[technology.id], content(), technology), 1 + dearer);
    const resource = content().resourcesById[technology.resource];
    return {
      id: technology.id,
      name: technology.name,
      accusative: technology.accusative,
      art: technology.art,
      resource: { id: resource.id, name: resource.name, genitive: resource.genitive },
      level: progress.level,
      maxLevel: progress.maxLevel,
      effect: laboratoryEffect(technology, progress.level, content()),
      nextEffect: progress.next && laboratoryEffect(technology, progress.next.level, content()),
      next: progress.next,
      room: progress.room,
      preferred: preferred.has(technology.id),
      have: { gold: wallet.gold, resource: wallet[technology.resource] ?? 0, inChest: chest?.resource?.[technology.resource] ?? 0 },
    };
  });
  return {
    guild: { name: guild.name, tag: guild.tag },
    canMark: mayIn(guild, 'laboratory', now),
    locked: player.row.level < minLevel(),
    buildings: technologies,
    bonuses: laboratoryBonuses(Object.fromEntries(technologies.map((technology) => [technology.id, technology.level])), content()),
    rules: { maxLevel: lab().maxLevel, quick: seat().quick },
    ...(dearer > 0 && { dearer: filled(content().keeper.texts.laboratory, { percent: Math.round(dearer * 100) }) }),
    texts: cardTexts(),
  };
}

// GET /api/guild/laboratory: outside a guild, only the card's words.
export async function getGuildLaboratory(context) {
  requireBoard();
  const { player, guild, db } = await guildPlayer(context, errors());
  if (!guild) return json({ guild: null, texts: cardTexts() });
  return json(await labView(db, player, guild, context.now));
}

// The technology a request names.
function technologyOf(body) {
  const technology = typeof body.buildingId === 'string' ? laboratoryTechnology(body.buildingId, content()) : null;
  if (!technology) throw new ApiError(400, 'invalid_building', errors().noBuilding);
  return technology;
}

// A donation past the technology's top level: how much more it takes, or,
// with none, that it has enough of it (`genitive`: "złota", "drewna").
const tooMuch = (room, genitive, roomText) =>
  room > 0
    ? new ApiError(409, 'too_much', filled(errors().tooMuch, { room: roomText }))
    : new ApiError(409, 'too_much', filled(words().enough, { what: genitive.charAt(0).toUpperCase() + genitive.slice(1) }));

// An amount of a donation from a request: a whole number from 0 up; none
// given is 0.
function amountOf(value) {
  if (value === undefined || value === null) return 0;
  if (!Number.isInteger(value) || value < 0) throw new ApiError(400, 'invalid_amount', errors().invalidAmount);
  return value;
}

// POST /api/guild/laboratory/donate { buildingId, gold, resource }: a member
// gives gold and pieces of the technology's resource to the technology it
// picks, at least one of them, no more than it holds (of the resource with
// what lies in the Skrzynia Konta, at-hand.js; a player, 28.12.2026) and than the
// technology can still take below its top level. The level follows from all
// the donations to it, the surplus of a level carried over to the next; a
// level reached is told in the answer's words, and by the guild's
// Kronika, once a level, after the donation.
export async function donateToLaboratory(context) {
  requireBoard();
  const { session, player, guild, db } = await requireMember(context, errors());
  if (player.row.level < minLevel()) throw new ApiError(403, 'seat_level', cardTexts().donateLevel);
  const body = await readJson(context.request);
  const technology = technologyOf(body);
  const gold = amountOf(body.gold);
  const resource = amountOf(body.resource);
  if (gold + resource === 0) throw new ApiError(400, 'nothing', errors().nothing);
  const hand = await goodsAtHand(db, player, resource > 0 ? [{ kind: 'resource', ids: [technology.resource], count: resource }] : [], context.now);
  const { row } = hand.player;
  const wallet = walletOf(row);
  const held = wallet[technology.resource] ?? 0;
  if (gold > wallet.gold) throw new ApiError(409, 'not_enough', filled(errors().notEnough, { have: goldText(wallet.gold) }));
  if (resource > held) throw new ApiError(409, 'not_enough', filled(errors().notEnough, { have: resourceText(technology, held) }));
  const before = (await db.prepare('SELECT gold, resource FROM guild_seat WHERE guild_id = ? AND building_id = ?').bind(guild.id, technology.id).first()) ?? { gold: 0, resource: 0 };
  const dear = 1 + (await keeperDearer(db, guild.id, context.now));
  const progress = atPrice(laboratoryProgress(before, content(), technology), dear);
  // What of it counts for the technology.
  const kept = { gold: Math.floor(gold / dear), resource: Math.floor(resource / dear) };
  if (!progress.next) throw new ApiError(409, 'top', errors().top);
  if (gold > progress.room.gold) throw tooMuch(progress.room.gold, words().goldGenitive, goldText(progress.room.gold));
  if (resource > progress.room.resource) {
    throw tooMuch(progress.room.resource, content().resourcesById[technology.resource].genitive, resourceText(technology, progress.room.resource));
  }
  const top = technologyCostTo(technology, technologyMaxLevel(technology, content()), content());
  const onRow = (column) => `COALESCE((SELECT ${column} FROM guild_seat WHERE guild_id = ? AND building_id = ?), 0)`;
  const taken = [gold > 0 && 'gold = gold - ?', resource > 0 && 'resources = json_set(resources, ?, COALESCE(json_extract(resources, ?), 0) - ?)'].filter(Boolean);
  const takenBinds = [...(gold > 0 ? [gold] : []), ...(resource > 0 ? [path(technology.resource), path(technology.resource), resource] : [])];
  await hand.run(
    [
      assertion(
        db,
        `(SELECT gold FROM characters WHERE id = ?) >= ?
         AND COALESCE((SELECT json_extract(resources, ?) FROM characters WHERE id = ?), 0) >= ?
         AND EXISTS (SELECT 1 FROM guild_members WHERE character_id = ? AND guild_id = ?)
         AND ${onRow('gold')} + ? <= ? AND ${onRow('resource')} + ? <= ?`,
        [row.id, gold, path(technology.resource), row.id, resource, row.id, guild.id, guild.id, technology.id, kept.gold, top.gold, guild.id, technology.id, kept.resource, top.resource],
      ),
      db.prepare(`UPDATE characters SET ${taken.join(', ')}, version = version + 1 WHERE id = ?`).bind(...takenBinds, row.id),
      db
        .prepare(
          `INSERT INTO guild_seat (guild_id, building_id, gold, resource) VALUES (?, ?, ?, ?)
           ON CONFLICT (guild_id, building_id) DO UPDATE SET gold = gold + excluded.gold, resource = resource + excluded.resource`,
        )
        .bind(guild.id, technology.id, kept.gold, kept.resource),
      // Who gave it, and in which week (the members' ranking, 897).
      db
        .prepare(
          `INSERT INTO guild_seat_donations (guild_id, character_id, week, building_id, gold, resource) VALUES (?, ?, ?, ?, ?, ?)
           ON CONFLICT (guild_id, character_id, week, building_id) DO UPDATE SET gold = gold + excluded.gold, resource = resource + excluded.resource`,
        )
        .bind(guild.id, row.id, questPeriod('weekly', context.now, content()).key, technology.id, gold, resource),
    ],
    changed,
  );
  const after = await loadPlayer(db, session.userId);
  const view = await labView(db, after, guild, context.now);
  const level = view.buildings.find((one) => one.id === technology.id).level;
  if (level > progress.level) {
    await chronicle(db, guild.id, 'laboratory', { technology: technology.id, level }, context.now, { characterId: row.id, once: `laboratory:${technology.id}:${level}` }).run();
  }
  const text = [
    filled(words().donated, { name: technology.accusative, amounts: amountsText(technology, gold, resource) }),
    level > progress.level && filled(words().raised, { name: technology.name, level }),
  ]
    .filter(Boolean)
    .join(' ');
  return json({ ...view, text, character: characterView(after, context.now), ...hand.told });
}

// POST /api/guild/laboratory/prefer { buildingId, preferred }: one who may
// marks a technology as preferred, or takes the mark off, and the
// members see it; the only thing anybody decides for the others in the
// Laboratorium, as in the Siedziba (616 A). Saved only while the one who asks
// still may.
export async function preferInLaboratory(context) {
  requireBoard();
  const { player, guild, db } = await requireMember(context, errors());
  const refused = () => new ApiError(403, 'not_allowed', errors().notAllowed);
  requireRight(guild, 'laboratory', context.now, refused);
  const body = await readJson(context.request);
  const technology = technologyOf(body);
  if (typeof body.preferred !== 'boolean') throw new ApiError(400, 'invalid_mark', errors().invalidMark);
  const may = mayNow('laboratory', player.row.id, guild.id, context.now);
  const marked = await db
    .prepare(
      `INSERT INTO guild_seat (guild_id, building_id, preferred)
       SELECT ?, ?, ? WHERE ${may.sql}
       ON CONFLICT (guild_id, building_id) DO UPDATE SET preferred = excluded.preferred`,
    )
    .bind(guild.id, technology.id, body.preferred ? 1 : 0, ...may.binds)
    .run();
  if (marked.meta.changes !== 1) throw rightRefused('laboratory', refused);
  return json({ ...(await labView(db, player, guild, context.now)), text: filled(body.preferred ? words().preferredOn : words().preferredOff, { name: technology.name }) });
}
