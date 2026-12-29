// The player's own shortcut in the top bar, beside the settings, where the scroll of
// "Co nowego?" stood (the author, 29.12.2026: „myślę wywalić ikonke Co nowego na górze skoro
// jest w Czacie teraz i dać tam opcję personalizacji, wstawienia swojego najbardziej
// użytecznego miejsca w ten sposób łatwo dostępnego dla gracza”; DECISIONS.md, „Skrót gracza
// na górnym pasku”). A small picture of the place the player chose, and a tap goes there.
// Until something is chosen it is an empty slot with a plus, whose tap opens the window with
// the places; later that window opens when the picture is held or pressed with the mouse's
// right button, and from the Ustawienia (app.js).
//
// The window has only the places open to the character now. The choice is each character's
// own, kept on the device. A chosen place that is closed now, as the guild's once the
// character has left it, stays there grey, and a tap opens the window, which says why.
//
// The gold dot on the picture is one the game knows of anyway and only where it is of that
// very place, never the whole Osada's on one of its places.
//
// On a phone the bar has two of them once the player moves the Obóz to the bar below („Układ
// menu” in the Ustawienia; the author, 29.12.2026: „opcję menu alternatywnego, do wyboru dla
// graczy, w którym Obóz jest na dole na pasku obok Społeczności […] Dzięki temu zwolni się
// miejsce w rogu i będą tam wtedy dwa miejsca na wybrane przez gracza odnośniki do miejsc”):
// the second stands where the tent did. The tabs themselves are in layout.js.

import { h, icon } from './dom.js';
import { chatNews, guildTodoNews, noticeNews } from './chat-news.js';
import { combatModeList, combatModeNews } from './combat-modes.js';
import { crestMark, screenPixels } from './crest.js';
import { t } from './i18n.js';
import { desktopLayout } from './layout-mode.js';
import { newsWaiting } from './news.js';
import { follow, sharp } from './sharp.js';
import { isUnlocked, keepChoice, keptChoice, placeOpen, state } from './state.js';
// [Chata]
import { houseWaits } from './state.js';
// [/Chata]
import { closeSheet, openSheet, systemPanel, toast } from './ui.js';
import { endedCount } from './work-state.js';

// A place's picture: its file, how wide the file is, and the square of it that fills the
// frame, as the left edge, the top one and the side in the file's own pixels. Past the
// file's edges it is the frame itself that shows. A door's scene (art/squares) has 126 px.
const doorSquare = (id, ...square) => [`/art/squares/${id}.png`, 126, ...square];
const combatOpen = (id) => combatModeList().some((mode) => mode.id === id && !mode.lock);
const guildOpen = (part) => Boolean(state.character.guildTag) && (state.content.guildBoard?.places ?? []).some(({ parts }) => parts.includes(part));

