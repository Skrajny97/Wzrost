// The Gildia's own page (#/gildia; src/server/guilds.js), opened from its
// tab in the Społeczność (the author: "Wygeneruj też tło do zakładki
// Gildii, ona powinna uruchamiać osobną stronę ... raczej strony z tłem"):
// its heading with „Powrót” to the Społeczność, its picture, the
// invitations waiting for this character; its guild with the members, the
// leader and the deputies marked, each with when it was last online as in
// the Znajomi and the Sława it brought the guild this week, under a
// "Sortuj:" by rank, the last time online or the Sława, and what its role
// lets it do (invite a
// friend at a tap or anyone by name, take an invitation back, remove, name
// a deputy, hand the lead over); the Ranking członków under it
// (guild-ranking.js, 897 A); Pomoc przy budowach i pracy over the guild's
// card (guild-help.js, 1196 A and B); "Opuść gildię"; and, outside a guild,
// founding one from its level for its gold. The guild's channel is a tab
// of the Czat (community.js).
//
// Under the heading, the page's tabs (data/guilds.json, tabs), in the look
// of the Społeczność's parts but in two thin rows: "Gildia" with all the above, then the
// guild's "Siedziba" with its buildings (guild-seat.js, 616 A) and its
// activities, "Wyprawa" (guild-expedition.js, 621 A), "Bestia"
// (guild-beast.js), "Próby" (guild-trials.js), "Prośby"
// (guild-requests.js), "Wymiana" (guild-exchange.js), "Skrzynia"
// (guild-chest.js, the author, 10.11.2026: „Wspólna skrzynia Gildii”), the
// "Kram" (guild-stall.js, 1202 A) and, where the guild wars are on, "Wojna"
// (guild-war.js, 792–800), the nine tabs then in three rows of three (792
// v2), ten in four over three over three. The
// address keeps the tab (#/gildia/<id>), and the page opens on the one
// shown last on the device, or on "Gildia" outside a guild. Its own words
// are shown in the page's language (t(), i18n.js); the tabs' names and the
// parts' words come in it from the server.
//
// Where the Gildia is a board (GUILD_BOARD, 1348 A; guild-board.js), a
// member's page is the guild's gród with its places instead of the tabs,
// each place opening the same parts (BOARD_MOUNTS), and outside a guild the
// page is the first tab's invitations and founding alone.

import { placeArt, technologySprite } from '../art.js';
import { chatLength } from '../chat-length.js';
import { channelRead, checkGuildTodo, guildSeen, guildTodoNews, noticeNews, onChatNews } from '../chat-news.js';
import { crestMark } from '../crest.js';
import { openCrestWindow } from '../crest-window.js';
import { $, fill, h, icon } from '../dom.js';
import { dateTimeFormat, formatNumber, timeFormat } from '../format.js';
import { t } from '../i18n.js';
import { linkedText } from '../links.js';
import { mountGuildBeast } from '../guild-beast.js';
import { betWay, mountBet } from '../guild-bet.js';
import { mountGuildChest } from '../guild-chest.js';
import { mountGuildChronicle } from '../guild-chronicle.js';
import { mountGuildExchange } from '../guild-exchange.js';
import { mountGuildExpedition } from '../guild-expedition.js';
import { mountForumTopic, mountGuildForum, wayToTopic, writersRank } from '../guild-forum.js';
import { mountGuildMap } from '../guild-map.js';
import { mountGuildTeams } from '../guild-teams.js';
import { mountGuildDen } from '../guild-gate.js';
import { guildHeroesCard, heroBadges } from '../guild-heroes.js';
import { guildHelpCard } from '../guild-help.js';
import { guildRankingCard } from '../guild-ranking.js';
import { mountGuildRequests } from '../guild-requests.js';
import { mountGuildSeat } from '../guild-seat.js';
import { guildShrineCard } from '../guild-shrine.js';
import { mountGuildKeeper } from '../guild-keeper.js';
import { mountGuildSiege } from '../guild-siege.js';
import { mountConquest } from '../guild-conquest.js';
import { mountGuildBoard } from '../guild-board.js';
import { hallOf, mountGuildHall } from '../guild-hall.js';
import { byRank, mayIn } from '../guild-may.js';
import { mountNoticeBoard, NOTICE_PARTS } from '../guild-notice-board.js';
import { mountGuildRanks } from '../guild-ranks.js';
import { mountGuildStall } from '../guild-stall.js';
import { mountGuildTrials } from '../guild-trials.js';
import { mountGuildWar } from '../guild-war.js';
import { recruitingCard, waitingCard } from '../guild-apply.js';
import { mountPeople } from '../guild-people.js';
import { CLASS_ICONS } from '../icons.js';
import { narrate } from '../narrator.js';
import { openProfile } from '../profile.js';
import { call, isUnlocked, serverNow, state } from '../state.js';
import { confirmAction, foldPart, framedName, guildTag, pageHeading, toast, withButton } from '../ui.js';
import { sortButtons } from './character.js';
import { seenTag } from './friends.js';
import { lockedScreen } from './locked.js';

