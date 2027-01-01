// @ts-check
// Podbój, the Ziemie Niczyje of the new Gildia (1415–1428; data/guilds.json
// `conquest`; src/server/conquest.js; DECISIONS.md, "Nowa Gildia: Podbój"):
// nine kinds of territories, each copy the System's, kept by its guardian,
// or a guild's for 24 hours. The rules, pure, the seeds and the moments the
// server's:
//   - copies: one of each kind for every started `guildsPerCopy` guilds with
//     `minActive` members active in the last `activeDays` days (1427 C);
//   - a guardian: a creature of the game (kind.monster) with HP for each of
//     the active members of the guild that strikes it (1425 A): `kind.attacks`
//     of each one's real attacks, by their strength as the Leże measures it;
//     every guild strikes its own bar, each member at its own level, as a boss
//     of the Leże (gateFight);
//   - the defenders: three echoes of the holding guild's members, those who
//     dealt the guardian the most (after a takeover, who broke the echoes),
//     topped up with the strongest active members (1426 A); fought in duels
//     of the Arena, or, where CONQUEST_BARS is on (features.js; the author,
//     22.12.2026: „pokonywanie tych 3 postaci graczy odbywa się tak samo jak
//     pokonywanie potwora danego terytorium, czyli zbijanie paska hp”), each
//     with a bar of its card's HP for every guild that strikes it, struck in
//     the same duels, what one takes off staying off for the next
//     (conquestDefenderFight);
//   - the loot (1424 A with the author's note), at the member's character
//     level, measured in hours: a whole hold of holdHours has as many hours of
//     the territory's package (`minutes` of the matching pursuit, the
//     Ołtarz's materials, the Kuźnia's parts, the Obelisk's scrolls). Since
//     0.8.124 (4032-A, a player's word of 30.12.2026 on the chests of short
//     holds) `taking` of them come for the taking alone, to every member there
//     is then, three times a member's day at most and each time for another
//     kind, the rest evenly for the hours held while the member was in the guild,
//     and `attack` besides for each attack of one's own, won or lost
//     (conquestShares). After `bonusHours` in a row comes the bonus: a rare
//     piece of the Ołtarz, the Kuźnia and the Kopalnia, more loot of the
//     others. A member has a chest for each kind of territory: it gathers all
//     that and opens once it has `least` hours of loot in it (conquestWaiting),
//     what it holds drawn then (conquestChest).

import { simulateFight } from './combat.js';
import { combatantView, playerCombatant } from './combatant.js';
import { crewHpGrowth, gateFight, gateTypical } from './guild-gate.js';
import { expectedExploration, placeMaterialWeights } from './hunt.js';
import { stackKey } from './crafting.js';
import { herbsPerHour, professionState } from './professions.js';
import { fishPerHour } from './fishing.js';
import { cropsPerHour } from './farming.js';
import { knownMinerals, mineralsPerHour, veinGoldPerHour } from './mining.js';
import { areaOfLevel } from './land.js';
import { duelist } from './pvp-arena.js';
import { countEvents, createRng } from './rng.js';

/** @typedef {Record<string, any>} Content The game's data, as content.js builds it. */
/** @typedef {{ id: string, name: string, monster: string, attacks: number, rare?: boolean, yield?: number, veinsMinutes?: number, timePoints?: { chance: number, min: number, max: number }, area: number[] }} TerritoryKind */
/** @typedef {{ rarity: string, share: number }} RarityShare One of the rarities a piece may come at, and how often it does. */
/** @typedef {{ kind: string, id: string | null, name: string, count: number, odds?: RarityShare[] }} LootEntry A piece of loot: its kind, its id and name, how many (an hour, or in a chest), and the odds of its rarity where it is drawn. */
/** @typedef {{ taking: number, hour: number, attack: number, least: number }} Shares What brings a territory's loot, in hours of it (conquestHourly). */
/** @typedef {{ id: number, kind: string, copy: number, hours: number, bonus: number, source?: string, loot?: number | null }} LootRow A row of the loot a member waits for (conquest_chests). */
/** @typedef {{ gold: number, resources: Record<string, number>, materials: Record<string, number>, parts: Record<string, number>, minerals: Record<string, number>, herbs: Record<string, number>, pantry: Record<string, number>, scrolls: Record<string, number>, timePoints?: number }} Goods */

const HOUR = 3600000;

/**
 * @param {Content} content
 */
export const conquestRules = (content) => content.guilds.conquest;

/**
 * @param {string} id
 * @param {Content} content
 * @returns {TerritoryKind | null}
 */
export const conquestKind = (id, content) => conquestRules(content).kinds.find((/** @type {TerritoryKind} */ kind) => kind.id === id) ?? null;

const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];

// A territory's name: its kind's and its copy's number, "Kopalnia II".
/**
 * @param {string} kindId
 * @param {number} copy
 * @param {Content} content
 * @returns {string}
 */
