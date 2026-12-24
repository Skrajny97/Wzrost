// The players online (the author, 7.11.2026: "Licznik graczy online.
// Wysuwana zakładka z boku ekranu tylko z ilością graczy"): a tab on the
// right edge of the game, at the edge of the main column on a computer,
// that slides out with the count of players online and back in at the next
// tap. The count is asked once a minute while the page is in sight
// (src/server/online.js), and at once when the tab slides out. The tabs on
// that edge stand in one column (#edge-tabs), where the way back to a hidden
// round chat button comes under this one (chat-bubble.js).
// While the tab is out, a second tab under it, "Lista", opens their list
// (the author, 13.11.2026: "Dodaj opcje otwierania listy graczy online pod
// zieloną kropka ilu graczy online jest"): the character each of them plays
// now, as the chat names its writer, the highest level first; a tap on a
// name shows that character (profile.js).
// Between them, with the Społeczność open, "Znajomi" with how many of the
// character's friends play now opens the friends in a sheet, those playing
// first, each with its dot and "Napisz", which opens their private
// conversation in the chat (#397, the player who asked for it, 16.12.2026:
// „Fajnie by było mieć łatwiejszy dostęp do znajomych i umieścić listę
// znajomych zaraz pod informacją ilości graczy online wtedy o wiele
// prościej byłoby zacząć czat”).

import { request } from './api.js';
import { wantConversation } from './chat-news.js';
import { h, icon } from './dom.js';
import { formatNumber, plural } from './format.js';
import { t } from './i18n.js';
import { CLASS_ICONS } from './icons.js';
import { openProfile } from './profile.js';
import { seenTag } from './screens/friends.js';
import { call, isUnlocked } from './state.js';
import { closeSheet, framedName, openSheet, tagAndCrest, withButton } from './ui.js';

const EVERY_MS = 60000;

let tab = null;
let listTab = null;
let friendsTab = null;
let count = null;
// How many of the character's friends play now.
let friendsCount = null;
let askedAt = 0;

async function ask() {
  askedAt = Date.now();
  try {
    const answer = await request('GET', '/api/online');
    count = answer.count;
    friendsCount = answer.friends ?? null;
  } catch {
    return;
  }
  show();
}

function show() {
  if (!tab) return;
  tab.querySelector('.online-count').textContent = count === null ? '…' : formatNumber(count);
  // The words in the count's form: "1 gracz", "2 gracze", "5 graczy" (the
  // code review of 13.11.2026: "1 graczy online" when one played).
  if (count !== null) tab.querySelector('.online-label').textContent = plural(count, 'gracz online', 'gracze online', 'graczy online');
  friendsTab.querySelector('.online-friends-count').textContent = friendsCount === null ? '' : formatNumber(friendsCount);
}

// One player in the list, as a chat line names its writer: the class, the
// account's name before the character's ("Wędrowiec (Radomira)"), the
// guild's tag, the role in the chat and the level; the player's own row lit.
function playerRow(player) {
  return h(
    'li',
    { class: player.own ? 'online-player online-player--own' : 'online-player' },
    icon(CLASS_ICONS[player.classId] ?? 'person', { size: 16, className: 'chat-class' }),
    framedName(
      h(
        'button',
        {
          type: 'button',
          class: player.account ? 'chat-name chat-name--account' : 'chat-name',
          'aria-label': t('{name}: zobacz postać', { name: player.name }),
          onClick: (event) => withButton(event.currentTarget, () => openProfile(player.name)),
        },
        player.account ? [h('span', { class: 'chat-account', text: player.account }), h('span', { class: 'chat-character', text: ` (${player.name})` })] : player.name,
      ),
      player.nameColor,
      player.name,
    ),
    tagAndCrest(player.guildTag, player.guildCrest),
    player.role && h('span', { class: `chat-role chat-role--${player.role}`, text: `(${player.role})` }),
    h('span', { class: 'chat-level online-player-level', text: t('poz. {level}', { level: player.level }) }),
  );
}

// The list in a sheet: how many play, then the players.
async function openList() {
  const view = await call('GET', '/api/online/players');
  count = view.count;
  show();
  const more = view.count - view.players.length;
  openSheet(
    h('h2', { class: 'sheet-title', text: t('Gracze online ({count})', { count: formatNumber(view.count) }) }),
    h('p', { class: 'sheet-text', text: t('Stuknij imię, żeby zobaczyć postać.') }),
    h('ul', { class: 'online-players' }, view.players.map(playerRow)),
    more > 0 && h('p', { class: 'sheet-text online-more', text: t('Poza listą: {count}.', { count: formatNumber(more) }) }),
  );
}

// A friend's dot in words, as in the Znajomi (screens/friends.js).
const STATUS = { online: 'online', busy: 'zajęty, teraz bez wymiany', offline: 'offline' };

// The count slid back in, with the tabs under it.
function fold() {
  tab.setAttribute('aria-expanded', 'false');
  listTab.hidden = true;
  friendsTab.hidden = true;
}

