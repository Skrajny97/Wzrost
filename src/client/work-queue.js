// The queue of orders in the Profesje on the pages (src/server/work-queue.js;
// the look the author accepted on 22.12.2026, 3197): what each worker does,
// what waits behind it and what is ready to collect, for the Profesje tab,
// the screens of the professions (screens/professions.js) and the queue's
// own (screens/work-queue.js). Since 29.12.2026 a Kultywacja stands among them
// (cultivation.js; the author: „Kultywacja powinna móc też być kolejkowana w
// zleceniach”), begun on its own card or added here.
//
// A worker is told by its number: 0 the character, 1 the Awatar Systemu, 2
// the second Awatar. The work under way is where it always was (the
// character's activity, the Awatar's own); the server's `professions.queue`
// has what ended before it and what waits behind it.

import { placeArt, squareArt } from './art.js';
import { h, icon } from './dom.js';
import { countOf, formatDecimal, formatMinutes, formatNumber, timeFormat } from './format.js';
import { t } from './i18n.js';
import { hasMinigame, playMinigame } from './minigame.js';
import { workFigure } from './scenes.js';
import { DOING, activityFinished, call, reportCache, serverNow, state } from './state.js';
import { confirmAction, toast, withButton } from './ui.js';
import { PROFESSIONS_HOME, cropIcon, dishIcon, fishIcon, herbIcon, jewelIcon, mineralIcon, patternIcon, potionIcon } from './work-parts.js';

export const QUEUE_HOME = `${PROFESSIONS_HOME}/kolejka`;

// The workers: the address of each one's queue, its name, its queue's title
// and how a request names it.
const WORKERS = [
  { slug: 'postac', name: 'Postać', title: 'Kolejka postaci', full: 'Kolejka postaci jest pełna.', avatar: false, body: {} },
  { slug: 'awatar', name: 'Awatar', title: 'Kolejka Awatara', full: 'Kolejka Awatara jest pełna.', avatar: true, body: { avatar: true } },
  { slug: 'awatar2', name: 'Drugi Awatar', title: 'Kolejka Drugiego Awatara', full: 'Kolejka Drugiego Awatara jest pełna.', avatar: 2, body: { avatar: 2 } },
];
export const workerName = (number) => t(WORKERS[number].name);
export const queueTitle = (number) => t(WORKERS[number].title);
export const queueFull = (number) => t(WORKERS[number].full);
export const workerBody = (number) => WORKERS[number].body;
export const workerAvatar = (number) => WORKERS[number].avatar;
export const workerNumber = (avatar) => (avatar === 2 ? 2 : avatar ? 1 : 0);
export const queueHash = (number, ...steps) => [QUEUE_HOME, WORKERS[number].slug, ...steps].join('/');
export const workerOfSlug = (slug) => WORKERS.findIndex((worker) => worker.slug === slug);

// The works to order, in the order of their squares under „Jaka praca?”: a
// setting has a square of its own, as the author's players asked for it, and
// the Kultywacja, which is no profession, stands last (`art`: its square on the
// Walka). `after`: „ruszy o 1:20, po Oprawianiu”.
export const JOBS = [
  { id: 'herbalism', kind: 'herbs', slug: 'zielarstwo', name: 'Zielarstwo', after: 'po Zielarstwie' },
  { id: 'mining', kind: 'minerals', slug: 'gornictwo', name: 'Górnictwo', after: 'po Górnictwie' },
  { id: 'alchemy', kind: 'potions', slug: 'alchemia', name: 'Alchemia', after: 'po Alchemii' },
  { id: 'setting', kind: 'jewels', slug: 'oprawianie', name: 'Oprawianie', after: 'po Oprawianiu', profession: 'jewelcrafting' },
  { id: 'jewelcrafting', kind: 'jewels', slug: 'bizuteria', name: 'Biżuteria', after: 'po Biżuterii' },
  { id: 'crafting', kind: 'items', slug: 'rzemioslo', name: 'Rzemiosło', after: 'po Rzemiośle' },
  { id: 'farming', kind: 'crops', slug: 'rolnictwo', name: 'Rolnictwo', after: 'po Rolnictwie' },
  { id: 'cooking', kind: 'dishes', slug: 'gotowanie', name: 'Gotowanie', after: 'po Gotowaniu' },
  { id: 'fishing', kind: 'fish', slug: 'rybolowstwo', name: 'Rybołówstwo', after: 'po Rybołówstwie' },
  { id: 'cultivation', kind: 'cultivation', slug: 'kultywacja', name: 'Kultywacja', after: 'po Kultywacji', art: 'combat-cultivation' },
];
export const professionOf = (job) => job.profession ?? job.id;
export const jobOf = (work) => (work.set ? JOBS.find((job) => job.id === 'setting') : JOBS.find((job) => job.kind === work.kind && job.id !== 'setting')) ?? JOBS[0];
const isWork = (activity) => Boolean(activity) && JOBS.some((job) => job.kind === activity.kind);
// A work's square, on the tiles of the queue.
export const jobArt = (job) => squareArt(job.art ?? `professions-${professionOf(job)}`);