export const conquestTerritoryName = (kindId, copy, content) => `${conquestKind(kindId, content)?.name ?? kindId} ${ROMAN[copy - 1] ?? String(copy)}`;

// How many copies of each kind the map has for `qualifying` guilds (those
// with minActive active members): one for every started guildsPerCopy, at
// least one.
/**
 * @param {number} qualifying
 * @param {Content} content
 * @returns {number}
 */
export const conquestCopies = (qualifying, content) => Math.max(1, Math.ceil(Math.max(0, qualifying) / conquestRules(content).guildsPerCopy));

// Whether a kind has more copies on the map than it should (`copies` of
// them, for `qualifying` guilds): one of them is to go.
/**
 * @param {{ copies: number, qualifying: number }} kind
 * @param {Content} content
 * @returns {boolean}
 */
export const conquestSurplus = ({ copies, qualifying }, content) => copies > conquestCopies(qualifying, content);

// When a territory taken at `now` goes back to the System: holdHours later,
// but one taken from another guild (`endsAt`, its clock then; null from the
// System) while its kind has a copy too many (`surplus`) keeps the clock it
// had. Only a free copy goes from the map, so with a new clock at every
// taking a surplus one stayed for as long as guilds took it from each other
// (the author, 22.12.2026: „juz od dluzszego czasu - nie wiem czy to nie
// jakiś exploit”).
/**
 * @param {{ now: number, endsAt: number | null, surplus: boolean }} taking
 * @param {Content} content
 * @returns {number}
 */
export function conquestEndsAt({ now, endsAt, surplus }, content) {
  const whole = now + conquestRules(content).holdHours * HOUR;
  return surplus && endsAt !== null ? Math.min(endsAt, whole) : whole;
}

// A guild's bar of a guardian of `kind`: kind.attacks real attacks of each
// active member (`strengths`, how hard each hits against the usual of its
// level, gateStrength; one usual member for none), in HP at the guild's
// `level`, grown for the classes of the day and the podcięcia as the bars of
// the Leże (crewHpGrowth); at least `leastAttacks` usual attacks, however small
// the guild. Until 27.12.2026 it came from the average level and the damage of
// long ago, and one attack of the strongest member took all of it (the author:
// „3733 i 3734 wzmacniaj”); then until 0.8.103 it was some forty attacks, while
// three took a territory from another guild (the author, 29.12.2026: „Strażnicy
// Podboju nie mogą być tak silni, skoro graczy tak łatwo tłuc”).
/**
 * @param {{ strengths: number[], level: number, kind: TerritoryKind }} guild
 * @param {Content} content
 * @returns {number}
 */
export function conquestGuardianHp({ strengths, level, kind }, content) {
  const counted = strengths.length > 0 ? strengths : [1];
  const sum = counted.reduce((total, one) => total + one, 0);
  const attacks = Math.max(conquestRules(content).leastAttacks, kind.attacks * sum);
  return Math.max(1, Math.round(attacks * gateTypical(Math.max(1, level), content) * crewHpGrowth(counted.length, content)));
}

// The place a guardian fights in (its region's trait counts, as the
// Bestia's): an area whose champion it is, else one of the region whose
// elite it is, else the first.
/**
 * @param {string} monsterId
 * @param {Content} content
 * @returns {string}
 */
export function conquestGuardianArea(monsterId, content) {
  const champion = content.areas.find((/** @type {{ champion?: string }} */ area) => area.champion === monsterId);
  if (champion) return champion.id;
  const region = content.regions.find((/** @type {{ elite?: string }} */ one) => one.elite === monsterId);
  const area = region && content.areas.find((/** @type {{ regionId: string }} */ one) => one.regionId === region.id);
  return (area ?? content.areas[0]).id;
}

// An attack on a guardian (`guardian`: its monster, level, HP left and
// most HP): a fight at the character's own level, as with a boss of the Leże
// (gateFight), so a member of a low level takes as much off the bar as one of
// a high one; with the attack's power (Cios or podcięcie, the class of the
// day, the rally) and the Encyklopedia's trophies. The damage, whether it
// fell, and the fight.
/**
 * @param {{ character: Record<string, any>, equipped: Record<string, any>[], name: string, guardian: { monsterId: string, level: number, hp: number, maxHp: number }, seed: unknown, trophies?: Record<string, any>, power?: number }} attack
 * @param {Content} content
 */
export function conquestGuardianFight({ character, equipped, name, guardian, seed, trophies = {}, power = 1 }, content) {
  const boss = { ...guardian, areaId: conquestGuardianArea(guardian.monsterId, content) };
  return gateFight({ character, equipped, name, boss, seed: `${seed}:conquest`, trophies, power, big: false }, content);
}

// The defenders of a territory taken (1426 A): those who dealt its
// guardian the most (`hits`: character id and damage, or the echoes'
// breakers, each counted once), then the strongest active members, then
// the strongest of the others, `count` of them at most.
/**
 * @param {{ hits: { characterId: number, damage: number }[], members: { id: number, level: number, active: boolean }[] }} guild
 * @param {number} count
 * @returns {number[]}
 */
