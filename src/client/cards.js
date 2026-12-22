// Talia Systemu, the Salon Gier's third tab "Karty" (src/server/cards.js,
// src/engine/cards.js; DECISIONS.md, "Talia Systemu: gra karciana w Salonie
// Gier", 871–877), where the game has it on. Before a match: Szczęsny's
// table on the Salon's picture with the day's staked matches, his starter
// deck to take, the player's deck with "Ułóż talię", the hero's card, his
// five tiers with their stakes and rewards, and the rules under "Jak to
// działa?". The deck is built from the collection, twelve cards. A match is
// the table: Szczęsny's three lines over the player's, the reserve under
// them, the hero's skill and "Walcz". A tap on a reserve's card and then on
// an empty line lays it there (a tap on a card laid this turn takes it
// back); every blow of the round shows on its target before "Walcz", as the
// server counts it (the engine's roundHits), so the player sees what the
// round will do; the rival's cards laid this round are marked new. After
// "Walcz" the round's account, and at the end what the match gave. Once a
// match, before the first turn, "Przelosuj rezerwę" under the reserve draws
// it anew (the author, 19.11.2026).
//
// The cards are the creatures' sprites of the Bestiariusz in frames of their
// rarity's colour, with Atak, Życie, the type's icon and the level. Every
// turn is one request; the page keeps the turn being laid until "Walcz". The
// words of the data come with the server's view (data/cards.json), the rest
// is the page's (t()).
//
// The table moves (cards-fx.js, the author's pick 895 C „Widowiskowe”): a
// card laid flies to its line, the round plays blow by blow before the table
// is drawn anew, Szczęsny's cards and the reserve's are dealt, and the end
// and the cards won come in. With the game's animations off ("Animacje",
// motion.js) every change shows at once.
//
// The saved decks (938): up to five, in numbered slots over the deck in the
// tab, each a small pile with its strength; a tap on one plays it from now
// on, a tap on an empty slot lays a deck there in the builder
// (deck-slots.js). At a resident's table they stand over its buttons once
// there are two.
//
// The residents of the Osada play at their own places (904 B, mock-ups
// 910.1 and 910.2): mounted with `resident`, the same panel is that
// resident's table under its bust ("Karty z Jagną"): the day's staked
// matches, its deck's style and place among Szczęsny's tiers, its first
// cards, the stake and what a win gives, "Zagraj o … zł" and "Trening",
// and its match on the same table as Szczęsny's. A match is played at its
// own table: elsewhere the panel says where it waits.

import { areaArtUrl, formShown, monsterSprite, placeArt, portraitSprite, residentBust } from './art.js';
import { effectBlow, effectHint, effectMarks, effectsSection, rivalEffectLine, roundEffects } from './card-effects.js';
import { bulkSheet, repeated } from './bulk.js';
import { liveMatch, mountDuel, onLiveMatch } from './card-duel.js';
import { createCardsFx, fxDroppedCards } from './cards-fx.js';
import { motionOn } from './motion.js';
import { openPack } from './pack-fx.js';
import { deckSlotsRow, deckTitle, nameDeckSheet } from './deck-slots.js';
import { h, icon } from './dom.js';
import { countOf, formatDecimal, formatNumber } from './format.js';
import { t } from './i18n.js';
import { playSound } from './sound.js';
import { call, serverNow, state } from './state.js';
import { desktopLayout } from './layout-mode.js';
import { afterSheet, closeSheet, confirmAction, howItWorks, openSheet, systemPanel, toast, withButton } from './ui.js';
import { squareDoors } from './square-doors.js';

const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'];

// A card's name on its face, with the letters of its longest piece a line
// cannot break (between spaces, or after a hyphen), for the size of its
// letters: that piece whole on the card (styles.css, .tcard-name).
function cardName(name) {
  const pieces = String(name).replace(/-/g, '- ').split(/\s+/);
  const chars = Math.max(1, ...pieces.map((piece) => [...piece].length));
  return h('span', { class: 'tcard-name', vars: { '--name-chars': String(chars) }, text: name });
}

// A card's type as its badge shows it: the data's (`types`), or the card's
// own name and icon.
const typeInfo = (card, types) => types.find((type) => type.id === card.type) ?? (card.typeIcon ? { id: card.type, name: card.typeName, icon: card.typeIcon } : null);

// A card type's badge: its colour, icon and name.
const typeBadge = (id, size, type) => h('span', { class: `tcard-type tcard-type--${id}`, title: type?.name, 'aria-label': type?.name }, icon(type?.icon ?? 'unknown', { size }));

// A card's face: its rarity's frame, the creature's sprite, its name, Atak,
// Życie (with its bar once hurt), type and level. `marks` adds the blow it
// will take (−N), "nowa" and the choices of the turn. `types`: the data's
// types, for a card without its own type's name and icon (cardView in the
// engine gives them). Every card of the game is shown through it: the
// Salon's tab, the report's cards and the Encyklopedia's "Karty".
export function cardFace(card, { compact = false, marks = {}, onClick = null, label = null, types = [] } = {}) {
  if (card.effect) return effectFace(card, { compact, marks, onClick, label });
  const type = typeInfo(card, types);
  const hurt = card.max && card.life < card.max;
  const body = [
    h('span', { class: 'tcard-top' }, typeBadge(card.type, compact ? 12 : 14, type), h('span', { class: 'tcard-level', title: t('Poziom karty'), text: String(card.level) })),
    h('span', { class: 'tcard-art' }, monsterSprite(card.id) ?? icon('beast', { size: 32 })),
    cardName(card.name),
    h(
      'span',
      { class: 'tcard-stats' },
      h('span', { class: 'tcard-attack', title: t('Atak') }, icon('sword', { size: 12 }), formatNumber(card.attack)),
      h('span', { class: 'tcard-life', title: t('Życie') }, icon('heart', { size: 12 }), formatNumber(card.life)),
    ),
    hurt && h('span', { class: 'tcard-bar' }, h('span', { class: 'tcard-bar-fill', vars: { '--share': `${Math.max(0, card.life / card.max) * 100}%` } })),
    marks.blow > 0 && h('span', { class: `tcard-blow${marks.blow >= card.life ? ' tcard-blow--down' : ''}${marks.advantage ? ' tcard-blow--strong' : ''}`, text: `−${formatNumber(marks.blow)}` }),
    marks.fresh && h('span', { class: 'tcard-chip', text: t('nowa') }),
    marks.skill && h('span', { class: 'tcard-chip tcard-chip--skill', text: marks.skill }),
    marks.chosen && h('span', { class: 'tcard-check' }, icon('check', { size: 14 })),
    card.shifted && h('span', { class: 'tcard-chip tcard-chip--shift', text: t('przemiana') }),
  ];
  const className = [
    'tcard',
    `tcard--${card.rarity}`,
    compact && 'tcard--compact',
    marks.picked && 'tcard--picked',
    marks.target && 'tcard--target',
    marks.chosen && 'tcard--chosen',
    marks.blow >= card.life && 'tcard--falling',
    marks.dim && 'tcard--dim',
  ]
    .filter(Boolean)
    .join(' ');
  const ariaLabel =
    label ??
    t('{name}, {type}, poziom {level}: Atak {attack}, Życie {life}', { name: card.name, type: type?.name ?? '', level: card.level, attack: card.attack, life: card.life });
  // The place of the creature's first home behind it (885 C, 12.11.2026).
  const scene = card.area ? areaArtUrl(card.area) : null;
  const vars = { '--rarity': card.color, ...(scene && { '--scene': scene }) };
  return onClick
    ? h('button', { type: 'button', class: className, vars, 'aria-label': ariaLabel, onClick }, body)
    : h('span', { class: className, vars, role: 'img', 'aria-label': ariaLabel }, body);
}

// A card's face at another level (`level`, kept from 1 to the top): its Atak
// and Życie there, or what an effect card does there, from the levels its
// view brings (`levels`, src/server/card-goods.js), as the Skrzynia Konta
// shows the level a move would give.
export function cardAtLevel(card, level) {
  const levels = card.levels ?? [];
  const at = Math.max(1, Math.min(levels.length || level, level));
  return { ...card, level: at, ...(levels[at - 1] ?? {}) };
}

// A card's small picture in a line of goods (the Skrzynia Konta, the
// Targowisko, the Wymiana; DECISIONS.md, "Karty Talii: Skrzynia Konta,
// Targowisko i Wymiana"): the frame of its rarity around the creature on
// the place of its first home, or an effect card's picture on the effects'
// background, without its numbers, which its face (cardFace) shows.
export function cardThumb(card) {
  const scene = card.effect ? "url('/art/cards/effects/scene.png')" : card.area ? areaArtUrl(card.area) : null;
  const art = card.effect
    ? h('img', { class: 'sprite', src: `/art/cards/effects/${card.id}.png`, alt: '', decoding: 'async', draggable: 'false' })
    : (monsterSprite(card.id) ?? icon('beast', { size: 18 }));
  art.classList.add('card-thumb-art');
  return h('span', { class: `card-thumb tcard--${card.rarity}`, vars: { '--rarity': card.color, ...(scene && { '--scene': scene }) }, 'aria-hidden': 'true' }, art);
}

// An effect card's face (976–979, mock-up 979.1): the frame of its rarity,
// its picture on the effects' background (styles.css, .tcard--effect), its
// name and, in place of Atak and Życie, what it does at its level ("+40%
// ciosu"); a star in place of the type, the level in its corner. `marks`
// as a creature card's, and `played`: the chip of an effect card played in
// the match.
export function effectFace(card, { compact = false, marks = {}, onClick = null, label = null } = {}) {
  const body = [
    h(
      'span',
      { class: 'tcard-top' },
      h('span', { class: 'tcard-type tcard-type--effect', title: t('Karta efektu') }, icon('star', { size: compact ? 12 : 14 })),
      h('span', { class: 'tcard-level', title: t('Poziom karty'), text: String(card.level) }),
    ),
    h('span', { class: 'tcard-art' }, h('img', { class: 'sprite', src: `/art/cards/effects/${card.id}.png`, alt: '', decoding: 'async', draggable: 'false' })),
    cardName(card.name),
    h('span', { class: 'tcard-stats tcard-stats--effect' }, h('span', { class: 'tcard-effect-line', text: card.short })),
    marks.fresh && h('span', { class: 'tcard-chip', text: t('nowa') }),
    marks.played && h('span', { class: 'tcard-chip tcard-chip--played', text: marks.played }),
    marks.chosen && h('span', { class: 'tcard-check' }, icon('check', { size: 14 })),
  ];
  const className = ['tcard', 'tcard--effect', `tcard--${card.rarity}`, compact && 'tcard--compact', marks.picked && 'tcard--picked', marks.chosen && 'tcard--chosen', marks.dim && 'tcard--dim']
    .filter(Boolean)
    .join(' ');
  const ariaLabel = label ?? t('{name}, karta efektu, poziom {level}: {text}', { name: card.name, level: card.level, text: card.text });
  const vars = { '--rarity': card.color };
  return onClick
    ? h('button', { type: 'button', class: className, vars, 'aria-label': ariaLabel, onClick }, body)
    : h('span', { class: className, vars, role: 'img', 'aria-label': ariaLabel }, body);
}

// "Przelosuj rezerwę" under the reserve while the player may draw it anew
// (the match's `me.redraw`: once a match, before its first move; the
// author, 19.11.2026), with the die of the game's other draws ("Losuj
// innych" in the Arena) and the rule in a line beside it. `texts`: the
// data's (cards.json texts.redraw); `onRedraw`: the request. Szczęsny's, a
// resident's, the Arena's and the live tables alike.
export function redrawRow(texts, onRedraw) {
  return h(
    'div',
    { class: 'cards-redraw' },
    h(
      'button',
      { type: 'button', class: 'button button--world button--small pvp-arena-reroll-button', 'data-guide': 'cards-redraw', onClick: (event) => withButton(event.currentTarget, onRedraw) },
      icon('dice', { size: 16 }),
      h('span', { text: texts.button }),
    ),
    h('p', { class: 'muted cards-redraw-note', text: texts.note }),
  );
}

