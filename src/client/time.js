// "Przewiń": Punkty Czasu skip the current wait, one a minute
// (src/server/time.js). A slider over the button picks how many minutes of
// it to skip, all of them to start with (the author, 15.12.2026: „daj opcję
// używania ich częściowo, zamiast przewijania całej aktywności, będzie to
// wymagać zmiany kafelka Przewiń na suwak Przewiń”). The button shows how
// many points it would use and asks before spending them.

import { timePointsArt } from './art.js';
import { h } from './dom.js';
import { countOf, formatMinutes } from './format.js';
import { t } from './i18n.js';
import { playSound } from './sound.js';
import { call, serverNow, state, timePointsNow } from './state.js';
import { confirmAction, toast, withButton } from './ui.js';

const MINUTE = 60000;

export const timePoints = (count) => countOf(count, 'Punkt Czasu', 'Punkty Czasu', 'Punktów Czasu');

// The points a wait of `ms` would take at `now`: all its minutes, or as many
// as there are.
function plan(ms, now) {
  const minutes = Math.ceil(Math.max(0, ms) / MINUTE);
  const { points } = timePointsNow(state.character, now);
  return { minutes, points, spend: Math.min(minutes, points) };
}

// The smaller choice last made, and the end of the wait it was made for: a
// screen drawn anew while it goes on keeps it (a player, 27.12.2026: „suwak
// po kilku sekundach przesuwa się z powrotem na maksimum”). A wait's end is
// told a little apart each time, as the HP at rest is whole; a skip moves it by
// a minute at least, and the choice is over.
let kept = { target: '', end: 0, minutes: null };
const SAME_WAIT = 45000;

// The slider and the button for one kind of wait (target: activity, avatar,
// avatar2, rest, build or room). `left` gives the milliseconds the wait has left at
// a time; `update` keeps both right on every tick, and the whole hides when
// there is nothing to skip or no points. The slider runs from one minute to
// as many as the points skip now; it starts at the end, where it skips all
// it can, and stays there as the wait runs down. A smaller choice stays as
// it is, until the wait gets shorter than it.
// `done` runs after a skip, with the server's answer (the Komora Czasu's page
// loads the Osada again, #548); `back` after the question, whatever was answered,
// where the control stood in a window, which the question took the place of.
export function skipControl(target, left, name, { done = null, back = null } = {}) {
  const ends = () => serverNow() + left(serverNow());
  // The minutes chosen on the slider, or null for all it can skip.
  let chosen = kept.target === target && Math.abs(kept.end - ends()) < SAME_WAIT ? kept.minutes : null;
  let most = 0;
  let minutes = 0;
  const pick = () => (chosen === null ? most : Math.min(chosen, most));
  const label = h('span', {});
  const cost = h('span', { class: 'time-cost' });
  const button = h(
    'button',
    {
      type: 'button',
      class: 'button button--time',
      'data-guide': `skip-${target}`,
      onClick: (event) =>
        withButton(event.currentTarget, async () => {
          try {
            const answer = await skip(target, left, name, chosen);
            if (!answer) return;
            kept.minutes = null;
            done?.(answer);
          } finally {
            back?.();
          }
        }),
    },
    timePointsArt(20),
    label,
    cost,
  );
  const choose = (count) => {
    chosen = count >= most ? null : Math.max(1, count);
    kept = { target, end: ends(), minutes: chosen };
    show();
  };
  const slider = h('input', {
    type: 'range',
    class: 'duration-slider skip-slider',
    min: 1,
    step: 1,
    'aria-label': t('Ile minut przewinąć'),
    onInput: () => choose(Number(slider.value)),
  });
  const less = h('button', { type: 'button', class: 'button button--world duration-step', 'aria-label': t('Mniej'), text: '−', onClick: () => choose(pick() - 1) });
  const more = h('button', { type: 'button', class: 'button button--world duration-step', 'aria-label': t('Więcej'), text: '+', onClick: () => choose(pick() + 1) });
  const row = h('div', { class: 'duration-row' }, less, slider, more);
  const element = h('div', { class: 'skip-control' }, row, button);
  function show() {
    const spend = pick();
    element.hidden = spend < 1;
    row.hidden = most < 2;
    slider.max = String(Math.max(1, most));
    slider.value = String(Math.max(1, spend));
    slider.setAttribute('aria-valuetext', formatMinutes(spend));
    slider.style.setProperty('--fill', `${((spend - 1) / Math.max(1, most - 1)) * 100}%`);
    less.disabled = spend <= 1;
    more.disabled = spend >= most;
    label.textContent = spend < minutes ? t('Przewiń o {time}', { time: formatMinutes(spend) }) : t('Przewiń');
    cost.textContent = String(spend);
    button.setAttribute('aria-label', `${label.textContent}, ${timePoints(spend)}`);
  }
  const update = (now = serverNow()) => {
    ({ minutes, spend: most } = plan(left(now), now));
    if (chosen !== null && chosen >= most) {
      chosen = null;
      kept.minutes = null;
    }
    show();
  };
  update();
  return { element, update };
}

// Asks, then skips `chosen` minutes, or all it can (null): the server's answer, or
// null for a "no".
async function skip(target, left, name, chosen) {
  const now = serverNow();
  const { minutes, points, spend: most } = plan(left(now), now);
  const spend = chosen === null ? most : Math.min(chosen, most);
  if (spend < 1) return null;
  const sure = await confirmAction({
    title: t('Przewinąć czas?'),
    text: t('{name}: {how}. To kosztuje {cost}, zostanie {left}.', {
      name,
      how: spend < minutes ? t('krócej o {time}', { time: formatMinutes(spend) }) : t('od razu do końca'),
      cost: timePoints(spend),
      left: points - spend,
    }),
    confirmLabel: t('Przewiń'),
  });
  if (!sure) return null;
  const answer = await call('POST', '/api/time/skip', spend < most ? { target, minutes: spend } : { target });
  playSound('system');
  toast(t('Przewinięto {time}.', { time: formatMinutes(answer.spent) }));
  return answer;
}