export function conquestDefenders({ hits, members }, count) {
  const by = new Map();
  for (const hit of hits) by.set(hit.characterId, (by.get(hit.characterId) ?? 0) + hit.damage);
  const inGuild = new Set(members.map((member) => member.id));
  const first = [...by.entries()]
    .filter(([id]) => inGuild.has(id))
    .sort((a, b) => b[1] - a[1] || a[0] - b[0])
    .map(([id]) => id);
  const rest = [...members].sort((a, b) => Number(b.active) - Number(a.active) || b.level - a.level || a.id - b.id).map((member) => member.id);
  return [...new Set([...first, ...rest])].slice(0, count);
}

// --- The defenders' bars (CONQUEST_BARS) ----------------------------------

// The most HP a character has in a fight, that of its card: a defender's
// bar for each guild that strikes it, as it is on the Arena, with nothing
// added or evened out (the author, 22.12.2026: „Wszystko ma być tak jak
// rzeczywiście jest - żadnego skalowania, zwyczajnie tak jak na Arenie
// liczone.”).
/**
 * @param {import('./pvp-arena.js').Fighter} fighter
 * @param {Content} content
 * @returns {number}
 */
export const conquestCardHp = ({ character, equipped, name }, content) => playerCombatant(/** @type {any} */ ({ character, equipped, name }), content).maxHp;

// An attack on a defender of a held territory, `bar` its bar for the
// attacker's guild (the HP left and the most HP): a duel of the Arena
// (arenaDuel: the two characters as they are, the same tempo, rules and most
// moves), the attacker at full HP, the defender with what is left on its
// bar, as the territory's guardian. The defender's HP in the fight is the
// bar's, so gear it takes off after the hold began never makes the bar last
// longer. `power` is the attack's as at the guardian (the class of the day,
// the rally, Cios or podcięcie, guild-strike.js). The bar stays at the defender's lowest point in the fight: it heals and
// rises in it as on the Arena, but not on the bar, or weak attackers in a row
// would never take a healer (tools/conquest-sim.mjs --healing). `won`: true
// when the defender was down at the end, false when the attacker was, null
// when the moves ran out.
/**
 * @param {{ attacker: import('./pvp-arena.js').Fighter, defender: import('./pvp-arena.js').Fighter, bar: { hp: number, maxHp: number }, seed: unknown, power?: number }} attack
 * @param {Content} content
 * @param {{ record?: boolean }} [options]
 */
export function conquestDefenderFight({ attacker, defender, bar, seed, power = 1 }, content, { record = true } = {}) {
  const own = duelist(attacker, 'a0', 'ally', content);
  /** @type {Record<string, any>} */
  const ally = power === 1 ? own : { ...own, damageScale: own.damageScale * power };
  /** @type {Record<string, any>} */
  const foe = { ...duelist(defender, 'e0', 'enemy', content), maxHp: bar.maxHp, hp: bar.hp };
  // combat.js is not checked yet.
  const fight = simulateFight(/** @type {any} */ ({ allies: [ally], enemies: [foe], rng: createRng(`arena:${seed}`), content, record, lows: true, maxActions: content.balance.combat.attackMoves }));
  /** @type {number} */
  const left = fight.lowest[foe.id];
  return {
    damage: bar.hp - left,
    left,
    fallen: left <= 0,
    ended: /** @type {{ hp: number }} */ (fight.units.find((/** @type {{ id: string }} */ unit) => unit.id === foe.id)).hp,
    won: /** @type {boolean | null} */ (fight.won),
    actions: fight.actions,
    replay: {
      won: fight.won,
      ...(fight.won === null && { over: true }),
      allies: [combatantView(ally, foe, content)],
      enemies: [combatantView(foe, ally, content)],
      events: fight.events,
    },
  };
}

// How far each guild has got with a territory's defenders (`bars`, theirs:
// a guild, the HP left and the most HP of one defender's bar), the furthest
// first: the share of the three bars knocked off and how many are empty.
/**
 * @param {{ guildId: number, hp: number, maxHp: number }[]} bars
 * @returns {{ guildId: number, share: number, down: number }[]}
 */
export function conquestAssaults(bars) {
  /** @type {Map<number, { hp: number, maxHp: number, down: number }>} */
  const by = new Map();
  for (const { guildId, hp, maxHp } of bars) {
    const sum = by.get(guildId) ?? { hp: 0, maxHp: 0, down: 0 };
    by.set(guildId, { hp: sum.hp + hp, maxHp: sum.maxHp + maxHp, down: sum.down + (hp <= 0 ? 1 : 0) });
  }
  return [...by.entries()]
    .map(([guildId, { hp, maxHp, down }]) => ({ guildId, share: maxHp > 0 ? (maxHp - hp) / maxHp : 0, down }))
    .filter((one) => one.share > 0)
    .sort((a, b) => b.share - a.share || a.guildId - b.guildId);
}

