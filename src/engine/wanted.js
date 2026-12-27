// @ts-check
// Poszukiwani in the Osada (data/settlement.json, wanted; DECISIONS.md,
// "Poszukiwani"; the author's 619 B: „nazwane, silniejsze odmiany stworów z
// tych miejsc” and „wyjęci spod prawa”). Every day the sołtys posts wanted
// posters for each character: one for the named variant of the creatures of
// each of three of its open places (since 20.11.2026 one to three places
// below its highest), and one for an outlaw in one of them. A poster taken
// brings its target into the explorations of its place (simulateHunt): as
// strong as the place's elite, by the rules' strength more. Pure: the day
// and the seed are the server's.

import { monsterCombatant } from './combatant.js';
import { stackKey } from './crafting.js';
import { daySigns } from './day-signs.js';
import { curveAt, lateRewards } from './progression.js';
import { createRng } from './rng.js';
import { areaOpenFor } from './trial-hall.js';

/** @typedef {Record<string, any>} Content The game's data, as content.js builds it. */
/** @typedef {import('./rng.js').Rng} Rng */
/** @typedef {{ id: string, regionId: string, minLevel: number, maxLevel: number, elite?: string }} Area An inner region (data/areas.json). */
/** @typedef {{ id: string, kind: string, areaId: string, monsterId: string, name: string, female: boolean, level: number, gold: number, harsh?: boolean }} Poster */
/** @typedef {{ kind: string, areaId: string, monsterId: string, name: string, female: boolean, level: number, harsh?: boolean }} Target */

/**
 * @param {Content} content
 * @returns {Record<string, any> | null}
 */
export const wantedOf = (content) => content.settlement?.wanted ?? null;

// The rules where the caller knows the game has them.
/** @param {Content} content */
const rulesOf = (content) => /** @type {Record<string, any>} */ (wantedOf(content));

// A poster's target's name in `content`'s language: its creature's
// variant's or its outlaw's, as the data has it, so a poster kept in the
// Osada, named in the language it was taken in, reads in the page's own;
// the poster's own name where the data no longer has its target.
/**
 * @param {{ kind: string, areaId: string, monsterId: string, name: string }} poster
 * @param {Content} content
 * @returns {string}
 */
export function wantedName(poster, content) {
  const named =
    poster.kind === 'outlaw'
      ? content.monstersById[poster.monsterId]
      : rulesOf(content).variants.find((/** @type {{ area: string, monster: string }} */ variant) => variant.area === poster.areaId && variant.monster === poster.monsterId);
  return named?.name ?? poster.name;
}

// The bounty for a target in `area`: goldPerLevel × the place's first
// level, in whole goldSteps, at least one; for a character of class level
// `classLevel` (the one the poster is for), a part of it from the late
// class levels on (lateRewards), 0 for all of it.
/**
 * @param {Area} area
 * @param {Content} content
 * @param {number} [classLevel]
 * @returns {number}
 */
export function wantedGold(area, content, classLevel = 0) {
  const { goldPerLevel, goldStep } = rulesOf(content);
  return Math.max(goldStep, Math.round((goldPerLevel * area.minLevel * lateRewards(classLevel, content)) / goldStep) * goldStep);
}

// A poster: its target, at the level of the place's elite, and its bounty
// for a character of `classLevel` (wantedGold), that of the place `paid`.
/**
 * @param {string} day
 * @param {Area} area
 * @param {Record<string, any>} target a creature's variant (`area`, `monster`) or an outlaw (a monster)
 * @param {number} classLevel
 * @param {Content} content
 * @param {Area} [paid]
 * @returns {Poster}
 */
function poster(day, area, target, classLevel, content, paid = area) {
  const outlaw = !target.area;
  const monsterId = outlaw ? target.id : target.monster;
  return {
    id: `${day}:${area.id}:${monsterId}`,
    kind: outlaw ? 'outlaw' : 'creature',
    areaId: area.id,
    monsterId,
    name: target.name,
    female: target.female === true,
    level: area.maxLevel + content.balance.hunt.eliteLevelBonus,
    gold: wantedGold(paid, content, classLevel),
  };
}