// The picture of the place a profession works in, behind its scene.
const VIEWS = { herbalism: 'gathering', alchemy: 'brewing', crafting: 'workshop' };
export function placeOf(profession, character = state.character) {
  if (profession === 'cultivation') return squareArt('combat-cultivation');
  const place = character?.professions?.[VIEWS[profession] ?? profession]?.place;
  return place ? placeArt(place.id) : null;
}

// The worker's own activity, whatever it is.
export const activityOf = (number, character = state.character) =>
  (number === 0 ? character?.activity : number === 1 ? character?.professions?.avatar?.activity : character?.professions?.avatar?.second?.activity) ?? null;

// The queues the server gave with the character. One read before them (a
// page of the version before, its character still shown) has none: its
// workers do one work at a time, as they did. So does the character alone,
// at its Kultywacja, where the Profesje are not shown.
function queueOf(character) {
  const { professions } = character ?? {};
  if (professions?.queue) return professions.queue;
  const owned = [Boolean(character), Boolean(professions?.avatar?.owned), Boolean(professions?.avatar?.second?.owned)];
  return { places: 1, workers: [0, 1, 2].filter((worker) => owned[worker]).map((worker) => ({ worker, done: [], waiting: [], left: 0 })) };
}

// The workers the character has, by their numbers.
export const workersOf = (character = state.character) => queueOf(character).workers.map((one) => one.worker);

// All the works of all the workers: under way, waiting and ended.
export const worksOf = (character = state.character) =>
  queueOf(character).workers.flatMap(({ worker, done, waiting }) => [...done, ...[activityOf(worker, character)].filter(isWork), ...waiting]);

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
export const anyoneTakes = (character) => workersOf(character).some((number) => workerState(number, character).takes);
// The works ready to collect, of everyone, and how many there are.
export const endedOf = (character = state.character, now = serverNow()) => workersOf(character).flatMap((number) => workerState(number, character, now).ended);
export const endedCount = (character = state.character, now = serverNow()) => endedOf(character, now).length;

// Who has a Kultywacja, by its number: under way, in its queue, or ended and
// not claimed yet; null when nobody does. The others can neither begin nor
// order one meanwhile (meditationsOf on the server).
export const meditatorOf = (character = state.character) =>
  workersOf(character).find((number) => {
    const { running, ended, waiting } = workerState(number, character);
    return [running, ...ended, ...waiting].some((work) => work?.kind === 'cultivation');
  }) ?? null;

const clock = (at) => timeFormat.format(new Date(at));
// The share sooner the guild's Mechanika and the mount end a profession's
// work, and no Kultywacja (workHaste on the server), and the minutes of one as
// they shorten them (workSpan in the engine).
export const hasteOf = (job) => (job?.id === 'cultivation' ? 0 : (state.character?.professions?.haste ?? 0));
export const spanMinutes = (minutes, job = null) => Math.ceil(minutes * (1 - hasteOf(job)));
// How long an order behind what a worker does may last yet, in minutes of
// that work; without an end for one that begins at once.
export function minutesLeftFor(number, job = null, character = state.character) {
  const { queued, left } = workerState(number, character);
  return queued ? Math.floor(left / 60000 / (1 - hasteOf(job)) + 1e-6) : Infinity;
}

