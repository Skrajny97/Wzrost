// The Stajnia in the Osada (327 A; src/server/stable.js): the mounts
// Mirosław the koniuszy sells for good, on the Stajnia's screen, and how
// long an exploration waits with the character's mount, for the Walka
// screen. The wait is counted as the server counts it (huntWait in
// src/engine/stable.js): the length less the mount's share, to the whole
// second. Only the wait is shorter; the rewards stay those of the length.
// A mount's share (`shorter`) is the whole one: its own and what the
// relation with Mirosław adds (#394), as the server gives it.

import { goldArt } from './art.js';
import { screenPixels } from './crest.js';
import { h, icon } from './dom.js';
import { formatDecimal, formatMinutes, formatNumber } from './format.js';
import { t } from './i18n.js';
import { paintAlone, paintPieces, pictureFrom, sized } from './pixel-scene.js';
import { playSound } from './sound.js';
import { openHorseChoice } from './stable-choice.js';
import { call, state } from './state.js';
import { closeSheet, howItWorks, openSheet, toast, withButton } from './ui.js';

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

const percent = (share) => `${formatDecimal(Math.round(share * 1000) / 10)}%`;

// What the mount gives in the fights of the exploration it set out on
// (`activity.mount`), in the words of the report.
export const rideHelps = ({ name, damage, taken }) => t('{mount}: +{damage} zadawanych i −{taken} otrzymywanych obrażeń.', { mount: name, damage: percent(damage), taken: percent(taken) });

// What a mount gives, each thing in a line of its own: the shorter journey, and
// of one of the kinds of the last horse what it gives in the fights and at work
// (`damage`, `taken`, `work`; stable.js in the engine).
const horseGives = (mount) =>
  h(
    'ul',
    { class: 'horse-gives' },
    h('li', { text: t('Wyprawy krótsze o {percent}', { percent: percent(mount.shorter) }) }),
    mount.damage > 0 && h('li', { text: t('Na eksploracji zadajesz o {damage} więcej obrażeń i otrzymujesz o {taken} mniej.', { damage: percent(mount.damage), taken: percent(mount.taken) }) }),
    mount.work > 0 && h('li', { text: t('Prace w Profesjach, Twoje i Awatarów, krótsze o {percent}.', { percent: percent(mount.work) }) }),
  );

// The Stajnia's mounts on its screen (`stable` of the Osada's view), as tiles
// (the author, 29.12.2026): the three travel horses and, as the last, the place
// of the horse chosen once and for good. A tile has the picture, the name, what
// it gives in a line and the price, or that it is the character's; a tap opens
// the mount's card with the rest and the purchase. Any one above the
// character's can be bought at once (the author, 2.12.2026: „pozwól kupować z
// pominięciem poprzedniego etapu”), for its price less the character's mount
// (`price`, mountPrice in the engine), and the button says what is missing. A
// share is the whole one, with what the relation with the koniuszy adds
// (`relation`, #394) said apart, and „Jak to działa?” says what each standing
// of it adds (`step`). The last place says beforehand that one chooses but
// once, and opens the scene of the choice (stable-choice.js) from its level on;
// after it, it shows the horse chosen. `groom`: the koniuszy, a resident of the
// Osada; `apply` takes the server's answer, as the Osada's other places do.
export function stableCard({ stage, step = 0, mounts, kinds = [], choice = null }, groom, apply) {
  const chosen = kinds.find((kind) => kind.stage === stage) ?? null;
  const [war, all, pack] = kinds;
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
        pack && t('Od {level}. poziomu postaci wybierasz jednego z trzech najlepszych koni. Wybór jest jeden i na zawsze. Każdy z nich skraca wyprawy tak jak Rumak i daje coś jeszcze.', { level: war.level }),
        pack && t('Bojowy: w walkach na eksploracji zadajesz o {damage} więcej obrażeń i otrzymujesz o {taken} mniej.', { damage: percent(war.damage), taken: percent(war.taken) }),
        pack && t('Wszechstronny: w tych walkach zadajesz o {damage} więcej obrażeń i otrzymujesz o {taken} mniej, a prace w Profesjach są krótsze o {work}.', { damage: percent(all.damage), taken: percent(all.taken), work: percent(all.work) }),
        pack && t('Juczny: prace w Profesjach, Twoje i Awatarów, są krótsze o {work}.', { work: percent(pack.work) }),
        pack && t('W walkach koń pomaga tylko Tobie. Towarzysze i echa sprzymierzeńców walczą jak zawsze.'),
      ].filter(Boolean),
    ),
    h(
      'ul',
      { class: 'stable-tiles', vars: { '--mount-px': String(mountPixel(1).px) } },
      // The narrator lights the first of them: the whole list is taller
      // than a phone's screen, and nothing would be lit (27.12.2026).
      mounts.map((mount, index) => mountTile(mount, { stage, guide: index === 0 ? 'stable-mounts' : undefined, apply })),
      choice && (chosen ? mountTile(chosen, { stage, apply }) : lastPlace({ stage, kinds, choice }, groom, apply)),
    ),
  );
}

