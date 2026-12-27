// @ts-check
// Szczodre Gody (1044; the author's 1028, decisions of 17.11.2026 in
// DECISIONS.md; data/winter.json): from the 1st to the 24th of December, one
// reward a day for coming into the game, each character its own calendar
// (as the series of days, 1029); a day missed is lost (1044.1a A), and the
// 24th gives the winter set (1044.2 B). The winter camp stands from the 1st
// to the 31st of December (1044.3). The decorations of the days taken stay
// with the character for good, in its camp all year unless it turns them
// off (the author, 1.12.2026: „chcemy by gracz zdobywał te ozdobę tego dnia
// jesli sie zaloguje i zostaje ona z nim na zawsze”), and all the windows
// taken earn the winter look of the game outside December too („jeśli
// gracz zdobędzie wszystkie okienka od 1 do 24 grudnia to powinien móc
// przełączać tryb gry na zimowy jeśli chce”).
// The day is the Polish one, from midnight, as the daily quests' (the key of
// questPeriod('daily') in quests.js: 'YYYY-MM-DD').
//
// Stored state (characters.winter): {"period": "2026-12", "taken": [days]},
// the days of the calendar of that period taken; another period's count for
// nothing. Beside them, for good, whatever the period: "decorations", the
// camp's decorations owned; "off", those of them turned off in „Ozdoby
// Obozu”; "lookEarned", the winter look earned; "lookOn", its switch in the
// Ustawienia. And of the winter set: "bought", what was paid for its pieces in
// a calendar (winterBoughtState); "refunded", the Punkty Systemu that came
// back for them, with "early" while the game asks what else was bought
// (winterRefundQuestion) and "answered", the pieces ticked then.

import { explorationGold } from './mining.js';

/** @typedef {Record<string, any>} Content The game's data, as content.js builds it. */
/** @typedef {{ period: string, day: number }} WinterToday */

/**
 * @param {string} key
 * @returns {[number, number, number]}
 */
const dateOf = (key) => {
  const [year, month, day] = key.split('-').map(Number);
  return [year, month, day];
};

// Today's place in the calendar on the Polish day `key`: the period the
// days are kept under and today's day, or null outside the calendar's days.
// `test` (the test version's switch, WINTER "test") plays every day as a
// day of a calendar of that month, those after its last as its last, so
// the calendar can be tried before December.
/**
 * @param {string} key
 * @param {{ month: number, first: number, last: number }} calendar
 * @param {boolean} [test]
 * @returns {WinterToday | null}
 */
export function winterToday(key, calendar, test = false) {
  const [year, month, day] = dateOf(key);
  if (test) return { period: `test-${year}-${month}`, day: Math.min(Math.max(day, calendar.first), calendar.last) };
  if (month !== calendar.month || day < calendar.first || day > calendar.last) return null;
  return { period: `${year}-${month}`, day };
}

// The period of the winter camp on the Polish day `key` (the same as the
// calendar's of that month), or null outside its days. On test, every day.
/**
 * @param {string} key
 * @param {{ month: number, first: number, last: number }} camp
 * @param {boolean} [test]
 * @returns {string | null}
 */
export function winterCampPeriod(key, camp, test = false) {
  const [year, month, day] = dateOf(key);
  if (test) return `test-${year}-${month}`;
  return month === camp.month && day >= camp.first && day <= camp.last ? `${year}-${month}` : null;
}

// The days of `period` the character took, from its stored state.
/**
 * @param {unknown} stored
 * @param {string} period
 * @returns {number[]}
 */
export function winterTaken(stored, period) {
  const state = /** @type {{ period?: unknown, taken?: unknown } | null} */ (stored && typeof stored === 'object' ? stored : null);
  if (!state || state.period !== period || !Array.isArray(state.taken)) return [];
  return state.taken.filter((day) => Number.isInteger(day));
}

// What one day of the calendar gives a character of `level`: the gold of
// its minutes of exploring at that level, rounded to goldRound (at least
// that much), its Punkty Czasu, Punkty Systemu and packs of cards, a potion
// (id and count), a scroll's id, a decoration's id and the cosmetics of the
// winter set.
/**
 * @param {Record<string, any>} rule
 * @param {number} level
 * @param {Content} content
 */
