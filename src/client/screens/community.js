// The Społeczność tab, from character level 5: a board with a square for
// each of its parts (data/community.json; #372, as the Walka's and the
// Postać's): the Znajomi with their daily Upominek (friends.js), the
// Ranking postaci (ranking.js), the Gildia (guild.js, a page of its own),
// the Przymierze (party.js) and the Sława, the character's Punkty Sławy
// (fame.js). Each opens on a page of its own (#/spolecznosc/znajomi, also
// from the shortcuts in the computer's menu) with "Powrót" to the board,
// and a square wears the gold dot while news waits in its part
// (chat-news.js). The Czat is not among them (the author, 10.11.2026: „Czat
// miał zniknąć z zakładki Społeczność a dalej tam jest”, „tylko z
// zakładki”): on a phone it opens from the round button over the game
// (../chat-bubble.js, screens/chat.js), on a computer it stands in the side
// column (../side.js); mountChat below draws it there. Under the heading
// waits a Wymiana proposed or going on (trade.js).
//
// The chat (src/server/chat.js) has a tab for each channel, Globalny and
// Wymiana, the Gildia's of the character's guild, which only its members
// see (guilds.js), and one for each private conversation, which only its two
// characters see; "Prywatna wiadomość" on a character's sheet opens one
// (profile.js), and its × closes it until a newer message comes. In the
// Wymiana a message can show up to three items of the bag and up to five
// kinds of materials, minerals, herbs, potions and camp resources, each with
// its number of pieces (goods.js), picked under the line to write in, for
// offers made in words; a tap on one shows its card.
// The newest messages are at the bottom, over the line to
// write in. While the chat
// is open and the page is in front, it asks for new messages every few
// seconds, and less often the longer nothing comes. A tap on a name shows
// that character (profile.js); a tap on someone else's message opens its
// sheet: report it, or hide that player's messages. The moderation (the
// admin and the moderators, marked by their names) also takes it down or
// silences its writer there, and has the reports in a sheet of their own.
// A tap on one's own message opens its sheet with "Usuń wiadomość", which
// takes it down for everyone once the player says so again (1.12.2026, the
// author: „Potrzebujemy możliwości usuwania wiadomości na czacie”;
// src/server/chat.js, deleteChat). While something is typed in the line,
// a counter on its upper edge says how many signs of the most it holds are
// used, counted as the server counts them (../chat-length.js).
// The rules come before the first message, and the hidden players wait in
// the Ustawienia czatu to be shown again (#356). The chat reaches down to
// the bottom bar, so the line to write in stays at the bottom of the
// screen, the messages right over it.
//
// "@" and the start of a name in the line suggests the characters that may
// be tagged in the tab shown (those who wrote there lately, the friends
// and the guild's members; in a private conversation its other one), and
// a tap puts "@" and the whole name in (../mentions.js). "Oznacz" in a
// message's sheet and on a character's sheet does the same. A message that
// tags the player shows gilded, and the tab of its channel lights until it
// is read (chat-news.js, src/server/mentions.js).
//
// Over the Gildia tab, under the tabs, stands the message its leader or a
// deputy pinned (1.12.2026, src/server/chat.js pinChat; the author:
// „funkcja "Przypnij"”): a slim bar with its writer's name and its words,
// two lines at most, a tap showing them whole. The leader and the deputies
// pin with "Przypnij" in a message's sheet, their own messages' too, and
// unpin with "Odepnij"; the others see it with the chat's next asking.

import { chatOrder, newsFirst, ordered, setChatOrder } from '../chat-order.js';
import { $, fill, h, icon } from '../dom.js';
import { dateTimeFormat, formatNumber } from '../format.js';
import {
  channelNews,
  channelNewest,
  channelRead,
  chatMuted,
  conversationNews,
  conversationsSeen,
  conversationTagged,
  fameNews,
  friendNews,
  guildChannel,
  guildNews,
  guildRead,
  guildTodoNews,
  isGlobalChannel,
  leadChannel,
  mentionChannel,
  mentionNews,
  partyChannel,
  staffChannel,
  veteransChannel,
  noticeNews,
  partyNews,
  onChatNews,
  privateNews,
  privateRead,
  setChatMuted,
} from '../chat-news.js';
import { accountNameHint, accountNameRow } from '../account-name.js';
import { chatBubbleRow } from '../chat-bubble.js';
import { chatLength, lengthState } from '../chat-length.js';
import { recrest } from '../crest.js';
import { discordButton } from '../discord.js';
import { language, t } from '../i18n.js';
import { CLASS_ICONS } from '../icons.js';
import { enterSends, fitWords } from '../growing-box.js';
import { GOODS_KINDS, goodsArt, goodsHeading, goodsKindName, ownedCount, ownedGoods } from '../goods.js';
import { appendMention, matchingPeople, taggedParts, typedMention, withMention } from '../mentions.js';
import { faqMarks, linkedText, namesFaq } from '../links.js';
import { inIosApp } from '../native-app.js';
import { askTranslation, translationWords } from '../translation.js';
import { slideInRow } from '../slide-row.js';
import { squareDoors } from '../square-doors.js';
import { openProfile } from '../profile.js';
// [Autorski Wgląd]
// [Serwery]
import { OWN_SERVER, serverHere } from '../server.js';
// [/Serwery]
// [/Autorski Wgląd]
import { call, isUnlocked, state } from '../state.js';
import { chatRole, closeSheet, confirmAction, framedName, messageStamp, openSheet, pageHeading, tagAndCrest, toast, withButton } from '../ui.js';
import { bagSortRow, itemDetails, itemSummary, sortedTiles } from './character.js';
import { mountFame } from './fame.js';
import { mountFriends } from './friends.js';
import { mountParty } from './party.js';
import { lockedScreen } from './locked.js';
import { mountRanking } from './ranking.js';
import { tradeBanner } from './trade.js';

// The links in a message (links.js): the admin's, and those of a guild's
// leader and deputies in its channels (#360), as the server marks them.
const hasLink = (message) => (message.links === true || message.role === 'admin') && /https?:\/\//i.test(message.text);

// A message's words with what in them leads somewhere: the addresses where
// it may hold them (hasLink), and the questions of the FAQ it names, which
// anyone may send (../links.js, faqMarks).
export const hasWay = (message) => hasLink(message) || namesFaq(message.text ?? '');
export const withWays = (message) => (hasLink(message) ? linkedText(message.text) : [message.text]).flatMap((part) => (typeof part === 'string' ? faqMarks(part) : [part]));

// The most messages the page keeps; older ones leave from the top.
const SHOWN = 200;

// The guild's channel among the chat's tabs (chat.js resolves it), its
// name in the page's language.
const GUILD = {
  id: 'guild',
  get name() {
    return t('Gildia');
  },
};
// The channel of the guild's leader and deputies beside it, only theirs
// (998.2, accepted by the author on 16.11.2026).
const LEAD = {
  id: 'lead',
  get name() {
    return t('Dowództwo');
  },
};
// The channel of the character's Drużyna, only its members' (the author,
// 16.11.2026: „Stwórz też czat dla założonej Drużyny”).
const PARTY = {
  id: 'party',
  get name() {
    return t('Przymierze');
  },
};

// The moderation's channel, only the admin's and the moderators' (the
// author, 18.11.2026: „dodaj też zakładkę czatu dla administracji (i
// moderatorów) nazwij go administracja”).
const STAFF = {
  id: 'staff',
  get name() {
    return t('Administracja');
  },
};

// The veterans' channel, theirs and the moderation's (the author, 28.12.2026:
// „dla Weteranów specjalną zakładkę czatu”).
const VETERANS = {
  id: 'veterans',
  get name() {
    return t('Weterani');
  },
};

// A silence "na stałe" (chat.js).
const FOREVER = 8.64e15;
export const untilText = (until) => (until >= FOREVER ? t('na stałe') : t('do {time}', { time: dateTimeFormat.format(new Date(until)) }));

// The chat's channels the character has, in the order of their tabs: the
// player's own on this device (chat-order.js, 1039.3), else the game's, with
// the guild's and the party's among them while the character is in one,
// the moderation's for the admin and the moderators, and the veterans'.
export function chatTabs() {
  const chat = state.content.chat;
  return ordered([
    ...chat.channels,
    ...(guildChannel() ? [GUILD] : []),
    ...(leadChannel() ? [LEAD] : []),
    ...(partyChannel() ? [PARTY] : []),
    ...(staffChannel() ? [STAFF] : []),
    ...(veteransChannel() ? [VETERANS] : []),
  ]);
}

// A channel's tab slides into another place among the channels' tabs
// (1039.3; the author: „niech będzie można je po prostu slideować te
// zakładki na czacie”; slide-row.js): held still a moment it lifts and
// follows the finger (or the mouse); let go, it stays there, and the
// channels' new order is kept (keepOrder). While a tab slides, the bar is
// not drawn anew (renderTabs). A tab shown in front for its news
// (chat-tab--ahead, #433) does not slide.
const CHAT_SLIDE = { items: '.chat-tab[data-channel]:not(.chat-tab--ahead)', lifted: 'chat-tab--lifted', sliding: 'chat-tabs--sliding', key: 'channel' };

// The part whose square opens the Gildia's own page (screens/guild.js).
const GUILD_PAGE_SECTION = 'guilds';
// The parts' icons and lights of news, also for their shortcuts under
// Społeczność in the computer's menu (layout.js).
export const SECTION_ICONS = { friends: 'people', ranking: 'trophy', guilds: 'banner', party: 'swords', fame: 'star' };
export const SECTION_NEWS = { friends: friendNews, party: partyNews, guilds: () => guildNews() || guildTodoNews() || noticeNews(), fame: fameNews };
// The board's address, and the words of each part's page under it (app.js),
// for its square and its shortcut; the Gildia has its page.
export const COMMUNITY_HUB = '#/spolecznosc';
const SECTION_SLUGS = { friends: 'znajomi', ranking: 'ranking', party: 'przymierze', fame: 'slawa' };
// Addresses of before, still opening their part: the Drużyna is the
// Przymierze since 1.12.2026 (1290 A).
const OLD_SLUGS = { druzyna: 'party' };
export const sectionHash = (id) => (id === GUILD_PAGE_SECTION ? '#/gildia' : SECTION_SLUGS[id] ? `${COMMUNITY_HUB}/${SECTION_SLUGS[id]}` : COMMUNITY_HUB);

