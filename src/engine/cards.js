// @ts-check
// Talia Systemu, the card game of the Salon Gier (data/cards.json; DECISIONS.md,
// "Talia Systemu: gra karciana w Salonie Gier", 871 B, 872–877 A and the
// points decided at the build). Pure: the server keeps the collection, the
// decks and the matches, and gives the time and the seeds.
//
// Cards are the creatures of the Bestiariusz that live in the lands, one card
// each. A card's type is the stat its creature attacks with (Siła, Zręczność,
// Magia); a type beats the next one (Siła > Zręczność > Magia > Siła) and
// hits it typeBonus harder. Its rarity is its species' (its material's), so
// ordinary creatures go from common to epic, elites are legendary or mythic
// and champions mythic or divine. Its Atak and Życie come from the
// creature's shape in a fight (its blow to its HP at its first home, against
// the median of all the creatures: a glass cannon hits hard and falls fast, a
// tank the other way), times the card's might: its rarity's, a step for each
// later land, and one for each card level over the first (a card's level is
// the copies won, up to stats.maxLevel).
//
// A match (871 B): two decks of deckSize cards, each shuffled from the
// match's seed, a reserve (`hand`) of a few cards drawn from it, three
// lines. Each round the rival (Szczęsny's AI, `smart`) first puts cards from
// its reserve on its empty lines; then the player puts its own on its empty
// lines (while its reserve has cards it must; a card stays on its line until
// it is beaten) and may use its hero's skill once a match (872 A, point 8);
// then every card on the table hits the card opposite, all at once (with
// no card opposite, the rival's first card from the front), and a card left
// with no Życie is beaten. The match ends when a side has no cards left
// (both at once: a draw); after roundCap rounds the side with more cards
// left wins, then the one with more Życie, and else it is a draw. Every
// number is the data's; hits are not random, so the page can show what a
// round will do before "Walcz". Once a match, before its first turn, the
// player may draw its whole reserve anew (redrawReserve; the author,
// 19.11.2026).
//
// Cards come from the creatures beaten on explorations and in the Labirynt,
// each its own (cardDrop), and from more sources (902 B, 903): a won fight
// of an exploration may give a card of a lower land's creature, and a
// profession's work, an attack on the Bestia or on a guardian of the
// Wyprawa Gildii and a Próba finished a card of the lands at the
// character's level or lower; one picker chooses for all of them (pickCard),
// first a card the character has not got. A share of every such chance
// (drops.packShare; the author, 16.11.2026: „Niech z wypraw i wszystkich
// innych aktywności będzie opcja dropienia boosterów kart zamiast samych
// kart”) brings a pack of cards instead (PACK), opened as Szczęsny's.

import { monsterCombatant } from './combatant.js';
import { hpGrowth } from './formulas.js';
import { createRng, shuffled } from './rng.js';
import { say } from './text.js';
import { isUnlocked } from './unlocks.js';

/** @typedef {Record<string, any>} Content The game's data, as content.js builds it. */
/** @typedef {import('./rng.js').Rng} Rng */
/** @typedef {'me' | 'foe'} Seat A side of a match: the player, or its rival. */
/** @typedef {{ level: number, area: string, land: number, landName: string, regionId: string }} Home A creature's first home: the lowest place it lives in (its level and id, whose picture is the card's background), and its land (0 for the first). */
/** @typedef {{ key: number, id: string, level: number, type: string, attack: number, life: number, max: number, shifted?: true, cursed?: number }} MatchCard A card in a match: its place in its deck (`key`), creature, level, type (a Mag's skill may change it), Atak, Życie left and full, and the share its blows are weaker by for the rest of the match (Klątwa słabości). */
/** @typedef {{ key: number, id: string, level: number, used: boolean }} EffectCard A side's effect card in a match (976, 977): its place among the side's effects, its id and level, and whether it is played. */
/** @typedef {{ key: number, target?: number }} EffectUse An effect card played in a round: its key, and the side's own card it works on (target own: the card's key) or the other side's line (target rival). */
/** @typedef {EffectUse & { id: string, kind: string, power: number, misses?: number }} EffectLog An effect card as a round's account tells it: its id, kind and strength, and how many blows Mgła made miss. */
/** @typedef {{ owned?: Iterable<string>, maxed?: Iterable<string>, back?: Iterable<string>, complete?: boolean }} CardHave What a source of cards asks of the character's collection (cardHave): the cards it has got, those done, those below their top level again for copies it gave away, and whether every card is done. */
/** @typedef {{ classId: string, stage: number, used: boolean }} Hero A side's hero: its class, its evolution's stage (0 for none) and whether its skill is used. */
/** @typedef {{ card: number, target?: number, type?: string, swap?: number }} SkillUse A hero's skill as a turn uses it: the player's card it works on, and the rival's line aimed at (aim), the new type (shift) or the reserve's card swapped in (swap). */
/** @typedef {SkillUse & { kind: string }} RivalPlan The rival's hero's skill in this round (rivalSkill, 900 A): its kind, the rival's card it works on, and the player's line aimed at (aim), the new type (shift) or the reserve's card swapped in (swap). */
/** @typedef {{ cards: MatchCard[], deck: number[], hand: number[], lines: (number | null)[], out: number[], hero: Hero | null, smart: number, plan?: RivalPlan, effects?: EffectCard[], effectPlan?: EffectUse | null, redrawn?: true }} Side A side of a match: its cards, those still in its deck (in draw order), in its reserve, on its three lines, and beaten; the rival's hero's skill of this round; its effect cards and the rival's effect card of this round; whether its reserve was drawn anew this match (redrawReserve). */
/** @typedef {{ round: number, lines: (number | null)[], skill?: SkillUse | null, effect?: EffectUse | null }} Turn The player's turn: the round it is for, its cards on its three lines after it, its hero's skill and its effect card. */
/** @typedef {{ side: Seat, line: number, key: number, target: { line: number, key: number }, damage: number, advantage: boolean, boosted: boolean, missed?: true }} Hit A card's blow in a round (`missed`: lost in Mgła). */
/** @typedef {{ round: number, hits: Hit[], beaten: { me: number[], foe: number[] }, revived: number | null, skill: (SkillUse & { kind: string }) | null, placed: number[], rivalSkill?: RivalPlan, rivalRevived?: number | null, effect?: EffectLog | null, rivalEffect?: EffectLog | null }} RoundLog What a round did: its blows, the cards beaten, the card a Kleryk brought back, the skill used and the rival's lines filled for the next round; the rival's hero's skill used in it and the card its Wskrzeszenie brought back. */
/**
 * A match as the server keeps it: its seed (never shown), the round to be
 * played, the two sides, the last round's account, the result once it is
 * over (`won`, `lost` or `drawn`, for the player) and how it ended (`out`:
 * a side's cards all beaten, `cap`: the rounds' limit, `surrender`).
 * @typedef {{ v: number, seed: string, round: number, me: Side, foe: Side, last: RoundLog | null, result: null | 'won' | 'lost' | 'drawn', end: null | 'out' | 'cap' | 'surrender' }} Match
 */

/**
 * @param {Content} content
 * @returns {Record<string, any>}
 */
export const cardRules = (content) => content.cards;

// Whether cards drop at all for a character of `level` (the author,
// 12.12.2026: „niech karty z wypraw i w ogóle wypadają dopiero od 20 lvla
// jak się Osada odblokowuje”): from the level that opens the entry of
// data/unlocks.json drops.requires names (the Osada's), at every level where
// the data names none. Every card or pack that drops asks it: the
// explorations' (hunt.js), the Labyrinth's, the professions' work and the
// Gildia's (server/cards.js, sourceCards) and the cards of effects; the
// rewards known beforehand (the login series, the calendar, the events,
// the purchases) do not.
/**
 * @param {number} level
 * @param {Content} content
 * @param {number | null} [kept] the character's (unlocks.js)
 * @returns {boolean}
 */
export function cardsDrop(level, content, kept = null) {
  const unlock = cardRules(content)?.drops?.requires;
  return !unlock || isUnlocked(unlock, level, content, 0, kept);
}

const LINES = [0, 1, 2];

/**
 * @template T
 * @param {T} value
 * @returns {T}
 */
const clone = (value) => JSON.parse(JSON.stringify(value));

// --- The cards -------------------------------------------------------------

/** @type {WeakMap<Content, Map<string, Home>>} */
const homesBuilt = new WeakMap();

// The lands in the game's order: those of the regions as they come.
/**
 * @param {Content} content
 * @returns {string[]}
 */
function landsInOrder(content) {
  /** @type {string[]} */
  const lands = [];
  for (const region of content.regions) if (!lands.includes(region.land)) lands.push(region.land);
  return lands;
}

// The creatures that are cards, each with its first home: the lowest place
// it lives in (an ordinary creature of its encounters, its elite or its
// champion, or the region's elite at the region's first place), and the
// land, counted from the first. Events' foes and the wanted are no cards.
/**
 * @param {Content} content
 * @returns {Map<string, Home>}
 */
export function cardHomes(content) {
  const built = homesBuilt.get(content);
  if (built) return built;
  /** @type {Map<string, Home>} */
  const homes = new Map();
  const lands = landsInOrder(content);
  for (const region of content.regions) {
    const land = lands.indexOf(region.land);
    /** @type {Record<string, any>[]} */
    const areas = [...region.areas].sort((a, b) => a.minLevel - b.minLevel);
    /** @param {string} id @param {Record<string, any>} area */
    const add = (id, area) => {
      if (id && !homes.has(id) && content.monstersById[id] && !content.eventFoesById?.[id]) homes.set(id, { level: area.minLevel, area: area.id, land, landName: region.land, regionId: region.id });
    };
    for (const area of areas) {
      for (const encounter of [...(area.encounters ?? []), ...(area.tough ?? [])]) for (const id of encounter.monsters) add(id, area);
      add(area.elite, area);
      add(area.champion, area);
    }
    if (areas.length > 0) add(region.elite, areas[0]);
  }
  homesBuilt.set(content, homes);
  return homes;
}

// Whether a creature is a card.
/**
 * @param {unknown} id
 * @param {Content} content
 */
export const isCard = (id, content) => typeof id === 'string' && cardHomes(content).has(id);

// A card's kind: an ordinary creature, an elite or a champion.
/**
 * @param {string} id
 * @param {Content} content
 * @returns {'ordinary' | 'elite' | 'champion'}
 */
export function cardKind(id, content) {
  const monster = content.monstersById[id];
  return monster?.champion ? 'champion' : monster?.elite ? 'elite' : 'ordinary';
}

// A card's rarity: its species', its material's (the first rarity without one).
/**
 * @param {string} id
 * @param {Content} content
 * @returns {string}
 */
export const cardRarity = (id, content) => content.materialsByMonster[id]?.rarity ?? content.rarities[0].id;

// A card's type: the stat its creature attacks with.
/**
 * @param {string} id
 * @param {Content} content
 * @returns {string}
 */
export function cardType(id, content) {
  const scaling = content.monstersById[id]?.attack?.scaling;
  const types = cardRules(content).types;
  return types.some((/** @type {{ id: string }} */ type) => type.id === scaling) ? scaling : types[0].id;
}

// Whether type `a` beats type `b` (Siła > Zręczność > Magia > Siła).
/**
 * @param {string} a
 * @param {string} b
 * @param {Content} content
 */
export const typeBeats = (a, b, content) => cardRules(content).types.some((/** @type {{ id: string, target: string }} */ type) => type.id === a && type.target === b);

// A card's level from the copies won: one copy the first level, each more
// one level up, to the top.
/**
 * @param {number} copies
 * @param {Content} content
 */