const PAGE = '#/gildia';
const TAB_KEY = 'insight-guild-tab';
// The members' "Sortuj:" (a player, 24.11.2026: „widać kiedy byli online i
// widać też pkt sławy każdego gracza jaki wkład ma, choć mogło by to być w
// jednym miejscu widoczne”): by rank (the leader, the deputies, the
// members, the Nowicjusze, each as they joined), the one online last first,
// or the most Sława of this week first; of two alike, the rank's order. The
// choice is kept on the device.
const MEMBER_SORT_KEY = 'insight-guild-member-sort';
const RANKS = ['leader', 'deputy', 'member', 'novice'];
const MEMBER_SORTS = [
  { id: 'rank', label: 'Funkcja', by: (a, b) => RANKS.indexOf(a.rank ?? a.role) - RANKS.indexOf(b.rank ?? b.role) },
  { id: 'seen', label: 'Ostatnio online', by: (a, b) => Number(b.online) - Number(a.online) || (b.lastSeen ?? -1) - (a.lastSeen ?? -1) },
  { id: 'fame', label: 'Sława', by: (a, b) => (b.weekFame ?? 0) - (a.weekFame ?? 0) },
];
let memberSort = 'rank';
try {
  memberSort = localStorage.getItem(MEMBER_SORT_KEY) ?? memberSort;
} catch {
  // By rank, then.
}
const TAB_ICONS = { guild: 'banner', seat: 'keep', expedition: 'tent', beast: 'beast', trials: 'trophy', requests: 'gift', exchange: 'swap', chest: 'coffer', stall: 'shop', war: 'swords' };
const TAB_MOUNTS = {
  guild: mountGuild,
  seat: mountGuildSeat,
  // Where the Brama has the Mapa (GUILD_MAP), that, or its teams (GUILD_TEAMS).
  expedition: (container) => (state.content.guildTeams ? mountGuildTeams : state.content.guildMap ? mountGuildMap : mountGuildExpedition)(container),
  // Where the Leże has the week of bosses (GUILD_DEN), those.
  beast: (container) => (state.content.guildDen ? mountGuildDen(container) : mountGuildBeast(container)),
  trials: mountGuildTrials,
  requests: mountGuildRequests,
  exchange: mountGuildExchange,
  chest: mountGuildChest,
  stall: mountGuildStall,
  war: mountGuildWar,
};

// The tab to open: the address's, else the one shown last on the device
// for a character in a guild, else the first.
function firstTab(tabs, asked) {
  const ids = tabs.map((tab) => tab.id);
  if (ids.includes(asked)) return asked;
  let kept = null;
  try {
    kept = localStorage.getItem(TAB_KEY);
  } catch {
    // The first tab, then.
  }
  return state.character.guildTag && ids.includes(kept) ? kept : ids[0];
}

// A technology's card in the Laboratorium Gildii (1387.2) shows its icon,
// never a building's picture.
const technologyPicture = (technology) => h('span', { class: 'guild-technology-icon' }, technologySprite(technology.art));

// The parts of the page on the Gildia's board (guild-board.js, 1348 A,
// where GUILD_BOARD is on): the tabs' parts as they are, but the Siedziba,
// which is the Laboratorium Gildii there (1349 A), its cards technologies,
// without the Kącina, which has a place of its own; the Wojna, which is
// its league there while the one drawn before the Oblężenia is still
// fought, then the Krainy pod sztandarem alone, as the Oblężenia replace
// the league of the wars (1382 A; guild-war.js, landsAlone); the Oblężenie
// Grodu (guild-siege.js); and Podbój, the Ziemie Niczyje (guild-conquest.js,
// 1434 A), where CONQUEST is on (the server leaves it out of the Namiot
// Wojenny's parts elsewhere).
const BOARD_MOUNTS = {
  ...TAB_MOUNTS,
  seat: (container) => mountGuildSeat(container, { path: '/api/guild/laboratory', shrine: false, picture: technologyPicture }),
  shrine: (container) => {
    const part = h('div', { class: 'guild-seat' }, guildShrineCard());
    container.append(part);
    return { unmount: () => part.remove() };
  },
  war: (container, { redrawTabs } = {}) => mountGuildWar(container, { landsAlone: true, onLeague: redrawTabs }),
  siege: mountGuildSiege,
  // The Opiekun Grodu (guild-keeper.js), where GUILD_KEEPER is on.
  keeper: mountGuildKeeper,
  conquest: mountConquest,
  // The Sala Narad's first part, the Członkowie (#448), and its Ogłoszenia i pomoc
  // (the Gildia until 0.8.102), the Gildia's tab without them (mountGuild).
  members: (container) => mountGuild(container, { part: 'members' }),
  guild: (container) => mountGuild(container, { part: 'notices' }),
  // The guild's Forum (guild-forum.js), where GUILD_FORUM is on (the server
  // leaves it out of the Sala Narad's parts elsewhere).
  forum: mountGuildForum,
  // The System's lines about the guild (guild-chronicle.js).
  chronicle: mountGuildChronicle,
};

