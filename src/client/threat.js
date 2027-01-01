// The threat of an exploration as the server counts it (GET
// /api/hunts/options): what it is asked with and how its answer reads, in one
// place for the Walka's screens (screens/combat.js) and for the buttons that
// send the last trip again: "Wyrusz ponownie" on a report (screens/report.js)
// and „Powtórz ostatnią” on the Walka (a player's idea, 1.01.2027: „Klikasz
// sobie i klikasz, w międzyczasie zmienia się poziom zagrożenia, ale nie masz
// o tym pojęcia, bo nic się nie wyświetla”). Its texts are written in Polish
// and shown in the page's language (t(), i18n.js).

import { fill, h } from './dom.js';
import { supplyPickers } from './hunt-supplies.js';
import { t } from './i18n.js';
import { call, currentHp, isUnlocked, serverNow, state } from './state.js';

// Shown through t(), as the page loads its English after this module.
export const THREAT_NAMES = { low: 'niskie', moderate: 'umiarkowane', high: 'wysokie', 'very-high': 'bardzo wysokie' };
// The steps of the threat's gauge, from the lowest (1579).
export const THREAT_ORDER = Object.keys(THREAT_NAMES);

// --- What it is asked with -------------------------------------------------

// What the threat rating depends on, apart from HP.
// Each item whole (an upgrade, a reforged affix or an element keeps its
// id), the skills and the evolution, which goes by the class's name (the
// code review: the threat stayed as before them). The companions who would
// go along too, by the server's mark of them: a hire, a dismissal, a wound
// or a closer bond asks again (the code review, 13.11.2026: it was picked
// up only when the screen opened again).
export const buildKey = (character) =>
  JSON.stringify([
    character.level,
    character.classLevel,
    character.className,
    character.maxHp,
    character.stats.map((stat) => stat.total),
    Object.values(character.equipment),
    character.skills,
    character.companionsKey ?? null,
    // The mount, for what it gives in the fights (stable.js in the engine).
    character.mount?.stage ?? 0,
    // A wanted poster taken, given back or fulfilled (22.12.2026).
    character.wanted ?? null,
  ]);

// HP in tenths of the maximum: resting moves the threat now and then.
export const hpStep = (character, now) => Math.floor((currentHp(character, now) / character.maxHp) * 10);

// A Trudna wyprawa for the threat (629 A): "&hard=1" where the trip goes as
// one and the character has it; a Piekielna's "&hell=1" the same.
export const challengeQuery = (character, { hard = false, hell = false }) => (character?.hellHunt && hell ? '&hell=1' : character?.hardHunt && hard ? '&hard=1' : '');

// The healing potions taken along (`picker`, hunt-supplies.js), for the
// threat: "&heal=2&below=0.4", with the kind chosen from the list (959); and
// the mana potions, "&mana=3&manaKind=mana", which its explorations drink
// too, as the mana goes on from fight to fight (1220 B; alone too since
// 1429 B).
export function healingQuery(picker) {
  const healing = picker?.healing();
  const mana = picker?.mana();
  const heal = healing && healing.count > 0 ? `&heal=${healing.count}&below=${healing.below}${healing.kind ? `&kind=${encodeURIComponent(healing.kind)}` : ''}` : '';
  return heal + (mana && mana.count > 0 ? `&mana=${mana.count}${mana.kind ? `&manaKind=${encodeURIComponent(mana.kind)}` : ''}` : '');
}

// How a trip is asked for before any tap, as it would set out now: with the
// potions this browser keeps for the character, as a Trudna or a Piekielna,
// and (`along`) with the echoes of the Przymierze, whom the server finds
// itself ("&party=1": the character alone without any), at the HP of now.
// For the lengths up to `minutes` alone: fewer of the server's fights than
// for all of them (24.12.2026). { query, setup, hp }: `setup` is all the
// answer hangs on but the place and the HP, the potions the bag still has
// for it among them.
export function threatAsk(character, { minutes, hard, hell, along = true }) {
  const { potions } = supplyPickers(character);
  potions?.update(minutes);
  const query = `${healingQuery(potions)}${challengeQuery(character, { hard, hell })}${along && isUnlocked('party') ? '&party=1' : ''}&minutes=${minutes}`;
  return { query, setup: JSON.stringify([character.id, buildKey(character), potions?.taken() ?? null, along ? (character.allies ?? 0) : 0, query]), hp: hpStep(character, serverNow()) };
}

// The answers for `where` ("land=…": every open place of one land, "area=…":
// one place), kept for the page's life by what they were asked with
// (threatAsk), so the screens ask once between changes of the character:
// { [areaId]: answer } once come (keptThreat; `within`: none older than so
// many ms), the request on its way; a failed one resolves to null and is
// asked anew next time.
const kept = new Map();
const onWay = new Map();
const keyOf = (where, ask) => `${where} ${ask.hp} ${ask.setup}`;

export function keptThreat(where, ask, within = Infinity) {
  const known = kept.get(keyOf(where, ask));
  return known && Date.now() - known.at <= within ? known.found : undefined;
}

