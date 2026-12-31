// The guild's Członkowie as portraits, and a card for each with what it did for the guild
// (GUILD_PEOPLE; data/guilds.json `people.card`; DECISIONS.md, „Gildia: członkowie, karta
// członka i własne rangi”, 4008 and 4009; a player: „Chciałbym być w stanie kliknąć w członka
// gildii i zobaczyć jak najwięcej rzeczy o jego aktywności”). In the place of the list the
// Sala Narad had (screens/guild.js, mountGuild), with all that could be done there:
//
// - #/gildia/members: a portrait for each member, with the seal of its rank, the dot of one
//   in the game, the days of one long away and last week's badges (1198 A), under it its name
//   in its frame's colour and what the members are sorted by: their rank, when they played or
//   this week's Sława. The choice is kept on the device, with the list's of before;
// - in windows: who applied and whom the guild takes (guild-apply.js), and inviting a friend
//   at a tap or anyone by name, with the invitations sent. Who may is told by the rights of
//   its rank (`guild.may`, src/server/guild-rights.js);
// - leaving the guild, and under all the rules, that of a leader away among them;
// - a tap on a portrait opens the card (src/server/guild-card.js): who it is, its Sława and a
//   square for each part of the guild with how much it did there, this week or from the
//   start. A square tapped says more, and without one the last things it did stand there.
//   From it the leader gives another rank (guild-ranks.js), a Nowicjusz is taken in for good,
//   the character's own card opens and a member is removed.
//
// #/gildia/ranks is the guild's ranks (guild-ranks.js), a view deeper.

import { itemSprite } from './art.js';
import { checkGuildTodo, guildSeen } from './chat-news.js';
import { fill, h, icon } from './dom.js';
import { dateFormat, dayFormat, formatNumber, formatShort, plural, timeFormat } from './format.js';
import { waitingCard } from './guild-apply.js';
import { heroBadges } from './guild-heroes.js';
import { art, breaking, face, rankMark, ranked, switcher } from './guild-people-parts.js';
import { openGiving, ranksBoard } from './guild-ranks.js';
import { hermitHeading } from './hermit.js';
import { leaveView, openView } from './history.js';
import { t } from './i18n.js';
import { CLASS_ICONS } from './icons.js';
import { lastSeen } from './last-seen.js';
import { wayButton } from './note-board.js';
import { goodArt } from './pockets.js';
import { openProfile } from './profile.js';
import { agoText } from './screens/friends.js';
import { call, serverNow, state } from './state.js';
import { held, together } from './threads.js';
import { confirmAction, framedName, howItWorks, openSheet, toast, withButton } from './ui.js';

const GUILD_PAGE = '#/gildia';
const RANKS_PAGE = `${GUILD_PAGE}/ranks`;
const HISTORY_KEY = 'gildia';
const DAY = 86400000;
// The list's of before (screens/guild.js), so what a player chose there stays.
const SORT_KEY = 'insight-guild-member-sort';
// The lines of „Ostatnio” at first and more at each „Wcześniejsze”, and those of a square.
const LATELY = 4;
const EARLIER = 8;
const OF_SQUARE = 3;
// The pictures of the lines that belong to no square.
const LINE_ART = { rank: 'icons/poster-seal', joined: 'ways/alliance' };

const card = () => state.content.guildCard;
const words = () => card().texts;
const filled = (text, vars) => text.replace(/\{(\w+)\}/g, (_, name) => String(vars[name] ?? ''));
const many = (count, forms) => filled(plural(count, ...forms), { count: formatNumber(count) });

/** The parts of the guild's page this draws, where GUILD_PEOPLE is on. */
export const peopleParts = () => (state.content.guildCard ? ['members', 'ranks'] : []);

export function mountPeople(container, part) {
  const { partNames, places } = state.content.guildBoard;
  const back = (hash) => leaveView(hash, 1, HISTORY_KEY);
  const body = h('div', { class: 'stack people-page' });
  if (part === 'ranks') {
    fill(container, hermitHeading(words().ranks, partNames.members, `${GUILD_PAGE}/members`, back), body);
    fill(body, ranksBoard());
    return { unmount: () => body.remove() };
  }
  fill(container, hermitHeading(partNames.members, places.find(({ id }) => id === 'hall').name, `${GUILD_PAGE}/hall`, back), body);
  return mountMembers(body);
}