// When a work of `minutes` for the worker begins and how long it takes, in a
// sentence.
export function whenText(number, minutes) {
  const worker = workerState(number);
  const time = formatMinutes(spanMinutes(minutes));
  if (!worker.queued) return t('Praca potrwa {time} i ruszy od razu.', { time });
  if (worker.endsAt === null) return t('Praca potrwa {time} i poczeka w kolejce, aż ją wznowisz.', { time });
  return t('Praca potrwa {time} i ruszy o {at}, {after}.', { time, at: clock(worker.endsAt), after: t(jobOf(worker.waiting.at(-1) ?? worker.running).after) });
}
// The same in the last step's row: „ruszy o 1:20”.
export function startText(number) {
  const worker = workerState(number);
  return !worker.queued ? t('ruszy od razu') : worker.endsAt === null ? t('poczeka w kolejce') : t('ruszy o {at}', { at: clock(worker.endsAt) });
}
// What becomes of a work given to a busy worker, for the note under the choice
// of who works; nothing for a free one.
export function queueNote(number) {
  const worker = workerState(number);
  if (!worker.queued) return '';
  if (worker.endsAt === null) return t('Kolejka stoi. To zlecenie poczeka w niej, aż ją wznowisz.');
  const last = worker.waiting.at(-1) ?? worker.running;
  const meditates = worker.running?.kind === 'cultivation';
  const busy = number === 0 ? (meditates ? t('Postać medytuje.') : t('Postać pracuje.')) : meditates ? t('Awatar medytuje.') : t('Awatar pracuje.');
  return `${busy} ${t('To zlecenie ruszy o {at}, {after}.', { at: clock(worker.endsAt), after: t(jobOf(last).after) })}`;
}

// What a work of `minutes` brings its profession (a player, and the author on 28.12.2026: „żeby
// pokazywało jeśli wbije się kolejny poziom albo ile kolejnego poziomu Profesji procent
// wleci”): a point of its XP a minute, with the week's share and a side Intelekt's
// (`xpShare`), as workGains on the server counts it. `before`, how the profession stands once
// everything of it ordered earlier is collected (`queued`, whether anything is), and `after`,
// with this work too: the level and the part of the next one, from 0 to 1. Null at the top.
export function professionGain(id, minutes, character = state.character) {
  const { list, xpShare = 1 } = character.professions;
  const profession = list.find((one) => one.id === id);
  if (!profession?.xpToNext) return null;
  const needs = (level) => (level * profession.xpToNext) / profession.level;
  const worked = ({ level, xp }, work) => {
    const next = { level, xp: xp + Math.round(work * xpShare) };
    while (next.level < profession.maxLevel && next.xp >= needs(next.level)) {
      next.xp -= needs(next.level);
      next.level += 1;
    }
    return next;
  };
  const earlier = worksOf(character).filter((work) => professionOf(jobOf(work)) === id);
  const before = earlier.reduce((stand, work) => worked(stand, work.minutes), { level: profession.level, xp: profession.xp });
  if (before.level >= profession.maxLevel) return null;
  const stand = ({ level, xp }) => ({ level, part: level < profession.maxLevel ? xp / needs(level) : 0 });
  return { name: profession.name, queued: earlier.length > 0, before: stand(before), after: stand(worked(before, minutes)), part: Math.round(minutes * xpShare) / needs(before.level) };
}
// A part of a level in percent: "35", or "0,8" of a little.
const partText = (part) => (part > 0 && part < 0.1 ? formatDecimal(Math.max(1, Math.round(part * 1000)) / 10) : formatNumber(Math.floor(part * 100)));
// The same in the order's own row, how the profession stands beside it, and in a line of a
// profession's own form; null at the top.
export function gainRow(id, minutes) {
  const gain = professionGain(id, minutes);
  if (!gain) return null;
  const { name, queued, before, after, part } = gain;
  const stand = { level: before.level, percent: partText(before.part) };
  return h(
    'p',
    { class: 'wq-row wq-row--gain' },
    h('span', {}, name, h('small', { text: queued ? t('po kolejce {level}. poziom i {percent}%', stand) : t('teraz {level}. poziom i {percent}%', stand) })),
    h('b', { text: after.level > before.level ? t('wejdzie na {level}. poziom', { level: after.level }) : t('+{percent}% poziomu', { percent: partText(part) }) }),
  );
}
export function gainLine(id, minutes) {
  const gain = professionGain(id, minutes);
  if (!gain) return null;
  const { name, before, after, part } = gain;
  return after.level > before.level ? t('{name} wejdzie na {level}. poziom.', { name, level: after.level }) : t('{name}: +{percent}% poziomu.', { name, percent: partText(part) });
}