export function askThreat(where, ask, within = Infinity) {
  const known = keptThreat(where, ask, within);
  if (known) return Promise.resolve(known);
  const key = keyOf(where, ask);
  if (!onWay.has(key)) {
    if (kept.size > 40) kept.clear();
    const asked = call('GET', `/api/hunts/options?${where}${ask.query}`).then(
      ({ areas }) => {
        const found = Object.fromEntries(areas.map((one) => [one.id, one]));
        kept.set(key, { found, at: Date.now() });
        onWay.delete(key);
        return found;
      },
      () => {
        onWay.delete(key);
        return null;
      },
    );
    onWay.set(key, asked);
  }
  return onWay.get(key);
}

// --- How its answer reads --------------------------------------------------

// A place's levels, and the chances of a faint, by the length, with the elite
// and the champion avoided or sought as the trip goes.
export const ratingsOf = (found, { avoidRare, seekRare }) => (avoidRare ? found?.threatAvoiding : seekRare ? (found?.threatSeeking ?? found?.threat) : found?.threat);
export const faintsOf = (found, { avoidRare, seekRare }) => (avoidRare ? found?.faintAvoiding : seekRare ? (found?.faintSeeking ?? found?.faint) : found?.faint);

// The level of a chance, by the game's own limits (THREAT_LIMITS in the
// engine).
export const threatLimits = () => state.content.threatLimits ?? [0.05, 0.2, 0.5];
export const levelOf = (chance) => THREAT_ORDER[threatLimits().findIndex((limit) => chance < limit)] ?? THREAT_ORDER.at(-1);

// The chance itself, not its step ("niskie" goes up to 5%). Kept in one
// line, "ok." with its number.
export const percentOf = (chance) => Math.min(99, Math.max(1, Math.round((chance ?? 0) * 100)));
export const under = (chance) => (chance ?? 0) < 0.01;
export const faintText = (chance) => (under(chance) ? t('poniżej 1%') : t('ok. {percent}%', { percent: percentOf(chance) })).replaceAll(' ', '\u00a0');

// What the chance is of, in a few words beside the threat's level (22.12.2026:
// the trip that meets the elite or the champion); with a poster in hand for
// the place its target, met whatever is avoided.
export const chanceShort = (found, avoidRare) => {
  if (found.wanted) return found.wanted.female ? 'z poszukiwaną {chance}' : 'z poszukiwanym {chance}';
  return avoidRare || !found.foe ? 'porażka {chance}' : found.foe === 'champion' ? 'z czempionem {chance}' : 'z elitą {chance}';
};

// --- Beside a button that sends a trip -------------------------------------

// How long an answer stands for a line drawn anew: the allies of a Przymierze
// grow unseen by this page.
const LINE_FRESH_MS = 10 * 60000;

// A line with the threat of the trip a button would send now: the level and
// the chance in the words and colours of the place's own screen. It has its
// height from the start, and is empty till the answer comes and where it
// cannot be had. `show(trip)` as often as the button is drawn, { areaId,
// minutes, avoidRare, seekRare, hard, hell, along, quick }, or null for none:
// it asks once, and again only when what the answer hangs on has changed;
// `atHand`: an answer the screen has already, in place of asking. `tick(now)`
// asks again as resting moves the HP by a tenth. A Szybkie or a Błyskawiczne
// polowanie (`quick`) never meets the wanted target of a poster in hand
// (beginHunt in src/server/hunts.js), so its chance is the one without it.
export function threatLine() {
  const words = h('span', { class: 'trip-threat-words' });
  const element = h('p', { class: 'trip-threat' }, words);
  let trip = null;
  let asked = null;
  let found = null;
  const draw = () => {
    const calm = trip?.quick && found?.wanted ? { ...found, ...found.wanted, wanted: null } : null;
    const told = calm ?? found;
    const chance = trip ? faintsOf(told, trip)?.[trip.minutes] : undefined;
    const level = trip && (calm ? levelOf(chance) : ratingsOf(found, trip)?.[trip.minutes]);
    element.className = `trip-threat${level ? ` threat--${level}` : ''}`;
    fill(words, level && [`${t('Zagrożenie')}: `, h('strong', { text: t(THREAT_NAMES[level]) }), ` · ${t(chanceShort(told, trip.avoidRare), { chance: faintText(chance) })}`]);
  };
  const ask = () => {
    const where = `area=${encodeURIComponent(trip.areaId)}`;
    const mine = asked;
    const come = (answer) => {
      found = Object.values(answer ?? {})[0] ?? null;
    };
    const known = keptThreat(where, mine, LINE_FRESH_MS);
    if (known) come(known);
    else
      askThreat(where, mine, LINE_FRESH_MS).then((answer) => {
        if (asked !== mine) return;
        come(answer);
        draw();
      });
  };
  const show = (next, atHand = null) => {
    trip = next;
    const now = trip && threatAsk(state.character, trip);
    const anew = now?.setup !== asked?.setup;
    // Only while the HP alone moves do the old words stay till the new come.
    if (anew) found = null;
    if (anew || now?.hp !== asked?.hp) {
      asked = now;
      if (atHand) found = atHand;
      else if (asked) ask();
    }
    draw();
  };
  return {
    element,
    show,
    tick: (now) => {
      if (asked && hpStep(state.character, now) !== asked.hp) show(trip);
    },
  };
}