export function winterReward(rule, level, content) {
  const { goldRound } = content.winter.calendar;
  return {
    gold: rule.goldMinutes ? Math.max(goldRound, Math.round((explorationGold(level, content) * rule.goldMinutes) / 60 / goldRound) * goldRound) : 0,
    timePoints: rule.timePoints ?? 0,
    systemPoints: rule.systemPoints ?? 0,
    packs: rule.packs ?? 0,
    potion: rule.potion ? { id: rule.potion, count: rule.count ?? 1 } : null,
    scroll: rule.scroll ?? null,
    decoration: rule.decoration ?? null,
    /** @type {string[]} */
    cosmetics: rule.cosmetics ?? [],
  };
}

// Whether no day of the calendar before today was missed: the winter set
// goes only to a character that takes all the windows (the author,
// 18.11.2026: „nagrody ze Szczodrych Godów kosmetyczne należą się tylko za
// pełne 24 dni”).
/**
 * @param {unknown} stored
 * @param {WinterToday} today
 * @param {Content} content
 */
export function winterFull(stored, today, content) {
  const taken = winterTaken(stored, today.period);
  for (let day = content.winter.calendar.first; day < today.day; day += 1) if (!taken.includes(day)) return false;
  return true;
}

// The calendar as the window shows it on `today`: today's day, whether its
// reward is taken, whether no day was missed so far (`full`), and every day
// with its reward and how it stands (taken, missed, today or later); a
// day's winter set `setLost` once a day was missed.
/**
 * @param {unknown} stored
 * @param {WinterToday} today
 * @param {number} level
 * @param {Content} content
 */
export function winterCalendar(stored, today, level, content) {
  const { days, first } = content.winter.calendar;
  const taken = winterTaken(stored, today.period);
  const full = winterFull(stored, today, content);
  return {
    today: today.day,
    taken: taken.includes(today.day),
    full,
    days: days.map((/** @type {Record<string, any>} */ rule, /** @type {number} */ index) => {
      const day = first + index;
      const state = taken.includes(day) ? 'taken' : day < today.day ? 'missed' : day === today.day ? 'today' : 'later';
      const reward = winterReward(rule, level, content);
      return { day, state, ...reward, ...(reward.cosmetics.length > 0 && !full && { setLost: true }) };
    }),
  };
}

// The winter set for Punkty Systemu in the calendar's window (the author,
// 18.11.2026: „do kupienia za Punkty Systemu tylko w tym okienku też od 12
// do 24 grudnia włącznie”): from the sale's day to the calendar's last,
// each piece at its price, with whether the character owns it.
/**
 * @param {WinterToday} today
 * @param {string[]} owned
 * @param {Content} content
 */
export function winterSale(today, owned, content) {
  const { fromDay, prices } = content.winter.calendar.sale;
  return {
    open: today.day >= fromDay,
    fromDay,
    items: Object.entries(prices).map(([id, price]) => ({ id, price, owned: owned.includes(id) })),
  };
}

// Why a piece of the winter set cannot be bought now, or null: the sale not
// open yet, not a piece of the set, owned already, or too few Punkty
// Systemu (its price in `price`).
/**
 * @param {WinterToday | null} today
 * @param {unknown} id
 * @param {string[]} owned
 * @param {number} systemPoints
 * @param {Content} content
 * @param {number} [lowered] Its price now, lowered by a discount of the day (discounts.js).
 * @returns {{ code: string, price?: number } | null}
 */
export function winterSaleBlock(today, id, owned, systemPoints, content, lowered) {
  const { fromDay, prices } = content.winter.calendar.sale;
  if (!today || today.day < fromDay) return { code: 'sale_closed' };
  const price = typeof id === 'string' && Object.hasOwn(prices, id) ? (lowered ?? prices[id]) : null;
  if (price === null) return { code: 'sale_unknown' };
  if (owned.includes(/** @type {string} */ (id))) return { code: 'sale_owned' };
  if (systemPoints < price) return { code: 'sale_points', price };
  return null;
}

// The stored state as an object, {} for none.
/**
 * @param {unknown} stored
 * @returns {Record<string, any>}
 */
const stateOf = (stored) => (stored && typeof stored === 'object' && !Array.isArray(stored) ? /** @type {Record<string, any>} */ (stored) : {});

// The state stored once the character bought the piece `id` of the winter
// set in the calendar of `period`: what it paid, so that it comes back should
// the last window give the set for nothing (winterRefund).
/**
 * @param {unknown} stored
 * @param {string} period
 * @param {string} id
 * @param {number} price
 */
