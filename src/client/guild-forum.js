// The guild's Forum (#/gildia/forum), a part of the Sala Narad: a mock-up for the
// author's eye of a player's proposal he passed on (27.12.2026: „Proponuje dodać
// jakieś wewnętrzne forum w gildiach na wzór innych starych gier
// przeglądarkowych”). The guild's topics of three kinds, the announcements, the
// guides and the talks, the pinned ones first, and one topic with its answers
// (#/gildia/forum/2), drawn as the talks with the author are
// (screens/insight-talks.js), whose looks he accepted on 26.12.2026.
//
// It has no server part, and the game shows none of it: the part stands in the
// Sala Narad only where the content names it (guildBoard, places), which is in the
// pictures of tools/guild-forum-shots.cjs, on made-up topics. The buttons that
// would write something (an answer, a topic, a report, what a leader does with a
// topic) do nothing yet.

import { squareArt } from './art.js';
import { fill, h, icon } from './dom.js';
import { countOf } from './format.js';
import { t } from './i18n.js';
import { desktopLayout } from './layout-mode.js';
import { openProfile } from './profile.js';
import { withWays } from './screens/community.js';
import { chip, counted, faceOf, held, loading, meta, newDot, whenOf, writeSheet } from './screens/insight-talks.js';
import { call } from './state.js';
import { framedName, openSheet, pageHeading, wayRow, withButton } from './ui.js';

const LIST = '#/gildia/forum';
const topicHash = (id) => `${LIST}/${id}`;

// What a topic can be, in the order of the list's filters. Only the leader and the
// deputies write the announcements, as on the guild's board of them.
const KINDS = {
  notice: { icon: 'scroll', one: () => t('Ogłoszenie'), all: () => t('Ogłoszenia') },
  guide: { icon: 'book', one: () => t('Poradnik'), all: () => t('Poradniki') },
  talk: { icon: 'chat', one: () => t('Rozmowa'), all: () => t('Rozmowy') },
};
const ROLES = { leader: () => t('Lider'), deputy: () => t('Zastępca') };

const answersOf = (count) => countOf(count, 'odpowiedź', 'odpowiedzi', 'odpowiedzi');
const button = (label, kind = 'world') => h('button', { type: 'button', class: `button button--${kind}`, text: label });

// The way from an announcement on the guild's page to its topic, where it is
// answered (screens/guild.js), with a dot while an answer there is new.
export function wayToTopic({ id, answers, fresh }) {
  const way = wayRow(topicHash(id), answers > 0 ? t('{answers} na Forum', { answers: answersOf(answers) }) : t('Odpowiedz na Forum'));
  way.classList.add('guild-forum-way');
  way.prepend(icon('chat', { size: 18 }));
  if (fresh) way.firstElementChild.after(newDot());
  return way;
}

// A topic on the list, and beside an open one on a computer (`here`): a pinned one
// in gold, and what it is, where it is more than a talk. There is no room for who
// began it beside an open one on a laptop (styles.css, .guild-forum-by).
function topicTile(topic, here = false) {
  const line = meta(answersOf(topic.answers), whenOf(topic.at));
  line.prepend(h('span', { class: 'guild-forum-by', text: topic.name }));
  const chips = [topic.pinned && chip('pin', t('Przypięty')), topic.kind !== 'talk' && chip(KINDS[topic.kind].icon, KINDS[topic.kind].one(), 'closed'), topic.closed && chip('lock', t('Zamknięty'), 'closed')].filter(Boolean);
  return h(
    'li',
    {},
    h(
      'a',
      { class: ['card', 'insight-topic', topic.pinned && 'insight-topic--answered', here && 'insight-topic--here'].filter(Boolean).join(' '), href: topicHash(topic.id), 'aria-current': here ? 'page' : null },
      faceOf(topic),
      h('span', { class: 'insight-topic-text' }, h('strong', { text: held(topic.title) }), line, chips.length > 0 && h('span', { class: 'insight-chips' }, chips)),
      topic.fresh && newDot(),
    ),
  );
}

// --- The list ----------------------------------------------------------------

export function mountGuildForum(container) {
  const filters = h('div', { class: 'segmented guild-forum-kinds', role: 'group', 'aria-label': t('Rodzaj tematów') });
  const picture = h('span', { class: 'insight-corner-art ornate' }, h('span', { class: 'insight-desk', 'aria-hidden': 'true', vars: { '--desk': `url("${squareArt('community-guilds')}")` } }));
  const corner = h('div', { class: 'insight-corner' }, picture);
  const list = h('ul', { class: 'insight-topics' }, h('li', {}, loading()));
  const page = h('div', { class: 'insight guild-forum' }, h('div', { class: 'insight-talks' }, filters, corner, list));
  let gone = false;
  let shown = null;

  function drawFilters() {
    const names = [[null, t('Wszystkie')], ...Object.entries(KINDS).map(([id, kind]) => [id, kind.all()])];
    fill(
      filters,
      names.map(([id, name]) => h('button', { type: 'button', class: 'segmented-option', 'aria-pressed': String(id === shown), text: name, onClick: () => load(id) })),
    );
  }
  async function load(kind) {
    shown = kind;
    drawFilters();
    const { topics, me } = await call('GET', `/api/guild/forum${kind ? `?kind=${kind}` : ''}`);
    if (gone || kind !== shown) return;
    fill(corner, picture, h('button', { type: 'button', class: 'button button--system insight-add', onClick: () => newTopic(me) }, icon('plus', { size: 20 }), t('Nowy temat')));
    fill(list, topics.map((topic) => topicTile(topic)));
  }
  fill(container, page);
  load(null);
  return { unmount: () => (gone = true) };
}