// The item a gem is set in, where the character still has it at hand, with
// the companion who wears it; its name then in the page's language, else as
// the work began.
function setItem({ itemId, companionId, slot }) {
  const { character } = state;
  if (itemId !== undefined) return { item: [...Object.values(character?.equipment ?? {}), ...(character?.bag ?? [])].find((one) => one?.id === itemId) };
  const companion = (character?.professions?.jewelcrafting?.companions ?? []).find((one) => one.id === companionId);
  return { companion, item: companion?.items.find((one) => one.slot === slot) };
}
function setName(set) {
  const { item, companion } = setItem(set);
  return !item?.name ? set.item : companion ? `${item.name} (${companion.name})` : item.name;
}

// What a work makes or does, in a few words.
export function workText(work) {
  const time = formatMinutes(work.minutes).replaceAll(' ', '\u00a0');
  const names = (list) => [...new Set((list ?? []).filter(Boolean).map((one) => one.name))].join(', ');
  switch (work.kind) {
    case 'potions':
      return `${work.count} × ${work.potion?.name ?? t('mikstura')}`;
    case 'dishes':
      return `${work.count} × ${work.dish?.name ?? t('potrawa')}`;
    case 'items':
      return work.scroll ? `${work.count} × ${work.base?.name ?? ''}` : `${work.count} × ${work.base?.name ?? t('przedmiot')} (${work.rarityName})`;
    case 'jewels':
      return work.set ? `${setName(work.set)}: ${work.set.gem}` : `${work.count} × ${work.base?.name ?? t('biżuteria')} (${work.rarityName})`;
    case 'herbs':
      return `${names(work.herbs)}, ${time}`;
    case 'fish':
      return `${names(work.fish)}, ${time}`;
    case 'crops':
      return `${names(work.plots)}, ${time}`;
    case 'cultivation':
      return `${t('Medytacja')}, ${time}`;
    default:
      return `${work.placeName}, ${time}`;
  }
}

// The pictures of what a work makes, two at most: an item a gem goes into
// with the gem beside it, where the character still has it at hand.
export function workArt(work) {
  const first = (list, art) => [...new Set((list ?? []).filter(Boolean).map((one) => one.id))].slice(0, 2).map(art);
  if (work.set) {
    const { item } = setItem(work.set);
    return [item && patternIcon(item.base), work.set.gemId && mineralIcon(work.set.gemId)].filter(Boolean);
  }
  if (work.kind === 'potions') return work.potion ? [potionIcon(work.potion.id)] : [];
  if (work.kind === 'dishes') return work.dish ? [dishIcon(work.dish.id)] : [];
  if (work.kind === 'items') return work.base && !work.scroll ? [patternIcon(work.base.id)] : [];
  if (work.kind === 'jewels') return work.base ? [jewelIcon(work.base.id)] : [];
  if (work.kind === 'herbs') return first(work.herbs, herbIcon);
  if (work.kind === 'fish') return first(work.fish, fishIcon);
  if (work.kind === 'crops') return first(work.plots, cropIcon);
  return [];
}

