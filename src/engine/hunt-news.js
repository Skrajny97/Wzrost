// @ts-check
// Wieści z wyprawy (1581 A; the author, 8.12.2026: „ok” to its variant A,
// „z wynikami”): what an exploration on its way has met so far, each fight
// with how it went and the HP it left, and each find, at its moment of the
// real time. The exploration is simulated as it sets out and kept so
// (hunts.js: hunt_runs), so the report claimed later tells the same. Only
// what has come by `now`, and the moment of the next news: never what is
// still to come, so nothing tells a faint before its time.

/** @typedef {import('./hunt.js').Hunt} Hunt */
/**
 * @typedef {{ name: string, count: number, monsterId: string, level: number }} NewsFoe
 *   A fight's creatures of one kind, as many as came.
 */
/**
 * @typedef {{ at: number, kind: 'fight', number: number, of: number, foes: NewsFoe[], won: boolean | null, hp: number, end: string | null, elite: boolean, champion: boolean }} FightNews
 *   A fight: its number of those planned, its creatures, whether it was won
 *   (null: a retreat), the share of the character's HP it left and how it
 *   ended the exploration, if it did ('fainted', 'escaped').
 */
/**
 * @typedef {{ at: number, kind: 'find', find: string, text: string, base?: string, rarity?: string, resource?: string }} FindNews
 *   A find: its kind (gold, chest, resource, time), its line and what shows
 *   it (the chest's item, the resource).
 */
/** @typedef {FightNews | FindNews} News */
/** @typedef {{ at: number, kind: string, number?: number, of?: number }} NextNews */

// The moment of the real time a moment of the exploration's time comes at:
// its wait may be shorter than its minutes (a mount, a boon: huntWait in
// hunts.js), and a skip moves both its ends back, so its moments come that
// much sooner.
/**
 * @param {number} t
 * @param {{ startedAt: number, endsAt: number, minutes: number }} when
 */
export const newsMoment = (t, { startedAt, endsAt, minutes }) => startedAt + Math.round((t * (endsAt - startedAt)) / (minutes * 60000));

// A fight's creatures, those of one kind together: „2 × Chmara komarów”.
// Several of one kind fight as „Chmara komarów 1”, „Chmara komarów 2”
// (encounterCombatants in hunt.js): the news count them instead.
/** @param {Array<Record<string, any>>} enemies */
function foesOf(enemies) {
  const list = enemies ?? [];
  /** @type {Record<string, number>} */
  const counts = {};
  for (const enemy of list) counts[enemy.monsterId] = (counts[enemy.monsterId] ?? 0) + 1;
  /** @type {NewsFoe[]} */
  const foes = [];
  for (const enemy of list) {
    const name = counts[enemy.monsterId] > 1 ? String(enemy.name).replace(/ \d+$/, '') : enemy.name;
    const same = foes.find((foe) => foe.monsterId === enemy.monsterId && foe.name === name);
    if (same) same.count += 1;
    else foes.push({ name, count: 1, monsterId: enemy.monsterId, level: enemy.level });
  }
  return foes;
}

// The character's HP after a fight, in whole percent of its most in that very
// fight (its card there): the exploration's own `maxHp` moves when everyone's
// HP changes on the way (0.8.91: a character with 90% left was shown with 41).
/**
 * @param {Hunt} hunt
 * @param {Record<string, any>} fight
 */
function hpAfter(hunt, fight) {
  const most = fight.allies?.find((/** @type {{ id: string }} */ one) => one.id === 'a0')?.maxHp ?? hunt.maxHp;
  return most > 0 ? Math.max(0, Math.min(100, Math.round((fight.hpAfter / most) * 100))) : 0;
}

// Every news of the exploration, at its moment, in order: its fights and its
// finds, but the finds of nothing.
/**
 * @param {Hunt} hunt
 * @param {{ startedAt: number, endsAt: number, minutes: number }} when
 * @returns {News[]}
 */
export function allNews(hunt, when) {
  const planned = hunt.plannedFights ?? hunt.fights.length;
  const last = hunt.fights.length - 1;
  /** @type {News[]} */
  const news = [];
  for (const entry of hunt.entries ?? []) {
    if (entry.type === 'fight') {
      const fight = hunt.fights[entry.fight];
      if (!fight) continue;
      news.push({
        at: newsMoment(entry.t, when),
        kind: 'fight',
        number: fight.index + 1,
        of: Math.max(planned, fight.index + 1),
        foes: foesOf(fight.enemies),
        won: fight.won ?? null,
        hp: hpAfter(hunt, fight),
        // The last fight of one that ended sooner tells how it did.
        end: fight.index === last && fight.won !== true && hunt.result !== 'success' ? hunt.result : null,
        elite: fight.elite === true,
        champion: fight.champion === true,
      });
    } else if (entry.type === 'find' && entry.find && entry.find !== 'nothing') {
      // A chest's item: its place among the exploration's items.
      const item = typeof entry.item === 'number' ? hunt.items?.[entry.item] : null;
      news.push({
        at: newsMoment(entry.t, when),
        kind: 'find',
        find: entry.find,
        text: entry.text,
        ...(item?.base && { base: item.base, rarity: item.rarity }),
        ...(entry.resource && { resource: entry.resource }),
      });
    }
  }
  return news;
}

// What has come by `now`, and the next news' moment and kind (a fight's
// number with it), or null when nothing more comes before the report.
/**
 * @param {Hunt} hunt
 * @param {{ startedAt: number, endsAt: number, minutes: number, now: number }} when
 * @returns {{ news: News[], next: NextNews | null }}
 */
export function huntNews(hunt, when) {
  const all = allNews(hunt, when);
  const coming = all.find((one) => one.at > when.now);
  return {
    news: all.filter((one) => one.at <= when.now),
    next: coming ? { at: coming.at, kind: coming.kind, ...(coming.kind === 'fight' && { number: coming.number, of: coming.of }) } : null,
  };
}

// The moment of the exploration's time its faint comes at, or null: from
// then on the news tell it, and the exploration can no longer be called back
// (hunts.js: cancelHunt), so no faint is undone by a call back.
/** @param {Hunt} hunt */
export function faintMoment(hunt) {
  if (hunt.result !== 'fainted') return null;
  const last = hunt.fights.at(-1);
  return last ? last.t : null;
}