export function winterBoughtState(stored, period, id, price) {
  const state = stateOf(stored);
  const paid = state.bought?.period === period ? state.bought.paid : {};
  return { ...state, bought: { period, paid: { ...paid, [id]: price } } };
}

// The Punkty Systemu that come back with the winter set: a character that
// bought pieces of it and then took all the windows of the same calendar
// would have got them for nothing (the author, 24.12.2026: „jeśli ktoś kupił
// wcześniej Zimowy zestaw za Punkty Systemu a jednak był pełne 24 dni i
// dostałby go za darmo to należy się tej osobie zwrot Punktów Systemu w
// wartości oryginalnej”). `given`: the set's pieces of the window; of those
// owned already, each at what was paid for it in this calendar. The first
// calendar kept no price before 0.8.70: there a piece without one comes back
// at its whole price, as almost all were bought before the discount of its
// last day.
const PRICES_UNKEPT = '2026-12';
/**
 * @param {unknown} stored
 * @param {WinterToday} today
 * @param {string[]} given
 * @param {string[]} owned
 * @param {Content} content
 * @returns {{ points: number, items: { id: string, points: number }[] }}
 */
export function winterRefund(stored, today, given, owned, content) {
  const { bought } = stateOf(stored);
  const paid = bought?.period === today.period ? (bought.paid ?? {}) : {};
  const { prices } = content.winter.calendar.sale;
  const items = given
    .filter((id) => owned.includes(id))
    .map((id) => ({ id, points: paid[id] ?? (today.period === PRICES_UNKEPT ? (prices[id] ?? 0) : 0) }))
    .filter((item) => item.points > 0);
  return { points: items.reduce((sum, item) => sum + item.points, 0), items };
}

// What the characters that took the last window before 0.8.70 are asked, as
// no purchase was kept until then (3441 A; the author accepted: „Te postacie
// zobaczą po wejściu do gry pytanie, co z zestawu kupiły wcześniej, i dostaną
// zwrot za to, co zaznaczą”): the set's pieces whose points have not come back
// (`items`) and those whose have (`back`), at their whole prices. Null for
// everyone else, and for good once answered. The migration 0298 marked those
// characters (refunded.early) and gave back what was surely bought: which
// pieces those were its points tell, as the prices of any pieces of the set
// (300, 150 and 500) add up to a sum of their own. With other prices one day,
// a sum that fits no pieces asks nothing.
/** @typedef {{ id: string, price: number }} WinterPiece */
/**
 * @param {unknown} stored
 * @param {Content} content
 * @returns {{ items: WinterPiece[], back: WinterPiece[] } | null}
 */
export function winterRefundQuestion(stored, content) {
  const { refunded } = stateOf(stored);
  if (refunded?.early !== true) return null;
  /** @type {WinterPiece[]} */
  const set = Object.entries(content.winter.calendar.sale.prices).map(([id, price]) => ({ id, price }));
  // Every choice of the pieces but the whole set, which leaves nothing to ask.
  for (let choice = 0; choice < 2 ** set.length - 1; choice += 1) {
    const back = set.filter((_, index) => choice & (1 << index));
    if (back.reduce((sum, piece) => sum + piece.price, 0) === refunded.points) return { items: set.filter((piece) => !back.includes(piece)), back };
  }
  return null;
}

// The answer to that question, `ids` the pieces ticked as bought before (none
// of them, too): the Punkty Systemu they give back, and the state stored then,
// with those points among the ones back and, in place of `early`, the pieces
// ticked (`answered`), so the question never comes again. Null where nothing
// is asked, or where one of `ids` is not among the pieces asked about.
/**
 * @param {unknown} stored
 * @param {unknown} ids
 * @param {Content} content
 * @returns {{ points: number, state: Record<string, any> } | null}
 */
export function winterRefundAnswer(stored, ids, content) {
  const items = winterRefundQuestion(stored, content)?.items ?? [];
  if (items.length === 0 || !Array.isArray(ids) || !ids.every((id) => items.some((item) => item.id === id))) return null;
  const ticked = items.filter((item) => ids.includes(item.id));
  const points = ticked.reduce((sum, item) => sum + item.price, 0);
  const state = stateOf(stored);
  const { early, ...refunded } = state.refunded;
  return { points, state: { ...state, refunded: { ...refunded, points: refunded.points + points, answered: ticked.map((item) => item.id) } } };
}