// --- The members --------------------------------------------------------------

const rankOf = (guild, one) => guild.ranks.find(({ id }) => id === one.rankId) ?? guild.ranks.find(({ id }) => id === 'member');
const rankAt = (guild, one) => guild.ranks.indexOf(rankOf(guild, one));
// By rank those of one rank stand as the server has them, as they joined; of two alike by
// anything else, by rank.
const ORDERS = {
  rank: { by: () => 0, line: (guild, one) => rankOf(guild, one).name },
  seen: { by: (a, b) => Number(b.online) - Number(a.online) || (b.lastSeen ?? -1) - (a.lastSeen ?? -1), line: (guild, one) => agoOf(one) },
  fame: { by: (a, b) => b.weekFame - a.weekFame, line: (guild, one) => filled(words().fame, { count: formatNumber(one.weekFame) }) },
};
let sortedBy = 'rank';
try {
  const kept = localStorage.getItem(SORT_KEY);
  if (Object.hasOwn(ORDERS, kept)) sortedBy = kept;
} catch {
  // By rank, then.
}
function sortBy(id) {
  sortedBy = id;
  try {
    localStorage.setItem(SORT_KEY, id);
  } catch {
    // Kept while the page is open.
  }
}

const agoOf = (one) => agoText(one.lastSeen, serverNow(), one.online) ?? '';
// How many days one has been away, where they are more than the page lets pass.
function daysAway(one) {
  if (one.online || one.lastSeen === null || serverNow() - one.lastSeen <= card().awayDays * DAY) return null;
  return lastSeen(one.lastSeen, serverNow()).count;
}
const longName = (one, look) => (one.name.length > 12 ? ` ${look}` : '');

