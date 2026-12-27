// The Stajnia in the Osada (327 A; src/server/stable.js): the mounts
// Mirosław the koniuszy sells for good, on the Stajnia's screen, and how
// long an exploration waits with the character's mount, for the Walka
// screen. The wait is counted as the server counts it (huntWait in
// src/engine/stable.js): the length less the mount's share, to the whole
// second. Only the wait is shorter; the rewards stay those of the length.
// A mount's share (`shorter`) is the whole one: its own and what the
// relation with Mirosław adds (#394), as the server gives it.

import { mountArt } from './art.js';
import { h } from './dom.js';
import { formatMinutes, formatNumber } from './format.js';
import { t } from './i18n.js';
import { call, state } from './state.js';
import { confirmAction, howItWorks, toast, withButton } from './ui.js';

// The wait of an exploration of `minutes` with `mount` ({ shorter }, the
// whole share), in milliseconds; the full length without one.
export const stableWait = (minutes, mount) => Math.round(minutes * 60 * (1 - (mount?.shorter ?? 0))) * 1000;

// A wait as "27 min", "28 min 30 s", "1 h 54 min" or "57 s".
export function formatWait(ms) {
  const seconds = Math.round(ms / 1000);
  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;
  if (rest === 0) return formatMinutes(minutes);
  return minutes > 0 ? `${formatMinutes(minutes)} ${rest} s` : `${rest} s`;
}

// The minutes the oak's Krótsza droga takes off (oak.js on the server), once
// a day, from a length on.
const shortcutOf = (minutes, oak) => (oak?.shortcut && minutes >= oak.shortcut.from ? oak.shortcut.minutes : 0);

// The wait of an exploration of `minutes` for the character, with its mount
// and the shorter way of the day.
export const tripWait = (minutes, { mount = null, oak = null }) => stableWait(minutes, mount) - shortcutOf(minutes, oak) * 60000;

// What makes the wait shorter, in words, with the wait: "Z wierzchowcem: 27
// min", or '' when nothing does.
export const rideText = (time, { mount, shortcut }) =>
  mount && shortcut ? t('Z wierzchowcem i krótszą drogą: {time}', { time }) : shortcut ? t('Krótszą drogą: {time}', { time }) : mount ? t('Z wierzchowcem: {time}', { time }) : '';
export const stableNote = (minutes, { mount = null, oak = null }) => rideText(formatWait(tripWait(minutes, { mount, oak })), { mount: Boolean(mount), shortcut: shortcutOf(minutes, oak) > 0 });

const percent = (share) => `${Math.round(share * 100)}%`;

// The Stajnia's mounts on its screen (`stable` of the Osada's view): each
// with its words, its share of the wait, its price and level, the one the
// character has marked. Any one above it can be bought at once (the author,
// 2.12.2026: „pozwól kupować z pominięciem poprzedniego etapu”), for its
// price less the character's mount (`price`, mountPrice in the engine), and
// its button says what is missing. A share is the whole one, with what the
// relation with the koniuszy adds (`relation`, #394) said apart, and
// „Jak to działa?” says what each standing of it adds (`step`). `apply`
// takes the server's answer, as the Osada's other places do.
export function stableCard({ stage, step = 0, mounts }, apply) {
  const { level, gold } = state.character;
  // What a mount costs this character, as the server counts it.
  const priceOf = (mount) => mount.price ?? mount.gold;
  const buy = (mount) => async (event) => {
    const button = event.currentTarget;
    const sure = await confirmAction({
      title: t('Kupić wierzchowca?'),
      text: t('{name} za {gold} zł. Każda wyprawa będzie krótsza o {percent}.', { name: mount.name, gold: formatNumber(priceOf(mount)), percent: percent(mount.shorter) }),
      confirmLabel: t('Kup'),
    });
    if (!sure) return;
    withButton(button, async () => {
      const answer = await call('POST', '/api/settlement/stable', { stage: mount.stage });
      apply(answer);
      // An exploration going on keeps its end; the next one goes quicker.
      const away = state.character.activity?.kind === 'hunt' && !state.character.activity.finished;
      toast(
        `${t('Nowy wierzchowiec: {name}. Wyprawy są krótsze o {percent}.', { name: mount.name, percent: percent(mount.shorter) })}${away ? ` ${t('Działa od następnej wyprawy.')}` : ''}`,
      );
    });
  };
  const status = (mount) => {
    if (mount.stage < stage) return h('p', { class: 'muted', text: t('Masz już lepszego.') });
    if (mount.stage === stage) return null;
    const price = priceOf(mount);
    const low = level < mount.level;
    const short = gold < price;
    return [
      h('p', {
        class: 'muted',
        text:
          stage > 0
            ? t('Cena: {gold} zł, z Twoim wierzchowcem w rozliczeniu. Od {level}. poziomu postaci.', { gold: formatNumber(price), level: mount.level })
            : t('Cena: {gold} zł. Od {level}. poziomu postaci.', { gold: formatNumber(price), level: mount.level }),
      }),
      h('button', {
        type: 'button',
        class: 'button button--world button--small',
        text: low ? t('Od {level}. poziomu postaci', { level: mount.level }) : short ? t('Brakuje złota') : t('Kup ({gold} zł.)', { gold: formatNumber(price) }),
        disabled: low || short,
        onClick: buy(mount),
      }),
    ];
  };
  return h(
    'section',
    { class: 'stack' },
    h('h2', { class: 'section-title', text: t('Wierzchowce') }),
    // All under "Jak to działa?" (the author: "Zdanie nad jak to działa
    // ładujemy pod jak to działa, a ostatnie o Szybkim Polowaniu wywalamy").
    howItWorks(
      null,
      [
        t('Wierzchowiec zostaje na stałe i skraca czekanie na koniec każdej wyprawy.'),
        t('Nagrody, doświadczenie i walki są jak za pełny czas wyprawy.'),
        t('Lepszego wierzchowca kupisz od razu, bez słabszych. Lepszy zastępuje słabszego, a koniuszy bierze Twojego w rozliczeniu.'),
        step > 0 && t('Każdy stopień relacji z koniuszym skraca wyprawy z wierzchowcem o dodatkowy {percent}.', { percent: percent(step) }),
      ].filter(Boolean),
    ),
    h(
      'ul',
      { class: 'settlement-goods' },
      // The narrator lights the first of them: the whole list is taller
      // than a phone's screen, and nothing would be lit (27.12.2026).
      mounts.map((mount, index) =>
        h(
          'li',
          { class: 'card settlement-good', 'data-guide': index === 0 ? 'stable-mounts' : undefined },
          // The mount itself (the author: "wygenerować grafiki wierzchowców i
          // wkleić do stajni"), at the size it trots in the Walka scene.
          mountArt(mount.id),
          h('p', {}, h('strong', { text: mount.name }), mount.stage === stage && [' ', h('span', { class: 'chip chip--success', text: t('Twój') })]),
          h('p', { class: 'muted', text: mount.description }),
          h('p', { text: t('Wyprawy krótsze o {percent}: godzinna trwa {time}.', { percent: percent(mount.shorter), time: formatWait(stableWait(60, mount)) }) }),
          mount.relation > 0 && h('p', { class: 'muted', text: t('W tym {percent} za relację z koniuszym.', { percent: percent(mount.relation) }) }),
          status(mount),
        ),
      ),
    ),
  );
}