// The board (#372; the author, 15.12.2026: „Takimi samymi kwadratowymi
// kafelkami chcemy zrobić zakładkę "Społeczność"”, „po kliknięciu w nią
// wszystkie zakładki w formie kwadratowych kafelków”), or the page of the
// part its address names (`params.section`), with "Powrót" to the board; a
// word no open part has shows the board.
export function mountCommunity(container, context) {
  if (!isUnlocked('community')) return lockedScreen('community', 'Społeczność')(container, context);
  const sections = state.content.community.sections;
  const asked = OLD_SLUGS[context.params?.section] ? SECTION_SLUGS[OLD_SLUGS[context.params.section]] : context.params?.section;
  const named = asked && sections.find((section) => !section.soon && SECTION_SLUGS[section.id] === asked);
  // The Wymiana as it is now, under the heading of both.
  const trade = h('div', { class: 'community-trade' }, tradeBanner());
  const stopTrade = onChatNews(() => fill(trade, tradeBanner()));
  const shown = named ? sectionPage(container, named, trade, context) : communityBoard(container, sections, trade);
  return {
    update: shown.update,
    unmount() {
      shown.unmount();
      stopTrade();
    },
  };
}

// The board: the Społeczność's name with the Discord mark, opening the
// game's server by its invite link when there is one (the author,
// 10.11.2026: „Musimy dodać ikonkę Discorda do gry.”, ../discord.js), the
// Wymiana, and a square for each part (art/squares/community-*), with the
// gold dot while news waits in it and "Wkrótce" under one still to come.
// The narrator points at the squares, and at the Przymierze's from the
// level it opens at (narrator.js).
function communityBoard(container, sections, trade) {
  const heading = pageHeading(t('Społeczność'));
  const discord = discordButton();
  const doors = h('div', { class: 'community-doors', 'data-guide': 'community-doors' });
  const render = () =>
    fill(
      doors,
      squareDoors(
        sections.map((section) => ({
          id: section.id,
          art: `community-${section.id}`,
          name: section.name,
          hash: sectionHash(section.id),
          dot: !section.soon && SECTION_NEWS[section.id]?.() && t('nowe'),
          soon: Boolean(section.soon),
        })),
        { label: t('Części Społeczności'), guide: 'community-door', open: () => {} },
      ),
    );
  fill(container, discord ? h('div', { class: 'community-heading' }, heading, discord) : heading, trade, doors);
  render();
  // News in a part while the board is open lights its square.
  const stop = onChatNews(render);
  return { update: render, unmount: stop };
}

// A part's page: its name with "Powrót" to the board, the Wymiana, and the
// part; its shortcut lights in the computer's menu (app.js).
function sectionPage(container, section, trade, context) {
  const MOUNTS = { friends: mountFriends, ranking: mountRanking, party: mountParty, fame: mountFame };
  const body = h('div', { class: 'community-body' });
  fill(container, pageHeading(section.name, null, { back: COMMUNITY_HUB, backGuide: 'community-back' }), trade, body);
  context.setPart?.(section.id);
  const part = MOUNTS[section.id](body);
  return { update: undefined, unmount: () => part?.unmount?.() };
}

// The bell by the chat's line to write in (mountChat): it mutes the
// Globalny's light, on the round chat button and on the chat's tab
// (chat-news.js), on this device; private messages and tags light them
// still. `unmount` stops it following another bell's change.
export function chatBell() {
  const bell = h('button', {
    type: 'button',
    class: 'community-bell chat-bell',
    onClick: () => {
      setChatMuted(!chatMuted());
      render();
      toast(chatMuted() ? t('Powiadomienia czatu wyciszone: nowe wiadomości nie zapalą kropki.') : t('Powiadomienia czatu włączone.'));
    },
  });
  function render() {
    const muted = chatMuted();
    bell.setAttribute('aria-pressed', String(muted));
    bell.setAttribute('aria-label', t('Wycisz powiadomienia czatu'));
    bell.title = muted ? t('Powiadomienia czatu wyciszone') : t('Powiadomienia czatu włączone');
    fill(bell, icon(muted ? 'bell-off' : 'bell', { size: 20 }));
  }
  render();
  return { element: bell, unmount: onChatNews(render) };
}

// "Ustawienia czatu" (#355): every option of the chat in one sheet (#356,
// the author, 15.12.2026: „ustawienia czatu powinny … zawierać wszystkie
// dotychczasowe opcje czatu”), from the gear by the chat's title (mountChat,
// settingsButton), which stays in sight with the rooms' tabs while the
// messages scroll (screens/chat.js): the Globalny's light on this device, as
// the bell by the line to write in; whether "@wszyscy" in its guild's
// channel tags the character, kept with it on every device
// (src/server/mentions.js); the round chat button on a phone and the
// account's name for the chat, both in the Ustawienia too; and the
// characters hidden, each to show again. `hidden` are those hidden now,
// `show` shows one again and answers with those still hidden.
function openChatSettings({ hidden, show }) {
  openSheet(
    h('h2', { class: 'sheet-title', text: t('Ustawienia czatu') }),
    h('dl', { class: 'status-list chat-settings' }, mutedRow(), everyoneRow(), inIosApp() && translateRow(), chatBubbleRow(), accountNameRow(), hiddenRow(hidden, show)),
  );
}

// The bell's choice as a switch: on, new messages of the Globalny light the
// chat; muted, only tags and the other conversations do (chat-news.js).
function mutedRow() {
  const toggle = h('button', { type: 'button', class: 'toggle', role: 'switch', 'aria-labelledby': 'chat-muted-label', 'aria-describedby': 'chat-muted-hint' });
  const show = () => {
    const on = !chatMuted();
    toggle.setAttribute('aria-checked', String(on));
    toggle.textContent = on ? t('Włączone') : t('Wyciszone');
  };
  toggle.addEventListener('click', () => {
    setChatMuted(!chatMuted());
    show();
  });
  show();
  return h(
    'div',
    { class: 'status-row status-row--hinted' },
    h('dt', { id: 'chat-muted-label', text: t('Powiadomienia czatu') }),
    h('dd', {}, toggle),
    h('dd', {
      class: 'status-hint',
      id: 'chat-muted-hint',
      text: t('Nowe wiadomości na Globalnym zapalają kropkę przy czacie. Po wyciszeniu zapalą ją tylko oznaczenia i pozostałe rozmowy. Działa na tym urządzeniu, tak jak dzwonek przy okienku pisania.'),
    }),
  );
}

// "Tłumaczenie wiadomości", in the iPhone app only: the agreement, given or
// taken back.
function translateRow() {
  let agreed = false;
  const toggle = h('button', { type: 'button', class: 'toggle', role: 'switch', 'aria-labelledby': 'chat-translate-label', 'aria-describedby': 'chat-translate-hint', 'aria-checked': 'false', disabled: true, text: '…' });
  const row = h(
    'div',
    { class: 'status-row status-row--hinted' },
    h('dt', { id: 'chat-translate-label', text: t('Tłumaczenie wiadomości') }),
    h('dd', {}, toggle),
    h('dd', { class: 'status-hint', id: 'chat-translate-hint', text: translationWords() }),
  );
  const show = (settings) => {
    // No translations on this server.
    if (settings.translate === undefined) return row.remove();
    agreed = settings.translate;
    toggle.disabled = false;
    toggle.setAttribute('aria-checked', String(agreed));
    toggle.textContent = agreed ? t('Włączone') : t('Wyłączone');
  };
  toggle.addEventListener('click', () => withButton(toggle, async () => show(await call('POST', '/api/chat/settings', { translate: !agreed }))));
  call('GET', '/api/chat/settings').then(show, () => {
    toggle.textContent = t('brak połączenia');
  });
  return row;
}

// "Oznaczenie @wszyscy" (#355), asked of the server as the sheet opens.
function everyoneRow() {
  let everyone = true;
  const toggle = h('button', {
    type: 'button',
    class: 'toggle',
    role: 'switch',
    'aria-labelledby': 'chat-everyone-label',
    'aria-describedby': 'chat-everyone-hint',
    'aria-checked': 'false',
    disabled: true,
    text: '…',
  });
  const show = (settings) => {
    everyone = settings.everyone;
    toggle.disabled = false;
    toggle.setAttribute('aria-checked', String(everyone));
    toggle.textContent = everyone ? t('Włączone') : t('Wyłączone');
  };
  toggle.addEventListener('click', () => withButton(toggle, async () => show(await call('POST', '/api/chat/settings', { everyone: !everyone }))));
  call('GET', '/api/chat/settings').then(show, () => {
    toggle.textContent = t('brak połączenia');
  });
  return h(
    'div',
    { class: 'status-row status-row--hinted' },
    h('dt', { id: 'chat-everyone-label', text: t('Oznaczenie @wszyscy') }),
    h('dd', {}, toggle),
    h('dd', {
      class: 'status-hint',
      id: 'chat-everyone-hint',
      text: t('Gdy ktoś z gildii napisze na jej czacie @wszyscy, oznaczy wszystkich członków, a kto ma włączone powiadomienia, dostanie je na telefon. Po wyłączeniu @wszyscy Cię pominie, ale po imieniu nadal można Cię oznaczyć.'),
    }),
  );
}

