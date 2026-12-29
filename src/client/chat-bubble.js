// The round chat button over the game on a phone (782 C, the author
// 10.11.2026: „783.4 wariant C ale niech można będzie przesuwać to kółko
// jak dymek messengera albo schować aż do samych ustawień”). A tap opens
// the Czat on a screen of its own (screens/chat.js). It stands by the right
// edge over the bottom bar; dragged with a finger it follows the finger
// and, let go, sticks to the nearer side edge at the height it was let go,
// which the device remembers. Dragged onto the × that shows at the bottom
// while it moves, it hides until "Kółko czatu" is turned on again in the
// Ustawienia (app.js) or the Ustawienia czatu (screens/community.js), or
// until a tap on the small chat tab that stands
// meanwhile under the players online by the right edge (online.js; the
// author, 11.11.2026, after a player could not find a hidden one: „wrzucić
// trzeba gdzieś opcję czatu na główny ekran, może dodatkowo pod ilość
// graczy online, żeby wskoczył dymek”), which brings it back popping in at
// its place. It lights when the chat has something new
// (chat-news.js) and while an entry of "Co nowego?" waits, which the Czat's title
// opens (news.js); the Społeczność tab does not light for the chat any more,
// which is no part of it (the author: „tylko z zakładki”). It is not there on
// a computer with the chat's column (side.js), before the narrator has told
// the chat's rules, on the Czat itself, nor while the narrator points at a
// place on the screen, which it could cover.
// A private message waiting puts an envelope on it with the number of
// conversations where one waits, apart from the dot of the other news, and
// a tap then opens the newest of them; a new one coming shows its writer
// and its beginning in a bubble by the button for a few seconds, a tap on
// which opens its conversation (#397, the player who asked for it,
// 16.12.2026: „Często u góry nie zauważam wiadomości prywatnej”, „choć
// przychodzą powiadomienia z czatu globalnego to zazwyczaj tyczy się to
// rozmów na czacie globalnym a nie prywatnych”).

import { anyMentionNews, chatNews, onChatNews, onPrivateMessage, privateNews, wantConversation } from './chat-news.js';
import { $, h, icon } from './dom.js';
import { t } from './i18n.js';
import { desktopLayout } from './layout-mode.js';
import { newsWaiting, onNewsDot } from './news.js';
import { isUnlocked, state } from './state.js';
import { toast } from './ui.js';

const SHOWN_KEY = 'insight.chat-bubble';
const PLACE_KEY = 'insight.chat-bubble-place';
const SIZE = 52;
const EDGE = 10;
// How far a finger moves before a tap becomes a drag.
const DRAG = 8;
// How close to the × the button's middle comes to hide it there.
const BIN_REACH = 56;
// How long the bubble of a new private message stays.
const SAY_MS = 6000;

function read(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key, value) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    // Without storage the choice lasts until the page is closed.
  }
}

const clamp = (value, low, high) => Math.min(high, Math.max(low, value));

// Whether the player keeps the button (the Ustawienia's "Kółko czatu").
export const chatBubbleOn = () => read(SHOWN_KEY) !== 'off';

export function setChatBubbleOn(on) {
  write(SHOWN_KEY, on ? null : 'off');
  updateChatBubble();
}

// "Kółko czatu" (782 C): this button on this device, which dragging it
// onto its × turns off, as a row of the Ustawienia (app.js) and of the
// Ustawienia czatu (screens/community.js, #356). Not on a computer with the
// chat's column, where there is no button.
export function chatBubbleRow() {
  if (!isUnlocked('community') || !$('#side').hidden) return null;
  const toggle = h('button', { type: 'button', class: 'toggle', role: 'switch', 'aria-labelledby': 'chat-bubble-label', 'aria-describedby': 'chat-bubble-hint' });
  const show = () => {
    const on = chatBubbleOn();
    toggle.setAttribute('aria-checked', String(on));
    toggle.textContent = on ? t('Włączone') : t('Wyłączone');
  };
  toggle.addEventListener('click', () => {
    setChatBubbleOn(!chatBubbleOn());
    show();
  });
  show();
  return h(
    'div',
    { class: 'status-row status-row--hinted' },
    h('dt', { id: 'chat-bubble-label', text: t('Kółko czatu') }),
    h('dd', {}, toggle),
    h('dd', { class: 'status-hint', id: 'chat-bubble-hint', text: t('Okrągły przycisk czatu nad grą. Przesuń go palcem w inne miejsce przy krawędzi ekranu albo upuść na ×, żeby go schować.') }),
  );
}