// "Napisz": the friend's private conversation in the chat, the side
// column's on a computer, else the Czat's own screen (chat-news.js), the
// tabs slid back in so they do not stand over it.
function write(person) {
  closeSheet();
  fold();
  if (!wantConversation({ id: person.characterId, name: person.name })) location.hash = '#/czat';
}

// A friend in the sheet: its dot, as the Znajomi show it, its class, name
// to tap, guild's tag, level and last time online, and "Napisz".
function friendRow(person) {
  return h(
    'li',
    { class: 'online-player online-friend' },
    h('span', { class: `friend-status friend-status--${person.status}`, role: 'img', 'aria-label': t(STATUS[person.status]), title: t(STATUS[person.status]) }),
    icon(CLASS_ICONS[person.classId] ?? 'person', { size: 16, className: 'chat-class' }),
    framedName(
      h('button', {
        type: 'button',
        class: 'chat-name',
        text: person.name,
        'aria-label': t('{name}: zobacz postać', { name: person.name }),
        onClick: (event) => withButton(event.currentTarget, () => openProfile(person.name)),
      }),
      person.nameColor,
      person.name,
    ),
    tagAndCrest(person.guildTag, person.guildCrest),
    h('span', { class: 'friend-level online-player-level' }, h('span', { class: 'chat-level', text: t('poz. {level}', { level: person.level }) }), seenTag(person.lastSeen, person.status !== 'offline')),
    h(
      'button',
      {
        type: 'button',
        class: 'button button--system button--small online-friend-write',
        'aria-label': t('Napisz do postaci {name}', { name: person.name }),
        onClick: () => write(person),
      },
      icon('mail', { size: 15 }),
      h('span', { text: t('Napisz') }),
    ),
  );
}

// The friends in a sheet: those whose players play now first, then by
// when they were last online, the latest first.
async function openFriends() {
  // Only a look: the Pojedynki towarzyskie stay unseen for the Znajomi.
  const view = await call('GET', '/api/friends?peek=1');
  const playing = (person) => person.status !== 'offline';
  const friends = [...view.friends].sort((a, b) => Number(playing(b)) - Number(playing(a)) || (b.lastSeen ?? 0) - (a.lastSeen ?? 0));
  friendsCount = friends.filter(playing).length;
  show();
  openSheet(
    h('h2', { class: 'sheet-title', text: t('Znajomi') }),
    h('p', {
      class: 'sheet-text',
      text:
        friends.length > 0
          ? t('W grze teraz: {count} z {all}. „Napisz” otwiera prywatną rozmowę na czacie.', { count: formatNumber(friendsCount), all: formatNumber(friends.length) })
          : t('Nie masz jeszcze znajomych. Zaprosisz ich w Społeczności, w części Znajomi.'),
    }),
    friends.length > 0 && h('ul', { class: 'online-players online-friends' }, friends.map(friendRow)),
    h(
      'div',
      { class: 'sheet-actions' },
      h('button', {
        type: 'button',
        class: 'button button--world',
        text: t('Wszyscy znajomi'),
        onClick: () => {
          closeSheet();
          location.hash = '#/spolecznosc/znajomi';
        },
      }),
    ),
  );
}

// Puts the tab into the game view once; `checkOnline` keeps it fresh.
export function mountOnline(view) {
  if (tab) return;
  tab = h(
    'button',
    {
      type: 'button',
      class: 'online-tab',
      'aria-expanded': 'false',
      'aria-label': t('Gracze online'),
      onClick: () => {
        const open = tab.getAttribute('aria-expanded') !== 'true';
        tab.setAttribute('aria-expanded', String(open));
        listTab.hidden = !open;
        friendsTab.hidden = !open || !isUnlocked('community');
        if (open) ask();
      },
    },
    h('span', { class: 'online-dot', 'aria-hidden': 'true' }),
    h('span', { class: 'online-body' }, h('strong', { class: 'online-count', text: '…' }), h('span', { class: 'online-label', text: t('graczy online') })),
  );
  listTab = h(
    'button',
    {
      type: 'button',
      class: 'online-list-tab',
      hidden: true,
      'aria-label': t('Lista graczy online'),
      onClick: (event) => withButton(event.currentTarget, openList),
    },
    icon('people', { size: 18 }),
    h('span', { text: t('Lista') }),
  );
  friendsTab = h(
    'button',
    {
      type: 'button',
      class: 'online-list-tab online-friends-tab',
      hidden: true,
      'aria-label': t('Znajomi w grze'),
      onClick: (event) => withButton(event.currentTarget, openFriends),
    },
    icon('person', { size: 18 }),
    h('span', { text: t('Znajomi') }),
    h('strong', { class: 'online-friends-count' }),
  );
  view.append(h('div', { class: 'edge-tabs', id: 'edge-tabs' }, tab, friendsTab, listTab));
  ask();
}

// Called every second by the page's ticker (app.js).
export function checkOnline() {
  if (!tab || document.hidden || Date.now() - askedAt < EVERY_MS) return;
  ask();
}