// The day's harsh poster (3694, 27.12.2026): the variant of `area`, the
// highest place the character's class level opened, much stronger than the
// others (wantedStrength) and paid the rules' `harsh.gold` times its place's
// bounty. Never of a place the Sala prób opened early: there its creature
// felled everybody with one blow (a player's words an hour after it came).
// Null where the rules have none, and below the place of their `harsh.from`.
/**
 * @param {string} day
 * @param {Area} area
 * @param {number} classLevel
 * @param {Content} content
 * @returns {Poster | null}
 */
function harshPoster(day, area, classLevel, content) {
  const { harsh, variants } = rulesOf(content);
  const variant = harsh && variants.find((/** @type {{ area: string }} */ one) => one.area === area.id);
  if (!variant || area.minLevel < harsh.from) return null;
  const plain = poster(day, area, variant, classLevel, content);
  return { ...plain, gold: plain.gold * harsh.gold, harsh: true };
}

// The places of the day's posters among those open to a character
// (`open`, the lowest first): the rules' `places` of them, the highest of
// them some places below its highest, by the rules' `lower` tiers, by that
// highest place's first level (each tier from its `from`), a place having
// five levels: one place below up to the place 46–50, two from 51–55 on,
// three from 101–105 (20.11.2026, the author: „z 5-10 lvli niżej niż
// odblokowane regiony wewnętrzne na niskich lvlach i z 15 na wyższych
// lvlach”; in 0.4.77–0.4.79 whole lands, five or ten places, „krainę lub
// dwie niżej”; from 12.11.2026 to then its highest and the two below it,
// „maksymalnie 2 stopnie niżej niż pozwala level”), and with too few places
// open below them, its lowest, as many as it has. `shift`: how many places
// lower than the highest ones they are.
/**
 * @param {Area[]} open
 * @param {Content} content
 * @returns {{ places: Area[], shift: number }}
 */
export function wantedPlaces(open, content) {
  const rules = rulesOf(content);
  const highest = open.at(-1);
  /** @type {{ from: number, places: number }[]} */
  const tiers = rules.lower.filter((/** @type {{ from: number }} */ tier) => highest && tier.from <= highest.minLevel);
  const lower = tiers.reduce((best, tier) => (tier.from > best.from ? tier : best), { from: -Infinity, places: 0 }).places;
  const end = Math.max(open.length - lower, Math.min(rules.places, open.length));
  return { places: open.slice(Math.max(0, end - rules.places), end), shift: open.length - end };
}

// The places of the day's posters for a character of `classLevel`
// (`early`: the place the Sala prób opened for it, if any), and for each of
// them the place whose bounty its poster pays, `shift` places higher.
// With `place`, the one the player chose (the oak's Wybrany region,
// wantedPlace), that place alone, paying its own bounty; the days of 0.8.85
// keep a land's id there, for all the land's open places.
/**
 * @param {number} classLevel
 * @param {Content} content
 * @param {string | null} early
 * @param {string | null} [place]
 * @returns {{ places: Area[], paid: (area: Area) => Area, own: boolean, highest: Area | undefined }}
 */
function dayPlaces(classLevel, content, early, place = null) {
  const open = openAreas(classLevel, content, early);
  const chosen = place ? open.filter((area) => area.id === place || area.regionId === place) : [];
  const highest = early ? openAreas(classLevel, content, null).at(-1) : open.at(-1);
  if (chosen.length > 0) return { places: chosen, paid: (area) => area, own: true, highest };
  const { places, shift } = wantedPlaces(open, content);
  return { places, paid: (area) => open[Math.min(open.indexOf(area) + shift, open.length - 1)], own: false, highest };
}

// The places open to a character, the lowest first.
/**
 * @param {number} classLevel
 * @param {Content} content
 * @param {string | null} early
 * @returns {Area[]}
 */
const openAreas = (classLevel, content, early) => content.areas.filter((/** @type {Area} */ area) => areaOpenFor(area, classLevel, early, content));

// The places a player with the oak's Wybrany region may choose for the
// day's posters, the highest first: those of the `lands` highest lands open
// to the character (the author, 26.12.2026: „wybór krainy powinien pozwalać
// wybrać raczej konkretny region wewnętrzny niż krainę” and „dwie krainy
// najwyższą i tą niżej, bo i tak niżej nikt nie zejdzie”).
/**
 * @param {number} classLevel
 * @param {Content} content
 * @param {number} lands
 * @param {string | null} [early]
 * @returns {string[]}
 */
