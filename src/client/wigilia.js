// Wigilia: the gift from Mikołaj (the author, 11.12.2026: „animację
// superową, taką naprawdę efektowną z Mikołajem który wchodzi przez komin do
// domu […] i każdy gracz dostaje wtedy 100 Punktów Systemu, 100 Punktów
// Czasu i złoto jak za 8h wypraw, a do tego jeszcze coś w grze” and „Może
// być to nawet jakieś .mp4 ładnie wyświetlone jak się gdzieś wejdzie”; the
// film accepted as 1680). From 24 December 16:00 to 25 December 3:00 the
// window opens by itself at the first visit, after the series of days' and
// the Szczodre Gody calendar's windows: the film of Mikołaj coming down the
// chimney, with its sound where the browser lets it play („Włącz dźwięk”
// where not) and „Pomiń”; at its end, on its closed curtain (beside it on a
// computer), the gift and „Odbierz prezent”. Closed before the gift is
// taken, it comes back at the next visit, and a tab on the left edge, a
// gift glowing in gold, opens it at a tap.

import { goldArt, timePointsArt } from './art.js';
import { streakSettled } from './daily-streak.js';
import { h, icon } from './dom.js';
import { filmPlayer } from './film.js';
import { formatNumber } from './format.js';
import { fxWigiliaGift } from './game-fx.js';
import { SYSTEM_POINTS_ICON } from './icons.js';
import { duckMusic } from './music.js';
import { narratorIdle } from './narrator.js';
import { effectsVolume, volumeGain } from './sound.js';
import { call, state } from './state.js';
import { afterSheet, closeSheet, openSheet, withButton } from './ui.js';
import { winterSettled } from './winter-calendar.js';

const ART = 32;
const rules = () => state.content.winter.wigilia;
const words = () => rules().texts;

// A line of the gift: its picture, what it is and, under it, of what kind.
const giftLine = (art, name, kind = null) =>
  h('li', { class: 'wigilia-gift-line' }, h('span', { class: 'wigilia-gift-art' }, art), h('span', { class: 'wigilia-gift-text' }, h('strong', { text: name }), kind && h('span', { class: 'wigilia-gift-kind', text: kind })));

// The gift's lines: the sleigh for the camp, the room by the hearth for the
// portrait, the snowman familiar (its frames playing as on the portrait),
// then the Punkty Systemu, the Punkty Czasu and the gold.
function giftLines(view) {
  const cosmetic = (item) =>
    item.kind === 'pet' && item.portrait
      ? giftLine(h('span', { class: 'wigilia-pet', vars: { '--sheet': `url("/${item.portrait}")` } }), item.name)
      : giftLine(h('img', { class: 'wigilia-bg', src: `/art/cosmetics/${item.art}.png`, alt: '', width: 24, height: ART, decoding: 'async' }), item.name, words().background);
  return [
    view.decoration && giftLine(h('img', { class: 'wigilia-decor', src: `/art/winter/${view.decoration.art}.png`, alt: '', width: ART, height: ART, decoding: 'async' }), view.decoration.name, words().decoration),
    ...view.cosmetics.map(cosmetic),
    view.systemPoints > 0 && giftLine(icon(SYSTEM_POINTS_ICON, { size: 24 }), formatNumber(view.systemPoints), words().systemPoints),
    view.timePoints > 0 && giftLine(timePointsArt(24), formatNumber(view.timePoints), words().timePoints),
    view.gold > 0 && giftLine(goldArt(24), formatNumber(view.gold), words().gold),
  ];
}

// The gift under the film: what Mikołaj left and „Odbierz prezent”, or,
// once taken, the wishes and „Zamknij”; „Obejrzyj jeszcze raz” plays the
// film again.
function giftPart(view, again) {
  return [
    h('p', { class: 'wigilia-lead', text: view.taken ? words().taken : words().lead }),
    h('ul', { class: 'wigilia-gifts' }, giftLines(view)),
    view.taken
      ? h('button', { type: 'button', class: 'button button--world', text: words().close, onClick: closeSheet })
      : h('button', { type: 'button', class: 'button button--system wigilia-take', text: words().take, onClick: (event) => withButton(event.currentTarget, take) }),
    h('button', { type: 'button', class: 'quiet-button wigilia-again', onClick: again }, icon('play', { size: 16 }), words().again),
  ];
}