function mountMembers(body) {
  const here = location.hash;
  let guild = null;
  let gone = false;
  // The window open over the page, drawn anew with each answer (openWindow).
  let shown = null;
  // The cards asked for on this visit, by the member's id, shown while they are asked anew.
  const cards = new Map();
  fill(body, h('p', { class: 'muted', text: t('Wczytywanie…') }));

  function show(answer) {
    guildSeen(answer);
    if (gone) return;
    // Out of the guild: its page has the guilds that take people.
    if (!answer.guild) return void location.replace(GUILD_PAGE);
    guild = answer.guild;
    draw();
    shown?.redraw();
  }
  const reload = async () => show(await call('GET', '/api/guild'));
  // An action answered with the Gildia anew, its words in a toast.
  const act = (path, data, said) => async () => {
    const answer = await call('POST', path, data);
    show(answer);
    const text = answer.text ?? said;
    if (text) toast(text);
  };
  const button = (label, run, kind = 'world', more = {}) => h('button', { type: 'button', class: `button button--${kind} button--small`, text: label, onClick: (event) => withButton(event.currentTarget, run), ...more });
  const may = (right) => guild.may.includes(right);

  function draw() {
    const { texts, how } = card();
    const order = ORDERS[sortedBy];
    const people = [...guild.members].sort((a, b) => order.by(a, b) || rankAt(guild, a) - rankAt(guild, b));
    const own = guild.ranks.filter((rank) => !rank.standing).length;
    const { applications } = guild;
    const free = guild.size - guild.members.length;
    fill(
      body,
      h(
        'div',
        { class: 'people-ways' },
        wayButton('crown', texts.ranks, own > 0 ? many(own, texts.ranksOwn) : texts.ranksNone, (event) => openView(event, RANKS_PAGE, HISTORY_KEY)),
        applications &&
          h(
            'div',
            { class: 'people-way' },
            wayButton('mail', texts.applications, waitingLine(applications), openApplications),
            applications.waiting.length > 0 && h('span', { class: 'community-dot', role: 'img', 'aria-label': t('do zrobienia') }),
          ),
      ),
      // Its name or tag its leader has to change (rename.js).
      guild.renaming && h('p', { class: 'muted', text: guild.renaming }),
      guild.champion && h('p', { class: 'guild-champion' }, icon('trophy', { size: 18 }), state.content.guildFame.champion),
      h(
        'section',
        { class: 'card people-card', 'aria-label': state.content.guildBoard.partNames.members },
        h(
          'div',
          { class: 'people-head' },
          h('p', { class: 'people-count' }, h('b', { text: filled(texts.count, { count: formatNumber(people.length), size: formatNumber(guild.size) }) }), ` ${filled(texts.online, { count: formatNumber(people.filter((one) => one.online).length) })}`),
          switcher(
            Object.keys(ORDERS).map((id) => ({ id, name: texts.orders[id] })),
            sortedBy,
            t('Kolejność członków'),
            (id) => {
              sortBy(id);
              draw();
            },
          ),
        ),
        h('ul', { class: 'people-grid' }, people.map((one) => h('li', {}, tile(one, order)))),
      ),
      h(
        'div',
        { class: 'people-ways' },
        may('recruit')
          ? wayButton('plus', t('Zaproś'), free > 0 ? filled(texts.places, { count: formatNumber(free) }) : texts.full, openInviting)
          : guild.invited.length > 0 && wayButton('mail', texts.invited, filled(texts.sent, { count: formatNumber(guild.invited.length) }), openInviting),
        wayButton('back', t('Opuść gildię'), null, (event) => withButton(event.currentTarget, leave)),
      ),
      howItWorks(null, how),
    );
  }

  function tile(one, order) {
    const rank = rankOf(guild, one);
    const away = daysAway(one);
    return h(
      'button',
      { type: 'button', class: `people-tile${one.own ? ' people-tile--own' : ''}`, 'aria-haspopup': 'dialog', 'data-member': String(one.id), onClick: () => openCard(one.id) },
      h(
        'span',
        { class: 'people-frame' },
        face(one),
        one.online ? h('span', { class: 'friend-status friend-status--online', role: 'img', 'aria-label': t('w grze') }) : away !== null && h('span', { class: 'people-away', text: together(many(away, words().dayForms)) }),
        heroBadges(one.heroes, { size: 16 }),
        ranked(rank) && rankMark(rank, 40),
      ),
      framedName(h('b', { class: `people-name${longName(one, 'people-name--long')}`, text: breaking(one.name) }), one.nameColor, one.name),
      // In gold a rank with something of its own, not a time or a number.
      h('span', { class: `people-line${order === ORDERS.rank && ranked(rank) ? ' people-line--ranked' : ''}`, text: order.line(guild, one) }),
    );
  }

  const waitingLine = ({ waiting, open, from }) => {
    const texts = words();
    if (waiting.length > 0) return many(waiting.length, texts.waiting);
    return !open ? texts.closed : from > 1 ? filled(texts.from, { level: formatNumber(from) }) : texts.waitingNone;
  };

  async function leave() {
    const text =
      guild.role === 'leader' && guild.members.length > 1
        ? t('Przywództwo przejmie pierwszy zastępca, a gdy go nie ma, członek z najdłuższym stażem.')
        : guild.members.length === 1
          ? t('W gildii nie ma nikogo poza Twoją postacią: po wyjściu gildia zniknie razem ze swoim kanałem.')
          : t('Wrócisz na nowe zaproszenie albo po zgłoszeniu się do niej.');
    if (await confirmAction({ title: t('Opuścić gildię?'), text, confirmLabel: t('Opuść') })) await act('/api/guild/leave')();
  }

  // --- The windows ------------------------------------------------------------

  // A window over the page, drawn by `make` anew with each answer of the server. What opens
  // over it (a character's card, a rank to give, who may apply), closed by hand, gives way to
  // it again; closed by what was done there, it does not.
  function openWindow(look, make) {
    const box = h('div', { class: look });
    let returns = false;
    const own = {
      redraw: () => fill(box, make()),
      // On the screen, whatever took its place.
      open() {
        own.redraw();
        returns = false;
        const dialog = openSheet(box);
        if (shown === own) return;
        shown = own;
        const tapped = (event) => {
          const byHand = event.type === 'cancel' || event.target === dialog || Boolean(event.target.closest?.('.sheet-close'));
          returns = byHand && !box.isConnected;
        };
        const closed = () => {
          if (dialog.open) return;
          if (returns && !gone && location.hash === here) return own.open();
          dialog.removeEventListener('click', tapped, true);
          dialog.removeEventListener('cancel', tapped, true);
          dialog.removeEventListener('close', closed);
          if (shown === own) shown = null;
        };
        dialog.addEventListener('click', tapped, true);
        dialog.addEventListener('cancel', tapped, true);
        dialog.addEventListener('close', closed);
      },
    };
    own.open();
    return own;
  }

  function openApplications() {
    openWindow('people-window', () =>
      // Until the guild takes that right away.
      guild.applications &&
      waitingCard(guild, {
        act: async (path, data) => {
          await act(path, data)();
          // The dot goes with the last one answered.
          checkGuildTodo({ now: true });
        },
        reload,
      }),
    );
  }

  // A friend or one invited: its name, which leads to its card, and what can be done.
  const personRow = (one, action) =>
    h(
      'li',
      { class: 'friend' },
      h(
        'div',
        { class: 'friend-who' },
        one.online !== undefined && h('span', { class: `friend-status friend-status--${one.online ? 'online' : 'offline'}`, role: 'img', 'aria-label': one.online ? t('w grze') : t('poza grą') }),
        one.classId && icon(CLASS_ICONS[one.classId] ?? 'person', { size: 16, className: 'chat-class' }),
        framedName(h('button', { type: 'button', class: 'chat-name', text: one.name, 'aria-label': t('{name}: zobacz postać', { name: one.name }), onClick: (event) => withButton(event.currentTarget, () => openProfile(one.name)) }), one.nameColor),
        one.level && h('span', { class: 'chat-level', text: t('poz. {level}', { level: one.level }) }),
      ),
      action && h('div', { class: 'friend-actions' }, action),
    );

  function openInviting() {
    openWindow('people-window', () => {
      const invites = may('recruit');
      const full = guild.members.length >= guild.size;
      const { friends = [], invited } = guild;
      const name = h('input', { type: 'text', id: 'guild-invite-name', maxlength: '20', autocomplete: 'off', autocapitalize: 'none', enterkeyhint: 'send', placeholder: t('Imię postaci'), 'aria-label': t('Imię postaci do zaproszenia do gildii') });
      const send = h('button', { type: 'submit', class: 'button button--system chat-send', text: t('Zaproś') });
      const byName = (event) => {
        event.preventDefault();
        withButton(send, async () => {
          const value = name.value.trim();
          if (value) await act('/api/guild/invite', { name: value })();
        });
      };
      return [
        h('h2', { class: 'sheet-title', text: invites ? t('Zaproś do gildii') : words().invited }),
        invites && full && h('p', { class: 'muted', text: words().fullNote }),
        invites &&
          !full && [
            h('p', { class: 'muted', text: t('Poniżej możesz zaprosić kogoś z listy znajomych lub dodać kogokolwiek ręcznie spoza niej.') }),
            friends.length > 0 && h('ul', { class: 'friends-list' }, friends.map((one) => personRow(one, button(t('Zaproś'), act('/api/guild/invite', { name: one.name }), 'system')))),
            h('form', { class: 'chat-form', onSubmit: byName }, name, send),
          ],
        invited.length > 0 && [
          h('h3', { class: 'people-label', text: t('Wysłane zaproszenia ({count})', { count: formatNumber(invited.length) }) }),
          h('ul', { class: 'friends-list' }, invited.map((one) => personRow(one, invites && button(t('Cofnij'), act('/api/guild/cancel', { characterId: one.id }, t('Zaproszenie cofnięte.')))))),
        ],
      ];
    });
  }

  // --- A member's card --------------------------------------------------------

  function openCard(id) {
    const at = { period: 'week', square: null, lines: LATELY };
    let failure = null;
    const own = openWindow('people-sheet', () => {
      const one = guild.members.find((member) => member.id === id);
      // Gone from the guild meanwhile.
      return one ? cardOf(one, cards.get(id) ?? null) : h('p', { class: 'muted', text: words().noMember });
    });
    const again = (next) => {
      Object.assign(at, next);
      own.redraw();
    };
    const ask = () =>
      call('GET', `/api/guild/member?id=${id}`)
        .then((answer) => cards.set(id, answer))
        .catch((error) => (failure = error.message))
        .finally(() => own.redraw());
    ask();

    function cardOf(one, seen) {
      const texts = words();
      const rank = rankOf(guild, one);
      const did = seen?.[at.period] ?? null;
      // Whoever has a rank of the guild's own, or a deputy, only the leader removes.
      const removable = may('remove') && (guild.role === 'leader' || ['member', 'novice'].includes(rank.id));
      return [
        headOf(one, rank, seen?.member),
        h(
          'div',
          { class: 'people-fame' },
          h('p', {}, h('span', { class: 'people-fame-line' }, h('b', { text: did ? formatNumber(did.fame) : '…' }), ` ${texts.fameWord}`), h('span', { text: did ? held(filled(texts.place, { place: formatNumber(did.place), count: formatNumber(seen.count) })) : '\u00a0' })),
          switcher(
            Object.entries(texts.periods).map(([period, name]) => ({ id: period, name })),
            at.period,
            texts.periodsLabel,
            (period) => again({ period }),
          ),
        ),
        h(
          'div',
          { class: 'people-tiles', role: 'group', 'aria-label': texts.did[one.appearance] ?? texts.did.male },
          card().tiles.map((part) => square(part, did?.squares[part.id], at.square === part.id, () => again({ square: at.square === part.id ? null : part.id }))),
        ),
        h('div', { class: 'people-more' }, !seen ? h('p', { class: 'muted', text: failure ?? t('Wczytywanie…') }) : at.square ? squareMore(at, seen) : latelyOf(at, seen, () => again({ lines: at.lines + EARLIER }))),
        h(
          'div',
          { class: 'people-does' },
          !one.own && guild.role === 'leader' && button(texts.giveRank, () => openGiving(one, (answer) => given(own, ask, answer)), 'system'),
          !one.own && rank.id === 'novice' && may('recruit') && button(texts.promote, act('/api/guild/promote', { characterId: id })),
          button(texts.profile, () => openProfile(one.name)),
          !one.own && removable && button(texts.remove, () => removeOne(one, own)),
        ),
      ];
    }
  }

  // Another rank given: its card back, with the guild as it is now, which may have come with
  // the answer.
  async function given(own, ask, answer) {
    own.open();
    if (answer?.guild) show(answer);
    else await reload().catch((error) => toast(error.message));
    ask();
  }

  // Asked over its card, which stands there again where the answer is no.
  async function removeOne(one, own) {
    if (await confirmAction({ title: t('Usunąć z gildii?'), text: t('{name} opuści gildię.', { name: one.name }), confirmLabel: t('Usuń') })) await act('/api/guild/kick', { characterId: one.id })();
    else if (!gone) own.open();
  }

  reload().catch((error) => {
    if (!gone) fill(body, h('section', { class: 'card' }, h('p', { class: 'muted', text: error.message ?? t('Nie udało się wczytać gildii.') })));
  });
  checkGuildTodo({ now: true });
  return {
    unmount() {
      gone = true;
      body.remove();
    },
  };
}