export function wantedChoices(classLevel, content, lands, early = null) {
  const open = openAreas(classLevel, content, early).reverse();
  const highest = [...new Set(open.map((area) => area.regionId))].slice(0, lands);
  return open.filter((area) => highest.includes(area.regionId)).map((area) => area.id);
}

// The place a player's choice stands for at `now`, of the `places` it may be
// (wantedChoices): `highest`; `sign`, the highest of them under a Znak dnia
// (day-signs.js), so both go along with the levels and the days („móc sobie
// ustawić pod znak dnia albo najwyższy dostępny region”); or one by its id
// (by a land's, chosen in 0.8.85, its highest). Null without a choice and
// where it is no longer one of them.
/**
 * @param {string | null} choice
 * @param {string[]} places
 * @param {number} now
 * @param {Content} content
 * @returns {string | null}
 */
export function wantedPlace(choice, places, now, content) {
  if (choice === 'highest') return places[0] ?? null;
  const landOf = (/** @type {string} */ id) => content.areasById[id].regionId;
  const signs = choice === 'sign' ? daySigns(now, content)?.lands : null;
  return places.find((id) => (signs ? signs[landOf(id)]?.areaId === id : id === choice || landOf(id) === choice)) ?? null;
}

// The posters of `day` for a character of `classLevel` (`seed`: the
// character's own; `early`: the place the Sala prób opened for it, if any,
// the highest it has): from the places of wantedPlaces, `creatures` of them
// drawn, each with its variant, the highest first, then an outlaw drawn in
// one of them. One of the creatures is the harsh poster's, first of all, from
// the highest place the class level opened (harshPoster). From a place the player chose come its
// variant and outlaws in the stead of the creatures of the other places, as
// many posters in all.
// Each pays the bounty of the place `shift` places higher, as
// the posters of the highest places did before 20.11.2026: the posters
// went lower for the harder creatures, not for less gold (from 10.11.2026
// they left out its newest land, then, after a player at level 43 got
// posters of the first land, 400 gold each, came from its highest places).
/**
 * @param {number} classLevel
 * @param {string} day
 * @param {unknown} seed
 * @param {Content} content
 * @param {string | null} [early]
 * @param {string | null} [place] The place chosen (dayPlaces).
 * @returns {Poster[]}
 */
export function wantedPosters(classLevel, day, seed, content, early = null, place = null) {
  const rules = wantedOf(content);
  if (!rules) return [];
  const { places, paid, own, highest } = dayPlaces(classLevel, content, early, place);
  if (places.length === 0 || !highest) return [];
  const harsh = harshPoster(day, highest, classLevel, content);
  const rng = createRng(`${seed}:${day}:wanted`);
  const order = [...places];
  for (let i = order.length - 1; i > 0; i--) {
    const j = rng.int(0, i);
    [order[i], order[j]] = [order[j], order[i]];
  }
  const creatures = order
    .filter((area) => area.id !== harsh?.areaId)
    .slice(0, rules.creatures - (harsh ? 1 : 0))
    .map((area) => /** @type {[Area, Record<string, any> | undefined]} */ ([area, rules.variants.find((/** @type {{ area: string }} */ variant) => variant.area === area.id)]))
    .filter(([, variant]) => variant)
    .sort(([a], [b]) => b.minLevel - a.minLevel)
    .map(([area, variant]) => poster(day, area, /** @type {Record<string, any>} */ (variant), classLevel, content, paid(area)));
  const free = [...rules.outlaws];
  const first = harsh ? [harsh, ...creatures] : creatures;
  const outlaws = Array.from({ length: own ? rules.creatures + 1 - first.length : 1 }, () => {
    const [outlaw] = free.splice(free.indexOf(rng.pick(free)), 1);
    const hideout = rng.pick(places);
    return poster(day, hideout, content.monstersById[outlaw], classLevel, content, paid(hideout));
  });
  return [...first, ...outlaws];
}

// A target's mark among the day's posters: a creature's variant by its
// place, an outlaw by himself, wherever he hides.
/** @param {{ kind: string, areaId: string, monsterId: string }} poster */
const targetOf = (poster) => (poster.kind === 'outlaw' ? `outlaw:${poster.monsterId}` : `creature:${poster.areaId}:${poster.monsterId}`);