export const cardLevel = (copies, content) => Math.max(1, Math.min(cardRules(content).stats.maxLevel, Math.floor(copies)));

/** @type {WeakMap<Content, Map<string, number>>} */
const shapesBuilt = new WeakMap();

// Each card's shape: its creature's blow over its HP in a fight at its first
// home, over the median of all the cards', kept within shapeRange and raised
// to shapeExponent. Above 1 the card hits harder than it lasts. The
// creature as it was before balance.monsters.weaker (`weaken` false) and
// before its blows grew with the level as the characters' HP does (hpGrowth),
// so that no card's Atak or Życie moves by either.
/**
 * @param {Content} content
 * @returns {Map<string, number>}
 */
function cardShapes(content) {
  const built = shapesBuilt.get(content);
  if (built) return built;
  const { shapeExponent, shapeRange } = cardRules(content).stats;
  /** @type {[string, number][]} */
  const ratios = [...cardHomes(content)].map(([id, home]) => {
    const unit = monsterCombatant({ monsterId: id, level: home.level, id: 'card', weaken: false, outside: true }, content);
    const blow = (((unit.weapon.min + unit.weapon.max) / 2) * unit.damageScale) / hpGrowth(home.level, content.balance);
    return [id, blow / Math.max(1, unit.maxHp)];
  });
  // A fixed median where the rules give one (that of the 156 cards before
  // the Łysogóry, 15.11.2026): a new land's creatures then leave the Atak and
  // Życie of the cards already in the game as they were. Without it, the
  // median of all the cards of the game.
  const sorted = ratios.map(([, ratio]) => ratio).sort((a, b) => a - b);
  const median = cardRules(content).stats.shapeMedian ?? (sorted[Math.floor(sorted.length / 2)] || 1);
  const [least, most] = shapeRange;
  const shapes = new Map(ratios.map(([id, ratio]) => [id, Math.min(most, Math.max(least, ratio / median)) ** shapeExponent]));
  shapesBuilt.set(content, shapes);
  return shapes;
}

// A card's Atak and Życie at a level.
/**
 * @param {string} id
 * @param {number} level
 * @param {Content} content
 * @returns {{ attack: number, life: number }}
 */
export function cardStats(id, level, content) {
  const { stats } = cardRules(content);
  const home = cardHomes(content).get(id);
  const shape = cardShapes(content).get(id) ?? 1;
  const might = (stats.rarity[cardRarity(id, content)] ?? 1) * (1 + stats.landStep * (home?.land ?? 0)) * (1 + stats.levelStep * (cardLevel(level, content) - 1));
  return { attack: Math.max(1, Math.round(stats.attack * shape * might)), life: Math.max(1, Math.round((stats.life / shape) * might)) };
}

// A card's strength at a level: its Atak and Życie, summed. A deck's strength
// (deckStrength in card-arena.js, under the saved decks and by the Arena's
// rivals) is its cards'; „Najlepsza możliwa” (bestDeck) ranks the cards by it.
/**
 * @param {string} id
 * @param {number} level
 * @param {Content} content
 */
export function cardStrength(id, level, content) {
  const { attack, life } = cardStats(id, level, content);
  return attack + life;
}

// A type as the page shows it: its id, name and icon.
/**
 * @param {string} type
 * @param {Content} content
 * @returns {{ type: string, typeName: string, typeIcon: string }}
 */
function typeView(type, content) {
  const found = cardRules(content).types.find((/** @type {{ id: string }} */ one) => one.id === type);
  return { type, typeName: found?.name ?? type, typeIcon: found?.icon ?? 'unknown' };
}

// A card as the page shows it: the creature's name, type, rarity with its
// colour, kind, level, Atak and Życie, the place of its first home (the
// card's background, 12.11.2026) and what else the caller gives.
/**
 * @param {string} id
 * @param {number} level
 * @param {Content} content
 * @param {Record<string, any>} [extra]
 * @returns {Record<string, any>}
 */
export function cardView(id, level, content, extra = {}) {
  const rarity = content.raritiesById[cardRarity(id, content)];
  return {
    id,
    name: content.monstersById[id].name,
    ...typeView(cardType(id, content), content),
    rarity: rarity.id,
    // "karta pospolita": the rarity's form for a card.
    rarityName: rarity.forms?.f ?? rarity.name,
    color: rarity.color,
    kind: cardKind(id, content),
    level: cardLevel(level, content),
    ...cardStats(id, level, content),
    area: cardHomes(content).get(id)?.area ?? null,
    ...extra,
  };
}

// --- What the character has, for the sources of cards -----------------------

// The collection as every source of cards weighs it (23.12.2026): `ids`, the
// cards of the set (every creature's, or every effect card), `copies` those
// the character holds and `given` its own copies that left it (the Skrzynia
// Konta, the Targowisko, the Wymiana). A copy given away counts as still
// there (`had`), so giving cards away changes nothing in what the sources
// prefer: `owned` the cards got, `maxed` those done (their top level had),
// and the collection `complete` once every card of the set is done, and it
// stays so. `back`: the cards below their top level now, some of whose
// copies were given away: the preference may leave them out, and then each
// comes at the odds of any card in a plain draw, no more often (drawCard).
/**
 * @param {Iterable<string>} ids
 * @param {Map<string, number>} copies
 * @param {Map<string, number>} given
 * @param {Content} content
 * @returns {{ had: Map<string, number>, owned: string[], maxed: string[], back: string[], complete: boolean }}
 */
export function cardHave(ids, copies, given, content) {
  const top = cardRules(content).stats.maxLevel;
  const all = [...ids];
  /** @type {Map<string, number>} */
  const had = new Map();
  for (const id of all) {
    const count = (copies.get(id) ?? 0) + (given.get(id) ?? 0);
    if (count > 0) had.set(id, count);
  }
  const maxed = all.filter((id) => (had.get(id) ?? 0) >= top);
  return {
    had,
    owned: [...had.keys()],
    maxed,
    back: all.filter((id) => (given.get(id) ?? 0) > 0 && (copies.get(id) ?? 0) < top),
    complete: all.length > 0 && maxed.length === all.length,
  };
}

// The place of `roll` (0 to 1) in a list, all alike.
/**
 * @template T
 * @param {T[]} list
 * @param {number} roll
 * @returns {T}
 */
const placeOf = (list, roll) => list[Math.min(list.length - 1, Math.floor(roll * list.length))];

// One card of a source by one draw (`roll`): of `from`, the cards it
// prefers, all alike. A card of `back` it leaves out has the place it would
// have in a plain draw among `all` the source's cards (one in all of them),
// and the rest of the roll is the preferred ones'. Null when it falls on
// none.
/**
 * @param {string[]} all
 * @param {string[]} from
 * @param {Set<string>} back
 * @param {number} roll
 * @returns {string | null}
 */
function drawCard(all, from, back, roll) {
  const preferred = new Set(from);
  const apart = back.size > 0 ? all.filter((id) => back.has(id) && !preferred.has(id)) : [];
  const share = apart.length > 0 ? apart.length / all.length : 0;
  if (roll < share) return placeOf(apart, roll / share);
  return from.length > 0 ? placeOf(from, (roll - share) / (1 - share)) : null;
}

// One card of `pools` (each rarity's weight and cards) by two draws: its
// rarity by the weights, then a card of it. While the collection is not
// `complete`, one that is not done (`maxed`): of the rarity drawn, else, when
// that one has none left, of the others by their weights; none of `found`,
// and a card of `back` as in drawCard. Once it is complete, or when nothing
// is left that is not done, any card of the rarity, all alike: a copy past
// the top level. `least`: only the rarities from that place of `pools` up,
// while they have a card (the last card of a pack). Null without cards.
/**
 * @param {{ weight: number, ids: string[] }[]} pools
 * @param {[number, number]} rolls
 * @param {CardHave & { found?: Iterable<string>, least?: number }} have
 * @returns {string | null}
 */
function drawByWeight(pools, [rarityRoll, cardRoll], { maxed = [], back = [], complete = false, found = [], least = 0 }) {
  const out = new Set(found);
  const done = new Set(complete ? [] : maxed);
  const gone = new Set(complete ? [] : back);
  const open = pools.map(({ weight, ids }, place) => {
    const all = ids.filter((id) => !out.has(id));
    return { weight, place, all, left: all.filter((id) => !done.has(id)) };
  });
  /** @param {typeof open} among */
  const upper = (among) => (among.some((pool) => pool.place >= least) ? among.filter((pool) => pool.place >= least) : among);
  /** @param {typeof open} among @param {number} roll */
  const weighed = (among, roll) => {
    let mark = roll * among.reduce((sum, pool) => sum + pool.weight, 0);
    const at = among.findIndex((pool) => (mark -= pool.weight) < 0);
    const pool = at < 0 ? among[among.length - 1] : among[at];
    // The rest of the roll, a draw of its own again.
    return { pool, rest: Math.min(1 - Number.EPSILON, Math.max(0, 1 + mark / pool.weight)) };
  };
  const some = open.filter((pool) => pool.weight > 0 && pool.all.length > 0);
  if (some.length === 0) return null;
  const { pool, rest } = weighed(upper(some), rarityRoll);
  const missing = some.filter((one) => one.left.length > 0);
  const from = pool.left.length > 0 ? pool.left : missing.length > 0 ? weighed(upper(missing), rest).pool.left : pool.all.filter((id) => !gone.has(id));
  return drawCard(pool.all, from, gone, cardRoll);
}

// A pack of cards found instead of a card (drops.packShare): what the
// finders below give for it, never a creature's id.
export const PACK = '+pack';

// What a source's roll of `chance` brings: the lowest share of the chance
// (drops.packShare) a pack of cards, the rest a card, else nothing; without
// `content` (a resident's table, whose win gives a card of its deck) never
// a pack.
/**
 * @param {number} roll
 * @param {number} chance
 * @param {Content} [content]
 * @returns {'pack' | 'card' | null}
 */
export function dropKind(roll, chance, content) {
  const share = content ? (cardRules(content)?.drops.packShare ?? 0) : 0;
  if (roll < chance * share) return 'pack';
  return roll < chance ? 'card' : null;
}

// The card a creature beaten on an exploration (874 A) or in the Labirynt
// (903) leaves, a pack of cards (PACK) or null: one roll for each creature,
// so the draws after it never hang on what it is; by its kind's chance (an
// elite and a champion more often, and theirs are the better cards; the
// Labirynt's guardian by the guardians', `guardian`), never of a creature that
// is no card nor of one it has just left (`found`), and of a card at its top
// level (`maxed`, and not of `back`) only once the collection is `complete`,
// as a copy past it. The pack's share of the chance comes whatever the
// card's level.
/**
 * @param {string} id
 * @param {Rng} rng
 * @param {{ maxed?: string[], back?: string[], complete?: boolean, found?: string[], guardian?: boolean, more?: number }} options
 * @param {Content} content
 * @returns {string | null}
 */
export function cardDrop(id, rng, { maxed = [], back = [], complete = false, found = [], guardian = false, more = 0 }, content) {
  const roll = rng.next();
  const rules = cardRules(content);
  if (!rules || !isCard(id, content)) return null;
  // `more`: a meal's share more of the chance (cooking.js, 999.4).
  const kind = dropKind(roll, (guardian ? rules.drops.guardian : rules.drops[cardKind(id, content)]) * (1 + more), content);
  if (kind === 'pack') return PACK;
  return kind === 'card' && !found.includes(id) && (complete || !maxed.includes(id) || back.includes(id)) ? id : null;
}