// The race for a free territory (1435 B), as a guild sees it: how many other
// guilds strike its guardian, and the largest share of its bar one of them
// has knocked off.
/**
 * @param {{ guildId: number, hp: number, maxHp: number }[]} bars
 * @param {number} guildId
 */
export function conquestRace(bars, guildId) {
  const others = bars.filter((bar) => bar.guildId !== guildId && bar.hp < bar.maxHp);
  const leader = others.reduce((best, bar) => Math.max(best, bar.maxHp > 0 ? (bar.maxHp - bar.hp) / bar.maxHp : 0), 0);
  return { others: others.length, leader };
}

// The hours of a hold (from `from` to `to`) each member of the guild was
// in it (`members`: its id and when it joined), and whether the bonus came
// with them: the guild held it bonusHours in a row, and the member was in
// it for bonusHours of them. A member who joined after it ended gets none.
// What the hours are worth is conquestShares' `hour`.
/**
 * @param {{ from: number, to: number, members: { id: number, joinedAt: number }[] }} hold
 * @param {Content} content
 */
export function conquestPayout({ from, to, members }, content) {
  const { bonusHours } = conquestRules(content);
  const whole = (to - from) / HOUR;
  return members
    .map((member) => {
      const hours = Math.max(0, (to - Math.max(from, member.joinedAt)) / HOUR);
      return { id: member.id, hours: Math.round(hours * 100) / 100, bonus: whole >= bonusHours && hours >= bonusHours };
    })
    .filter((member) => member.hours > 0);
}

// What brings a member a territory's loot, in hours of it (4032-A; the
// author's „plus” of 1.01.2027 raised the hour itself): the taking, an hour of
// the hold, an attack of one's own, and how many hours of loot open a chest. The
// taking and the hours of a whole hold make up its holdHours.
/**
 * @param {Content} content
 * @returns {Shares}
 */
export function conquestShares(content) {
  const { holdHours, package: loot } = conquestRules(content);
  return { taking: loot.taking, hour: (holdHours - loot.taking) / holdHours, attack: loot.attack, least: loot.least };
}

// The hours of loot a row of a member's chests is worth. A row from before
// 0.8.124 has none written down: an hour held was an hour of loot then, and a
// taking brought nothing. It is worth what the hold would bring now, never
// less than it was.
/**
 * @param {{ hours: number, loot?: number | null }} row
 * @param {Content} content
 * @returns {number}
 */
export function conquestWorth({ hours, loot = null }, content) {
  const { taking, hour } = conquestShares(content);
  return loot ?? taking + hour * hours;
}

// A member's chests from the rows waiting for it (4032-A: „Koniec pustych
// skrzyń”): one for each kind of territory, with the hours of loot gathered in
// it (`loot`), what they came from (the takings, the hours held and its
// attacks), the bonuses in it, and whether it has enough to open (`ready`): a
// smaller one waits for more of its kind. The kinds in the order of the map.
/**
 * @param {LootRow[]} rows
 * @param {Content} content
 */
export function conquestWaiting(rows, content) {
  const { least } = conquestShares(content);
  return conquestRules(content)
    .kinds.map((/** @type {TerritoryKind} */ kind) => ({ kind: kind.id, own: rows.filter((row) => row.kind === kind.id) }))
    .filter((/** @type {{ own: LootRow[] }} */ { own }) => own.length > 0)
    .map((/** @type {{ kind: string, own: LootRow[] }} */ { kind, own }) => {
      const loot = own.reduce((sum, row) => sum + conquestWorth(row, content), 0);
      const of = (/** @type {string} */ source) => own.filter((row) => (row.source ?? 'hold') === source);
      return {
        kind,
        ids: own.map((row) => row.id),
        loot,
        ready: loot >= least - 1e-6,
        takings: of('taking').length,
        hours: Math.round(of('hold').reduce((sum, row) => sum + row.hours, 0) * 100) / 100,
        attacks: of('attack').length,
        bonuses: own.reduce((sum, row) => sum + row.bonus, 0),
      };
    });
}

// The odds of a piece that is the rarer of `draws` drawn by `odds` (the
// author, 1.01.2027, of all the loot here but the professions': „zwiększone
// ilości (…) i ich rzadkość (…) około 2-krotnie”): with two draws a rare one
// comes nearly twice as often, and none ever more often than always.
/**
 * @param {RarityShare[]} odds
 * @param {number} draws
 * @param {Content} content
 * @returns {RarityShare[]}
 */
export function rarerOdds(odds, draws, content) {
  const sorted = [...odds].filter((one) => one.share > 0).sort((a, b) => rank(a.rarity, content) - rank(b.rarity, content));
  let below = 0;
  return sorted.map(({ rarity, share }) => {
    const from = below;
    below = Math.min(1, below + share);
    return { rarity, share: below ** draws - from ** draws };
  });
}

// The level a profession counts at for a character of `level`: its own, at
// most the professions' last.
/**
 * @param {number} level
 * @param {Content} content
 */
