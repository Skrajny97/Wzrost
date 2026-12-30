// @ts-check
// Potions on explorations (data/professions.json: potions and potionUse).
// The player takes some along, each kind at most as many as the
// exploration's fights. In a fight the character drinks a healing potion the
// moment HP falls below the player's mark, a mana potion when a skill lacks
// mana, a cure the moment the effect it cures lands (an antidote for
// Zatrucie, the burn brew for Oparzenie, each a kind of its own) and the
// fern brew the moment it faints, each kind at most once a fight and the
// strongest of a kind first (combat.js). The fern brew saves the character
// once an exploration, so an exploration takes one along at most. A
// strengthening potion is drunk from the bag instead (speed, armour,
// damage, focus, the aconite oil on the blade, the mistletoe ward) and works
// in its number of the next fights of explorations (the author: "nakładamy
// na ilość walk w wyprawie a nie na czas"); each one drunk adds its fights
// to those left, and an exploration uses up the fights they worked in as its
// report is claimed, whenever they were drunk (claimWindows). Potions not
// drunk stay in the bag. A potion is used from its level of the character,
// or with its recipe known, whoever brewed it (potionUsable).

import { countedForm } from './text.js';

/** @typedef {Record<string, any>} Content The game's data, as content.js builds it. */
/** @typedef {{ id: string, effect: Record<string, number>, counted: string[], cures?: string, fights?: number }} Potion A potion of data/professions.json. */
/** @typedef {{ fights: number, bonus: number, then?: { fights: number, bonus: number }[] }} Buff Its strongest potions, and in `then` the weaker ones that wait for them to end. */
/** @typedef {Record<string, Buff>} Buffs The strengthening potions at work, by kind. */
/** @typedef {{ id: string, accusative: string, amount: number, below?: number, cures?: string }} KitEntry */

// The kinds of a potion that works by itself in fights and of a potion for a
// time, as keys of its effect; a curse of an event (the god chased off, the
// soul robbed of its offerings) weakens the blows for a time as a potion
// strengthens them, and so do the wounds of an event (the river swum across,
// 817.4), and no potion has either.
export const FIGHT_KINDS = ['heal', 'mana', 'cure', 'revive'];
export const TIMED_KINDS = ['speed', 'armor', 'damage', 'focus', 'poison', 'ward', 'curse', 'wounds'];

// The kind of a potion that works by itself in fights, or null for one drunk
// from the bag.
/** @param {Potion} potion */
export const fightKind = (potion) => FIGHT_KINDS.find((kind) => potion.effect[kind]) ?? null;

// The kind of a potion for a time, or null.
/** @param {Potion} potion */
export const timedKind = (potion) => TIMED_KINDS.find((kind) => potion.effect[kind]) ?? null;

// Whether a character at `level` may use a potion: drink it, put it on the
// blade, take it on an exploration or have it drunk in a fight. It may from
// the potion's level of the character on, with or without Alchemia (1272,
// 26.11.2026), or, as before, with the potion's recipe known (`known`:
// Alchemia at least at its level, and for a rare one of the herbalist's her
// teaching; the server's potionKnown), so no one loses a potion it could use
// before, and an alchemist ahead of its character keeps all it brews. Until
// then the potion waits in the bag, to be sold, thrown away or traded.
// Brewing still needs the recipe (knownPotions in brewing.js).
/**
 * @param {{ level: number }} potion
 * @param {number} level
 * @param {boolean} [known]
 */
export const potionUsable = (potion, level, known = false) => known || level >= potion.level;

// The potions of `have` (counts by id) a character at `level` may use
// (potionUsable), `knows` telling whether it knows a potion's recipe; ids
// of no potion are left out.
/**
 * @param {Record<string, number>} have
 * @param {number} level
 * @param {Content} content
 * @param {(potion: Record<string, any>) => boolean} [knows]
 * @returns {Record<string, number>}
 */
export const usablePotions = (have, level, content, knows = () => false) =>
  Object.fromEntries(
    Object.entries(have).filter(([id]) => Object.hasOwn(content.potionsById, id) && potionUsable(content.potionsById[id], level, knows(content.potionsById[id]))),
  );

// The most of a potion an exploration with `fights` fights takes along: one
// fern brew, of the others one for each fight.
/**
 * @param {Potion} potion
 * @param {number} fights
 */
export const carryLimit = (potion, fights) => (potion.effect.revive ? 1 : fights);

// What a fight can drink from `left` (counts by id): for each kind the
// strongest potion of it still carried, with its strength and, for healing,
// the mark; of the cures one for each effect, by the effect it cures (an
// antidote for Zatrucie, the burn brew for Oparzenie: `cure` is
// { poisoned: …, burning: … }). On a tie the first in the data stays.
/**
 * @param {Record<string, number>} left
 * @param {number} healBelow
 * @param {Content} content
 * @returns {Record<string, any>}
 */