// The mark of an order (requireWorker on the server): the same for the same
// order sent again after an answer lost on the way, so it is added once.
const marks = new Map();
const newMark = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), (byte) => byte.toString(16).padStart(2, '0')).join('');

// Sends a work to the worker: from now on when it is free, else as an order
// behind what it does. Resolves with whether it went into the queue.
export async function sendWork(number, path, body) {
  const { queued } = workerState(number);
  const ended = workerState(number).ended.length > 0;
  const full = { ...body, ...workerBody(number) };
  if (!queued && !ended) {
    await call('POST', path, full);
    return false;
  }
  const key = `${path}${JSON.stringify(full)}`;
  if (!marks.has(key)) marks.set(key, newMark());
  try {
    await call('POST', path, { ...full, queue: marks.get(key) });
  } catch (error) {
    // Added already, by the request whose answer was lost.
    if (error?.code === 'already_added') marks.delete(key);
    else {
      if (error?.status) marks.delete(key);
      throw error;
    }
  }
  marks.delete(key);
  return queued;
}

// Everything that ended, of everyone, collected at once, with one mini-game
// first where any of the works has one (3141 A). One report opens as it
// always did; of more, their sum (the queue's „Odebrane zlecenia”).
export async function collectAll(navigate) {
  const played = await playMinigame(endedOf().find(hasMinigame) ?? null, false, { all: true });
  const { reports } = await call('POST', '/api/professions/queue/collect', played ? { minigame: played } : {});
  for (const report of reports) reportCache.set(String(report.id), report);
  if (reports.length === 0) {
    toast(t('Te raporty zostały już odebrane.'));
    return;
  }
  if (reports.length === 1) {
    state.freshReport = String(reports[0].id);
    navigate(`#/raport/${reports[0].id}`);
    return;
  }
  state.collected = reports;
  navigate(`${QUEUE_HOME}/odebrane`);
}

// „Odbierz wszystko” with how many works it takes; „Odbierz raport” for one.
export function collectBox(navigate) {
  const ended = endedOf();
  const count = ended.length;
  const oneGame = ended.filter(hasMinigame).length > 1;
  return h(
    'div',
    { class: 'wq-all' },
    h('button', { type: 'button', class: 'button button--system', 'data-collect': '', text: count === 1 ? t('Odbierz raport') : t('Odbierz wszystko'), onClick: (event) => withButton(event.currentTarget, () => collectAll(navigate)) }),
    count > 1 && h('p', { text: [worksCount(count), oneGame && t('jedna minigra dla wszystkich')].filter(Boolean).join(', ') }),
  );
}
export const worksCount = (count) => countOf(count, 'zlecenie', 'zlecenia', 'zleceń');

// A worker's queue whose work ended while the page looks on: the server has
// given its place to the next order, so the page asks for the character
// once.
let asked = null;
export function watchWorkQueues(now = serverNow()) {
  const { character } = state;
  if (!character?.professions?.queue) return;
  const due = workersOf(character).find((number) => {
    const work = activityOf(number, character);
    return isWork(work) && activityFinished(work, now) && workerState(number, character, now).waiting.length > 0;
  });
  if (due === undefined) return;
  const key = `${character.id ?? ''}:${due}:${activityOf(due, character).endsAt}`;
  if (asked === key) return;
  asked = key;
  call('GET', '/api/character').catch(() => {
    asked = null;
  });
}