// The window: the film, its sound and „Pomiń”, and the gift once the film
// ends or is skipped. The film starts with its sound where the effects'
// volume is up and the browser lets it play, else silent; while its sound
// plays, the game's music steps back (duckMusic), as for the narrator. The
// gift comes also where the film cannot play (film.js).
let shown = null;
function openWigilia(view) {
  const film = h('video', { class: 'wigilia-film', poster: rules().poster, preload: 'auto', playsinline: true, 'aria-label': words().film });
  const gift = h('div', { class: 'wigilia-gift', hidden: true });
  const soundButton = h('button', { type: 'button', class: 'wigilia-control wigilia-sound' });
  const skipButton = h('button', { type: 'button', class: 'wigilia-control wigilia-skip' }, icon('skip', { size: 18 }), h('span', { text: words().skip }));
  const hearing = () => !film.muted && !film.paused && !film.ended;
  const sound = () => {
    soundButton.replaceChildren(icon(film.muted ? 'sound' : 'sound-off', { size: 18 }), h('span', { text: film.muted ? words().sound : words().soundOff }));
    duckMusic(hearing());
  };
  const showGift = () => {
    gift.hidden = false;
    skipButton.hidden = true;
    root.classList.remove('wigilia--still');
    root.classList.add('wigilia--gift');
    duckMusic(false);
  };
  const player = filmPlayer(film, {
    src: rules().film,
    seconds: rules().filmSeconds,
    onStill: () => root.classList.add('wigilia--still'),
    onEnd: showGift,
    onChange: sound,
  });
  const play = () => {
    gift.hidden = true;
    skipButton.hidden = false;
    root.classList.remove('wigilia--gift', 'wigilia--still');
    const loud = effectsVolume() > 0;
    if (loud) film.volume = volumeGain(effectsVolume());
    player.start(loud);
    sound();
  };
  soundButton.addEventListener('click', () => {
    root.classList.remove('wigilia--still');
    if (film.muted) film.volume = volumeGain(Math.max(effectsVolume(), 40));
    player.sound(film.muted);
  });
  // The film's last picture, its curtain closed, stands under the gift as
  // a picture of its own (the stage's background, styles.css): no seeking
  // to the film's end, which waits for its whole file.
  skipButton.addEventListener('click', () => {
    player.stop();
    showGift();
  });
  const back = () => document.hidden || player.back();
  document.addEventListener('visibilitychange', back);
  const root = h(
    'div',
    { class: 'wigilia' },
    h('header', { class: 'wigilia-head' }, h('p', { class: 'wigilia-label' }, icon('snowflake', { size: 14 }), h('span', { text: words().label })), h('h2', { class: 'sheet-title wigilia-title', text: words().title })),
    h('div', { class: 'wigilia-stage', vars: { '--curtain': `url("${rules().curtain}")`, '--poster': `url("${rules().poster}")` } }, film, h('span', { class: 'wigilia-snow', 'aria-hidden': 'true' })),
    gift,
    h('span', { class: 'wigilia-ornament', 'aria-hidden': 'true' }, icon('snowflake', { size: 112 })),
    h('div', { class: 'wigilia-controls' }, soundButton, skipButton),
  );
  const fill = (next) => gift.replaceChildren(...giftPart(next, play));
  fill(view);
  const dialog = openSheet(root);
  dialog.classList.add('sheet--wigilia');
  shown = { fill, showGift };
  afterSheet(() => {
    document.removeEventListener('visibilitychange', back);
    player.stop();
    duckMusic(false);
    dialog.classList.remove('sheet--wigilia');
    shown = null;
  });
  play();
}

// The tab on the left edge, under the calendar's: a gift glowing in gold
// while Mikołaj's gift waits; hidden otherwise.
let tab = null;
function showTab() {
  if (!tab) return;
  tab.hidden = !gift || gift.taken;
  if (!tab.hidden) tab.setAttribute('aria-label', words().tab);
}

export function mountWigiliaTab(view) {
  if (tab) return;
  const edge = view.querySelector('.edge-tabs--left');
  if (!edge) return;
  tab = h('button', { type: 'button', class: 'streak-tab streak-tab--waiting wigilia-tab', hidden: true, onClick: (event) => withButton(event.currentTarget, openFromTab) }, icon('gift', { size: 16 }));
  edge.append(tab);
}

// The gift taken: the window's gift anew, its lines lit (GAME_FX), the
// character as the server gives it back.
async function take() {
  const data = await call('POST', '/api/wigilia');
  gift = data.wigilia;
  showTab();
  if (gift && shown) {
    shown.fill(gift);
    shown.showGift();
    fxWigiliaGift();
  } else closeSheet();
}

// The window from the tab, with the gift as it stands now.
async function openFromTab() {
  const data = await call('GET', '/api/wigilia');
  gift = data.wigilia;
  offered = true;
  showTab();
  if (gift) openWigilia(gift);
}

// The window offered by itself, once a visit, while the gift waits: asked
// for once, and opened at the first moment with nothing else on the
// screen, once the series of days and the calendar have had their turn.
// Called every second (app.js).
let asked = false;
let offered = false;
let gift = null;
let retryAt = 0;
// Each character its own gift: another character played, asked anew.
let owner = null;
export function offerWigilia() {
  if (!state.character || !state.content?.winter?.wigilia) return;
  if (state.character.name !== owner) {
    owner = state.character.name;
    asked = false;
    offered = false;
    gift = null;
    retryAt = 0;
    showTab();
  }
  if (offered) return;
  if (!asked) {
    if (Date.now() < retryAt) return;
    asked = true;
    call('GET', '/api/wigilia')
      .then((data) => {
        gift = data.wigilia;
        showTab();
      })
      .catch(() => {
        asked = false;
        retryAt = Date.now() + 60000;
      });
    return;
  }
  if (!gift || gift.taken || !streakSettled() || !winterSettled()) return;
  if (document.querySelector('dialog[open]') || !document.querySelector('#toast')?.hidden) return;
  // Nor over a pointer of the narrator's, as the days in a row's.
  if (state.character.tutorial !== null && !narratorIdle()) return;
  offered = true;
  openWigilia(gift);
}
