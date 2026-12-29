// The Walka's five parts: Eksploracja (screens/combat.js), Portale
// (screens/portals.js), Wieże (screens/towers.js), Postrach Krainy
// (world-boss.js) and Kultywacja (cultivation.js). The last two are tabs of
// their own since 24.11.2026 (the author: „Postrach Krainy i Kultywacja
// powinny byc osobnymi zakładkami w Walce”); before, a card on the
// Eksploracja's screen. Since 1778 A (15.12.2026; the author: „zamienie
// kafelków z napisami na Kwadraty przenoszące do danego modułu, do tych
// kwadratów tła odpowiednie z PixelLab i pod nimi podpisy”) the Walka tab
// opens a board of the five as squares (#/walki), each with its scene from
// PixelLab (art/squares/) and its name under it: two in a row on a phone,
// three over two on a computer (styles.css). A part still locked stays there
// grey, with its lock and the level it opens at. A part's screen has its
// name with "Powrót" to the board, where a switch with the five names stood
// before. Until a second part opens (the Portale, at character level 3) the
// tab goes straight to the Eksploracja under the Walka's name, so the start
// of the game takes no tap more. A gold dot lights the Eksploracja while an
// exploration's report waits, the Postrach Krainy while a Skrzynia Bossa
// waits to be opened and the Kultywacja once a meditation has ended, as the
// Społeczność lights its parts (SECTION_NEWS, screens/community.js); the
// Walka tab lights while any of them does, and the computer's menu lights
// their shortcuts under Walka the same way (layout.js; #423, 17.12.2026, the
// author: „Brakuje żółtej kropki powiadomienia przy kafelkach w zakładce
// Walki - nie wiadomo która opcja i czy w ogóle się skończyła”). Its words
// are shown in the page's language (t(), i18n.js).

import { squareArt } from './art.js';
import { $$, fill, h, icon } from './dom.js';
import { t } from './i18n.js';
import { activityFinished, isUnlocked, state, unlockInfo } from './state.js';
import { endedOf } from './work-queue.js';

// The board's address.
export const COMBAT_HUB = '#/walki';

// The parts in their order, with the address of each, its icon in the
// computer's menu and its unlock (data/unlocks.json). Their names go
// through t() as they are drawn, as the page loads its English after this
// module.
export const COMBAT_MODES = [
  { id: 'explore', label: 'Eksploracja', hash: '#/walka', icon: 'beast' },
  { id: 'portals', label: 'Portale', hash: '#/portale', icon: 'coin', unlock: 'portals' },
  { id: 'towers', label: 'Wieże', hash: '#/wieze', icon: 'evolution', unlock: 'towers' },
  // Najazdy (invasions.js), from the Arena's level, only where the server has
  // them (INVASIONS).
  { id: 'invasions', label: 'Najazdy', hash: '#/najazdy', icon: 'rift', unlock: 'arena', here: () => state.content?.invasions === true },
  { id: 'world-boss', label: 'Postrach Krainy', hash: '#/postrach', icon: 'swords', unlock: 'world-boss' },
  { id: 'cultivation', label: 'Kultywacja', hash: '#/kultywacja', icon: 'spirit', unlock: 'cultivation' },
  // The Skraj Wszechświata (data/edge.json; the author, 27.12.2026), the end of
  // the game to come: a wide square under the others from a character's level
  // `seenFrom` on, closed till the levels it asks for, and till it is built.
  { id: 'edge', label: 'Skraj Wszechświata', icon: 'star', wide: true, here: () => (state.character?.level ?? 0) >= (state.content?.edge?.seenFrom ?? Infinity), closed: edgeLock },
];

// Its lock in the menu, short as the others', and in full under the square.
function edgeLock(full = false) {
  const { level, classLevel } = state.content.edge;
  if (state.character.level >= level && state.character.classLevel >= classLevel) return t('wkrótce');
  return full ? t('od {level}. poziomu postaci i klasy', { level }) : t('poz. {level}', { level });
}

// What lights a part, in a few words for a screen reader, or nothing: an
// exploration's report to claim, a Skrzynia Bossa to open
// (state.worldBossChests, from GET /api/character and the World Boss's
// answers) and a Kultywacja's report. The Kultywacja's report is the
// character's or an Awatar's (26.11.2026), also of one whose queue of orders
// went on to something else (work-queue.js): each waits on its tab.
const MODE_NEWS = {
  explore: () => state.character.activity?.kind === 'hunt' && activityFinished(state.character.activity) && t('raport czeka'),
  'world-boss': () => (state.worldBossChests ?? 0) > 0 && t('czeka do odebrania'),
  cultivation: () => endedOf().some((work) => work.kind === 'cultivation') && t('raport czeka'),
  invasions: () => (state.invasionNews === 'choice' ? t('czeka na Twój wybór') : (state.invasionNews ?? 0) > 0 && t('czeka do odebrania')),
};