// The places in their groups: `open`, whether the character may go there now, and `waits`,
// whether something waits there. The gród has the crest of the guild, as over its board, and
// the chat no picture but the sign of its round button.
const SHORTCUT_GROUPS = [
  {
    name: 'Twoje rzeczy',
    places: [
      {
        id: 'chest',
        name: 'Skrzynia Konta',
        hash: '#/oboz/skrzynia-konta',
        // [Nowy Obóz]
        art: ['/art/camp-board/chest-1.png', 34, -1, -3, 36],
        // [Nowy Obóz: else]
        // art: ['/art/materials/chest.png', 32, -1, -1, 34],
        // [/Nowy Obóz]
        open: () => !state.character.chestLock,
      },
      { id: 'bag', name: 'Plecak', hash: '#/postac/plecak', art: ['/art/icons/space-backpack.png', 32, -1, -1, 34], open: () => true },
      // [Chata]
      { id: 'house', name: 'Chata', hash: '#/chata', art: ['/art/icons/house.png', 32, -1, -1, 34], open: () => (state.character.camp.house?.level ?? 0) > 0, waits: () => houseWaits() },
      // [/Chata]
      { id: 'queue', name: 'Kolejka zleceń', hash: '#/profesje/kolejka/postac', art: ['/art/journal/work.png', 48, -2, -2, 52], open: () => Boolean(state.character.professions?.queue), waits: () => endedCount() > 0 },
    ],
  },
  {
    name: 'Walka',
    places: [
      { id: 'portals', name: 'Portale', hash: '#/portale', art: ['/art/journal/portals.png', 48, -2, -2, 52], open: () => combatOpen('portals') },
      { id: 'towers', name: 'Wieże', hash: '#/wieze', art: ['/art/journal/towers.png', 48, -2, -2, 52], open: () => combatOpen('towers') },
      { id: 'invasions', name: 'Najazdy', hash: '#/najazdy', art: ['/art/icons/rift-shard.png', 32, -1, -1, 34], open: () => combatOpen('invasions'), waits: () => combatModeNews('invasions') },
      { id: 'arena', name: 'Arena', hash: '#/osada/arena', art: doorSquare('arena-fights', 42, 42, 62), open: () => placeOpen('arena') },
      { id: 'labyrinth', name: 'Labirynt', hash: '#/osada/trial-hall/labyrinth', art: ['/art/journal/labyrinth.png', 48, -2, -2, 52], open: () => isUnlocked('labyrinth') && placeOpen('trial-hall') },
    ],
  },
  {
    name: 'Osada',
    places: [
      { id: 'board', name: 'Tablica zleceń', hash: '#/osada/board', art: doorSquare('board-orders', 14, 6, 98), open: () => placeOpen('board') },
      { id: 'oak', name: 'Dąb Bractw', hash: '#/osada/oak', art: ['/art/settlement/oak.png', 112, -2, -2, 117], open: () => placeOpen('oak') },
      { id: 'market', name: 'Targowisko', hash: '#/osada/market', art: doorSquare('market-buy', 0, 0, 126), open: () => placeOpen('market') },
      { id: 'tavern', name: 'Karczma', hash: '#/osada/tavern', art: doorSquare('tavern-mug', 24, 32, 74), open: () => placeOpen('tavern') },
      { id: 'cards', name: 'Karty', hash: '#/osada/casino/cards', art: ['/art/cards/back.png', 78, -20, -4, 119], open: () => placeOpen('casino') },
    ],
  },
  {
    name: 'Gildia',
    places: [
      { id: 'guild', name: 'Gród', hash: '#/gildia', crest: true, open: () => Boolean(state.character.guildTag), waits: () => guildTodoNews() || noticeNews() },
      { id: 'guild-chest', name: 'Skrzynia Gildii', hash: '#/gildia/chest', art: doorSquare('market-chest', 18, 34, 90), open: () => guildOpen('chest'), waits: () => guildTodoNews('chest') },
      { id: 'gate', name: 'Brama Wypraw', hash: '#/gildia/expedition', art: ['/art/guild-board/guild-gate.png', 128, 11, -7, 108], open: () => guildOpen('expedition'), waits: () => guildTodoNews('expedition') },
      { id: 'den', name: 'Leże Bestii', hash: '#/gildia/beast', art: ['/art/guild-board/guild-den.png', 128, 58, 14, 62], open: () => guildOpen('beast'), waits: () => guildTodoNews('beast') },
      { id: 'conquest', name: 'Podbój', hash: '#/gildia/conquest', art: doorSquare('tent-conquest', 20, 22, 84), open: () => guildOpen('conquest'), waits: () => guildTodoNews('conquest') },
    ],
  },
  {
    name: 'Społeczność',
    places: [
      { id: 'ranking', name: 'Ranking', hash: '#/spolecznosc/ranking', art: doorSquare('community-ranking', 30, 8, 66), open: () => isUnlocked('community') },
      { id: 'chat', name: 'Czat', hash: '#/czat', sign: 'chat', open: () => isUnlocked('community'), waits: chatNews },
      { id: 'news', name: 'Co nowego?', hash: '#/co-nowego', art: doorSquare('news-big', 34, 54, 72), open: () => true, waits: newsWaiting },
    ],
  },
];
const SHORTCUT_PLACES = SHORTCUT_GROUPS.flatMap(({ places }) => places);