// The end of a match the game played (1490 A, „Szybka partia” and
// „Dokończ szybko”: „Wynik pokazuje stół po partii i przebieg rund”): the
// table after it, the rival's lines over the player's, and the rounds'
// course folded, each round's cards beaten on both sides and the skills
// and effect cards played in it. Null for a match played by hand. `end`:
// the server's end with its `course`; `played`: its last board
// (matchView); `types`: the data's types. Szczęsny's, a resident's and the
// Arena's tables alike.
export function quickEnd(end, played, types) {
  if (!end?.course || !played) return null;
  const row = (lines) =>
    h(
      'div',
      { class: 'tcard-grid cards-end-lines' },
      lines.map((card) => (card ? cardFace(card, { compact: true, types }) : h('span', { class: 'tcard-slot' }, h('span', { text: t('Puste') })))),
    );
  const said = (round) =>
    [
      round.beaten.foe.length > 0 && t('Rywal traci: {names}.', { names: round.beaten.foe.join(', ') }),
      round.beaten.me.length > 0 && t('Tracisz: {names}.', { names: round.beaten.me.join(', ') }),
      round.beaten.foe.length + round.beaten.me.length === 0 && t('Bez zbitych kart.'),
      round.skill && t('Twoja umiejętność bohatera: {name}.', { name: round.skill }),
      round.rivalSkill && t('Umiejętność bohatera rywala: {name}.', { name: round.rivalSkill }),
      round.effect && t('Twoja karta efektu: {name}.', { name: round.effect }),
      round.rivalEffect && t('Karta efektu rywala: {name}.', { name: round.rivalEffect }),
    ]
      .filter(Boolean)
      .join(' ');
  return [
    h(
      'div',
      { class: 'cards-end-table' },
      h('p', { class: 'cards-end-heading', text: t('Stół po partii') }),
      h('p', { class: 'muted cards-end-side', text: t('Rywal') }),
      row(played.foe.lines),
      h('p', { class: 'muted cards-end-side', text: t('Ty') }),
      row(played.me.lines),
    ),
    h(
      'details',
      { class: 'how-more cards-account cards-course' },
      h('summary', { class: 'how-toggle', text: t('Przebieg partii ({rounds})', { rounds: countOf(end.course.length, 'runda', 'rundy', 'rund') }) }),
      h(
        'ol',
        { class: 'cards-course-list' },
        end.course.map((round) => h('li', {}, h('strong', { text: t('Runda {round}', { round: round.round }) }), ' ', said(round))),
      ),
    ),
  ];
}

// Szczęsny's words after a match, or a resident's, one of the data's.
const oneOf = (lines) => lines[Math.floor(Math.random() * lines.length)];

// `resident`: the resident whose table this is (904 B), at its place in the
// Osada; none for Szczęsny's tab in the Salon Gier.
// The orders of the deck builder's collection (the author, 16.11.2026:
// „dodaj też opcje sortowania kart przy układaniu talii”), in the look of
// the bag's "Sortuj:" (screens/character.js), the choice kept on the
// device.
const DECK_SORT_KEY = 'insight-deck-sort';
const DECK_SORTS = [
  { id: 'type', label: 'Typ' },
  { id: 'rarity', label: 'Rzadkość' },
  { id: 'level', label: 'Poziom' },
  { id: 'attack', label: 'Atak' },
  { id: 'life', label: 'Życie' },
  { id: 'name', label: 'Nazwa' },
];
function keptDeckSort() {
  try {
    const kept = localStorage.getItem(DECK_SORT_KEY);
    return DECK_SORTS.some((one) => one.id === kept) ? kept : 'type';
  } catch {
    return 'type';
  }
}

// The Karty's board in the Salon Gier and its pages (#354): Szczęsny's
// tiers and the matches, the packs, and the deck.
const CARDS = '#/osada/casino/cards';
const PLAY = `${CARDS}/play`;
const PACKS = `${CARDS}/packs`;
const DECK = `${CARDS}/deck`;

