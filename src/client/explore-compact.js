// The condensed screens of the Eksploracja (EXPLORE_COMPACT, the server's
// features.js; DECISIONS.md, "Eksploracja na jednym ekranie"; the author,
// 22.12.2026: „strasznie dużo scrolluje się w wyprawach […] powinny być
// skondensowane jakimiś kafelkami/przyciskami i rozwijane dopiero po
// kliknięciu, bo tak jak teraz jest to wszystko się mieni w oczach”): each
// screen is one picture with one thing to do under it, and the rest waits in
// the game's window behind a row of the same squares, in one style of
// frames. Only the layout is here: what each part says and does stays with
// the screens that make it (screens/combat.js, screens/report.js), which
// hand their parts over.
//
// The parts moved into a window stay in the page, hidden (drawer), so they
// go on counting (the threat asks for the potions taken, the Przymierze's
// box asks who goes), and come back once the window closes.

import { oakLeaf } from './oak-mark.js';
import { areaArtUrl, landArt, materialSprite, navArt, potionSprite, scrollArt, timePointsArt } from './art.js';
import { fill, h, icon } from './dom.js';
import { t } from './i18n.js';
import { state } from './state.js';
import { afterSheet, howItWorks, openSheet } from './ui.js';

// "Widok eksploracji" in the Ustawienia (the author, 22.12.2026: „pozwól
// przełączać widok eksploracji z nowego na stary, nazwij je "podstawowy" i
// "alternatywny" w ustawieniach”): the condensed screens, or the long ones of
// before 0.8.46. Kept on the device, as "Animacje" is.
const VIEW_KEY = 'insight.explore-view';
export const EXPLORE_VIEWS = ['basic', 'alternative'];
let view = readView();

function readView() {
  try {
    return localStorage.getItem(VIEW_KEY) === 'alternative' ? 'alternative' : 'basic';
  } catch {
    return 'basic';
  }
}

export const exploreView = () => view;

export function setExploreView(choice) {
  view = choice === 'alternative' ? 'alternative' : 'basic';
  try {
    localStorage.setItem(VIEW_KEY, view);
  } catch {
    // Without storage the choice lasts until the page is closed.
  }
}

// Whether the deployment has them, and so the choice.
export const compactOffered = () => Boolean(state.content?.exploreCompact);
// Whether the player sees them.
export const compactPages = () => compactOffered() && view === 'basic';

// The pictures of the squares, from those the game already has.
const ART = {
  time: () => timePointsArt(32),
  options: () => potionSprite('healing'),
  loot: () => materialSprite('chest'),
  creatures: () => scrollArt('encyclopedia', 32),
  quick: () => scrollArt('beast-strike', 32),
  party: () => navArt('spolecznosc'),
  details: () => scrollArt('steady-scroll', 32),
  camp: () => navArt('oboz'),
  fights: () => navArt('walka'),
  system: () => scrollArt('system-orb', 32),
  more: () => navArt('postac'),
};

// A square of a screen: its picture, its name (`short` where the squares
// are narrow, styles.css) and, where it says something, a few words under
// it. `dot`: something waits there. `show` (value, dot, hidden) keeps it
// right as the choices change.
export function square({ id, art = null, name, short = null, value = '', dot = false, guide = null, label = null, onClick = null, href = null, className = '' }) {
  const words = h('span', { class: 'ex-square-value', hidden: !value, text: value });
  const mark = h('span', { class: 'ex-square-dot', hidden: !dot });
  const element = h(
    href ? 'a' : 'button',
    { ...(href ? { href } : { type: 'button' }), class: `ex-square ${className}`.trim(), 'data-square': id, 'data-guide': guide, ...(label && { 'aria-label': label }), ...(onClick && { onClick }) },
    h('span', { class: 'ex-square-art', 'aria-hidden': 'true' }, art ?? ART[id]?.() ?? icon('beast', { size: 28 }), mark),
    localStorage.getItem('mock.marks') && id === 'quick' && oakLeaf('oak-sign--corner'),
    h('span', { class: `ex-square-name${short ? ' ex-square-name--long' : ''}`, text: name }),
    short && h('span', { class: 'ex-square-name ex-square-name--short', text: short }),
    words,
  );
  return {
    element,
    show({ value: said = '', dot: lit = false, hidden = false }) {
      if (words.textContent !== said) words.textContent = said;
      words.hidden = !said;
      mark.hidden = !lit;
      element.hidden = hidden;
    },
  };
}

// The row of squares, all as wide as one another.
export const squares = (list) => h('div', { class: 'ex-squares' }, list.filter(Boolean).map((one) => one.element));