// --- The parts of a card ----------------------------------------------------------

// Who it is: its portrait with its rank's seal, its rank, what it is, since when it is here
// and when it played last. `more`: what only the card's answer tells.
function headOf(one, rank, more) {
  const texts = words();
  const days = more && Math.floor((serverNow() - more.joinedAt) / DAY);
  const joined = more && (days < 1 ? texts.joinedToday : filled(texts.joined, { date: together(dayOf(more.joinedAt)), days: together(many(days, texts.dayForms)) }));
  const seen = one.online ? texts.now : one.lastSeen !== null && filled(texts.seen, { ago: together(agoOf(one)) });
  return h(
    'div',
    { class: 'people-who' },
    h('span', { class: 'people-frame' }, face(one), ranked(rank) && rankMark(rank, 40)),
    h(
      'div',
      { class: 'people-who-text' },
      h('h2', { class: `sheet-title${longName(one, 'people-title--long')}` }, framedName(h('span', { text: one.name }), one.nameColor)),
      h('p', { class: `people-rank${ranked(rank) ? '' : ' people-rank--plain'}` }, rank.name, rank.id === 'novice' && one.noviceUntilText && h('span', { class: 'people-rank-until', text: ` ${together(one.noviceUntilText)}` })),
      heroBadges(one.heroes, { size: 18, named: true }),
      h('p', { text: more ? held(filled(texts.level, { className: more.className, level: formatNumber(one.level) }).replace(/ (\S+)$/, '\u00a0$1')) : '\u00a0' }),
      h('p', { text: joined ? held(joined) : '\u00a0' }),
      seen && h('p', { class: 'people-seen' }, one.online && h('span', { class: 'friend-status friend-status--online' }), held(seen)),
    ),
  );
}