// The state stored once today's reward is taken: the day among those of
// its period, with the rest kept (the day's winter quests, the camp's
// decorations and the winter look; before 0.5.73 taking the day dropped the
// day's quests, so its fir branches and the quests' rewards claimed were
// lost); today's decoration owned for good, and the winter look earned once
// the day completes the calendar.
/**
 * @param {unknown} stored
 * @param {WinterToday} today
 * @param {Content} content
 */
export function winterTakenState(stored, today, content) {
  const { days, first } = content.winter.calendar;
  const taken = [...new Set([...winterTaken(stored, today.period), today.day])].sort((a, b) => a - b);
  const decoration = days[today.day - first]?.decoration;
  const decorations = [...new Set([...winterDecorationsOwned(stored, content), ...(decoration ? [decoration] : [])])];
  const lookEarned = winterLookEarned(stored, content) || calendarComplete(taken, content);
  return { ...stateOf(stored), period: today.period, taken, ...(decorations.length > 0 && { decorations }), ...(lookEarned && { lookEarned }) };
}

// Whether `taken` holds every day of the calendar.
/**
 * @param {unknown[]} taken
 * @param {Content} content
 */
function calendarComplete(taken, content) {
  const { days, first } = content.winter.calendar;
  return days.every((/** @type {unknown} */ _, /** @type {number} */ index) => taken.includes(first + index));
}

// The days taken in the stored calendar, of whatever period.
/**
 * @param {unknown} stored
 * @returns {number[]}
 */
const anyTaken = (stored) => {
  const { taken } = stateOf(stored);
  return Array.isArray(taken) ? taken.filter((day) => Number.isInteger(day)) : [];
};

// The camp's decorations (data/winter.json, decorations) the character owns
// for good, in their order there: those stored as owned and those of the
// calendar's days taken in the stored calendar, of whatever year.
/**
 * @param {unknown} stored
 * @param {Content} content
 * @returns {string[]}
 */
export function winterDecorationsOwned(stored, content) {
  const { decorations } = stateOf(stored);
  const kept = Array.isArray(decorations) ? decorations : [];
  const taken = anyTaken(stored);
  const { days, first } = content.winter.calendar;
  const fromDays = days.flatMap((/** @type {Record<string, any>} */ rule, /** @type {number} */ index) => (rule.decoration && taken.includes(first + index) ? [rule.decoration] : []));
  return Object.keys(content.winter.decorations).filter((id) => kept.includes(id) || fromDays.includes(id));
}

// The camp's decorations owned as „Ozdoby Obozu” and the board show them:
// each with the calendar's day it came from, its place in the camp
// (`spot`, data/winter.json decorationSpots) and whether it stands there
// (`on`). One decoration stands in a place at a time (#292; the author,
// 12.12.2026: „poszukasz odpowiednich miejsc na takowe”): of those owned and
// not turned off, the first in the data's order; the others of its place
// show as off. Turning one on (campDecorationSwitched) or buying one
// (campDecorationBought) turns off the rest of its place.
// On the camp's new board (`apart`; the author, 27.12.2026: „trzeba pamiętać
// tutaj też o rozmieszczeniu wszystkich istniejących już Ozdób”) each has a
// place of its own, so all of them may stand at once. One that another had
// sent off a place they shared stands there from the start; only what the
// player has turned off on that board since (`apart` stored) stays off.
/**
 * @param {unknown} stored
 * @param {Content} content
 * @param {boolean} [apart]
 * @returns {{ id: string, day: number | null, spot: string | null, on: boolean }[]}
 */
export function campDecorations(stored, content, apart = false) {
  const state = stateOf(stored);
  const hidden = Array.isArray(state.off) ? state.off : [];
  const { days, first } = content.winter.calendar;
  const owned = winterDecorationsOwned(stored, content);
  const sentOff = (/** @type {string} */ id) => !state.apart && spotMates(id, content).some((mate) => owned.includes(mate) && !hidden.includes(mate));
  /** @type {Set<string>} */
  const taken = new Set();
  return owned.map((id) => {
    const index = days.findIndex((/** @type {Record<string, any>} */ rule) => rule.decoration === id);
    const spot = content.winter.decorations[id]?.spot ?? null;
    const free = !spot || !taken.has(spot);
    const on = apart ? !hidden.includes(id) || sentOff(id) : !hidden.includes(id) && free;
    if (on && spot) taken.add(spot);
    return { id, day: index < 0 ? null : first + index, spot, on };
  });
}