// The window of a new topic: what it is, its title and its words. Who leads the
// guild has the announcements among its kinds.
function newTopic(me) {
  const kinds = h('div', { class: `segmented guild-forum-kind${me.leads ? ' segmented--three' : ''}`, role: 'group', 'aria-label': t('Rodzaj tematu') });
  const draw = (chosen) =>
    fill(
      kinds,
      ['talk', 'guide', ...(me.leads ? ['notice'] : [])].map((id) => h('button', { type: 'button', class: 'segmented-option', 'aria-pressed': String(id === chosen), text: KINDS[id].one(), onClick: () => draw(id) })),
    );
  draw('talk');
  writeSheet({ heading: t('Nowy temat'), label: t('Treść'), confirm: t('Dodaj temat'), me: { ...me, author: me.leads }, over: kinds, title: '', send: async () => {} });
}

// --- One topic ---------------------------------------------------------------

export function mountForumTopic(container, id) {
  const others = h('ul', { class: 'insight-topics insight-others' });
  const list = h('ol', { class: 'insight-post-list' });
  const foot = h('div', { class: 'insight-foot' });
  const page = h('div', { class: 'insight guild-forum' }, loading());
  let gone = false;
  fill(container, page);

  function postItem(post, topic, me) {
    const opens = post === topic.first;
    const name = h('button', { type: 'button', class: 'chat-name', 'aria-label': t('{name}: zobacz postać', { name: post.name }), onClick: (event) => withButton(event.currentTarget, () => openProfile(post.name)), text: post.name });
    // Someone else's post is reported, one's own changed or taken down; the leader
    // and the deputies have more to do with each.
    const tools =
      post.own || me.leads
        ? h('button', { type: 'button', class: 'quiet-button insight-more', 'aria-haspopup': 'dialog', 'aria-label': t('Co zrobić z tym wpisem'), onClick: () => postMenu(post, topic, me) }, icon('more', { size: 20 }))
        : h('button', { type: 'button', class: 'quiet-button guild-forum-report', text: t('Zgłoś') });
    return h(
      'li',
      { class: ['card', 'insight-post', opens && 'guild-forum-opening', opens && topic.pinned && 'insight-topic--answered'].filter(Boolean).join(' ') },
      faceOf(post),
      h(
        'div',
        { class: 'insight-post-body' },
        h('div', { class: 'insight-post-head' }, h('span', { class: 'insight-who' }, framedName(name, post.nameColor, post.name), post.role && h('span', { class: 'party-leader', text: ROLES[post.role]() }), h('span', { class: 'insight-when', text: whenOf(post.at) })), tools),
        h('p', { class: 'insight-said' }, withWays({ ...post, text: held(post.text) })),
      ),
    );
  }

  function writeIn(me) {
    const field = h('textarea', { id: 'forum-reply', rows: '1', autocomplete: 'off', placeholder: t('Twoja odpowiedź'), 'aria-label': t('Twoja odpowiedź'), maxlength: String(me.post) });
    return h('div', { class: 'chat-footer insight-write' }, h('form', { class: 'chat-form', onSubmit: (event) => event.preventDefault() }, h('div', { class: 'chat-form-row' }, h('span', { class: 'chat-field' }, field, counted(field, me)), h('button', { type: 'submit', class: 'button button--system chat-send', text: t('Wyślij') }))));
  }

  async function load() {
    const [{ topic, posts, me }, beside] = await Promise.all([call('GET', `/api/guild/forum/topic?id=${id}`), desktopLayout() ? call('GET', '/api/guild/forum') : { topics: [] }]);
    if (gone) return;
    fill(list, postItem(topic.first, topic, me), posts.map((post) => postItem(post, topic, me)));
    fill(others, beside.topics.map((one) => topicTile(one.id === id ? { ...one, fresh: false } : one, one.id === id)));
    fill(foot, topic.closed ? h('p', { class: 'muted insight-note', text: held(t('Ten temat jest zamknięty. Możesz go dalej czytać.')) }) : writeIn(me));
    fill(page, pageHeading(held(topic.title), KINDS[topic.kind].one(), { back: LIST }), h('div', { class: 'insight-thread' }, others, h('div', { class: 'insight-posts' }, list, foot)));
  }
  load();
  return { unmount: () => (gone = true) };
}

// What one may do with a post, in a sheet as a post of the talks has: with one's own
// or, for the leader and the deputies, with anyone's and with the whole topic.
function postMenu(post, topic, me) {
  const opens = post === topic.first;
  openSheet(
    h('h2', { class: 'sheet-title chat-sheet', text: opens ? held(topic.title) : post.name }),
    !opens && h('p', { class: 'sheet-text chat-sheet-text insight-said' }, withWays(post)),
    h(
      'div',
      { class: 'chat-sheet-actions' },
      opens && me.leads && [button(topic.pinned ? t('Odepnij') : t('Przypnij')), button(topic.closed ? t('Otwórz temat') : t('Zamknij temat'))],
      post.own ? button(t('Edytuj')) : button(t('Zgłoś')),
      button(opens ? t('Usuń temat') : t('Usuń'), 'danger'),
    ),
  );
}