const craftLevel = (level, content) => Math.min(level, ...['herbalism', 'fishing', 'farming', 'mining'].map((id) => content.professionsById[id]?.maxLevel ?? level));

// The profession that finds a territory's goods: the Puszcza's herbs, the
// Jezioro's fish, the Łany's crops and the Kopalnia's minerals.
/** @type {Record<string, string>} */
const FINDS = { forest: 'herbalism', lake: 'fishing', fields: 'farming', mine: 'mining' };

// The level up to which a member knows a territory's goods: that of its
// profession (#463, 18.12.2026; the author: „Niech skrzynie z Podbojów dają
// wieksze ilości (np. ziół czy kruszców) ale tylko te które gracz ma już
// odkryte przy pomocy Profesji”), 1 for one never practised, as the
// profession's own screen knows them (knownHerbs and the others).
/**
 * @param {string} kindId
 * @param {Record<string, any>} professions the character's, as kept (professionState)
 */
const knownLevel = (kindId, professions) => professionState(professions, FINDS[kindId]).level;

// The profession whose goods a territory of `kindId` gives (#463), null for
// the others.
/**
 * @param {string} kindId
 * @returns {string | null}
 */
export const conquestProfession = (kindId) => FINDS[kindId] ?? null;

// The rarity index of an id.
/**
 * @param {string} id
 * @param {Content} content
 */
const rank = (id, content) => content.rarities.findIndex((/** @type {{ id: string }} */ rarity) => rarity.id === id);

// The goods of a profession known up to `known` (the member's level in it,
// knownLevel): the three rarest by name, then the others together, `share`
// of an hour of the profession at `level` gathering all of them, the hour
// shared evenly among them, as the profession shared it before 0.8.49
// (3044; #419: before 0.8.4 each good had the whole share, so a held
// Puszcza, Jezioro or Łany gave as much as hours of the profession; `other`:
// the words of the others). Fewer goods known, more of each (#463).
/**
 * @param {string} kind
 * @param {{ id: string, name: string, level: number }[]} list
 * @param {(good: any, level: number, content: Content) => number} perHour
 * @param {number} level
 * @param {number} share
 * @param {string} other
 * @param {Content} content
 * @param {number} [knownUpTo]
 * @returns {LootEntry[]}
 */
function professionGoods(kind, list, perHour, level, share, other, content, knownUpTo = level) {
  const known = list.filter((good) => good.level <= knownUpTo);
  const each = known.length > 0 ? share / known.length : 0;
  const rarest = known.slice(-3).reverse();
  const rest = known.slice(0, -3).reduce((sum, good) => sum + perHour(good, level, content), 0) * each;
  return [...rarest.map((good) => ({ kind, id: good.id, name: good.name, count: perHour(good, level, content) * each })), ...(rest > 0 ? [{ kind, id: null, name: other, count: rest }] : [])];
}

// What an hour of holding a territory of `kindId` brings a member of
// character level `level` (class level `classLevel`, professions
// `professions`, as kept), on average: the pieces of its package, each with
// how many an hour (package, 1424 A). Gold and resources as `minutes` of
// exploring give them; herbs, fish, crops and minerals as
// `professionMinutes` of the profession at the character's level, but only
// those the member knows from the profession (#463: knownLevel; gems only
// up to topRarity); the Ołtarz's materials of the character's land's
// ordinary creatures, the Kuźnia's parts, the Obelisk's scrolls. A whole
// hold has holdHours of them (conquestShares).
/**
 * @param {string} kindId
 * @param {number} level
 * @param {number} classLevel
 * @param {Content} content
 * @param {Record<string, any>} [professions]
 * @returns {LootEntry[]}
 */
export function conquestHourly(kindId, level, classLevel, content, professions = {}) {
  const kind = conquestKind(kindId, content);
  // #535: the kind's yield times the hour's package, and the Kamieniołom's
  // veins of gold besides (not times the yield).
  const times = kind?.yield ?? 1;
  const hourly = packageHourly(kindId, level, classLevel, content, professions).map((entry) => ({ ...entry, count: entry.count * times }));
  if (kind?.veinsMinutes) hourly.push({ kind: 'gold', id: 'veins', name: conquestRules(content).texts.veins, count: (veinGoldPerHour(level, content) * kind.veinsMinutes) / 60 });
  return hourly;
}

// The package of an hour of a kind, as conquestHourly's, before the kind's
// yield.
/**
 * @param {string} kindId
 * @param {number} level
 * @param {number} classLevel
 * @param {Content} content
 * @param {Record<string, any>} professions
 * @returns {LootEntry[]}
 */
