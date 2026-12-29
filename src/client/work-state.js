// How the workers of the Profesje stand (work-queue.js has their words and their screens): the
// character and its Awatary, what each does, what waits behind it and what is ready to
// collect, read from the character alone. A file of its own, as the top bar, the shortcut on
// it and the narrator's marks ask it, and need none of the screens (29.12.2026).
//
// A worker is told by its number: 0 the character, 1 the Awatar Systemu, 2 the second Awatar.

import { activityFinished, serverNow, state } from './state.js';

// The kinds of activity a queue holds and goes on after: a profession's work and a Kultywacja.
export const WORK_KINDS = ['herbs', 'minerals', 'potions', 'jewels', 'items', 'crops', 'dishes', 'fish', 'cultivation'];
export const isWork = (activity) => Boolean(activity) && WORK_KINDS.includes(activity.kind);

// The worker's own activity, whatever it is.
export const activityOf = (number, character = state.character) =>
  (number === 0 ? character?.activity : number === 1 ? character?.professions?.avatar?.activity : character?.professions?.avatar?.second?.activity) ?? null;

// The queues the server gave with the character. One read before them (a
// page of the version before, its character still shown) has none: its
// workers do one work at a time, as they did. So does the character alone,
// at its Kultywacja, where the Profesje are not shown.
export function queueOf(character) {
  const { professions } = character ?? {};
  if (professions?.queue) return professions.queue;
  const owned = [Boolean(character), Boolean(professions?.avatar?.owned), Boolean(professions?.avatar?.second?.owned)];
  return { places: 1, workers: [0, 1, 2].filter((worker) => owned[worker]).map((worker) => ({ worker, done: [], waiting: [], left: 0 })) };
}

// The workers the character has, by their numbers.
export const workersOf = (character = state.character) => queueOf(character).workers.map((one) => one.worker);

// How a worker stands now: `running`, its work under way (or null); `ended`,
// what is ready to collect, the last one too when it has ended; `waiting`;
// `away`, an exploration instead; `idle`, nothing at all under way; `stands`,
// orders wait with nothing to go on after; `taken` of `places`; `takes`,
// whether it takes one more order, and `queued`, whether that order goes
// behind others; `endsAt`, when the last of them ends.
export function workerState(number, character = state.character, now = serverNow()) {
  const queue = queueOf(character);
  const { done, waiting, left } = queue.workers.find((one) => one.worker === number) ?? { done: [], waiting: [], left: 0 };
  const activity = activityOf(number, character);
  const work = isWork(activity) ? activity : null;
  const finished = Boolean(work) && activityFinished(work, now);
  const running = work && !finished ? work : null;
  const away = activity && !work ? activity : null;
  const ended = [...done, ...(finished ? [work] : [])];
  const taken = done.length + waiting.length + (work ? 1 : 0);
  const stands = waiting.length > 0 && !work;
  return {
    number,
    running,
    ended,
    waiting,
    away,
    stands,
    idle: !running && !away,
    left,
    taken,
    places: queue.places,
    // An order behind a work that ended, or with nothing at all, begins at once.
    queued: Boolean(running) || waiting.length > 0,
    takes: !away && taken < queue.places && (!(running || waiting.length > 0) || left > 0),
    endsAt: waiting.at(-1)?.endsAt ?? (waiting.length > 0 ? null : (running?.endsAt ?? null)),
  };
}

// What a worker was last sent to do, as a work under way shows, with the
// request that begins it again (`path`, `body`), for „Powtórz ostatnie”
// (src/server/last-work.js); null before its first.
export const lastOf = (number, character = state.character) => queueOf(character).workers.find((one) => one.worker === number)?.last ?? null;

// The works ready to collect, of everyone, and how many there are.
export const endedOf = (character = state.character, now = serverNow()) => workersOf(character).flatMap((number) => workerState(number, character, now).ended);
export const endedCount = (character = state.character, now = serverNow()) => endedOf(character, now).length;