// The decorations of the same place as `id` (data/winter.json, spot),
// without it.
/**
 * @param {string} id
 * @param {Content} content
 * @returns {string[]}
 */
const spotMates = (id, content) => {
  const spot = content.winter.decorations[id]?.spot;
  return spot ? Object.keys(content.winter.decorations).filter((other) => other !== id && content.winter.decorations[other].spot === spot) : [];
};

// The state stored with the decoration `id` turned on or off; turned on, the
// others of its place go off, so that it is the one standing there, but on the
// new board, where each has its own (`apart`, campDecorations).
/**
 * @param {unknown} stored
 * @param {string} id
 * @param {boolean} on
 * @param {Content} content
 * @param {boolean} [apart]
 */
export function campDecorationSwitched(stored, id, on, content, apart = false) {
  const state = { ...stateOf(stored) };
  if (apart) {
    const shown = campDecorations(stored, content, true);
    return { ...state, apart: true, off: shown.filter((one) => (one.id === id ? !on : !one.on)).map((one) => one.id) };
  }
  delete state.apart;
  const mates = on ? spotMates(id, content) : [];
  const off = (Array.isArray(state.off) ? state.off : []).filter((one) => one !== id && !mates.includes(one));
  return { ...state, off: on ? [...off, ...mates] : [...off, id] };
}

// Why the character, with its Punkty Systemu, cannot buy the decoration
// `id` (#292; the author, 12.12.2026: „Będą one tanie po 50-100 Punktów
// Systemu”), as { code, message }, or null when it can. Only a decoration
// with a price is sold: those of the calendar and of Mikołaj's gift come
// only from them.
/**
 * @param {unknown} stored
 * @param {unknown} id
 * @param {number} systemPoints
 * @param {Content} content
 * @returns {{ code: string, message: string } | null}
 */
export function campDecorationBlock(stored, id, systemPoints, content) {
  const words = content.winter.texts;
  const decoration = typeof id === 'string' && Object.hasOwn(content.winter.decorations, id) ? content.winter.decorations[id] : null;
  if (!decoration) return { code: 'no_decoration', message: words.decorNone };
  if (!Number.isInteger(decoration.price)) return { code: 'not_sold', message: words.decorNotSold };
  if (winterDecorationsOwned(stored, content).includes(/** @type {string} */ (id))) return { code: 'owned', message: words.decorOwned };
  if (systemPoints < decoration.price) return { code: 'not_enough_points', message: words.decorPoints };
  return null;
}

// The state stored once the decoration `id` is bought: owned for good, and
// standing in its place at once, the others of its place turned off.
/**
 * @param {unknown} stored
 * @param {string} id
 * @param {Content} content
 * @param {boolean} [apart]
 */
export function campDecorationBought(stored, id, content, apart = false) {
  const state = stateOf(stored);
  const kept = Array.isArray(state.decorations) ? state.decorations : [];
  return campDecorationSwitched({ ...state, decorations: [...kept.filter((one) => one !== id), id] }, id, true, content, apart);
}

// Whether the character earned the winter look: stored once a calendar was
// taken whole, or a stored calendar with every day taken.
/**
 * @param {unknown} stored
 * @param {Content} content
 */
export function winterLookEarned(stored, content) {
  return stateOf(stored).lookEarned === true || calendarComplete(anyTaken(stored), content);
}

// Whether the game shows its winter look: while the winter camp stands
// (`period`, December) for everyone, and outside it for a character that
// earned the look and switched it on. The look only: the season's rules go
// by the winter camp's period alone.
/**
 * @param {unknown} stored
 * @param {string | null} period
 * @param {Content} content
 */
export function winterLookShown(stored, period, content) {
  return Boolean(period) || (stateOf(stored).lookOn === true && winterLookEarned(stored, content));
}

// The state stored with the winter look's switch on or off.
/**
 * @param {unknown} stored
 * @param {boolean} on
 */
export const winterLookSwitched = (stored, on) => ({ ...stateOf(stored), lookOn: on });

// The winter quests (1044.4; data/winter.json, quests): on every day of the
// winter camp three quests by the daily ones, in a tab of the narrator's
// quests of their own: fir branches from the explorations (one a
// minutesPerPiece minutes of exploring), a fish from Rybołówstwo (any fish
// since #309; up to 0.7.36 only a carp from the carp's level on) and a dish
// from Gotowanie. Each gives its Punkty
// Czasu and the gold of its minutes of exploring; all of the day's open ones
// a card pack. A profession's quest is closed until the character has the
// profession, and the chest waits only for the open ones. Stored with the
// calendar (characters.winter.quests): {"key": day, "minutes", "fish",
// "dishes", "claimed": [ids], "chest": true}; another day's count for
// nothing.