function packageHourly(kindId, level, classLevel, content, professions) {
  const rules = conquestRules(content);
  const loot = rules.package;
  const texts = rules.texts;
  const share = loot.minutes / 60;
  const goods = (loot.professionMinutes ?? loot.minutes) / 60;
  const knows = knownLevel(kindId, professions);
  const craft = craftLevel(level, content);
  // An hour of exploring as a 4-hour exploration gives it (as the day's
  // loot is measured, tools/loot-flow.mjs), times the package's share.
  const exploring = () => {
    const run = expectedExploration(areaOfLevel(level, content), level, 240, content, classLevel);
    return { gold: (run.gold / 4) * share, resources: (run.resources / 4) * share };
  };
  const resource = (/** @type {string} */ id, /** @type {number} */ count) => ({ kind: 'resource', id, name: content.resourcesById[id]?.name ?? id, count });
  switch (kindId) {
    case 'mine': {
      const top = rank(loot.topRarity, content);
      /** @type {(import('./mining.js').Mineral & { rarity?: string })[]} */
      const known = knownMinerals(knows, content);
      return known
        .filter((mineral) => mineral.kind !== 'gem' || rank(mineral.rarity ?? '', content) <= top)
        .map((mineral) => ({ kind: 'mineral', id: mineral.id, name: mineral.name, count: mineralsPerHour(mineral, craft, content) * goods }));
    }
    case 'forest':
      return [resource('wood', exploring().resources), ...professionGoods('herb', content.herbs, herbsPerHour, craft, goods, texts.otherHerbs, content, knows)];
    case 'quarry': {
      const { resources } = exploring();
      return [resource('stone', resources / 2), resource('iron-ore', resources / 2)];
    }
    case 'forge': {
      /** @type {Record<string, number>} */
      const weights = loot.parts.weights;
      const total = Object.values(weights).reduce((sum, weight) => sum + weight, 0);
      const odds = rarerOdds(Object.entries(weights).map(([id, weight]) => ({ rarity: content.partsById[id].rarity, share: weight / total })), loot.draws, content);
      return odds.map(({ rarity, share }) => {
        const { id, name } = content.partsByRarity[rarity];
        return { kind: 'part', id, name, count: loot.parts.count * share };
      });
    }
    case 'altar':
      return [{ kind: 'material', id: content.materials[0].id, name: texts.landMaterials, count: loot.materials, odds: conquestMaterialOdds(level, content) }];
    case 'treasury':
      return [{ kind: 'gold', id: 'gold', name: texts.gold, count: exploring().gold }];
    case 'lake':
      return professionGoods('fish', content.fish, fishPerHour, craft, goods, texts.otherFish, content, knows);
    case 'fields':
      return professionGoods('crop', content.crops, cropsPerHour, craft, goods, texts.otherCrops, content, knows);
    case 'obelisk':
      return [{ kind: 'scroll', id: loot.scroll.id, name: scrollName(loot.scroll.id, content), count: loot.scroll.perDay / rules.holdHours }];
    default:
      return [];
  }
}

// A scroll's name by its id (data/professions.json, workshop).
/**
 * @param {string} id
 * @param {Content} content
 */
const scrollName = (id, content) => [content.workshop?.scroll, content.workshop?.steadyScroll].find((scroll) => scroll?.id === id)?.name ?? id;

// The odds of the rarities of one of the Ołtarz's pieces for a character of
// `level`: a place of its land drawn alike, a creature as its fights leave
// materials, at the species' own rarity (landPiece), the rarer of the
// package's `draws` kept.
/**
 * @param {number} level
 * @param {Content} content
 * @returns {RarityShare[]}
 */
export function conquestMaterialOdds(level, content) {
  /** @type {Record<string, any>[]} */
  const places = content.regionsById[areaOfLevel(level, content).regionId]?.areas ?? [];
  /** @type {Map<string, number>} */
  const odds = new Map();
  for (const place of places) {
    const weights = placeMaterialWeights(/** @type {any} */ (place), level, content);
    const total = weights.reduce((sum, one) => sum + one.weight, 0);
    for (const { monsterId, weight } of weights) {
      const { rarity } = content.materialsByMonster[monsterId];
      odds.set(rarity, (odds.get(rarity) ?? 0) + weight / total / places.length);
    }
  }
  return rarerOdds([...odds].map(([rarity, share]) => ({ rarity, share })), conquestRules(content).package.draws, content);
}

// The rarities of the rare bonus piece of a kind for a character of `level`:
// the step of bonus.rare it has reached, as shares, the rarer of the
// package's `draws`; of the Kopalnia one draw, as its gem is Górnictwo's (the
// author, 1.01.2027: „poza ziołami itp. które są zależne od profesji”).
/**
 * @param {number} level
 * @param {Content} content
 * @param {string} [kindId]
 * @returns {RarityShare[]}
 */
export function conquestRareOdds(level, content, kindId = 'altar') {
  const { draws, bonus } = conquestRules(content).package;
  /** @type {{ fromLevel: number, rarities: Record<string, number> }[]} */
  const steps = bonus.rare;
  const step = steps.filter((one) => one.fromLevel <= level).at(-1) ?? steps[0];
  const total = Object.values(step.rarities).reduce((sum, weight) => sum + weight, 0);
  const odds = Object.entries(step.rarities).map(([rarity, weight]) => ({ rarity, share: weight / total }));
  return rarerOdds(odds, conquestProfession(kindId) ? 1 : draws, content);
}