// `page`: the Karty's page in the Salon (#354), the board or one of play,
// packs and deck (go changes it); `open(event, hash)` opens one of them a
// view deeper from a tapped link, `push(hash)` without a tap (casino.js). A
// resident's table (`resident`) has no pages.
export function mountCards(holder, { onLayout = () => {}, resident = null, page: firstPage = 'board', open = null, push = null } = {}) {
  let page = firstPage;
  let view = null;
  let failure = null;
  let gone = false;
  let timer = null;
  // The deck builder open, with the cards chosen and the type shown.
  let building = false;
  // The saved deck's slot the builder lays (938).
  let buildingSlot = 1;
  let chosen = new Set();
  // The effect cards chosen for the deck being laid (976, 977).
  let chosenEffects = new Set();
  let shown = 'all';
  // The collection's order in the builder (DECK_SORTS).
  let deckSort = keptDeckSort();
  // The turn being laid: its round, the player's lines, the hero's skill,
  // and the reserve's card picked to lay.
  let plan = null;
  let picked = null;
  // The hero's skill being set: its step and what is chosen so far.
  let aiming = null;
  // An effect card picked, waiting for its target (979.4): its key and
  // whose card it asks for ('own' or 'rival').
  let effectAim = null;
  // A match just ended, shown until "Dalej".
  let ended = null;
  // The pack just bought at Szczęsny's (902 C) or found and opened: its
  // cards on the table until „Dalej” ({ cards, found }).
  let opened = null;
  // Whether the table took the whole tab last time (onLayout).
  let wasPlaying = false;
  // The table's motion (cards-fx.js), with the game's animations on, and a
  // redraw asked for while it plays.
  const fx = createCardsFx(holder);
  let deferred = false;

  // A live match with another player (901 B, card-duel.js) takes the page
  // „Rozegraj partie” while it runs, and the Karty's other pages show the
  // way there; once its end is seen, Szczęsny's tiers come back. Only the
  // Salon's table has it: a resident's table in the Osada (904 B) never
  // shows a live match.
  const duel = resident
    ? { on: () => false, visit: () => {}, unmount: () => {} }
    : mountDuel(holder, {
        cardFace,
        redrawRow,
        atTable: () => page === 'play',
        onLayout: () => {
          onLayout();
          if (!gone && view && page !== 'play') render();
        },
        onEnd: () => load(),
      });
  // A link to another page of the Karty's: a view deeper where the Salon
  // gave the way (casino.js), as a plain link elsewhere.
  const pageLink = (text, hash, className = 'button button--world') =>
    h('a', { class: className, href: hash, text, ...(open && { onClick: (event) => open(event, hash) }) });
  // A live match begun or ended: the buttons that wait for it change.
  const unwatch = onLiveMatch(() => {
    if (!gone && view) render();
  });
  // Whether a match is this table's: a resident's at its own, Szczęsny's in
  // the Salon. Another table's waits there.
  const own = (match) => Boolean(match) && (resident ? match.resident === resident : !match.resident);
  const playing = () => duel.on() || (own(view?.match) && !building);
  // A resident's table as the view brings it (the residents' tables, 904 B).
  const tableOf = (id) => view?.residents?.find((one) => one.id === id) ?? null;
  // Who sits across a match or its end: Szczęsny with his tier, or a
  // resident with its deck; the bust's id, the name and the line under it.
  function whoOf(match) {
    const table = match?.resident ? tableOf(match.resident) : null;
    if (table) return { id: table.id, name: table.name, line: table.deck, of: table.of };
    return { id: 'gamehost', name: t('Szczęsny'), line: view?.tiers?.find((one) => one.number === match?.tier)?.name ?? null, of: null };
  }
  // Who gives a match's card and why (904 B): Szczęsny for a tier's first
  // win, a resident for its first staked win or its chance at a later one.
  function rewardOf(end) {
    const who = whoOf(end);
    if (!end.resident) return t('Za pierwsze pokonanie stopnia Szczęsny daje Ci kartę:');
    return end.first ? t('Za pierwszą wygraną o stawkę {name} daje Ci kartę:', { name: who.name }) : t('{name} daje Ci też kartę ze swojej talii:', { name: who.name });
  }
  // The rival's words after a match: a resident's own, or Szczęsny's.
  function wordsFor(end) {
    const key = { won: 'win', lost: 'loss', drawn: 'draw' }[end.result];
    const lines = end.resident ? tableOf(end.resident)?.texts[key] : view.texts[key];
    return lines?.length ? oneOf(lines) : null;
  }

  // The tab brought up under the top bar, which stays over the page
  // (styles.css, .topbar), once the screen has laid itself out anew.
  const showTab = () =>
    requestAnimationFrame(() => {
      const bar = document.querySelector('.topbar')?.getBoundingClientRect().bottom ?? 0;
      const top = holder.getBoundingClientRect().top - Math.max(0, bar) - 8;
      if (Math.abs(top) > 4) window.scrollBy({ top });
    });

  function take(answer) {
    view = answer.cards;
    if (answer.character) state.character = answer.character;
    if (!view.match || plan?.round !== view.match.round) {
      plan = null;
      picked = null;
      aiming = null;
      effectAim = null;
    }
  }

  async function load() {
    try {
      take(await call('GET', '/api/cards'));
      failure = null;
    } catch (error) {
      if (view) {
        clearTimeout(timer);
        timer = setTimeout(load, 30000);
        return;
      }
      failure = error;
    }
    if (!gone) render();
  }

  // An action's answer: the tab after it.
  const apply = (answer) => {
    take(answer);
    if (!gone) render();
  };

  // An action refused because the tab changed meanwhile (a turn played or a
  // match ended in another tab or on another device, a match begun at
  // another table, the pack or the starter deck taken: 409): its message
  // shows, and the tab comes again as it is now, as the Arena's Karty do
  // (card-arena.js). The table asks for nothing by itself, so else it would
  // keep sending the round it shows and keep being refused.
  const orAgain = async (action) => {
    try {
      await action();
    } catch (error) {
      if (error.status === 409 && !gone) load();
      throw error;
    }
  };

  // „Szybka partia” (1490 A): a match begun at a table and played to its end
  // by the game at once (/api/cards/quick), its end over the tab with the
  // table after it and its rounds' course (quickEnd); with `body` none, the
  // running match finished so („Dokończ szybko”). Should the game's play
  // fail after the match began, the tab comes anew with the match on its
  // table, where „Dokończ szybko” waits.
  async function quickMatch(body = null) {
    if (body) await call('POST', '/api/cards/match', body);
    let answer;
    try {
      answer = await call('POST', '/api/cards/quick');
    } catch (error) {
      if (body && !gone) load();
      throw error;
    }
    ended = { ...answer.end, words: wordsFor(answer.end), played: answer.played };
    playSound(answer.end.result === 'won' ? 'chest' : 'tick');
    plan = null;
    apply(answer);
    showTab();
  }

  // „Rozegraj pozostałe partie” (#338): the day's staked matches left at a
  // table (`body`: Szczęsny's tier or a resident's), one after another as
  // so many „Szybko o … zł” taps would play them, while the gold for the
  // stake (`stake`) lasts; one sheet sums them up: each match's result and
  // gold, the cards it brought, and the gold of them all. A refusal ends
  // them with those played before it, and the tab comes anew (with a match
  // begun and not played out on its table, where „Dokończ szybko” waits).
  async function playRest(body, stake) {
    let short = false;
    let answer = null;
    const { done, error } = await repeated(view.staked.limit - view.staked.today, async () => {
      if (view.staked.today >= view.staked.limit) return null;
      if (state.character.gold < stake) {
        short = true;
        return null;
      }
      await call('POST', '/api/cards/match', { ...body, staked: true });
      answer = await call('POST', '/api/cards/quick');
      take(answer);
      return answer.end;
    });
    ended = null;
    plan = null;
    if (answer && !gone) render();
    if (error && !gone) load();
    if (done.length === 0) {
      if (error) throw error;
      return;
    }
    playSound(done.some((end) => end.result === 'won') ? 'chest' : 'tick');
    const badges = { won: { text: t('Wygrana'), kind: 'win' }, lost: { text: t('Przegrana'), kind: 'loss' }, drawn: { text: t('Remis'), kind: 'draw' } };
    const plus = (gold) => t('+{gold} zł', { gold: formatNumber(gold) });
    const paid = (end) =>
      [
        end.result === 'won' && `${t('Za wygraną zgarniasz')} ${plus(end.gold)}`,
        end.result === 'drawn' && `${t('Stawka wraca')} ${plus(end.gold)}`,
        end.result === 'lost' && `${t('Stawka przepada')} ${t('−{gold} zł', { gold: formatNumber(end.stake) })}`,
        end.daily > 0 && `${t('Nagroda dnia')} ${plus(end.daily)}`,
      ]
        .filter(Boolean)
        .join(' · ');
    const brought = (end) =>
      [
        end.card && t('Nowa karta: {name}.', { name: end.card.name }),
        end.effectCard && t('Nowa karta efektu: {name}.', { name: end.effectCard.name }),
        end.cardGold > 0 && t('Zamiast karty: {gold}.', { gold: plus(end.cardGold) }),
      ]
        .filter(Boolean)
        .join(' ');
    const net = done.reduce((sum, end) => sum + end.gold + end.daily + (end.cardGold ?? 0) - end.stake, 0);
    // The cards the matches brought (#379, the author, 16.12.2026: „Przy
    // stoczeniu pozostałych walk kartami z mieszkańcami Osady/ze Szczęsnym
    // niech pokazuje się okienko z informacją jeśli dropnęło jakąś kartę
    // nam”): a window of their own before the summary, each card as one
    // match's end shows it, with the match it came from. „Dalej” brings the
    // summary, and so does the window closed any other way.
    const drops = done.flatMap((end, index) => [
      end.card && { index, card: end.card, text: rewardOf(end) },
      end.effectCard && { index, card: end.effectCard, text: filled(view.effects?.texts.firstWin, { card: end.effectCard.name }) },
    ]).filter(Boolean);
    // The summary: each match's result and gold, the cards it brought, and
    // the gold of them all (#338), once.
    let summed = false;
    const summary = () => {
      if (summed) return;
      summed = true;
      bulkSheet({
        title: t('Partie o stawkę'),
        rows: done.map((end, index) => ({
          badge: badges[end.result],
          title: t('Partia {number} z {count}', { number: index + 1, count: done.length }),
          text: paid(end),
          sub: brought(end) || null,
        })),
        total: t('Razem: {gold}.', { gold: net < 0 ? t('−{gold} zł', { gold: formatNumber(-net) }) : plus(net) }),
        notes: [
          short && t('Zabrakło złota na stawkę kolejnej partii.'),
          view.staked.today >= view.staked.limit && t('Na dziś to już wszystkie partie o stawkę. Trening jest bez limitu.'),
        ],
        error,
      });
    };
    if (drops.length === 0) {
      summary();
      return;
    }
    openSheet(
      h('h2', { class: 'sheet-title', text: drops.length > 1 ? t('Nowe karty!') : t('Nowa karta!') }),
      h(
        'div',
        { class: 'cards-drops' },
        drops.map(({ index, card, text }) =>
          h(
            'div',
            { class: 'cards-reward' },
            h('p', { class: 'muted', text: t('Partia {number} z {count}', { number: index + 1, count: done.length }) }),
            h('p', { class: 'cards-reward-text', text }),
            face(card),
          ),
        ),
      ),
      h('div', { class: 'sheet-actions' }, h('button', { type: 'button', class: 'button button--system', text: t('Dalej'), onClick: summary })),
    );
    afterSheet(summary);
  }

  // „Rozegraj pozostałe partie ({count})” under a table's „Szybko o … zł”
  // (#338), while two staked matches or more are left today: its own row,
  // as wide as the two above it.
  function restRow(body, stake, shut) {
    const left = view.staked.limit - view.staked.today;
    if (left < 2) return null;
    return h(
      'div',
      { class: 'cards-tier-actions cards-tier-rest' },
      h('button', {
        type: 'button',
        class: 'button button--world button--small',
        text: t('Rozegraj pozostałe partie ({count})', { count: left }),
        disabled: shut,
        onClick: (event) => withButton(event.currentTarget, () => orAgain(() => playRest(body, stake))),
      }),
    );
  }

  // --- Cards ---------------------------------------------------------------

  const typeOf = (id) => view.types.find((type) => type.id === id);
  const beats = (a, b) => typeOf(a)?.target === b;
  const typeIcon = (id, size = 14) => typeBadge(id, size, typeOf(id));
  // The tab's card faces, with its view's types.
  const face = (card, options = {}) => cardFace(card, { ...options, types: view.types });
  // A card of the match marked with its side and key, for its motion.
  const withKey = (element, side, key) => {
    element.dataset.fx = `${side}:${key}`;
    return element;
  };

  // A redraw after a card laid or taken back: with the animations on, the
  // cards that changed their place fly there.
  function renderLaid() {
    const before = fx.on() ? fx.measure() : null;
    render();
    if (before) fx.lay(before);
  }

  // One run of the table's motion; a redraw asked for meanwhile follows it.
  async function fxPlay(play) {
    const run = fx.begin();
    try {
      await play(run);
    } catch (error) {
      // The motion never stops the game: its table is drawn as it is.
      console.error('cards-fx', error);
      run.skip();
    }
    fx.finish(run);
    if (deferred && !gone) {
      deferred = false;
      render();
    }
  }

  // "Walcz" with the animations on: the round played on the table as it
  // stood, then the table drawn anew with what came after it (the rival's
  // new cards, the reserve dealt) or the match's end.
  async function foughtWithFx(answer, goldBefore) {
    const end = answer.end ?? null;
    const said = end ? wordsFor(end) : null;
    const played = end ? answer.played : answer.cards.match;
    const previous = view.match;
    const mine = myCards(previous);
    const shown = {
      me: new Map(
        plan.lines
          .filter((key) => key !== null)
          .map((key) => {
            const card = mine.get(key);
            return [key, plan.skill?.kind === 'shift' && plan.skill.card === key ? { ...card, type: plan.skill.type } : card];
          }),
      ),
      foe: new Map(previous.foe.lines.filter(Boolean).map((card) => [card.key, card])),
    };
    if (end?.mode === 'staked' && end.result !== 'lost') fx.holdGold(goldBefore, answer.character?.gold ?? goldBefore);
    let sounded = false;
    const endSound = () => {
      if (sounded || !end) return;
      sounded = true;
      playSound(end.result === 'won' ? 'chest' : 'tick');
    };
    const run = fx.begin();
    let coinsDone = false;
    try {
      ({ coinsDone } = await fx.round(run, { last: played?.last, shown, after: played, end: end && { ...end, words: said, who: whoOf(end) }, types: view.types, onEnd: endSound }));
    } catch (error) {
      console.error('cards-fx', error);
      run.skip();
    }
    endSound();
    if (end) ended = { ...end, words: said };
    plan = null;
    deferred = false;
    // The table drawn anew in between, the run going on over it.
    fx.finish(run);
    apply(answer);
    if (end) showTab();
    await fxPlay((next) => {
      if (run.skipped) next.skip();
      return end ? fx.ended(next, { end, coinsDone }) : fx.enter(next, { previous, match: view.match });
    });
  }

  // Card backs (886 D): Szczęsny's hidden reserve, a card each, and a
  // deck's pile.
  const backs = (count) => h('span', { class: 'cards-backs', 'aria-hidden': 'true' }, Array.from({ length: Math.max(0, Math.min(count, 4)) }, () => h('span', { class: 'cards-back' })));

  // An empty place on the table, a tap to lay the picked card there.
  const slot = (label, onClick = null, ready = false) =>
    onClick
      ? h('button', { type: 'button', class: `tcard-slot${ready ? ' tcard-slot--ready' : ''}`, onClick }, h('span', { text: label }))
      : h('span', { class: 'tcard-slot' }, h('span', { text: label }));

  // --- Before a match ------------------------------------------------------

  // Whether there are matches for a stake here at all: none in the iPhone
  // app without the Salon's games (src/server/parlour.js), only trainings.
  const stakes = () => view.staked.limit > 0;

  // The day's staked matches on a plaque.
  const plaque = () =>
    stakes() &&
    h(
      'div',
      { class: 'cards-plaque' },
      icon('dice', { size: 18, className: 'cards-plaque-icon' }),
      h('span', { text: t('Partie o stawkę dziś: {used} z {limit}', { used: view.staked.today, limit: view.staked.limit }) }),
    );

  // What the quick matches are.
  const quickWords = () =>
    h('p', {
      class: 'muted',
      text: stakes()
        ? t('„Szybko” i „Szybki trening”: gra rozegra partię za Ciebie od razu, Twoją talią, kartą bohatera i kartami efektów. Nagrody są takie same jak za grę ręczną.')
        : t('„Szybki trening”: gra rozegra partię za Ciebie od razu, Twoją talią, kartą bohatera i kartami efektów.'),
    });

  // Szczęsny's table on the Salon's picture: his words, the day's staked
  // matches, and his starter deck while it waits. Taken on the Karty's
  // board, it is shown dealt on the page of the deck (#354).
  function tableHead() {
    const art = placeArt('casino-hall');
    const card = h(
      'section',
      { class: `card cards-head place-card${art ? ' place-card--art' : ''}`, 'data-guide': 'cards-head' },
      // Szczęsny's own card stands on the Salon's board, with his bust.
      h('div', { class: 'cards-head-text' }, h('h2', { class: 'card-title cards-title', text: view.name }), h('p', { class: 'cards-intro', text: view.starter ? view.texts.intro : view.texts.starterOffer })),
      view.starter && plaque(),
      !view.starter &&
        h('button', {
          type: 'button',
          class: 'button button--world',
          'data-guide': 'cards-starter',
          text: t('Weź talię od Szczęsnego'),
          onClick: (event) =>
            withButton(event.currentTarget, () =>
              orAgain(async () => {
                const answer = await call('POST', '/api/cards/starter');
                playSound('chest');
                apply(answer);
                if (page === 'board' && push) push(DECK);
                toast(view.texts.starterTaken);
                if (fx.on()) await fxPlay((run) => fx.dealt(run, [...holder.querySelectorAll('.cards-deck .tcard')], { show: true }));
              }),
            ),
        }),
    );
    if (art) card.style.setProperty('--place-art', `url("${art}")`);
    return card;
  }

  // The builder for the saved deck of `slot` (938): its cards chosen at
  // first, none for an empty slot.
  function layDeck(slot) {
    building = true;
    buildingSlot = slot;
    chosen = new Set(view.decks?.slots.find((one) => one.slot === slot)?.cards ?? []);
    const owned = new Set((view.effects?.owned ?? []).map((card) => card.id));
    chosenEffects = new Set((view.decks?.slots.find((one) => one.slot === slot)?.effects ?? []).filter((id) => owned.has(id)));
    render();
    showTab();
  }

  // The player's deck: the saved decks to choose from with a tap (938), the
  // twelve cards of the one in play small, and the collection's size.
  function deckCard() {
    if (!view.starter) return null;
    const byId = new Map(view.collection.map((card) => [card.id, card]));
    const cards = (view.deck ?? []).map((id) => byId.get(id)).filter(Boolean);
    const active = view.decks?.active ?? 1;
    // The deck in play, which „Nazwij” names (939).
    const playing = view.decks?.slots.find((one) => one.slot === active && one.cards);
    return h(
      'section',
      { class: 'card stack cards-deck', 'data-guide': 'cards-deck' },
      h(
        'div',
        { class: 'cards-section-head' },
        h('h3', { class: 'section-title', text: t('Twoja talia') }),
        h('span', { class: 'muted', text: t('Kolekcja: {count}', { count: formatNumber(view.collection.length) }) }),
      ),
      deckSlotsRow(view.decks, { onPlay: apply, onLay: layDeck }),
      view.decks && h('p', { class: 'muted deck-slots-hint', text: t('Stuknij talię, żeby nią grać. W pustym miejscu ułożysz nową.') }),
      cards.length > 0
        ? h('div', { class: 'tcard-grid tcard-grid--deck' }, cards.map((card) => face(card, { compact: true })))
        : h('p', { class: 'muted', text: t('Talia nie jest ułożona. Wybierz {count} kart z kolekcji.', { count: view.deckSize }) }),
      effectsInDeck(),
      h(
        'div',
        { class: 'cards-deck-actions' },
        h('button', {
          type: 'button',
          class: 'button button--world',
          text: view.decks ? t('Ułóż talię {slot}', { slot: active }) : t('Ułóż talię'),
          onClick: () => layDeck(active),
        }),
        playing &&
          h('button', {
            type: 'button',
            class: 'button button--system',
            text: t('Nazwij'),
            'aria-label': t('Nazwij talię: {name}', { name: deckTitle(playing) }),
            onClick: () => nameDeckSheet(playing, view.decks.nameLength, apply),
          }),
      ),
    );
  }

  // The deck's effect cards (976, 977, mock-up 979.1), under its twelve
  // creatures: those of the slot in play, or why there are none.
  function effectsInDeck() {
    const effects = view.effects;
    if (!effects || effects.slots === 0) return null;
    const words = effects.texts;
    const laid = effects.deck.map((id) => effects.owned.find((one) => one.id === id)).filter(Boolean);
    return h(
      'div',
      { class: 'stack cards-deck-effects', 'data-guide': 'cards-deck-effects' },
      h('div', { class: 'cards-section-head' }, h('h3', { class: 'section-title', text: words.tab }), h('span', { class: 'muted', text: t('{used} z {slots}', { used: laid.length, slots: effects.slots }) })),
      h('p', { class: 'muted', text: effects.owned.length === 0 ? words.empty : laid.length === 0 ? words.inDeckNone : words.rule }),
      laid.length > 0 && h('div', { class: 'tcard-grid tcard-grid--deck' }, laid.map((card) => face(card, { compact: true }))),
    );
  }

  // Names one after another: „A, B i C”.
  const listOf = (words) => (words.length > 1 ? `${words.slice(0, -1).join(', ')}${t(' i ')}${words.at(-1)}` : (words[0] ?? ''));
  // A text of the data with its {…} filled (as card-duel.js does).
  const filled = (text, vars = {}) => String(text ?? '').replace(/\{(\w+)\}/g, (_, name) => String(vars[name] ?? ''));

  // The day's pack at Szczęsny's (902 C), under the hero's card, like a
  // booster (15.11.2026): three cards of every land, each of a rarity drawn
  // by the pack's odds, the last at least unique, for its price at the
  // relation with Szczęsny; once bought, a second one the same day for
  // three times the price (the author, 16.11.2026: „3 razy drożej niż
  // standardowo opcja drugiego dokupienia pakietu u Szczęsnego”). Above it
  // the packs found on explorations and at the other activities, to open
  // for nothing („opcja dropienia boosterów kart zamiast samych kart”). An
  // opened pack's cards stay on the table until „Dalej”.
  function packCard() {
    const pack = view.pack;
    if (!pack) return null;
    const words = view.texts.pack;
    const head = (state) => h('div', { class: 'cards-section-head' }, h('h3', { class: 'section-title', text: t('Pakiet kart') }), h('span', { class: 'muted', text: state }));
    const left = () => view.pack?.missing ?? 0;
    const missingLine = () => (left() > 0 ? t('W kolekcji brakuje Ci jeszcze {cards}.', { cards: countOf(left(), 'karty', 'kart', 'kart') }) : t('Masz już wszystkie karty.'));
    const goldFor = ({ gold, lacking }) => gold > 0 && t('Zamiast {cards} zgarniasz {gold} zł.', { cards: countOf(lacking, 'karty', 'kart', 'kart'), gold: formatNumber(gold) });
    // What an opened pack gave: an effect card, cards new in the collection
    // and cards a level higher.
    // and gold for the cards it had nothing left for.
    const gave = (cards, lack) => {
      const fresh = cards.filter((card) => card.fresh && !card.effect).map((card) => card.name);
      const higher = cards.filter((card) => !card.fresh && !card.effect).map((card) => card.name);
      const effect = cards.find((card) => card.effect);
      return [effect && filled(view.effects?.texts.inPack, { card: effect.name }), fresh.length > 0 && t('Nowe w kolekcji: {cards}.', { cards: listOf(fresh) }), higher.length > 0 && t('Na wyższy poziom wchodzą: {cards}.', { cards: listOf(higher) }), goldFor(lack)];
    };
    // What can be had next: the found packs left, the day's second pack, or
    // none till tomorrow.
    const nextLine = () => {
      const now = view.pack;
      if (now.found > 0) return filled(words.found, { count: formatNumber(now.found) });
      if (!now.bought) return null;
      return now.second.bought ? t('Następne pakiety jutro.') : t('Drugi pakiet kupisz dziś za {gold} zł.', { gold: formatNumber(now.second.price) });
    };
    // A pack bought or found, opened: with the animations on, as a
    // booster's (984), its cards turning one by one, the page under it
    // keeping them back; with them off they show at once under the hero's
    // card.
    const unpack = (path, found) => (event) =>
      withButton(event.currentTarget, () =>
        orAgain(async () => {
          const answer = await call('POST', path);
          const lack = { gold: answer.packGold, lacking: answer.packLacking };
          // Nothing to turn over in a pack of gold alone.
          const moving = motionOn() && answer.pack.length > 0;
          opened = moving ? null : { cards: answer.pack, found, lack };
          apply(answer);
          if (moving) {
            openPack(answer.pack, {
              face: (card) => face(card),
              words: found ? view.texts.pack.openedFound : view.texts.pack.opened,
              summary: [...gave(answer.pack, lack), missingLine()].filter(Boolean).join(' '),
              onClose: () => render(),
            });
          } else playSound('chest');
        }),
      );
    const bought = (pack.bought ? 1 : 0) + (pack.second.bought ? 1 : 0);
    if (opened) {
      return h(
        'section',
        { class: 'card stack cards-pack', 'data-guide': 'cards-pack' },
        head(t('kupione dziś: {count} z 2', { count: bought })),
        opened.cards.length > 0 && [
          h('p', { text: opened.found ? words.openedFound : words.opened }),
          h('div', { class: 'tcard-grid tcard-grid--reserve' }, opened.cards.map((card) => face(card, { marks: { fresh: card.fresh } }))),
        ],
        h('p', { class: 'muted', text: [...gave(opened.cards, opened.lack), missingLine()].filter(Boolean).join(' ') }),
        nextLine() && h('p', { class: 'muted', text: nextLine() }),
        h('button', {
          type: 'button',
          class: 'button button--system',
          text: t('Dalej'),
          onClick: () => {
            opened = null;
            render();
          },
        }),
      );
    }
    const gold = state.character?.gold ?? 0;
    const price = pack.bought ? pack.second.price : pack.price;
    const missingGold = price - gold;
    // The odds of the rarities, as „pospolita 32%, rzadka 30%…”.
    const odds = (key) =>
      pack.odds
        .filter((one) => one[key] > 0)
        .map((one) => `${one.name} ${formatDecimal(Math.round(one[key] * 1000) / 10)}%`)
        .join(', ');
    // Fewer creatures left than a pack has cards: gold for the rest.
    const lackLine = () =>
      pack.left < pack.count &&
      h('p', {
        class: 'muted',
        text: [pack.empty ? t('Masz już wszystkie karty na najwyższym poziomie.') : pack.left === 0 && t('Karty stworów masz już wszystkie na najwyższym poziomie, ale możesz trafić kartę efektu.'), t('Za każdą kartę, której w pakiecie zabraknie, zgarniesz {gold} zł.', { gold: formatNumber(pack.cardGold) })].filter(Boolean).join(' '),
      });
    const backs = (count) => h('span', { class: 'cards-pack-backs', 'aria-hidden': 'true' }, Array.from({ length: count }, () => h('span', { class: 'cards-back' })));
    return h(
      'section',
      { class: 'card stack cards-pack', 'data-guide': 'cards-pack' },
      head(t('kupione dziś: {count} z 2', { count: bought })),
      pack.found > 0 && [
        h('div', { class: 'cards-pack-row cards-pack-found' }, backs(pack.count), h('p', { text: filled(words.found, { count: formatNumber(pack.found) }) })),
        lackLine(),
        h('button', { type: 'button', class: 'button button--system', text: t('Otwórz pakiet'), onClick: unpack('/api/cards/pack/open', true) }),
        h('hr', { class: 'cards-pack-rule' }),
      ],
      h('div', { class: 'cards-pack-row' }, backs(pack.count), h('p', { text: words.offer })),
      h('p', { class: 'muted small', text: filled(words.odds, { odds: odds('any'), last: odds('last') }) }),
      pack.effectChance > 0 && view.effects && h('p', { class: 'muted small', text: filled(view.effects.texts.packChance, { chance: Math.round(pack.effectChance * 100) }) }),
      h('p', {
        class: 'muted',
        text: [pack.discount > 0 ? filled(words.relation, { standing: pack.standing, discount: Math.round(pack.discount * 100) }) : filled(words.noDiscount, { most: Math.round(pack.most * 100) }), missingLine()].join(' '),
      }),
      pack.bought && pack.second.bought
        ? h('p', { class: 'muted', text: t('Dwa pakiety na dziś już kupione. Następne jutro.') })
        : pack.empty
          ? h('p', { class: 'muted', text: t('Masz już wszystkie karty na najwyższym poziomie.') })
          : [
              pack.found === 0 && lackLine(),
              pack.bought && h('p', { class: 'muted', text: t('Pakiet na dziś już kupiony. Drugi kosztuje dziś {times} razy tyle.', { times: formatNumber(pack.second.times) }) }),
              h('button', {
                type: 'button',
                class: 'button button--world',
                disabled: missingGold > 0,
                text: pack.bought ? t('Kup drugi pakiet za {gold} zł', { gold: formatNumber(price) }) : t('Kup pakiet za {gold} zł', { gold: formatNumber(price) }),
                onClick: unpack('/api/cards/pack', false),
              }),
              missingGold > 0 && h('p', { class: 'muted small', text: t('Brakuje: {what}.', { what: t('{gold} złota', { gold: formatNumber(missingGold) }) }) }),
            ],
    );
  }

  // The hero's card (872 A): the character's portrait, its class or
  // evolution, and its skill once a match.
  function heroCard(hero, { compact = false } = {}) {
    const skill = hero.skill;
    return h(
      'section',
      { class: `card cards-hero${compact ? ' cards-hero--compact' : ''}`, 'data-guide': 'cards-hero' },
      h('span', { class: 'cards-hero-portrait' }, portraitSprite(hero.classId, hero.appearance, { bust: true, skin: hero.skin, evolution: formShown(hero), outfit: hero.outfit }) ?? icon(hero.classId, { size: 40 })),
      h(
        'div',
        { class: 'cards-hero-text' },
        h('p', { class: 'cards-hero-label', text: t('Karta bohatera: {title}', { title: hero.title }) }),
        skill && h('p', { class: 'cards-hero-skill', text: skill.name }),
        skill && !compact && h('p', { class: 'muted cards-hero-about', text: skill.text }),
      ),
    );
  }

  // Szczęsny's tiers (873 A): each with its stake and what a win gives,
  // its reward of the day and its card for the first win (taken or still
  // waiting), and "Zagraj o stawkę" and "Trening".
  function tiersCard() {
    if (!view.starter) return null;
    const gold = state.character.gold;
    const noDeck = !view.deck;
    const limit = view.staked.today >= view.staked.limit;
    // A match at a resident's table waits there, and a live match at the
    // Salon's (elsewhere).
    const busy = Boolean(view.match) || Boolean(liveMatch());
    const start = (tier, staked) => (event) =>
      withButton(event.currentTarget, () =>
        orAgain(async () => {
          const answer = await call('POST', '/api/cards/match', { tier: tier.number, staked });
          ended = null;
          playSound('swing');
          apply(answer);
          showTab();
          if (fx.on()) await fxPlay((run) => fx.enter(run, { previous: null, match: view.match }));
        }),
      );
    return h(
      'section',
      { class: 'stack cards-tiers', 'data-guide': 'cards-tiers' },
      h('h3', { class: 'section-title', text: t('Stopnie Szczęsnego') }),
      noDeck && h('p', { class: 'region-warning', text: t('Najpierw ułóż talię z {count} kart.', { count: view.deckSize }) }),
      view.tiers.map((tier) =>
        h(
          'article',
          { class: `card cards-tier${tier.beaten ? ' cards-tier--beaten' : ''}` },
          h(
            'div',
            { class: 'cards-tier-head' },
            h('span', { class: 'cards-tier-number', text: ROMAN[tier.number - 1] ?? String(tier.number) }),
            h('div', { class: 'cards-tier-title' }, h('h4', { class: 'cards-tier-name', text: tier.name }), h('p', { class: 'muted cards-tier-text', text: tier.text })),
          ),
          // The stake and what a win gives, then the reward of the day and
          // the first win's card, each taken or still waiting.
          stakes() &&
            h(
              'p',
              { class: 'cards-tier-facts' },
              h('span', {}, t('Stawka partii'), ' ', h('strong', { text: t('{gold} zł', { gold: formatNumber(tier.stake) }) })),
              h('span', {}, t('Za wygraną zgarniesz'), ' ', h('strong', { text: t('{gold} zł', { gold: formatNumber(tier.win) }) })),
            ),
          stakes() &&
            h(
              'p',
              { class: 'cards-tier-facts' },
              tier.rewarded
                ? h('span', { class: 'cards-tier-done' }, icon('check', { size: 14 }), t('Nagroda dnia odebrana'))
                : h('span', {}, t('Nagroda dnia'), ' ', h('strong', { text: t('+{gold} zł', { gold: formatNumber(tier.reward) }) })),
              tier.beaten
                ? h('span', { class: 'cards-tier-done' }, icon('check', { size: 14 }), t('Stopień pokonany'))
                : h('span', {}, t('Pierwsza wygrana'), ' ', h('strong', { class: 'cards-rarity', vars: { '--rarity': tier.firstWin.color }, text: t('karta: {rarity}', { rarity: tier.firstWin.name }) })),
              // The effect card of its first staked win since they came (977.3 B).
              tier.effectWin &&
                h('span', {}, t('Wygrana o stawkę'), ' ', h('strong', { class: 'cards-rarity', vars: { '--rarity': tier.effectWin.color }, text: t('karta efektu: {rarity}', { rarity: tier.effectWin.name }) })),
            ),
          tier.effects && h('p', { class: 'muted small', text: t('Szczęsny gra tu też kartami efektów.') }),
          h(
            'div',
            { class: 'cards-tier-actions' },
            stakes() &&
              h('button', {
                type: 'button',
                class: 'button button--world',
                text: gold < tier.stake ? t('Brakuje złota') : t('Zagraj o {gold} zł', { gold: formatNumber(tier.stake) }),
                disabled: noDeck || busy || limit || gold < tier.stake,
                onClick: start(tier, true),
              }),
            h('button', { type: 'button', class: 'button button--system', text: t('Trening'), disabled: noDeck || busy, onClick: start(tier, false) }),
          ),
          // „Szybka partia” (1490 A): the game plays it at once.
          h(
            'div',
            { class: 'cards-tier-actions cards-tier-quick' },
            stakes() &&
              h('button', {
                type: 'button',
                class: 'button button--world button--small',
                text: t('Szybko o {gold} zł', { gold: formatNumber(tier.stake) }),
                disabled: noDeck || busy || limit || gold < tier.stake,
                onClick: (event) => withButton(event.currentTarget, () => orAgain(() => quickMatch({ tier: tier.number, staked: true }))),
              }),
            h('button', {
              type: 'button',
              class: 'button button--system button--small',
              text: t('Szybki trening'),
              disabled: noDeck || busy,
              onClick: (event) => withButton(event.currentTarget, () => orAgain(() => quickMatch({ tier: tier.number, staked: false }))),
            }),
          ),
          restRow({ tier: tier.number }, tier.stake, noDeck || busy || limit || gold < tier.stake),
        ),
      ),
      quickWords(),
      !limit && view.staked.limit - view.staked.today >= 2 && h('p', { class: 'muted', text: t('„Rozegraj pozostałe partie”: gra rozegra za Ciebie od razu, jedna po drugiej, wszystkie dzisiejsze partie o stawkę, póki starczy złota na stawkę.') }),
      stakes() && limit && h('p', { class: 'muted', text: t('Na dziś to już wszystkie partie o stawkę. Trening jest bez limitu.') }),
    );
  }

  // The last match's end (until "Dalej"): won, lost or a draw, the rival's
  // words, the gold, the reward of the day and the card won (a tier's first
  // win, or a resident's: its first staked win or its chance).
  function endCard() {
    if (!ended) return null;
    const title = { won: t('Wygrana!'), lost: t('Przegrana'), drawn: t('Remis') }[ended.result];
    const words = ended.words;
    // At a resident's table (904 B): its name and deck, and the card of its
    // first staked win or of its chance at a later one.
    const who = whoOf(ended);
    const rows = [
      ended.mode === 'staked' && ended.result === 'won' && [t('Za wygraną zgarniasz'), t('+{gold} zł', { gold: formatNumber(ended.gold) })],
      ended.mode === 'staked' && ended.result === 'drawn' && [t('Stawka wraca'), t('+{gold} zł', { gold: formatNumber(ended.gold) })],
      ended.mode === 'staked' && ended.result === 'lost' && [t('Stawka przepada'), t('−{gold} zł', { gold: formatNumber(ended.stake) })],
      ended.daily > 0 && [t('Nagroda dnia'), t('+{gold} zł', { gold: formatNumber(ended.daily) })],
      ended.mode === 'training' && [t('Trening'), t('bez stawki i nagród')],
      [t('Rundy'), formatNumber(ended.rounds)],
    ].filter(Boolean);
    return h(
      'section',
      { class: `card cards-end cards-end--${ended.result}`, role: 'status', 'data-guide': 'cards-end' },
      h('p', { class: 'cards-end-title', text: title }),
      ended.tierName && h('p', { class: 'muted', text: t('Szczęsny, stopień {number}: {name}', { number: ROMAN[ended.tier - 1] ?? ended.tier, name: ended.tierName }) }),
      ended.resident && ended.deck && h('p', { class: 'muted', text: `${who.name}, ${ended.deck}` }),
      words && h('p', { class: 'settlement-greeting', text: words }),
      h('dl', { class: 'status-list' }, rows.map(([label, value]) => h('div', { class: 'status-row' }, h('dt', { text: label }), h('dd', { text: value })))),
      quickEnd(ended, ended.played, view.types),
      ended.card && h('div', { class: 'cards-reward' }, h('p', { class: 'cards-reward-text', text: rewardOf(ended) }), face(ended.card)),
      ended.effectCard && h('div', { class: 'cards-reward' }, h('p', { class: 'cards-reward-text', text: filled(view.effects?.texts.firstWin, { card: ended.effectCard.name }) }), face(ended.effectCard)),
      // The first win's card already at its top level: its gold instead (919 B).
      ended.cardGold > 0 &&
        h('p', {
          class: 'cards-reward-text',
          text: t('Masz już wszystkie karty tej rzadkości na {level}. poziomie, więc zamiast karty zgarniasz {gold} zł.', { level: ended.maxLevel ?? 5, gold: formatNumber(ended.cardGold) }),
        }),
      h('button', {
        type: 'button',
        class: 'button button--system',
        text: t('Dalej'),
        onClick: () => {
          ended = null;
          render();
        },
      }),
    );
  }

  // --- The residents' tables (904 B) ---------------------------------------

  // A match at another table: one match at a time, played where it started
  // (Szczęsny's in the Salon, a resident's at its place). Where it waits,
  // and the way there.
  function elsewhere() {
    const match = view.match;
    // A live match with another player (card-duel.js) waits at the Salon's
    // table: the server starts no other one meanwhile, so "Zagraj o … zł"
    // and "Trening" wait too, with the way there (the code review: they
    // stayed on and only the server said no).
    if (!own(match) && (liveMatch() || duel.on())) {
      return h(
        'section',
        { class: 'card stack cards-elsewhere', role: 'status', 'data-guide': 'cards-elsewhere' },
        h('p', { text: t('Trwa Twoja partia na żywo. Dokończ ją, zanim zaczniesz następną.') }),
        pageLink(t('Wróć do partii'), PLAY),
      );
    }
    // Szczęsny's match, on the Karty's pages other than its table's (#354).
    if (own(match) && !resident && page !== 'play') {
      return h(
        'section',
        { class: 'card stack cards-elsewhere', role: 'status', 'data-guide': 'cards-elsewhere' },
        h('p', { text: t('Trwa Twoja partia ze Szczęsnym. Dokończ ją, zanim zaczniesz następną.') }),
        pageLink(t('Wróć do partii'), PLAY),
      );
    }
    if (!match || own(match)) return null;
    const table = match.resident ? tableOf(match.resident) : null;
    const href = !match.resident ? PLAY : table?.place ? `#/osada/${table.place}/cards` : null;
    return h(
      'section',
      { class: 'card stack cards-elsewhere', role: 'status', 'data-guide': 'cards-elsewhere' },
      h('p', { text: table ? t('Trwa Twoja partia {with}. Dokończ ją, zanim zaczniesz następną.', { with: table.with }) : t('Trwa Twoja partia ze Szczęsnym. Dokończ ją, zanim zaczniesz następną.') }),
      href && (href === PLAY ? pageLink(t('Wróć do partii'), PLAY) : h('a', { class: 'button button--world', href, text: t('Wróć do partii') })),
    );
  }

  // A resident's table under its bust (904 B, mock-up 910.2): "Karty z
  // Jagną", the day's staked matches, its deck's name, style and place
  // among Szczęsny's tiers, its first cards, the stake and what a win gives,
  // the card of the first staked win and the chance of one after it, and
  // "Zagraj o … zł" and "Trening". Before Szczęsny's starter deck, or
  // without a whole deck, the way to the Salon instead; with a match at
  // another table, where it waits.
  function residentSection() {
    const table = tableOf(resident);
    if (!table) return null;
    const gold = state.character.gold;
    const ready = view.starter && Boolean(view.deck);
    const busy = Boolean(view.match) || Boolean(liveMatch());
    const limit = view.staked.today >= view.staked.limit;
    const female = table.gender === 'f';
    const roman = (number) => ROMAN[number - 1] ?? String(number);
    const start = (staked) => (event) =>
      withButton(event.currentTarget, () =>
        orAgain(async () => {
          const answer = await call('POST', '/api/cards/match', { resident, staked });
          ended = null;
          playSound('swing');
          apply(answer);
          showTab();
          if (fx.on()) await fxPlay((run) => fx.enter(run, { previous: null, match: view.match }));
        }),
      );
    // Its place among Szczęsny's tiers: between two, or above them all.
    const place = table.top
      ? female
        ? t('Jest mocniejsza nawet od {top} stopnia Szczęsnego.', { top: roman(table.after) })
        : t('Jest mocniejszy nawet od {top} stopnia Szczęsnego.', { top: roman(table.after) })
      : female
        ? t('Jest mocniejsza niż {lower} stopień Szczęsnego i słabsza niż {upper}.', { lower: roman(table.after), upper: roman(table.after + 1) })
        : t('Jest mocniejszy niż {lower} stopień Szczęsnego i słabszy niż {upper}.', { lower: roman(table.after), upper: roman(table.after + 1) });
    const percent = formatNumber(Math.round(table.chance * 100));
    const fact = (label, value) => h('p', { class: 'cards-tier-facts' }, h('span', {}, label, ' ', h('strong', { text: value })));
    // The card of the first staked win and the chance after it, while any
    // card of the deck can still come (below its top level).
    const cardsToWin =
      table.left > 0
        ? [
            table.beaten
              ? h('p', { class: 'cards-tier-facts' }, h('span', { class: 'cards-tier-done' }, icon('check', { size: 14 }), t('Karta za pierwszą wygraną odebrana')))
              : fact(t('Pierwsza wygrana o stawkę:'), table.missing > 0 ? t('karta z talii {of}, której nie masz', { of: table.of }) : t('karta z talii {of}', { of: table.of })),
            fact(t('Każda następna wygrana o stawkę:'), female ? t('{percent}% szansy na kartę z jej talii', { percent }) : t('{percent}% szansy na kartę z jego talii', { percent })),
          ]
        : h('p', { class: 'muted', text: t('Wszystkie karty z tej talii masz już na najwyższym poziomie.') });
    return h(
      'section',
      { class: 'stack resident-cards', 'data-guide': 'resident-cards' },
      h('h3', { class: 'section-title', text: t('Karty {with}', { with: table.with }) }),
      view.starter && plaque(),
      elsewhere(),
      h(
        'article',
        { class: `card cards-tier${table.beaten ? ' cards-tier--beaten' : ''}`, 'data-guide': 'resident-table' },
        h(
          'div',
          { class: 'cards-tier-head' },
          h('span', { class: 'cards-tier-number' }, icon(table.icon, { size: 16 })),
          h('div', { class: 'cards-tier-title' }, h('h4', { class: 'cards-tier-name', text: table.deck }), h('p', { class: 'muted cards-tier-text', text: `${table.style} ${place}` })),
        ),
        h('div', { class: 'tcard-grid tcard-grid--deck' }, table.cards.map((card) => face(card, { compact: true }))),
        h('p', { class: 'muted', text: t('To {shown} z {size} kart {of}. Resztę zobaczysz przy stole.', { shown: table.cards.length, size: table.size, of: table.of }) }),
        stakes() &&
          h(
            'p',
            { class: 'cards-tier-facts' },
            h('span', {}, t('Stawka partii'), ' ', h('strong', { text: t('{gold} zł', { gold: formatNumber(table.stake) }) })),
            h('span', {}, t('Za wygraną zgarniesz'), ' ', h('strong', { text: t('{gold} zł', { gold: formatNumber(table.win) }) })),
          ),
        stakes() && cardsToWin,
        !view.starter && h('p', { class: 'region-warning', text: t('Najpierw weź talię od Szczęsnego w Salonie Gier.') }),
        view.starter && !view.deck && h('p', { class: 'region-warning', text: t('Najpierw ułóż talię z {count} kart.', { count: view.deckSize }) }),
        ready && stakes() && limit && h('p', { class: 'muted', text: t('Na dziś to już wszystkie partie o stawkę. Trening jest bez limitu.') }),
        ready && !busy && deckSlotsRow(view.decks, { onPlay: apply, label: t('Twoja talia') }),
        ready
          ? h(
              'div',
              { class: 'cards-tier-actions' },
              stakes() &&
                h('button', {
                  type: 'button',
                  class: 'button button--world',
                  text: gold < table.stake ? t('Brakuje złota') : t('Zagraj o {gold} zł', { gold: formatNumber(table.stake) }),
                  disabled: busy || limit || gold < table.stake,
                  onClick: start(true),
                }),
              h('button', { type: 'button', class: 'button button--system', text: t('Trening'), disabled: busy, onClick: start(false) }),
            )
          : h('a', { class: 'button button--world', href: view.starter ? DECK : CARDS, text: t('Talia Systemu w Salonie Gier') }),
        // „Szybka partia” (1490 A): the game plays it at once.
        ready &&
          h(
            'div',
            { class: 'cards-tier-actions cards-tier-quick' },
            stakes() &&
              h('button', {
                type: 'button',
                class: 'button button--world button--small',
                text: t('Szybko o {gold} zł', { gold: formatNumber(table.stake) }),
                disabled: busy || limit || gold < table.stake,
                onClick: (event) => withButton(event.currentTarget, () => orAgain(() => quickMatch({ resident, staked: true }))),
              }),
            h('button', {
              type: 'button',
              class: 'button button--system button--small',
              text: t('Szybki trening'),
              disabled: busy,
              onClick: (event) => withButton(event.currentTarget, () => orAgain(() => quickMatch({ resident, staked: false }))),
            }),
          ),
        ready && restRow({ resident }, table.stake, busy || limit || gold < table.stake),
        ready && quickWords(),
        ready && !limit && view.staked.limit - view.staked.today >= 2 && h('p', { class: 'muted', text: t('„Rozegraj pozostałe partie”: gra rozegra za Ciebie od razu, jedna po drugiej, wszystkie dzisiejsze partie o stawkę, póki starczy złota na stawkę.') }),
      ),
    );
  }

  // --- The deck builder ----------------------------------------------------

  function builder() {
    const order = { strength: 0, dexterity: 1, intellect: 2 };
    const rarityOrder = (id) => state.content.rarities.findIndex((rarity) => rarity.id === id);
    const effects = view.effects ?? { slots: 0, owned: [], texts: {} };
    const byType = (a, b) => (order[a.type] ?? 9) - (order[b.type] ?? 9);
    const byRarity = (a, b) => rarityOrder(b.rarity) - rarityOrder(a.rarity);
    const byLevel = (a, b) => b.level - a.level;
    const byName = (a, b) => a.name.localeCompare(b.name);
    const sorts = {
      type: (a, b) => byType(a, b) || byRarity(a, b) || byLevel(a, b) || byName(a, b),
      rarity: (a, b) => byRarity(a, b) || byLevel(a, b) || byType(a, b) || byName(a, b),
      level: (a, b) => byLevel(a, b) || byRarity(a, b) || byType(a, b) || byName(a, b),
      attack: (a, b) => b.attack - a.attack || b.life - a.life || byName(a, b),
      life: (a, b) => b.life - a.life || b.attack - a.attack || byName(a, b),
      name: (a, b) => byName(a, b) || byLevel(a, b),
    };
    const cards = [...view.collection].filter((card) => shown === 'all' || card.type === shown).sort(sorts[deckSort] ?? sorts.type);
    // "Sortuj:" over the collection, as over the bag's tabs.
    const sortRow = () =>
      h(
        'div',
        { class: 'bag-sort cards-sort' },
        h('span', { class: 'bag-sort-label', text: t('Sortuj:') }),
        h(
          'div',
          { class: 'segmented bag-sort-options bag-sort-options--6', role: 'group', 'aria-label': t('Kolejność kart') },
          DECK_SORTS.map((one) =>
            h(
              'button',
              {
                type: 'button',
                class: 'segmented-option',
                'aria-pressed': deckSort === one.id,
                onClick: () => {
                  deckSort = one.id;
                  try {
                    localStorage.setItem(DECK_SORT_KEY, one.id);
                  } catch {
                    // Kept while the page is open.
                  }
                  render();
                },
              },
              t(one.label),
            ),
          ),
        ),
      );
    const count = chosen.size;
    const ready = count === view.deckSize;
    // „Najlepsza możliwa” (the author, 27.11.2026: „bierze najwyższe możliwe
    // statystyki + rozkład kart 4/4/4 jeśli chodzi o typy”): the strongest
    // deck of the collection, as the server finds it (bestDeck in the
    // engine), chosen at once; the player may still change it by hand and
    // saves it with „Zapisz talię”, as any deck. A line says when a type,
    // or the whole collection, has too few cards for it.
    const chooseBest = () => {
      const best = view.best;
      if (!best) return;
      chosen = new Set(best.cards);
      const names = best.short.map((id) => typeOf(id)?.name ?? id);
      if (best.missing > 0) toast(t('Za mało kart na pełną talię: wybrane są wszystkie, jakie masz.'));
      else if (names.length === 1) toast(t('Za mało kart typu {type}: brakujące miejsca zajęły najlepsze karty innych typów.', { type: names[0] }));
      else if (names.length > 1) toast(t('Za mało kart typów {types}: brakujące miejsca zajęły najlepsze karty innego typu.', { types: listOf(names) }));
      render();
    };
    const save = (event) =>
      withButton(event.currentTarget, async () => {
        const answer = await call('POST', '/api/cards/deck', { cards: [...chosen], slot: buildingSlot, ...(effects.slots > 0 && { effects: [...chosenEffects] }) });
        building = false;
        apply(answer);
        toast(view.decks ? t('Talia {slot} zapisana.', { slot: buildingSlot }) : t('Talia zapisana.'));
      });
    const filter = (id, label) =>
      h(
        'button',
        {
          type: 'button',
          class: 'chat-tab',
          role: 'tab',
          'aria-selected': String(shown === id),
          onClick: () => {
            shown = id;
            render();
          },
        },
        id === 'effects' ? h('span', { class: 'tcard-type tcard-type--effect cards-filter-badge' }, icon('star', { size: 14 })) : id !== 'all' && typeIcon(id, 14),
        h('span', { class: 'chat-tab-name', text: label }),
      );
    const bar = () =>
      h(
        'div',
        { class: 'cards-builder-bar' },
        h('p', { class: `cards-count${ready ? ' cards-count--ready' : ''}`, text: t('Wybrane: {count} z {size}', { count, size: view.deckSize }) }),
        h('div', { class: 'cards-builder-actions' }, h('button', { type: 'button', class: 'button button--world', text: t('Zapisz talię'), disabled: !ready, onClick: save }), h('button', {
          type: 'button',
          class: 'button button--system',
          text: t('Wróć'),
          onClick: () => {
            building = false;
            render();
          },
        })),
      );
    return h(
      'section',
      { class: 'card stack cards-builder', 'data-guide': 'cards-builder' },
      h('h3', { class: 'section-title', text: view.decks ? t('Ułóż talię {slot}', { slot: buildingSlot }) : t('Ułóż talię') }),
      h('p', { class: 'muted', text: t('Wybierz {size} kart z kolekcji. Najlepiej po kilka każdego typu: Siła bije Zręczność, Zręczność Magię, a Magia Siłę.', { size: view.deckSize }) }),
      view.best && h('div', { class: 'cards-builder-best' }, h('button', { type: 'button', class: 'button button--system', 'data-guide': 'cards-best', text: t('Najlepsza możliwa'), onClick: chooseBest })),
      bar(),
      h(
        'div',
        { class: 'chat-tabs market-tabs cards-filter', role: 'tablist', 'aria-label': t('Typ karty') },
        filter('all', t('Wszystkie')),
        view.types.map((type) => filter(type.id, type.name)),
        effects.slots > 0 && filter('effects', effects.texts.tab),
      ),
      // The effect cards the character has, to choose under "Wszystkie" too,
      // over the creatures (the author, 16.11.2026: „Niech karty efektów
      // będą do wybrania jeśli są dostępne przy samym budowaniu talii, bo
      // trzeba zaznaczać ich filtr by je dodać”).
      shown === 'all' && effects.slots > 0 && effects.owned.length > 0 && effectsToChoose(effects),
      shown !== 'effects' && sortRow(),
      shown === 'effects' ? effectsToChoose(effects) : h(
        'div',
        { class: 'tcard-grid tcard-grid--collection' },
        cards.map((card) =>
          face(card, {
            marks: { chosen: chosen.has(card.id), dim: !chosen.has(card.id) && ready },
            label: t('{name}, poziom {level}: {state}', { name: card.name, level: card.level, state: chosen.has(card.id) ? t('w talii') : t('poza talią') }),
            onClick: () => {
              if (chosen.has(card.id)) chosen.delete(card.id);
              else if (chosen.size < view.deckSize) chosen.add(card.id);
              else toast(t('Talia ma już {size} kart. Najpierw zdejmij którąś.', { size: view.deckSize }));
              render();
            },
          }),
        ),
      ),
      bar(),
    );
  }

  // The builder's effect cards (979.2): all the character has, those chosen
  // ticked, at most the deck's slots; a tap adds or takes one off.
  function effectsToChoose(effects) {
    const full = chosenEffects.size >= effects.slots;
    return h(
      'div',
      { class: 'stack' },
      h('p', { class: 'muted', text: effects.owned.length === 0 ? effects.texts.empty : filled(effects.texts.builder, { count: chosenEffects.size, slots: effects.slots }) }),
      effects.owned.length > 0 &&
        h(
          'div',
          { class: 'tcard-grid tcard-grid--collection' },
          effects.owned.map((card) =>
            face(card, {
              marks: { chosen: chosenEffects.has(card.id), dim: !chosenEffects.has(card.id) && full },
              label: t('{name}, poziom {level}: {state}', { name: card.name, level: card.level, state: chosenEffects.has(card.id) ? t('w talii') : t('poza talią') }),
              onClick: () => {
                if (chosenEffects.has(card.id)) chosenEffects.delete(card.id);
                else if (!full) chosenEffects.add(card.id);
                else toast(t('W talii stoją już {cards}. Najpierw zdejmij którąś.', { cards: countOf(effects.slots, 'karta efektu', 'karty efektów', 'kart efektów') }));
                render();
              },
            }),
          ),
        ),
    );
  }

  // --- The match -----------------------------------------------------------

  // The turn being laid, at first the lines as they stand.
  function planOf(match) {
    if (!plan || plan.round !== match.round) plan = { round: match.round, lines: match.me.lines.map((card) => card?.key ?? null), skill: null, effect: null };
    return plan;
  }

  // My cards by key: those on my lines and in my reserve.
  const myCards = (match) => new Map([...match.me.lines.filter(Boolean), ...match.me.hand].map((card) => [card.key, card]));
  const standingKeys = (match) => match.me.lines.map((card) => card?.key ?? null);
  // The reserve's cards not laid this turn (the Cień's skill takes one).
  const reserveLeft = (match) => match.me.hand.filter((card) => !plan.lines.includes(card.key));

  // The blows of the round as the turn stands, as the server counts them
  // (roundHits in src/engine/cards.js): each card on the table hits the card
  // opposite, or the other side's first card from the front, half again
  // harder against a type it beats and by the hero's skill's power for the
  // card it boosts. Returns, for each side's line, the blow it takes.
  function blows(match) {
    const mine = myCards(match);
    const skill = plan.skill;
    const power = view.match.me.hero?.skill?.power ?? 0;
    const lines = {
      me: plan.lines.map((key) => {
        if (key === null) return null;
        const card = mine.get(key);
        return skill?.kind === 'shift' && skill.card === key ? { ...card, type: skill.type } : card;
      }),
      foe: match.foe.lines,
    };
    const boost = (card) => {
      if (!skill) return 0;
      if (skill.kind === 'fury' && skill.card === card.key) return power;
      if ((skill.kind === 'aim' || skill.kind === 'shift') && skill.card === card.key) return power;
      if (skill.kind === 'swap' && skill.swap === card.key) return power;
      return 0;
    };
    // The effect cards of the round (976, 977): the player's being laid
    // and the rival's, the cards as they will stand after them.
    const effects = roundEffects(match, plan.effect, lines);
    const taken = { me: [0, 0, 0], foe: [0, 0, 0] };
    const strong = { me: [false, false, false], foe: [false, false, false] };
    for (const side of ['me', 'foe']) {
      const other = side === 'me' ? 'foe' : 'me';
      effects.cards[side].forEach((card, line) => {
        if (!card) return;
        const aimed = side === 'me' && skill?.kind === 'aim' && skill.card === card.key && lines.foe[skill.target] ? skill.target : null;
        const at = aimed ?? (lines[other][line] ? line : lines[other].findIndex(Boolean));
        if (at === null || at < 0) return;
        const target = effects.cards[other][at];
        const advantage = beats(card.type, target.type);
        const extra = (side === 'me' ? boost(card) : 0) + (effects[side].boost[card.key] ?? 0) + effects[side].rally;
        taken[other][at] += effectBlow(card, target, { advantage, typeBonus: view.typeBonus, extra, theirs: effects[other] });
        if (advantage) strong[other][at] = true;
      });
    }
    return { taken, strong, lines, cards: effects.cards, marks: effectMarks(match, plan.effect, effects.cards) };
  }

  // The hero's skill: its steps, as its kind asks.
  const skillKind = () => view.match.me.hero?.skill?.kind ?? null;
  function aimHint() {
    if (!aiming) return null;
    const kind = skillKind();
    if (aiming.step === 'target') {
      const of = whoOf(view.match).of;
      return of ? t('Wskaż kartę {of}, w którą uderzy Twoja karta.', { of }) : t('Wskaż kartę Szczęsnego, w którą uderzy Twoja karta.');
    }
    if (aiming.step === 'type') return t('Wybierz nowy typ karty.');
    if (aiming.step === 'swap') return t('Wskaż kartę z rezerwy, która zajmie jej miejsce.');
    if (kind === 'swap') return t('Wskaż swoją kartę w linii, którą zabierasz do rezerwy.');
    return t('Wskaż swoją kartę w linii.');
  }
  function startAiming() {
    aiming = { step: 'card' };
    effectAim = null;
    picked = null;
    render();
  }

  // An effect card tapped (979.4): Zew watahy and Mgła are set at once, the
  // others wait for their target; the hero's skill's steps give way.
  function pickEffect(card) {
    aiming = null;
    picked = null;
    if (card.target === 'all') {
      plan.effect = { key: card.key };
      effectAim = null;
    } else {
      plan.effect = null;
      effectAim = { key: card.key, target: card.target };
    }
    render();
  }
  function cancelEffect() {
    plan.effect = null;
    effectAim = null;
    render();
  }
  function cancelSkill() {
    if (plan.skill?.kind === 'swap') {
      const line = plan.lines.indexOf(plan.skill.swap);
      if (line >= 0) plan.lines[line] = plan.skill.card;
    }
    plan.skill = null;
    aiming = null;
    renderLaid();
  }
  function chooseOwn(key) {
    const kind = skillKind();
    const line = plan.lines.indexOf(key);
    if (kind === 'swap') {
      if (standingKeys(view.match)[line] !== key) {
        toast(t('Podmiana zabiera kartę, która stała już w linii.'));
        return;
      }
      aiming = { step: 'swap', card: key };
    } else if (kind === 'aim') aiming = { step: 'target', card: key };
    else if (kind === 'shift') aiming = { step: 'type', card: key };
    else {
      plan.skill = { kind, card: key };
      aiming = null;
    }
    render();
  }

  // A tap on a card of the reserve: picked to lay (again: put down), or the
  // Cień's card swapped in.
  function tapReserve(card) {
    if (aiming?.step === 'swap') {
      const line = plan.lines.indexOf(aiming.card);
      plan.lines[line] = card.key;
      plan.skill = { kind: 'swap', card: aiming.card, swap: card.key };
      aiming = null;
      renderLaid();
      return;
    }
    if (aiming) return;
    const empty = plan.lines.map((key, line) => (key === null ? line : -1)).filter((line) => line >= 0);
    if (empty.length === 0) {
      toast(t('Wszystkie Twoje linie są zajęte.'));
      return;
    }
    picked = picked === card.key ? null : card.key;
    // With one empty line it goes there at once.
    if (picked !== null && empty.length === 1) {
      plan.lines[empty[0]] = picked;
      picked = null;
    }
    renderLaid();
  }

  // A tap on one of my lines: a card laid there, a card laid this turn
  // taken back, or a card chosen for the hero's skill.
  function tapMine(line) {
    const key = plan.lines[line];
    if (effectAim) {
      if (key !== null && effectAim.target === 'own') {
        plan.effect = { key: effectAim.key, target: key };
        effectAim = null;
        render();
      }
      return;
    }
    if (aiming) {
      if (key !== null && aiming.step === 'card') chooseOwn(key);
      return;
    }
    const standing = standingKeys(view.match)[line];
    if (key === null) {
      // On a phone the reserve comes up from the bottom of the screen for
      // the empty line tapped, so the table stays in sight (993).
      if (picked === null && !desktopLayout()) {
        pickForLine(line);
        return;
      }
      if (picked === null) {
        toast(t('Najpierw wybierz kartę z rezerwy.'));
        return;
      }
      plan.lines[line] = picked;
      picked = null;
    } else if (key !== standing && plan.skill?.swap !== key) {
      // Laid this turn: back to the reserve (and a skill or an effect card
      // on it undone).
      plan.lines[line] = null;
      if (plan.skill?.card === key) plan.skill = null;
      if (plan.effect && plan.effect.target === key && view.match.me.effects?.find((one) => one.key === plan.effect.key)?.target === 'own') plan.effect = null;
    } else return;
    renderLaid();
  }

  // The reserve in a sheet for one empty line: a card tapped goes there.
  function pickForLine(line) {
    const reserve = reserveLeft(view.match);
    if (reserve.length === 0) {
      toast(t('Rezerwa pusta.'));
      return;
    }
    openSheet(
      h(
        'div',
        { class: 'cards-pick' },
        h('h2', { class: 'sheet-title', text: t('Karta na linię: {line}', { line: view.lines[line].name }) }),
        h('p', { class: 'muted', text: t('Stuknij kartę z rezerwy.') }),
        h(
          'div',
          { class: 'tcard-grid tcard-grid--pick' },
          reserve.map((card) =>
            face(card, {
              onClick: () => {
                plan.lines[line] = card.key;
                picked = null;
                closeSheet();
                renderLaid();
              },
            }),
          ),
        ),
      ),
      h('div', { class: 'sheet-actions' }, h('button', { type: 'button', class: 'button button--world', text: t('Anuluj'), onClick: closeSheet })),
    );
  }

  function tapFoe(line) {
    if (effectAim?.target === 'rival' && view.match.foe.lines[line]) {
      plan.effect = { key: effectAim.key, target: line };
      effectAim = null;
      render();
      return;
    }
    if (aiming?.step !== 'target' || !view.match.foe.lines[line]) return;
    plan.skill = { kind: 'aim', card: aiming.card, target: line };
    aiming = null;
    render();
  }

  // Whether the turn can be played: every empty line filled while the
  // reserve has cards.
  function turnReady(match) {
    const empty = plan.lines.filter((key) => key === null).length;
    return empty === 0 || reserveLeft(match).length === 0;
  }

  // The reserve drawn anew (once a match, before the first turn): the turn
  // being laid starts again from the new reserve, whose cards come from the
  // deck with the animations on.
  async function redraw() {
    const answer = await call('POST', '/api/cards/redraw');
    plan = null;
    picked = null;
    aiming = null;
    effectAim = null;
    apply(answer);
    if (fx.on() && !gone && own(view.match)) await fxPlay((run) => fx.redealt(run));
  }

  // One side's three lines: the rival's on top, the player's under them.
  function linesRow(side, match, blowsNow) {
    const names = view.lines;
    const placed = side === 'foe' ? (match.last?.placed ?? []) : [];
    const mine = myCards(match);
    return h(
      'div',
      { class: `cards-lines cards-lines--${side}` },
      names.map((name, line) => {
        const laid = side === 'foe' ? match.foe.lines[line] : plan.lines[line] === null ? null : mine.get(plan.lines[line]);
        // Its Życie as the round's effect cards leave it (Żywa woda, Piorun Peruna).
        const card = laid && { ...laid, life: blowsNow.cards[side][line]?.life ?? laid.life };
        const shownCard = side === 'me' && card && plan.skill?.kind === 'shift' && plan.skill.card === card.key ? { ...card, type: plan.skill.type, shifted: true } : card;
        const blow = blowsNow.taken[side][line];
        const fresh = side === 'foe' ? placed.includes(line) : card && card.key !== standingKeys(match)[line];
        const skillMark = side === 'me' && card && (plan.skill?.card === card.key || plan.skill?.swap === card.key) ? match.me.hero?.skill?.name : null;
        const aimedAt = side === 'foe' && plan.skill?.kind === 'aim' && plan.skill.target === line;
        // What an effect card of the round does to it, or the curse on it.
        const effectMark = blowsNow.marks[side][line] ?? (laid?.cursed ? t('−{power}% ciosu', { power: Math.round(laid.cursed * 100) }) : null);
        const mark = [skillMark ?? (aimedAt ? t('cel') : null), effectMark].filter(Boolean).join(' · ') || null;
        const effectTarget = Boolean(card) && effectAim?.target === (side === 'foe' ? 'rival' : 'own');
        const target = effectTarget || (side === 'foe' ? aiming?.step === 'target' && card : aiming?.step === 'card' && card);
        const content = shownCard
          ? withKey(
              face(shownCard, {
                marks: { blow, advantage: blowsNow.strong[side][line], fresh, skill: mark, target },
                onClick: side === 'foe' ? (aiming?.step === 'target' || effectAim?.target === 'rival' ? () => tapFoe(line) : null) : () => tapMine(line),
              }),
              side,
              shownCard.key,
            )
          : side === 'me'
            ? slot(t('Puste'), () => tapMine(line), picked !== null)
            : slot(t('Puste'));
        return h('div', { class: 'cards-line' }, h('span', { class: 'cards-line-name', text: name.name }), content);
      }),
    );
  }

  // The last round's account: each blow, and the cards beaten.
  function roundAccount(match) {
    const last = match.last;
    if (!last || last.round === 0 || last.hits.length === 0) return null;
    const known = {
      me: new Map([...match.me.lines.filter(Boolean), ...match.me.hand, ...last.beatenCards.me].map((card) => [card.key, card.name])),
      foe: new Map([...match.foe.lines.filter(Boolean), ...last.beatenCards.foe].map((card) => [card.key, card.name])),
    };
    const lines = last.hits.map((hit) => {
      const other = hit.side === 'me' ? 'foe' : 'me';
      const who = known[hit.side].get(hit.key) ?? '?';
      const whom = known[other].get(hit.target.key) ?? '?';
      return h(
        'li',
        { class: `cards-hit cards-hit--${hit.side}` },
        t('{who} → {whom}: {damage}', { who, whom, damage: hit.damage }),
        hit.advantage && h('span', { class: 'cards-hit-note', text: t(' (przewaga typu)') }),
        hit.missed && h('span', { class: 'cards-hit-note', text: ` (${view.effects?.texts.missed ?? ''})` }),
      );
    });
    // The effect cards of the round (976, 977): the player's and the rival's.
    const played = [
      last.effect && t('Twoja karta efektu: {name} ({short})', { name: last.effect.name, short: last.effect.short }),
      last.rivalEffect && t('Karta efektu rywala: {name} ({short})', { name: last.rivalEffect.name, short: last.rivalEffect.short }),
    ].filter(Boolean);
    lines.unshift(...played.map((text) => h('li', { class: 'cards-hit cards-hit--effect', text })));
    const beaten = [...last.beatenCards.foe.map((card) => card.name), ...last.beatenCards.me.map((card) => card.name)];
    return h(
      'details',
      { class: 'how-more cards-account' },
      h('summary', { class: 'how-toggle', text: t('Runda {round}: zbite {count}', { round: last.round, count: beaten.length }) }),
      h('ul', { class: 'cards-hits' }, lines),
      beaten.length > 0 && h('p', { class: 'muted', text: t('Zbite: {names}.', { names: beaten.join(', ') }) }),
    );
  }

  function matchCard() {
    const match = view.match;
    planOf(match);
    const blowsNow = blows(match);
    const hero = match.me.hero;
    const skill = hero?.skill;
    // Szczęsny with his tier on the Salon's picture, or a resident with its
    // deck at its own place (904 B).
    const who = whoOf(match);
    const art = match.resident ? null : placeArt('casino-hall');
    const reserve = reserveLeft(match);
    const ready = turnReady(match);
    const table = h(
      'section',
      { class: `cards-table place-card${art ? ' place-card--art' : ''}`, 'data-guide': 'cards-table', 'aria-label': t('Stół') },
      h(
        'div',
        { class: 'cards-table-head' },
        h('span', { class: 'cards-table-bust' }, residentBust(who.id)),
        h(
          'div',
          { class: 'cards-table-who' },
          h('p', { class: 'cards-table-name', text: who.name }),
          who.line && h('p', { class: 'cards-table-tier', text: who.line }),
          h('p', { class: 'muted cards-table-count' }, backs(match.foe.hand), h('span', { text: t('Rezerwa {hand} · talia {deck} · zbite {out}', { hand: match.foe.hand, deck: match.foe.deck, out: match.foe.out }) })),
        ),
        h('span', { class: 'cards-round', text: t('Runda {round}/{cap}', { round: match.round, cap: match.cap }) }),
      ),
      linesRow('foe', match, blowsNow),
      view.effects && rivalEffectLine(match, view.effects.texts),
      h('div', { class: 'cards-divider', 'aria-hidden': 'true' }, h('span', { text: match.mode === 'staked' ? t('Stawka: {gold} zł', { gold: formatNumber(match.stake) }) : t('Trening') })),
      linesRow('me', match, blowsNow),
      h('p', { class: 'muted cards-table-count cards-table-count--me' }, match.me.deck > 0 && backs(1), h('span', { text: t('Twoja talia {deck} · zbite {out}', { deck: match.me.deck, out: match.me.out }) })),
    );
    if (art) table.style.setProperty('--place-art', `url("${art}")`);
    const hint = effectHint(effectAim, view.effects?.texts ?? {}) ?? aimHint() ?? (picked !== null ? t('Wskaż pustą linię dla tej karty.') : !ready ? t('Dołóż karty z rezerwy na puste linie.') : null);
    const giveUp = () =>
      h('button', {
        type: 'button',
        class: 'button button--system button--small',
        text: t('Poddaj partię'),
        onClick: async (event) => {
          const button = event.currentTarget;
          const sure = await confirmAction({
            title: t('Poddać partię?'),
            text:
              match.mode !== 'staked'
                ? t('Trening skończy się przegraną.')
                : who.of
                  ? t('Partia przepada, a stawka zostaje u {of}.', { of: who.of })
                  : t('Partia przepada, a stawka zostaje u Szczęsnego.'),
            confirmLabel: t('Poddaj'),
            danger: true,
          });
          if (!sure) return;
          await withButton(button, () =>
            orAgain(async () => {
              const answer = await call('POST', '/api/cards/surrender');
              ended = { ...answer.end, words: wordsFor(answer.end) };
              apply(answer);
              showTab();
            }),
          );
        },
      });
    // „Dokończ szybko” (1490 A): the game plays the rest of the match at once.
    const quickFinish = () =>
      h('button', {
        type: 'button',
        class: 'button button--world button--small',
        'data-guide': 'cards-quick',
        text: t('Dokończ szybko'),
        disabled: Boolean(aiming) || Boolean(effectAim),
        onClick: (event) => withButton(event.currentTarget, () => orAgain(() => quickMatch())),
      });
    return h(
      'div',
      { class: 'stack cards-match', 'data-guide': 'cards-match' },
      table,
      h(
        'section',
        { class: 'card cards-reserve', 'aria-label': t('Rezerwa') },
        h('div', { class: 'cards-section-head' }, h('h3', { class: 'section-title', text: t('Rezerwa') }), hint && h('p', { class: 'cards-hint', role: 'status', text: hint })),
        reserve.length > 0
          ? h(
              'div',
              { class: 'tcard-grid tcard-grid--reserve' },
              reserve.map((card) => withKey(face(card, { marks: { picked: picked === card.key, target: aiming?.step === 'swap' }, onClick: () => tapReserve(card) }), 'me', card.key)),
            )
          : h('p', { class: 'muted', text: t('Rezerwa pusta.') }),
        match.me.redraw && view.texts.redraw && redrawRow(view.texts.redraw, () => orAgain(redraw)),
        aiming?.step === 'type' &&
          h(
            'div',
            { class: 'cards-types' },
            view.types
              .filter((type) => type.id !== myCards(match).get(aiming.card)?.type)
              .map((type) =>
                h(
                  'button',
                  {
                    type: 'button',
                    class: 'button button--world',
                    onClick: () => {
                      plan.skill = { kind: 'shift', card: aiming.card, type: type.id };
                      aiming = null;
                      render();
                    },
                  },
                  typeIcon(type.id, 16),
                  type.name,
                ),
              ),
          ),
      ),
      hero &&
        h(
          'section',
          { class: 'card cards-skill', 'data-guide': 'cards-skill' },
          heroCard({ ...view.hero, skill }, { compact: true }),
          h('p', { class: 'muted cards-skill-text', text: skill?.text ?? '' }),
          hero.used
            ? h('p', { class: 'chip chip--dashed', text: t('Umiejętność użyta w tej partii') })
            : plan.skill
              ? h('p', { class: 'cards-skill-set' }, h('span', { class: 'chip chip--success', text: t('{skill}: w tej rundzie', { skill: skill.name }) }), h('button', { type: 'button', class: 'link-button', text: t('Anuluj'), onClick: cancelSkill }))
              : aiming
                ? h('button', { type: 'button', class: 'button button--system', text: t('Anuluj'), onClick: cancelSkill })
                : h('button', { type: 'button', class: 'button button--system', text: t('Użyj: {skill}', { skill: skill?.name ?? '' }), onClick: startAiming }),
        ),
      // The effect cards under the hero's card (979.4).
      view.effects && effectsSection({ match, use: plan.effect, aim: effectAim, texts: view.effects.texts, face, onPick: pickEffect, onCancel: cancelEffect }),
      h(
        'div',
        { class: 'cards-actions' },
        h('button', {
          type: 'button',
          class: 'button button--world cards-fight',
          'data-guide': 'cards-fight',
          text: t('Walcz'),
          disabled: !ready || Boolean(aiming) || Boolean(effectAim),
          onClick: (event) =>
            withButton(event.currentTarget, () =>
              orAgain(async () => {
                const goldBefore = state.character.gold;
                const answer = await call('POST', '/api/cards/turn', {
                  round: plan.round,
                  lines: plan.lines,
                  skill: plan.skill ? { card: plan.skill.card, target: plan.skill.target, type: plan.skill.type, swap: plan.skill.swap } : null,
                  effect: plan.effect ? { key: plan.effect.key, ...(plan.effect.target !== undefined && { target: plan.effect.target }) } : null,
                });
                playSound('swing');
                if (fx.on() && !gone) {
                  await foughtWithFx(answer, goldBefore);
                  return;
                }
                if (answer.end) {
                  ended = { ...answer.end, words: wordsFor(answer.end) };
                  playSound(answer.end.result === 'won' ? 'chest' : 'tick');
                }
                plan = null;
                apply(answer);
                // The end over the tab, Szczęsny's card back above it.
                if (answer.end) showTab();
              }),
            ),
        }),
        desktopLayout() && quickFinish(),
        desktopLayout() && giveUp(),
      ),
      // On a phone the bar at the bottom holds only "Walcz" (993).
      !desktopLayout() && h('div', { class: 'cards-actions cards-actions--more' }, quickFinish(), giveUp()),
      roundAccount(match),
    );
  }

  // --- The tab -------------------------------------------------------------

  // The Karty's three pages as squares (#354), „Otwórz pakiety” with a dot
  // while a pack found waits to be opened.
  function cardsDoors() {
    const found = view.pack?.found > 0 && !view.pack.empty ? filled(view.texts.pack.found, { count: formatNumber(view.pack.found) }) : null;
    const doors = [
      { id: 'play', art: 'cards-play', name: t('Rozegraj partie'), hash: PLAY },
      { id: 'packs', art: 'cards-packs', name: t('Otwórz pakiety'), hash: PACKS, dot: found },
      { id: 'deck', art: 'cards-deck', name: t('Ułóż talię'), hash: DECK },
    ];
    return squareDoors(doors, { label: t('Karty'), guide: 'cards-door', open: open ?? (() => {}) });
  }

  // The page of a Karty's part (#354): the board, Szczęsny's tiers with the
  // deck played (938) over them, the packs, or the deck with the hero's
  // card. Before Szczęsny's starter deck, every page offers it.
  function pageBody() {
    if (!view.starter) return [elsewhere(), tableHead(), page === 'board' && h('section', { class: 'card' }, howItWorks(null, view.texts.rules))];
    if (page === 'play') {
      if (own(view.match)) return [endCard(), matchCard()];
      return [
        endCard(),
        elsewhere(),
        h('div', { class: 'cards-play-head' }, plaque(), deckSlotsRow(view.decks, { onPlay: apply, label: t('Twoja talia') })),
        tiersCard(),
      ];
    }
    if (page === 'packs') return [elsewhere(), packCard()];
    if (page === 'deck') return building ? [builder()] : [elsewhere(), deckCard(), heroCard(view.hero)];
    // The Karty's board: its three squares first, in sight at once on a
    // phone, Szczęsny's table under them.
    return [elsewhere(), cardsDoors(), tableHead(), h('section', { class: 'card' }, howItWorks(null, view.texts.rules))];
  }

  function render() {
    // The live match draws its table itself (card-duel.js), on the page
    // „Rozegraj partie” (#354).
    if (duel.on() && page === 'play') return;
    // While the table's motion plays, the redraw waits for its end.
    if (fx.holding()) {
      deferred = true;
      return;
    }
    clearTimeout(timer);
    if (failure) {
      holder.replaceChildren(systemPanel(failure.message));
      return;
    }
    if (!view) {
      holder.replaceChildren(h('p', { class: 'muted', text: t('Wczytywanie kart…') }));
      return;
    }
    let body;
    if (resident) body = own(view.match) ? [endCard(), matchCard()] : [endCard(), residentSection()];
    else body = pageBody();
    fx.cancelFlights();
    holder.replaceChildren(h('div', { class: `stack cards-tab${fx.on() ? ' cfx-on' : ''}` }, body));
    // The table takes the whole tab while a match is on: the Salon's
    // resident card folds away, and at a resident's table its card and its
    // services (screens/settlement.js).
    if (playing() !== wasPlaying) {
      wasPlaying = playing();
      onLayout();
    }
    // A new day: the counters and rewards are asked again.
    if (view.endsAt) timer = setTimeout(load, Math.max(5000, view.endsAt - serverNow() + 60000));
  }

  render();
  load();
  return {
    refresh: () => {
      if (!gone) render();
    },
    // Another page of the Karty's (#354; casino.js): what a page held stays
    // with it, the deck being laid, a pack's cards and a match's end; on the
    // page of the matches, the live match's table (card-duel.js).
    go(next) {
      if (gone) return;
      if (next !== page) {
        if (page === 'deck') building = false;
        if (page === 'packs') opened = null;
        if (page === 'play') ended = null;
        page = next;
      }
      render();
      if (page === 'play') duel.visit();
    },
    playing,
    unmount() {
      gone = true;
      clearTimeout(timer);
      fx.stop();
      duel.unmount();
      unwatch();
    },
  };
}