export function mountGuildPage(container, context) {
  if (!isUnlocked('community')) return lockedScreen('community', 'Gildia')(container, context);
  // Where the Gildia is a board, a member's page is the board or one of its
  // places; outside a guild, the invitations and the founding of one, as
  // the first tab had them, with no tabs.
  const board = state.content.guildBoard;
  const { tab, id: topic } = context?.params ?? {};
  // The guild's bet with the Czart, where GUILD_BET is on (the server gives its words only
  // there): a view under the Kącina, and for one without a guild whose bet still goes on.
  if (board && tab === 'bet' && state.content.guildBet) return mountBet(container);
  // Its members as portraits, with a card for each, and its ranks, where GUILD_PEOPLE is on.
  if (board && state.character.guildTag && state.content.guildPeople) {
    if (tab === 'members') return mountPeople(container);
    if (tab === 'ranks') return mountGuildRanks(container);
  }
  if (state.character.guildTag && tab === 'forum' && topic && board?.places.some(({ parts }) => parts.includes(tab))) return mountForumTopic(container, Number(topic));
  // Its Tablica in squares and notes, where NOTICE_TILES is on (the server gives
  // its words only there).
  if (board && state.character.guildTag && state.content.guildNotice && NOTICE_PARTS.includes(tab)) return mountNoticeBoard(container, tab);
  // Its Sala Narad: the first page with a square for each of its parts, or a part.
  const hall = board && state.character.guildTag && hallOf(board, tab);
  if (hall) return mountGuildHall(container, hall, tab, BOARD_MOUNTS);
  if (board && state.character.guildTag) return mountGuildBoard(container, { board, mounts: BOARD_MOUNTS, asked: context?.params?.tab ?? null });
  const heading = pageHeading(t('Gildia'), null, { back: '#/spolecznosc' });
  const art = placeArt(state.content.guildPlace);
  const picture = art && h('div', { class: 'place-picture', 'aria-hidden': 'true', vars: { '--place-art': `url("${art}")` } });
  if (board) {
    const body = h('div', { class: 'guild-body' });
    fill(container, heading, picture, body);
    const part = mountGuild(body);
    return { unmount: () => part.unmount() };
  }
  const tabs = state.content.guildTabs;
  // The narrator points at the tabs on a member's first look (narrator.js).
  const row = h('div', { class: 'community-tabs', role: 'tablist', 'aria-label': t('Części Gildii'), 'data-guide': 'guild-tabs' });
  // The row stays under the top bar while the page scrolls, as the
  // Społeczność's does (styles.css).
  const picker = h('div', { class: 'community-picker guild-picker' }, row);
  const body = h('div', { class: 'guild-body' });
  fill(container, heading, picture, picker, body);
  const topbar = $('.topbar');
  const stick = () => picker.style.setProperty('--community-top', `${topbar?.offsetHeight ?? 0}px`);
  const watcher = topbar && typeof ResizeObserver === 'function' ? new ResizeObserver(stick) : null;
  watcher?.observe(topbar);
  stick();

  let current = null;
  let part = null;
  function show(id) {
    current = id;
    try {
      localStorage.setItem(TAB_KEY, id);
    } catch {
      // Remembered for this visit only.
    }
    history.replaceState(history.state, '', id === tabs[0].id ? PAGE : `${PAGE}/${id}`);
    part?.unmount();
    fill(body);
    part = TAB_MOUNTS[id](body);
    render();
    // The new address changes no route, so the narrator is told of it: its
    // line about the Wyprawa (646) comes on the first look at that tab (664).
    narrate(location.hash);
  }

  // Two thin rows (the author: "Ciasno się tu zrobiło zrób dwa cieńsze
  // rzędy"): the first half of the tabs over the rest, each row filling the
  // width (styles.css, .guild-picker): in a grid of first × second columns a
  // tab of the first row spans `second` of them, one of the second `first`.
  // Nine tabs, with the Wojna (792 v2), stand in three rows of three, their
  // names at full size: in two rows they did not fit a phone of 320 px.
  // Ten, with the Kram (1202 A), stand four over three over three: the
  // rows share a grid of twelve columns, a tab of the first row spans
  // three of them and one of the others four, and the four of the first
  // row have their names a step smaller on a phone (styles.css).
  const three = tabs.length > 8;
  const first = three ? 1 : Math.ceil(tabs.length / 2);
  const second = three ? 0 : tabs.length - first;
  const rows = three ? [0, 1, 2].map((index) => Math.floor(tabs.length / 3) + (index < tabs.length % 3 ? 1 : 0)) : [];
  const columns = three ? rows.reduce((all, count) => (all % count === 0 ? all : all * count), 1) : 0;
  const rowOf = (index) => (index < rows[0] ? 0 : index < rows[0] + rows[1] ? 1 : 2);
  row.classList.toggle('community-tabs--three', three);
  row.style.setProperty('--guild-columns', String(three ? columns : second ? first * second : first));

  function render() {
    fill(
      row,
      tabs.map((tab, index) => {
        const button = h(
          'button',
          {
            type: 'button',
            role: 'tab',
            class: 'community-tab',
            'aria-selected': String(tab.id === current),
            onClick: () => {
              if (tab.id !== current) show(tab.id);
            },
          },
          icon(TAB_ICONS[tab.id] ?? 'unknown', { size: 16, className: 'community-icon' }),
          h('span', { class: 'community-name', text: tab.name }),
          // Something to do in this part: a trial's chest, an attack on the
          // Bestia or on the Wyprawa's guardian or a chest, a gift to thank
          // for, an item waiting in the Skrzynia (chat-news.js,
          // guild-todo.js); on the first tab a new announcement (998.1).
          (guildTodoNews(tab.id) || (tab.id === 'guild' && noticeNews())) && h('span', { class: 'community-dot', role: 'img', 'aria-label': t('do zrobienia') }),
        );
        button.style.setProperty('--guild-span', String(three ? columns / rows[rowOf(index)] : second ? (index < first ? second : first) : 1));
        if (three) button.classList.toggle('community-tab--crowded', rows[rowOf(index)] > 3);
        return button;
      }),
    );
    row.querySelector('[aria-selected="true"]')?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  }

  show(firstTab(tabs, context?.params?.tab));
  // The parts' dots follow what waits in the guild, asked for at once here.
  const stopNews = onChatNews(render);
  checkGuildTodo({ now: true });
  return {
    unmount() {
      part?.unmount();
      watcher?.disconnect();
      stopNews();
    },
  };
}