// „Kto pracuje” on the Profesje tab: each worker's little figure at its
// work, what it does, how long yet and what comes next; a tap opens its
// queue. { element, update(now) }: the times go on with the page's tick.
export function workersRow(character) {
  const parts = [];
  const tile = (number) => {
    const worker = workerState(number, character);
    const { running, ended, waiting, away, stands } = worker;
    const work = running ?? ended.at(-1) ?? null;
    const ready = !running && ended.length > 0;
    const profession = work ? professionOf(jobOf(work)) : number === 0 ? 'crafting' : 'mining';
    const figure = workFigure(profession, { avatar: number > 0, small: true });
    const place = placeOf(profession, character);
    const left = h('span', { class: 'wq-left' });
    const bar = h('span', { class: 'wq-bar', hidden: !running });
    const until = running ?? away;
    const readyText = countOf(ended.length, 'gotowe', 'gotowe', 'gotowych');
    const now = running ? t(jobOf(running).name) : away ? t('na wyprawie') : ready ? readyText : number === 0 ? t('wolna') : t('wolny');
    const next =
      running && ended.length > 0
        ? t('{count} już gotowe', { count: ended.length })
        : running && waiting.length > 0
          ? t('potem {job}', { job: t(jobOf(waiting[0]).name) })
          : stands
            ? t('kolejka stoi')
            : ready || away
              ? null
              : running
                ? t('+ dodaj następne')
                : t('+ dodaj zlecenie');
    if (until) {
      parts.push((at) => {
        const ms = until.endsAt - at;
        left.textContent = ms > 0 ? t('jeszcze {time}', { time: formatMinutes(Math.ceil(ms / 60000)) }) : t('raport czeka');
        if (running) bar.style.width = `${Math.min(100, Math.max(0, ((at - running.startedAt) / (running.endsAt - running.startedAt)) * 100))}%`;
      });
    }
    return h(
      'a',
      { class: `wq-person${ready ? ' wq-person--done' : ''}`, href: queueHash(number), 'data-worker': String(number) },
      h('span', { class: `wq-live${running ? '' : ' wq-live--still'}`, 'aria-hidden': 'true', vars: place ? { '--sides': `url("${place}")` } : {} }, figure, ready && h('span', { class: 'wq-check' }, icon('check', { size: 17 }))),
      h('strong', { text: workerName(number) }),
      h('span', { class: 'wq-now', text: now }),
      until && left,
      next && h('span', { class: 'wq-next', text: next }),
      bar,
    );
  };
  const workers = workersOf(character);
  const element = h('div', { class: 'wq-people', 'data-count': String(workers.length) }, workers.map(tile));
  const update = (now = serverNow()) => {
    for (const part of parts) part(now);
  };
  update();
  return { element, update };
}

// Under a work on its profession's screen, what comes after it: „Potem
// Oprawianie, o 23:20”, leading to the queue; null with nothing waiting.
export function nextRow(avatar) {
  const number = workerNumber(avatar);
  const { waiting, endsAt, taken } = workerState(number);
  const [next] = waiting;
  if (!next) return null;
  return h(
    'a',
    { class: 'wq-more wq-more--next', href: queueHash(number) },
    h(
      'span',
      {},
      h('strong', { text: next.startedAt === null ? t('Potem {job}', { job: t(jobOf(next).name) }) : t('Potem {job}, o {at}', { job: t(jobOf(next).name), at: clock(next.startedAt) }) }),
      h('small', { text: `${queueTitle(number)}: ${[worksCount(taken), endsAt !== null && t('koniec o {at}', { at: clock(endsAt) })].filter(Boolean).join(', ')}` }),
    ),
    icon('chevron', { size: 18 }),
  );
}

// What a busy worker does, for the notes on who can take a work.
export const doingText = (number, character = state.character) => {
  const activity = activityOf(number, character);
  return activity ? t(DOING[activity.kind] ?? 'jest na wyprawie') : '';
};