// How large the mounts' pictures come out where a pixel of theirs should take
// about `size` of the page's: how many of the screen's it takes (`times`), and of
// the page's (`px`). A whole number of the screen's; where that would be much
// more or less, as on a computer set to 150%, it is drawn larger and brought down
// to `size` (`soft`), as sharp.js does with the figures.
export function mountPixel(size, ratio = screenPixels()) {
  const own = ratio * size;
  const times = Math.max(1, Math.round(own));
  return times / own > 0.9 && times / own < 1.17 ? { times, px: times / ratio } : { times: Math.ceil(own), px: size, soft: true };
}
const mountPicture = (id) => pictureFrom(`/art/mounts/${id}.png`);
const asLarge = (canvas, { times, px, soft }) => Object.assign(canvas.style, { width: `${(canvas.width / times) * px}px`, height: `${(canvas.height / times) * px}px`, ...(soft && { imageRendering: 'auto' }) });
function mountDrawn(id, size = 1) {
  // Without a size till it is drawn, or it would push the page wider.
  const canvas = h('canvas', { class: 'mount-art', width: 0, height: 0, 'aria-hidden': 'true' });
  const pixel = mountPixel(size);
  paintAlone(canvas, mountPicture(id), pixel.times).then(
    () => asLarge(canvas, pixel),
    () => {},
  );
  return canvas;
}

// The heads of the horses to choose from, side by side, the first the nearest:
// `step` columns for each, out of the dark (styles.css).
const HEADS = { step: 45, height: 58 };
function headsDrawn(kinds) {
  const canvas = h('canvas', { class: 'mount-art stable-heads', 'aria-hidden': 'true' });
  const pixel = mountPixel(1);
  const { times } = pixel;
  sized(canvas, HEADS.step * kinds.length * times, HEADS.height * times);
  asLarge(canvas, pixel);
  const heads = kinds.map(({ id }, index) => mountPicture(id).then((picture) => [picture, HEADS.step * (index + 1) - picture.naturalWidth, 0]));
  paintPieces(canvas, heads.reverse(), { times });
  return canvas;
}

// A tile: its picture, name and lines, and at its foot the price or a word. One
// `locked` is grey under a padlock and takes no tap, as the game's other squares
// (the author, 29.12.2026: „Powinien on być wyszarzony i zablokowany aż do czasu
// odpowiedniego poziomu”).
function tileOf({ id, art, name, lines, foot, locked = false, look = '', onTap }) {
  const parts = [
    h('span', { class: 'stable-tile-art' }, art, locked && h('span', { class: 'stable-tile-lock' }, icon('lock', { size: 24 }))),
    h('strong', { class: 'stable-tile-name', text: name }),
    h('span', { class: 'stable-tile-gives' }, lines.map((line) => line && h('span', { text: line }))),
    h('span', { class: 'stable-tile-foot' }, foot),
  ];
  const drawn = { class: `stable-tile${look}${locked ? ' stable-tile--locked' : ''}`, 'data-mount': id };
  return locked ? h('div', drawn, parts) : h('button', { type: 'button', ...drawn, 'aria-haspopup': 'dialog', onClick: onTap }, parts);
}

