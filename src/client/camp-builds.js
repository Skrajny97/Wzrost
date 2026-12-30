// What the camp builds, on the page: the build under way with its time and the
// ways to skip and stop it, the levels waiting in the queue with "Anuluj", and
// the next level of a building with its cost and the button that begins it. On
// the board, on a building's screen (screens/camp.js) and wherever else something
// the camp raises has a screen of its own.

import { resourceArt } from './art.js';
import { atHand, costUse } from './chest-goods.js';
import { growBar, h, icon, setTimer } from './dom.js';
import { countOf, dateTimeFormat, formatCountdown, formatMinutes, formatNumber, timeFormat } from './format.js';
import { t } from './i18n.js';
import { playSound } from './sound.js';
import { spaceRow } from './space-offers.js';
import { call, costShortfall, serverNow, state, walletEntries } from './state.js';
import { skipControl } from './time.js';
import { confirmAction, guided, systemPanel, toast, withButton } from './ui.js';

// The upgrade in progress, if its time has not passed yet.
export function runningBuild(now = serverNow()) {
  const running = state.character.camp.construction;
  return running && running.endsAt > now ? running : null;
}

export const resourceName = (id) => walletEntries().find((entry) => entry.id === id)?.name ?? id;

// "o 21:10" today, "26 paź, 01:10" on another day.
export function moment(ms) {
  const date = new Date(ms);
  return date.toDateString() === new Date(serverNow()).toDateString() ? t('o {time}', { time: timeFormat.format(date) }) : dateTimeFormat.format(date);
}

// "Tartak, poziom 2".
export const levelOf = (name, level) => t('{name}, poziom {level}', { name, level });

// The cost that comes back, " (drewno 120, kamień 40)", or nothing.
const costBack = (cost) => (cost ? ` (${Object.entries(cost).map(([id, amount]) => `${resourceName(id).toLowerCase()} ${formatNumber(amount)}`).join(', ')})` : '');

// The higher levels of the same building that leave the queue with a build.
export const laterOnes = (later) =>
  later.length > 0 &&
  t('Z kolejki wypadnie też to, co wymaga tego poziomu, z pełnym zwrotem kosztu: {levels}.', {
    levels: later.map((other) => t('poziom {level}', { level: other.level })).join(t(' i ')),
  });

// The builds the camp has now: the one under way and the waiting ones.
export const underWay = () => (runningBuild() ? 1 : 0) + state.character.camp.queue.length;

// "Anuluj" by a waiting build: after a question, it leaves the queue with
// the higher levels of the same building after it, and its cost comes back.
async function cancelBuild(entry) {
  const later = state.character.camp.queue.filter((other) => other.buildingId === entry.buildingId && other.level > entry.level);
  const sure = await confirmAction({
    title: t('Anulować budowę?'),
    text: [t('{name}, poziom {level}: koszt wróci w całości{cost}.', { name: entry.name, level: entry.level, cost: costBack(entry.cost) }), laterOnes(later)]
      .filter(Boolean)
      .join(' '),
    confirmLabel: t('Anuluj budowę'),
    cancelLabel: t('Zostaw'),
  });
  if (!sure) return;
  await call('POST', '/api/camp/cancel', { buildingId: entry.buildingId, level: entry.level });
  toast(t('Anulowano: {name}, poziom {level}. Koszt wrócił.', { name: entry.name, level: entry.level }));
}

// "Przerwij budowę" by the build under way (the author: „Nie można anulować
// aktualnie budowanego miejsca ze zwrotem kosztow zasobow a chcemy tego”):
// after a question, the building goes back to the level it had, its cost and
// that of its higher levels waiting in the queue come back.
async function stopBuild(running) {
  const later = state.character.camp.queue.filter((other) => other.buildingId === running.buildingId && other.level > running.level);
  const sure = await confirmAction({
    title: t('Przerwać budowę?'),
    text: [
      t('{name}, poziom {level}: koszt wróci w całości{cost}, {after}.', {
        name: running.name,
        level: running.level,
        cost: costBack(running.cost),
        after: running.level > 1 ? t('a {name} zostanie na poziomie {level}', { name: running.name, level: running.level - 1 }) : t('a plac zostanie pusty'),
      }),
      laterOnes(later),
    ]
      .filter(Boolean)
      .join(' '),
    confirmLabel: t('Przerwij budowę'),
    cancelLabel: t('Buduj dalej'),
  });
  if (!sure) return;
  await call('POST', '/api/camp/cancel', { buildingId: running.buildingId, level: running.level });
  toast(t('Przerwano budowę: {name}, poziom {level}. Koszt wrócił.', { name: running.name, level: running.level }));
}

export const cancelButton = (entry) =>
  h('button', {
    type: 'button',
    class: 'build-queue-cancel',
    text: t('Anuluj'),
    'aria-label': t('Anuluj: {name}, poziom {level}', { name: entry.name, level: entry.level }),
    onClick: (event) => withButton(event.currentTarget, () => cancelBuild(entry)),
  });