// Calling a worker back from its work early: what the button says, what the
// question asks and what comes back.
export function stopWords(activity, avatar) {
  const span = Math.max(1, activity.endsAt - activity.startedAt);
  const done = activity.set ? 0 : Math.min(activity.count ?? 0, Math.floor(((activity.count ?? 0) * (serverNow() - activity.startedAt)) / span));
  const count = { count: formatNumber(Math.max(0, done)) };
  switch (activity.kind) {
    case 'potions':
      return { label: t('Przerwij warzenie'), title: t('Przerwać warzenie?'), text: done > 0 ? t('Gotowe mikstury ({count}) trafią do plecaka, a składniki na resztę wrócą.', count) : t('Żadna mikstura nie jest jeszcze gotowa. Składniki wrócą na swoje miejsce.') };
    case 'dishes':
      return { label: t('Przerwij gotowanie'), title: t('Przerwać gotowanie?'), text: done > 0 ? t('Gotowe potrawy ({count}) trafią do Spiżarni, a składniki na resztę wrócą.', count) : t('Żadna potrawa nie jest jeszcze gotowa. Składniki wrócą na swoje miejsce.') };
    case 'items':
      return { label: t('Przerwij wyrób'), title: t('Przerwać wyrób?'), text: done > 0 ? t('Ukończone przedmioty ({count}) zostaną, a części i zasoby na resztę wrócą.', count) : t('Żaden przedmiot nie jest jeszcze ukończony. Części i zasoby wrócą.') };
    case 'jewels':
      return activity.set
        ? { label: t('Przerwij oprawianie'), title: t('Przerwać oprawianie?'), text: t('Kamień wróci do plecaka.') }
        : { label: t('Przerwij wyrób'), title: t('Przerwać wyrób?'), text: done > 0 ? t('Gotowa biżuteria ({count}) zostanie, a kamienie i kruszec na resztę wrócą.', count) : t('Żadna sztuka nie jest jeszcze gotowa. Kamienie i kruszec wrócą.') };
    case 'minerals':
      return { label: t('Przerwij kopanie'), title: t('Przerwać kopanie?'), text: avatar ? t('Awatar wróci od razu, bez urobku, złota i doświadczenia.') : t('Postać wróci od razu, bez urobku, złota i doświadczenia.') };
    case 'fish':
      return { label: t('Przerwij połów'), title: t('Przerwać połów?'), text: avatar ? t('Awatar wróci od razu, bez ryb i bez doświadczenia.') : t('Postać wróci od razu, bez ryb i bez doświadczenia.') };
    case 'cultivation':
      return { label: t('Przerwij Kultywację'), title: t('Przerwać Kultywację?'), text: avatar ? t('Awatar przestanie medytować od razu, bez doświadczenia.') : t('Twoja postać przestanie medytować od razu, bez doświadczenia.') };
    case 'crops':
      return { label: t('Przerwij uprawę'), title: t('Przerwać uprawę?'), text: avatar ? t('Awatar wróci od razu, bez plonów i bez doświadczenia.') : t('Postać wróci od razu, bez plonów i bez doświadczenia.') };
    default:
      return { label: t('Przerwij zbieranie'), title: t('Przerwać zbieranie?'), text: avatar ? t('Awatar wróci od razu, bez ziół i bez doświadczenia.') : t('Postać wróci od razu, bez ziół i bez doświadczenia.') };
  }
}

// Asks, and calls the worker back: the character's queue stands then, as it
// goes back for something else, and an Awatar goes on with its next order
// (src/server/work-queue.js). The report of what was done opens, if any.
export async function stopWork(button, activity, avatar, navigate) {
  const { title, text } = stopWords(activity, avatar);
  const { waiting } = workerState(workerNumber(avatar));
  const next = waiting.length === 0 ? null : avatar ? t('Potem od razu ruszy: {job}.', { job: t(jobOf(waiting[0]).name) }) : t('Kolejka postaci stanie i poczeka, aż ją wznowisz.');
  const sure = await confirmAction({ title, text: [text, next].filter(Boolean).join(' '), confirmLabel: t('Przerwij'), danger: true });
  if (!sure) return;
  await withButton(button, async () => {
    const { report } = await call('POST', avatar ? '/api/avatar/cancel' : '/api/hunts/cancel', avatar === 2 ? { avatar: 2 } : undefined);
    if (!report) return;
    reportCache.set(String(report.id), report);
    state.freshReport = String(report.id);
    navigate(`#/raport/${report.id}`);
  });
}
export const stopButton = (activity, avatar, navigate) => h('button', { type: 'button', class: 'button button--world', text: stopWords(activity, avatar).label, onClick: (event) => stopWork(event.currentTarget, activity, avatar, navigate) });