// What the character played now has chosen, read once from the device and then as it was last
// set, so that without storage it lasts until the page is closed: the place of the shortcut
// beside the settings, that of the second one, and the menu.
const SHORTCUT_KEYS = ['wzrost.shortcut', 'wzrost.shortcut-2'];
const MENU_KEY = 'wzrost.menu';
let keptShortcuts = { of: null, ids: [], menu: null };
function ownShortcuts() {
  const { id: of } = state.character;
  if (keptShortcuts.of !== of) keptShortcuts = { of, ids: SHORTCUT_KEYS.map((key) => keptChoice(key)), menu: keptChoice(MENU_KEY) };
  return keptShortcuts;
}
const chosenPlace = (which) => SHORTCUT_PLACES.find(({ id }) => id === ownShortcuts().ids[which]) ?? null;
function keepPlace(which, id) {
  ownShortcuts().ids[which] = id;
  keepChoice(SHORTCUT_KEYS[which], id);
}
// No place stands on the bar twice: chosen for one shortcut, it leaves the other, which takes
// what this one had, also while the other is out of sight.
function choosePlace(which, id) {
  const { ids } = ownShortcuts();
  if (id !== null && ids[1 - which] === id) keepPlace(1 - which, ids[which]);
  keepPlace(which, id);
}

// Whether the Obóz is a tab of the bar below, and the top bar has the second shortcut in its
// place. A computer has the camp in its menu anyway.
export const campBelow = () => Boolean(state.character) && !desktopLayout() && ownShortcuts().menu === 'camp';

// The picture of `place` in its frame, or with none the empty slot; how large the frame is
// says styles.css.
function placePicture(place) {
  const frame = h('span', { class: `shortcut-frame${place ? '' : ' shortcut-frame--empty'}`, 'aria-hidden': 'true' });
  if (place?.art) {
    const [src, width, left, top, side] = place.art;
    const share = (pixels) => `${(pixels / side) * 100}%`;
    frame.append(sharp(h('img', { class: 'sprite', src, alt: '', draggable: 'false', style: { width: share(width), left: share(-left), top: share(-top) } })));
  } else if (place?.crest) crestIn(frame);
  else frame.append(icon(place?.sign ?? 'plus', { size: place ? 22 : 16 }));
  return frame;
}

// The crest as large as `frame` takes it with whole pixels of the screen (crest.js), 24 of
// its own high.
function crestIn(frame) {
  const mark = crestMark(state.character.guildCrest, { guild: state.character.guildTag });
  if (!mark) return;
  frame.append(mark);
  follow(frame, () => {
    const ratio = screenPixels();
    mark.style.setProperty('--crest-unit', `${(Math.max(1, Math.floor((frame.clientWidth * ratio) / 24)) / ratio) * 1.00001}px`);
  });
}

// --- In the top bar ----------------------------------------------------------

// The buttons in the top bar, each with the picture on it and how its place stands now.
const slots = [null, null];

export function shortcutButton(which = 0) {
  const button = h('button', { type: 'button', class: 'icon-button shortcut-button' });
  tapOrHold(button, () => goThere(which), () => openShortcuts(which));
  slots[which] = { button, picture: null, stands: null };
  updateShortcut();
  return button;
}

// Asked every second (layout.js), drawn only when something has changed.
export function updateShortcut() {
  if (!state.character) return;
  if (slots[1]) slots[1].button.hidden = !campBelow();
  for (const [which, slot] of slots.entries()) if (slot && !slot.button.hidden) showPlace(slot, chosenPlace(which));
}

