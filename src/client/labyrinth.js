// The Labirynt Systemu (src/server/labyrinth.js; DECISIONS.md, "Labirynt
// Systemu i Rdzeń", 850–866), from character level 30, where the game has it
// on. Two faces of one Labirynt:
//
// - its entrance, the first tab of the Sala prób in the Osada (the author:
//   "można by podzielic Salę Prób w Osadzie - na zakładkę Labiryntu i samych
//   Prób", screens/settlement.js): the day's level over its picture, the
//   levels of the day, the way in, the fighters' HP and the day's rewards,
//   all on one screen;
// - its board, a screen of its own over the whole page (#/labirynt; the
//   author, 13.11.2026: "tu miała się otwierać osobna plansza ... a nie takie
//   gówienko", "dużo scrollowania, nieintuicyjne"): the level's rooms as
//   stone platforms on the floor of an underground hall, from the entrance
//   at the bottom to the guardian at the top, with what waits on each (the
//   creatures of a fight, an elite, the guardian; a chest, a spring, an
//   altar, the merchant), the roads between them, the party's figure where
//   it stands and the rooms it may enter lit. A tap on a lit room tells what
//   waits there and enters it; the figure walks there and the result comes:
//   a fight's report first, on its own screen (unless "Raport walki od
//   razu" is off), then on the board the fight's result, a spring's
//   healing, the choice of a blessing (after an elite, a guardian, at an
//   altar) and the merchant's wares in a sheet before the player's eyes,
//   and a new level after a guardian. „Idź dalej sam” (1492 A), from the
//   character's level 100 (#391, #398), walks the party through the whole
//   Labirynt on its own and sums the rooms passed up in one sheet. The fighters, the
//   blessings, the rewards and the rules are a tap away at the bottom of a
//   phone's screen, and beside the board on a computer's.
//
// The words are shown in the page's language (t(), i18n.js). The narrator's
// Labirynt chapter (878, narrator.js) points at the entrance's way in, its
// fighters, the day's levels and its rewards by their `data-guide` marks.
//
// The Osada's place screen mounts the entrance once and keeps it while it
// redraws itself, as the Salon Gier's (casino.js), so a redraw never asks the
// server again.

import { companionFace, companionWalkerSheet, goldArt, labyrinthArt, monsterSprite, portraitFace, roomPlaceholder, walkerSheet } from './art.js';
import { bulkSheet } from './bulk.js';
import { characterLook } from './cosmetics.js';
import { fill, h, icon } from './dom.js';
import { formatCompact, formatNumber, formatShort } from './format.js';
import { t } from './i18n.js';
import { ambientMist, ambientMotes, blessingTaken, dealChoices, diveIn, flyOver, glideScroll, guardianGate, introDue, roomEffect, walkTrail } from './labyrinth-fx.js';
import { WHOLE_MOST, wholeStep } from './labyrinth-walk.js';
import { motionOn } from './motion.js';
import { call, isUnlocked, reportCache, serverNow, state, unlockInfo } from './state.js';
import { closeSheet, confirmAction, howItWorks, meter, openSheet, systemLink, systemPanel, withButton } from './ui.js';

// The size of a room's picture in the sheets.
const ROOM_ART = 32;
// The entrance's address in the Sala prób, where the board's "Wyjdź" leads.
export const LABYRINTH_ENTRANCE = '#/osada/trial-hall/labyrinth';
export const LABYRINTH_BOARD = '#/labirynt';
// How long the party's figure walks from one platform to the next, in ms.
const WALK_MS = 650;

// The address the player came to the Labirynt from (the Sala prób, whose
// first tab is the Labirynt's entrance, or the board), where the board's
// „Wyjdź” leads once the whole Labirynt of the day is done, Piekielny too
// (the author, 20.12.2026: „przycisk Wyjdź wracający do poprzedniej
// zakładki (czyli zwykle Osady)”); the Osada when the game opened right on
// the Labirynt.
const OSADA = '#/osada';
const inLabyrinth = (hash) => hash === LABYRINTH_BOARD || hash.startsWith('#/osada/trial-hall');
let cameFrom = null;
// The address before the last change, kept here: the game fires its own
// hashchange events after pushState (history.js), and they carry no old
// and new addresses.
let lastHash = globalThis.location?.hash ?? '';
// In the browser only: the tests load this file without a window.
globalThis.window?.addEventListener('hashchange', () => {
  const hash = location.hash;
  if (inLabyrinth(hash) && !inLabyrinth(lastHash)) cameFrom = lastHash || null;
  lastHash = hash;
});

// "Raport walki od razu" (the author, 19.11.2026: „żeby automatycznie
// otwierał się raport walki każdej, który można wyłączyć lub pominąć a
// pozniej dopiero cala reszta blogoslawienstwa itp.”): every fight of the
// Labirynt opens its report first, and its result, the blessing's choice
// and a new level come on the board after it. On unless turned off on the
// report's screen (screens/report.js); kept in this browser.
const REPORT_KEY = 'wzrost.labyrinth-report';
let reportFirst = readReportFirst();

function readReportFirst() {
  try {
    return localStorage.getItem(REPORT_KEY) !== 'off';
  } catch {
    return true;
  }
}

export const labyrinthReportOn = () => reportFirst;

export function setLabyrinthReport(value) {
  reportFirst = value;
  try {
    localStorage.setItem(REPORT_KEY, value ? 'on' : 'off');
  } catch {
    // Without storage the choice lasts until the page is closed.
  }
}

// The result of the room whose fight's report opened first: it waits for
// the board, the next time it shows (the report closed or skipped), for
// the character and the day it came in.
let waiting = null;
const waitingKey = (labyrinth) => `${state.character?.id}:${labyrinth.day}`;

function takeWaiting(labyrinth) {
  const found = waiting;
  waiting = null;
  return found?.key === waitingKey(labyrinth) ? found : null;
}

// The danger of a fight room against the party as it is now (899 A, the
// server's roomDanger): the ring's colour, its name and words.
const DANGER = {
  get easy() {
    return { name: t('łatwa walka'), text: t('Łatwa walka: Twoja drużyna powinna poradzić sobie bez problemu.') };
  },
  get even() {
    return { name: t('wyrównana walka'), text: t('Wyrównana walka: Twoja drużyna raczej wygra, ale może stracić sporo HP.') };
  },
  get deadly() {
    return { name: t('groźna walka'), text: t('Groźna walka: Twoja drużyna może przegrać, a po porażce System wyprowadzi ją z Labiryntu.') };
  },
};

// The fight of a room's report as the playback takes it (as the report's
// screen plays it, screens/report.js), or null.
function playback(report) {
  const fight = report?.fights?.[0];
  return fight?.events ? { allies: fight.allies, enemies: fight.enemies, events: fight.events, won: fight.won } : null;
}

// The entrance in the Sala prób.
export function mountLabyrinth(container, { navigate }) {
  return mountView(container, { navigate, board: false });
}

// The board, a screen of its own (app.js, #/labirynt).
export function mountLabyrinthBoard(container, { navigate }) {
  return mountView(container, { navigate, board: true });
}