export function fightPotions(left, healBelow, content) {
  /** @type {Record<string, any>} */
  const kit = {};
  for (const potion of /** @type {Potion[]} */ (content.potions)) {
    const kind = fightKind(potion);
    if (!kind || !((left[potion.id] ?? 0) > 0)) continue;
    /** @type {KitEntry} */
    const entry = { id: potion.id, accusative: potion.counted[0], amount: potion.effect[kind], ...(kind === 'heal' && { below: healBelow }), ...(kind === 'cure' && { cures: potion.cures }) };
    const held = kind === 'cure' ? kit.cure?.[/** @type {string} */ (potion.cures)] : kit[kind];
    if (held && held.amount >= entry.amount) continue;
    if (kind === 'cure') kit.cure = { ...kit.cure, [/** @type {string} */ (potion.cures)]: entry };
    else kit[kind] = entry;
  }
  return kit;
}

// The potions of one fight kind (heal, mana) taken along when the player
// picks the kind `chosen` and wants `count` of them (959, the author:
// "biorę tylko jeden dostępny rodzaj lub jeśli nie mam tyle zapasów
// uzupełniam wtedy tymi słabszymi"): the chosen first, then the weaker ones
// of the kind, the strongest of them first, each as many as `have` holds.
// Without `chosen`, or with one not carried, from the strongest carried.
// The stronger ones than the chosen stay home.
/**
 * @param {Record<string, number>} have
 * @param {string} kind
 * @param {string | null | undefined} chosen
 * @param {number} count
 * @param {Content} content
 * @returns {{ id: string, amount: number, count: number }[]}
 */
export function kindLine(have, kind, chosen, count, content) {
  const carried = /** @type {Potion[]} */ (content.potions)
    .filter((potion) => fightKind(potion) === kind && (have[potion.id] ?? 0) > 0)
    .sort((a, b) => b.effect[kind] - a.effect[kind]);
  const from = Math.max(0, carried.findIndex((potion) => potion.id === chosen));
  /** @type {{ id: string, amount: number, count: number }[]} */
  const line = [];
  let left = count;
  for (const potion of carried.slice(from)) {
    if (left <= 0) break;
    const take = Math.min(left, have[potion.id]);
    line.push({ id: potion.id, amount: potion.effect[kind], count: take });
    left -= take;
  }
  return line;
}

// The oil on the blade for a poison buff of `bonus` (a blow's chance of
// Zatrucie): of the potions with poison the strongest whose chance the buff
// has, as a buff keeps the stronger of two oils drunk (addBuff), so the
// henbane oil's stronger Zatrucie comes with its chance; else the weakest.
// Its `dot` is what a blow lays on the foe.
/**
 * @param {number} bonus
 * @param {Content} content
 * @returns {Record<string, any> | null}
 */
export function bladeOil(bonus, content) {
  const oils = /** @type {Record<string, any>[]} */ (content.potions).filter((potion) => potion.effect.poison).sort((a, b) => a.effect.poison - b.effect.poison);
  return oils.findLast((potion) => potion.effect.poison <= bonus + 1e-9) ?? oils[0] ?? null;
}

// "2 walki", "1 walkę", "5 walk": a number of fights after "na" or "przez".
/**
 * @param {number} count
 * @param {Content} content
 */
export const fightsText = (count, content) => `${count} ${countedForm(count, content.potionUse.fightForms)}`;

// The strengths of one kind at work, the strongest first: the buff itself and
// the weaker ones that wait for it to end (`then`).
/**
 * @param {Buff | null | undefined} buff
 * @returns {{ fights: number, bonus: number }[]}
 */
export const buffLayers = (buff) => (buff ? [buff, ...(buff.then ?? [])].map(({ fights, bonus }) => ({ fights, bonus })) : []);

// The fights of explorations the potions of a kind drunk still have, all its
// strengths together.
/**
 * @param {Buffs | null | undefined} buffs
 * @param {string} kind
 * @returns {number}
 */
export const buffLeft = (buffs, kind) => buffLayers(buffs?.[kind]).reduce((sum, { fights }) => sum + (Number.isFinite(fights) ? fights : 0), 0);

// Buffs with `fights` more fights of a kind at `bonus` (the kind's strongest
// when not given), or fewer when below 0: a potion drunk adds its fights to
// those still left at its strength, a claimed report takes away those its
// potions worked in. Two strengths of one kind never mix (the author,
// 30.12.2026, of a weaker potion that made the stronger one last longer:
// „konflikt do rozwiązania i usunięcia”): the stronger one works first, and
// the weaker waits in `then` with its own fights at its own strength.
/**
 * @param {Buffs | null | undefined} buffs
 * @param {string} kind
 * @param {number} fights
 * @param {number} [bonus]
 * @returns {Buffs}
 */
export function addBuff(buffs, kind, fights, bonus) {
  const { [kind]: before, ...rest } = buffs ?? {};
  const strength = bonus ?? before?.bonus ?? 0;
  const layers = buffLayers(before);
  const same = layers.find((layer) => layer.bonus === strength);
  if (same) same.fights += fights;
  else if (strength > 0) layers.push({ fights, bonus: strength });
  const [first, ...then] = layers.filter((layer) => layer.fights > 0).sort((a, b) => b.bonus - a.bonus);
  return first ? { ...rest, [kind]: { ...first, ...(then.length > 0 && { then }) } } : rest;
}