function showPlace(slot, place) {
  const { button } = slot;
  const picture = [place?.id, place?.crest && state.character.guildCrest].join();
  if (picture !== slot.picture) button.replaceChildren(h('span', { class: 'shortcut-slot' }, placePicture(place)));
  const closed = Boolean(place) && !place.open();
  const waits = Boolean(place) && !closed && Boolean(place.waits?.());
  const here = Boolean(place) && location.hash === place.hash;
  const stands = [place?.id, closed, waits, here].join();
  const same = stands === slot.stands;
  Object.assign(slot, { picture, stands });
  if (same) return;
  button.classList.toggle('shortcut-button--closed', closed);
  button.classList.toggle('shortcut-button--ready', waits);
  button.setAttribute('aria-current', here ? 'page' : 'false');
  const name = place ? t(place.name) : t('Dodaj skrót do ulubionego miejsca');
  button.setAttribute('aria-label', [name, closed && t('teraz zamknięte'), waits && t('coś czeka')].filter(Boolean).join(', '));
  button.title = place ? `${name}\n${t('Przytrzymaj, żeby zmienić skrót')}` : name;
}

function goThere(which) {
  const place = chosenPlace(which);
  if (!place) return openShortcuts(which);
  if (!place.open()) {
    const gone = place.hash.startsWith('#/gildia') && !state.character.guildTag;
    return openShortcuts(which, t(gone ? '{place}: wejdziesz tam, gdy znów będziesz w gildii.' : '{place}: teraz tam nie wejdziesz.', { place: t(place.name) }));
  }
  // Already there: to the top of the page.
  if (location.hash === place.hash) window.scrollTo(0, 0);
  else location.hash = place.hash;
}

// A tap, or `held`: half a second under a finger or the mouse, or the mouse's right button
// (as a long press on Android comes too, and the keyboard's key of the menu).
const HOLD_FOR_MS = 500;
const HOLD_SLIP = 12;
// Whether a click may still come from a finger that has just held the button: it leaves over
// the window opened meanwhile, which a click outside its frame would shut.
let lifting = false;
document.addEventListener('pointerdown', () => (lifting = false), true);
document.addEventListener(
  'click',
  (event) => {
    if (!lifting) return;
    lifting = false;
    event.preventDefault();
    event.stopPropagation();
  },
  true,
);

function tapOrHold(button, tap, held) {
  let timer = null;
  let from = null;
  const stop = () => {
    clearTimeout(timer);
    timer = null;
  };
  const hold = () => {
    lifting = timer !== null;
    stop();
    held();
  };
  button.addEventListener('pointerdown', (event) => {
    stop();
    if (event.button > 0) return;
    from = event;
    timer = setTimeout(hold, HOLD_FOR_MS);
  });
  button.addEventListener('pointermove', (event) => {
    if (timer !== null && Math.hypot(event.clientX - from.clientX, event.clientY - from.clientY) > HOLD_SLIP) stop();
  });
  for (const type of ['pointerup', 'pointercancel', 'pointerleave']) button.addEventListener(type, stop);
  button.addEventListener('contextmenu', (event) => {
    event.preventDefault();
    if (!lifting) hold();
  });
  button.addEventListener('click', tap);
}

// --- The window --------------------------------------------------------------