/** @typedef {{ key: string, minutes: number, fish: number, dishes: number, claimed: string[], chest: boolean }} WinterQuests */
/** @typedef {{ fishingOpen: boolean, cookingOpen: boolean, fishingLevel: number, cookingLevel: number }} WinterFacts */

/**
 * @param {unknown} stored
 * @param {string} key
 * @returns {WinterQuests}
 */
export function winterQuestsOf(stored, key) {
  const quests = /** @type {Record<string, any> | null} */ (stored && typeof stored === 'object' ? /** @type {Record<string, any>} */ (stored).quests : null);
  const count = (/** @type {unknown} */ value) => (Number.isInteger(value) && /** @type {number} */ (value) > 0 ? /** @type {number} */ (value) : 0);
  if (!quests || quests.key !== key) return { key, minutes: 0, fish: 0, dishes: 0, claimed: [], chest: false };
  return {
    key,
    minutes: count(quests.minutes),
    fish: count(quests.fish),
    dishes: count(quests.dishes),
    claimed: Array.isArray(quests.claimed) ? quests.claimed.filter((id) => typeof id === 'string') : [],
    chest: quests.chest === true,
  };
}

// The stored state with the day's gains added: minutes of exploring, fish
// counted for the fish quest, dishes cooked.
/**
 * @param {unknown} stored
 * @param {string} key
 * @param {{ minutes?: number, fish?: number, dishes?: number }} gains
 */
export function winterQuestsGain(stored, key, { minutes = 0, fish = 0, dishes = 0 }) {
  const quests = winterQuestsOf(stored, key);
  const base = stored && typeof stored === 'object' ? stored : {};
  return { ...base, quests: { ...quests, minutes: quests.minutes + minutes, fish: quests.fish + fish, dishes: quests.dishes + dishes } };
}

// The day's winter quests of a character of `level`: each with its words'
// key, its count, progress, whether done, claimed or closed, and its rewards
// (gold, Punkty Czasu); and the chest, ready once every open quest is done.
/**
 * @param {unknown} stored
 * @param {string} key
 * @param {WinterFacts} facts
 * @param {number} level
 * @param {Content} content
 */
export function winterQuestList(stored, key, facts, level, content) {
  const state = winterQuestsOf(stored, key);
  const { goldRound } = content.winter.calendar;
  const gold = (/** @type {number} */ minutes) => (minutes ? Math.max(goldRound, Math.round((explorationGold(level, content) * minutes) / 60 / goldRound) * goldRound) : 0);
  const quests = content.winter.quests.list.map((/** @type {Record<string, any>} */ rule) => {
    const closed = (rule.kind === 'fish' && !facts.fishingOpen) || (rule.kind === 'cook' && !facts.cookingOpen);
    const reached = rule.kind === 'explore' ? Math.floor(state.minutes / rule.minutesPerPiece) : rule.kind === 'fish' ? state.fish : state.dishes;
    const progress = closed ? 0 : Math.min(rule.count, reached);
    return {
      id: rule.id,
      kind: rule.kind,
      count: rule.count,
      progress,
      done: !closed && progress >= rule.count,
      claimed: state.claimed.includes(rule.id),
      closed,
      minutesPerPiece: rule.minutesPerPiece ?? null,
      gold: gold(rule.goldMinutes),
      timePoints: rule.timePoints,
    };
  });
  const open = quests.filter((/** @type {{ closed: boolean }} */ quest) => !quest.closed);
  return {
    quests,
    chest: { packs: content.winter.quests.chest.packs, ready: open.length > 0 && open.every((/** @type {{ done: boolean }} */ quest) => quest.done), opened: state.chest },
  };
}

// The stored state with a quest's reward or the chest taken.
/**
 * @param {unknown} stored
 * @param {string} key
 * @param {{ quest?: string, chest?: boolean }} taken
 */
export function winterQuestsTaken(stored, key, { quest, chest = false }) {
  const quests = winterQuestsOf(stored, key);
  const base = stored && typeof stored === 'object' ? stored : {};
  return { ...base, quests: { ...quests, claimed: quest ? [...new Set([...quests.claimed, quest])] : quests.claimed, chest: quests.chest || chest } };
}