// The donations by the gold in them, or by most of another good where there is none.
const mostGiven = (goods) => goods.find(({ id }) => id === 'gold') ?? [...goods].sort((a, b) => b.count - a.count)[0] ?? null;

// A square: its picture, how much was done there, out of how much this week, and its name.
function square({ id, name, art: picture }, did, pressed, onClick) {
  const gift = id === 'gifts' && did ? mostGiven(did.goods) : null;
  const count = () => {
    if (!did) return '…';
    if (id === 'gifts') return formatShort(gift?.count ?? 0);
    if (id === 'chest') return did.put + did.took > 0 ? `+${formatNumber(did.put)} −${formatNumber(did.took)}` : '0';
    return did.most ? `${formatNumber(did.count)}/${formatNumber(did.most)}` : formatNumber(did.count);
  };
  return h(
    'button',
    { type: 'button', class: 'seat-pocket people-pocket', 'aria-pressed': String(pressed), 'aria-selected': String(pressed), 'data-tile': id, ...(did?.said && { 'aria-label': `${name}: ${did.said}` }), onClick },
    h('span', { class: 'people-pocket-art', 'aria-hidden': 'true' }, art(gift && gift.id !== 'gold' ? `resources/${gift.id}` : picture, 32)),
    h('span', { class: `people-pocket-count${count().length > 8 ? ' people-pocket-count--long' : ''}`, text: count() }),
    h('span', { class: 'seat-pocket-name', text: name }),
  );
}