// Where the button stands: the side edge and the height, 0 at the top of
// its room and 1 at the bottom.
function savedPlace() {
  try {
    const kept = JSON.parse(read(PLACE_KEY));
    if ((kept?.side === 'left' || kept?.side === 'right') && kept.y >= 0 && kept.y <= 1) return kept;
  } catch {
    // The usual place, then.
  }
  return { side: 'right', y: 1 };
}

// The room the button stands in: under the top bar, over the bottom bar and
// over a bar of buttons held above it, as the points picked on the Statystyki
// have (a player's „Zatwierdź” was half under the button, 23.12.2026). The
// computer's menu is no bar at the bottom but stands down the left side, and
// the button beside it: in a window too narrow for the chat's column it stood
// over the „Powrót” at the top.
function room() {
  const menu = desktopLayout() ? $('#menu') : null;
  const top = Math.max(0, $('#topbar')?.getBoundingClientRect().bottom ?? 0) + 8;
  const bars = [...document.querySelectorAll(menu ? '.pending-bar' : '#menu .nav, .pending-bar')].filter((bar) => !bar.hidden).map((bar) => bar.getBoundingClientRect().top);
  const floor = bars.length ? Math.min(...bars) : window.innerHeight;
  return { top, bottom: Math.max(top, floor - 8 - SIZE), left: menu?.getBoundingClientRect().right ?? 0, right: document.documentElement.clientWidth };
}

let shown = null; // { button, bin, dragged } while the button is there
let place = null;
let back = null; // the tab that brings a hidden button back, while it is there

function stand() {
  // A finger moving the button keeps it where the finger is.
  if (!shown || shown.dragged()) return;
  place ??= savedPlace();
  const { top, bottom, left, right } = room();
  shown.button.style.top = `${Math.round(top + (bottom - top) * place.y)}px`;
  shown.button.style.left = `${place.side === 'left' ? left + EDGE : right - SIZE - EDGE}px`;
}

function light() {
  const news = chatNews();
  // A new entry of "Co nowego?" behind the Czat's title.
  const entry = !news && newsWaiting();
  if (back) {
    back.classList.toggle('chat-back--news', news || entry);
    back.setAttribute('aria-label', news ? t('Przywróć kółko czatu, nowe wiadomości') : entry ? t('Przywróć kółko czatu, nowy wpis w „Co nowego?”') : t('Przywróć kółko czatu'));
  }
  if (!shown) return;
  shown.button.classList.toggle('chat-bubble--news', news || entry);
  // The conversations where a private message waits, on the envelope.
  const letters = privateNews().length;
  shown.mail.hidden = letters === 0;
  shown.mail.lastChild.textContent = letters > 9 ? '9+' : String(letters);
  // A tag waiting says so (data/chat.json, mentions.texts.news).
  const tag = news && anyMentionNews() ? state.content?.chat?.mentions?.texts.news : null;
  shown.button.setAttribute(
    'aria-label',
    letters > 0 ? t('Czat, prywatne wiadomości czekają: {count}', { count: letters }) : tag ? `${t('Czat')}, ${tag}` : news ? t('Czat, nowe wiadomości') : entry ? t('Czat, nowy wpis w „Co nowego?”') : t('Czat'),
  );
}

// The middles of the button and the × within reach of each other.
function overBin() {
  const a = shown.button.getBoundingClientRect();
  const b = shown.bin.getBoundingClientRect();
  return Math.hypot(a.left + a.width / 2 - (b.left + b.width / 2), a.top + a.height / 2 - (b.top + b.height / 2)) < BIN_REACH;
}