// A line that leads into a window: what it is, what it says now, and the
// way in, or the `mark` of what it does at once. `set` changes both.
export function line({ onClick = null, href = null, guide = null, className = '', mark = 'chevron' }) {
  const name = h('span', { class: 'ex-line-name' });
  const value = h('span', { class: 'ex-line-value' });
  const element = h(href ? 'a' : 'button', { ...(href ? { href } : { type: 'button' }), class: `ex-line ${className}`.trim(), 'data-guide': guide, ...(onClick && { onClick }) }, name, value, icon(mark, { size: 18 }));
  return {
    element,
    name,
    value,
    set(...said) {
      const [title, words = ''] = said;
      fill(name, title);
      fill(value, words);
    },
  };
}

// The parts of a window kept in the page: `element` goes on the screen
// (hidden), `open` shows the parts in the window, and once it closes they
// are back. A screen drawn anew meanwhile has parts of its own: `stale`
// draws it once more, so what was chosen in the window shows.
export function drawer(title, parts, { stale = null, lead = null } = {}) {
  const element = h('div', { hidden: true }, parts);
  const open = () => {
    const body = h('div', { class: 'ex-window' });
    body.append(...element.childNodes);
    openSheet(h('h2', { class: 'sheet-title', text: typeof title === 'function' ? title() : title }), lead && h('p', { class: 'sheet-text', text: lead }), body);
    afterSheet(() => {
      if (element.isConnected) element.append(...body.childNodes);
      else stale?.();
    });
  };
  return { element, open };
}

// A place's picture as a scene, at a whole number of screen pixels to each
// of its own (styles.css), with `marks` in its corner.
export function placeScene(areaId, { onClick = null, href = null, guide = null, label = null, marks = [], className = '' } = {}, ...children) {
  const art = areaArtUrl(areaId);
  return h(
    href ? 'a' : onClick ? 'button' : 'div',
    { ...(href ? { href } : onClick && { type: 'button' }), ...(onClick && { onClick }), 'data-guide': guide, class: `ex-scene ${className}`.trim(), ...(label && { 'aria-label': label }), vars: art ? { '--scene-art': art } : {} },
    h('span', { class: 'ex-scene-marks' }, marks.filter(Boolean).map((text) => h('span', { class: 'ex-mark', text }))),
    children,
  );
}

// A picture over its words, and beside them where the card is wide.
export const split = (scene, body) => h('div', { class: 'ex-split' }, scene, body);

// A land's picture as a scene.
export function landScene(landId, className, ...children) {
  const art = landArt(landId);
  return h('div', { class: `ex-land ${className}`.trim(), vars: art ? { '--scene-art': `url("${art}")` } : {} }, children);
}