// The cards an exploration, a room of the Labirynt or a profession's work
// left, in its report (hunts.js, labyrinth.js, the professions' claims):
// each card's face small, new or with its level now, each pack of cards
// found instead (16.11.2026) as its backs, to open in the Salon's tab, and
// the way there.
export function droppedCardsSection(cards) {
  if (!cards?.length) return null;
  const packRow = (pack) =>
    h(
      'li',
      { class: 'cards-dropped-row' },
      h('span', { class: 'cards-pack-backs cards-dropped-pack', 'aria-hidden': 'true' }, Array.from({ length: pack.cards }, () => h('span', { class: 'cards-back' }))),
      h('span', { class: 'craft-text' }, h('span', { class: 'item-name', text: pack.name }), h('span', { class: 'item-meta', text: t('{cards} do otwarcia w Salonie Gier', { cards: countOf(pack.cards, 'karta', 'karty', 'kart') }) })),
    );
  const section = h(
    'section',
    { class: 'report-section', 'aria-labelledby': 'cards-title', 'data-guide': 'report-cards' },
    h('h2', { class: 'section-title section-title--art', id: 'cards-title' }, icon('dice', { size: 20 }), t('Karty ({count})', { count: cards.length })),
    h(
      'ul',
      { class: 'cards-dropped' },
      cards.map((card) =>
        card.pack
          ? packRow(card)
          : h(
              'li',
              { class: 'cards-dropped-row' },
              cardFace(card, { compact: true, label: card.name }),
              h(
                'span',
                { class: 'craft-text' },
                h('span', { class: 'item-name', vars: { '--rarity': card.color }, text: card.name }),
                h('span', { class: 'item-meta', text: card.fresh ? t('Nowa karta · {rarity}', { rarity: card.rarityName }) : t('Karta na poziomie {level} · {rarity}', { level: card.level, rarity: card.rarityName }) }),
              ),
            ),
      ),
    ),
    h('a', { class: 'button button--world', href: cards.some((card) => card.pack) ? PACKS : CARDS, text: t('Talia Systemu w Salonie Gier') }),
  );
  // With the animations on, the cards turn face up once in sight.
  fxDroppedCards(section);
  return section;
}