// The dice of the posters (24.11.2026; a player's idea, „możliwość
// rollowania tablicy zleceń / poszukiwani”, and the author: „potrzeba
// jeszcze przelosowania tablicy poszukiwanych oraz zleceń (zamiast
// odrzucania i czekania 12 godzin)”): free, the rules' reroll.perDay times
// a narrator's day, apart from the orders' (settlement.js: orderRerolls).
// `rerolled`: the posters drawn anew this day (the day's record keeps
// them, src/server/wanted.js), by the id of each one drawn away.
/**
 * @param {Record<string, Poster> | null | undefined} rerolled
 * @param {Content} content
 * @returns {{ daily: number, left: number }}
 */
export function wantedRerolls(rerolled, content) {
  const daily = rulesOf(content).reroll.perDay;
  return { daily, left: Math.max(0, daily - Object.keys(rerolled ?? {}).length) };
}

// The day's posters with those drawn anew in their places (rerollPoster),
// a poster drawn anew in its turn too. A poster drawn anew is for a target
// the day has not had, so no id comes back and the chain ends.
/**
 * @param {Poster[]} posters
 * @param {Record<string, Poster> | null | undefined} rerolled
 * @returns {Poster[]}
 */
export function swappedPosters(posters, rerolled) {
  if (!rerolled) return posters;
  return posters.map((first) => {
    let poster = first;
    for (let left = Object.keys(rerolled).length; left > 0 && Object.hasOwn(rerolled, poster.id); left -= 1) poster = rerolled[poster.id];
    return poster;
  });
}

// A poster drawn anew by its die in the place of one of the day's, by the
// rules of the day's posters (wantedPosters): of the same places, at the
// place's elite's level, for the bounty of the place `shift` places
// higher, and for a target no poster of the day has had (`seen`: those on
// the board, those drawn away and the one in hand). A creature's poster
// brings another creature's variant of those places, and where each of
// them has had its poster (`places` is `creatures`), an outlaw hiding in
// one of them, as the day's outlaw is; an outlaw's poster another outlaw,
// and with no outlaw left, a creature. The harsh poster drawn anew is an
// ordinary one from then on. `count`: which of the day's rerolls
// it is, for its seed. Null with no such target left.
/**
 * @param {{ classLevel: number, day: string, seed: unknown, early?: string | null, place?: string | null }} basis
 * @param {{ kind: string }} replaced
 * @param {{ kind: string, areaId: string, monsterId: string }[]} seen
 * @param {number} count
 * @param {Content} content
 * @returns {Poster | null}
 */
export function rerollPoster({ classLevel, day, seed, early = null, place = null }, replaced, seen, count, content) {
  const rules = wantedOf(content);
  if (!rules) return null;
  const { places, paid } = dayPlaces(classLevel, content, early, place);
  const known = new Set(seen.map(targetOf));
  const creatures = places
    .map((area) => ({ area, variant: rules.variants.find((/** @type {{ area: string }} */ one) => one.area === area.id) }))
    .filter(({ area, variant }) => variant && !known.has(`creature:${area.id}:${variant.monster}`));
  /** @type {string[]} */
  const outlaws = rules.outlaws.filter((/** @type {string} */ id) => content.monstersById[id] && !known.has(`outlaw:${id}`));
  if (places.length === 0 || (creatures.length === 0 && outlaws.length === 0)) return null;
  const rng = createRng(`${seed}:${day}:wanted:reroll:${count}`);
  if (creatures.length > 0 && (replaced.kind !== 'outlaw' || outlaws.length === 0)) {
    const { area, variant } = rng.pick(creatures);
    return poster(day, area, variant, classLevel, content, paid(area));
  }
  const outlaw = content.monstersById[rng.pick(outlaws)];
  const hideout = rng.pick(places);
  return poster(day, hideout, outlaw, classLevel, content, paid(hideout));
}

// The wanted target a Drużyna's trip seeks (src/server/parties.js), since
// 10.11.2026 (the author: „chcemy zrobić większy focus na drużynę, ergo
// poszukiwanych powinno moc sie znajdywac nawet w drużynie, szczególnie
// mając tych samych”): of the posters in hand for the trip's place of those
// who go (`posters`, one for each, or null), the target most of them hold,
// a creature's variant or an outlaw in that place; of targets held alike,
// one drawn from the trip's seed. The target alone, without a poster's id
// or trophy, which stay each holder's own; null when nobody holds one.
/**
 * @param {(Poster | null | undefined)[]} posters
 * @param {unknown} seed
 * @returns {Target | null}
 */
