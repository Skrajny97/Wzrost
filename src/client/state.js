// What the page knows about the game: the signed-in user, the content labels,
// the character as the server last described it, and the server clock.

import { answerTimes, ApiError, request } from './api.js';
import { shineOn } from './dom.js';
import { formatNumber } from './format.js';
import { language, t } from './i18n.js';
import { OWN_SERVER, serverHere } from './server.js';

export const state = {
  user: null,
  content: null,
  character: null,
  // Server time minus local time, so timers follow the server clock.
  offset: 0,
  // Whether the server offers Google sign-in (/api/health).
  googleLogin: false,
  // Whether the server sends the iPhone app's notifications (/api/health).
  nativePush: false,
  // The report just claimed, until the player leaves it: it has the music
  // of its result (data/music.json "reports").
  freshReport: null,
  // The tag of last week's best guild, in gold wherever a guild's tag shows
  // (380 C; GET /api/character and the guilds' ranking, guild-fame.js).
  championTag: null,
  // The Punkty Sławy (src/server/fame.js, 760 A): { champion, reward }, the
  // name of last week's best character, in gold wherever names show (ui.js
  // framedName), and the Punkty Systemu of the character's reward waiting
  // (GET /api/character and the Sława tab).
  fame: null,
  // The banners standing over the lands this week, by land: the guild's
  // id, tag and name (1200 A; GET /api/character, guild-lands.js).
  landBanners: {},
  // The day's Znak dnia in every land (1583; GET /api/character,
  // day-signs.js): { day, endsAt, bonus, lands: { [landId]: { areaId, omen } } }.
  daySigns: null,
  // The Skrzynie Bossa the character may open now (GET /api/character and
  // the World Boss's answers, src/server/world-boss.js), for the dot of the
  // Postrach Krainy's tab in the Walka (combat-modes.js).
  worldBossChests: 0,
  // How many results of the character's invasions it has not seen or claimed
  // (invasions.js), or 'choice' before it has chosen whether its Szczelina is
  // open, for the dot of their square in the Walka.
  invasionNews: 0,
  // What the guild's Opiekun Grodu has to tell the character ({ mark, text } each): that it
  // is hungry, or what its last rage took (keeper-news.js).
  keeperNews: [],
  // [Chata]
  // From when something waits in the character's Chata, for the dot on the Obóz
  // ({ guest, points, attic, gifts, visitors }: 0 once it does, null for never), or
  // null where the game has no houses (newsOf in src/server/house.js).
  houseNews: null,
  // [/Chata]
  // The module of the Najazdy while its page shows it (invasions.js): whether
  // the character's Szczelina is `open` (null before it has chosen), for the
  // narrator's lines there (narrator.js).
  rift: null,
  // How many achievements reached wait for their rewards (GET
  // /api/character, the Osiągnięcia's answers and their check,
  // achievements.js), for the dot on Postać and on its "Osiągnięcia"
  // (3.12.2026), and when the server last told it, by the page's clock.
  achievementsWaiting: 0,
  achievementsAt: -Infinity,
  // The goods of the Skrzynia Konta as last told (chest-goods.js): whose
  // account's, the pieces by kind and good, and when each kind was asked for,
  // how many times something left the chest, and the answers on their way.
  chest: { user: null, goods: {}, at: {}, moves: 0, waiting: {} },
};

const listeners = new Set();
// Told when the achievements waiting change in an answer that brings no
// character, whose change would redraw everything anyway (app.js).
const waitingListeners = new Set();
export function onAchievementsWaiting(listener) {
  waitingListeners.add(listener);
  return () => waitingListeners.delete(listener);
}

export const serverNow = () => Date.now() + state.offset;