// "Ukryte postacie": the characters whose messages the player hides
// ("Ukryj wiadomości tej postaci" on a message), each with "Pokaż", which
// brings their messages back in their places. Over the chat until #356.
function hiddenRow(hidden, show) {
  const list = h('ul', { class: 'chat-blocked-list', 'aria-labelledby': 'chat-hidden-label' });
  // Rows of another list, under the chat's.
  let others = [];
  let chat = hidden;
  const row = (name, bring) =>
    h(
      'li',
      {},
      h('span', { text: name }),
      h('button', {
        type: 'button',
        class: 'button button--world button--small',
        text: t('Pokaż'),
        onClick: (event) =>
          withButton(event.currentTarget, async () => {
            await bring();
            draw();
          }),
      }),
    );
  const draw = () =>
    fill(
      list,
      chat.length + others.length === 0 && h('li', { class: 'muted', text: t('Nie ukrywasz żadnej postaci.') }),
      chat.map(({ id, name }) => row(name, async () => (chat = await show(id)))),
      others,
    );
  draw();
  // [Serwery]
  // The comments under "Co nowego?" are the game's own server's, and so are
  // those hidden there: on another they stand here too, by a word that says so
  // (src/server/chat.js, hiddenInChat).
  const elsewhere = ({ blocked }) => {
    others = blocked.map(({ id, name }) => row(t('{name} (w\u00a0komentarzach)', { name }), async () => elsewhere(await call('POST', '/api/news/talk/hidden', { id }))));
    draw();
  };
  if (serverHere() !== OWN_SERVER) call('GET', '/api/news/talk/hidden').then(elsewhere, () => {});
  // [/Serwery]
  return h(
    'div',
    { class: 'status-row status-row--hinted chat-settings-hidden' },
    h('dt', { id: 'chat-hidden-label', text: t('Ukryte postacie') }),
    h('dd', { class: 'status-hint', text: t('Nie widzisz ich wiadomości na czacie i nie możecie pisać do siebie prywatnie.') }),
    h('dd', { class: 'chat-settings-list' }, list),
  );
}