function mountView(container, { navigate, board }) {
  let view = null;
  let gone = false;
  // The platform the party's figure stood on before the last room was
  // entered, as [x %, y %] of the board, for its walk to the new one.
  let walkFrom = null;
  // The guardian's gate on the board last drawn (#390, 1889):
  // its level and whether it stood open, so that it swings open before the
  // eyes as the party reaches the row before the guardian.
  let gateWas = null;
  // The fight's result under a blessing's choice (resultSheet), shown again
  // once the blessing is chosen.
  let afterChoice = null;
  let clock = null;
  // „Idź dalej sam” (1492 A) on its way: the board takes no taps on rooms.
  let walkingOn = false;
  // A room's end playing on the board (#390): the board is not
  // drawn again under it.
  let effectOn = false;
  // The end of the Labirynt for today (a fight lost, the last guardian
  // beaten) waits under the board until that end has played (#390, 1883 and
  // 1887).
  let holdOver = false;
  // When the guardian's gate, swinging open on the board, is open (#390,
  // 1889): the room's sheet waits for it.
  let gateSwingEnd = 0;

  function show(message) {
    if (gone) return;
    if (message) {
      fill(container, board ? boardMessage(message) : systemPanel(message));
      return;
    }
    if (board) {
      fill(container, boardView());
      return;
    }
    fill(container, hero(), entryCard(), aboutCard());
  }

  const levelOf = () => view.levels[view.level - 1];
  const roomRule = (type) => view.rooms.find((room) => room.id === type);
  const fightRoom = (type) => type === 'fight' || type === 'elite' || type === 'guardian';

  // The day's level over its picture (art/places/labyrinth.png, Piekielny's
  // its own), the picture itself the way onto the board, and the levels of
  // the day, the cleared ones ticked.
  function hero() {
    const hell = levelOf().hell;
    const started = view.started && !view.over;
    const label = view.over
      ? t('Zobacz planszę')
      : view.pending
        ? t('Wróć do Labiryntu: czeka wybór')
        : started
          ? t('Wróć do Labiryntu')
          : t('Wejdź do Labiryntu');
    const head = h(
      'a',
      { class: `tower-head tower-head--art labyrinth-head labyrinth-door${view.over ? ' labyrinth-door--over' : ''}`, href: LABYRINTH_BOARD, 'data-guide': 'labyrinth-map' },
      h('div', { class: 'labyrinth-head-text' }, h('h2', { class: 'card-title', text: t('Labirynt Systemu') }), h('p', { class: 'labyrinth-level', text: levelOf().name })),
      h('span', { class: 'labyrinth-door-label' }, icon(view.over ? 'eye' : 'swords', { size: 18 }), h('span', { text: label })),
    );
    head.style.setProperty('--place-art', `url("/art/places/${hell ? 'labyrinth-hell' : 'labyrinth'}.png")`);
    // 1880 (#390): through the picture's door onto the board, with the
    // game's animations on.
    if (motionOn()) {
      head.addEventListener('click', (event) => {
        if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey) return;
        event.preventDefault();
        diveIn(head, () => navigate(LABYRINTH_BOARD));
      });
    }
    return h(
      'section',
      { class: `card tower-card labyrinth-hero${hell ? ' labyrinth-hero--hell' : ''}`, 'aria-label': t('Labirynt Systemu') },
      head,
      overLine(),
      levelSteps(),
      behindLine(),
      h('p', { class: 'muted small', text: t('Stwory na poziomie {level}. Nowy Labirynt o północy.', { level: view.charLevel }) }),
    );
  }

  // After the Labirynt started again (the author, 24.11.2026: „Niech
  // restartowanie Labiryntu dodatkowo po porażce nie daje nagród (poza
  // błogosławieństwami) aż do momentu w którym się przegrało, ale za to niech
  // będzie darmowe”), while the party is still before the place of the defeat.
  const spentWords = () => t('Do miejsca porażki komnaty nie dają nagród, tylko błogosławieństwa.');
  const behindLine = () => view.behind && h('p', { class: 'labyrinth-spent-note' }, spentMark(), h('span', { text: spentWords() }));

  // A coin struck through: a room that gives no rewards.
  const spentMark = () => h('span', { class: 'lab-spent-mark', 'aria-hidden': 'true' }, goldArt(14));

  function levelSteps() {
    return h(
      'ol',
      { class: 'labyrinth-steps', 'aria-label': t('Poziomy Labiryntu'), 'data-guide': board ? null : 'labyrinth-steps' },
      view.levels.map((level) =>
        h(
          'li',
          {
            class: ['labyrinth-step', level.cleared && 'labyrinth-step--cleared', level.number === view.level && !view.over && 'labyrinth-step--here', level.hell && 'labyrinth-step--hell', !level.open && 'labyrinth-step--shut']
              .filter(Boolean)
              .join(' '),
          },
          level.cleared && icon('check', { size: 14 }),
          h('span', { text: level.hell ? level.name : String(level.number) }),
        ),
      ),
    );
  }

  // The fighters and the day's rewards, on the entrance.
  function entryCard() {
    return h(
      'section',
      { class: 'card labyrinth-entry', 'aria-label': t('Drużyna i zdobyte nagrody') },
      h('div', { class: 'labyrinth-entry-party', 'data-guide': 'labyrinth-party' }, h('h3', { class: 'labyrinth-subtitle', text: t('Drużyna') }), fighterRow()),
      h('div', { class: 'labyrinth-entry-gains', 'data-guide': 'labyrinth-gains' }, h('h3', { class: 'labyrinth-subtitle', text: t('Zdobyte dziś') }), gainsRow(true)),
      gainsNote(),
    );
  }

  function overLine() {
    if (!view.over) return null;
    if (view.over === 'done') return h('p', { class: 'labyrinth-over', text: doneWords() });
    return [h('p', { class: 'labyrinth-over', text: t('Walka przegrana. Zdobyte nagrody już masz.') }), resetPart()];
  }

  // The whole Labirynt of the day done, Piekielny too: the words, and on
  // the board the way back where the player came from.
  const doneWords = () => t('Labirynt zakończony. Nowy o północy.');
  const leaveButton = () => h('button', { type: 'button', class: 'button button--system button--small', text: t('Wyjdź'), onClick: () => navigate(cameFrom ?? OSADA) });

  // After a fight lost: the Labirynt from its first level again, once a day
  // (the author, 13.11.2026), for free, its rooms up to the place of the
  // defeat giving only blessings (24.11.2026), asked before it starts.
  function resetPart() {
    const reset = view.reset;
    if (!reset) return null;
    if (reset.left <= 0) return h('p', { class: 'muted small labyrinth-reset-note', text: t('Dziś Labirynt był już zaczęty od nowa. Nowy o północy.') });
    const button = h('button', {
      type: 'button',
      class: 'button button--system button--small labyrinth-reset',
      text: t('Zacznij od nowa za darmo'),
      onClick: (event) =>
        withButton(event.currentTarget, async () => {
          const sure = await confirmAction({
            title: t('Zacząć Labirynt od nowa?'),
            text: t('Drużyna wraca na 1. poziom tej samej mapy, z pełnym HP i bez błogosławieństw. Do miejsca porażki komnaty nie dają nagród, tylko błogosławieństwa, a dalej znowu jak zwykle. Zdobyte dziś nagrody zostają. Od nowa można zacząć za darmo, raz dziennie i tylko po przegranej walce.'),
            confirmLabel: t('Zacznij od nowa'),
          });
          if (sure) await act('/api/labyrinth/reset', {});
        }),
    });
    return h('div', { class: 'labyrinth-reset-part' }, button, h('p', { class: 'muted small labyrinth-reset-note', text: spentWords() }));
  }

  // The fighters' small portraits with their HP, in a row.
  function fighterRow() {
    return h(
      'div',
      { class: 'labyrinth-fighters' },
      view.fighters.map((fighter) => {
        const share = fighter.maxHp > 0 ? Math.max(0, Math.min(1, fighter.hp / fighter.maxHp)) : 0;
        const bar = h('span', { class: 'labyrinth-fighter-bar' }, h('span', { class: 'labyrinth-fighter-fill' }));
        bar.firstChild.style.width = `${Math.round(share * 100)}%`;
        return h(
          'span',
          { class: `labyrinth-fighter${fighter.hp <= 0 ? ' labyrinth-fighter--down' : ''}`, title: `${fighter.name}: ${formatNumber(fighter.hp)} / ${formatNumber(fighter.maxHp)} HP` },
          h('span', { class: 'labyrinth-fighter-face' }, fighterFace(fighter)),
          bar,
          h('span', { class: 'labyrinth-fighter-hp', text: `${Math.round(share * 100)}%` }),
        );
      }),
    );
  }

  // A fighter's face in its round icon: the character's portrait in its
  // look and skin tone, a companion's own bust, each scaled down to the
  // head and shoulders with the face in the circle's middle (the author:
  // „W Labiryncie też w ikonce daj zmniejszone popiersie i wycentruj
  // ikonkę portretu postaci bo np. u Łowcy ucina twarz”).
  function fighterFace(fighter) {
    if (fighter.companion) return companionFace(fighter.classId, fighter.appearance, fighter.form) ?? icon('person', { size: 20 });
    // In the look the character wears (cosmetics.js characterLook).
    const { skin, evolution, outfit } = characterLook(state.character);
    return portraitFace(fighter.classId, fighter.appearance, { skin, evolution, outfit }) ?? icon('person', { size: 20 });
  }

  // The day's rewards so far, in one row; `compact`, the big numbers short
  // ("48,2 tys."), the whole ones in their boxes' titles.
  function gainsRow(compact = false) {
    const { xp, gold, shards, artifacts } = view.gains;
    const number = compact ? formatCompact : formatNumber;
    // In the entrance's compact row the names stay for screen readers only.
    const cell = (art, label, value, whole = value) =>
      h('span', { class: 'labyrinth-gain', title: `${label}: ${whole}` }, art, h('span', { class: 'labyrinth-gain-value', text: value }), h('span', { class: `labyrinth-gain-label${compact ? ' visually-hidden' : ''}`, text: label }));
    // Millions need more than a phone's quarter of a window (styles.css).
    const long = !compact && Math.max(xp, gold, shards) >= 1e6;
    return h(
      'div',
      { class: `labyrinth-gains-row${long ? ' labyrinth-gains-row--long' : ''}` },
      cell(icon('star', { size: 18 }), t('XP postaci'), `+${number(xp)}`, `+${formatNumber(xp)}`),
      cell(goldArt(18), t('Złoto'), `+${number(gold)}`, `+${formatNumber(gold)}`),
      cell(labyrinthArt('shards', 18, icon('core', { size: 18 })), t('Odłamki Rdzenia'), `+${formatNumber(shards)}`),
      cell(labyrinthArt('artifact-fire', 18, icon('core', { size: 18 })), t('Artefakty'), formatNumber(artifacts)),
    );
  }

  const coreLine = () => (isUnlocked('core') ? systemLink('#/postac/rdzen', t('Do Rdzenia')) : h('p', { class: 'muted small', text: t('Rdzeń otworzy się, gdy postać pokona pierwszego strażnika Labiryntu.') }));

  // Where the day's rewards are (940, the author, 14.11.2026: "powinna być
  // opcja odbioru nagród"; a player asked whether the rewards shown after
  // the Piekielny lost could still be taken): they come at once, room by
  // room, and only the Artefakty wait, in the Skrytka Rdzenia, to be
  // absorbed; the button takes the player there.
  function gainsNote() {
    const { xp, gold, shards, artifacts } = view.gains;
    const text =
      xp + gold + shards + artifacts === 0
        ? t('Nagrody przychodzą od razu, po każdej zdobytej komnacie.')
        : view.waiting > 0
          ? t('PD, złoto i Odłamki już masz. Artefakty czekają w Skrytce Rdzenia.')
          : t('Wszystko już masz: PD i złoto u postaci, a Odłamki i Artefakty w Rdzeniu.');
    // Once the whole Labirynt is done, only the words: no way to the Rdzeń
    // („Wyłącz odnośnik "Odbierz artefakty" jak ktoś skończy cały
    // Labirynt także Piekielny”, the author, 20.12.2026).
    if (view.over === 'done') return [h('p', { class: 'muted small labyrinth-gains-note', text })];
    return [h('p', { class: 'muted small labyrinth-gains-note', text }), view.waiting > 0 ? claimLink() : coreLine()];
  }

  // The Artefakty of the Skrytka Rdzenia, the Rdzeń opened at them.
  const claimLink = () => {
    const link = systemLink('#/postac/rdzen/skrytka', t('Odbierz Artefakty: {count}', { count: formatNumber(view.waiting) }));
    link.classList.add('labyrinth-claim');
    return link;
  };

  function aboutCard() {
    return h('section', { class: 'card towers-intro' }, about());
  }

  const about = () =>
    howItWorks(t('Codziennie nowy Labirynt: trzy poziomy, a po trzecim tego samego dnia Piekielny. Mapa jest ta sama dla wszystkich.'), [
      t(
        'Wchodzi postać i do dwóch towarzyszy z Kwater, jak na wyprawę, o każdej porze, także w czasie wyprawy i pracy w profesji. Poziom to sześć rzędów komnat i strażnik na końcu; z komnaty prowadzą drogi do dwóch albo trzech komnat następnego rzędu. HP przechodzi z walki do walki, bez mikstur. Gdy walka nie zostanie wygrana, System wyprowadza drużynę z Labiryntu. Nagrody przychodzą od razu, po każdej zdobytej komnacie, więc nic nie przepada. Za zwykłą walkę zgarniesz PD i złoto, za elitę i skarb Odłamki Rdzenia i złoto, a za strażnika Artefakt do Rdzenia. Po elicie, strażniku i na ołtarzu wybierasz jedno z trzech błogosławieństw, które działa do końca dnia. Postęp przepada o północy.',
      ),
      t('Siła stworów zależy tylko od poziomu klasy, z jakim zaczynasz dzień w Labiryncie, i jest taka sama dla każdego na tym poziomie. Twoją przewagą są ekwipunek, Rdzeń, towarzysze, błogosławieństwa, HP zachowane po drodze i dobrze wybrana droga.'),
      t('Od 2. poziomu na planszy bywają silne komnaty: zwykła walka, ale z dużo mocniejszymi stworami, zwykle z czerwoną obwódką. W rzędzie jest najwyżej jedna, więc zawsze da się ją ominąć, a przed wejściem do niej gra zapyta, czy na pewno chcesz wejść.'),
      t('Za pierwsze dziś ukończenie poziomu, czyli pokonanie jego strażnika, zgarniesz dodatkowo Odłamki Rdzenia i złoto: im dalszy poziom, tym więcej, a najwięcej za 3. poziom i Piekielny.'),
      t('Po przegranej walce Labirynt można raz dziennie zacząć od nowa, za darmo. Do miejsca porażki komnaty nie dają nagród, tylko błogosławieństwa.'),
      // „Idź dalej sam” (#391, #398), with the level it works from and the
      // merchant's healing threshold from the data (labyrinth.json walk).
      ...(view?.walk
        ? [
            t('Od {level}. poziomu postaci działa przycisk „Idź dalej sam”: drużyna sama przechodzi cały Labirynt najbezpieczniejszą drogą. Wybiera komnaty bez walki albo z najłatwiejszymi walkami i omija silne komnaty, walczy też ze strażnikami, a w groźną walkę wchodzi, gdy nie ma innej drogi. Sama wybiera błogosławieństwa, a u kupca kupuje leczenie, gdy ktoś w drużynie ma mniej niż {share}% HP, i wybór błogosławieństwa, gdy wystarcza złota. Staje dopiero, gdy Labirynt na dziś się skończy, a na koniec dostajesz podsumowanie przebytych komnat.', {
              level: view.walk.from,
              share: Math.round(view.walk.healBelow * 100),
            }),
            t('Przycisk „Co najpierw?” obok pozwala wybrać komnaty, na których Ci zależy, np. najpierw elity, a potem skarby. Drużyna idzie wtedy drogą, na której jest ich najwięcej.'),
          ]
        : []),
    ]);

  // ---- The board ----------------------------------------------------------

  // A refusal on the board's own background, with the way out.
  function boardMessage(message) {
    return h('div', { class: 'lab-board' }, boardBar(false), h('div', { class: 'lab-board-message' }, systemPanel(message)));
  }

  function boardView() {
    const hell = levelOf().hell;
    clearInterval(clock);
    // The board's looks from #390: the roads of stone slabs (1888), and the
    // guardian breathing with the game's animations on (1879).
    const looks = ['lab-board--stone-roads', motionOn() && 'lab-board--alive'].filter(Boolean);
    const root = h(
      'div',
      { class: ['lab-board', hell && 'lab-board--hell', ...looks].filter(Boolean).join(' '), role: 'region', 'aria-label': t('Plansza Labiryntu') },
      boardBar(true),
      h('div', { class: 'lab-body' }, sideParty(), stage(), sideDay()),
      walkBar(),
      dock(),
    );
    return root;
  }

  // The bar over the board: the way out, the level, the time to the new
  // Labirynt and the gold for the merchant.
  function boardBar(withLevel) {
    const left = h('span', { class: 'lab-bar-clock' });
    const tick = () => {
      left.textContent = t('Nowy za {time}', { time: untilMidnight(serverNow()) });
    };
    if (withLevel) {
      tick();
      clock = setInterval(() => (gone ? clearInterval(clock) : tick()), 30000);
    }
    return h(
      'header',
      { class: 'lab-bar' },
      // Once the whole Labirynt is done, where the prompt's „Wyjdź” leads too.
      h('button', { type: 'button', class: 'lab-bar-back', onClick: () => navigate(view?.over === 'done' ? (cameFrom ?? OSADA) : LABYRINTH_ENTRANCE) }, icon('back', { size: 18 }), h('span', { text: t('Wyjdź') })),
      h(
        'div',
        { class: 'lab-bar-title' },
        h('span', { class: 'lab-bar-name', text: t('Labirynt Systemu') }),
        withLevel && h('span', { class: 'lab-bar-level' }, h('span', { text: levelOf().name }), h('span', { class: 'lab-bar-dot', 'aria-hidden': 'true', text: '·' }), left),
      ),
      h('span', { class: 'lab-bar-gold', title: t('Twoje złoto') }, goldArt(16), h('span', { text: formatShort(state.character.gold) })),
    );
  }

  // The board itself: the floor of the level's hall, the roads, the rooms on
  // their platforms and the party's figure, scrolled so that the party and
  // the rooms ahead are in sight.
  function stage() {
    const hell = levelOf().hell;
    const rows = view.map;
    const lanes = rows.length + 1 + GATE_LANES;
    const lane = (row) => rows.length - 1 - row + GATE_LANES; // the guardian's row at the top, the entrance below the first
    const y = (row) => laneY(lane(row), lanes);
    const x = (index, count) => 50 + (index - (count - 1) / 2) * (count > 2 ? 28 : 32);
    const floor = h('div', { class: 'lab-floor' });
    floor.style.setProperty('--lanes', String(lanes));
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', 'lab-roads');
    svg.setAttribute('viewBox', '0 0 100 100');
    svg.setAttribute('preserveAspectRatio', 'none');
    svg.setAttribute('aria-hidden', 'true');
    const taken = (row, index) => view.path[row] === index && row <= view.row;
    const road = (x1, y1, x2, y2, kind) => {
      const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
      line.setAttribute('x1', String(x1));
      line.setAttribute('y1', String(y1));
      line.setAttribute('x2', String(x2));
      line.setAttribute('y2', String(y2));
      line.setAttribute('class', `lab-road${kind ? ` lab-road--${kind}` : ''}`);
      line.setAttribute('vector-effect', 'non-scaling-stroke');
      svg.append(line);
    };
    // From the entrance to every room of the first row.
    const entrance = [50, laneY(lanes - 1, lanes)];
    rows[0].forEach((_, index) => {
      const walked = view.row >= 0 && view.path[0] === index;
      const open = view.row < 0 && view.reachable.includes(index);
      road(entrance[0], entrance[1], x(index, rows[0].length), y(0), walked ? 'walked' : open ? 'open' : view.row >= 0 ? 'past' : null);
    });
    rows.forEach((rooms, row) => {
      if (row + 1 >= rows.length) return;
      rooms.forEach((room, index) => {
        for (const next of room.links) {
          const walked = taken(row, index) && taken(row + 1, next);
          const open = row === view.row && index === view.room && view.reachable.includes(next);
          const past = row < view.row && !walked;
          road(x(index, rooms.length), y(row), x(next, rows[row + 1].length), y(row + 1), walked ? 'walked' : open ? 'open' : past ? 'past' : null);
        }
      });
    });
    // From the guardian's row down: a lower platform, nearer the eye, stands
    // over the one behind it.
    const tiles = rows.flatMap((rooms, row) => rooms.map((room, index) => tile(room, row, index, [x(index, rooms.length), y(row)]))).reverse();
    const here = view.row < 0 ? entrance : [x(view.room, rows[view.row].length), y(view.row)];
    const door = h('span', { class: 'lab-entrance', 'aria-hidden': 'true' });
    door.style.left = `${entrance[0]}%`;
    door.style.top = `${entrance[1]}%`;
    const party = partyFigure(here);
    // 1889 (#390): the guardian's gate behind its platform, its
    // doors open once the party may walk to the guardian (and after it), and
    // swinging open as the party's walk to the row before it ends.
    const top = rows.length - 1;
    const keeper = rows[top].findIndex((room) => room.type === 'guardian');
    const gateOpen = view.row >= top - 1 || view.over === 'done';
    const opening = gateOpen && gateWas?.level === view.level && gateWas.open === false;
    gateWas = { level: view.level, open: gateOpen };
    const gate = keeper >= 0 ? guardianGate([x(keeper, rows[top].length), y(top)], gateOpen, opening ? (walkFrom ? WALK_MS : 0) : null) : null;
    if (gate && opening && motionOn()) gateSwingEnd = performance.now() + (walkFrom ? WALK_MS : 0) + 1500;
    // 1879 (#390): the mist under the rooms, the motes over them.
    floor.append(...[ambientMist(hell), svg, gate, door, ...tiles, party, ambientMotes(hell)].filter(Boolean));
    const box = h('div', { class: 'lab-stage' }, floor);
    // Once on the page: the party's lane and the one ahead in sight.
    requestAnimationFrame(() => {
      const scrollFor = (point) => Math.max(0, floor.offsetHeight * Math.max(0, point[1] / 100 - 1 / lanes) - box.clientHeight * 0.45);
      const target = scrollFor(here);
      const from = walkFrom;
      // 1881 (#390): the level seen from above once a day, as the party
      // stands at its way in; 1882: the view after the party as it walks,
      // along a trail of light. Both with the game's animations on.
      const who = state.character.id;
      const mark = `${new Date(serverNow()).toDateString()}:${view.level}`;
      if (!walkingOn && !view.over && view.row < 0 && introDue(who, mark)) flyOver({ who, mark, box, floor, target });
      else if (from && motionOn()) {
        box.scrollTop = scrollFor(from);
        glideScroll(box, target, WALK_MS);
        walkTrail(floor, from, here, WALK_MS);
      } else box.scrollTop = target;
      walkIn(party, here);
    });
    return h('div', { class: 'lab-stage-wrap' }, box, prompt());
  }

  // A room on its platform: what waits there (the creatures of a fight, an
  // elite and the guardian, the piece of a chest, a spring, an altar, the
  // merchant), lit when the party may enter it, faded once behind it.
  function tile(room, row, index, [left, top]) {
    const here = row === view.row && index === view.room;
    const open = !walkingOn && !view.over && !view.pending && row === view.row + 1 && view.reachable.includes(index);
    const done = view.path[row] === index && row <= view.row;
    const past = row <= view.row && !done;
    const rule = roomRule(room.type);
    const guardian = room.type === 'guardian';
    const status = here ? t('tu stoi drużyna') : open ? t('można wejść') : done ? t('zdobyta') : past ? t('ominięta') : null;
    // The danger of a fight still ahead (899 A), the Odłamki of an elite or
    // a treasure not taken yet, and a coin struck through on a room before
    // the place of the defeat, which gives no rewards (24.11.2026).
    const ring = !here && !done && !past && DANGER[room.danger] ? room.danger : null;
    const shards = !here && !done && !past && room.shards > 0;
    const spent = !here && !done && !past && room.spent;
    const button = h(
      'button',
      {
        type: 'button',
        class: ['lab-tile', `lab-tile--${room.type}`, here && 'lab-tile--here', open && 'lab-tile--open', done && 'lab-tile--done', past && 'lab-tile--past', spent && 'lab-tile--spent'].filter(Boolean).join(' '),
        'aria-label': [
          rule?.name ?? room.type,
          room.foes?.length > 0 && room.foes.map((foe) => foe.name).join(', '),
          ring && DANGER[room.danger].name,
          shards && t('Odłamki Rdzenia: {count}', { count: room.shards }),
          spent && t('bez nagród'),
          status,
        ]
          .filter(Boolean)
          .join(', '),
        onClick: () => (open ? roomSheet(row, index, room) : roomInfo(room, row)),
      },
      h('span', { class: 'lab-tile-base', 'aria-hidden': 'true' }),
      ring && h('span', { class: `lab-tile-ring lab-tile-ring--${ring}`, 'aria-hidden': 'true' }),
      !here && !done && h('span', { class: `lab-tile-piece${fightRoom(room.type) && room.foes?.length > 0 ? '' : ' lab-tile-piece--art'}`, 'aria-hidden': 'true' }, piece(room)),
      !here && !done && room.foes?.length > 1 && h('span', { class: 'lab-tile-count', 'aria-hidden': 'true', text: `×${room.foes.length}` }),
      room.type === 'elite' && !done && !here && h('span', { class: 'lab-tile-mark', 'aria-hidden': 'true' }, icon('star', { size: 12 })),
      shards && h('span', { class: 'lab-tile-shards', 'aria-hidden': 'true' }, labyrinthArt('shards', 14, icon('core', { size: 12 })), formatNumber(room.shards)),
      spent && h('span', { class: 'lab-tile-spent' }, spentMark()),
      open && h('span', { class: 'lab-tile-name', text: rule?.name ?? room.type }),
      done && !here && h('span', { class: 'lab-tile-check', 'aria-hidden': 'true' }, icon('check', { size: 14 })),
    );
    button.style.left = `${left}%`;
    button.style.top = `${top}%`;
    if (guardian) button.style.setProperty('--tile-scale', '1.35');
    return button;
  }

  // What stands on a platform: the first creature of a room with a fight,
  // the room's own piece (art/labyrinth/piece-<type>.png) otherwise.
  function piece(room) {
    if (fightRoom(room.type) && room.foes?.length > 0) return monsterSprite(room.foes[0].monsterId) ?? roomPlaceholder(room.type);
    return labyrinthArt(`piece-${room.type}`, 64, roomPlaceholder(room.type));
  }

  // The party's figure: the character walking in its look and skin tone, or
  // its portrait in a ring for a look without a walk.
  function partyFigure([left, top]) {
    const character = state.character;
    const look = characterLook(character);
    const sheet = walkerSheet(look.classId, look.appearance, look.skin, look.evolution, look.outfit);
    const figure = h('span', { class: `lab-party${sheet ? '' : ' lab-party--face'}`, 'aria-label': t('Drużyna'), role: 'img' });
    if (sheet) figure.style.backgroundImage = `url("/${sheet}")`;
    else figure.append(h('span', { class: 'lab-party-face' }, fighterFace(view.fighters[0] ?? { classId: character.classId, appearance: character.appearance })));
    const mates = view.fighters.filter((fighter) => fighter.companion);
    mates.slice(0, 2).forEach((mate, number) => {
      const own = companionWalkerSheet(mate.classId, mate.appearance, mate.form);
      if (!own) return;
      const follower = h('span', { class: `lab-party-mate lab-party-mate--${number + 1}`, 'aria-hidden': 'true' });
      follower.style.backgroundImage = `url("/${own}")`;
      figure.append(follower);
    });
    figure.style.left = `${left}%`;
    figure.style.top = `${top}%`;
    return figure;
  }

  // The party's walk from the platform it left to the one it entered.
  function walkIn(figure, [left, top]) {
    const from = walkFrom;
    walkFrom = null;
    if (!from || !motionOn() || !figure.isConnected) return;
    const floor = figure.parentElement;
    const dx = ((from[0] - left) / 100) * floor.offsetWidth;
    const dy = ((from[1] - top) / 100) * floor.offsetHeight;
    figure.classList.add('lab-party--walking');
    if (dx > 0) figure.classList.add('lab-party--left');
    figure.animate([{ translate: `${dx}px ${dy}px` }, { translate: '0 0' }], { duration: WALK_MS, easing: 'ease-in-out' }).finished.then(
      () => figure.classList.remove('lab-party--walking', 'lab-party--left'),
      () => {},
    );
  }

  // Over the board: what to do now.
  function prompt() {
    if (view.over === 'done') return h('div', { class: `lab-prompt lab-prompt--over${holdOver ? ' lab-prompt--held' : ''}` }, h('p', { text: doneWords() }), h('div', { class: 'lab-prompt-actions' }, leaveButton()));
    if (view.over) {
      return h(
        'div',
        { class: `lab-prompt lab-prompt--over${holdOver ? ' lab-prompt--held' : ''}` },
        h('p', { text: t('Walka przegrana. Zdobyte nagrody już masz.') }),
        resetPart(),
        h(
          'div',
          { class: 'lab-prompt-actions' },
          view.waiting > 0 && claimLink(),
          h('button', { type: 'button', class: 'button button--system button--small', text: t('Wyjdź'), onClick: () => navigate(LABYRINTH_ENTRANCE) }),
        ),
      );
    }
    if (view.pending) {
      // While the party walks on its own (the whole walk, #391), it makes
      // the choice itself: no button to make it by hand in between.
      const choice = !walkingOn && h('button', { type: 'button', class: 'button button--system lab-prompt-choice', text: view.pending.kind === 'merchant' ? t('Kupiec czeka') : t('Wybierz błogosławieństwo'), onClick: choiceSheet });
      const walk = walkButton();
      return walk ? h('div', { class: 'lab-prompt lab-prompt--walk' }, choice, walk) : h('div', { class: 'lab-prompt' }, choice);
    }
    const hint = h('p', { class: 'lab-hint', text: view.row < 0 ? t('Stuknij świecącą komnatę, żeby do niej wejść.') : t('Wybierz następną komnatę.') });
    const walk = walkButton();
    if (walk) return h('div', { class: `lab-prompt lab-prompt--walk${view.behind ? ' lab-prompt--behind' : ''}` }, hint, view.behind && behindLine(), walk, orderButton());
    // After the Labirynt started again, before the place of the defeat.
    return view.behind ? h('div', { class: 'lab-prompt lab-prompt--behind' }, hint, behindLine()) : hint;
  }

  // On a phone and a tablet „Idź dalej sam” has a row of its own over the
  // bottom bar, clear of the board and of the party's figure at its foot;
  // on a computer, where the bar gives way to the panels, it stands beside
  // the hint (prompt) and this row is hidden (styles.css).
  function walkBar() {
    const walk = walkButton();
    return walk && h('div', { class: 'lab-walk-row' }, walk, orderButton());
  }

  // Whether „Idź dalej sam” works: from the character's level
  // walk.wholeFrom, as the server tells (#391; below it the button stands
  // locked, #398).
  const walkOpen = () => Boolean(view?.walk?.whole);

  // The walk's next step (wholeStep): a room, a blessing chosen, a ware
  // bought, or why it stops.
  const walkStep = () => wholeStep(view, state.character.gold);

  // „Idź dalej sam” (1492 A), while the party has something to do on its
  // own (walkStep) and while it walks. Below the level it works from it
  // stands locked, with that level (#398, the author, 16.12.2026: „W
  // Labiryncie Idź dalej sam miało być po prostu zablokowane do 100 poziomu
  // postaci”).
  function walkButton() {
    if (!walkingOn && 'stop' in walkStep()) return null;
    if (!walkOpen()) {
      if (!view.walk) return null;
      return h(
        'button',
        { type: 'button', class: 'button button--system button--small lab-walk lab-walk--locked', 'data-guide': 'labyrinth-walk', disabled: true },
        icon('lock', { size: 16 }),
        h('span', { text: t('Idź dalej sam: od {level}. poziomu postaci', { level: view.walk.from }) }),
      );
    }
    return h(
      'button',
      {
        type: 'button',
        class: 'button button--system button--small lab-walk',
        'data-guide': 'labyrinth-walk',
        disabled: walkingOn,
        onClick: (event) => withButton(event.currentTarget, walkOn),
      },
      icon('play', { size: 16 }),
      h('span', { text: walkingOn ? t('Drużyna idzie…') : t('Idź dalej sam') }),
    );
  }

  // „Co najpierw?” beside „Idź dalej sam” (the author, 24.12.2026, at a
  // player's proposal: „możliwość ustawiania priorytetu pod idź dalej sam w
  // labiryncie do zrobienia”): the rooms the party goes out of its way for.
  const orderButton = () =>
    walkOpen() && !walkingOn && h('button', { type: 'button', class: 'button button--world button--small lab-order', title: t('Co najpierw?'), 'aria-label': t('Co najpierw?'), onClick: orderSheet }, icon('gear', { size: 18 }), h('span', { text: t('Co najpierw?') }));

  // Its window: a tap puts a kind of room next in the order, another takes
  // it out. Kept with the character (setLabyrinthOrder on the server).
  function orderSheet() {
    let order = [...(view.walk.order ?? [])];
    const nameOf = (id) => roomRule(id)?.name ?? id;
    const tiles = view.rooms
      .filter((room) => room.id !== 'guardian')
      .map(({ id, name }) => {
        const place = h('span', { class: 'lab-order-place', 'aria-hidden': 'true' });
        const toggle = () => {
          order = order.includes(id) ? order.filter((one) => one !== id) : [...order, id];
          tell();
        };
        return { id, place, element: h('button', { type: 'button', class: 'lab-order-tile', onClick: toggle }, roomArt(id), h('span', { text: name }), place) };
      });
    const said = h('p', { class: 'sheet-text lab-order-said', 'aria-live': 'polite' });
    const none = h('button', {
      type: 'button',
      class: 'button button--world',
      text: t('Wyczyść'),
      onClick: () => {
        order = [];
        tell();
      },
    });
    function tell() {
      for (const { id, place, element } of tiles) {
        const at = order.indexOf(id);
        element.setAttribute('aria-pressed', String(at !== -1));
        place.textContent = at === -1 ? '' : String(at + 1);
      }
      none.disabled = order.length === 0;
      said.textContent = order.length > 0 ? t('Kolejność: {rooms}.', { rooms: order.map(nameOf).join(', ') }) : t('Teraz drużyna idzie najbezpieczniejszą drogą.');
    }
    const save = async () => {
      const kept = await call('POST', '/api/labyrinth/order', { order });
      view.walk = { ...view.walk, order: kept.order };
      closeSheet();
    };
    openSheet(
      h('h2', { class: 'sheet-title', text: t('Co najpierw?') }),
      h('p', { class: 'sheet-text', text: t('Stuknij komnaty, na których Ci zależy, od najważniejszej. Drużyna pójdzie drogą, na której jest ich najwięcej. Groźnych walk unika, dopóki ma inną drogę.') }),
      h('div', { class: 'lab-order-tiles' }, tiles.map((tile) => tile.element)),
      said,
      h('div', { class: 'lab-order-buttons' }, none, h('button', { type: 'button', class: 'button button--system', text: t('Zapisz'), onClick: (event) => withButton(event.currentTarget, save) })),
    );
    tell();
  }

  // The phone's bottom bar: the fighters with their HP, the blessings, the
  // day's rewards and the rules.
  function dock() {
    const count = view.blessings.reduce((sum, blessing) => sum + blessing.count, 0);
    const button = (iconName, label, onClick, badge) =>
      h('button', { type: 'button', class: 'lab-dock-button', 'aria-label': label, title: label, onClick }, icon(iconName, { size: 20 }), badge ? h('span', { class: 'lab-dock-badge', text: String(badge) }) : null, h('span', { class: 'lab-dock-label', text: label }));
    return h(
      'footer',
      { class: 'lab-dock' },
      h('button', { type: 'button', class: 'lab-dock-party', 'aria-label': t('Drużyna'), onClick: partySheet }, fighterRow()),
      h('div', { class: 'lab-dock-buttons' }, button('star', t('Błogosławieństwa'), blessingsSheet, count), button('coffer', t('Nagrody'), gainsSheet), button('book', t('Zasady'), rulesSheet)),
    );
  }

  // A computer's panels beside the board.
  function sideParty() {
    return h('aside', { class: 'lab-side lab-side--left' }, h('section', { class: 'card lab-side-card' }, partyParts()), h('section', { class: 'card lab-side-card' }, blessingParts()));
  }

  function sideDay() {
    return h(
      'aside',
      { class: 'lab-side lab-side--right' },
      h('section', { class: 'card lab-side-card' }, h('h2', { class: 'section-title', text: t('Poziomy dnia') }), levelSteps(), h('p', { class: 'muted small', text: t('Stwory na poziomie {level}. Nowy Labirynt o północy.', { level: view.charLevel }) })),
      h('section', { class: 'card lab-side-card' }, h('h2', { class: 'section-title', text: t('Zdobyte dziś') }), gainsRow(), gainsNote()),
      h('section', { class: 'card lab-side-card' }, legend(), about()),
    );
  }

  function partyParts() {
    const meters = view.fighters.map((fighter) => {
      const bar = meter({ label: fighter.companion ? fighter.name : t('{name} (postać)', { name: fighter.name }), value: fighter.hp, max: fighter.maxHp, kind: 'hp' });
      if (fighter.hp <= 0) bar.element.classList.add('meter--down');
      return bar.element;
    });
    return [h('h2', { class: 'section-title', text: t('Drużyna') }), meters, h('p', { class: 'muted small', text: t('Rany zostają między walkami. Leczą źródła, kupiec i niektóre błogosławieństwa.') })];
  }

  function blessingParts() {
    const list =
      view.blessings.length > 0
        ? h(
            'ul',
            { class: 'lab-blessing-list' },
            view.blessings.map((blessing) =>
              h('li', null, h('strong', { text: blessing.count > 1 ? `${blessing.name} ×${blessing.count}` : blessing.name }), h('span', { class: 'muted', text: blessing.text })),
            ),
          )
        : h('p', { class: 'muted small', text: t('Bez błogosławieństw. Zdobędziesz je po elicie, po strażniku i na ołtarzu.') });
    return [h('h2', { class: 'section-title', text: t('Błogosławieństwa') }), list];
  }

  // What the pieces on the board are.
  function legend() {
    const types = ['fight', 'elite', 'treasure', 'spring', 'altar', 'merchant', 'guardian'];
    return h(
      'ul',
      { class: 'lab-legend', 'aria-label': t('Komnaty') },
      h(
        'li',
        { class: 'lab-legend-danger' },
        h('span', { class: 'lab-danger-swatches', 'aria-hidden': 'true' }, Object.keys(DANGER).map((level) => h('span', { class: `lab-danger-swatch lab-danger-swatch--${level}` }))),
        h('span', null, h('strong', { text: t('Kolor obwódki') }), ' ', h('span', { class: 'muted', text: t('Pokazuje, jak trudna będzie walka dla Twojej drużyny: zielona to łatwa, żółta wyrównana, a czerwona groźna.') })),
      ),
      // After the Labirynt started again today: the coin struck through.
      view.lost && h('li', null, spentMark(), h('span', null, h('strong', { text: t('Przekreślona moneta') }), ' ', h('span', { class: 'muted', text: spentWords() }))),
      types.map((type) => {
        const rule = roomRule(type);
        return h('li', null, roomArt(type), h('span', null, h('strong', { text: rule?.name ?? type }), ' ', h('span', { class: 'muted', text: rule?.text ?? '' })));
      }),
    );
  }

  const partySheet = () => openSheet(partyParts());
  const blessingsSheet = () => openSheet(blessingParts());
  const gainsSheet = () => openSheet(h('h2', { class: 'sheet-title', text: t('Zdobyte dziś') }), gainsRow(), gainsNote());
  const rulesSheet = () => openSheet(h('h2', { class: 'sheet-title', text: t('Zasady Labiryntu') }), legend(), about());

  // ---- The sheets ---------------------------------------------------------

  // The choice in a sheet over the page; none waiting, the sheet closes.
  function choiceSheet() {
    if (!view?.pending) {
      closeSheet();
      return;
    }
    openSheet(pendingParts());
  }

  // The choice's title, words and buttons: three blessings (after an elite,
  // a guardian, at an altar), or the merchant's wares. It opens before the
  // player's eyes the moment it comes (the author, 12.11.2026: "powinny
  // pojawiać sie graczowi przed twarzą w labiryncie a nie ze musi scrollowac
  // na gore").
  function pendingParts() {
    const pending = view.pending;
    const choices = pending.choices.length > 0 && blessingChoices(pending.choices);
    if (pending.kind === 'blessing') {
      const title = { elite: t('Elita pokonana'), guardian: t('Strażnik pokonany'), altar: t('Ołtarz') }[pending.from] ?? t('Błogosławieństwo');
      return [h('h2', { class: 'sheet-title sheet-title--art' }, roomArt(['elite', 'guardian', 'altar'].includes(pending.from) ? pending.from : 'altar'), title), blessingPrompt(), choices];
    }
    const gold = state.character.gold;
    const ware = (what, label, price, bought) =>
      h('button', {
        type: 'button',
        class: 'button button--world labyrinth-ware',
        disabled: bought || gold < price || Boolean(choices),
        text: bought ? t('{label}: kupione', { label }) : t('{label}: {price} złota', { label, price: formatNumber(price) }),
        onClick: (event) => withButton(event.currentTarget, () => act('/api/labyrinth/merchant', { buy: what })),
      });
    return [
      h('h2', { class: 'sheet-title sheet-title--art' }, roomArt('merchant'), t('Kupiec Systemu')),
      h('p', { class: 'sheet-text', text: t('Kupiec sprzedaje każdą rzecz raz. Twoje złoto: {gold}.', { gold: formatNumber(gold) }) }),
      ware('heal', t('Leczenie wszystkich o {share}% maks. HP', { share: Math.round(pending.healShare * 100) }), pending.prices.heal, pending.heal),
      ware('blessing', t('Wybór błogosławieństwa'), pending.prices.blessing, pending.blessing),
      choices,
      !choices &&
        h('button', {
          type: 'button',
          class: 'button button--system',
          text: t('Idź dalej'),
          onClick: (event) => withButton(event.currentTarget, () => act('/api/labyrinth/merchant', { leave: true })),
        }),
    ];
  }

  const blessingPrompt = () => h('p', { class: 'sheet-text', text: t('Wybierz jedno z trzech błogosławieństw. Działa do końca dzisiejszego Labiryntu.') });

  function blessingChoices(choices) {
    const buttons = choices.map((blessing) =>
      h(
        'button',
        {
          type: 'button',
          class: 'labyrinth-blessing-option',
          onClick: (event) => {
            // 1886 (#390): the blessing taken flies to its button.
            const from = event.currentTarget.getBoundingClientRect();
            return withButton(event.currentTarget, async () => {
              await act('/api/labyrinth/blessing', { id: blessing.id });
              blessingTaken(container.querySelector('.lab-board'), from);
            });
          },
        },
        h('span', { class: 'labyrinth-blessing-name', text: blessing.name }),
        h('span', { class: 'labyrinth-blessing-text', text: blessing.text }),
      ),
    );
    // 1886 (#390): the three dealt one after another.
    requestAnimationFrame(() => dealChoices(buttons));
    return h('div', { class: 'labyrinth-blessings-choice' }, buttons);
  }

  // A room's picture (art/labyrinth/room-<type>.png), or its placeholder.
  const roomArt = (type) => labyrinthArt(`room-${type}`, ROOM_ART, roomPlaceholder(type));

  const foesLine = (room) =>
    room.foes?.length > 0 && h('p', { class: 'sheet-text', text: t('Przeciwnicy: {foes}.', { foes: room.foes.map((foe) => t('{name} (poz. {level})', { name: foe.name, level: foe.level })).join(', ') }) });

  // How the room's creatures stand against the party now (899 A), and the
  // Odłamki an elite or a treasure gives.
  const dangerLine = (room) =>
    DANGER[room.danger] && h('p', { class: `sheet-text lab-danger lab-danger--${room.danger}` }, h('span', { class: 'lab-danger-dot', 'aria-hidden': 'true' }), DANGER[room.danger].text);
  const shardsLine = (room) => room.shards > 0 && h('p', { class: 'sheet-text', text: t('Odłamki Rdzenia: {count}.', { count: formatNumber(room.shards) }) });
  // The guardian's room still ahead: the level's completion reward, while
  // it is still to be had today; a room before the place of the defeat: that
  // it gives no rewards.
  const rewardLine = (room, ahead) =>
    room.spent
      ? h('p', { class: 'sheet-text labyrinth-spent-note' }, spentMark(), h('span', { text: spentWords() }))
      : ahead && room.type === 'guardian' && view.completion && h('p', { class: 'sheet-text labyrinth-completion' }, labyrinthArt('shards', 18, icon('core', { size: 16 })), h('span', { text: view.completion.text }));

  // A room not open now: what it is, and who waits in it.
  function roomInfo(room, row) {
    const rule = roomRule(room.type);
    if (!rule) return;
    const ahead = row > view.row;
    openSheet(h('h2', { class: 'sheet-title sheet-title--art' }, roomArt(room.type), rule.name), h('p', { class: 'sheet-text', text: rule.text }), shardsLine(room), ahead && rewardLine(room, ahead), foesLine(room), dangerLine(room));
  }

  // A room open next: what waits there, and the way in.
  function roomSheet(row, index, room) {
    const rule = roomRule(room.type);
    openSheet(
      h('h2', { class: 'sheet-title sheet-title--art' }, roomArt(room.type), rule?.name ?? room.type),
      h('p', { class: 'sheet-text', text: rule?.text ?? '' }),
      shardsLine(room),
      rewardLine(room, true),
      foesLine(room),
      dangerLine(room),
      h(
        'div',
        { class: 'sheet-actions' },
        h('button', {
          type: 'button',
          class: 'button button--system',
          text: t('Wejdź'),
          onClick: (event) => withButton(event.currentTarget, () => (room.strong ? enterStrong(row, index) : enter(row, index))),
        }),
      ),
    );
  }

  // A strong room (1253 B) asks first, so that nobody walks in by accident
  // (the author, 26.11.2026: „I co zrobiłeś z Labiryntem, że teraz ludzie
  // padają jak muchy na pierwszym poziomie już”): „Wejdź” goes in, „Wybierz
  // inną” back to the board, to pick another room.
  async function enterStrong(row, index) {
    const sure = await confirmAction({
      title: t('Wejść do silnej komnaty?'),
      text: t('To silna komnata: stwory są tu kilka razy mocniejsze niż zwykle, a po porażce System wyprowadzi Twoją drużynę z Labiryntu.'),
      confirmLabel: t('Wejdź'),
      cancelLabel: t('Wybierz inną'),
    });
    if (sure) await enter(row, index);
  }

  async function enter(row, index) {
    const before = view;
    const result = await fresh(() => call('POST', '/api/labyrinth/room', { level: view.level, row, room: index }));
    if (result.report) reportCache.set(String(result.report.id), result.report);
    // A fight's report first ("Raport walki od razu"): its result, the
    // blessing's choice and the next level wait for the board (takeWaiting),
    // as the report closes or is skipped.
    const first = board && Boolean(result.report) && labyrinthReportOn();
    const sameLevel = result.labyrinth.level === before.level;
    // The figure walks from where it stood, on the same level's board; with
    // the report first also to the guardian beaten, on the level it cleared
    // (a player, 19.11.2026: after the guardian the game went straight to
    // the next level).
    if (board && (sameLevel || first)) walkFrom = standing(before);
    const walking = board && walkFrom !== null && motionOn();
    view = sameLevel || !first ? result.labyrinth : onGuardian(before, row, index, result.labyrinth);
    if (first) waiting = { key: waitingKey(result.labyrinth), room: result.room, report: result.report };
    holdOver = Boolean(board && result.labyrinth.over && motionOn());
    closeSheet();
    show();
    // The report, or the result, once the figure has reached the room (and
    // what the room ended with played on the board, #390).
    const then = async () => {
      if (gone) return;
      try {
        await boardEffect(before, row, index, result);
        const gateLeft = gateSwingEnd - performance.now();
        if (gateLeft > 0 && !gone) {
          effectOn = true;
          await new Promise((done) => setTimeout(done, gateLeft));
        }
      } finally {
        effectOn = false;
        holdOver = false;
        container.querySelector('.lab-prompt--held')?.classList.remove('lab-prompt--held');
      }
      if (gone) return;
      if (first) openReport(result.report);
      else resultSheet(result.room, result.report);
    };
    if (walking) setTimeout(then, WALK_MS);
    else then();
  }

  // What a room ended with, on the board before its report or its sheet
  // (#390, the proposals 1883–1887; roomEffect, labyrinth-fx.js).
  async function boardEffect(before, row, index, result) {
    const root = board && container.querySelector('.lab-board');
    if (!root) return;
    effectOn = true;
    try {
      await roomEffect(root, {
        room: result.room,
        foe: before.map[row]?.[index]?.foes?.[0] ?? null,
        before: before.fighters,
        after: result.labyrinth.fighters,
        levelName: before.levels[before.level - 1]?.name ?? '',
        gold: state.character.gold,
      });
    } finally {
      effectOn = false;
    }
  }

  // Where the party's figure stands on the board of `before`, as [x %, y %]:
  // where its walk to the next room starts.
  function standing(before) {
    const rows = before.map;
    const lanes = rows.length + 1 + GATE_LANES;
    const lane = (at) => rows.length - 1 - at + GATE_LANES;
    const x = (at, count) => 50 + (at - (count - 1) / 2) * (count > 2 ? 28 : 32);
    return before.row < 0 ? [50, laneY(lanes - 1, lanes)] : [x(before.room, rows[before.row].length), laneY(lane(before.row), lanes)];
  }

  // „Idź dalej sam” (1492 A, the author's choice on the review page,
  // 5.12.2026, at a player's proposal to make the daily tasks take less
  // time), from the character's level 100 (#391, #398): the party goes
  // through the whole Labirynt on its own (wholeStep, labyrinth-walk.js),
  // the safest way, the guardians and the deadly fights too, each room
  // entered as a tap on it would be, the figure walking on the board from
  // one to the next, the blessings chosen and the merchant's wares bought as
  // so many taps would, until the day's Labirynt is over or a fight is lost.
  // One sheet sums up the rooms passed (walkSheet), the choices it made in
  // the lines of their rooms; no report opens by itself, "Raport walki od
  // razu" or not.
  async function walkOn() {
    if (!walkOpen()) return;
    const passed = [];
    // The choices made before the walk's first room (one waiting when the
    // party set out), and the gold left at the merchant.
    const opening = [];
    let spent = 0;
    let error = null;
    walkingOn = true;
    show();
    try {
      for (let step = 0; step < WHOLE_MOST && !gone; step += 1) {
        const next = walkStep();
        if ('stop' in next) break;
        const before = view;
        if (!('room' in next)) {
          // A blessing chosen, a ware bought or the merchant left.
          let result;
          try {
            result = await fresh(() =>
              'blessing' in next ? call('POST', '/api/labyrinth/blessing', { id: next.blessing }) : call('POST', '/api/labyrinth/merchant', 'buy' in next ? { buy: next.buy } : { leave: true }),
            );
          } catch (caught) {
            error = caught;
            break;
          }
          view = result.labyrinth;
          if ('buy' in next) spent += before.pending.prices[next.buy];
          const line = choiceLine(before.pending, next);
          if (line) (passed.at(-1)?.lines ?? opening).push(line);
          if (!gone) show();
          continue;
        }
        let result;
        try {
          result = await fresh(() => call('POST', '/api/labyrinth/room', { level: before.level, row: before.row + 1, room: next.room }));
        } catch (caught) {
          error = caught;
          break;
        }
        if (result.report) reportCache.set(String(result.report.id), result.report);
        passed.push({ room: result.room, report: result.report ?? null, lines: [] });
        view = result.labyrinth;
        // On the same level the figure walks to the room; after a guardian
        // the next level's board shows, the party at its entrance.
        if (view.level === before.level) walkFrom = standing(before);
        if (!gone) show();
        // The figure reaches the room before the next one is entered, or
        // before the sheet opens.
        if (board && motionOn()) await new Promise((resolve) => setTimeout(resolve, WALK_MS));
      }
    } finally {
      walkingOn = false;
      if (!gone) show();
    }
    if (gone) return;
    if (passed.length === 0 && opening.length === 0) {
      if (error) throw error;
      return;
    }
    walkSheet(passed, error, { opening, spent });
  }

  // A choice of the whole walk, as a line of the walk's sheet: the blessing
  // taken, a ware bought with its price; nothing for the merchant left.
  function choiceLine(pending, move) {
    if ('blessing' in move) {
      const blessing = pending.choices.find((one) => one.id === move.blessing);
      return blessing && t('Błogosławieństwo: {name}.', { name: blessing.name });
    }
    if (!('buy' in move)) return null;
    const price = formatNumber(pending.prices[move.buy]);
    return move.buy === 'heal' ? t('Kupione leczenie za {price} złota.', { price }) : t('Kupiony wybór błogosławieństwa za {price} złota.', { price });
  }

  // The rooms „Idź dalej sam” passed in one sheet (bulk.js): each with its
  // picture, its name, a fight's result and what it gave, a fight with
  // „Obejrzyj walkę”; then the XP and gold of them all, the Odłamki
  // Rdzenia, and why the party stopped. The Artefakty of the guardians
  // stand over the rooms, the rarest first, each in its rarity's colour (a
  // moderator, 27.12.2026: „nie widać w podsumowaniu jakie rzadkości
  // wypadły”). A choice waiting comes before the
  // player's eyes once the sheet closes, as after a room entered by a tap.
  function walkSheet(passed, error, { opening = [], spent = 0 } = {}) {
    const sum = passed.reduce((all, { room }) => ({ xp: all.xp + room.gains.xp, gold: all.gold + room.gains.gold, shards: all.shards + room.gains.shards }), { xp: 0, gold: 0, shards: 0 });
    const rarity = (artifact) => state.content.rarities.findIndex((one) => one.id === artifact.rarity);
    const artifacts = passed.flatMap(({ room }) => room.artifact ?? []).sort((a, b) => rarity(b) - rarity(a) || b.sockets - a.sockets);
    bulkSheet({
      title: t('Przebyte komnaty'),
      finds: artifacts.length > 0 && h('div', { class: 'labyrinth-finds' }, h('h3', { class: 'labyrinth-finds-title', text: t('Zdobyte Artefakty') }), artifacts.map(artifactLine)),
      rows: passed.map(({ room, report, lines }) => passedRow(room, report, lines)),
      total: t('Razem: +{xp} XP, +{gold} złota.', { xp: formatNumber(sum.xp), gold: formatNumber(sum.gold) }),
      notes: [
        ...opening,
        sum.shards > 0 && t('Odłamki Rdzenia: +{count}.', { count: formatNumber(sum.shards) }),
        spent > 0 && t('Wydane u kupca: {gold} złota.', { gold: formatNumber(spent) }),
        stopNote(),
      ],
      error,
      onClose: () => {
        if (!gone && board && view.pending && !view.over) choiceSheet();
      },
    });
  }

  // A room passed, as a line of the walk's sheet, with the choices the
  // whole walk made after it (`choices`).
  function passedRow(room, report, choices = []) {
    const rule = roomRule(room.type);
    const name = rule?.name ?? room.type;
    const fight = room.won !== null;
    // An ordinary fight's XP and gold (none before the place of the
    // defeat); the other rooms' gains are in their lines.
    const gains = room.type === 'fight' && room.won && !room.spent ? [t('+{xp} XP, +{gold} złota.', { xp: formatNumber(room.gains.xp), gold: formatNumber(room.gains.gold) })] : [];
    const lines = [...gains, ...room.lines, ...choices];
    return {
      art: roomArt(room.type),
      badge: fight ? (room.won ? { text: t('Wygrana'), kind: 'win' } : { text: t('Przegrana'), kind: 'loss' }) : null,
      title: name,
      text: (lines.length > 0 ? lines : [rule?.text ?? '']).join(' '),
      fight: playback(report),
      fightTitle: name,
      fightText: lines.join(' '),
    };
  }

  // Why the party stopped (wholeStep), under the walk's sheet; nothing when
  // a refusal stopped it, which the sheet tells. "danger": every way on
  // goes through a strong room, which the walk never takes.
  function stopNote() {
    const next = walkStep();
    if (!('stop' in next)) return null;
    if (next.stop === 'over') return view.over === 'done' ? doneWords() : t('Walka przegrana. Zdobyte nagrody już masz.');
    if (next.stop === 'choice') return view.pending.kind === 'merchant' ? t('Drużyna staje: czeka kupiec.') : t('Drużyna staje: czeka wybór błogosławieństwa.');
    return t('Dalej prowadzą tylko silne komnaty, więc drużyna staje. Następną komnatę wybierz na planszy.');
  }

  // The level its guardian was beaten on, the party on the guardian's
  // platform, for the walk there before the report; the next level shows
  // once the report is closed.
  const onGuardian = (before, row, index, after) => ({
    ...before,
    row,
    room: index,
    path: [...before.path, index],
    reachable: [],
    pending: after.pending,
    fighters: after.fighters,
    levels: after.levels,
    gains: after.gains,
  });

  // A fight's report on its own screen, as just fought (its music, and its
  // "Pomiń raport" back to the board in screens/report.js).
  function openReport(report) {
    state.freshReport = String(report.id);
    navigate(`#/raport/${report.id}`);
  }

  // A refusal because the Labirynt is not as the page shows it (a new day
  // at midnight, a tap from another tab): the Labirynt anew, and the
  // refusal's words in the toast (withButton).
  async function fresh(request) {
    try {
      return await request();
    } catch (error) {
      if (error.status === 409) {
        closeSheet();
        const again = await call('GET', '/api/labyrinth').catch(() => null);
        if (again) {
          view = again.labyrinth;
          show();
        }
      }
      throw error;
    }
  }

  // What a room gave: a fight's result with its playback, a spring's or a
  // treasure's lines. The altar's blessings and the merchant's wares open
  // at once in the sheet, and an elite's or a guardian's blessings come in
  // the same sheet as its result, so the choice is before the player's eyes.
  function resultSheet(room, report) {
    const rule = roomRule(room.type);
    const fight = room.won !== null;
    const title = !fight ? rule?.name ?? '' : room.won ? t('Komnata zdobyta') : t('Walka przegrana');
    const lines = room.lines.length > 0 ? room.lines : fight ? [] : [rule?.text ?? ''];
    if (!fight && (room.type === 'altar' || room.type === 'merchant')) {
      choiceSheet();
      return;
    }
    const choosing = view.pending?.kind === 'blessing' && view.pending.choices.length > 0;
    // The fight under a blessing's choice comes back once the blessing is
    // chosen (act), with "Obejrzyj walkę" still there (a player, 15.11.2026:
    // after a won guardian only the blessings showed, and once one was
    // chosen the fight could not be watched).
    afterChoice = choosing ? { room, report } : null;
    const watch =
      report &&
      h('button', {
        type: 'button',
        class: 'button button--world',
        text: t('Obejrzyj walkę'),
        onClick: () => {
          closeSheet();
          openReport(report);
        },
      });
    openSheet(
      h('h2', { class: 'sheet-title sheet-title--art' }, roomArt(room.type), title),
      // An ordinary fight's XP and gold (none before the place of the
      // defeat); an elite's and a guardian's gains are in their lines.
      room.type === 'fight' && room.won && !room.spent && h('p', { class: 'sheet-text', text: t('+{xp} XP, +{gold} złota.', { xp: formatNumber(room.gains.xp), gold: formatNumber(room.gains.gold) }) }),
      lines.map((line) => h('p', { class: 'sheet-text', text: line })),
      room.artifact && artifactLine(room.artifact),
      // With a blessing to choose, the fight to watch first, above the
      // choice; the blessing waits on the board meanwhile.
      choosing && watch && h('div', { class: 'sheet-actions' }, watch),
      choosing && blessingPrompt(),
      choosing && blessingChoices(view.pending.choices),
      !choosing && h('div', { class: 'sheet-actions' }, watch, h('button', { type: 'button', class: 'button button--system', text: t('Dalej'), onClick: closeSheet })),
    );
  }

  const artifactLine = (artifact) =>
    h(
      'p',
      { class: 'labyrinth-artifact' },
      labyrinthArt(`artifact-${artifact.element}`, ROOM_ART, artifactPlaceholder(artifact.color)),
      h('span', { class: 'item-name', vars: { '--rarity': artifact.rarityColor }, text: artifact.name }),
      ` · ${artifact.rarityName}`,
    );

  // A choice made (a blessing, the merchant): the Labirynt as saved. Made in
  // the sheet, the sheet shows what comes next (the merchant's wares again)
  // or closes once nothing waits.
  async function act(path, body) {
    const result = await fresh(() => call('POST', path, body));
    view = result.labyrinth;
    show();
    if (!document.querySelector('#sheet[open]')) return;
    // A blessing chosen under a fight's result: the result again, with
    // "Obejrzyj walkę" and "Dalej".
    if (!view.pending && afterChoice) {
      const { room, report } = afterChoice;
      resultSheet(room, report);
    } else choiceSheet();
  }

  if (!isUnlocked('labyrinth')) {
    const unlock = unlockInfo('labyrinth');
    show(unlock ? t('Labirynt Systemu odblokujesz na poziomie postaci {level}. Twój poziom: {own}.', { level: unlock.level, own: state.character.level }) : t('Nie znaleziono.'));
    return { refresh() {}, unmount() {} };
  }

  fill(container, board ? h('div', { class: 'lab-board' }, boardBar(false), h('p', { class: 'muted lab-board-message', text: t('Wczytywanie…') })) : h('p', { class: 'muted', text: t('Wczytywanie…') }));
  call('GET', '/api/labyrinth')
    .then(({ labyrinth }) => {
      if (gone) return;
      view = labyrinth;
      show();
      // The result of a fight whose report came first comes now, a
      // blessing's choice in it; else a choice waiting when the board opens
      // comes before the player's eyes.
      const after = board ? takeWaiting(view) : null;
      if (after) resultSheet(after.room, after.report);
      else if (board && view.pending && !view.over) choiceSheet();
    })
    .catch((error) => show(error.message ?? t('Nie udało się wczytać Labiryntu.')));

  return {
    // The Osada redrew its screen, or the character changed (its gold for
    // the merchant, its level): the panel again, as it is now, unless a
    // sheet of the Labirynt is open over it.
    refresh() {
      if (view && !effectOn && !document.querySelector('#sheet[open]')) show();
    },
    update() {
      if (board && view && !effectOn && !document.querySelector('#sheet[open]')) show();
    },
    unmount() {
      gone = true;
      clearInterval(clock);
    },
  };
}