export function tripWanted(posters, seed) {
  /** @type {Map<string, { poster: Poster, count: number }>} */
  const held = new Map();
  for (const poster of /** @type {Poster[]} */ (posters.filter(Boolean))) {
    const key = `${poster.areaId}:${poster.monsterId}${poster.harsh ? ':harsh' : ''}`;
    held.set(key, { poster: held.get(key)?.poster ?? poster, count: (held.get(key)?.count ?? 0) + 1 });
  }
  if (held.size === 0) return null;
  const most = Math.max(...[...held.values()].map((one) => one.count));
  const top = [...held.values()].filter((one) => one.count === most);
  const { poster } = top.length === 1 ? top[0] : top[createRng(`${seed}:wanted-target`).int(0, top.length - 1)];
  return { kind: poster.kind, areaId: poster.areaId, monsterId: poster.monsterId, name: poster.name, female: poster.female === true, level: poster.level, ...(poster.harsh && { harsh: true }) };
}

// Whether a poster in hand is for the trip's wanted target (tripWanted): the
// harsh one for the harsh target only, an ordinary one for either, as the
// harsh is the stronger of the two.
/**
 * @param {Poster | null | undefined} poster
 * @param {Target | null | undefined} target
 * @returns {boolean}
 */
export const wantedTarget = (poster, target) => Boolean(poster && target) && poster?.areaId === target?.areaId && poster?.monsterId === target?.monsterId && (!poster?.harsh || target?.harsh === true);

// The trophy a beaten variant leaves: a piece of the universal material in
// its creature's species rarity (#295); null for a creature without a
// material. Up to #295 it was the creature's own material in the first
// grade of the Encyklopedia's trophy the character had not found yet, never
// the rarest (the author: „Uwaga zeby nie przesadzić z balansem jak te
// trofeum wlecą znowu się zrobi za łatwo”); the trophies are gone (1758 A),
// so the piece is the grade it gave once the character had found those.
/**
 * @param {string} monsterId
 * @param {Content} content
 * @returns {string | null}
 */
export function wantedTrophy(monsterId, content) {
  const material = content.materialsByMonster[monsterId];
  return material ? stackKey(material.id, material.rarity) : null;
}

// The wanted's encounter: alone, at its level, by its own name. Its mark
// (`wanted`) goes into the fight: as strong as the place's elite, it is big
// game to whoever strikes elites harder (combat.js, `bigGame`). Until
// 22.12.2026 it was not, so a Mistrz Łuku fought it twice as long as the
// elite, and lost to it every time where the elite beat it one time in four.
/** @param {Target} target */
export const wantedEncounter = (target) => ({
  elite: false,
  wanted: true,
  members: [{ monsterId: target.monsterId, level: target.level, name: target.name, wanted: true }],
});

// The [damage, HP] multipliers of the wanted on an exploration of `area`
// whose creatures have `strength` (challengeStrength): its HP and damage are
// those of the place's elite at its level, times the rules' strength, a harsh
// poster's target's times that of its level (`harsh.damage`, `harsh.hp`).
/**
 * @param {Area} area
 * @param {Target} target
 * @param {[number, number]} strength
 * @param {Content} content
 * @returns {[number, number]}
 */
export function wantedStrength(area, target, strength, content) {
  const { strength: usual, harsh } = rulesOf(content);
  const [damage, hp] = target.harsh && harsh ? [curveAt(harsh.damage, target.level), curveAt(harsh.hp, target.level)] : usual;
  if (!area.elite) return [strength[0] * damage, strength[1] * hp];
  const elite = monsterCombatant(/** @type {any} */ ({ monsterId: area.elite, level: target.level, id: 'elite' }), content);
  const own = monsterCombatant(/** @type {any} */ ({ monsterId: target.monsterId, level: target.level, id: 'own' }), content);
  /** @param {{ weapon: { min: number, max: number } }} unit */
  const hit = (unit) => unit.weapon.min + unit.weapon.max;
  return [strength[0] * damage * (hit(elite) / hit(own)), strength[1] * hp * (elite.maxHp / own.maxHp)];
}

// The rarity of the item a beaten outlaw leaves, by the rules' weights.
/**
 * @param {Rng} rng
 * @param {Content} content
 * @returns {string}
 */
export const wantedLootRarity = (rng, content) => rng.weighted(/** @type {[string, number][]} */ (Object.entries(rulesOf(content).loot)), ([, weight]) => weight)[0];