// The places to choose from for one of the shortcuts, a row of pictures for each group with
// one open, and „Bez skrótu”. The place the other one has is dimmed, and moves here when it is
// tapped. `note`: why the place chosen before cannot be entered now.
const shortcutTitle = (which) => (which === 1 ? t('Drugi skrót na górnym pasku') : t('Skrót na górnym pasku'));
function openShortcuts(which, note = null) {
  const now = chosenPlace(which);
  const beside = campBelow() ? chosenPlace(1 - which) : null;
  const take = (id, said) => {
    choosePlace(which, id);
    closeSheet();
    updateShortcut();
    toast(said);
  };
  const tile = (place) =>
    h(
      'button',
      {
        type: 'button',
        class: `shortcut-tile${place === beside ? ' shortcut-tile--beside' : ''}`,
        'aria-pressed': String(place === now),
        'data-place': place.id,
        onClick: () => take(place.id, t('Gotowe. Przytrzymaj ikonę, żeby zmienić skrót.')),
      },
      placePicture(place),
      h('span', { class: 'shortcut-name', text: t(place.name) }),
    );
  const sheet = openSheet(
    h('h2', { class: 'sheet-title', text: shortcutTitle(which) }),
    note && systemPanel(note),
    h('p', { class: 'muted shortcut-lead', text: t('Wybierz miejsce, a wejdziesz tam jednym stuknięciem.') }),
    h(
      'div',
      { class: 'shortcut-groups' },
      SHORTCUT_GROUPS.map(({ name, places }) => ({ name, open: places.filter((place) => place.open()) }))
        .filter(({ open }) => open.length > 0)
        .map(({ name, open }) => h('section', { 'aria-label': t(name) }, h('h3', { class: 'shortcut-group', text: t(name) }), h('div', { class: 'shortcut-places' }, open.map(tile)))),
    ),
    h('button', { type: 'button', class: 'quiet-button shortcut-none', 'aria-pressed': String(!now), text: t('Bez skrótu'), onClick: () => take(null, t('Skrót usunięty.')) }),
  );
  // From its top, also after the Ustawienia, scrolled as far down as their row for it.
  sheet.scrollTop = 0;
}

// --- In the Ustawienia (app.js) ----------------------------------------------

// „Układ menu” on a phone, and the place of every shortcut the bar has. `redraw` draws both
// bars anew.
export function shortcutRows(redraw) {
  const [first, second] = [0, 1].map(shortcutRow);
  if (desktopLayout()) return first;
  const show = () => {
    second.hidden = !campBelow();
    buttons.forEach((button, index) => button.setAttribute('aria-pressed', String((index === 1) === campBelow())));
  };
  const buttons = [null, 'camp'].map((menu) =>
    h('button', {
      type: 'button',
      class: 'segmented-option',
      text: menu ? t('Alternatywny') : t('Podstawowy'),
      onClick: () => {
        ownShortcuts().menu = menu;
        keepChoice(MENU_KEY, menu);
        show();
        redraw();
      },
    }),
  );
  show();
  const menuRow = h(
    'div',
    { class: 'status-row status-row--hinted status-row--motion status-row--menu' },
    h('dt', { id: 'menu-label', text: t('Układ menu') }),
    h('dd', {}, h('div', { class: 'segmented', role: 'group', 'aria-labelledby': 'menu-label', 'aria-describedby': 'menu-hint' }, buttons)),
    h('dd', { class: 'status-hint', id: 'menu-hint', text: t('W podstawowym Obóz jest na górnym pasku. W alternatywnym jest na dole, a na górze masz dwa skróty zamiast jednego.') }),
  );
  return [menuRow, first, second];
}

// The place chosen, whose tap opens the window.
function shortcutRow(which) {
  const place = chosenPlace(which);
  return h(
    'div',
    { class: 'status-row status-row--hinted' },
    h('dt', { text: shortcutTitle(which) }),
    h(
      'dd',
      {},
      h('button', { type: 'button', class: 'button button--world button--small shortcut-set', 'aria-describedby': 'shortcut-hint', onClick: () => openShortcuts(which) }, place && placePicture(place), place ? t(place.name) : t('Wybierz')),
    ),
    which === 0 && h('dd', { class: 'status-hint', id: 'shortcut-hint', text: t('Miejsce, do którego wejdziesz jednym stuknięciem z każdego ekranu. Zmienisz je też, gdy przytrzymasz ikonę na pasku.') }),
  );
}
