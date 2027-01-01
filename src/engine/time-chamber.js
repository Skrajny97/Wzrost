// @ts-check
// The Pustelnik's Komora Czasu (#548; the author, 21.12.2026: „Komora Czasu
// - do której będzie można wkładać przedmioty przypisane do konta i które po
// upływie odpowiedniej ilości czasu (zależnej od rzadkości przedmiotu,
// pospolite - 6h, rzadkie - 12h, unikalne - 18h, epickie - 24h, legendarne -
// 48h, mityczne - 96h, boskie - 168h) tracą przypisanie do konta dzięki
// upływowi czasu, który "ściąga znamię gracza z przedmiotu". Oczywiście ten
// czas będzie można przewijać punktami czasu.”). An item bound to the
// account (`bound`, #418, #453) goes from the bag into one of the chamber's
// places and lies there for its rarity's hours; then it comes back to the
// bag without the binding. Taken out sooner, it comes back bound, its time
// lost. Punkty Czasu move its end back, one minute each, as they do an
// exploration's. The chamber keeps its items in the Osada's record of the
// character (`chamber`: [{ id, item, since, until }]), out of the bag: the
// numbers are in data/settlement.json (hermit.chamber). Pure: the server
// gives the time.

import { exploringHourGold } from './pvp-arena.js';

/** @typedef {Record<string, any>} Content The game's data, as content.js builds it. */
/** @typedef {{ id: number, item: Record<string, any>, since: number, until: number }} ChamberEntry */

const HOUR = 3600000;
const MINUTE = 60000;

/**
 * The hours an item of `rarity` lies in the chamber, or null for a rarity
 * the chamber does not know.
 * @param {string} rarity
 * @param {Content} content
 * @returns {number | null}
 */
export const chamberHours = (rarity, content) => content.settlement.hermit.chamber.hours[rarity] ?? null;

/**
 * The chamber's entries as kept, without anything that is not one.
 * @param {unknown} kept
 * @returns {ChamberEntry[]}
 */
export function chamberEntries(kept) {
  if (!Array.isArray(kept)) return [];
  return kept.filter((entry) => entry && Number.isSafeInteger(entry.id) && entry.item && typeof entry.item === 'object' && Number.isFinite(entry.since) && Number.isFinite(entry.until));
}

/**
 * Why `item` (from the bag) may not go into the chamber, or null when it
 * may: only an item bound to the account, of a rarity with hours, while a
 * place is free. Never one the Pustelnik has brought down to a lower level
 * (`lowered`, lowering.js): it stays with the account, as the rules the
 * author accepted say it does not come to the Targowisko (4043, 1.01.2027).
 * Nor one from the Koło Fortuny (`wheel`, casino.js), which would sell there
 * for more than it takes on average to win it.
 * @param {ChamberEntry[]} entries
 * @param {Record<string, any>} item
 * @param {Content} content
 * @returns {'not_bound' | 'lowered' | 'wheel' | 'chamber_full' | 'unknown_rarity' | null}
 */
export function chamberRefusal(entries, item, content) {
  if (!item.bound) return 'not_bound';
  if (item.lowered) return 'lowered';
  if (item.wheel) return 'wheel';
  if (chamberHours(item.rarity, content) === null) return 'unknown_rarity';
  if (entries.length >= content.settlement.hermit.chamber.places) return 'chamber_full';
  return null;
}

/**
 * The chamber after `item` (its row's `id` and data) goes in at `now`.
 * @param {ChamberEntry[]} entries
 * @param {number} id
 * @param {Record<string, any>} item
 * @param {number} now
 * @param {Content} content
 * @returns {ChamberEntry[]}
 */
export function putInChamber(entries, id, item, now, content) {
  const hours = /** @type {number} */ (chamberHours(item.rarity, content));
  return [...entries, { id, item, since: now, until: now + hours * HOUR }];
}

/**
 * The item of an entry as it comes back to the bag at `now`: without the
 * binding once its time is up, else as it went in.
 * @param {ChamberEntry} entry
 * @param {number} now
 * @returns {{ item: Record<string, any>, unbound: boolean }}
 */
export function chamberTaken(entry, now) {
  if (entry.until > now) return { item: entry.item, unbound: false };
  const { bound, ...item } = entry.item;
  return { item, unbound: true };
}

/**
 * Punkty Czasu on an entry's wait: the minutes left (at least one while it
 * lasts), how many of them `available` points pay, and its end after, at
 * once when all are paid.
 * @param {ChamberEntry} entry
 * @param {number} now
 * @param {number} available
 * @returns {{ minutes: number, spent: number, until: number }}
 */
export function chamberSkip(entry, now, available) {
  const left = Math.max(0, entry.until - now);
  const minutes = Math.ceil(left / MINUTE);
  const spent = Math.max(0, Math.min(minutes, Math.floor(available)));
  return { minutes, spent, until: spent === minutes ? now : entry.until - spent * MINUTE };
}

/**
 * Whether an item waits in the chamber with its time up, for the Osada's dot.
 * @param {unknown} kept
 * @param {number} now
 */
export const chamberReady = (kept, now) => chamberEntries(kept).some((entry) => entry.until <= now);

/**
 * The price of one Punkt Czasu at the Pustelnik's for a character of
 * `level` (the author, 21.12.2026: „kupno Punktów Czasu, zmienione od tej
 * pory - skalowane do poziomu sensownie, 30 sztuk dalej”): the gold of
 * `hours` hours of exploring at that level (exploringHourGold), as the
 * Osada's other prices grow, never under minGold. At level 150 it is about
 * the 3000 gold it cost everyone before.
 * @param {number} level
 * @param {Content} content
 */
export function timePointPrice(level, content) {
  const { hours, minGold } = content.settlement.hermit.timePoints;
  return Math.max(minGold, Math.round(hours * exploringHourGold(level, content)));
}