export function onCharacterChange(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

// `quiet`: brought by the page's own look at the camp's stores, not by anything
// the player did (app.js, watchStores). Those told hear whether nothing but the
// stores has changed since (`stores`): what the player has open and does not
// show them stays as it is.
export function setCharacter(character, { quiet = false } = {}) {
  const stores = quiet && sameButStores(state.character, character);
  state.character = character;
  for (const listener of listeners) listener(character, { stores });
}

// The content labels, asked for once in the page's language (i18n.js): the
// start screen needs them for the music, the game for everything else. In
// another language, as after the account's own was taken, or for another
// server (server.js), they are asked for again, and an answer for what was
// left behind, coming late, no longer replaces them.
// The page that goes out says which version it is (tools/build-client.mjs);
// the repository's own does not. With the version and the language in its
// address the browser keeps the content until the next version.
export const pageVersion = () => document.documentElement.dataset.pageVersion ?? null;
const contentPath = () => (pageVersion() === null ? '/api/content' : `/api/content?v=${encodeURIComponent(pageVersion())}&lang=${language()}`);
// That of another server, asked for from the game's own, into the browser's
// store: a new player may be there in a moment.
export function contentAhead(server) {
  if (server !== OWN_SERVER && serverHere() === OWN_SERVER) request('GET', contentPath().replace('/api/', `/api/s${server}/`)).catch(() => {});
}
let contentRequest = null;
let contentFor = null;
const contentHere = () => `${serverHere()} ${language()}`;
export function loadContent() {
  if (contentFor !== contentHere()) contentRequest = null;
  const asked = contentHere();
  contentFor = asked;
  contentRequest ??= request('GET', contentPath()).then(
    (content) => {
      if (asked === contentHere()) state.content = content;
      shineOn(content.rarities?.find((rarity) => rarity.shine)?.color);
      return content;
    },
    (error) => {
      if (contentFor === asked) contentRequest = null;
      throw error;
    },
  );
  return contentRequest;
}

// Called when the server no longer knows the session (it expired or was
// ended on another device).
let onSessionLost = () => {};
export const handleSessionLost = (handler) => {
  onSessionLost = handler;
};

// Called when a game of chance or a stake waits for „Masz skończone 18 lat?”
// (adult.js, the iPhone app only): resolves to whether it may go on.
let askAge = null;
export const onAdultQuestion = (handler) => {
  askAge = handler;
};

// The Skrzynia Konta's goods after an answer (chest-goods.js): those a work
// took out of it (`fromChest`) are gone from the counts at once, and a change
// made in the chest itself (`stale`) has the next page that needs them ask
// again.
function chestMoved(data, stale) {
  if (stale) state.chest.at = {};
  if (stale || data?.fromChest) state.chest.moves += 1;
  for (const [kind, taken] of Object.entries(data?.fromChest ?? {})) {
    const goods = state.chest.goods[kind];
    if (goods) for (const [id, count] of Object.entries(taken)) goods[id] = Math.max(0, (goods[id] ?? 0) - count);
  }
}

// Answers to actions (all but GET) shown so far. A read sent before the
// last of them may come back after it, with the character as it was before.
let actionsShown = 0;

// An API call; a character in the answer replaces the one the page shows.
// With `hold` it waits until the page shows it itself (`showCharacter()` on
// the answer), as when the Jednoręki bandyta's reels stop (casino.js), so the
// gold on the bar never tells how a spin ends before the reels do; a
// character shown meanwhile, as new as it or newer, stays. `early`: the same
// request made ahead of time (app.js, start), whose answer is taken; one lost
// on the way is asked for again. `quiet` goes on to those told of the change
// (setCharacter).
export async function call(method, path, body, { hold = false, early = null, quiet = false } = {}) {
  const action = method !== 'GET';
  const shownBefore = actionsShown;
  let data;
  try {
    data = await (early
      ? early.catch((error) => {
          if (error instanceof ApiError && error.status !== 0) throw error;
          return request(method, path, body);
        })
      : request(method, path, body));
  } catch (error) {
    if (action && error instanceof ApiError && error.status === 409) state.chest.at = {};
    if (error instanceof ApiError && error.code === 'adult_question' && askAge && (await askAge())) return call(method, path, body, { hold });
    if (error instanceof ApiError && error.status === 401) onSessionLost();
    // The server says the character is not as this page shows it (409), or
    // the answer was lost on the way, as when the phone puts the browser in
    // the background: the page asks for the character again, so the screen
    // and the narrator catch up by themselves.
    else if (action && state.character && error instanceof ApiError && (error.status === 409 || error.status === 0)) {
      call('GET', '/api/character').catch(() => {});
    }
    // All the points wait to be given anew first (stat-points.js), and this
    // page does not know it yet.
    else if (error instanceof ApiError && error.code === 'points_first' && state.character && state.character.giving?.anew?.when !== 'now') call('GET', '/api/character').catch(() => {});
    throw error;
  }
  chestMoved(data, action && (path.startsWith('/api/chest/') || body?.fromChest === true));
  if (data && Object.hasOwn(data, 'championTag')) state.championTag = data.championTag;
  if (data && Object.hasOwn(data, 'fame')) state.fame = data.fame;
  if (data && Object.hasOwn(data, 'landBanners')) state.landBanners = data.landBanners ?? {};
  if (data && Object.hasOwn(data, 'daySigns')) state.daySigns = data.daySigns ?? null;
  if (data && Object.hasOwn(data, 'worldBossChests')) state.worldBossChests = data.worldBossChests ?? 0;
  if (data && Object.hasOwn(data, 'invasionNews')) state.invasionNews = data.invasionNews ?? 0;
  if (data && Object.hasOwn(data, 'keeperNews')) state.keeperNews = data.keeperNews;
  // [Chata]
  if (data && Object.hasOwn(data, 'houseNews')) state.houseNews = data.houseNews;
  // [/Chata]
  // The achievements waiting, as the character: a read sent before an
  // action shown since (a claim) tells them as they were, so it is left,
  // and the dot never lights again for a reward just claimed.
  let waitingChanged = false;
  if (data && Object.hasOwn(data, 'achievementsWaiting') && (action || actionsShown === shownBefore)) {
    const waiting = data.achievementsWaiting ?? 0;
    waitingChanged = waiting !== state.achievementsWaiting;
    state.achievementsWaiting = waiting;
    state.achievementsAt = Date.now();
  }
  if (data?.character && (action || actionsShown === shownBefore)) {
    if (action) actionsShown += 1;
    const { sentAt, cameAt } = answerTimes(data);
    state.offset = data.character.serverTime - (sentAt + cameAt) / 2;
    if (hold) {
      const before = state.character;
      const { character } = data;
      Object.defineProperty(data, 'showCharacter', {
        value: () => {
          if (state.character === before) setCharacter(character);
        },
      });
    } else setCharacter(data.character, { quiet });
  } else if (waitingChanged) for (const listener of waitingListeners) listener();
  return data;
}

// HP right now: while resting it grows exactly as the server counts it.
// The same as restedHp() in the engine: a camp upgrade can change the pace at
// `change.at`.
export function currentHp(character = state.character, now = serverNow()) {
  if (!character.regen) return character.hp;
  const { hp, since, perMinute, change } = character.regen;
  const minutes = (from, to) => Math.max(0, to - from) / 60000;
  const at = change ? Math.min(Math.max(change.at, since), now) : now;
  const gained = perMinute * minutes(since, at) + (change ? change.perMinute * minutes(at, now) : 0);
  return Math.min(character.maxHp, Math.floor(hp + gained));
}

// Punkty Czasu right now: one more every `minutes` since `since`, as the
// server adds them (gainedTimePoints in the engine). `nextAt` is when the
// next one comes.
export function timePointsNow(character = state.character, now = serverNow()) {
  const { since, minutes } = character.timePointsGain;
  const every = minutes * 60000;
  const gained = Math.max(0, Math.floor((now - since) / every));
  return { points: character.timePoints + gained, nextAt: since + (gained + 1) * every };
}

// HP a minute while resting now.
export const restRate = (character = state.character) => character.regen?.change?.perMinute ?? character.regen?.perMinute ?? 0;

// Gold and the camp's materials, with their names, in the order to show them.
export const walletEntries = (character = state.character) => [
  { id: 'gold', name: t('Złoto'), genitive: t('złota'), amount: character.gold },
  ...state.content.resources.map((resource) => ({ id: resource.id, name: resource.name, genitive: resource.genitive, amount: character.resources[resource.id] ?? 0 })),
];

// What a cost lacks of what the character has, as "199 drewna", for "Brakuje:
// …" on a button or under it (the author: buttons say what is missing, 311).
export function costShortfall(cost, character = state.character) {
  const wallet = Object.fromEntries(walletEntries(character).map((entry) => [entry.id, entry]));
  return Object.entries(cost).flatMap(([id, amount]) => {
    const short = amount - (wallet[id]?.amount ?? 0);
    return short > 0 ? [`${formatNumber(short)} ${wallet[id]?.genitive ?? id}`] : [];
  });
}

// What a production building's store holds at `now`, as production() in the
// engine counts it.
export const storeAmount = (store, now = serverNow()) =>
  Math.floor(Math.min(store.capacity, (Math.max(0, now - store.since) / 3600000) * store.perHour));
export const storeFullAt = (store) => store.since + (store.capacity / store.perHour) * 3600000;

// A store that is full and stands, so the player has something to collect.
// With the Zbieracz Systemu none stands: the server collects it as it fills.
export const fullStores = (character = state.character, now = serverNow()) =>
  character.camp.collector?.owned
    ? []
    : character.camp.buildings.filter((building) => building.production && !building.production.paused && storeAmount(building.production, now) >= building.production.capacity);

// The Plac treningowy with a training that has ended and waits to be claimed,
// or undefined.
export const trainedYard = (character = state.character, now = serverNow()) => character.camp.buildings.find((building) => building.training?.current && building.training.current.endsAt <= now);

// Whether a companion has its gift of the week for the character in the Kwatery
// (`gift`, giftWaits on the server).
export const giftWaiting = (character = state.character) => character.camp.buildings.some((building) => building.gift);

// [Chata]
// Whether something waits in the Chata (screens/house.js): a guest, the day's
// Punkty Czasu, the attic to search, a gift of the Wystrój or somebody who has looked
// in since.
export const houseWaits = (now = serverNow()) => Object.values(state.houseNews ?? {}).some((at) => at !== null && at <= now);

// [/Chata]
// A store the Zbieracz Systemu collects by now, as he collects as it goes
// (collectorTakes in the engine, 753 A): a whole unit made, and his
// everySeconds passed since it started filling; so too the Szklarnia's
// herbs (greenhouseCollectorTakes, 11.12.2026). The next answer of the
// server brings it collected (app.js: watchStores).
export const filledForCollector = (character = state.character, now = serverNow()) => {
  const collector = character?.camp.collector;
  if (!collector?.owned) return false;
  const every = collector.everySeconds * 1000;
  return character.camp.buildings.some(
    (building) =>
      (building.production && !building.production.paused && storeAmount(building.production, now) >= 1 && now >= building.production.since + every + 1000) ||
      [building.greenhouse?.current, building.greenhouse?.second?.current].some((herb) => herb && herbsGrown(herb, now) >= 1 && now >= herb.since + every + 1000),
  );
};

// The whole herbs in the Szklarnia's store at `now`, as the server counts
// them (greenhouseStore): a day's growth and the herb still growing at most.
export const herbsGrown = (current, now = serverNow()) => Math.floor(Math.min(current.limit, ((now - current.since) / 86400000) * current.perDay) + 1e-9);

// Whether two answers tell the same character but for what fills by itself: the
// camp's stores and the resources the Zbieracz Systemu took from them, which he
// does every minute for each building, and the HP and the Punkty Czasu, which
// the page counts on its own. A screen in use is not drawn anew for that alone
// (app.js; a player, 27.12.2026: „lista zwija się sama po kilku sekundach”).
const untouched = ({ serverTime, resources, gold, hp, regen, timePoints, camp: { buildings, cornerstone, ...camp }, ...rest }) =>
  JSON.stringify([rest, camp, { ...cornerstone, spirit: null }, buildings.map(({ production, ...building }) => building)]);
export const sameButStores = (before, after) => Boolean(before && after) && before !== after && untouched(before) === untouched(after);

// The herbs of the Szklarnia whose store is full and waits to be collected, as
// the training waits in the Plac treningowy (a player, 28.12.2026: „Fajnie by
// było jakby szklarnia też komunikowała kropką że jest już pełna”): the first
// herb and the oak's second one. None with the Zbieracz Systemu, who takes them
// as they grow.
export const fullBeds = (character = state.character, now = serverNow()) => {
  const greenhouse = character.camp.collector?.owned ? null : character.camp.buildings.find((building) => building.greenhouse)?.greenhouse;
  return [greenhouse?.current, greenhouse?.second?.current].flatMap((herb, index) => (herb && herbsGrown(herb, now) >= herb.capacity ? [{ herb: herb.herb, second: index === 1 }] : []));
};

// A second of slack, so the page never asks for a report before the server has it.
export const activityFinished = (activity, now = serverNow()) => Boolean(activity) && now >= activity.endsAt + 1000;

// What the character or an Awatar Systemu is doing, by its activity's kind,
// in the words after its name ("Postać kopie w Kopalni"; t(), an
// exploration "jest na wyprawie"): the Profesje's notes on who is busy
// (screens/professions.js) and the Kultywacja's (cultivation.js).
export const DOING = {
  herbs: 'zbiera zioła',
  potions: 'warzy mikstury',
  items: 'wykonuje przedmioty',
  minerals: 'kopie w Kopalni',
  jewels: 'pracuje w Szlifierni',
  fish: 'łowi ryby',
  crops: 'uprawia pole',
  dishes: 'gotuje',
  cultivation: 'medytuje w Kultywacji',
};

// The Kultywacja going on, or waiting for its report, of the character or of
// one of its Awatary (cultivation.js; one at a time, „Kultywacja Awatarem”,
// 26.11.2026), as { activity, avatar }: `avatar` false, true (the first
// Awatar) or 2 (the second); null when nobody meditates.
export function meditationOf(character = state.character) {
  if (character?.activity?.kind === 'cultivation') return { activity: character.activity, avatar: false };
  const avatar = character?.professions?.avatar;
  if (avatar?.activity?.kind === 'cultivation') return { activity: avatar.activity, avatar: true };
  if (avatar?.second?.activity?.kind === 'cultivation') return { activity: avatar.second.activity, avatar: 2 };
  return null;
}

// While the character explores, what its fights are counted with waits: its
// gear, stat points, skills and evolution (the server's
// requireNotExploring). The words of the wait, `then` what comes after it
// ("Ekwipunek zmienisz").
export const buildLocked = (character) => character?.activity?.kind === 'hunt';
export const buildLockedText = (character, then) => t('Postać jest na wyprawie. {then} po jej powrocie.', { then });

export const isUnlocked = (id) => state.character.features.includes(id);
export const unlockInfo = (id) => state.content.unlocks.find((unlock) => unlock.id === id);

// Whether a place of the Osada (data/settlement.json) is still closed to a
// character that has the Osada: the places open one module after another
// (data/pace.json), and each names the unlock of its module (`opens`).
export const placeClosed = (place) => Boolean(place?.opens) && !isUnlocked(place.opens);

export const placeNamed = (placeId) => state.content?.settlementPlaces?.find((place) => place.id === placeId);

// Whether the place `placeId` is open: what means one of them (the
// Zaklinaczka's, the Kuźnia) asks this, and settlementOpen only what means the
// Osada itself, as on the server (placeOpen in characters.js).
export const placeOpen = (placeId) => Boolean(state.character?.settlementOpen) && !placeClosed(placeNamed(placeId));

// The places the Osada's board and the computer's menu show: the open ones
// and those of the one module that opens next, with its unlock as `lock`
// (3558-A). Next is the one with the fewest levels still missing, of the
// character or of its class; of the later ones the page says nothing.
export function placesShown(places = state.content.settlementPlaces ?? []) {
  const missing = ({ level, classLevel }) => (level === undefined ? classLevel - state.character.classLevel : level - state.character.level);
  const next = places
    .filter(placeClosed)
    .map((place) => unlockInfo(place.opens))
    .reduce((best, one) => (best && missing(best) <= missing(one) ? best : one), null);
  return places.filter((place) => !placeClosed(place) || place.opens === next.id).map((place) => (placeClosed(place) ? { ...place, lock: next } : place));
}

// Reports fetched or just claimed, so opening one again needs no request.
export const reportCache = new Map();

// The choices of an exploration (the length of each place, the boxes of
// "Opcje wyprawy" below, the potions and the meal of hunt-supplies.js) are
// each character's own: this device keeps them apart under the character's
// id, "wzrost.hard-hunt.12", and another character of the account finds its
// own, or none (gracz, 26.11.2026: „Przenosi ustawienia trudności jak
// przejdziesz między swoimi postaciami na koncie”: a Piekielna wyprawa
// chosen on one character went out with another). Before, the device kept
// one of each for all its characters, under these keys: they go once, all
// together, to the character played when one of them is first read.
const SHARED_KEYS = [
  'wzrost.hunt-choice',
  'wzrost.avoid-rare',
  'wzrost.seek-rare',
  'wzrost.track-quests',
  'wzrost.track-unknown',
  'wzrost.hard-hunt',
  'wzrost.hell-hunt',
  'wzrost.potion-choice',
  'wzrost.meal-choice',
  'wzrost.meal-portions',
  'wzrost.side-meal-choice',
  'wzrost.side-meal-portions',
];

// The key of a choice of `character` on this device; null without one.
const ownKey = (key, character) => (character?.id == null ? null : `${key}.${character.id}`);

// The choices kept for all the characters become this one's; one it
// already has of its own stays.
function adoptShared(character) {
  for (const key of SHARED_KEYS) {
    const shared = localStorage.getItem(key);
    if (shared === null) continue;
    const own = ownKey(key, character);
    if (localStorage.getItem(own) === null) localStorage.setItem(own, shared);
    localStorage.removeItem(key);
  }
}

// A choice of the character as this device keeps it, or null: none kept,
// no character, or no storage.
export function keptChoice(key, character = state.character) {
  const own = ownKey(key, character);
  if (own === null) return null;
  try {
    adoptShared(character);
    return localStorage.getItem(own);
  } catch {
    return null;
  }
}

// Keeps a choice of the character on this device; null forgets it.
export function keepChoice(key, value, character = state.character) {
  const own = ownKey(key, character);
  if (own === null) return;
  try {
    if (value === null) localStorage.removeItem(own);
    else localStorage.setItem(own, value);
  } catch {
    // Without storage the page simply forgets it.
  }
}

// The trip a timed "Wyrusz" last sent the character on from this device
// ({ areaId, minutes }), for „Powtórz ostatnią” on the Walka (1575): from a
// place's screen, from "Wyrusz ponownie" on a report and from „Twoja
// wyprawa”. Null before the first, or what does not read. In a Przymierze
// with `pact` too, the player's pick: "Z przymierzem" (true) or "Z
// towarzyszami" (false), which „Powtórz ostatnią” keeps (#359).
const LAST_TRIP_KEY = 'wzrost.last-trip';

export function lastTrip(character = state.character) {
  try {
    const trip = JSON.parse(keptChoice(LAST_TRIP_KEY, character));
    return trip && typeof trip.areaId === 'string' && Number.isInteger(trip.minutes) ? trip : null;
  } catch {
    return null;
  }
}

export const rememberTrip = (areaId, minutes, character = state.character, pact = undefined) =>
  keepChoice(LAST_TRIP_KEY, JSON.stringify({ areaId, minutes, ...(typeof pact === 'boolean' && { pact }) }), character);

// A box of "Opcje wyprawy" of the character played now, off at first: read
// once from this device, then as the page last set it for the character,
// so that without storage a change lasts until the page is closed.
const boxes = new Map();

function boxOn(key) {
  const own = ownKey(key, state.character);
  if (own === null) return false;
  if (!boxes.has(own)) boxes.set(own, keptChoice(key) === 'on');
  return boxes.get(own);
}

function setBox(key, value) {
  const own = ownKey(key, state.character);
  if (own === null) return;
  boxes.set(own, value);
  keepChoice(key, value ? 'on' : 'off');
}

// The class by its short name in capitals, as the top bar writes it (WOJ
// for Wojownik; an evolution by the first letters of its name, BAR for
// Barbarzyńca), also on the report's bar to the next class level (1582).
export function classTag(character) {
  const short = character.evolution?.current
    ? character.className?.slice(0, 3)
    : (state.content?.classes?.find((cls) => cls.id === character.classId)?.short ?? character.className);
  return (short ?? '').toUpperCase();
}

// Whether explorations avoid the elite and the champion (the box by
// "Wyrusz", and "Wyrusz ponownie" in a report).
const AVOID_KEY = 'wzrost.avoid-rare';

export const avoidRareOn = () => boxOn(AVOID_KEY);

export function setAvoidRare(value) {
  setBox(AVOID_KEY, value);
  if (value && boxOn(SEEK_KEY)) setBox(SEEK_KEY, false);
}

// Whether explorations seek the elite and the champion instead (the box
// "Trop elity i czempiony" under the avoiding one, and "Wyrusz ponownie").
// Only one of the two is on at a time.
const SEEK_KEY = 'wzrost.seek-rare';

export const seekRareOn = () => boxOn(SEEK_KEY) && !boxOn(AVOID_KEY);

export function setSeekRare(value) {
  setBox(SEEK_KEY, value);
  if (value && boxOn(AVOID_KEY)) setBox(AVOID_KEY, false);
}

// Whether explorations track the creatures of the narrator's quests (the box
// under the Bestiariusz, and "Wyrusz ponownie").
const TRACK_KEY = 'wzrost.track-quests';

export const trackQuestsOn = () => boxOn(TRACK_KEY);

export function setTrackQuests(value) {
  setBox(TRACK_KEY, value);
}

// Whether explorations track the creatures not met yet ("Trop nieznane
// stwory", under the quests' box, and "Wyrusz ponownie").
const UNKNOWN_KEY = 'wzrost.track-unknown';

export const trackUnknownOn = () => boxOn(UNKNOWN_KEY);

export function setTrackUnknown(value) {
  setBox(UNKNOWN_KEY, value);
}

// Whether explorations go as a Trudna wyprawa (629 A: the box in "Opcje
// wyprawy" from the level the server opens it at, and "Wyrusz ponownie").
// Only one of it and the Piekielna is on at a time.
const HARD_KEY = 'wzrost.hard-hunt';

export const hardHuntOn = () => boxOn(HARD_KEY);

export function setHardHunt(value) {
  setBox(HARD_KEY, value);
  if (value && boxOn(HELL_KEY)) setBox(HELL_KEY, false);
}

// Whether explorations go as a Piekielna wyprawa instead (the box under the
// Trudna's, the author, 19.11.2026, and "Wyrusz ponownie").
const HELL_KEY = 'wzrost.hell-hunt';

export const hellHuntOn = () => boxOn(HELL_KEY) && !boxOn(HARD_KEY);

export function setHellHunt(value) {
  setBox(HELL_KEY, value);
  if (value && boxOn(HARD_KEY)) setBox(HARD_KEY, false);
}

// "Opcje wyprawy" on the Walka screen stays as the player left it, folded
// (the author: "rozwijaną zakładką") or unfolded; folded at first. How the
// screen shows, not a choice of the exploration: one for the whole device.
const OPTIONS_KEY = 'wzrost.hunt-options';
let optionsOpen = readOptionsOpen();

function readOptionsOpen() {
  try {
    return localStorage.getItem(OPTIONS_KEY) === 'open';
  } catch {
    return false;
  }
}

export const huntOptionsOpen = () => optionsOpen;

export function setHuntOptionsOpen(value) {
  optionsOpen = value;
  try {
    localStorage.setItem(OPTIONS_KEY, value ? 'open' : 'folded');
  } catch {
    // Without storage the choice lasts until the page is closed.
  }
}

// Test mode ("Pomiń czas" and other test tools) can be turned off in the
// settings while the server allows it; the choice is kept in this browser.
const TEST_MODE_KEY = 'wzrost.test-mode';
let testMode = readTestMode();

function readTestMode() {
  try {
    return localStorage.getItem(TEST_MODE_KEY) !== 'off';
  } catch {
    return true;
  }
}

export const testModeOn = () => testMode;

export function setTestMode(value) {
  testMode = value;
  try {
    localStorage.setItem(TEST_MODE_KEY, value ? 'on' : 'off');
  } catch {
    // Without storage the choice lasts until the page is closed.
  }
}