// Buffs after a strengthening potion drunk from the bag; `extra` fights more
// with the Bractwo Zielarzy (589 C, potionFights).
/**
 * @param {Buffs | null | undefined} buffs
 * @param {Potion} potion
 * @param {number} [extra]
 */
export function drinkTimed(buffs, potion, extra = 0) {
  const kind = /** @type {string} */ (timedKind(potion));
  return addBuff(buffs, kind, /** @type {number} */ (potion.fights) + extra, potion.effect[kind]);
}

// Buffs as a character's row keeps them, in fights. Those kept in time before
// 0.1.26 (milliseconds of explorations, or a speed potion's end from before
// 0.0.74) count a fight for every `minutesPerFight` minutes, a part of one
// as a whole one: the half hour of a potion makes its 2 fights.
/**
 * @param {Record<string, any> | null | undefined} stored
 * @param {number} now
 * @param {Content} content
 * @returns {Buffs}
 */
export function storedBuffs(stored, now, content) {
  const perFight = content.potionUse.minutesPerFight * 60000;
  /** @type {Buffs} */
  const buffs = {};
  for (const [kind, buff] of Object.entries(stored ?? {})) {
    const ms = Number.isFinite(buff?.ms) ? buff.ms : Math.max(0, (buff?.until ?? now) - now);
    const fights = Number.isFinite(buff?.fights) ? buff.fights : Math.ceil(ms / perFight);
    if (fights > 0 && buff?.bonus > 0) buffs[kind] = { fights, bonus: buff.bonus, ...(buff.then?.length > 0 && { then: buff.then }) };
  }
  return buffs;
}

// What the potions drunk cover of an exploration, from its first fight, by
// kind: their bonus and fights, and the weaker ones after them (`then`).
/**
 * @param {Buffs | null | undefined} buffs
 * @returns {Buffs}
 */
export function buffWindows(buffs) {
  /** @type {Buffs} */
  const windows = {};
  for (const kind of TIMED_KINDS) if (buffLeft(buffs, kind) > 0) windows[kind] = { .../** @type {Buffs} */ (buffs)[kind] };
  return windows;
}

// The bonus of a window in an exploration's fight number `fight` (from 0), 0
// once its fights are over: the strongest first, then the weaker ones. One
// kept in time, of an exploration started before 0.1.26, works while its time
// lasts (`t`, the fight's).
/**
 * @param {Record<string, any>} window
 * @param {number} fight
 * @param {number} t
 * @returns {number}
 */
export function windowBonus(window, fight, t) {
  if (!Number.isFinite(window.fights)) return t < window.ms ? window.bonus : 0;
  let until = 0;
  for (const { fights, bonus } of buffLayers(/** @type {Buff} */ (window))) if (fight < (until += fights)) return bonus;
  return 0;
}

// The windows an exploration keeps in its options: by kind, or a speed
// potion's alone, as explorations started before the other kinds kept it.
/**
 * @param {Record<string, any> | null | undefined} options
 * @returns {Buffs}
 */
export const optionWindows = (options) => options?.buffs ?? (options?.speed ? { speed: options.speed } : {});

// What the strengthening potions cover of an exploration as its report is
// claimed, and whether the fights they work in are used up then (the author:
// "Ten czas powinien schodzić dopiero po kliknięciu Odbierz raport ... nawet
// jeśli mikstury zostały zażyte w czasie wyprawy lub na chwilę przed
// Odebraniem raportu"): those at work now (`buffs`), drunk before it set out,
// on the way or after it came back, from its first fight as far as their
// fights go. A Drużyna's trip, and an exploration simulated as it set out
// (`fixed`; 1581 A, hunts.js: runAtStart), keep the windows they set out
// with, as their fights were met then; one started before 0.0.74 had its
// time taken at its start, so it keeps its windows and uses up nothing
// more.
/**
 * @param {Record<string, any> | null | undefined} options
 * @param {Buffs | null | undefined} buffs
 * @returns {{ windows: Buffs, spends: boolean }}
 */
export function claimWindows(options, buffs, fixed = false) {
  const kept = optionWindows(options);
  if (options?.spend !== 'claim' && Object.keys(kept).length > 0) return { windows: kept, spends: false };
  return { windows: fixed ? kept : buffWindows(buffs), spends: true };
}

// Buffs less the fights the strengthening potions worked in on an
// exploration (`used` by kind: its report's buffFights), each at the strength
// it worked with in its windows: the strongest first, as in the fights.
/**
 * @param {Buffs | null | undefined} buffs
 * @param {Buffs} windows
 * @param {Record<string, number> | null | undefined} used
 * @returns {Buffs}
 */
export function spendFights(buffs, windows, used) {
  let after = buffs ?? {};
  for (const [kind, window] of Object.entries(windows)) {
    let left = used?.[kind] ?? 0;
    for (const { fights, bonus } of buffLayers(window)) {
      const count = Math.min(left, fights);
      if (count > 0 && buffLayers(after[kind]).some((layer) => layer.bonus === bonus)) after = addBuff(after, kind, -count, bonus);
      left -= count;
    }
  }
  return after;
}