// The parts this deployment has (one whose unlock the content lacks is
// left out), each with its lock: the level it waits for while shut.
export function combatModeList() {
  return COMBAT_MODES.filter((mode) => (!mode.unlock || unlockInfo(mode.unlock)) && (mode.here?.() ?? true)).map((mode) => ({
    ...mode,
    lock: mode.closed ? mode.closed() : mode.unlock && !isUnlocked(mode.unlock) ? t('poz. {level}', { level: unlockInfo(mode.unlock).level }) : null,
  }));
}

// The words of a part's dot, or null: never on a part still locked.
export function combatModeNews(id) {
  const mode = COMBAT_MODES.find((one) => one.id === id);
  if (!state.character || !MODE_NEWS[id] || (mode?.unlock && !isUnlocked(mode.unlock)) || mode?.here?.() === false) return null;
  return MODE_NEWS[id]() || null;
}

// The words of the first lit part, or null: the Walka tab's own dot
// (layout.js).
export const combatNews = () => COMBAT_MODES.map((mode) => combatModeNews(mode.id)).find(Boolean) ?? null;

const newsDot = (words) => h('span', { class: 'community-dot', role: 'img', 'aria-label': words });

// Whether the Walka has its board: once a second part is open.
export const combatHubOn = () => combatModeList().filter((mode) => !mode.lock).length > 1;

// The Walka tab's address: its board, or the Eksploracja before it.
export const combatHome = () => (combatHubOn() ? COMBAT_HUB : '#/walka');

// One part as a square with its scene and its name under it; a part still
// locked grey, with its lock and level, and no link.
function door(mode) {
  const news = combatModeNews(mode.id);
  const art = squareArt(`combat-${mode.id}`);
  const lock = mode.closed ? mode.closed(true) : mode.lock;
  const body = [
    h(
      'span',
      { class: 'combat-door-scene' },
      art && h('img', { class: 'combat-door-art', src: art, alt: '', width: mode.wide ? 384 : 126, height: mode.wide ? 128 : 126, decoding: 'async', draggable: 'false' }),
      mode.lock && h('span', { class: 'combat-door-lock' }, icon('lock', { size: 24 })),
    ),
    h('span', { class: 'combat-door-name' }, t(mode.label), news && newsDot(news)),
    lock && h('span', { class: 'combat-door-level', text: lock }),
  ];
  if (mode.lock) {
    const said = mode.closed ? `${t(mode.label)}: ${lock}` : t('{name}: od poziomu postaci {level}', { name: t(mode.label), level: unlockInfo(mode.unlock).level });
    return h('div', { class: `combat-door combat-door--locked${mode.wide ? ' combat-door--wide' : ''}`, 'data-mode': mode.id, role: 'img', 'aria-label': said }, body);
  }
  return h('a', { class: 'combat-door', 'data-mode': mode.id, href: mode.hash }, body);
}

// The board: the Walka's name over its five squares. Before a second part
// opens, its address leads to the Eksploracja.
export function mountCombatHub(container) {
  if (!combatHubOn()) {
    location.replace('#/walka');
    return {};
  }
  fill(
    container,
    h('div', { class: 'page-heading' }, h('h1', { class: 'page-title', tabindex: '-1', text: t('Walka') })),
    h('nav', { class: 'combat-doors', 'aria-label': t('Rodzaj walki') }, h('div', { class: 'combat-doors-row' }, combatModeList().map(door))),
  );
  return {};
}

// The heading of the part `active`'s screen, as a list the screens spread:
// its name with "Powrót" to the board, or the Walka's name alone while
// there is no board.
export function combatHeading(active) {
  if (!combatHubOn()) return [h('div', { class: 'page-heading' }, h('h1', { class: 'page-title', tabindex: '-1', text: t('Walka') }))];
  const mode = COMBAT_MODES.find((one) => one.id === active);
  return [
    h(
      'div',
      { class: 'page-heading page-heading--back' },
      h('div', { class: 'page-heading-text' }, h('h1', { class: 'page-title', tabindex: '-1', text: t(mode.label) })),
      h('a', { class: 'button button--system back-button', href: COMBAT_HUB }, icon('back', { size: 20 }), t('Powrót')),
    ),
  ];
}

// The dots of the board's squares kept right every second (app.js), as a
// meditation ends while the board is open.
export function updateCombatModes() {
  for (const name of $$('.combat-door[data-mode] .combat-door-name')) {
    const news = combatModeNews(name.parentElement.dataset.mode);
    const dot = name.querySelector('.community-dot');
    if (Boolean(news) === Boolean(dot)) continue;
    if (dot) dot.remove();
    else name.append(newsDot(news));
  }
}