// The Czat: its tabs, its notices and the room of messages. `person` is the
// private conversation to open first, `mention` a name to tag in the
// Globalny's line ("Oznacz" on a character's sheet); else it opens on the
// channel where a message that tags the player waits unread, or on the
// Globalny. Its `settingsButton` is the gear of the Ustawienia czatu, for
// the caller to put by the chat's title.
// Also in the side column on a computer (side.js), with its own `id` for
// the line to write in, scrolling in its own box (`scroller`) and not the
// page.
export function mountChat(container, { bar, person = null, mention = null, id = 'chat', scroller = null }) {
  const chat = state.content.chat;
  const tagWords = chat.mentions.texts;
  // The channel shown, or the other character of the private conversation
  // shown (null on a channel), and the private conversations for the tabs.
  const tagged = person || mention ? null : mentionChannel();
  let channel = (tagged === GUILD.id && guildChannel() ? GUILD : chat.channels.find((entry) => entry.id === tagged)) ?? chatTabs()[0];
  let talk = person && { id: person.id, name: person.name };
  // The items of the bag the next message in the Wymiana shows, and its
  // goods with the number of pieces of each (goods.js).
  let attached = [];
  let goods = [];
  let conversations = [];
  let messages = [];
  let account = null;
  // The Gildia tab's pinned message (src/server/chat.js, pinView) and
  // whether the player pins and unpins there, as its leader or a deputy,
  // from the tab's last answer.
  let pin = null;
  let canPin = false;
  // Whether the player adds links in this guild channel, as its leader or a
  // deputy (#360; src/server/chat.js, canLink), from the tab's last answer.
  let canLink = false;
  // How many times the player pinned or unpinned here, so an answer asked
  // for before that does not bring the pin of before back.
  let pinned = 0;
  // Whether the tab shown has had its first answer.
  let loaded = false;
  let error = null;
  let timer = null;
  let delay = chat.pollSeconds.min;
  let asking = false;
  let gone = false;

  const notices = h('div', { class: 'chat-notices' });
  const list = h('ol', { class: 'chat-list', 'aria-label': t('Wiadomości') });
  const empty = h('p', { class: 'muted chat-empty', text: t('Wczytywanie…') });
  // Over the leaders' channel, who reads it (998.2).
  const leadNote = h('p', { class: 'muted chat-lead-note', text: t('Kanał lidera i zastępców. Członkowie gildii go nie widzą.'), hidden: true });
  // The Gildia tab's pinned message, under the tabs (renderPin), so it stays
  // in sight however far the messages go.
  const pinBar = h('div', { class: 'chat-pin', hidden: true });
  const placeholder = () => (talk ? t('Do postaci {name}…', { name: talk.name }) : channel.items ? t('Napisz ofertę…') : t('Napisz wiadomość…'));
  // The admin writes links too, their addresses beyond the length shown,
  // and much longer messages (1.12.2026); a guild's leader and deputies
  // write links in its channels (canLink, #360).
  const admin = Boolean(state.user?.author);
  const links = () => admin || (canLink && !talk);
  // The most signs a message may have as the chat shows it.
  const limit = admin ? chat.adminMaxLength : chat.maxLength;
  const text = h('textarea', {
    id: `${id}-text`,
    rows: '1',
    maxlength: String(admin ? chat.linkMaxLength : chat.maxLength),
    autocomplete: 'off',
    enterkeyhint: 'send',
    placeholder: ' ',
    'aria-label': t('Wiadomość'),
    'aria-describedby': `${id}-count`,
  });
  // The signs used of the most a message may have, "123/500", while
  // something is typed (the author, 1.12.2026: „powinien być licznik i
  // gracza i admina ile znaków zużyto w trakcie pisania wiadomości”),
  // counted as the server counts them (../chat-length.js): gold from 90%,
  // red at the most. It sits on the line's upper edge, so it takes no room
  // from the line or from Wyślij.
  const counter = h('span', { class: 'chat-count', id: `${id}-count`, hidden: true });
  function countSigns() {
    const used = chatLength(text.value, links());
    const look = lengthState(used, limit);
    counter.hidden = used === 0;
    counter.classList.toggle('chat-count--near', look === 'near');
    counter.classList.toggle('chat-count--full', look === 'full');
    counter.textContent = used === 0 ? '' : `${used}/${limit}`;
    // A line too narrow for it (the admin's in the Wymiana, with the pouch
    // and the link beside it): the signs used alone, the colour still
    // telling how near the most they are.
    if (used > 0 && counter.offsetWidth > field.clientWidth - 8) counter.textContent = String(used);
  }
  // What to write, over the empty line: ended with "…" where it has no room, as a box
  // of several lines does not end its own.
  const boxHint = h('span', { class: 'chat-field-hint', 'aria-hidden': 'true', text: placeholder() });
  const field = h('span', { class: 'chat-field' }, text, boxHint, counter);
  const sendButton = h('button', { type: 'submit', class: 'button button--system chat-send', text: t('Wyślij') });
  const attachButton = h(
    'button',
    { type: 'button', class: 'icon-button chat-attach', 'aria-label': t('Pokaż przedmioty i materiały'), onClick: () => pickOffer() },
    icon('pouch', { size: 20 }),
  );
  // "Dodaj link", the admin's, and in a guild's channels its leader's and
  // deputies' (#360): a label and an address, put into the message as
  // [label](address).
  const linkButton = h(
    'button',
    { type: 'button', class: 'icon-button chat-attach chat-link-add', 'aria-label': chat.link.button, title: chat.link.button, hidden: !admin, onClick: () => openLinkSheet() },
    icon('link', { size: 20 }),
  );
  // The button and the line as the channel lets the player write: with
  // links, the addresses go beyond the length shown.
  function renderLinks() {
    const on = links();
    linkButton.hidden = !on;
    text.maxLength = on ? chat.linkMaxLength : chat.maxLength;
    countSigns();
  }
  function openLinkSheet() {
    const words = chat.link;
    const label = h('input', { type: 'text', id: `${id}-link-label`, class: 'chat-link-input', maxlength: '80', autocomplete: 'off', placeholder: 'Changelog - 1' });
    const address = h('input', { type: 'url', id: `${id}-link-url`, class: 'chat-link-input', maxlength: '500', autocomplete: 'off', inputmode: 'url', placeholder: 'https://' });
    const field = (input, words) => h('div', { class: 'chat-link-field' }, h('label', { for: input.id, class: 'field-label', text: words }), input);
    const insert = h('button', {
      type: 'button',
      class: 'button button--system',
      text: words.insert,
      onClick: () => {
        const shown = label.value.replace(/[[\]]/g, '').trim();
        const target = address.value.trim();
        if (!shown) return toast(words.noLabel);
        if (!/^https?:\/\/[^\s()]+$/i.test(target)) return toast(words.invalid);
        text.value = `${text.value.trim()} [${shown}](${target})`.trim();
        wordsChanged();
        closeSheet();
        text.focus();
      },
    });
    openSheet(
      h('h2', { class: 'sheet-title', text: words.title }),
      h(
        'div',
        { class: 'chat-link-sheet' },
        h('p', { class: 'sheet-text', text: words.lead }),
        field(label, words.label),
        field(address, words.url),
        h('div', { class: 'sheet-actions' }, h('button', { type: 'button', class: 'button button--world', text: t('Anuluj'), onClick: closeSheet }), insert),
      ),
    );
    label.focus();
  }
  // The bell by the line to write in (the author, 20.11.2026: „dodać
  // dzwonek powiadomień jako wyłącznik gdzieś w okolicach rubryki do
  // pisania”): by the chat's title it went up with the page over the
  // messages, seen only for a moment on a change of tab. It stays by the line,
  // and by the rules or the note of a muted chat when those stand there.
  const bell = chatBell();
  // The gear of the Ustawienia czatu (#355, #356), for the caller to put by
  // the chat's title; the characters hidden come from the last answer.
  const settingsButton = h(
    'button',
    {
      type: 'button',
      class: 'community-bell chat-settings-button',
      'aria-label': t('Ustawienia czatu'),
      title: t('Ustawienia czatu'),
      onClick: () => openChatSettings({ hidden: account?.blocked ?? [], show: showHidden }),
    },
    icon('gear', { size: 20 }),
  );
  const attachedList = h('ul', { class: 'chat-attached', 'aria-label': t('Przedmioty i materiały w wiadomości') });
  // The names "@" suggests, over the line (see suggest below).
  const suggestions = h('ul', { class: 'chat-mentions', id: `${id}-mentions`, role: 'listbox', 'aria-label': tagWords.suggestions, hidden: true });
  const formRow = h('div', { class: 'chat-form-row' }, bell.element, attachButton, linkButton, field, sendButton);
  const form = h(
    'form',
    {
      class: 'chat-form',
      onSubmit: (event) => {
        event.preventDefault();
        withButton(sendButton, send);
      },
    },
    suggestions,
    attachedList,
    formRow,
  );
  // After every change of its words the line is as high as they are, the newest
  // messages still in sight over it, and counts them.
  function wordsChanged() {
    const [follow, high] = [atBottom(), form.offsetHeight];
    fitWords(text, formRow);
    if (follow && form.offsetHeight !== high) toBottom();
    countSigns();
  }

  // "@" and the start of a name before the caret: the characters that may
  // be tagged in the tab shown whose names start so, a tap putting the whole
  // name in. Those who wrote in the tab lately come first, the newest
  // first, then the friends and the guild's members (/api/chat/people, asked
  // once); in the guild's channel only its members, "wszyscy" (the whole
  // guild, #355) before them, in a private conversation only its other one,
  // as only they read it.
  let people = null;
  let peopleAsked = false;
  let typed = null;
  let offered = [];
  let chosen = 0;
  async function askPeople() {
    if (peopleAsked) return;
    peopleAsked = true;
    try {
      people = await call('GET', '/api/chat/people');
    } catch {
      people = { friends: [], guild: [] };
    }
    if (!gone) suggest();
  }
  function taggable() {
    if (talk) return [{ name: talk.name, classId: conversations.find((entry) => entry.id === talk.id)?.classId }];
    if (channel.id === GUILD.id) return [{ name: tagWords.everyone, everyone: true }, ...(people?.guild ?? [])];
    if (channel.id === LEAD.id) return people?.guild ?? [];
    // No one is tagged in the party's channel (src/server/mentions.js).
    if (channel.id === PARTY.id) return [];
    // A writer by its character's name and by its account's name, which
    // tags it too (15.11.2026).
    const writers = messages
      .filter((message) => !message.own && !message.system)
      .reverse()
      .flatMap((message) => [{ name: message.name, classId: message.classId }, ...(message.account ? [{ name: message.account, classId: message.classId }] : [])]);
    return [...writers, ...(people?.friends ?? []), ...(people?.guild ?? [])];
  }
  function closeSuggestions() {
    typed = null;
    offered = [];
    suggestions.hidden = true;
    text.removeAttribute('aria-activedescendant');
    text.setAttribute('aria-expanded', 'false');
  }
  function suggest() {
    typed = document.activeElement === text ? typedMention(text.value, text.selectionStart ?? text.value.length) : null;
    if (!typed) return closeSuggestions();
    if (!talk) askPeople();
    offered = matchingPeople(typed.query, taggable(), chat.mentions.suggestions);
    if (offered.length === 0) return closeSuggestions();
    chosen = Math.min(chosen, offered.length - 1);
    fill(
      suggestions,
      offered.map((person, index) =>
        h(
          'li',
          { role: 'presentation' },
          h(
            'button',
            {
              type: 'button',
              id: `${id}-mention-${index}`,
              class: 'chat-mention-option',
              role: 'option',
              tabindex: '-1',
              'aria-selected': String(index === chosen),
              // The line keeps the focus, and the phone its keyboard.
              onMousedown: (event) => event.preventDefault(),
              onClick: () => pick(person),
            },
            icon(person.everyone ? 'people' : (CLASS_ICONS[person.classId] ?? 'person'), { size: 16, className: 'chat-class' }),
            h('span', { class: 'chat-mention-name', text: person.name }),
            person.everyone && h('span', { class: 'chat-mention-note', text: tagWords.everyoneNote }),
          ),
        ),
      ),
    );
    suggestions.hidden = false;
    text.setAttribute('aria-expanded', 'true');
    text.setAttribute('aria-activedescendant', `${id}-mention-${chosen}`);
  }
  function pick(person) {
    if (!typed) return;
    const next = withMention(text.value, typed.start, text.selectionStart ?? text.value.length, person.name);
    text.value = next.value;
    wordsChanged();
    text.focus();
    text.setSelectionRange(next.caret, next.caret);
    chosen = 0;
    closeSuggestions();
  }
  text.setAttribute('aria-controls', suggestions.id);
  text.setAttribute('aria-expanded', 'false');
  enterSends(text, () => sendButton.click());
  text.addEventListener('input', () => {
    chosen = 0;
    suggest();
    wordsChanged();
  });
  text.addEventListener('click', suggest);
  text.addEventListener('keyup', (event) => {
    if (['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) suggest();
  });
  text.addEventListener('blur', () => setTimeout(() => document.activeElement !== text && closeSuggestions(), 150));
  // With the list open: up and down choose, Enter and Tab put the name in,
  // Escape closes it.
  text.addEventListener('keydown', (event) => {
    if (suggestions.hidden || offered.length === 0) return;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      chosen = (chosen + (event.key === 'ArrowDown' ? 1 : offered.length - 1)) % offered.length;
      suggest();
    } else if (event.key === 'Enter' || event.key === 'Tab') {
      event.preventDefault();
      pick(offered[chosen]);
    } else if (event.key === 'Escape') {
      event.preventDefault();
      closeSuggestions();
    }
  });

  // "Oznacz": "@" and the whole name at the end of the line, the line in
  // front, at once or as soon as it shows. A private conversation tags only
  // its other one, so another name goes to the Globalny.
  function tag(name) {
    if (talk && talk.name.toLowerCase() !== name.toLowerCase()) switchTo(chatTabs()[0], null);
    text.value = appendMention(text.value, name);
    wordsChanged();
    closeSuggestions();
    if (!form.isConnected) {
      focusLine = true;
      return;
    }
    text.focus();
    text.setSelectionRange(text.value.length, text.value.length);
  }
  // Whether the player may write now: the rules accepted, not silenced.
  const canWrite = () => Boolean(account?.rulesAccepted) && !account?.mutedUntil;
  // The line takes the focus once it shows (a name put in before).
  let focusLine = false;

  // The items and goods picked for the next message, each with a × to leave
  // it out; the button to pick them only in a channel with items.
  function renderAttached() {
    attachButton.hidden = Boolean(talk) || !channel.items;
    const drop = (label, leave) =>
      h(
        'button',
        {
          type: 'button',
          class: 'chat-attached-drop',
          'aria-label': label,
          onClick: () => {
            leave();
            renderAttached();
          },
        },
        icon('close', { size: 14 }),
      );
    fill(
      attachedList,
      attached.map((item) =>
        h(
          'li',
          { class: 'chat-attached-item' },
          h('span', { class: 'item-name', vars: { '--rarity': item.color }, text: item.name }),
          drop(t('Bez przedmiotu {name}', { name: item.name }), () => {
            attached = attached.filter((other) => other.id !== item.id);
          }),
        ),
      ),
      goods.map((good) =>
        h(
          'li',
          { class: 'chat-attached-item chat-attached-good' },
          h('span', { class: 'potion-pick-art' }, goodsArt(good, 20)),
          h('span', { class: 'item-name', vars: good.color ? { '--rarity': good.color } : {}, text: `${good.name} ×${formatNumber(good.count)}` }),
          drop(t('Bez materiału {name}', { name: good.name }), () => {
            goods = goods.filter((other) => other !== good);
          }),
        ),
      ),
    );
    attachedList.hidden = attached.length === 0 && goods.length === 0;
  }

  // What the next message shows, in a sheet of two tabs: up to
  // chat.itemsMax items of the bag, and up to chat.stacksMax kinds of goods,
  // each with as many pieces as the player types, all it has to start with.
  function pickOffer() {
    const bag = state.character.bag ?? [];
    const owned = ownedGoods(state.character);
    const keyOf = (good) => `${good.kind} ${good.id}`;
    const picked = new Set(attached.map((item) => item.id).filter((id) => bag.some((item) => item.id === id)));
    // The goods chosen, by kind and id, with the pieces to show: those
    // picked before, at most as many as the character has now.
    const chosen = new Map(
      goods.flatMap((good) => {
        const have = owned.find((one) => keyOf(one) === keyOf(good));
        return have ? [[keyOf(good), Math.min(good.count, have.count)]] : [];
      }),
    );
    let tab = picked.size === 0 && chosen.size > 0 ? 'goods' : 'items';
    const tabs = h('div', { class: 'segmented chat-offer-tabs', role: 'group', 'aria-label': t('Co pokaże wiadomość') });
    const body = h('div', { class: 'chat-offer-body' });
    const tabButton = (id, label) =>
      h('button', {
        type: 'button',
        class: 'segmented-option',
        'aria-pressed': String(tab === id),
        text: label,
        onClick: () => {
          tab = id;
          draw();
        },
      });
    const itemRow = (item) => {
      const row = h(
        'button',
        {
          type: 'button',
          class: 'item-row trade-pick',
          'aria-pressed': String(picked.has(item.id)),
          onClick: () => {
            if (picked.has(item.id)) picked.delete(item.id);
            else if (picked.size >= chat.itemsMax) {
              toast(t('Jedna wiadomość pokaże najwyżej {count} przedmioty.', { count: chat.itemsMax }));
              return;
            } else picked.add(item.id);
            draw();
          },
        },
        itemSummary(item),
        h('span', { class: 'trade-pick-mark', 'aria-hidden': 'true' }, icon('check', { size: 18 })),
      );
      return h('li', {}, row);
    };
    // A good: a tap picks it or leaves it out; picked, its number of pieces.
    const goodRow = (good) => {
      const key = keyOf(good);
      const on = chosen.has(key);
      const id = `chat-good-${good.kind}-${good.id.replace(/[^\w-]/g, '-')}`;
      const input = h('input', {
        type: 'number',
        id,
        class: 'trade-number',
        min: '1',
        max: String(good.count),
        step: '1',
        inputmode: 'numeric',
        value: String(chosen.get(key) ?? good.count),
        onInput: () => {
          const value = Number(input.value);
          if (Number.isInteger(value) && value >= 1) chosen.set(key, Math.min(value, good.count));
        },
      });
      return h(
        'li',
        { class: 'chat-good-pick' },
        h(
          'button',
          {
            type: 'button',
            class: 'item-row trade-pick chat-good-row',
            'aria-pressed': String(on),
            onClick: () => {
              if (on) chosen.delete(key);
              else if (chosen.size >= chat.stacksMax) {
                toast(t('Jedna wiadomość pokaże najwyżej {count} rodzajów materiałów.', { count: chat.stacksMax }));
                return;
              } else chosen.set(key, good.count);
              draw();
            },
          },
          h('span', { class: 'potion-pick-art' }, goodsArt(good, 20)),
          h('span', { class: 'trade-stack-name', vars: good.color ? { '--rarity': good.color } : {}, text: good.name }),
          h('span', { class: 'muted trade-stack-count', text: `×${formatNumber(good.count)}` }),
          h('span', { class: 'trade-pick-mark', 'aria-hidden': 'true' }, icon('check', { size: 18 })),
        ),
        on &&
          h(
            'div',
            { class: 'trade-field chat-good-amount' },
            h('label', { for: id, class: 'trade-field-label', text: t('Ile sztuk pokazać') }),
            input,
            h('span', { class: 'muted trade-field-most', text: t('z {max}', { max: formatNumber(good.count) }) }),
          ),
      );
    };
    function draw() {
      fill(
        tabs,
        tabButton('items', picked.size > 0 ? t('Przedmioty ({count})', { count: picked.size }) : t('Przedmioty')),
        tabButton('goods', chosen.size > 0 ? t('Materiały ({count})', { count: chosen.size }) : t('Materiały')),
      );
      if (tab === 'items') {
        fill(
          body,
          bag.length === 0
            ? h('p', { class: 'muted', text: t('W plecaku nie ma przedmiotów. Założonych nie pokażesz.') })
            : [h('p', { class: 'muted', text: t('Wybrane: {count} z {max}.', { count: picked.size, max: chat.itemsMax }) }), bag.length > 1 && bagSortRow('items', draw), h('ul', { class: 'item-list' }, sortedTiles('items', bag, itemRow))],
        );
        return;
      }
      fill(
        body,
        owned.length === 0
          ? h('p', { class: 'muted', text: t('Nie masz materiałów, minerałów, ziół, mikstur ani zasobów obozu.') })
          : [
              h('p', { class: 'muted', text: t('Wybrane: {count} z {max}.', { count: chosen.size, max: chat.stacksMax }) }),
              GOODS_KINDS.map((kind) => {
                const ofKind = owned.filter((good) => good.kind === kind);
                return ofKind.length > 0 && [h('h3', { class: 'profile-section', text: goodsHeading(kind) }), h('ul', { class: 'item-list chat-goods' }, ofKind.map(goodRow))];
              }),
            ],
      );
    }
    draw();
    openSheet(
      h('h2', { class: 'sheet-title chat-sheet', text: t('Do oferty') }),
      h('p', { class: 'sheet-text', text: t('Wiadomość pokaże je wszystkim w Wymianie, tak jak wyglądają teraz. Wszystko zostaje u Ciebie.') }),
      tabs,
      body,
      h(
        'div',
        { class: 'sheet-actions' },
        h('button', { type: 'button', class: 'button button--world', text: t('Anuluj'), onClick: closeSheet }),
        h('button', {
          type: 'button',
          class: 'button button--system',
          text: t('Gotowe'),
          onClick: () => {
            attached = bag.filter((item) => picked.has(item.id));
            goods = owned.filter((good) => chosen.has(keyOf(good))).map((good) => ({ ...good, count: chosen.get(keyOf(good)) }));
            closeSheet();
            renderAttached();
            text.focus();
          },
        }),
      ),
    );
  }

  // An item a message shows, in a sheet of its own.
  const showItem = (item) =>
    openSheet(
      itemDetails(item),
      h('div', { class: 'sheet-actions' }, h('button', { type: 'button', class: 'button button--world', text: t('Zamknij'), onClick: closeSheet })),
    );
  // A good a message shows: what it is, how many pieces the message shows
  // and how many the reader has.
  const showGood = (good) =>
    openSheet(
      h(
        'div',
        { class: 'item-details' },
        h(
          'div',
          { class: 'item-head' },
          h('span', { class: 'item-art', vars: good.color ? { '--rarity': good.color } : {} }, goodsArt(good, 40)),
          h(
            'div',
            {},
            h('h2', { class: 'item-title', vars: good.color ? { '--rarity': good.color } : {}, text: good.name }),
            h('p', { class: 'item-meta', text: t('{kind} · {count} szt.', { kind: good.rarityName ?? goodsKindName(good.kind), count: formatNumber(good.count) }) }),
          ),
        ),
        good.description && h('p', { class: 'sheet-text', text: good.description }),
        h('p', { class: 'muted', text: t('Ty masz: {count} szt.', { count: formatNumber(ownedCount(state.character, good.kind, good.id)) }) }),
      ),
      h('div', { class: 'sheet-actions' }, h('button', { type: 'button', class: 'button button--world', text: t('Zamknij'), onClick: closeSheet })),
    );
  // The narrator points here at the chat's rules (narrator.js).
  const footer = h('div', { class: 'chat-footer', 'data-guide': 'community-rules' });
  // The one hint of where to set the account's name (832 A) comes after the
  // newest message and goes up with the messages: over the line to write in,
  // always in sight, it hid the whole chat on a low screen.
  const hintPlace = h('div', { class: 'chat-hint-place' });
  const room = h('div', { class: 'chat-room' }, leadNote, empty, list, hintPlace, footer);

  // On a computer the tabs wrap into rows (styles.css, .chat-tabs--rooms).
  const tabs = h('div', { class: 'chat-tabs chat-tabs--rooms', role: 'tablist', 'aria-label': t('Rozmowy na czacie') });
  // Under the tabs, a private message waiting in another conversation
  // (renderMail, #397), in sight however far the messages go.
  const mailBar = h('div', { class: 'chat-mail', hidden: true });
  fill(bar, tabs, pinBar, mailBar);
  fill(container, notices, room);

  // A tab, its light saying "Oznaczono Cię" when a message there tags the
  // player (`mentioned`); `ahead` while it shows in front for its news.
  const tab = (label, selected, news, choose, mentioned = false, channelId = null, ahead = false) =>
    h(
      'button',
      {
        type: 'button',
        class: ahead ? 'chat-tab chat-tab--ahead' : 'chat-tab',
        role: 'tab',
        'aria-selected': String(selected),
        dataset: channelId ? { channel: channelId } : null,
        onClick: choose,
      },
      h('span', { class: 'chat-tab-name', text: label }),
      news && h('span', { class: 'community-dot', role: 'img', 'aria-label': mentioned ? tagWords.tagged : t('nowe') }),
    );
  // The channels' order slid into, kept on this device with the places of
  // the channels the character has not now (the party's out of a Drużyna).
  // A tab shown in front for its news did not slide and keeps its own place
  // among the others (#433).
  const keepOrder = (ids) => {
    const slid = new Set(ids);
    const next = [...ids];
    const all = chatTabs().map((entry) => (slid.has(entry.id) ? next.shift() : entry.id));
    const shown = new Set(all);
    setChatOrder([...all, ...chatOrder().filter((id) => !shown.has(id))]);
    renderTabs();
  };

  // News waits in a private conversation not shown.
  const talkNews = (entry) => entry.id !== talk?.id && (conversationNews(entry.id, entry.latest) || mentionNews(null, entry.id));

  // A private conversation's tab, with the × that closes it.
  const privateTab = (entry, ahead = false) =>
    h(
      'span',
      { class: 'chat-tab-wrap' },
      tab(entry.name, entry.id === talk?.id, talkNews(entry), () => switchTo(channel, entry), mentionNews(null, entry.id), null, ahead),
      h(
        'button',
        {
          type: 'button',
          class: 'chat-tab-close',
          'aria-label': t('Zamknij rozmowę z postacią {name}', { name: entry.name }),
          onClick: (event) => withButton(event.currentTarget, () => closeTalk(entry)),
        },
        icon('close', { size: 12 }),
      ),
    );

  // Under the tabs, a private message waiting in a conversation not shown
  // (#397, the player who asked for it: „dymki na czacie globalnym jeżeli
  // chodzi o powiadomienia wiadomości prywatnych”): its writer and its
  // beginning, the number of the other conversations waiting, a tap opening
  // the newest; × hides it until a newer message comes.
  let mailHidden = 0;
  function renderMail() {
    const waiting = privateNews().filter((entry) => entry.id !== talk?.id);
    const newest = Math.max(0, ...waiting.map((entry) => entry.latest ?? 0));
    const there = waiting.length > 0 && newest > mailHidden;
    mailBar.hidden = !there;
    if (!changed('mail', there ? JSON.stringify(waiting.map((entry) => [entry.id, entry.latest, entry.text])) : '') || !there) return;
    const [first] = waiting;
    fill(
      mailBar,
      h(
        'button',
        { type: 'button', class: 'chat-mail-open', onClick: () => switchTo(channel, first) },
        icon('mail', { size: 18, className: 'chat-mail-icon' }),
        h(
          'span',
          { class: 'chat-mail-body' },
          h(
            'span',
            { class: 'chat-mail-who' },
            h('strong', { class: 'chat-mail-name', text: first.name }),
            waiting.length > 1 && h('span', { class: 'chat-mail-more', text: t('i jeszcze {count}', { count: waiting.length - 1 }) }),
          ),
          h('span', { class: 'chat-mail-text', text: !first.mine && first.text ? first.text : t('Nowa wiadomość') }),
        ),
        h('span', { class: 'chat-mail-go', text: t('Otwórz') }),
      ),
      h(
        'button',
        {
          type: 'button',
          class: 'chat-mail-close',
          'aria-label': t('Ukryj powiadomienie'),
          onClick: () => {
            mailHidden = newest;
            renderMail();
          },
        },
        icon('close', { size: 14 }),
      ),
    );
  }

  // The channels first, the guild's and the party's among them while the
  // character is in one, then the conversations, the most recent first; one
  // opened from a sheet shows before its first message too. The Globalny's,
  // the guild's and the party's tabs light for their news, every channel's
  // for a message that tags the player (chat-news.js). A lit tab, the
  // Globalny's aside, shows in front of all, the one with the newest message
  // first, and goes back to its place once read (#433; the author,
  // 17.12.2026: „jeśli ktoś coś napisał na Gildii to wyświetla się przed
  // wszystkim i po odczytaniu wraca na swoje miejsce, jeśli ktoś coś napisał
  // w prywatnej wiadomości to tak samo”).
  function renderTabs() {
    if (tabs.classList.contains('chat-tabs--sliding')) return;
    const entries = talk && !conversations.some((entry) => entry.id === talk.id) ? [{ ...talk, latest: 0 }, ...conversations] : conversations;
    const channels = chatTabs();
    const elsewhere = (entry) => Boolean(talk) || channel.id !== entry.id;
    const shown = newsFirst([
      ...channels.map((entry) => ({ entry, news: elsewhere(entry) && channelNews(entry.id), newest: channelNewest(entry.id), keepsPlace: isGlobalChannel(entry.id) })),
      ...entries.map((entry) => ({ entry, other: true, news: talkNews(entry), newest: Math.max(entry.latest ?? 0, conversationTagged(entry.id)) })),
    ]);
    fill(
      tabs,
      shown.map(({ entry, other, news, ahead }) => {
        if (other) return privateTab(entry, ahead);
        const element = tab(entry.name, !talk && entry.id === channel.id, news, () => switchTo(entry, null), mentionNews(entry.id), entry.id, ahead);
        if (!ahead) slideInRow(element, tabs, CHAT_SLIDE, keepOrder, renderTabs);
        return element;
      }),
    );
  }

  // Another tab: its messages from the start, asked for at once.
  function switchTo(nextChannel, next) {
    if (next ? next.id === talk?.id : !talk && nextChannel.id === channel.id) return;
    channel = nextChannel;
    talk = next && { id: next.id, name: next.name };
    attached = [];
    goods = [];
    closeSuggestions();
    messages = [];
    fill(list);
    pin = null;
    canPin = false;
    canLink = false;
    renderLinks();
    loaded = false;
    error = null;
    delay = chat.pollSeconds.min;
    boxHint.textContent = placeholder();
    renderAttached();
    renderTabs();
    render();
    ask();
  }
  const talkTo = (next) => switchTo(next ? channel : chatTabs()[0], next);

  // The tab's messages asked for anew, as after a new name of the account
  // (../account-name.js): those shown keep the names they came with.
  function shownAgain() {
    messages = [];
    fill(list);
    ask();
  }

  // A private conversation out of the tabs until a newer message comes.
  async function closeTalk(entry) {
    await call('POST', '/api/chat/close', { with: entry.id });
    conversations = conversations.filter((other) => other.id !== entry.id);
    conversationsSeen(conversations);
    if (talk?.id === entry.id) switchTo(channel, null);
    else renderTabs();
  }

  // The room is as tall as the screen under where it starts (styles.css),
  // counted without the camera's zoom.
  function fit() {
    let top = 0;
    for (let node = room; node; node = node.offsetParent) top += node.offsetTop;
    room.style.setProperty('--chat-top', `${top}px`);
  }

  const atBottom = () =>
    scroller
      ? scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 80
      : window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 80;
  const toBottom = () => (scroller ? scroller.scrollTo({ top: scroller.scrollHeight }) : window.scrollTo({ top: document.documentElement.scrollHeight }));
  // Whether the page follows the messages down once the answer is shown:
  // the line to write in comes under them with the first answer, after
  // they are added, and would hide the newest (the author: "niech czat
  // domyślnie wyświetla sam dół wszystkich wiadomości - najnowsze po
  // prostu").
  let following = false;

  function messageItem(message) {
    const stamp = messageStamp(message.createdAt);
    // A message of the System (the Loteria's result, src/server/casino.js):
    // its words under [ SYSTEM ], nobody's to open, report or hide.
    if (message.system) {
      return h(
        'li',
        { class: 'chat-message chat-message--system', 'data-id': String(message.id) },
        h('div', { class: 'chat-head' }, h('span', { class: 'chat-system', text: '[ SYSTEM ]' }), stamp),
        h('p', { class: 'chat-text', text: message.text }),
      );
    }
    const classes = ['chat-message', message.own && 'chat-message--own', message.mentioned && 'chat-message--mentioned'].filter(Boolean).join(' ');
    return h(
      'li',
      { class: classes, 'data-id': String(message.id) },
      h(
        'div',
        { class: 'chat-head' },
        icon(CLASS_ICONS[message.classId] ?? 'person', { size: 14, className: 'chat-class' }),
        // The account's name before the character's, "Wędrowiec
        // (Radomira)" (832 A, ../account-name.js); the button still shows
        // the character.
        framedName(
          h(
            'button',
            {
              type: 'button',
              class: message.account ? 'chat-name chat-name--account' : 'chat-name',
              'aria-label': t('{name}: zobacz postać', { name: message.name }),
              onClick: (event) => withButton(event.currentTarget, () => openProfile(message.name, { mention: tag })),
            },
            // A long account's name gives way, the character's stays whole.
            message.account ? [h('span', { class: 'chat-account', text: message.account }), h('span', { class: 'chat-character', text: ` (${message.name})` })] : message.name,
          ),
          message.nameColor,
          message.name,
        ),
        tagAndCrest(message.guildTag, message.guildCrest),
        chatRole(message),
        h('span', { class: 'chat-level', text: t('poz. {level}', { level: message.level }) }),
        // A message that tags the player: "@" in gold, read out as words.
        message.mentioned && h('span', { class: 'chat-tagged', role: 'img', 'aria-label': tagWords.tagged, text: '@' }),
        stamp,
      ),
      // The admin's message with links: its words with the links to tap, and
      // a tap beside them opens what can be done with it. One's own message
      // opens its own sheet (ownActions).
      hasWay(message)
        ? h(
            'p',
            {
              class: 'chat-text chat-text--linked',
              onClick: (event) => {
                if (event.target.closest('a')) return;
                if (message.own) ownActions(message);
                else actions(message);
              },
            },
            withWays(message).flatMap((part) => (typeof part === 'string' ? withTags(part, message) : [part])),
          )
        : h('button', { type: 'button', class: 'chat-text chat-text--button', onClick: () => (message.own ? ownActions(message) : actions(message)) }, withTags(message.text, message)),
      ...translation(message),
      message.items?.length > 0 &&
        h(
          'ul',
          { class: 'chat-items', 'aria-label': t('Przedmioty w ofercie') },
          message.items.map((item) => h('li', {}, h('button', { type: 'button', class: 'item-row chat-item', onClick: () => showItem(item) }, itemSummary(item)))),
        ),
      message.stacks?.length > 0 &&
        h(
          'ul',
          { class: 'chat-goods-shown', 'aria-label': t('Materiały w ofercie') },
          message.stacks.map((good) =>
            h(
              'li',
              {},
              h(
                'button',
                { type: 'button', class: 'chat-good', vars: good.color ? { '--rarity': good.color } : {}, onClick: () => showGood(good) },
                h('span', { class: 'potion-pick-art' }, goodsArt(good, 20)),
                h('span', { class: 'chat-good-name', text: good.name }),
                h('span', { class: 'chat-good-count', text: `×${formatNumber(good.count)}` }),
              ),
            ),
          ),
        ),
    );
  }

  // "A→ Przetłumacz" under someone else's message in the other language
  // than the page's, where the server translates (714 A,
  // src/server/translate.js): the machine's translation under its words,
  // marked as the machine's, and back to the words alone with "A→ Oryginał".
  // A message translated once shows its translation again without asking.
  function translation(message) {
    if (message.own || !message.language || message.language === language()) return [];
    let translated = null;
    const shown = h('div', { class: 'chat-translation' });
    shown.hidden = true;
    const button = h('button', { type: 'button', class: 'chat-translate', text: t('A→ Przetłumacz') });
    button.addEventListener('click', () =>
      withButton(button, async () => {
        if (!shown.hidden) {
          shown.hidden = true;
          button.textContent = t('A→ Przetłumacz');
          return;
        }
        translated ??= await askTranslation(message.id);
        if (translated === null) return;
        fill(shown, h('p', { class: 'chat-translation-text', text: translated }), h('small', { class: 'chat-translation-note', text: t('Tłumaczenie maszynowe') }));
        shown.hidden = false;
        button.textContent = t('A→ Oryginał');
      }),
    );
    return [shown, button];
  }

  // The text of a message with the names it tags in gold (../mentions.js).
  const withTags = (words, message) =>
    taggedParts(words, message.mentions ?? []).map((part) => (typeof part === 'string' ? part : h('span', { class: 'chat-tag', text: part.tag })));

  // New messages at the bottom, the oldest over the limit gone from the top.
  // The page follows them down unless the player reads further up. Each
  // goes in by its id: an answer asked for before the player's own message
  // was sent and come after it puts the others' messages above it, where
  // they were written, not under it (the code review of 13.11.2026).
  function add(fresh) {
    const known = new Set(messages.map((message) => message.id));
    const added = fresh.filter((message) => !known.has(message.id)).sort((a, b) => a.id - b.id);
    if (added.length === 0) return false;
    const follow = messages.length === 0 || atBottom() || added.some((message) => message.own);
    for (const message of added) {
      const at = messages.length === 0 || message.id > messages.at(-1).id ? -1 : messages.findIndex((shown) => shown.id > message.id);
      if (at < 0) {
        messages.push(message);
        list.append(messageItem(message));
      } else {
        messages.splice(at, 0, message);
        list.children[at].before(messageItem(message));
      }
    }
    while (messages.length > SHOWN) {
      messages.shift();
      list.firstElementChild?.remove();
    }
    // A guild's new crest shows by its older messages too (crest.js).
    if (known.size > 0) for (const [tag, crest] of new Map(added.map((message) => [message.guildTag, message.guildCrest]))) if (tag) recrest(tag, crest);
    if (follow) toBottom();
    following = following || follow;
    if (talk) privateRead(talk.id, messages.at(-1).id);
    else if (channel.id === GUILD.id) guildRead(messages.at(-1).id);
    else channelRead(channel.id, messages.at(-1).id);
    return true;
  }

  function drop(ids) {
    const out = new Set(ids);
    if (out.size === 0) return;
    messages = messages.filter((message) => !out.has(message.id));
    for (const item of [...list.children]) if (out.has(Number(item.dataset.id))) item.remove();
  }

  // Whether the player pins in the tab shown: the Gildia's, as its leader or
  // a deputy (canPin).
  const pinsHere = () => canPin && !talk && channel.id === GUILD.id;

  // The pinned message under the tabs, in the Gildia tab only: its writer's
  // name and its words, two lines at most, a tap showing them whole
  // (openPin), and "Odepnij" for the leader and the deputies.
  function renderPin() {
    const over = !talk && channel.id === GUILD.id ? pin : null;
    if (!changed('pin', over ? JSON.stringify([over, canPin]) : '')) return;
    pinBar.hidden = !over;
    fill(
      pinBar,
      over && [
        h(
          'button',
          { type: 'button', class: 'chat-pin-open', title: t('Przypięta wiadomość'), onClick: () => openPin() },
          icon('banner', { size: 18, className: 'chat-pin-icon' }),
          h(
            'span',
            { class: 'chat-pin-text' },
            h('span', { class: 'visually-hidden', text: `${t('Przypięta wiadomość')}: ` }),
            h('span', { class: 'chat-pin-name', text: over.name }),
            ` ${over.text}`,
          ),
        ),
        canPin && h('button', { type: 'button', class: 'button button--world button--small chat-pin-unpin', text: t('Odepnij'), onClick: (event) => withButton(event.currentTarget, unpin) }),
      ],
    );
  }

  // The pinned message whole, in a sheet: its writer and time, its words,
  // who pinned it and when, and "Odepnij" for the leader and the deputies.
  function openPin() {
    if (!pin) return;
    const when = (ms) => dateTimeFormat.format(new Date(ms));
    openSheet(
      h('h2', { class: 'sheet-title chat-sheet', text: t('Przypięta wiadomość') }),
      h(
        'p',
        { class: 'chat-head chat-pin-head' },
        h('span', { class: 'chat-pin-name', text: pin.name }),
        h('time', { class: 'chat-time', datetime: new Date(pin.createdAt).toISOString(), text: when(pin.createdAt) }),
      ),
      h('p', { class: 'sheet-text chat-sheet-text', text: pin.text }),
      h('p', {
        class: 'muted chat-pin-by',
        text: pin.pinnedBy ? t('Przypięta przez: {name} · {time}', { name: pin.pinnedBy, time: when(pin.pinnedAt) }) : t('Przypięta: {time}', { time: when(pin.pinnedAt) }),
      }),
      canPin && h('div', { class: 'chat-sheet-actions' }, unpinAction()),
    );
  }

  async function pinMessage(message) {
    ({ pin } = await call('POST', '/api/chat/pin', { messageId: message.id }));
    pinned += 1;
    closeSheet();
    render();
    toast(t('Wiadomość przypięta.'));
  }
  async function unpin() {
    await call('POST', '/api/chat/unpin', { channel: GUILD.id });
    pin = null;
    pinned += 1;
    render();
    toast(t('Wiadomość odpięta.'));
  }
  const unpinAction = () =>
    act(t('Odepnij'), async () => {
      await unpin();
      closeSheet();
    });
  // "Przypnij" in a message's sheet where the player pins (pinsHere), while
  // it may write, as the server asks; "Odepnij" for the message pinned now.
  const pinAction = (message) =>
    pinsHere() && !message.system && (pin?.messageId === message.id ? unpinAction() : canWrite() && act(t('Przypnij'), () => pinMessage(message)));

  // The sheet of one's own message: "Przypnij" (or "Odepnij") where the
  // player pins, and "Usuń wiadomość" (1.12.2026).
  function ownActions(message) {
    openSheet(
      h('h2', { class: 'sheet-title chat-sheet', text: message.name }),
      hasWay(message) ? h('p', { class: 'sheet-text chat-sheet-text' }, withWays(message)) : h('p', { class: 'sheet-text chat-sheet-text', text: message.text }),
      h('div', { class: 'chat-sheet-actions' }, pinAction(message), act(t('Usuń wiadomość'), () => deleteOwn(message), 'danger')),
    );
  }

  // One's own message taken down for everyone (src/server/chat.js,
  // deleteChat), once the player says so again in the game's question: the
  // others' pages drop it at their next asking, as one the moderation takes
  // down, and a pin of it goes too.
  async function deleteOwn(message) {
    const sure = await confirmAction({
      title: t('Usunąć wiadomość?'),
      text:
        pin?.messageId === message.id
          ? t('Wiadomość zniknie z czatu u wszystkich i przestanie być przypięta. Tego nie da się cofnąć.')
          : t('Wiadomość zniknie z czatu u wszystkich. Tego nie da się cofnąć.'),
      confirmLabel: t('Usuń'),
      danger: true,
    });
    if (!sure) return;
    try {
      await call('POST', '/api/chat/delete', { messageId: message.id });
    } catch (problem) {
      if (problem.code !== 'no_message') throw problem;
      // Gone already (taken down by the moderation, or past the channel's
      // last messages): off this page too, the server's words in a toast.
      drop([message.id]);
      render();
      throw problem;
    }
    drop([message.id]);
    if (pin?.messageId === message.id) {
      pin = null;
      pinned += 1;
    }
    render();
    toast(t('Wiadomość usunięta.'));
  }

  // Each part changes only when what it shows changes, so the typed message,
  // an open list or a pressed button stay as they are between askings.
  const shown = { notices: null, hint: null, footer: null, pin: null, mail: null };
  const changed = (part, key) => shown[part] !== key && ((shown[part] = key), true);

  function render() {
    const reports = account?.role ? account.reports : 0;
    if (changed('notices', `${error}|${reports}`)) {
      fill(
        notices,
        error && h('p', { class: 'chat-error', role: 'status', text: error }),
        reports > 0 &&
          h('button', {
            type: 'button',
            class: 'button button--world button--small chat-reports',
            text: t('Zgłoszenia czekają: {count}', { count: reports }),
            onClick: (event) => withButton(event.currentTarget, openReports),
          }),
      );
    }
    leadNote.hidden = Boolean(talk) || channel.id !== LEAD.id;
    renderPin();
    renderMail();
    empty.hidden = messages.length > 0;
    empty.textContent = !loaded
      ? t('Wczytywanie…')
      : talk
        ? t('Napisz do postaci {name}. Tę rozmowę widzicie tylko Wy dwoje.', { name: talk.name })
        : t('Nikt jeszcze nic nie napisał. Zacznij rozmowę!');
    const part = !account ? 'loading' : account.mutedUntil ? `muted:${account.mutedUntil}` : account.rulesAccepted ? 'form' : 'rules';
    const hint = part === 'form' && Boolean(state.user?.accountNameHint && !state.user.accountName);
    if (changed('hint', hint)) fill(hintPlace, hint && accountNameHint(render, shownAgain));
    if (changed('footer', part)) fill(footer, footerPart(part));
    if (focusLine && part === 'form') {
      focusLine = false;
      wordsChanged();
      text.focus();
      text.setSelectionRange(text.value.length, text.value.length);
    }
    fit();
  }

  function footerPart(part) {
    if (part === 'loading') return null;
    if (part === 'form') {
      formRow.prepend(bell.element);
      return form;
    }
    const withBell = (shown) => h('div', { class: 'chat-footer-bell' }, bell.element, shown);
    if (part === 'rules') {
      return withBell(h(
        'section',
        { class: 'card chat-rules', 'aria-label': t('Zasady czatu') },
        h('h2', { class: 'card-title', text: t('Zasady czatu') }),
        chat.rules.map((line) => h('p', { text: line })),
        h('button', {
          type: 'button',
          class: 'button button--system',
          text: t('Akceptuję zasady czatu'),
          onClick: (event) =>
            withButton(event.currentTarget, async () => {
              await call('POST', '/api/chat/rules');
              account.rulesAccepted = true;
              render();
              text.focus();
            }),
        }),
      ));
    }
    return withBell(h('p', { class: 'chat-muted', text: t('Czat jest dla Ciebie wyciszony {until}.', { until: untilText(account.mutedUntil) }) }));
  }

  // "Pokaż" by a character hidden, in the Ustawienia czatu: its messages
  // come back in their places. Answers with the characters still hidden.
  async function showHidden(id) {
    const { blocked } = await call('POST', '/api/chat/unblock', { id });
    if (account) account.blocked = blocked;
    messages = [];
    fill(list);
    await ask();
    return blocked;
  }

  const act = (label, run, kind = 'world', size = '') =>
    h('button', { type: 'button', class: `button button--${kind} ${size}`.trim(), text: label, onClick: (event) => withButton(event.currentTarget, run) });
  // The moderation's decision on a message; a moderator has none on the
  // messages of the moderation itself.
  const decide = (messageId, action) => call('POST', '/api/chat/moderate', { messageId, action });
  const canModerate = (writerRole) => account?.role === 'admin' || (account?.role === 'moderator' && !writerRole);
  // What a decision did, in a toast (t()); the last two on a silence of the automat.
  const DONE = {
    hide: 'Wiadomość usunięta.', keep: 'Wiadomość zostaje.', muteDay: 'Czat wyciszony na dobę.', muteForever: 'Czat wyciszony na stałe.',
    lift: 'Wyciszenie cofnięte. Te próby już się nie liczą.', right: 'Zdjęte z listy.',
  };

  // The sheet of someone else's message.
  function actions(message) {
    const moderate = (action) => async () => {
      await decide(message.id, action);
      closeSheet();
      toast(t(DONE[action]));
      if (action === 'hide') drop([message.id]);
    };
    openSheet(
      h('h2', { class: 'sheet-title chat-sheet', text: message.name }),
      hasWay(message) ? h('p', { class: 'sheet-text chat-sheet-text' }, withWays(message)) : h('p', { class: 'sheet-text chat-sheet-text', text: message.text }),
      h(
        'div',
        { class: 'chat-sheet-actions' },
        // First for the guild's leader and deputies in the Gildia tab.
        pinAction(message),
        act(t('Zobacz postać'), () => openProfile(message.name, { mention: tag })),
        // "@" and the name in this tab's line, while the player may write.
        canWrite() &&
          act(tagWords.button, () => {
            closeSheet();
            tag(message.name);
          }),
        !talk &&
          act(t('Prywatna wiadomość'), () => {
            closeSheet();
            talkTo({ id: message.characterId, name: message.name });
          }),
        act(
          t('Zgłoś'),
          async () => {
            const { text: done } = await call('POST', '/api/chat/report', { messageId: message.id });
            closeSheet();
            toast(done);
          },
          'danger',
        ),
        act(t('Ukryj wiadomości tej postaci'), async () => {
          account.blocked = (await call('POST', '/api/chat/block', { messageId: message.id })).blocked;
          closeSheet();
          drop(messages.filter((other) => other.name === message.name && !other.own && !other.system).map((other) => other.id));
          render();
          toast(t('Wiadomości postaci {name} są ukryte. Pokażesz je znowu w ustawieniach czatu, pod zębatką przy tytule.', { name: message.name }));
        }),
        canModerate(message.role) && [
          h('p', { class: 'chat-sheet-label', text: t('Moderacja') }),
          act(t('Usuń wiadomość'), moderate('hide'), 'danger'),
          act(t('Wycisz na dobę'), moderate('muteDay')),
          act(t('Wycisz na stałe'), moderate('muteForever'), 'danger'),
        ],
      ),
    );
  }

  // Who a line of the moderation's sheet is of: the name, the role and, for the
  // admin, the login.
  const reportHead = ({ name, role, login }) =>
    h(
      'p',
      { class: 'chat-report-head' },
      h('strong', { text: name }),
      role && h('span', { class: `chat-role chat-role--${role}`, text: `(${role})` }),
      login && h('span', { class: 'chat-report-login', text: login }),
    );
  // An account the automat silenced (src/server/chat-guard.js): each text it did not
  // send, until when the silence lasts, and the decisions on it. One a person has set
  // since a moderator does not take back.
  function silenceLine(silence) {
    const decision = (action) => async () => {
      await call('POST', '/api/chat/silence', { id: silence.id, action });
      toast(t(DONE[action]));
      await openReports();
      ask();
    };
    const when = (time) => dateTimeFormat.format(new Date(time));
    return h(
      'li',
      { class: 'chat-report' },
      reportHead(silence),
      h(
        'ul',
        { class: 'chat-refusals' },
        silence.attempts.map((one) => h('li', {}, h('p', { class: 'chat-report-text', text: one.text }), h('p', { class: 'chat-report-meta', text: [when(one.at), one.place, one.kind].filter(Boolean).join(' · ') }))),
      ),
      h('p', {
        class: 'chat-report-meta',
        text: silence.mutedUntil
          ? [t('czat wyciszony {until}', { until: untilText(silence.mutedUntil) }), silence.byHand && t('ręcznie')].filter(Boolean).join(' · ')
          : t('wyciszenie skończyło się {time}', { time: when(silence.until) }),
      }),
      canModerate(silence.role) &&
        h(
          'div',
          { class: 'chat-report-actions' },
          act(t('Słusznie'), decision('right'), 'world', 'button--small'),
          (!silence.byHand || account?.role === 'admin') && act(t('Cofnij wyciszenie'), decision('lift'), 'world', 'button--small'),
          !(silence.mutedUntil >= FOREVER) && act(t('Wycisz na stałe'), decision('muteForever'), 'danger', 'button--small'),
        ),
    );
  }

  // The moderation's sheet of reported messages, the longest waiting first, and
  // under them the accounts the automat has silenced; after each decision the list
  // is read anew.
  async function openReports() {
    const { reports, silences = [] } = await call('GET', '/api/chat/reports');
    const decision = (report, action) => async () => {
      await decide(report.messageId, action);
      toast(t(DONE[action]));
      if (action === 'hide') drop([report.messageId]);
      await openReports();
      ask();
    };
    openSheet(
      h('h2', { class: 'sheet-title chat-sheet', text: t('Zgłoszenia') }),
      reports.length === 0
        ? silences.length === 0 && h('p', { class: 'sheet-text', text: t('Nie ma zgłoszeń do sprawdzenia.') })
        : h(
            'ol',
            { class: 'chat-report-list' },
            reports.map((report) =>
              h(
                'li',
                { class: 'chat-report' },
                reportHead(report),
                h('p', { class: 'chat-report-text', text: report.text }),
                h('p', {
                  class: 'chat-report-meta',
                  text: [
                    dateTimeFormat.format(new Date(report.createdAt)),
                    report.reports > 0 && t('zgłoszenia: {count}', { count: report.reports }),
                    // Hidden by the AI that reads the public channels, for what it
                    // found (src/server/chat-judge.js).
                    report.judged && t('automat: {kind}', { kind: report.judged }),
                    report.private && t('prywatna'),
                    // Under a change of "Co nowego?" (screens/news.js).
                    report.comment && t('komentarz do zmiany'),
                    // [Autorski Wgląd]
                    // A post of the talks with the author (insight-talks.js); the
                    // one that opens a topic takes the topic down with it.
                    report.topic && !report.forum && (report.opening ? t('temat „{title}”', { title: report.topic }) : t('wpis w temacie „{title}”', { title: report.topic })),
                    // [/Autorski Wgląd]
                    // A post of a guild's Forum, the same (guild-forum.js), or an
                    // announcement, which has a title only from there.
                    report.forum &&
                      (report.topic
                        ? report.opening
                          ? t('Forum gildii: temat „{title}”', { title: report.topic })
                          : t('Forum gildii: wpis w temacie „{title}”', { title: report.topic })
                        : report.opening
                          ? t('ogłoszenie gildii')
                          : t('odpowiedź pod ogłoszeniem gildii')),
                    // Written with an application to a guild (guild-apply.js).
                    report.application && t('zgłoszenie do gildii'),
                    // On a guild's or a character's card (descriptions.js).
                    report.describes === 'guild' ? t('opis gildii {name}', { name: report.guildName ?? '' }) : report.describes && t('opis postaci'),
                    // [Chata]
                    // An entry in the guest book of a Chata (house-common.js).
                    report.book && t('księga gości'),
                    // [/Chata]
                    // Taken down by its writer since it was reported, or in a
                    // guild's Forum by its leader too: it stays down, so there
                    // is nothing to keep (deleteChat).
                    report.deleted ? (report.forum ? t('usunięta w gildii') : t('usunięta przez nadawcę')) : report.hidden && t('ukryta do decyzji'),
                    report.mutedUntil && t('czat wyciszony {until}', { until: untilText(report.mutedUntil) }),
                  ]
                    .filter(Boolean)
                    .join(' · '),
                }),
                canModerate(report.role) &&
                  h(
                    'div',
                    { class: 'chat-report-actions' },
                    act(t('Usuń'), decision(report, 'hide'), 'danger', 'button--small'),
                    !report.deleted && act(t('Zostaw'), decision(report, 'keep'), 'world', 'button--small'),
                    act(t('Wycisz na dobę'), decision(report, 'muteDay'), 'world', 'button--small'),
                    act(t('Wycisz na stałe'), decision(report, 'muteForever'), 'danger', 'button--small'),
                  ),
              ),
            ),
          ),
      silences.length > 0 && [h('p', { class: 'chat-sheet-label', text: t('Wyciszone przez automat') }), h('ol', { class: 'chat-report-list' }, silences.map(silenceLine))],
    );
  }

  async function send() {
    const value = text.value.trim();
    if (!value) return;
    const items = attached.map((item) => item.id);
    const stacks = goods.map(({ kind, id, count }) => ({ kind, id, count }));
    const { message } = await call(
      'POST',
      '/api/chat',
      talk ? { with: talk.id, text: value } : { channel: channel.id, text: value, ...(items.length > 0 && { items }), ...(stacks.length > 0 && { stacks }) },
    ).catch((problem) => {
      // The automat silenced the chat for it: until when stands in place of the
      // line, which comes back with these words in it.
      if (problem.code === 'silenced') ask();
      throw problem;
    });
    text.value = '';
    wordsChanged();
    attached = [];
    goods = [];
    renderAttached();
    add([message]);
    delay = chat.pollSeconds.min;
    ask();
  }

  // The messages of the tab after the last one shown, and what was taken
  // down since.
  async function ask() {
    if (asking || gone) return;
    asking = true;
    clearTimeout(timer);
    const asked = talk;
    const askedChannel = channel;
    const askedPin = pinned;
    let answer = null;
    let failure = null;
    try {
      const last = messages.at(-1)?.id ?? 0;
      const first = messages[0]?.id ?? 0;
      const where = asked ? `with=${asked.id}` : `channel=${askedChannel.id}`;
      answer = await call('GET', `/api/chat?${where}&after=${last}&from=${first}`);
    } catch (problem) {
      failure = problem;
    } finally {
      asking = false;
    }
    if (gone) return;
    // Another tab was opened meanwhile: this answer is not for it.
    if (asked !== talk || askedChannel !== channel) {
      ask();
      return;
    }
    // Out of the guild, or no longer its leader nor a deputy, or out of the
    // party, meanwhile: back to the Globalny.
    if (
      (failure?.code === 'no_guild' && (askedChannel === GUILD || askedChannel === LEAD)) ||
      (failure?.code === 'no_lead' && askedChannel === LEAD) ||
      (failure?.code === 'no_party' && askedChannel === PARTY)
    ) {
      switchTo(chatTabs()[0], null);
      return;
    }
    if (failure) {
      error = failure.message;
      delay = chat.pollSeconds.max;
    } else {
      // The Gildia tab's pin, unless the player pinned or unpinned since it
      // was asked for, and whether the player pins there.
      if (askedPin === pinned) pin = answer.pin ?? null;
      canPin = Boolean(answer.canPin);
      if (canLink !== Boolean(answer.canLink)) {
        canLink = Boolean(answer.canLink);
        renderLinks();
      }
      drop(answer.hidden);
      const fresh = add(answer.messages);
      delay = fresh ? chat.pollSeconds.min : Math.min(delay + 2, chat.pollSeconds.max);
      account = answer;
      loaded = true;
      error = null;
      conversations = answer.conversations;
      conversationsSeen(conversations);
    }
    renderTabs();
    render();
    if (following) {
      following = false;
      toBottom();
      // Once more after the browser lays the page out anew.
      requestAnimationFrame(toBottom);
    }
    if (!document.hidden) timer = setTimeout(ask, delay * 1000);
  }

  // Back in front, the chat asks at once; in the background it waits.
  function onVisible() {
    if (document.hidden) clearTimeout(timer);
    else {
      delay = chat.pollSeconds.min;
      ask();
    }
  }
  document.addEventListener('visibilitychange', onVisible);
  window.addEventListener('resize', fit);
  // The lights and the bar of a private message as the chat's checks hear
  // them.
  const stopNews = onChatNews(() => {
    renderTabs();
    renderMail();
  });

  renderAttached();
  renderTabs();
  fit();
  ask();
  // "Oznacz" on a character's sheet opened away from the chat
  // (mountCommunity): the name in the Globalny's line.
  if (mention) tag(mention);
  return {
    unmount() {
      gone = true;
      clearTimeout(timer);
      stopNews();
      bell.unmount();
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('resize', fit);
      if ($('#sheet')?.open && $('#sheet .chat-sheet')) closeSheet();
    },
    talkTo,
    mention: tag,
    settingsButton,
  };
}
