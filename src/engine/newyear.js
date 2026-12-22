// @ts-check
// Niebo życzeń: New Year's Eve and New Year's Day (the author, 22.12.2026:
// „zbuduj propozycję eventu na Sylwestra i Nowy Rok”; data/winter.json,
// `newyear`; src/server/newyear.js, src/client/newyear.js). On 31 December
// and on 1 January, each day once, a character lights one firework over the
// snowy Osada and gives it a wish: one of four, each a premium of `value`
// percent for `hours` hours to one kind of the weeks' effects (weeks.js).
// Every firework gives Punkty Systemu and Punkty Czasu, the first one the
// portrait's background too, and a firework on both days the feat its
// achievement with a title counts. The day is the Polish one, as the daily
// quests' (questPeriod('daily') in quests.js). At midnight the page plays
// the show, which 1 January shows again; it gives nothing, so whoever is
// away from the game then loses nothing.
//
// Stored state, in the winter's (characters.winter, winter.js):
// {"newyear": {"key": "2027", "eve": {"wish": "strength", "at": 1798…,
// "x": 40, "y": 22}, "day": {…}}, …}: the fireworks lit on the two days of
// the new year `key`; the first one of another year starts it anew.

/** @typedef {Record<string, any>} Content The game's data, as content.js builds it. */
/** @typedef {{ id: string, name: string, kind: string, color: string, burst: string }} Wish */
/** @typedef {{ from: string, hours: number, value: number, wishes: Wish[], rewards: { systemPoints: number, timePoints: number }, background: string, feat: string }} NewYearRules */
/** @typedef {{ wish: string, at: number, x: number, y: number }} Firework */
/** @typedef {{ key: string, eve?: Firework, day?: Firework }} Fireworks */
/** @typedef {{ key: string, year: number, eve: boolean, midnightAt: number, endsAt: number }} NewYearDay */

const HOUR = 3600000;
// On the test version each of the two days lasts five minutes.
const TEST_DAY = 300000;

// The event's day at `now` on the Polish day `day` (questPeriod's key,
// start and end), or null outside 31 December and 1 January: the new year
// as the two days' `key` and as a number, whether it is still the eve, the
// midnight between the two and the end of this one. `test` (the test
// version's switch, NEWYEAR "test") plays the whole event over and over in
// ten minutes, five of the eve and five of New Year's Day, so the
// countdown and both fireworks can be tried at any hour.
/**
 * @param {{ key: string, startsAt: number, endsAt: number }} day
 * @param {number} now
 * @param {boolean} [test]
 * @returns {NewYearDay | null}
 */
export function newYearDay(day, now, test = false) {
  const [year, month, date] = day.key.split('-').map(Number);
  const next = month === 12 ? year + 1 : year;
  if (test) {
    const round = Math.floor(now / (2 * TEST_DAY));
    const midnightAt = (2 * round + 1) * TEST_DAY;
    const eve = now < midnightAt;
    return { key: `test-${round}`, year: next, eve, midnightAt, endsAt: eve ? midnightAt : midnightAt + TEST_DAY };
  }
  const eve = month === 12 && date === 31;
  if (!eve && !(month === 1 && date === 1)) return null;
  return { key: String(next), year: next, eve, midnightAt: eve ? day.endsAt : day.startsAt, endsAt: day.endsAt };
}

// Whether the event has come on the Polish day `key`: from its very first day
// (`from`) on for good. Before it the game shows nothing of it, not even its
// achievement among the Osiągnięcia; after it whoever has something of it
// keeps it and sees it. The test version (`test`) is always past it.
/**
 * @param {string} key
 * @param {NewYearRules} rules
 * @param {boolean} [test]
 * @returns {boolean}
 */
export const newYearCame = (key, rules, test = false) => test || key >= rules.from;

// The fireworks a character lit on the two days of `key`, from its
// winter's stored state: `eve` and `day`, each missing until lit.
/**
 * @param {unknown} stored
 * @param {string} key
 * @returns {Fireworks}
 */
export function fireworksOf(stored, key) {
  const lit = /** @type {Record<string, any> | null | undefined} */ (stored)?.newyear;
  return lit && typeof lit === 'object' && lit.key === key ? lit : { key };
}

// The state stored once a firework is lit on `day`: with the one of the
// other of the two days, without an older year's, and the rest of the
// winter's state kept (the calendar's days, Mikołaj's gift, the camp's
// decorations).
/**
 * @param {unknown} stored
 * @param {NewYearDay} day
 * @param {Firework} firework
 * @returns {Record<string, any>}
 */
export function withFirework(stored, day, firework) {
  const rest = stored && typeof stored === 'object' && !Array.isArray(stored) ? /** @type {Record<string, any>} */ (stored) : {};
  return { ...rest, newyear: { ...fireworksOf(stored, day.key), [day.eve ? 'eve' : 'day']: firework } };
}

// The wishes whose premium still runs at `now`, each as an effect of the
// weeks ({ kind, value }) with the wish's id and until when it runs. Two
// fireworks with the same wish do not add up: the later one counts.
/**
 * @param {unknown} stored
 * @param {number} now
 * @param {NewYearRules} rules
 * @returns {{ kind: string, value: number, wish: string, until: number }[]}
 */
export function wishEffects(stored, now, rules) {
  const { eve, day } = /** @type {Record<string, any> | null | undefined} */ (stored)?.newyear ?? {};
  const running = /** @type {Firework[]} */ ([eve, day].filter(Boolean))
    .filter((one) => one.at <= now && now < one.at + rules.hours * HOUR)
    .sort((a, b) => b.at - a.at);
  return running.flatMap((one, place) => {
    const wish = rules.wishes.find((each) => each.id === one.wish);
    if (!wish || running.findIndex((each) => each.wish === one.wish) !== place) return [];
    return [{ kind: wish.kind, value: rules.value, wish: wish.id, until: one.at + rules.hours * HOUR }];
  });
}

// The place of a firework as sent, on the sky's own scale (0 to 100 across
// and from the top to the roofs), or null for anything else.
/**
 * @param {unknown} x
 * @param {unknown} y
 * @returns {{ x: number, y: number } | null}
 */
export function skyPlace(x, y) {
  if (typeof x !== 'number' || typeof y !== 'number' || !Number.isFinite(x) || !Number.isFinite(y)) return null;
  const within = (/** @type {number} */ value) => Math.min(100, Math.max(0, Math.round(value)));
  return { x: within(x), y: within(y) };
}