// A report's sentence of a card left (the data's, by its place in the
// report): `key` "drop" for a creature's own card, "lower" for one of a
// lower land (902 B).
/**
 * @param {string} id
 * @param {number} step
 * @param {Content} content
 * @param {'drop' | 'lower'} [key]
 */
export const cardDropText = (id, step, content, key = 'drop') => say(cardRules(content).texts, key, step, { card: content.monstersById[id].name });

// A report's sentence of a pack of cards found instead of a card
// (drops.packShare), by its place in the report.
/**
 * @param {number} step
 * @param {Content} content
 */
export const packDropText = (step, content) => say(cardRules(content).texts, 'packDrop', step, {});

// --- Cards from the lower lands and the other sources (902 B, 903) ---------

// The land of a place, counted from the first (0), as a card's home counts
// it (cardHomes); -1 for a place the game has not.
/**
 * @param {string} areaId
 * @param {Content} content
 */
export function areaLand(areaId, content) {
  const area = content.areasById[areaId];
  return area ? landsInOrder(content).indexOf(area.land) : -1;
}

// The cards of the creatures whose home is in a land lower than `land`
// (902 B): those a won fight of an exploration there may give besides its
// creatures' own. None in the first land.
/**
 * @param {number} land
 * @param {Content} content
 * @returns {string[]}
 */
export const lowerLandCards = (land, content) => [...cardHomes(content)].filter(([, home]) => home.land < land).map(([id]) => id);

// The cards of the creatures whose home is at `level` or lower (903): those
// the professions and the Gildia give, for the higher of a character's
// level and its class level.
/**
 * @param {number} level
 * @param {Content} content
 * @returns {string[]}
 */
export const cardsUpTo = (level, content) => [...cardHomes(content)].filter(([, home]) => home.level <= level).map(([id]) => id);

// Whether a source's roll gives a card (902 B, 903): one draw, under its
// chance (0 never, 1 always).
/**
 * @param {Rng} rng
 * @param {number} chance
 */
export const cardComes = (rng, chance) => rng.next() < chance;

// The card a source gives once its roll came (cardComes), the one picker of
// every source (902 B, 903): one draw among the cards of `pool` the
// character has not got yet (`owned` holds those it has), all alike; once it
// has them all, among those it has below their top level. Never one at its
// top level (`maxed`) while the collection is not `complete`; once it is
// (the author, 23.12.2026: „po zapełnieniu i wbiciu kart na 5 poziom otwiera
// się możliwość zbierania kart właśnie na sprzedaż jako duplikaty”), any
// card of the pool, all alike. Never one just given (`found`, as an
// exploration's cards); a card of `back` as in drawCard. Null when none is
// left.
/**
 * @param {string[]} pool
 * @param {Rng} rng
 * @param {CardHave & { found?: Iterable<string> }} [have]
 * @returns {string | null}
 */
export function pickCard(pool, rng, { owned = [], maxed = [], back = [], complete = false, found = [] } = {}) {
  const roll = rng.next();
  const out = new Set(found);
  const all = pool.filter((id) => !out.has(id));
  if (complete) return drawCard(all, all, new Set(), roll);
  const mine = new Set(owned);
  const done = new Set(maxed);
  const left = all.filter((id) => !done.has(id));
  const fresh = left.filter((id) => !mine.has(id));
  return drawCard(all, fresh.length > 0 ? fresh : left, new Set(back), roll);
}

// A source's roll and its card at once (an exploration's lower lands, 902
// B; a resident's table, 904 B): always both draws, so the draws after it
// never hang on what it gave; with `content`, the pack's share of the
// chance a pack of cards (PACK).
/**
 * @param {string[]} pool
 * @param {Rng} rng
 * @param {CardHave & { chance: number, found?: Iterable<string> }} source
 * @param {Content} [content]
 * @returns {string | null}
 */
export function cardFrom(pool, rng, { chance, ...have }, content) {
  const kind = dropKind(rng.next(), chance, content);
  const card = pickCard(pool, rng, have);
  return kind === 'pack' ? PACK : kind === 'card' ? card : null;
}

// The pack of the day at Szczęsny's, like a booster (902 C; the author,
// 15.11.2026: "niech losuje całkowicie nie że słabsze, mogą się trafić też
// lepsze", "coś à la boostery w Pokémonach"): `count` cards of all the
// game's creatures, of every land. Each card first draws its rarity by the
// pack's weights (cards.json pack.weights), the last one only among the
// rarities from pack.lastAtLeast up, then one card of that rarity, all
// alike; never one twice in a pack. While the collection is not complete it
// gives the cards that are not done, as long as any is left: a rarity with
// none left gives way to the others, and the last card takes any rarity once
// none from its floor up is left. Once every card is done, or none that is
// not is left for this pack, the rest are plain draws, copies past the top
// level (drawByWeight), so a pack always has its cards. From the pack's seed.
/**
 * @param {CardHave & { seed: string, count: number }} draw
 * @param {Content} content
 * @returns {string[]}
 */
export function packCards({ seed, count, ...have }, content) {
  const { weights, lastAtLeast } = cardRules(content).pack;
  const rng = createRng(`${seed}:pack`);
  /** @type {Map<string, string[]>} */
  const byRarity = new Map(content.rarities.map((/** @type {{ id: string }} */ rarity) => [rarity.id, []]));
  for (const id of cardHomes(content).keys()) byRarity.get(cardRarity(id, content))?.push(id);
  const pools = [...byRarity].map(([rarity, ids]) => ({ weight: weights[rarity] ?? 0, ids }));
  const floor = Math.max(0, content.rarities.findIndex((/** @type {Record<string, any>} */ rarity) => rarity.id === lastAtLeast));
  /** @type {string[]} */
  const cards = [];
  for (let index = 0; index < count; index += 1) {
    // Always both draws, so the next card never hangs on what this one gave.
    const rarityRoll = rng.next();
    const cardRoll = rng.next();
    const card = drawByWeight(pools, [rarityRoll, cardRoll], { ...have, found: cards, least: index === count - 1 ? floor : 0 });
    if (card !== null) cards.push(card);
  }
  return cards;
}

// A pack of cards opened (902 C, 977.3 B), from its seed: its creatures
// (packCards) and, by its chance, an effect card (packEffect) in place of
// one of them: the first that is done, if any is, else the first. Once the
// effect cards are complete, a copy past the top level takes no place of a
// creature's card still missing: none comes then.
/**
 * @param {{ cards: CardHave, effects: CardHave, seed: string }} draw
 * @param {Content} content
 * @returns {{ cards: string[], effect: string | null }}
 */
export function openPack({ cards: have, effects, seed }, content) {
  const drawn = packCards({ ...have, seed, count: cardRules(content).pack.cards }, content);
  const effect = packEffect({ ...effects, seed }, content);
  const done = new Set(have.maxed ?? []);
  const place = drawn.findIndex((id) => done.has(id));
  if (!effect || (effects.complete && place < 0)) return { cards: drawn, effect: null };
  return { cards: drawn.filter((_, index) => index !== Math.max(0, place)), effect };
}

// The pack's odds of each rarity (902 C, as a booster's): the share of every
// card but the last and of the last, from pack.lastAtLeast up, by the
// weights as written (before any rarity runs out of cards).
/**
 * @param {Content} content
 * @returns {{ rarity: string, any: number, last: number }[]}
 */
export function packOdds(content) {
  const { weights, lastAtLeast } = cardRules(content).pack;
  const floor = Math.max(0, content.rarities.findIndex((/** @type {Record<string, any>} */ rarity) => rarity.id === lastAtLeast));
  const weighed = content.rarities.filter((/** @type {Record<string, any>} */ rarity) => (weights[rarity.id] ?? 0) > 0);
  const total = weighed.reduce((/** @type {number} */ sum, /** @type {Record<string, any>} */ rarity) => sum + weights[rarity.id], 0);
  const upper = weighed.filter((/** @type {Record<string, any>} */ rarity) => content.rarities.indexOf(rarity) >= floor).reduce((/** @type {number} */ sum, /** @type {Record<string, any>} */ rarity) => sum + weights[rarity.id], 0);
  return weighed.map((/** @type {Record<string, any>} */ rarity) => ({
    rarity: rarity.id,
    any: weights[rarity.id] / total,
    last: content.rarities.indexOf(rarity) >= floor ? weights[rarity.id] / upper : 0,
  }));
}

// The chance of a card for a profession's work of `minutes` (903): its
// share for each hour of the work, up to the most.
/**
 * @param {number} minutes
 * @param {Content} content
 */
export function workCardChance(minutes, content) {
  const { professionPerHour, professionMax } = cardRules(content).drops;
  return Math.min(professionMax, (professionPerHour * Math.max(0, minutes)) / 60);
}

// The report's line of the collection's bonus (884 A: "Kolekcja kart: +3%
// XP i +3% złota z wyprawy."), where it gave some of the exploration's XP
// or gold; none after a faint, which loses them.
/**
 * @param {Record<string, any>} hunt
 * @param {Content} content
 * @returns {string | null}
 */
export function cardBonusLine(hunt, content) {
  const bonus = hunt.cardsBonus;
  if (!bonus || !cardRules(content) || hunt.forfeit || !(hunt.xp > 0 || hunt.gold > 0)) return null;
  const percent = (/** @type {number} */ share) => Math.round(share * 1000) / 10;
  return say(cardRules(content).texts.collection, 'report', 0, { xp: percent(bonus.xp), gold: percent(bonus.gold) });
}

// --- The collection and the deck ------------------------------------------

// The starter deck Szczęsny gives (874 A).
/**
 * @param {Content} content
 * @returns {string[]}
 */
export const starterDeck = (content) => [...cardRules(content).starter.monsters];

// Why `ids` is no deck of the character's, or null: deckSize cards, each a
// card it has, once.
/**
 * @param {unknown} ids
 * @param {Set<string>} owned
 * @param {Content} content
 * @returns {{ code: string, message: string } | null}
 */
export function deckBlock(ids, owned, content) {
  const size = cardRules(content).deckSize;
  if (!Array.isArray(ids) || ids.length !== size || ids.some((id) => typeof id !== 'string')) return { code: 'invalid_deck', message: `Talia to dokładnie ${size} kart.` };
  if (new Set(ids).size !== ids.length) return { code: 'invalid_deck', message: 'Każda karta może być w talii tylko raz.' };
  if (ids.some((id) => !isCard(id, content) || !owned.has(id))) return { code: 'invalid_deck', message: 'W talii mogą być tylko karty z Twojej kolekcji.' };
  return null;
}

// „Najlepsza możliwa” (the author, 27.11.2026: „bierze najwyższe możliwe
// statystyki + rozkład kart 4/4/4 jeśli chodzi o typy”): the strongest deck
// the collection (the copies of each card) gives, as deckBlock allows it.
// The cards rank by their strength at their levels (cardStrength), then the
// rarer, then the higher level, then by id. The best deckSize / types of
// each type (4/4/4); the places a type has too few cards for go to the best
// cards left of the others (`short`: those types). A collection of fewer
// cards than a deck takes them all (`missing`: the places left empty).
/**
 * @param {Map<string, number>} collection
 * @param {Content} content
 * @returns {{ cards: string[], short: string[], missing: number }}
 */