// The Czat, on the conversation of `person` ({ id, name }) when given.
function openChat(person = null) {
  if (person) wantConversation({ id: person.id, name: person.name });
  location.hash = '#/czat';
}

// A tap on the button: with a private message waiting, the Czat opens on
// its conversation, the newest first.
const open = () => openChat(privateNews()[0] ?? null);

// The bubble of a new private message by the button: the writer and the
// message's beginning, on the side of the button away from its edge, level
// with it, upwards from its bottom in the lower half of the screen.
let say = null; // { element, timer } while it shows

function hideSay() {
  if (!say) return;
  clearTimeout(say.timer);
  say.element.remove();
  say = null;
}

function showSay(entry) {
  if (!shown || shown.dragged()) return;
  hideSay();
  const element = h(
    'button',
    {
      type: 'button',
      class: 'chat-say',
      'aria-label': t('Nowa wiadomość od postaci {name}. Otwórz rozmowę.', { name: entry.name }),
      onClick: () => {
        hideSay();
        openChat(entry);
      },
    },
    h('span', { class: 'chat-say-head' }, icon('mail', { size: 15 }), h('strong', { class: 'chat-say-name', text: entry.name })),
    h('span', { class: 'chat-say-text', text: !entry.mine && entry.text ? entry.text : t('Nowa wiadomość') }),
  );
  const rect = shown.button.getBoundingClientRect();
  const width = document.documentElement.clientWidth;
  if (rect.top + SIZE / 2 > window.innerHeight / 2) element.style.bottom = `${Math.round(window.innerHeight - rect.bottom)}px`;
  else element.style.top = `${Math.round(rect.top)}px`;
  if (rect.left + SIZE / 2 > width / 2) element.style.right = `${Math.round(width - rect.left + 8)}px`;
  else element.style.left = `${Math.round(rect.right + 8)}px`;
  document.body.append(element);
  say = { element, timer: setTimeout(hideSay, SAY_MS) };
}

function show() {
  const mail = h('span', { class: 'chat-bubble-mail', 'aria-hidden': 'true', hidden: true }, icon('mail', { size: 12 }), h('span', { class: 'chat-bubble-mail-count' }));
  const button = h('button', { type: 'button', class: 'chat-bubble', 'aria-label': t('Czat') }, icon('chat', { size: 26 }), h('span', { class: 'chat-bubble-dot', 'aria-hidden': 'true' }), mail);
  const bin = h('div', { class: 'chat-bubble-bin', 'aria-hidden': 'true', hidden: true }, icon('close', { size: 22 }));
  let drag = null;
  button.addEventListener('pointerdown', (event) => {
    if (event.button !== 0) return;
    // No text selection or dragging of the icon starts under the finger.
    event.preventDefault();
    const rect = button.getBoundingClientRect();
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY, dx: event.clientX - rect.left, dy: event.clientY - rect.top, moving: false };
    button.setPointerCapture?.(event.pointerId);
  });
  button.addEventListener('pointermove', (event) => {
    if (!drag || event.pointerId !== drag.id) return;
    if (!drag.moving && Math.hypot(event.clientX - drag.x, event.clientY - drag.y) < DRAG) return;
    if (!drag.moving) {
      drag.moving = true;
      hideSay();
      button.classList.add('chat-bubble--dragging');
      bin.hidden = false;
    }
    button.style.left = `${clamp(event.clientX - drag.dx, 0, document.documentElement.clientWidth - SIZE)}px`;
    button.style.top = `${clamp(event.clientY - drag.dy, 0, window.innerHeight - SIZE)}px`;
    bin.classList.toggle('chat-bubble-bin--near', overBin());
  });
  const end = (event, cancelled) => {
    if (!drag || event.pointerId !== drag.id) return;
    const { moving } = drag;
    drag = null;
    button.classList.remove('chat-bubble--dragging');
    if (!moving) {
      if (!cancelled) open();
      return;
    }
    const hide = !cancelled && overBin();
    bin.hidden = true;
    bin.classList.remove('chat-bubble-bin--near');
    if (hide) {
      setChatBubbleOn(false);
      toast(t('Kółko czatu schowane. Wróci po dotknięciu dymka przy prawej krawędzi ekranu.'));
      return;
    }
    const rect = button.getBoundingClientRect();
    const { top, bottom, left, right } = room();
    place = { side: rect.left + SIZE / 2 < (left + right) / 2 ? 'left' : 'right', y: bottom > top ? clamp((rect.top - top) / (bottom - top), 0, 1) : 1 };
    write(PLACE_KEY, JSON.stringify(place));
    stand();
  };
  button.addEventListener('pointerup', (event) => end(event, false));
  button.addEventListener('pointercancel', (event) => end(event, true));
  button.addEventListener('dragstart', (event) => event.preventDefault());
  // Enter or Space on the button (a tap is told by pointerup above).
  button.addEventListener('click', (event) => {
    if (event.detail === 0) open();
  });
  document.body.append(bin, button);
  shown = { button, bin, mail, dragged: () => Boolean(drag?.moving) };
  // The screens leave room under their last row for the button (styles.css),
  // so it covers no button at the end of a page (993).
  document.documentElement.classList.add('with-chat-bubble');
  stand();
  light();
}