// The Gildia's tab of before, whole (`part` "whole"), or, on the board, the
// Sala Narad's two parts of it (#448; gracz, poz. 234: „Bez pomocy jest to
// niemal nie do znalezienia”, the author: „członkowie gildii jako osobna
// zakładka może całkowicie? w Sali Narad jako główna”): "members", the
// guild's card with its members unfolded, the invitations and leaving it,
// and "notices", the announcements, the help, the heroes and the ranking.
function mountGuild(container, { part: shown = 'whole' } = {}) {
  let view = null;
  let gone = false;
  // The Ranking członków (guild-ranking.js, 897 A), under the guild's card:
  // made once for the guild, kept as the cards are drawn anew.
  let ranking = null;
  // The guild's board of announcements on top (noticeBoard), made once for
  // the guild too.
  let board = null;
  // Pomoc przy budowach i pracy under it (guild-help.js, 1196 A and B), made
  // once for the guild as well.
  let help = null;
  // The Bohaterowie tygodnia (guild-heroes.js, 1198 A), under the members,
  // made once for the guild too.
  let heroes = null;
  // Outside a guild, one's own applications and the guilds that take people
  // (guild-apply.js), made once.
  let recruiting = null;
  // The members' list as the player left it (#407, the author: „Jeśli mam
  // rozwiniętą listę członków w gildii i awansuję członka na zastępcę …
  // lista członków się zwija a widok ekranu rzuca na sam dół”): it stays
  // open as the cards are drawn anew after an action, so the page keeps its
  // height and the screen its place. Folded again on the next visit.
  let membersOpen = false;
  const body = h('div', { class: 'friends guild' }, h('p', { class: 'muted', text: t('Wczytywanie…') }));
  fill(container, body);

  function show(next) {
    if (gone) return;
    view = next;
    guildSeen(view);
    if (view.guild && ranking?.dataset.guild !== String(view.guild.id)) {
      ranking = guildRankingCard();
      ranking.dataset.guild = String(view.guild.id);
    }
    if (view.guild && board?.dataset.guild !== String(view.guild.id)) board = noticeBoard(view.guild.id);
    else board?.redraw();
    if (view.guild && help?.dataset.guild !== String(view.guild.id)) {
      help = guildHelpCard();
      help.dataset.guild = String(view.guild.id);
    }
    if (view.guild && heroes?.dataset.guild !== String(view.guild.id)) {
      heroes = guildHeroesCard();
      heroes.dataset.guild = String(view.guild.id);
    }
    if (!view.guild) {
      recruiting ??= recruitingCard(show);
      // A bet with the Czart signed in its last guild (guild-bet.js) is still its own.
      fill(body, view.bet && betWay(), invitesCard(), recruiting.element, foundCard());
      recruiting.draw(view.applications);
    } else if (shown === 'members') fill(body, invitesCard(), applicationsCard(), guildCard(), inviteCard(), sentCard(), leaveCard());
    else if (shown === 'notices') fill(body, board, help, heroes, ranking);
    else fill(body, invitesCard(), board, help, applicationsCard(), guildCard(), heroes, ranking, inviteCard(), sentCard(), leaveCard());
    board?.markRead();
  }

  // The guild's board of announcements (998.1, accepted by the author on
  // 16.11.2026; a player asked for „tablica ogłoszeń”): a channel of the
  // chat of its own (src/server/chat.js, "notice"), its newest announcement
  // first and the ones before folded. Its leader and deputies write there, or
  // whoever's rank lets it (../guild-may.js);
  // an announcement of another player may be reported to the moderation, as
  // any message of the chat, and one's own deleted (1.12.2026,
  // src/server/chat.js deleteChat) or changed in its place (24.12.2026,
  // editNotice). Seen, it puts out the dot of the first tab.
  function noticeBoard(guildId) {
    const box = h('section', { class: 'card guild-notices', 'aria-labelledby': 'guild-notices-title' });
    box.dataset.guild = String(guildId);
    let messages = null;
    let failure = null;
    // The most signs of an announcement, more than of a message of the chat
    // (the author, 22.12.2026: „limit znaków daj 5000”), with its lines;
    // counted as the server counts them (../chat-length.js).
    // Those who write here write links too (#360),
    // their addresses beyond the length shown.
    const chat = state.content.chat ?? {};
    const most = chat.noticeMaxLength ?? 500;
    // A long one shows its beginning, the rest at a tap; kept open while the
    // board is on the page.
    const unfolded = new Set();
    const writing = (label, text = '') => {
      const field = h('textarea', { class: 'bug-text guild-notice-field', maxlength: String(chat.linkMaxLength ?? most), rows: '3', placeholder: label, 'aria-label': label });
      const count = h('p', { class: 'muted guild-notice-count' });
      const fill = (words) => {
        field.value = words;
        counted();
      };
      const counted = () => {
        count.textContent = `${chatLength(field.value, true, true)} / ${most}`;
      };
      field.addEventListener('input', counted);
      fill(text);
      return { field, count, fill };
    };
    const { field, count, fill: write } = writing(t('Nowe ogłoszenie dla całej gildii'));
    // The announcement being changed: its id and what it is written in, kept
    // over the board's redraws with what was typed.
    let edited = null;
    const leading = () => mayIn(view.guild, 'notices');
    const editing = (message) => [
      edited.field,
      edited.count,
      h(
        'div',
        { class: 'guild-notice-actions' },
        h('button', {
          type: 'button',
          class: 'quiet-button',
          text: t('Anuluj'),
          onClick: () => {
            edited = null;
            redraw();
          },
        }),
        h('button', {
          type: 'button',
          class: 'button button--system button--small',
          text: t('Zapisz'),
          onClick: (event) =>
            withButton(event.currentTarget, async () => {
              const text = edited.field.value.trim();
              if (!text) return;
              await call('POST', '/api/chat/edit', { messageId: message.id, text });
              edited = null;
              toast(t('Ogłoszenie zmienione.'));
              await load();
            }),
        }),
      ),
    ];
    const when = (at) => {
      const time = new Date(at);
      return (time.toDateString() === new Date(serverNow()).toDateString() ? timeFormat : dateTimeFormat).format(time);
    };
    // The rank of who wrote it, which comes with it where a guild has its own.
    const rankBeside = (message) => writersRank({ rank: message.rank, role: view.guild?.members.find((one) => one.id === message.characterId)?.role });
    const textOf = (message) => {
      const long = message.text.length > 600 || message.text.split('\n').length > 12;
      // Its links as their labels, opening the address in a new tab, as in
      // the chat (#360; links.js).
      const linked = (message.links === true || message.role === 'admin') && /https?:\/\//i.test(message.text);
      const shown = h('p', { class: 'guild-notice-text' }, linked ? linkedText(message.text) : message.text);
      if (!long) return shown;
      const more = h('button', {
        type: 'button',
        class: 'quiet-button guild-notice-more',
        onClick: () => {
          if (!unfolded.delete(message.id)) unfolded.add(message.id);
          fold();
        },
      });
      const fold = () => {
        const open = unfolded.has(message.id);
        shown.classList.toggle('guild-notice-text--short', !open);
        more.setAttribute('aria-expanded', String(open));
        more.textContent = open ? t('Zwiń') : t('Pokaż całość');
      };
      fold();
      return [shown, more];
    };
    const notice = (message, old) =>
      h(
        'article',
        { class: `guild-notice${old ? ' guild-notice--old' : ''}` },
        h('p', { class: 'guild-notice-head' }, h('span', { class: 'chat-name', text: message.name }), rankBeside(message), h('time', { class: 'chat-time', datetime: new Date(message.createdAt).toISOString(), text: when(message.createdAt) }), message.editedAt && h('span', { class: 'chat-time guild-notice-edited', text: t('zmienione {time}', { time: when(message.editedAt) }) })),
        // Its title, where it was written with one, in the Forum (guild-forum.js).
        message.topic?.title && h('strong', { class: 'guild-notice-title', text: message.topic.title }),
        edited?.id === message.id ? h('div', { class: 'guild-notice-form' }, editing(message)) : textOf(message),
        // The way to its topic there, where it is answered.
        message.topic && wayToTopic(message.topic),
        !message.own &&
          h('button', {
            type: 'button',
            class: 'quiet-button guild-notice-report',
            text: t('Zgłoś'),
            onClick: (event) =>
              withButton(event.currentTarget, async () => {
                if (!(await confirmAction({ title: t('Zgłosić to ogłoszenie?'), text: t('Moderacja przeczyta ogłoszenie i zdecyduje, czy je zdjąć.'), confirmLabel: t('Zgłoś') }))) return;
                await call('POST', '/api/chat/report', { messageId: message.id });
                toast(t('Zgłoszone. Dziękujemy.'));
              }),
          }),
        // One's own, gone from the board for everyone once the player says
        // so again, as a message of the chat.
        message.own &&
          edited?.id !== message.id &&
          h(
            'div',
            { class: 'guild-notice-actions' },
            leading() &&
              h('button', {
                type: 'button',
                class: 'quiet-button',
                text: t('Edytuj'),
                onClick: () => {
                  edited = { id: message.id, ...writing(t('Treść ogłoszenia'), message.text) };
                  redraw();
                  edited.field.focus();
                },
              }),
            h('button', {
              type: 'button',
              class: 'quiet-button',
              text: t('Usuń'),
              onClick: (event) =>
                withButton(event.currentTarget, async () => {
                  const sure = await confirmAction({
                    title: t('Usunąć ogłoszenie?'),
                    text: message.topic?.answers > 0 ? t('Ogłoszenie zniknie u wszystkich razem z odpowiedziami na Forum. Tego nie da się cofnąć.') : t('Ogłoszenie zniknie z tablicy u wszystkich. Tego nie da się cofnąć.'),
                    confirmLabel: t('Usuń'),
                    danger: true,
                  });
                  if (!sure) return;
                  await call('POST', '/api/chat/delete', { messageId: message.id });
                  toast(t('Ogłoszenie usunięte.'));
                  await load();
                }),
            }),
          ),
      );
    function redraw() {
      if (!view?.guild) return;
      const leads = leading();
      const list = messages ?? [];
      const [newest, ...before] = [...list].reverse();
      fill(
        box,
        h('h2', { class: 'card-title', id: 'guild-notices-title' }, icon('scroll', { size: 22 }), t('Ogłoszenia')),
        failure && h('p', { class: 'muted', text: failure }),
        messages === null && !failure && h('p', { class: 'muted', text: t('Wczytywanie…') }),
        messages !== null && !newest && h('p', { class: 'muted', text: leads ? t('Nie ma jeszcze ogłoszeń. Napisz pierwsze.') : t('Nie ma jeszcze ogłoszeń.') }),
        newest && notice(newest, false),
        before.length > 0 &&
          h(
            'details',
            { class: 'guild-members', open: before.some((one) => one.id === edited?.id) },
            h('summary', { class: 'guild-members-toggle', text: t('Wcześniejsze ogłoszenia ({count})', { count: before.length }) }),
            h('div', { class: 'guild-notices-old' }, before.map((one) => notice(one, true))),
          ),
        leads &&
          h(
            'div',
            { class: 'guild-notice-form' },
            field,
            count,
            h('button', {
              type: 'button',
              class: 'button button--system',
              text: t('Ogłoś'),
              onClick: (event) =>
                withButton(event.currentTarget, async () => {
                  const text = field.value.trim();
                  if (!text) return;
                  await call('POST', '/api/chat', { channel: 'notice', text });
                  write('');
                  toast(t('Ogłoszenie dodane.'));
                  await load();
                }),
            }),
          ),
        h('p', { class: 'muted', text: leads ? byRank('noticesDot', t('Ogłoszenia piszą lider i zastępcy. Gdy pojawi się nowe, w Sali Narad świeci kropka przy „Ogłoszenia i pomoc”.')) : byRank('notices', t('Ogłoszenia piszą lider i zastępcy.')) }),
      );
    }
    async function load() {
      try {
        const answer = await call('GET', '/api/chat?channel=notice');
        messages = (answer.messages ?? []).filter((message) => !message.system);
        failure = null;
      } catch (error) {
        failure = error.message ?? t('Nie udało się wczytać ogłoszeń.');
      }
      if (gone) return;
      redraw();
      markRead();
    }
    // The newest announcement read once the board is on the page: a part
    // of the Sala Narad without it ("Członkowie") leaves the dots lit
    // (#448; the code review, #370).
    function markRead() {
      const newest = messages?.at(-1);
      if (newest && box.isConnected) channelRead('notice', newest.id);
    }
    box.redraw = redraw;
    box.markRead = markRead;
    redraw();
    load();
    return box;
  }

  // An action answered with the Gildia anew, its words in a toast.
  const act = (path, data, said) => async () => {
    const answer = await call('POST', path, data);
    show(answer);
    const words = answer.text ?? said;
    if (words) toast(words);
  };
  const button = (label, run, kind = 'world') => h('button', { type: 'button', class: `button button--${kind} button--small`, text: label, onClick: (event) => withButton(event.currentTarget, run) });

  const who = (person, ...more) =>
    h(
      'div',
      { class: 'friend-who' },
      person.online !== undefined && h('span', { class: `friend-status friend-status--${person.online ? 'online' : 'offline'}`, role: 'img', 'aria-label': person.online ? t('w grze') : t('poza grą') }),
      icon(CLASS_ICONS[person.classId] ?? 'person', { size: 16, className: 'chat-class' }),
      framedName(
        h('button', { type: 'button', class: 'chat-name', text: person.name, 'aria-label': t('{name}: zobacz postać', { name: person.name }), onClick: (event) => withButton(event.currentTarget, () => openProfile(person.name)) }),
        person.nameColor,
      ),
      // A member's level and its last time online on one line, as in the
      // Znajomi (friends.js).
      person.level &&
        (Object.hasOwn(person, 'lastSeen')
          ? h('span', { class: 'friend-level' }, h('span', { class: 'chat-level', text: t('poz. {level}', { level: person.level }) }), seenTag(person.lastSeen, person.online))
          : h('span', { class: 'chat-level', text: t('poz. {level}', { level: person.level }) })),
      more,
    );

  function invitesCard() {
    if (view.invites.length === 0) return null;
    return h(
      'section',
      { class: 'card', 'aria-labelledby': 'guild-invites-title' },
      h('h2', { class: 'card-title', id: 'guild-invites-title', text: t('Zaproszenia do gildii') }),
      h(
        'ul',
        { class: 'friends-list' },
        view.invites.map((invite) =>
          h(
            'li',
            { class: 'friend' },
            h(
              'p',
              { class: 'party-invite crest-line' },
              crestMark(invite.crest, { guild: invite.tag }),
              h('span', { text: t('{name} [{tag}]: zaprasza {inviter}. Członków: {members} z {size}.', { name: invite.name, tag: invite.tag, inviter: invite.invitedBy, members: invite.members, size: invite.size ?? view.rules.size }) }),
            ),
            h(
              'div',
              { class: 'friend-actions' },
              button(t('Dołącz'), act('/api/guild/accept', { guildId: invite.guildId }), 'system'),
              button(t('Odrzuć'), act('/api/guild/decline', { guildId: invite.guildId }, t('Zaproszenie odrzucone.'))),
            ),
          ),
        ),
      ),
    );
  }

  // Who applied to the guild, for those who take people in (guild-apply.js).
  function applicationsCard() {
    const { guild } = view;
    if (!guild.applications) return null;
    return waitingCard(guild, {
      act: async (path, data) => {
        await act(path, data)();
        // The dot goes with the last one answered.
        checkGuildTodo({ now: true });
      },
      reload: async () => show(await call('GET', '/api/guild')),
    });
  }

  // Founding a guild: its name and tag, from the level for the gold.
  function foundCard() {
    const { foundLevel, foundGold, name: names, tag: tags } = view.rules;
    // The author's words (1.11.2026).
    const intro = h('p', {
      class: 'muted',
      text: t('Gildia to miejsce dla Twojej własnej społeczności w grze. Gwarantuje dodatkowe aktywności i współpracę z innymi graczami. Do gildii dołączysz na zaproszenie liderów, zgłaszając się do niej, lub możesz założyć ją sam.'),
    });
    if (state.character.level < foundLevel) {
      return h('section', { class: 'card', 'aria-labelledby': 'guild-title' }, h('h2', { class: 'card-title', id: 'guild-title' }, icon('banner', { size: 22 }), t('Gildia')), intro, h('p', { class: 'muted', text: t('Własną gildię założysz od {level}. poziomu postaci. Twój poziom: {own}.', { level: foundLevel, own: state.character.level }) }));
    }
    const nameInput = h('input', { type: 'text', id: 'guild-name', maxlength: String(names.max), autocomplete: 'off', placeholder: t('Nazwa gildii'), 'aria-label': t('Nazwa gildii') });
    const tagInput = h('input', { type: 'text', id: 'guild-tag', maxlength: String(tags.max), autocomplete: 'off', autocapitalize: 'characters', placeholder: t('Skrót'), 'aria-label': t('Skrót gildii'), class: 'guild-tag-input' });
    const found = h('button', { type: 'submit', class: 'button button--system', text: t('Załóż za {gold} złota', { gold: formatNumber(foundGold) }), disabled: state.character.gold < foundGold });
    return h(
      'section',
      { class: 'card', 'aria-labelledby': 'guild-title' },
      // Folded, under the guilds that take people.
      foldPart(
        { key: 'guild-found', title: t('Załóż gildię'), card: true, id: 'guild-title', open: false },
        intro,
        h('p', { class: 'muted', text: t('Nazwa: od {min} do {max} znaków. Skrót: od {tagMin} do {tagMax} liter albo cyfr, widoczny przy nazwie. Nazwa i skrót nie mogą być wulgarne ani obraźliwe.', { min: names.min, max: names.max, tagMin: tags.min, tagMax: tags.max }) }),
        h(
          'form',
          {
            class: 'guild-found',
            onSubmit: (event) => {
              event.preventDefault();
              withButton(found, act('/api/guild/found', { name: nameInput.value, tag: tagInput.value }));
            },
          },
          nameInput,
          tagInput,
          found,
        ),
        state.character.gold < foundGold && h('p', { class: 'muted', text: t('Brakuje złota: masz {gold}.', { gold: formatNumber(state.character.gold) }) }),
      ),
    );
  }

  // A member's rank by its name (1062): "R4 Lider" in the leader's gold,
  // "R3 Zastępca", "R2 Członek", and "R1 Nowicjusz" with the day its days
  // end. A server of before without ranks: the leader's and deputies' mark.
  const rankBadge = (member) => {
    if (!member.rankShort) return member.role !== 'member' && h('span', { class: 'party-leader', text: member.role === 'leader' ? t('Lider') : t('Zastępca') });
    return [
      h('span', { class: `guild-rank guild-rank--${member.rank}`, text: `${member.rankShort} ${member.rankName}` }),
      member.noviceUntilText && h('span', { class: 'guild-rank-until', text: member.noviceUntilText }),
    ];
  };

  function guildCard() {
    const { guild } = view;
    const own = guild.role;
    const actions = (member) => {
      if (member.own) return null;
      const list = [];
      if (own === 'leader') {
        list.push(
          member.role === 'deputy'
            ? button(t('Na członka'), act('/api/guild/role', { characterId: member.id, role: 'member' }))
            : button(t('Na zastępcę'), act('/api/guild/role', { characterId: member.id, role: 'deputy' })),
          button(t('Przekaż przywództwo'), async () => {
            if (!(await confirmAction({ title: t('Przekazać przywództwo?'), text: t('{name} poprowadzi gildię, a Ty zostaniesz zastępcą.', { name: member.name }), confirmLabel: t('Przekaż') }))) return;
            await act('/api/guild/lead', { characterId: member.id })();
          }),
        );
      }
      // A Nowicjusz (R1) made a member (R2) before its days are over (1062).
      if (mayIn(guild, 'recruit') && member.rank === 'novice') list.unshift(button(t('Na członka'), act('/api/guild/promote', { characterId: member.id })));
      if (own === 'leader' || (mayIn(guild, 'remove') && ['member', 'novice'].includes(member.rankId ?? member.role))) {
        list.push(
          button(t('Usuń'), async () => {
            if (!(await confirmAction({ title: t('Usunąć z gildii?'), text: t('{name} opuści gildię.', { name: member.name }), confirmLabel: t('Usuń') }))) return;
            await act('/api/guild/kick', { characterId: member.id })();
          }),
        );
      }
      return list.length > 0 ? h('div', { class: 'friend-actions' }, list) : null;
    };
    // A member's Sława of this week under its name, as the Ranking
    // członków's "Ten tydzień" counts it.
    const fame = (member) => Object.hasOwn(member, 'weekFame') && h('span', { class: 'guild-member-fame', text: t('Sława w tym tygodniu: {points}', { points: formatNumber(member.weekFame) }) });
    // The members in the order chosen, drawn anew in place, the list
    // staying unfolded.
    const memberList = h('ul', { class: 'friends-list' });
    const drawMembers = () => {
      const order = (MEMBER_SORTS.find((one) => one.id === memberSort) ?? MEMBER_SORTS[0]).by;
      fill(
        memberList,
        // Last week's heroes wear their badges by the name (1198 A).
        [...guild.members].sort(order).map((member) => h('li', { class: 'friend' }, who(member, rankBadge(member), heroBadges(member.heroes), fame(member)), actions(member))),
      );
    };
    drawMembers();
    const sorter =
      guild.members.length > 1 &&
      sortButtons({
        orders: MEMBER_SORTS.map((one) => ({ id: one.id, label: t(one.label) })),
        chosen: MEMBER_SORTS.some((one) => one.id === memberSort) ? memberSort : MEMBER_SORTS[0].id,
        label: t('Kolejność członków'),
        onPick: (id) => {
          memberSort = id;
          try {
            localStorage.setItem(MEMBER_SORT_KEY, id);
          } catch {
            // Kept while the page is open.
          }
          sorter.querySelectorAll('.segmented-option').forEach((option, index) => option.setAttribute('aria-pressed', String(MEMBER_SORTS[index].id === id)));
          drawMembers();
        },
      });
    const count = t('Członkowie ({count}/{size})', { count: guild.members.length, size: guild.size });
    const members = [
      sorter,
      memberList,
      // The ranks R4-R1 and the Nowicjusz's days (1062).
      guild.ranksRule && h('p', { class: 'muted', text: guild.ranksRule }),
      // The rule of a leader away (the author, 14.11.2026).
      guild.leaderAwayDays &&
        h('p', { class: 'muted', text: t('Gdy lider nie zagląda do gry przez {days} dni, gildię przejmuje zastępca, który grał ostatnio, a lider zostaje zastępcą.', { days: guild.leaderAwayDays }) }),
    ];
    return h(
      'section',
      { class: 'card', 'aria-labelledby': 'guild-title' },
      // Its crest, and for those who may change it "Zmień herb" (3460). The
      // tag as beside the names, in gold for the best guild of last week,
      // which its page names so (380 C).
      h(
        'div',
        { class: 'crest-title' },
        crestMark(guild.crest, { guild: guild.tag }) ?? icon('banner', { size: 22 }),
        h('h2', { class: 'card-title', id: 'guild-title' }, `${guild.name} `, guildTag(guild.tag)),
        mayIn(guild, 'crest') &&
          state.content.guildCrest &&
          h('button', { type: 'button', class: 'button button--world button--small', text: state.content.guildCrest.texts.change, onClick: () => openCrestWindow(guild, (crest) => (guild.crest = crest)) }),
      ),
      // Its name or tag its leader has to change (rename.js).
      guild.renaming && h('p', { class: 'muted', text: guild.renaming }),
      guild.champion && h('p', { class: 'guild-champion' }, icon('trophy', { size: 18 }), state.content.guildFame.champion),
      // In the Członkowie part the members stand unfolded under their count
      // (#448); in the Gildia's whole tab folded (the author: "lista
      // członków Gildii powinna być rozwijana"), their count in sight.
      shown === 'members'
        ? h('div', { class: 'guild-members guild-members--open' }, h('h3', { class: 'guild-members-title', text: count }), members)
        : h(
            'details',
            {
              class: 'guild-members',
              open: membersOpen,
              onToggle: (event) => {
                membersOpen = event.currentTarget.open;
              },
            },
            h('summary', { class: 'guild-members-toggle', text: count }),
            members,
          ),
      h('p', { class: 'muted', text: t('Kanał gildii czeka w Czacie, w zakładce „Gildia”.') }),
    );
  }

  // Inviting a friend at a tap or anyone by name, for those who take people
  // in, as in the Drużyna (screens/party.js).
  function inviteCard() {
    const { guild } = view;
    if (!mayIn(guild, 'recruit') || guild.members.length >= guild.size) return null;
    const friends = guild.friends ?? [];
    const name = h('input', { type: 'text', id: 'guild-invite-name', maxlength: '20', autocomplete: 'off', autocapitalize: 'none', enterkeyhint: 'send', placeholder: t('Imię postaci'), 'aria-label': t('Imię postaci do zaproszenia do gildii') });
    const send = h('button', { type: 'submit', class: 'button button--system chat-send', text: t('Zaproś') });
    return h(
      'section',
      { class: 'card', 'aria-labelledby': 'guild-invite-title' },
      foldPart(
        { key: 'guild-invite', title: t('Zaproś do gildii'), card: true, id: 'guild-invite-title', open: false },
      h('p', { class: 'muted', text: t('Poniżej możesz zaprosić kogoś z listy znajomych lub dodać kogokolwiek ręcznie spoza niej.') }),
      friends.length > 0 &&
        h(
          'ul',
          { class: 'friends-list' },
          friends.map((friend) => h('li', { class: 'friend' }, who(friend), h('div', { class: 'friend-actions' }, button(t('Zaproś'), act('/api/guild/invite', { name: friend.name }), 'system')))),
        ),
      h(
        'form',
        {
          class: 'chat-form',
          onSubmit: (event) => {
            event.preventDefault();
            withButton(send, async () => {
              const value = name.value.trim();
              if (!value) return;
              await act('/api/guild/invite', { name: value })();
            });
          },
        },
        name,
        send,
      ),
      ),
    );
  }

  function sentCard() {
    const { guild } = view;
    if (guild.invited.length === 0) return null;
    return h(
      'section',
      { class: 'card', 'aria-labelledby': 'guild-sent-title' },
      foldPart(
        { key: 'guild-sent', title: t('Wysłane zaproszenia ({count})', { count: guild.invited.length }), card: true, id: 'guild-sent-title', open: false },
      h(
        'ul',
        { class: 'friends-list' },
        guild.invited.map((one) =>
          h('li', { class: 'friend' }, who(one), mayIn(guild, 'recruit') && h('div', { class: 'friend-actions' }, button(t('Cofnij'), act('/api/guild/cancel', { characterId: one.id }, t('Zaproszenie cofnięte.'))))),
        ),
      ),
      ),
    );
  }

  function leaveCard() {
    const { guild } = view;
    return h(
      'div',
      { class: 'party-leave' },
      button(t('Opuść gildię'), async () => {
        const text =
          guild.role === 'leader' && guild.members.length > 1
            ? t('Przywództwo przejmie pierwszy zastępca, a gdy go nie ma, członek z najdłuższym stażem.')
            : guild.members.length === 1
              ? t('W gildii nie ma nikogo poza Twoją postacią: po wyjściu gildia zniknie razem ze swoim kanałem.')
              : t('Wrócisz na nowe zaproszenie albo po zgłoszeniu się do niej.');
        if (!(await confirmAction({ title: t('Opuścić gildię?'), text, confirmLabel: t('Opuść') }))) return;
        await act('/api/guild/leave')();
      }),
    );
  }

  call('GET', '/api/guild')
    .then(show)
    .catch((error) => {
      if (!gone) fill(body, h('section', { class: 'card' }, h('p', { class: 'muted', text: error.message ?? t('Nie udało się wczytać gildii.') })));
    });

  return {
    unmount() {
      gone = true;
      recruiting?.unmount();
    },
  };
}