export function bestDeck(collection, content) {
  const { deckSize, types } = cardRules(content);
  const rarities = content.rarities.map((/** @type {{ id: string }} */ rarity) => rarity.id);
  const ranked = [...collection]
    .filter(([id, copies]) => isCard(id, content) && copies > 0)
    .map(([id, copies]) => {
      const level = cardLevel(copies, content);
      return { id, type: cardType(id, content), strength: cardStrength(id, level, content), rarity: rarities.indexOf(cardRarity(id, content)), level };
    })
    .sort((a, b) => b.strength - a.strength || b.rarity - a.rarity || b.level - a.level || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const each = Math.floor(deckSize / types.length);
  /** @type {string[]} */
  const short = [];
  const picked = types.flatMap((/** @type {{ id: string }} */ type) => {
    const ofType = ranked.filter((card) => card.type === type.id).slice(0, each);
    if (ofType.length < each) short.push(type.id);
    return ofType;
  });
  const rest = ranked.filter((card) => !picked.includes(card)).slice(0, deckSize - picked.length);
  const cards = [...picked, ...rest].map((card) => card.id);
  return { cards, short, missing: deckSize - cards.length };
}

// The deck a character with no whole deck of its own defends with at the
// Arena's Karty (the author, 3.12.2026: „Niech osoby które nie grały nigdy w
// karty na Arenie też grają tam w obronie … bronią choćby defaultową
// talią”): the best deck (bestDeck) of its collection and a copy of each
// card of the starter deck it lacks, so a whole one, 4/4/4, each card at
// the level its copies give.
/**
 * @param {Map<string, number>} collection
 * @param {Content} content
 * @returns {{ id: string, level: number }[]}
 */
export function defenceDeck(collection, content) {
  const pool = new Map([...collection].filter(([id, copies]) => isCard(id, content) && copies > 0));
  for (const id of starterDeck(content)) if (!pool.has(id)) pool.set(id, 1);
  return bestDeck(pool, content).cards.map((id) => ({ id, level: cardLevel(pool.get(id) ?? 1, content) }));
}

// --- Szczęsny --------------------------------------------------------------

// Szczęsny's tiers (873 A), the first one first.
/**
 * @param {Content} content
 * @returns {Record<string, any>[]}
 */
export const hostTiers = (content) => cardRules(content).host.tiers;

// A tier by its number (1 for the first), or null.
/**
 * @param {unknown} number
 * @param {Content} content
 * @returns {Record<string, any> | null}
 */
export const hostTier = (number, content) => (Number.isInteger(number) ? (hostTiers(content)[/** @type {number} */ (number) - 1] ?? null) : null);

// The stake's base at a character level, as the Koło Fortuny's lowest stake
// grows (875 A): `step` gold, and `step` more for each levelsPerStep levels.
/**
 * @param {number} level
 * @param {Content} content
 */
export function stakeBase(level, content) {
  const { step, levelsPerStep } = cardRules(content).stakes;
  return step * Math.max(1, Math.floor(level / levelsPerStep));
}

// A tier's stake at a character level: its `stake` times the base.
/**
 * @param {Record<string, any>} tier
 * @param {number} level
 * @param {Content} content
 */
export const tierStake = (tier, level, content) => tier.stake * stakeBase(level, content);

// The card the first win over a tier gives (873 A): a card of the tier's
// rarity, first one the character has not got, then one it has fewest
// copies of (`had`, the copies it gave away too: cardHave; those past the
// top level count for none more), a card of `back` as in drawCard; drawn
// from `seed`. Null when the game has no card of it.
/**
 * @param {Record<string, any>} tier
 * @param {Map<string, number>} had the copies the character has had, by card
 * @param {string} seed
 * @param {Content} content
 * @param {Iterable<string>} [back]
 * @returns {string | null}
 */
export function firstWinCard(tier, had, seed, content, back = []) {
  const fitting = [...cardHomes(content).keys()].filter((id) => cardRarity(id, content) === tier.firstWin.rarity).sort();
  if (fitting.length === 0) return null;
  const top = cardRules(content).stats.maxLevel;
  const count = (/** @type {string} */ id) => Math.min(top, had.get(id) ?? 0);
  const fewest = Math.min(...fitting.map(count));
  return drawCard(fitting, fitting.filter((id) => count(id) === fewest), new Set(back), createRng(`${seed}:first-win`).next());
}

// --- The hero --------------------------------------------------------------

// A class's hero skill (872 A, point 8) at an evolution stage: its kind, name
// and words with the number filled in, and its number (power) at that stage;
// a later stage than the data's takes the last. Null for a class without one.
/**
 * @param {string} classId
 * @param {number} stage
 * @param {Content} content
 * @returns {{ id: string, kind: string, name: string, text: string, power: number } | null}
 */
export function heroSkill(classId, stage, content) {
  const hero = cardRules(content).heroes.find((/** @type {{ id: string }} */ one) => one.id === classId);
  if (!hero) return null;
  const power = hero.power[Math.min(Math.max(0, stage), hero.power.length - 1)];
  const percent = String(Math.round(power * 100));
  const text = [hero.text, ...(hero.plus && power > 0 ? [hero.plus] : [])].join(' ').replaceAll('{power}', percent);
  return { id: hero.id, kind: hero.kind, name: hero.name, text, power };
}

// --- The rival's hero (900 A) ----------------------------------------------

// A card's blow on another this round: its Atak, typeBonus more against a
// type it beats and `extra` more from a hero's skill, as roundHits deals it.
/**
 * @param {MatchCard} card
 * @param {MatchCard} target
 * @param {number} extra
 * @param {Content} content
 */
export const cardBlow = (card, target, extra, content) =>
  Math.max(1, Math.round(card.attack * (1 + (typeBeats(card.type, target.type, content) ? cardRules(content).typeBonus : 0)) * (1 + extra)));

// --- Karty efektów (976, 977) ------------------------------------------------

// The effect cards' rules (cards.json effects), or null where the data has none.
/** @param {Content} content */
export const effectRules = (content) => cardRules(content).effects ?? null;

// An effect card's rule by its id, or null.
/**
 * @param {string} id
 * @param {Content} content
 * @returns {Record<string, any> | null}
 */
export const effectById = (id, content) => effectRules(content)?.cards.find((/** @type {{ id: string }} */ one) => one.id === id) ?? null;

/**
 * @param {unknown} id
 * @param {Content} content
 */
export const isEffect = (id, content) => typeof id === 'string' && effectById(id, content) !== null;

// An effect card's strength at a level: its power and perLevel for each
// level over the first, never over `most` (Pęta: 100% at the 5th level).
/**
 * @param {string} id
 * @param {number} level
 * @param {Content} content
 */
export function effectPower(id, level, content) {
  const effect = effectById(id, content);
  if (!effect) return 0;
  return Math.min(effect.most ?? 1, Math.round((effect.power + effect.perLevel * (cardLevel(level, content) - 1)) * 1000) / 1000);
}

// An effect card as the page shows it: its name, kind, target, rarity with
// its colour and form for a card, level, strength and words with it.
/**
 * @param {string} id
 * @param {number} level
 * @param {Content} content
 * @param {Record<string, any>} [extra]
 */
export function effectView(id, level, content, extra = {}) {
  const effect = /** @type {Record<string, any>} */ (effectById(id, content));
  const rarity = content.raritiesById[effect.rarity];
  const power = effectPower(id, level, content);
  return {
    id,
    effect: true,
    name: effect.name,
    kind: effect.kind,
    target: effect.target,
    rarity: rarity.id,
    rarityName: rarity.forms?.f ?? rarity.name,
    color: rarity.color,
    level: cardLevel(level, content),
    power,
    short: effect.short.replace('{power}', String(Math.round(power * 100))),
    text: effect.text.replace('{power}', String(Math.round(power * 100))),
    ...extra,
  };
}

// Why a deck's effect cards cannot be saved, or null: at most `slots` of
// them, each once, each an effect card the character has (`owned`, the ids).
/**
 * @param {unknown} ids
 * @param {Iterable<string>} owned
 * @param {Content} content
 * @returns {{ code: string, message: string } | null}
 */
export function effectDeckBlock(ids, owned, content) {
  const rules = effectRules(content);
  if (ids === undefined || ids === null) return null;
  if (!Array.isArray(ids) || !rules || ids.length > rules.slots || ids.some((id) => !isEffect(id, content)) || new Set(ids).size !== ids.length) {
    return { code: 'invalid_effects', message: 'Za dużo kart efektów w talii albo dwie takie same.' };
  }
  const mine = new Set(owned);
  if (ids.some((id) => !mine.has(id))) return { code: 'effect_missing', message: 'Nie masz tej karty efektu.' };
  return null;
}

// An effect card of a rarity for the character (first wins on Szczęsny's
// tiers, 977.3 B), of the rarity asked, as every source picks (pickCard):
// one it has not got first, one at its top level only once every effect card
// is; null when none is left.
/**
 * @param {string} rarity
 * @param {CardHave} have
 * @param {string} seed
 * @param {Content} content
 * @returns {string | null}
 */
export function effectOfRarity(rarity, have, seed, content) {
  const pool = (effectRules(content)?.cards ?? []).filter((/** @type {{ rarity: string }} */ one) => one.rarity === rarity).map((/** @type {{ id: string }} */ one) => one.id);
  return pickCard(pool, createRng(`${seed}:effect`), have);
}

// An effect card drawn by `rng` with the chance `chance`: one of a rarity
// drawn by the effects' weights, then one of that rarity, as a pack's card
// (drawByWeight): one at its top level only once every effect card is, as a
// copy past it. Null for none.
/**
 * @param {{ next: () => number }} rng
 * @param {number} chance
 * @param {CardHave} have
 * @param {Record<string, any>} rules
 * @returns {string | null}
 */
function drawEffect(rng, chance, have, rules) {
  const comes = rng.next() < chance;
  const rarityRoll = rng.next();
  const cardRoll = rng.next();
  if (!comes) return null;
  const pools = Object.keys(rules.weights).map((rarity) => ({
    weight: rules.weights[rarity],
    ids: rules.cards.filter((/** @type {{ rarity: string }} */ one) => one.rarity === rarity).map((/** @type {{ id: string }} */ one) => one.id),
  }));
  return drawByWeight(pools, [rarityRoll, cardRoll], have);
}

// An effect card in the day's pack (977.3 B), with the chance packChance
// (drawEffect). Null for none.
/**
 * @param {CardHave & { seed: string }} draw
 * @param {Content} content
 * @returns {string | null}
 */
export function packEffect({ seed, ...have }, content) {
  const rules = effectRules(content);
  if (!rules) return null;
  return drawEffect(createRng(`${seed}:pack-effect`), rules.packChance, have, rules);
}

// A rare effect card of an exploration or of a Labyrinth guardian beaten
// (977.3 B), with the chance `chance` (effects.drops; drawEffect). Null for
// none.
/**
 * @param {CardHave & { seed: string, chance: number }} draw
 * @param {Content} content
 * @returns {string | null}
 */
export function effectDrop({ seed, chance, ...have }, content) {
  const rules = effectRules(content);
  if (!rules || !(chance > 0)) return null;
  return drawEffect(createRng(`${seed}:effect-drop`), Math.min(1, chance), have, rules);
}

// What a side's effect card of the round does to the blows (roundHits):
// its own cards' blows stronger (boost: one card, rally: all), its own
// cards' blows taken weaker (shield), the other side's card's blows weaker
// (bind) and the other side's blows at its cards missing (mist, a chance).
// Heal, bolt and curse work on the cards themselves (applyEffect).
/**
 * @param {Side} side
 * @param {EffectUse | null | undefined} use
 * @param {Side} other
 * @param {Content} content
 * @returns {{ boost: Record<number, number>, rally: number, guard: Record<number, number>, bind: Record<number, number>, mist: number }}
 */
function effectMods(side, use, other, content) {
  /** @type {{ boost: Record<number, number>, rally: number, guard: Record<number, number>, bind: Record<number, number>, mist: number }} */
  const mods = { boost: {}, rally: 0, guard: {}, bind: {}, mist: 0 };
  const played = use ? (side.effects ?? []).find((one) => one.key === use.key) : null;
  const effect = played ? effectById(played.id, content) : null;
  if (!played || !effect) return mods;
  const power = effectPower(played.id, played.level, content);
  if (effect.kind === 'boost' && Number.isInteger(use?.target)) mods.boost[/** @type {number} */ (use?.target)] = power;
  if (effect.kind === 'shield' && Number.isInteger(use?.target)) mods.guard[/** @type {number} */ (use?.target)] = power;
  if (effect.kind === 'rally') mods.rally = power;
  if (effect.kind === 'mist') mods.mist = power;
  if (effect.kind === 'bind' && Number.isInteger(use?.target)) {
    const key = other.lines[/** @type {number} */ (use?.target)];
    if (key !== null && key !== undefined) mods.bind[key] = power;
  }
  return mods;
}

// A side's effect card played on the cards themselves, at the start of the
// round, before its blows: Żywa woda heals its card, Piorun Peruna takes a
// share of the other side's card's Życie (never all of it), Klątwa słabości
// weakens it for the rest of the match. The card is played: `used`.
// Returns the round's account of it, or null.
/**
 * @param {Side} side
 * @param {EffectUse | null | undefined} use
 * @param {Side} other
 * @param {Content} content
 * @returns {EffectLog | null}
 */
function applyEffect(side, use, other, content) {
  const played = use ? (side.effects ?? []).find((one) => one.key === use.key && !one.used) : null;
  const effect = played ? effectById(played.id, content) : null;
  if (!use || !played || !effect) return null;
  played.used = true;
  const power = effectPower(played.id, played.level, content);
  const rivalCard = effect.target === 'rival' && Number.isInteger(use.target) ? other.lines[/** @type {number} */ (use.target)] : null;
  if (effect.kind === 'heal' && Number.isInteger(use.target)) {
    const card = side.cards[/** @type {number} */ (use.target)];
    if (card) card.life = Math.min(card.max, card.life + Math.max(1, Math.round(card.max * power)));
  }
  if (effect.kind === 'bolt' && rivalCard !== null && rivalCard !== undefined) {
    const card = other.cards[rivalCard];
    card.life = Math.max(1, card.life - Math.max(1, Math.round(card.life * power)));
  }
  if (effect.kind === 'curse' && rivalCard !== null && rivalCard !== undefined) {
    const card = other.cards[rivalCard];
    card.cursed = Math.max(card.cursed ?? 0, power);
  }
  return { key: use.key, ...(use.target !== undefined && { target: use.target }), id: played.id, kind: effect.kind, power };
}

// The rival's effect card for the round (977.4 A), chosen once its cards are
// laid, so the player sees it before answering: of its effect cards not
// played, the one and its target that most change the round as it stands
// against the player's cards on the table, the Życie taken on each side
// and a card beaten worth twice its Atak more, as autoTurn counts it; none
// unless it gains at least a tenth of the rival's Atak on the table, so it
// keeps its cards for a round that needs them. Mgła counts the blows it
// takes off by its chance. Null for none.
/**
 * @param {Match} match
 * @param {Content} content
 * @returns {EffectUse | null}
 */
export function rivalEffect(match, content) {
  const { foe, me } = match;
  const left = (foe.effects ?? []).filter((one) => !one.used);
  if (left.length === 0 || me.lines.every((key) => key === null)) return null;
  // The round as it stands for the rival, its effect applied to a copy.
  /** @param {EffectUse | null} use */
  const score = (use) => {
    const trial = clone(match);
    trial.foe.effectPlan = use;
    if (use) applyEffect(trial.foe, use, trial.me, content);
    const mist = use ? effectMods(trial.foe, use, trial.me, content).mist : 0;
    // What a heal or a bolt did before the blows.
    let total = lifeLeft(trial.foe) - lifeLeft(match.foe) + (lifeLeft(match.me) - lifeLeft(trial.me));
    for (const hit of roundHits(trial, content)) {
      const side = trial[hit.side === 'me' ? 'foe' : 'me'];
      const target = side.cards[hit.target.key];
      const damage = hit.side === 'me' ? hit.damage * (1 - mist) : hit.damage;
      const dealt = Math.min(damage, target.life);
      const sign = hit.side === 'foe' ? 1 : -1;
      total += sign * (dealt + (dealt >= target.life ? 2 * target.attack : 0));
      target.life -= dealt;
    }
    return total;
  };
  const base = score(null);
  const attack = foe.lines.filter((key) => key !== null).reduce((sum, key) => sum + foe.cards[/** @type {number} */ (key)].attack, 0);
  /** @type {EffectUse | null} */
  let best = null;
  let bestGain = Math.max(1, attack * 0.1);
  for (const played of left) {
    const effect = effectById(played.id, content);
    if (!effect) continue;
    /** @type {(number | undefined)[]} */
    const targets =
      effect.target === 'own' ? foe.lines.filter((key) => key !== null).map((key) => /** @type {number} */ (key)) : effect.target === 'rival' ? [0, 1, 2].filter((line) => me.lines[line] !== null) : [undefined];
    for (const target of targets) {
      /** @type {EffectUse} */
      const use = target === undefined ? { key: played.key } : { key: played.key, target };
      const gain = score(use) - base;
      if (gain > bestGain) {
        bestGain = gain;
        best = use;
      }
    }
  }
  return best;
}

// The rival's hero, where it has one (the Arena's players' decks, played by
// the server for an absent player with its hero card, 900 A; Szczęsny has
// none): its skill once a match, chosen at the start of a round once the
// rival's cards are laid, so the player sees it before answering, and only
// where it does something against a card of the player's that stands on
// the table (so never in the first round). Szarża on the card whose blow it
// makes beat the card it faces, the most dangerous one; Celny strzał on the
// card that beats with it another of the player's cards than the one it
// hits anyway, the most dangerous; Przemiana on the strongest card that
// does not beat the card it faces, into the type that does; Wskrzeszenie on
// the strongest card the card it faces will beat; Podmiana takes that card
// back to the reserve, the reserve's card best against the card it faces
// taking its line. Przemiana and Podmiana change the table at once; the
// others work in the round (roundHits, playTurn). Returns the line of the
// card Podmiana laid, new on the table, or null.
/**
 * @param {Match} match
 * @param {Content} content
 * @returns {number | null}
 */
function rivalSkill(match, content) {
  const { foe, me } = match;
  const hero = foe.hero && !foe.hero.used ? heroSkill(foe.hero.classId, foe.hero.stage, content) : null;
  if (!hero || !foe.hero) return null;
  // The rival's cards facing a card of the player's that stands on the table.
  const facing = LINES.filter((line) => foe.lines[line] !== null && me.lines[line] !== null).map((line) => ({
    line,
    card: foe.cards[/** @type {number} */ (foe.lines[line])],
    other: me.cards[/** @type {number} */ (me.lines[line])],
  }));
  /** @typedef {{ line: number, card: MatchCard, other: MatchCard }} Pair */
  // The pair worth the most, the front one first among equal ones.
  /**
   * @param {Pair[]} pairs
   * @param {(pair: Pair) => number} worth
   */
  const best = (pairs, worth) => [...pairs].sort((a, b) => worth(b) - worth(a) || a.line - b.line)[0] ?? null;
  // The rival's card falls to the blow of the card it faces.
  /** @param {Pair} pair */
  const falls = (pair) => cardBlow(pair.other, pair.card, 0, content) >= pair.card.life;
  /** @type {RivalPlan | null} */
  let plan = null;
  /** @type {number | null} */
  let laid = null;
  if (hero.kind === 'fury') {
    const pick = best(
      facing.filter((pair) => cardBlow(pair.card, pair.other, hero.power, content) >= pair.other.life && cardBlow(pair.card, pair.other, 0, content) < pair.other.life),
      (pair) => pair.other.attack,
    );
    if (pick) plan = { kind: 'fury', card: pick.card.key };
  } else if (hero.kind === 'aim') {
    /** @type {{ line: number, at: number, card: MatchCard, target: MatchCard }[]} */
    const shots = [];
    for (const line of LINES) {
      for (const at of LINES) {
        const card = onLine(foe, line);
        const target = onLine(me, at);
        // Another card than the one it hits anyway.
        if (card && target && at !== targetLine(me, line) && cardBlow(card, target, hero.power, content) >= target.life) shots.push({ line, at, card, target });
      }
    }
    shots.sort((a, b) => b.target.attack - a.target.attack || a.line - b.line || a.at - b.at);
    if (shots[0]) plan = { kind: 'aim', card: shots[0].card.key, target: shots[0].at };
  } else if (hero.kind === 'shift') {
    const pick = best(
      facing.filter((pair) => !typeBeats(pair.card.type, pair.other.type, content)),
      (pair) => pair.card.attack,
    );
    const type = pick && cardRules(content).types.find((/** @type {{ id: string, target: string }} */ one) => one.target === pick.other.type);
    if (pick && type) {
      pick.card.type = type.id;
      pick.card.shifted = true;
      plan = { kind: 'shift', card: pick.card.key, type: type.id };
    }
  } else if (hero.kind === 'revive') {
    const pick = best(facing.filter(falls), (pair) => pair.card.attack);
    if (pick) plan = { kind: 'revive', card: pick.card.key };
  } else if (hero.kind === 'swap' && foe.hand.length > 0) {
    const pick = best(facing.filter(falls), (pair) => pair.card.attack);
    if (pick) {
      const against = [pick.other];
      const swap = [...foe.hand].sort((a, b) => cardWorth(foe.cards[b], against, 2, content) - cardWorth(foe.cards[a], against, 2, content) || a - b)[0];
      foe.lines[pick.line] = swap;
      foe.hand = [...foe.hand.filter((key) => key !== swap), pick.card.key];
      plan = { kind: 'swap', card: pick.card.key, swap };
      laid = pick.line;
    }
  }
  if (!plan) return null;
  foe.hero.used = true;
  foe.plan = plan;
  return laid;
}

// What the rival's hero's skill of this round does to the blows, as the
// player's does to its own (playTurn): Szarża's card hits harder, and from
// the first evolution on so do Celny strzał's, Przemiana's and the card
// Podmiana laid; Celny strzał's hits the player's card on the line aimed at.
/**
 * @param {Match} match
 * @param {Content} content
 * @returns {{ boost: Record<number, number>, aim: { key: number, line: number } | null }}
 */
function rivalMods(match, content) {
  const plan = match.foe.plan;
  const hero = plan && match.foe.hero ? heroSkill(match.foe.hero.classId, match.foe.hero.stage, content) : null;
  /** @type {Record<number, number>} */
  const boost = {};
  if (!plan || !hero) return { boost, aim: null };
  if (plan.kind === 'fury') boost[plan.card] = hero.power;
  if ((plan.kind === 'aim' || plan.kind === 'shift') && hero.power > 0) boost[plan.card] = hero.power;
  if (plan.kind === 'swap' && hero.power > 0) boost[/** @type {number} */ (plan.swap)] = hero.power;
  return { boost, aim: plan.kind === 'aim' ? { key: plan.card, line: /** @type {number} */ (plan.target) } : null };
}

// The rival's part at the start of a round after the first: its cards laid
// (rivalSetup), then its hero's skill (rivalSkill). Returns the lines of
// its cards new on the table.
/**
 * @param {Match} match
 * @param {Content} content
 * @returns {number[]}
 */
function rivalRound(match, content) {
  const placed = rivalSetup(match, content);
  const laid = rivalSkill(match, content);
  // Its effect card of the round, once its cards stand (977.4 A).
  match.foe.effectPlan = rivalEffect(match, content);
  return laid === null || placed.includes(laid) ? placed : [...placed, laid].sort((a, b) => a - b);
}

// --- The match -------------------------------------------------------------

// The cards of a side left: on its lines, in its reserve and in its deck.
/**
 * @param {Side} side
 */
export const cardsLeft = (side) => side.lines.filter((key) => key !== null).length + side.hand.length + side.deck.length;

// The Życie a side has left, of every card not beaten.
/**
 * @param {Side} side
 */
export const lifeLeft = (side) => side.cards.filter((card) => !side.out.includes(card.key)).reduce((sum, card) => sum + card.life, 0);

// The reserve drawn up to its size from the deck.
/**
 * @param {Side} side
 * @param {Content} content
 */
export function refill(side, content) {
  const size = cardRules(content).hand;
  while (side.hand.length < size && side.deck.length > 0) side.hand.push(/** @type {number} */ (side.deck.shift()));
}

// What a card is worth to the rival's AI against the player's cards on the
// table: its Atak, more for each of them it beats, and its Życie, less for
// each that beats it (smart 2); without them (smart 1) its Atak and Życie.
/**
 * @param {MatchCard} card
 * @param {MatchCard[]} against
 * @param {number} smart
 * @param {Content} content
 */
function cardWorth(card, against, smart, content) {
  if (smart < 2 || against.length === 0) return card.attack + 0.4 * card.life;
  const beats = against.filter((other) => typeBeats(card.type, other.type, content)).length / against.length;
  const beaten = against.filter((other) => typeBeats(other.type, card.type, content)).length / against.length;
  return card.attack * (1 + cardRules(content).typeBonus * beats) + 0.4 * card.life * (1 - 0.5 * beaten);
}

// The rival's AI fills its empty lines from its reserve (the start of a
// round, before the player's turn), then draws its reserve up again: at
// random (smart 0), its strongest cards (1), or those strongest against the
// player's cards on the table (2), each on the line opposite a card of the
// player's it beats where it can, the hardiest in front. Returns the lines
// filled.
/**
 * @param {Match} match
 * @param {Content} content
 * @returns {number[]}
 */
function rivalSetup(match, content) {
  const { foe, me } = match;
  const empty = LINES.filter((line) => foe.lines[line] === null);
  const count = Math.min(empty.length, foe.hand.length);
  if (count === 0) {
    refill(foe, content);
    return [];
  }
  const rng = createRng(`${match.seed}:setup:${match.round}`);
  const against = me.lines.filter((key) => key !== null).map((key) => me.cards[/** @type {number} */ (key)]);
  /** @type {number[]} */
  let chosen;
  if (foe.smart <= 0) chosen = shuffled(foe.hand, rng).slice(0, count);
  else {
    chosen = [...foe.hand]
      .sort((a, b) => cardWorth(foe.cards[b], against, foe.smart, content) - cardWorth(foe.cards[a], against, foe.smart, content) || a - b)
      .slice(0, count);
  }
  /** @type {number[]} */
  const placed = [];
  const open = [...empty];
  /** @param {number} key @param {number} line */
  const put = (key, line) => {
    foe.lines[line] = key;
    placed.push(line);
    open.splice(open.indexOf(line), 1);
  };
  /** @type {number[]} */
  let rest = [...chosen];
  if (foe.smart > 0) {
    // On the line opposite a card it beats, where it can.
    for (const key of chosen) {
      const line = open.find((one) => me.lines[one] !== null && typeBeats(foe.cards[key].type, me.cards[/** @type {number} */ (me.lines[one])].type, content));
      if (line !== undefined) {
        put(key, line);
        rest = rest.filter((one) => one !== key);
      }
    }
    rest.sort((a, b) => foe.cards[b].life - foe.cards[a].life || a - b);
  }
  for (const key of rest) put(key, open[0]);
  foe.hand = foe.hand.filter((key) => !chosen.includes(key));
  refill(foe, content);
  return placed.sort((a, b) => a - b);
}

// A new match (871 B): each side's cards ({ id, level } in deck order, which
// the seed shuffles), its hero ({ classId, stage }, or none) and, for the
// rival, how its AI plays (`smart`); both reserves drawn and the rival's
// first lines laid. `seed` is the server's, never shown. A side's `boost`
// raises the Atak and Życie of all its cards by that share, rounded: the
// deck that defends on the Arena (915 B, card-arena.js), as the page
// shows its cards.
/**
 * @param {{ seed: string, me: { cards: { id: string, level: number }[], hero?: { classId: string, stage: number } | null, boost?: number, effects?: { id: string, level: number }[] }, foe: { cards: { id: string, level: number }[], hero?: { classId: string, stage: number } | null, smart?: number, boost?: number, effects?: { id: string, level: number }[] } }} setup
 * @param {Content} content
 * @returns {Match}
 */
export function newMatch({ seed, me, foe }, content) {
  /**
   * @param {Seat} who
   * @param {{ cards: { id: string, level: number }[], hero?: { classId: string, stage: number } | null, smart?: number, boost?: number, effects?: { id: string, level: number }[] }} spec
   * @returns {Side}
   */
  const side = (who, spec) => {
    const raised = (/** @type {number} */ value) => (spec.boost ? Math.round(value * (1 + spec.boost)) : value);
    const cards = spec.cards.map((card, key) => {
      const level = cardLevel(card.level, content);
      const stats = cardStats(card.id, level, content);
      const attack = raised(stats.attack);
      const life = raised(stats.life);
      return { key, id: card.id, level, type: cardType(card.id, content), attack, life, max: life };
    });
    return {
      cards,
      deck: shuffled(cards.map((card) => card.key), createRng(`${seed}:deck:${who}`)),
      hand: [],
      lines: [null, null, null],
      out: [],
      hero: spec.hero ? { classId: spec.hero.classId, stage: spec.hero.stage, used: false } : null,
      smart: spec.smart ?? 0,
      // Its effect cards (976, 977), at most the deck's slots, each once.
      effects: (spec.effects ?? [])
        .filter((one) => isEffect(one.id, content))
        .slice(0, effectRules(content)?.slots ?? 0)
        .map((one, key) => ({ key, id: one.id, level: cardLevel(one.level, content), used: false })),
    };
  };
  /** @type {Match} */
  const match = { v: 1, seed, round: 1, me: side('me', me), foe: side('foe', foe), last: null, result: null, end: null };
  refill(match.me, content);
  refill(match.foe, content);
  const placed = rivalSetup(match, content);
  match.last = { round: 0, hits: [], beaten: { me: [], foe: [] }, revived: null, skill: null, placed };
  return match;
}

// The card on a side's line, or null.
/**
 * @param {Side} side
 * @param {number} line
 * @returns {MatchCard | null}
 */
const onLine = (side, line) => (side.lines[line] === null ? null : side.cards[/** @type {number} */ (side.lines[line])]);

// The line a card on `line` hits: the one opposite, or the other side's
// first card from the front when there is none; null with no card at all.
/**
 * @param {Side} other
 * @param {number} line
 * @returns {number | null}
 */
function targetLine(other, line) {
  if (other.lines[line] !== null) return line;
  const first = LINES.find((one) => other.lines[one] !== null);
  return first ?? null;
}

// Why the player's turn cannot be played, or null: the match still on, the
// round the page saw, three lines with every card that stood on the table
// still on its line (only the Cień's skill takes one back to the reserve,
// the reserve's card it swaps in on its line), the new ones from the
// reserve on the empty lines, every empty line filled while the reserve has
// cards, and the hero's skill, once a match, used as its kind asks.
/**
 * @param {Match} match
 * @param {unknown} turn
 * @param {Content} content
 * @returns {{ code: string, message: string, status?: number } | null}
 */
export function turnBlock(match, turn, content) {
  if (match.result) return { code: 'match_over', message: 'Ta partia już się skończyła.', status: 409 };
  const asked = /** @type {Record<string, any>} */ (turn ?? {});
  if (asked.round !== match.round) return { code: 'stale_round', message: 'Partia poszła już dalej. Spróbuj jeszcze raz.', status: 409 };
  const { me, foe } = match;
  const lines = asked.lines;
  const invalid = { code: 'invalid_turn', message: 'Ustaw karty w trzech liniach.' };
  if (!Array.isArray(lines) || lines.length !== 3 || lines.some((key) => key !== null && !(Number.isInteger(key) && me.cards[key]))) return invalid;
  /** @type {number[]} */
  const placed = lines.filter((key) => key !== null);
  if (new Set(placed).size !== placed.length) return invalid;
  const skill = asked.skill ?? null;
  const hero = me.hero ? heroSkill(me.hero.classId, me.hero.stage, content) : null;
  if (skill !== null) {
    if (!me.hero || !hero) return { code: 'no_hero', message: 'Twoja klasa nie ma umiejętności bohatera.' };
    if (me.hero.used) return { code: 'skill_used', message: 'Umiejętność bohatera działa raz na partię.' };
    if (typeof skill !== 'object' || !Number.isInteger(skill.card)) return { code: 'invalid_skill', message: 'Wybierz kartę dla umiejętności bohatera.' };
  }
  // A card on the table stays on its line until it is beaten; only the
  // Cień's skill takes one back to the reserve, its line to the reserve's
  // card swapped in.
  const swapped = skill && hero?.kind === 'swap' ? skill.card : null;
  if (swapped !== null) {
    const line = me.lines.indexOf(swapped);
    if (line < 0 || !Number.isInteger(skill.swap) || !me.hand.includes(skill.swap) || lines[line] !== skill.swap) {
      return { code: 'invalid_skill', message: 'Wybierz kartę z linii i kartę z rezerwy, która zajmie jej miejsce.' };
    }
  }
  for (const line of LINES) {
    const standing = me.lines[line];
    if (standing !== null && standing !== swapped && lines[line] !== standing) return { code: 'card_kept', message: 'Karta zostaje na swojej linii, dopóki nie zostanie zbita.' };
    if (standing === null && lines[line] !== null && !me.hand.includes(lines[line])) return { code: 'not_in_hand', message: 'Tej karty nie ma w Twojej rezerwie.' };
  }
  // The reserve's cards left for the empty lines: the one swapped in by the
  // Cień takes its line, and the card it swaps goes to the reserve after it.
  const empty = LINES.filter((line) => me.lines[line] === null).length;
  const reserve = me.hand.length - (swapped !== null ? 1 : 0);
  if (lines.filter((key, line) => me.lines[line] === null && key !== null).length < Math.min(empty, reserve)) {
    return { code: 'lines_empty', message: 'Dołóż karty z rezerwy na puste linie.' };
  }
  // The effect card (976, 977): one of the side's not played, on its own
  // card standing on a line after the turn, or on the rival's card on a
  // line, as its target asks.
  const effect = asked.effect ?? null;
  if (effect !== null) {
    const owned = typeof effect === 'object' ? (me.effects ?? []).find((one) => one.key === effect.key) : null;
    const rule = owned ? effectById(owned.id, content) : null;
    if (!owned || !rule) return { code: 'invalid_effect', message: 'Nie masz takiej karty efektu.' };
    if (owned.used) return { code: 'effect_used', message: 'Ta karta efektu jest już zagrana.' };
    if (rule.target === 'own' && !(Number.isInteger(effect.target) && lines.includes(effect.target))) return { code: 'invalid_effect', message: 'Wskaż swoją kartę, która stoi w linii.' };
    if (rule.target === 'rival' && !(Number.isInteger(effect.target) && LINES.includes(effect.target) && foe.lines[effect.target] !== null)) {
      return { code: 'invalid_effect', message: 'Wskaż kartę rywala, która stoi w linii.' };
    }
  }
  if (skill !== null && hero) {
    const where = lines.indexOf(skill.card);
    if (hero.kind !== 'swap' && where < 0) return { code: 'invalid_skill', message: 'Wybierz kartę, która stoi w linii.' };
    if (hero.kind === 'aim' && !(Number.isInteger(skill.target) && LINES.includes(skill.target) && foe.lines[skill.target] !== null)) {
      return { code: 'invalid_skill', message: 'Wskaż kartę rywala, w którą bije Twoja karta.' };
    }
    if (hero.kind === 'shift' && !(cardRules(content).types.some((/** @type {{ id: string }} */ type) => type.id === skill.type) && skill.type !== me.cards[skill.card].type)) {
      return { code: 'invalid_skill', message: 'Wybierz nowy typ karty.' };
    }
  }
  return null;
}

// The blows of a round with the player's lines and skill as given (both
// checked by turnBlock): each card on the table hits the card opposite, or
// the rival's first from the front, Atak more by typeBonus against a type it
// beats and by the skill's power for the card it boosts this round; all at
// once, from the cards as they stand before the round. With the player's
// lines and skill applied to a copy of the match, so the page's preview and
// the round itself are the same.
/**
 * @param {Match} match
 * @param {Content} content
 * @param {{ boost?: Record<number, number>, aim?: { key: number, line: number } | null, effect?: EffectUse | null }} [mods]
 * @returns {Hit[]}
 */
export function roundHits(match, content, { boost = {}, aim = null, effect = null } = {}) {
  // The rival's hero's skill of this round (900 A), as the player's.
  const rival = rivalMods(match, content);
  // The effect cards of the round (976, 977): the player's as given, the
  // rival's as it chose (rivalEffect).
  const played = { me: effectMods(match.me, effect, match.foe, content), foe: effectMods(match.foe, match.foe.effectPlan, match.me, content) };
  /** @type {Hit[]} */
  const hits = [];
  for (const who of /** @type {Seat[]} */ (['me', 'foe'])) {
    const side = match[who];
    const other = match[who === 'me' ? 'foe' : 'me'];
    const mods = who === 'me' ? { boost, aim } : rival;
    for (const line of LINES) {
      const card = onLine(side, line);
      if (!card) continue;
      const aimed = mods.aim?.key === card.key && other.lines[mods.aim.line] !== null ? mods.aim.line : null;
      const at = aimed ?? targetLine(other, line);
      if (at === null) continue;
      const target = /** @type {MatchCard} */ (onLine(other, at));
      const advantage = typeBeats(card.type, target.type, content);
      const mine = played[who];
      const theirs = played[who === 'me' ? 'foe' : 'me'];
      const extra = (mods.boost[card.key] ?? 0) + (mine.boost[card.key] ?? 0) + mine.rally;
      // Weaker by a curse on the card, by the other side's Pęta on it and by
      // the other side's Kamienna skóra on its target.
      const cut = 1 - (1 - (card.cursed ?? 0)) * (1 - (theirs.bind[card.key] ?? 0)) * (1 - (theirs.guard[target.key] ?? 0));
      const damage = cut >= 1 ? 0 : cut > 0 ? Math.max(1, Math.round(cardBlow(card, target, extra, content) * (1 - cut))) : cardBlow(card, target, extra, content);
      hits.push({ side: who, line, key: card.key, target: { line: at, key: target.key }, damage, advantage, boosted: extra > 0 || aimed !== null });
    }
  }
  return hits;
}

// The player's turn played (checked by turnBlock first): its lines laid,
// its skill used, the round's blows dealt at once, the cards with no Życie
// beaten (a Kleryk's chosen card back with its share of Życie), the match
// over when a side has no cards left or the rounds run out; else both
// reserves drawn up and the rival's lines filled for the next round.
/**
 * @param {Match} current
 * @param {Turn} turn
 * @param {Content} content
 * @returns {Match}
 */
export function playTurn(current, turn, content) {
  const match = clone(current);
  const { me, foe } = match;
  const skill = turn.skill ?? null;
  const hero = skill && me.hero ? heroSkill(me.hero.classId, me.hero.stage, content) : null;
  // The Cień's card goes back to the reserve with the Życie it has.
  if (hero?.kind === 'swap' && skill) me.hand.push(skill.card);
  me.lines = [...turn.lines];
  me.hand = me.hand.filter((key) => !me.lines.includes(key));
  /** @type {Record<number, number>} */
  const boost = {};
  /** @type {{ key: number, line: number } | null} */
  let aim = null;
  let revive = null;
  if (hero && skill && me.hero) {
    me.hero.used = true;
    if (hero.kind === 'fury') boost[skill.card] = hero.power;
    if (hero.kind === 'aim') {
      aim = { key: skill.card, line: /** @type {number} */ (skill.target) };
      if (hero.power > 0) boost[skill.card] = hero.power;
    }
    if (hero.kind === 'shift') {
      me.cards[skill.card].type = /** @type {string} */ (skill.type);
      me.cards[skill.card].shifted = true;
      if (hero.power > 0) boost[skill.card] = hero.power;
    }
    if (hero.kind === 'swap' && hero.power > 0) boost[/** @type {number} */ (skill.swap)] = hero.power;
    if (hero.kind === 'revive') revive = skill.card;
  }
  // The effect cards of the round (976, 977), the player's and the
  // rival's: what works on the cards themselves first (applyEffect), the
  // rest in the blows (roundHits), and Mgła's misses from the match's seed.
  const effect = turn.effect ?? null;
  const rivalUse = foe.effectPlan ?? null;
  const myEffect = applyEffect(me, effect, foe, content);
  const theirEffect = applyEffect(foe, rivalUse, me, content);
  const hits = roundHits(match, content, { boost, aim, effect: myEffect ? effect : null });
  const mist = { me: effectMods(me, myEffect ? effect : null, foe, content).mist, foe: effectMods(foe, theirEffect ? rivalUse : null, me, content).mist };
  const misses = createRng(`${match.seed}:mist:${match.round}`);
  for (const hit of hits) {
    // A blow at a side whose Mgła is on.
    const shrouded = mist[hit.side === 'me' ? 'foe' : 'me'];
    if (shrouded > 0 && misses.next() < shrouded) {
      hit.damage = 0;
      hit.missed = true;
      const log = hit.side === 'me' ? theirEffect : myEffect;
      if (log) log.misses = (log.misses ?? 0) + 1;
    }
  }
  for (const hit of hits) {
    const side = match[hit.side === 'me' ? 'foe' : 'me'];
    const card = side.cards[hit.target.key];
    card.life = Math.max(0, card.life - hit.damage);
  }
  /** @type {{ me: number[], foe: number[] }} */
  const beaten = { me: [], foe: [] };
  let revived = null;
  // The rival's hero's Wskrzeszenie of this round (rivalSkill, 900 A).
  const rivalPlan = foe.plan ?? null;
  const rivalHero = rivalPlan?.kind === 'revive' && foe.hero ? heroSkill(foe.hero.classId, foe.hero.stage, content) : null;
  /** @type {number | null} */
  let rivalRevived = null;
  for (const who of /** @type {Seat[]} */ (['me', 'foe'])) {
    const side = match[who];
    for (const line of LINES) {
      const card = onLine(side, line);
      if (!card || card.life > 0) continue;
      if (who === 'me' && card.key === revive && hero) {
        card.life = Math.max(1, Math.round(card.max * hero.power));
        revived = card.key;
        continue;
      }
      if (who === 'foe' && rivalHero && card.key === rivalPlan?.card) {
        card.life = Math.max(1, Math.round(card.max * rivalHero.power));
        rivalRevived = card.key;
        continue;
      }
      side.lines[line] = null;
      side.out.push(card.key);
      beaten[who].push(card.key);
    }
  }
  match.last = {
    round: match.round,
    hits,
    beaten,
    revived,
    skill: hero && skill ? { ...skill, kind: hero.kind } : null,
    placed: [],
    ...(rivalPlan && { rivalSkill: rivalPlan, rivalRevived }),
    ...(myEffect && { effect: myEffect }),
    ...(theirEffect && { rivalEffect: theirEffect }),
  };
  delete foe.plan;
  foe.effectPlan = null;
  const mine = cardsLeft(me);
  const theirs = cardsLeft(foe);
  if (mine === 0 || theirs === 0) {
    match.result = mine === 0 && theirs === 0 ? 'drawn' : mine === 0 ? 'lost' : 'won';
    match.end = 'out';
    return match;
  }
  if (match.round >= cardRules(content).roundCap) {
    const life = lifeLeft(me) - lifeLeft(foe);
    match.result = mine !== theirs ? (mine > theirs ? 'won' : 'lost') : life !== 0 ? (life > 0 ? 'won' : 'lost') : 'drawn';
    match.end = 'cap';
    return match;
  }
  match.round += 1;
  refill(me, content);
  match.last.placed = rivalRound(match, content);
  return match;
}

// The player gives up: the match lost.
/**
 * @param {Match} current
 * @returns {Match}
 */
export function surrenderMatch(current) {
  const match = clone(current);
  match.result = 'lost';
  match.end = 'surrender';
  return match;
}

// --- The reserve drawn anew (the author, 19.11.2026) -------------------------

// Why the player cannot draw its reserve anew now, or null (the author,
// 19.11.2026: „Trzeba też dodac do gry w karty opcję przelosowania ręki, bo
// nie raz trafią się 4 jednostki tej samej kategorii i łatwo przegrać z
// powodu felernego RNG”): the match still on, its first round, no card of
// the player's laid on a line yet (its first turn not played), and once a
// match. A match kept from before has no mark of it (`redrawn`), so it may
// be drawn anew while it still stands so.
/**
 * @param {Match} match
 * @param {Content} content
 * @returns {{ code: string, message: string, status?: number } | null}
 */
export function redrawBlock(match, content) {
  const texts = cardRules(content).texts.redraw;
  if (match.result) return { code: 'match_over', message: 'Ta partia już się skończyła.', status: 409 };
  if (match.me.redrawn) return { code: 'redraw_used', message: texts.used, status: 409 };
  if (match.round !== 1 || match.me.lines.some((key) => key !== null)) return { code: 'redraw_late', message: texts.late, status: 409 };
  return null;
}

// A side's reserve drawn anew, in place: its cards to the bottom of its
// deck in their order, and a whole reserve drawn from the top (refill). In
// the first round the deck holds deckSize less a reserve, more than a
// reserve, so every card drawn is another one; nothing random.
/**
 * @param {Side} side
 * @param {Content} content
 */
export function redrawSide(side, content) {
  side.deck = [...side.deck, ...side.hand];
  side.hand = [];
  refill(side, content);
  side.redrawn = true;
}

// The player's reserve drawn anew (checked by redrawBlock first). The
// rival laid its cards first and never sees the reserve, so it plays on as
// it would have.
/**
 * @param {Match} current
 * @param {Content} content
 * @returns {Match}
 */
export function redrawReserve(current, content) {
  const match = clone(current);
  redrawSide(match.me, content);
  return match;
}

// A turn for the player's side chosen by the game (the simulations, and a
// live match's move missed, card-duel.js; the Arena's absent players are
// played as Szczęsny, rivalSetup): its reserve's cards on its empty lines,
// those that hit hardest and take least this round (every way of them is
// tried: 4 cards on 3 lines is 24 at most), with no skill.
/**
 * @param {Match} match
 * @param {Content} content
 * @returns {Turn}
 */
export function autoTurn(match, content) {
  const { me } = match;
  const empty = LINES.filter((line) => me.lines[line] === null);
  const count = Math.min(empty.length, me.hand.length);
  /** @type {number[][]} */
  const picks = [];
  /** @param {number[]} chosen */
  const choose = (chosen) => {
    if (chosen.length === count) {
      picks.push(chosen);
      return;
    }
    for (const key of me.hand) if (!chosen.includes(key)) choose([...chosen, key]);
  };
  choose([]);
  /** @type {(number | null)[]} */
  let best = [...me.lines];
  let bestScore = -Infinity;
  for (const pick of picks) {
    // The cards picked, in their order, on the empty lines from the front.
    const lines = [...me.lines];
    pick.forEach((key, index) => (lines[empty[index]] = key));
    const trial = clone(match);
    trial.me.lines = lines;
    // The Życie taken on each side, and a beaten card worth twice its Atak
    // more: it hits no more.
    let score = 0;
    for (const hit of roundHits(trial, content)) {
      const side = trial[hit.side === 'me' ? 'foe' : 'me'];
      const target = side.cards[hit.target.key];
      const dealt = Math.min(hit.damage, target.life);
      const sign = hit.side === 'me' ? 1 : -1;
      score += sign * (dealt + (dealt >= target.life ? 2 * target.attack : 0));
      target.life -= dealt;
    }
    if (score > bestScore) {
      bestScore = score;
      best = lines;
    }
  }
  return { round: match.round, lines: best, skill: null };
}

// --- Szybka partia (1490 A) --------------------------------------------------

// A turn for the player's side chosen by the game in full (1490 A, the
// author's choice, 5.12.2026: „Gra prowadzi Twoją talię tak jak talie
// obrońców na Arenie: wykłada najmocniejsze karty przeciw kartom rywala, a
// kartę bohatera i karty efektów zagrywa wtedy, gdy się opłaca”): its
// reserve's cards on its empty lines as the game's own move lays them
// against the rival's cards laid (autoTurn: every way tried, which beat the
// Arena's way of laying, rivalSetup, in every simulation of 5.12.2026),
// then, on a copy with the sides swapped, its hero's skill where it does
// something against the rival's cards (rivalSkill) and its effect card
// where it gains enough (rivalEffect), as the decks that defend on the
// Arena play them, in the shape turnBlock checks. Its reserve is drawn up
// at the round's end, as the player's always is, so the Cień's Podmiana
// swaps in a card of the reserve as the turn has it; where it would swap a
// card laid only now, that line takes the other card at once and the skill
// waits.
/**
 * @param {Match} match
 * @param {Content} content
 * @returns {Turn}
 */
export function smartTurn(match, content) {
  const placed = autoTurn(match, content).lines;
  const mirror = clone(match);
  const own = mirror.me;
  mirror.me = mirror.foe;
  mirror.foe = own;
  own.deck = [];
  own.lines = [...placed];
  own.hand = own.hand.filter((key) => !placed.includes(key));
  delete own.plan;
  own.effectPlan = null;
  rivalSkill(mirror, content);
  // Its skill as rivalSkill chose it (the copy's, set by the call).
  const plan = /** @type {RivalPlan | undefined} */ (own.plan) ?? null;
  /** @type {SkillUse | null} */
  let skill = null;
  if (plan?.kind === 'swap') {
    if (match.me.lines[placed.indexOf(plan.card)] === plan.card) skill = { card: plan.card, swap: plan.swap };
    else delete own.plan;
  } else if (plan?.kind === 'aim') skill = { card: plan.card, target: plan.target };
  else if (plan?.kind === 'shift') skill = { card: plan.card, type: plan.type };
  else if (plan) skill = { card: plan.card };
  return { round: match.round, lines: [...own.lines], skill, effect: rivalEffect(mirror, content) };
}

// The match played to its end by the game (1490 A: „Szybka partia”, and
// „Dokończ szybko” in a match begun): each round the player's turn as
// smartTurn chooses it (autoTurn's, should it ever not pass turnBlock),
// until the match is over, as the rounds' limit ends it at the latest.
// With each round's account, for the course of the match (courseView).
/**
 * @param {Match} current
 * @param {Content} content
 * @returns {{ match: Match, rounds: RoundLog[] }}
 */
export function playOut(current, content) {
  let match = current;
  /** @type {RoundLog[]} */
  const rounds = [];
  for (let turns = 0; !match.result && turns <= cardRules(content).roundCap; turns += 1) {
    const smart = smartTurn(match, content);
    match = playTurn(match, turnBlock(match, smart, content) === null ? smart : autoTurn(match, content), content);
    if (match.last) rounds.push(match.last);
  }
  return { match, rounds };
}

// The course of a match the game played (playOut), for its end on the
// page (1490 A: „Wynik pokazuje stół po partii i przebieg rund”): each
// round's cards beaten on both sides by name, and the heroes' skills and
// the effect cards played in it.
/**
 * @param {Match} match
 * @param {RoundLog[]} rounds
 * @param {Content} content
 */
export function courseView(match, rounds, content) {
  /** @param {Seat} seat @param {number} key */
  const name = (seat, key) => content.monstersById[match[seat].cards[key]?.id]?.name ?? '';
  /** @param {Hero | null} hero */
  const skillName = (hero) => (hero ? (heroSkill(hero.classId, hero.stage, content)?.name ?? null) : null);
  /** @param {EffectLog | null | undefined} log */
  const effectName = (log) => (log ? (effectById(log.id, content)?.name ?? null) : null);
  return rounds.map((last) => ({
    round: last.round,
    beaten: { me: last.beaten.me.map((key) => name('me', key)), foe: last.beaten.foe.map((key) => name('foe', key)) },
    skill: last.skill ? skillName(match.me.hero) : null,
    rivalSkill: last.rivalSkill ? skillName(match.foe.hero) : null,
    effect: effectName(last.effect),
    rivalEffect: effectName(last.rivalEffect),
  }));
}

// The match as the page sees it: the round, each side's lines with their
// cards, the player's reserve and the number of the rival's, the decks'
// sizes, the cards beaten, the heroes, whether the player may draw its
// reserve anew now (redrawBlock), the last round's account and the result.
// Never the seed, the decks' order nor the rival's reserve.
/**
 * @param {Match} match
 * @param {Content} content
 * @returns {Record<string, any>}
 */
export function matchView(match, content) {
  /** @param {MatchCard} card */
  const card = (card) => ({
    ...cardView(card.id, card.level, content),
    key: card.key,
    ...typeView(card.type, content),
    attack: card.attack,
    life: card.life,
    max: card.max,
    ...(card.shifted && { shifted: true }),
    ...(card.cursed && { cursed: card.cursed }),
  });
  // A side's effect cards (976, 977), played or not.
  /** @param {Side} side */
  const effects = (side) => (side.effects ?? []).map((one) => effectView(one.id, one.level, content, { key: one.key, used: one.used }));
  // An effect card as a round played it (or the rival will), with its
  // name: `at`, what it was played on (its side's own card's key, or the
  // other side's line), and Mgła's blows missed.
  /** @param {EffectLog | EffectUse | null | undefined} log @param {Side} side */
  const effectLog = (log, side) => {
    const played = log ? (side.effects ?? []).find((one) => one.key === log.key) : null;
    if (!log || !played) return null;
    const misses = /** @type {EffectLog} */ (log).misses;
    return { ...effectView(played.id, played.level, content), key: log.key, at: log.target ?? null, ...(misses !== undefined && { misses }) };
  };
  /** @param {Hero | null} hero */
  const heroOf = (hero) => hero && { classId: hero.classId, stage: hero.stage, used: hero.used, skill: heroSkill(hero.classId, hero.stage, content) };
  /** @param {Side} side */
  const lines = (side) => side.lines.map((key) => (key === null ? null : card(side.cards[key])));
  return {
    round: match.round,
    cap: cardRules(content).roundCap,
    result: match.result,
    end: match.end,
    me: {
      lines: lines(match.me),
      hand: match.me.hand.map((key) => card(match.me.cards[key])),
      deck: match.me.deck.length,
      out: match.me.out.length,
      left: cardsLeft(match.me),
      hero: heroOf(match.me.hero),
      effects: effects(match.me),
      redraw: redrawBlock(match, content) === null,
    },
    // The rival's hero's skill of this round (900 A), shown before the
    // player answers it.
    // Its effect cards and its effect card of this round (977.4 A), shown
    // the same way.
    foe: {
      lines: lines(match.foe),
      hand: match.foe.hand.length,
      deck: match.foe.deck.length,
      out: match.foe.out.length,
      left: cardsLeft(match.foe),
      hero: heroOf(match.foe.hero),
      ...(match.foe.plan && { plan: match.foe.plan }),
      effects: effects(match.foe),
      ...(match.foe.effectPlan && { effectPlan: effectLog(match.foe.effectPlan, match.foe) }),
    },
    // The cards beaten last round, with their names, for its account.
    last: match.last && {
      ...match.last,
      beatenCards: { me: match.last.beaten.me.map((key) => card(match.me.cards[key])), foe: match.last.beaten.foe.map((key) => card(match.foe.cards[key])) },
      ...(match.last.effect && { effect: effectLog(match.last.effect, match.me) }),
      ...(match.last.rivalEffect && { rivalEffect: effectLog(match.last.rivalEffect, match.foe) }),
    },
  };
}

// What the end of a match gives (875 A, 873 A): nothing in training; for a
// staked one, a win twice the stake, a draw the stake back, and a win the
// tier's reward of the day (`dailyGold`, unless `rewardedToday`) and, the
// first time the tier is beaten, its card (`firstCard`, chosen by
// firstWinCard).
/**
 * @param {{ result: string | null, staked: boolean, stake: number, dailyGold: number, rewardedToday: boolean, beatenBefore: boolean, firstCard: string | null }} end
 * @returns {{ gold: number, daily: number, card: string | null }}
 */
export function matchPayout({ result, staked, stake, dailyGold, rewardedToday, beatenBefore, firstCard }) {
  if (!staked) return { gold: 0, daily: 0, card: null };
  if (result === 'drawn') return { gold: stake, daily: 0, card: null };
  if (result !== 'won') return { gold: 0, daily: 0, card: null };
  return { gold: 2 * stake, daily: rewardedToday ? 0 : dailyGold, card: beatenBefore ? null : firstCard };
}

// Why a match cannot start, or null (875 A): the starter deck taken, a whole
// deck, no match running, a tier there is, and for a staked one a stake of
// the day left (perDay) and the gold for it.
/**
 * @param {{ tier: Record<string, any> | null, staked: boolean, hasDeck: boolean, running: boolean, stakedToday: number, gold: number, stake: number }} state
 * @param {Content} content
 * @returns {{ code: string, message: string, status?: number } | null}
 */
export function startBlock({ tier, staked, hasDeck, running, stakedToday, gold, stake }, content) {
  if (!tier) return { code: 'invalid_tier', message: 'Wybierz stopień Szczęsnego.' };
  if (!hasDeck) return { code: 'no_deck', message: `Najpierw ułóż talię z ${cardRules(content).deckSize} kart.`, status: 409 };
  if (running) return { code: 'match_running', message: 'Najpierw dokończ rozpoczętą partię.', status: 409 };
  if (staked && stakedToday >= cardRules(content).stakes.perDay) {
    return { code: 'stakes_used', message: `Na dziś to już wszystkie partie o stawkę (${cardRules(content).stakes.perDay}). Następne po północy, a trening jest bez limitu.`, status: 409 };
  }
  if (staked && gold < stake) return { code: 'not_enough_gold', message: 'Brakuje złota na stawkę.', status: 409 };
  return null;
}