// The bonus after bonusHours in a row, as a member of `level` sees it: the
// odds of the rare piece (Ołtarz, Kuźnia, Kopalnia), hours of loot more
// (Skarbiec, Kamieniołom), or pieces (the rarest herb, fish or crop the
// member knows from the profession, #463; the Obelisk's scroll).
/**
 * @param {string} kindId
 * @param {number} level
 * @param {Content} content
 * @param {Record<string, any>} [professions]
 * @returns {{ rare?: RarityShare[], hours?: number, items?: LootEntry[] }}
 */
export function conquestBonus(kindId, level, content, professions = {}) {
  const { bonus } = conquestRules(content).package;
  const best = (/** @type {string} */ kind, /** @type {{ id: string, name: string, level: number }[]} */ list) => {
    const good = list.filter((one) => one.level <= knownLevel(kindId, professions)).at(-1) ?? list[0];
    return { items: [{ kind, id: good.id, name: good.name, count: bonus.best }] };
  };
  switch (kindId) {
    case 'mine':
    case 'forge':
    case 'altar':
      return { rare: conquestRareOdds(level, content, kindId) };
    case 'treasury':
    case 'quarry':
      return { hours: bonus.hours };
    case 'forest':
      return best('herb', content.herbs);
    case 'lake':
      return best('fish', content.fish);
    case 'fields':
      return best('crop', content.crops);
    case 'obelisk':
      return { items: [{ kind: 'scroll', id: bonus.item, name: scrollName(bonus.item, content), count: bonus.itemCount ?? 1 }] };
    default:
      return {};
  }
}

// Goods with nothing in them.
/** @returns {Goods} */
export const emptyGoods = () => ({ gold: 0, resources: {}, materials: {}, parts: {}, minerals: {}, herbs: {}, pantry: {}, scrolls: {}, timePoints: 0 });

/**
 * @param {Record<string, number>} into
 * @param {string} key
 * @param {number} count
 */
function put(into, key, count) {
  if (count > 0) into[key] = (into[key] ?? 0) + count;
}

// A whole number from an expected one: its whole part and one more with
// the chance of the rest.
/**
 * @param {number} value
 * @param {{ next: () => number }} rng
 */
const whole = (value, rng) => Math.floor(value) + (rng.next() < value - Math.floor(value) ? 1 : 0);

// The rare bonus piece of a kind, of `rarity`: of the Ołtarz a piece of the
// universal material (#295; before it, the creature's own) at that rarity,
// where the land has a creature for it (epic: an ordinary epic creature;
// legendary: an ordinary creature; mythic: the land's elite; divine: its
// champion), of the Kuźnia a part, of the Kopalnia a gem of that rarity.
/**
 * @param {string} kindId
 * @param {string} rarity
 * @param {number} level
 * @param {{ next: () => number, pick: <T>(list: readonly T[]) => T, weighted: <T>(list: readonly T[], weightOf?: (item: T) => number) => T }} rng
 * @param {Content} content
 * @param {Goods} goods
 */
function rarePiece(kindId, rarity, level, rng, content, goods) {
  if (kindId === 'forge') {
    const part = content.parts.find((/** @type {{ rarity: string }} */ one) => one.rarity === rarity);
    if (part) put(goods.parts, part.id, 1);
    return;
  }
  if (kindId === 'mine') {
    const gem = content.minerals.find((/** @type {{ kind: string, rarity: string, setOnly?: boolean }} */ one) => one.kind === 'gem' && one.rarity === rarity && !one.setOnly);
    if (gem) put(goods.minerals, gem.id, 1);
    return;
  }
  const region = content.regionsById[areaOfLevel(level, content).regionId];
  if (rarity === 'mythic' || rarity === 'divine') {
    const champion = (region?.areas ?? []).map((/** @type {{ champion?: string }} */ area) => area.champion).find(Boolean);
    const monster = rarity === 'mythic' ? region?.elite : champion;
    const material = monster ? content.materialsByMonster[monster] : null;
    if (material) {
      put(goods.materials, stackKey(material.id, rarity), 1);
      return;
    }
  }
  // An ordinary creature's material of the land, at the rarity drawn (an
  // epic one of an epic creature, where the land has one).
  const ordinary = (region?.areas ?? [])
    .flatMap((/** @type {Record<string, any>} */ area) => placeMaterialWeights(area, level, content))
    .map((/** @type {{ monsterId: string }} */ { monsterId }) => content.materialsByMonster[monsterId])
    .filter(Boolean);
  const own = ordinary.filter((/** @type {{ rarity: string }} */ material) => material.rarity === rarity);
  const material = own.length > 0 ? rng.pick(own) : ordinary.length > 0 ? rng.pick(ordinary) : null;
  if (material) put(goods.materials, stackKey(material.id, rarity), 1);
}