function mountTile(mount, { stage, guide, apply }) {
  const own = mount.stage === stage;
  const past = mount.stage < stage;
  const locked = !own && !past && state.character.level < mount.level;
  const lines = [
    t('Wyprawy krótsze o {percent}', { percent: percent(mount.shorter) }),
    mount.damage > 0 && t('+{damage} obrażeń, −{taken} otrzymywanych', { damage: percent(mount.damage), taken: percent(mount.taken) }),
    mount.work > 0 && t('Prace krótsze o {percent}', { percent: percent(mount.work) }),
  ];
  const foot = own ? h('span', { class: 'chip chip--success', text: t('Twój') }) : past ? t('Masz już lepszego') : locked ? t('Od {level}. poziomu postaci', { level: mount.level }) : [goldArt(16), formatNumber(mount.price)];
  return h(
    'li',
    { 'data-guide': guide },
    tileOf({ id: mount.id, art: mountDrawn(mount.id), name: mount.name, lines, foot, locked, look: own ? ' stable-tile--own' : past ? ' stable-tile--past' : '', onTap: () => openMount(mount, stage, apply) }),
  );
}

// The place of the last horse before the choice: the three heads in the dark of
// the stable, and a tap opens the scene (the author, 29.12.2026: „na kliknięcie
// kafelka typu "Wierzchowiec wyspecjalizowany"”), from its level on.
function lastPlace({ stage, kinds, choice }, groom, apply) {
  const [{ level }] = kinds;
  const { level: own, gold } = state.character;
  const locked = own < level;
  return h(
    'li',
    {},
    tileOf({
      id: 'last',
      art: headsDrawn(kinds),
      name: choice.name,
      lines: [choice.about],
      foot: locked ? t('Od {level}. poziomu postaci', { level }) : t('Zobacz konie'),
      locked,
      look: ' stable-tile--last',
      onTap: () => openHorseChoice({ kinds, choice }, { groom, gold, trade: stage > 0, gives: horseGives, apply }),
    }),
  );
}

// A mount's card in the game's window: what it is and gives, and the purchase.
function openMount(mount, stage, apply) {
  const { level, gold } = state.character;
  const buy = async () => {
    apply(await call('POST', '/api/settlement/stable', { stage: mount.stage }));
    playSound('coin');
    closeSheet();
    // An exploration going on keeps its end; the next one goes quicker.
    const away = state.character.activity?.kind === 'hunt' && !state.character.activity.finished;
    toast(
      `${t('Nowy wierzchowiec: {name}. Wyprawy są krótsze o {percent}.', { name: mount.name, percent: percent(mount.shorter) })}${away ? ` ${t('Działa od następnej wyprawy.')}` : ''}`,
    );
  };
  const low = level < mount.level;
  const short = mount.price - gold;
  const price = { gold: formatNumber(mount.price ?? 0), level: mount.level };
  openSheet(
    h(
      'div',
      { class: 'mount-window' },
      mountDrawn(mount.id, 2),
      h('h2', { class: 'sheet-title horse-title', text: mount.name }),
      h('p', { class: 'muted', text: mount.description ?? t('„{line}”', { line: mount.line }) }),
      horseGives(mount),
      h('p', { class: 'muted', text: t('Godzinna wyprawa trwa z nim {time}.', { time: formatWait(stableWait(60, mount)) }) }),
      mount.relation > 0 && h('p', { class: 'muted', text: t('W tym {percent} za relację z koniuszym.', { percent: percent(mount.relation) }) }),
      mount.stage < stage
        ? h('p', { class: 'muted', text: t('Masz już lepszego.') })
        : mount.stage === stage
          ? h('p', { class: 'muted', text: mount.description ? t('Twój wierzchowiec.') : t('Twój koń, wybrany raz na zawsze.') })
          : [
              h('p', { text: stage > 0 ? t('Cena: {gold} zł, z Twoim wierzchowcem w rozliczeniu. Od {level}. poziomu postaci.', price) : t('Cena: {gold} zł. Od {level}. poziomu postaci.', price) }),
              h('button', {
                type: 'button',
                class: 'button button--system',
                text: low ? t('Od {level}. poziomu postaci', { level: mount.level }) : short > 0 ? t('Brakuje Ci {gold} zł', { gold: formatNumber(short) }) : t('Kup za {gold} zł', { gold: price.gold }),
                disabled: low || short > 0,
                onClick: (event) => withButton(event.currentTarget, buy),
              }),
            ],
    ),
  );
}