// The upgrade in progress: what, how long, a bar and "Przewiń" for Punkty
// Czasu. `ticks` gets its update.
export function constructionPanel(running, ticks) {
  const countdown = h('p', { class: 'countdown', 'aria-live': 'off' });
  const progress = h('div', { class: 'bar-fill bar-fill--system' });
  const skipper = skipControl('build', (now) => running.endsAt - now, levelOf(running.name, running.level));
  ticks.push((now) => {
    setTimer(countdown, formatCountdown(running.endsAt - now));
    const done = (now - running.startedAt) / (running.endsAt - running.startedAt);
    growBar(progress, done);
    skipper.update(now);
  });
  return h(
    'div',
    { class: 'stack' },
    guided(
      systemPanel(
        t('Budowa: {name}, poziom {level}.', { name: running.name, level: running.level }),
        countdown,
        h('div', { class: 'bar bar--system' }, progress),
        h('p', { class: 'system-hint', text: t('Gotowe {when}.', { when: moment(running.endsAt) }) }),
      ),
      'build-countdown',
    ),
    skipper.element,
    h('button', {
      type: 'button',
      class: 'button button--world button--small build-stop',
      text: t('Przerwij budowę'),
      'aria-label': t('Przerwij budowę: {name}, poziom {level}', { name: running.name, level: running.level }),
      onClick: (event) => withButton(event.currentTarget, () => stopBuild(running)),
    }),
  );
}

// This building's levels waiting in the queue, with the times they start
// and "Anuluj".
export function waitingNote(id) {
  const waiting = state.character.camp.queue.filter((entry) => entry.buildingId === id);
  if (waiting.length === 0) return null;
  return systemPanel(
    ...waiting.map((entry) =>
      h(
        'div',
        { class: 'build-queue-item' },
        h('p', { class: 'system-text', text: t('W kolejce: poziom {level}, start {when}.', { level: entry.level, when: moment(entry.startsAt) }) }),
        cancelButton(entry),
      ),
    ),
  );
}

// What a full queue says, the camp's and the Chata's alike, with the Dłuższa kolejka
// budowy of the Sklep Systemu while the character has not bought it (cosmetics.js,
// buySpace).
export const queueFull = () => [
  h('p', {
    class: 'system-hint',
    text: t('Naraz można mieć {builds}: trwającą i czekające w kolejce. Kolejna zmieści się, gdy któraś się skończy.', {
      builds: countOf(state.character.camp.queueSize, 'budowę', 'budowy', 'budów'),
    }),
  }),
  spaceRow('queue'),
];

// The level after those under way and waiting. With a build under way it
// joins the queue, as long as there is room in it.
// `begin(level)`: the words of the button that begins it in place of the camp's
// own, for the Chata.
export function nextLevel(building, begin = null) {
  const next = building.next;
  const own = building.id === state.character.camp.level.id;
  if (!next) return h('p', { class: 'muted', text: building.evolution ?? (building.queued.length > 0 ? t('Najwyższy poziom jest już w kolejce.') : t('Najwyższy poziom.')) });
  // The Skrzynia Konta's resources among the character's (chest-goods.js).
  const mine = atHand(state.character);
  const have = Object.fromEntries(walletEntries(mine).map((entry) => [entry.id, entry.amount]));
  // What is missing, named (311).
  const lacking = costShortfall(next.cost, mine);
  const fromChest = lacking.length === 0 && costUse(next.cost);
  const missing = lacking.length > 0;
  const busy = underWay();
  const full = busy >= state.character.camp.queueSize;
  const label = full
    ? t('Kolejka budowy pełna')
    : missing
      ? t('Brakuje: {missing}', { missing: lacking.join(', ') })
      : busy > 0
        ? t('Dodaj do kolejki: poziom {level}', { level: next.level })
        : own
          ? t('Rozwiń obóz do poziomu {level}', { level: next.level })
          : building.level === 0
            ? t('Zbuduj')
            : begin
              ? begin(next.level)
              : t('Ulepsz do poziomu {level}', { level: next.level });
  return h(
    'section',
    { class: 'card building-next-card', 'aria-labelledby': 'building-next' },
    h('h2', { class: 'card-title', id: 'building-next', text: next.level === 1 ? t('Budowa') : t('Poziom {level}', { level: next.level }) }),
    h('p', { class: 'building-next', text: next.effect }),
    h(
      'ul',
      { class: 'cost-list', 'aria-label': t('Koszt') },
      Object.entries(next.cost).map(([resource, amount]) =>
        h(
          'li',
          { class: `cost${(have[resource] ?? 0) < amount ? ' cost--missing' : ''}` },
          resourceArt(resource, 16),
          h('span', { text: resourceName(resource) }),
          h('strong', { text: `${formatNumber(have[resource] ?? 0)} / ${formatNumber(amount)}` }),
        ),
      ),
    ),
    fromChest && h('p', { class: 'muted', text: fromChest }),
    h(
      'p',
      { class: 'building-time' },
      icon('hourglass', { size: 16 }),
      own ? t('Czas rozwoju: {time}', { time: formatMinutes(next.minutes) }) : t('Czas budowy: {time}', { time: formatMinutes(next.minutes) }),
    ),
    h('button', {
      type: 'button',
      class: 'button button--system',
      'data-guide': 'build',
      disabled: full || missing,
      text: label,
      onClick: (event) =>
        withButton(event.currentTarget, async () => {
          await call('POST', '/api/camp/build', { buildingId: building.id });
          playSound('build');
        }),
    }),
    full && queueFull(),
    !full &&
      missing &&
      h('p', {
        class: 'system-hint',
        text: own
          ? t('Złoto zdobędziesz na eksploracjach.')
          : t('Złoto i zasoby zdobędziesz na eksploracjach. Tartak, Kamieniołom i Kopalnia wytwarzają zasoby w obozie.'),
      }),
  );
}