function hide() {
  hideSay();
  if (!shown) return;
  shown.button.remove();
  shown.bin.remove();
  shown = null;
  document.documentElement.classList.remove('with-chat-bubble');
}

// A tap on the tab: the button is back, popping in at its place.
function bringBack() {
  setChatBubbleOn(true);
  if (!shown) return;
  shown.button.classList.add('chat-bubble--back');
  shown.button.focus({ preventScroll: true });
}

// The tab under the players online (#edge-tabs, online.js) while the
// button is hidden.
function showBack(wanted) {
  const edge = $('#edge-tabs');
  if (wanted && edge && !back) {
    back = h('button', { type: 'button', class: 'chat-back', onClick: bringBack }, icon('chat', { size: 16 }), h('span', { class: 'chat-back-dot', 'aria-hidden': 'true' }));
    edge.append(back);
  } else if (!wanted && back) {
    back.remove();
    back = null;
  }
}

// The narrator pointing at a place on the screen (narrator.js), which the
// button could stand over.
const narratorPoints = () => Boolean(document.querySelector('.guide'));
// The Czat has the chat right there, and a change of "Co nowego?" its own line
// to write in, which the button would stand over (screens/news.js).
const chatInSight = () =>
  // [Autorski Wgląd]
  // (A topic of the talks with the author too, screens/insight-talks.js.)
  /^#\/wglad\/temat\/\d/.test(location.hash) ||
  // [/Autorski Wgląd]
  // (And one of the guild's Forum, guild-forum.js.)
  /^#\/gildia\/forum\/\d/.test(location.hash) ||
  location.hash === '#/czat' ||
  /^#\/co-nowego\/\d/.test(location.hash);
// The narrator tells the chat's rules in his Społeczność chapter, on the
// Czat, where he takes the player from the Społeczność's tabs (narrator.js);
// a character made before his introduction has no list of his lines.
const rulesTold = () => !state.character?.tutorial || state.character.tutorial.includes('community-rules');

// The button as the game wants it now (app.js calls it with the side column).
export function updateChatBubble() {
  // Where the button may stand; turned off, its tab stands there instead.
  const allowed =
    Boolean(state.character) &&
    !$('#view-game')?.hidden &&
    Boolean($('#side')?.hidden) &&
    isUnlocked('community') &&
    rulesTold() &&
    !chatInSight() &&
    !narratorPoints();
  const wanted = allowed && chatBubbleOn();
  showBack(allowed && !chatBubbleOn());
  if (wanted && !shown) show();
  else if (!wanted && !shown?.dragged()) hide();
  else stand();
  light();
}

onChatNews(light);
onNewsDot(light);
onPrivateMessage(showSay);
window.addEventListener('hashchange', updateChatBubble);
window.addEventListener('resize', stand);
// The narrator's pointing comes and goes as an element of the page's body.
if (typeof MutationObserver === 'function') new MutationObserver(updateChatBubble).observe(document.body, { childList: true });