// What a member's chest of a kind of territory holds (1424 A): `hours` of
// loot gathered in it (conquestWaiting) at the character's level and of the
// goods its professions know, whole pieces drawn from the expected numbers,
// and the bonus as many times as it came. The same seed, the same chest.
/**
 * @param {{ kind: string, level: number, classLevel: number, hours: number, bonuses?: number, seed: unknown, professions?: Record<string, any> }} chest
 * @param {Content} content
 * @returns {Goods}
 */
export function conquestChest({ kind, level, classLevel, hours, bonuses = 0, seed, professions = {} }, content) {
  const rng = createRng(`${seed}:conquest-chest`);
  const goods = emptyGoods();
  const hourly = conquestHourly(kind, level, classLevel, content, professions);
  const extra = bonuses > 0 ? conquestBonus(kind, level, content, professions) : {};
  const times = hours + (extra.hours ?? 0) * bonuses;
  const craft = craftLevel(level, content);
  for (const entry of hourly) {
    if (entry.kind === 'gold' && entry.id === 'veins') {
      goods.gold += veinsGold(level, ((conquestKind(kind, content)?.veinsMinutes ?? 0) / 60) * times, rng, content);
      continue;
    }
    const count = whole(entry.count * times, rng);
    if (count <= 0) continue;
    if (entry.kind === 'gold') goods.gold += count;
    else if (entry.kind === 'resource' && entry.id) put(goods.resources, entry.id, count);
    else if (entry.kind === 'mineral' && entry.id) put(goods.minerals, entry.id, count);
    else if (entry.kind === 'part' && entry.id) put(goods.parts, entry.id, count);
    else if (entry.kind === 'scroll' && entry.id) put(goods.scrolls, entry.id, count);
    else if (entry.kind === 'material' && entry.id && entry.odds) {
      for (let piece = 0; piece < count; piece++) put(goods.materials, stackKey(entry.id, rng.weighted(entry.odds, (one) => one.share).rarity), 1);
    } else if (entry.kind === 'herb' || entry.kind === 'fish' || entry.kind === 'crop') {
      const into = entry.kind === 'herb' ? goods.herbs : goods.pantry;
      if (entry.id) put(into, entry.id, count);
      else {
        // The others together: each known one by its share of them.
        const list = entry.kind === 'herb' ? content.herbs : entry.kind === 'fish' ? content.fish : content.crops;
        const perHour = entry.kind === 'herb' ? herbsPerHour : entry.kind === 'fish' ? fishPerHour : cropsPerHour;
        const others = list.filter((/** @type {{ level: number }} */ good) => good.level <= knownLevel(kind, professions)).slice(0, -3);
        const total = others.reduce((/** @type {number} */ sum, /** @type {any} */ good) => sum + perHour(good, craft, content), 0);
        for (const good of others) put(into, good.id, whole((count * perHour(good, craft, content)) / total, rng));
      }
    }
  }
  if (extra.rare) {
    for (let piece = 0; piece < bonuses; piece++) rarePiece(kind, rng.weighted(extra.rare, (one) => one.share).rarity, level, rng, content, goods);
  }
  for (const item of extra.items ?? []) {
    if (item.kind === 'scroll' && item.id) put(goods.scrolls, item.id, item.count * bonuses);
    else if (item.kind === 'herb' && item.id) put(goods.herbs, item.id, item.count * bonuses);
    else if (item.id) put(goods.pantry, item.id, item.count * bonuses);
  }
  // The Skarbiec's Time Points (#535): the chance for a whole hold's loot, its
  // share of it for less, and as much oftener for more.
  const points = conquestKind(kind, content)?.timePoints;
  if (points) for (let find = whole((points.chance * hours) / conquestRules(content).holdHours, rng); find > 0; find--) goods.timePoints = (goods.timePoints ?? 0) + rng.int(points.min, points.max);
  return goods;
}

// The gold of the veins of `hours` of digging (#535, the Kamieniołom), as
// Górnictwo strikes them (mineMinerals): as many veins as come on average,
// each with its share of the hour's gold ± its spread.
/**
 * @param {number} level
 * @param {number} hours
 * @param {{ next: () => number, float: (min: number, max: number) => number, chance: (p: number) => boolean }} rng
 * @param {Content} content
 */
function veinsGold(level, hours, rng, content) {
  const { veins } = content.mining;
  const count = countEvents(veins.perHour * hours, /** @type {any} */ (rng));
  const each = veinGoldPerHour(level, content) / veins.perHour;
  let gold = 0;
  for (let index = 0; index < count; index += 1) gold += Math.max(1, Math.round(each * rng.float(1 - veins.spread, 1 + veins.spread)));
  return gold;
}

// Whether goods hold nothing.
/**
 * @param {Goods} goods
 */
export const goodsEmpty = (goods) => goods.gold <= 0 && !(goods.timePoints && goods.timePoints > 0) && ['resources', 'materials', 'parts', 'minerals', 'herbs', 'pantry', 'scrolls'].every((key) => Object.keys(/** @type {Record<string, any>} */ (goods)[key]).length === 0);