// Where the middle of a lane of the board is, in % of its height from the
// top: the lanes between a margin above the guardian's (its tall piece and
// platform) and one below the entrance (the words over the board's foot).
// The entrance, the last lane, stands ENTRANCE_GAP of a lane further below
// the first row than the rows stand apart, so the party waiting there
// leaves the first row's names in sight.
const ENTRANCE_GAP = 0.8;
// 1889 (#390): the guardian's gate stands over its platform, its
// horns higher than the margin above the guardian's lane: room for them, in
// lanes, above the guardian's.
const GATE_LANES = 1.3;
const laneY = (lane, lanes) => 9 + ((lane + 0.5 + (lane === lanes - 1 ? ENTRANCE_GAP : 0)) / (lanes + ENTRANCE_GAP)) * 82;

// The time to the next Polish midnight, when a new Labirynt comes: "5 h 12
// min", "40 min".
function untilMidnight(now) {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Warsaw', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(now));
  const part = (type) => Number(parts.find((one) => one.type === type)?.value ?? 0);
  const minutes = Math.max(1, 24 * 60 - part('hour') * 60 - part('minute'));
  const hours = Math.floor(minutes / 60);
  return hours > 0 ? t('{hours} h {minutes} min', { hours, minutes: minutes % 60 }) : t('{minutes} min', { minutes });
}

// An Artefakt's placeholder: a diamond in its element's colour.
export function artifactPlaceholder(color) {
  const mark = h('span', { class: 'artifact-placeholder' });
  mark.style.setProperty('--element', color);
  return mark;
}