// A day by the player's own clock, with its year once it is long past.
const dayOf = (ms) => (serverNow() - ms > 300 * DAY ? dateFormat : dayFormat).format(new Date(ms));
// „17:52” today, „wczoraj”, else the day.
const midnight = (date) => new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
function whenOf(ms) {
  const days = Math.round((midnight(new Date(serverNow())) - midnight(new Date(ms))) / DAY);
  return days < 1 ? timeFormat.format(new Date(ms)) : days === 1 ? t('wczoraj') : dayOf(ms);
}

// One of the last things it did, with its square's picture, or of the thing it moved.
function lineOf({ kind, at, text, name, color, base, good }) {
  const part = card().tiles.find(({ id }) => id === kind);
  return h(
    'li',
    { class: 'people-did' },
    h('span', { class: 'people-did-art', 'aria-hidden': 'true' }, good ? goodArt(good, 32) : ((base && itemSprite({ base })) ?? art(part?.art ?? LINE_ART[kind], 32))),
    h('p', {}, text, name && [' ', h('b', { style: color ? { color } : {}, text: name })]),
    h('time', { datetime: new Date(at).toISOString(), text: whenOf(at) }),
  );
}

const latelyOf = ({ lines: count }, { lines }, earlier) => [
  h('h3', { class: 'people-label' }, words().lately, lines.length > count && h('button', { type: 'button', class: 'people-earlier', text: words().earlier, onClick: earlier })),
  h('ul', { class: 'people-dids' }, lines.slice(0, count).map(lineOf)),
];

// A square tapped: the number in words, then the last things from there.
function squareMore({ period, square: id }, seen) {
  const texts = words();
  const part = card().tiles.find((one) => one.id === id);
  const did = seen[period].squares[id];
  const lines = seen.lines.filter(({ kind }) => kind === id);
  return [
    // `since` is a day's key („2026-11-02”).
    h('h3', { class: 'people-label' }, part.name, did.since && h('span', { text: filled(texts.since, { date: dayOf(Date.parse(`${did.since}T12:00:00Z`)) }) })),
    id !== 'gifts'
      ? h('p', { class: 'people-sum', text: held(did.said) })
      : did.goods.length === 0
        ? h('p', { class: 'people-sum', text: texts.noGifts })
        : h('ul', { class: 'people-dids' }, did.goods.map((one) => h('li', { class: 'people-did' }, h('span', { class: 'people-did-art', 'aria-hidden': 'true' }, art(one.id === 'gold' ? 'icons/gold' : `resources/${one.id}`, 32)), h('p', { text: one.name }), h('b', { class: 'people-given', text: formatNumber(one.count) })))),
    lines.length > 0 && h('ul', { class: 'people-dids' }, lines.slice(0, OF_SQUARE).map(lineOf)),
  ];
}