// A place's screen (step three of screens/combat.js): `parts` are its own
// (areaView): the place's picture (a tap: its creatures and its story), the
// threat in one line (a tap: the gauge with the advice), the length,
// "Wyrusz" and the row of squares. { element, openOptions, show(facts) }:
// `openOptions` opens the window of the choices, `facts` say
// what the lines and the squares tell now, as every choice changes them. On
// the narrator's first exploration only the Bestiariusz has a square.
export function placePage(parts) {
  const { area, first, stale } = parts;
  const threat = line({ guide: 'threat', onClick: () => threatBox.open() });
  const threatBox = drawer(t('Zagrożenie'), [parts.gauge, parts.threatAlone, parts.watchLine, parts.notes], { stale });
  // Only where there is something to say: what "Unikaj" brings the chance
  // down to, a safer place, or that this one is too easy.
  const hint = h('p', { class: 'ex-hint', hidden: true });
  // The rules of the potions and of the meal fold under "Jak to działa?".
  const rules = [parts.potions, parts.meal].map((part) => part?.querySelector(':scope > p.muted')).filter(Boolean);
  const optionsBox = first ? null : drawer(t('Opcje wyprawy'), [parts.bonuses, parts.choices, parts.scoutBox, parts.potions, parts.meal, rules.length > 0 && howItWorks(null, rules)], { stale });
  const partyBox = parts.party ? drawer(t('Z kim wyruszasz'), [parts.party], { stale }) : null;
  const lootBox = parts.haul ? drawer(t('Co przyniesie wyprawa'), [parts.haul], { stale }) : null;
  const quickBox = parts.quick ? drawer(t('Polowania z raportem od razu'), [parts.quick], { stale }) : null;
  // The narrator tells of the Trudna wyprawa at the options (narrator.js).
  const options = optionsBox ? square({ id: 'options', name: t('Opcje'), guide: 'hard-hunt', onClick: optionsBox.open }) : null;
  const party = partyBox ? square({ id: 'party', name: t('Drużyna'), onClick: partyBox.open }) : null;
  const loot = lootBox ? square({ id: 'loot', name: t('Łupy'), onClick: lootBox.open }) : null;
  const creatures = square({ id: 'creatures', name: t('Bestiariusz'), short: t('Stwory'), guide: `bestiary-${area.id}`, onClick: parts.openCreatures });
  const quick = quickBox ? square({ id: 'quick', name: t('Szybkie'), guide: 'quick-hunt', label: t('Szybkie Polowanie'), onClick: quickBox.open }) : null;
  const row = squares([options, party, loot, creatures, quick]);
  const element = h(
    'article',
    { class: 'card ex-card ex-place', 'aria-label': area.name },
    split(
      placeScene(area.id, { onClick: parts.openCreatures, label: area.name, marks: parts.marks }),
      h('div', { class: 'ex-body' }, parts.poster, threat.element, h('div', { class: 'duration-row' }, parts.less, parts.slider, parts.more), parts.riding, hint, parts.start, row),
    ),
    [threatBox, optionsBox, partyBox, lootBox, quickBox].filter(Boolean).map((box) => box.element),
  );
  return {
    element,
    openOptions: optionsBox?.open ?? null,
    show(facts) {
      threat.element.className = `ex-line ex-threat-line threat--${facts.threat ?? 'unknown'}`;
      threat.set([t('Zagrożenie'), ' ', h('strong', { text: facts.threatName })], facts.chance);
      fill(hint, facts.hint ?? '');
      hint.hidden = !facts.hint;
      options?.show({ value: facts.options });
      party?.show({ value: facts.party, hidden: !facts.party });
      row.classList.toggle('ex-squares--five', Boolean(facts.party));
      loot?.show({ value: facts.loot });
      creatures.show({ value: facts.creatures, dot: facts.chest });
      quick?.show({ value: facts.quick });
    },
  };
}

// The exploration under way (activityCard of screens/combat.js): the walking
// scene, the time left, the last of the Wieści and the row of squares.
// During the introduction "Przewiń" stands on the screen itself, as the
// narrator points at it. { element, skip(cost), fainted(), news(words) }.
export function runningPage(parts) {
  const { stale } = parts;
  const newsBox = drawer(t('Wieści z wyprawy'), [parts.news], { stale });
  const detailsBox = drawer(t('Eksploracja'), [parts.about], { stale });
  const skipBox = parts.intro ? null : drawer(t('Przewiń'), [parts.skip], { stale });
  const last = h('button', { type: 'button', class: 'ex-news', hidden: true, onClick: newsBox.open });
  const skip = skipBox ? square({ id: 'time', name: t('Przewiń'), onClick: skipBox.open }) : null;
  const details = square({ id: 'details', name: t('Szczegóły'), onClick: detailsBox.open });
  const back = square({ id: 'camp', name: t('Przerwij'), onClick: parts.onCancel });
  const element = h(
    'section',
    { class: 'card ex-card ex-running' },
    parts.scene,
    h('div', { class: 'ex-body' }, h('div', { class: 'ex-time' }, parts.countdown, h('p', { class: 'ex-caption', text: parts.ready })), parts.bar, parts.points, parts.poster, last, parts.intro && parts.skip, squares([skip, details, back])),
    [newsBox, detailsBox, skipBox].filter(Boolean).map((box) => box.element),
  );
  return {
    element,
    // The skip as it is now: gone without a minute to skip.
    skip: (cost) => skip?.show({ value: cost, hidden: !cost }),
    // Once the news tell a faint, the exploration can no longer be called
    // back (1581 A).
    fainted: () => back.show({ hidden: true }),
    // The last of the news in a few words (hunt-news.js lastNews), or none.
    news(words) {
      last.hidden = !words;
      if (!words) return;
      fill(last, h('span', { class: 'ex-news-art', 'aria-hidden': 'true' }, words.art), h('span', { class: 'ex-news-text' }, h('strong', { text: words.title }), words.note && h('span', { text: words.note })), icon('chevron', { size: 18 }));
    },
  };
}

// The exploration over, its report waiting: the place's still picture and
// one button.
export const finishedPage = (areaId, text, claim, more = null) => h('section', { class: 'card ex-card ex-finished' }, split(placeScene(areaId), h('div', { class: 'ex-body' }, h('p', { class: 'ex-caption ex-caption--large', text }), claim, more)));
