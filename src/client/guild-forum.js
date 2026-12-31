// The guild's Forum (#/gildia/forum), a part of the Sala Narad (src/server/
// guild-forum.js; DECISIONS.md, „Forum gildii”; a player's proposal the author passed
// on, 27.12.2026: „Proponuje dodać jakieś wewnętrzne forum w gildiach na wzór innych
// starych gier przeglądarkowych”), on the screens he accepted on 28.12.2026
// (3757-1…4): the topics of the guild, announcements, guides and talks, the pinned
// ones first, and one topic with its answers (#/gildia/forum/2), beside the others on
// a computer. What a topic and its posts are made of is in threads.js.
//
// What the reader may do comes with every answer (`me`): the leader and the deputies
// write the announcements, pin and close topics and take down anyone's, or, where a guild
// has ranks of its own, whoever's rank lets it (`leads`, `notices`), and one whose rank does
// not let it write reads alone (`writes`). Nothing here
// asks for news by itself: the list and a topic are drawn as they open and after one's
// own post, and the dots say what came since (chat-news.js).
//
// What is typed and not sent yet waits on this device (drafts), as a guide takes long
// to write and a phone drops a page it does not show.

import { squareArt } from './art.js';
import { channelRead, checkGuildTodo, forumLooked, guildTodoNews } from './chat-news.js';
import { $, fill, h, icon } from './dom.js';
import { countOf } from './format.js';
import { byRank } from './guild-may.js';
import { t } from './i18n.js';
import { desktopLayout } from './layout-mode.js';
import { call, state } from './state.js';
import { act, answerLine, chip, faceOf, goneName, held, loading, meta, moderationActs, moreButton, newDot, newsLine, postItem, postSheet, silence, strangerActs, whenOf, withRules, writeSheet, writerName } from './threads.js';
import { closeSheet, confirmAction, guildRank, pageHeading, toast, wayRow, withButton } from './ui.js';

const LIST = '#/gildia/forum';
const FORUM = '/api/guild/forum';
const topicHash = (id) => `${LIST}/${id}`;
// Two lines beside „Powrót” on a phone hold about as many signs.
const LONG_TITLE = 32;

// What a topic can be, in the order of the list's filters, and what the list says
// while there is none. Not everybody writes the announcements, as on the guild's board of
// them.
const KINDS = {
  notice: { icon: 'scroll', one: () => t('Ogłoszenie'), all: () => t('Ogłoszenia'), none: () => t('Nie ma jeszcze ogłoszeń.') },
  guide: { icon: 'book', one: () => t('Poradnik'), all: () => t('Poradniki'), none: () => t('Nie ma jeszcze poradników. Napisz pierwszy.') },
  talk: { icon: 'chat', one: () => t('Rozmowa'), all: () => t('Rozmowy'), none: () => t('Nie ma jeszcze rozmów. Zacznij pierwszą.') },
};
const ROLES = { leader: () => t('Lider'), deputy: () => t('Zastępca') };
/** The rank beside a writer's name: the guild's own too where it has them (4013), else the leader's or a deputy's. */
export const writersRank = ({ rank, role }) => guildRank(rank ?? ROLES[role]?.());
// Whether the reader may write an announcement, and whether it may write at all.
const announces = (me) => me.notices ?? me.leads;
const writes = (me) => me.writes ?? true;
const readsOnly = () => held(byRank('forum', ''));

// The chat's rules, which hold here too.
const rules = () => ({ lead: t('Na Forum obowiązują te same zasady co na czacie.'), path: '/api/chat/rules' });
const answersOf = (count) => countOf(count, 'odpowiedź', 'odpowiedzi', 'odpowiedzi');

// The way from an announcement on the guild's page to its topic, where it is
// answered until it is closed (screens/guild.js), with a dot while an answer there is
// new; and its address with its words alone, for a button (guild-notice.js).
export const topicWay = ({ id, answers, closed }) => ({ href: topicHash(id), text: answers > 0 ? t('{answers} na Forum', { answers: answersOf(answers) }) : closed ? t('Zobacz na Forum') : t('Odpowiedz na Forum') });
export function wayToTopic(topic) {
  const { href, text } = topicWay(topic);
  const way = wayRow(href, text);
  way.classList.add('guild-forum-way');
  way.prepend(icon('chat', { size: 18 }));
  if (topic.fresh) way.firstElementChild.after(newDot());
  return way;
}

// --- Drafts ------------------------------------------------------------------

// What the character typed and has not sent, the newest last: an answer under a topic
// (`topic-2`), a post being corrected (`post-5`) and the window of a new topic
// (`new`). A device that keeps nothing keeps it for this page.
const DRAFTS = 'insight-forum-drafts';
const DRAFTS_KEPT = 20;
let typedHere = {};
function drafts() {
  try {
    return JSON.parse(localStorage.getItem(DRAFTS)) ?? {};
  } catch {
    return typedHere;
  }
}
const nameOf = (what) => `${state.character.id}:${what}`;
const draftOf = (what) => drafts()[nameOf(what)] ?? null;
// `value`: null or nothing in it takes the draft away.
function keepDraft(what, value) {
  const { [nameOf(what)]: _before, ...others } = drafts();
  typedHere = Object.fromEntries([...Object.entries(others), ...(value ? [[nameOf(what), value]] : [])].slice(-DRAFTS_KEPT));
  try {
    localStorage.setItem(DRAFTS, JSON.stringify(typedHere));
  } catch {
    // Kept for this page only.
  }
}
// Words with nothing but spaces are no draft.
const typed = (written) => (Object.values(written).some((words) => words.trim()) ? written : null);

// --- The list ----------------------------------------------------------------

// A topic on the list, and beside an open one on a computer (`here`): a pinned one
// in gold, and what it is, where it is more than a talk. There is no room for who
// began it beside an open one on a laptop (styles.css, .guild-forum-by).
function topicTile(topic, here = false) {
  const line = meta(answersOf(topic.answers), whenOf(topic.at));
  line.prepend(h('span', { class: 'guild-forum-by', text: topic.name ?? goneName() }));
  const chips = [topic.pinned && chip('pin', t('Przypięty')), topic.kind !== 'talk' && chip(KINDS[topic.kind].icon, KINDS[topic.kind].one(), 'quiet'), topic.closed && chip('lock', t('Zamknięty'), 'quiet')].filter(Boolean);
  return h(
    'li',
    {},
    h(
      'a',
      { class: ['card', 'thread-topic', topic.pinned && 'thread-topic--gold', here && 'thread-topic--here'].filter(Boolean).join(' '), href: topicHash(topic.id), 'aria-current': here ? 'page' : null },
      faceOf(topic),
      h('span', { class: 'thread-topic-text' }, h('strong', { text: held(topic.title) }), line, chips.length > 0 && h('span', { class: 'thread-chips' }, chips)),
      topic.fresh && newDot(),
    ),
  );
}

// The list as it was left, for one who comes back from a topic, or whose page is drawn
// anew in its place: the same kind, the same pages unfolded, the same place on it. Come
// to from elsewhere, it begins again with all the topics.
const AGAIN_MS = 3000;
let left = null;
let fromTopic = false;
const listKey = () => `${state.character.id}:${state.character.guildTag}`;
const leftHere = () => (left?.key === listKey() && (fromTopic || Date.now() - left.at < AGAIN_MS) ? left : null);

// The pages read before under the first one read anew, without the topics that have
// moved up into it or are there no more.
function underFirst(first, known) {
  if (first.next === null || !known?.topics) return { topics: first.topics, next: first.next };
  const ids = new Set(first.topics.map((topic) => topic.id));
  const last = first.topics.at(-1).at;
  const older = known.topics.filter((topic) => !topic.pinned && !ids.has(topic.id) && topic.at < last);
  return { topics: [...first.topics, ...older], next: older.length > 0 ? known.next : first.next };
}

export function mountGuildForum(container) {
  const filters = h('div', { class: 'segmented guild-forum-kinds', role: 'group', 'aria-label': t('Rodzaj tematów') });
  const picture = h('span', { class: 'thread-corner-art ornate' }, h('span', { class: 'thread-picture', 'aria-hidden': 'true', vars: { '--picture': `url("${squareArt('community-guilds')}")` } }));
  const corner = h('div', { class: 'thread-corner' }, picture);
  const list = h('ul', { class: 'thread-topics' });
  const after = h('div', { class: 'thread-after' });
  let gone = false;
  const before = leftHere();
  fromTopic = false;
  // `topics`: null until the first answer; `next`: where the next page starts.
  let view = before?.view ?? { kind: null, topics: null, next: null, me: null };

  const add = () => h('button', { type: 'button', class: 'button button--system thread-add', onClick: () => newTopic(view.me, view.kind) }, icon('plus', { size: 20 }), t('Nowy temat'));
  const nothing = () => (view.kind ? KINDS[view.kind].none() : t('Na Forum nie ma jeszcze tematów. Załóż pierwszy.'));
  function draw() {
    const names = [[null, t('Wszystkie')], ...Object.entries(KINDS).map(([id, kind]) => [id, kind.all()])];
    fill(
      filters,
      names.map(([id, name]) => h('button', { type: 'button', class: 'segmented-option', 'aria-pressed': String(id === view.kind), text: name, onClick: () => id !== view.kind && choose(id) })),
    );
    fill(corner, picture, view.me && (writes(view.me) || announces(view.me)) && add());
    fill(list, !view.topics ? h('li', {}, loading()) : view.topics.length > 0 ? view.topics.map((topic) => topicTile(topic)) : h('li', {}, h('p', { class: 'muted', text: held(nothing()) })));
    fill(after, view.next !== null && act(t('Pokaż starsze'), () => load(view.next)), view.me && !writes(view.me) && h('p', { class: 'muted thread-note', text: readsOnly() }));
  }
  function choose(kind) {
    view = { ...view, kind, topics: null, next: null };
    draw();
    return open();
  }

  // The first page, over what is known of the list, or the next one under it.
  async function load(from = null) {
    const { kind } = view;
    const asked = [kind && `kind=${kind}`, from !== null && `before=${from}`].filter(Boolean).join('&');
    const answer = await call('GET', `${FORUM}${asked && `?${asked}`}`);
    if (gone || kind !== view.kind) return;
    if (from === null) {
      view = { ...view, ...underFirst(answer, view), me: answer.me };
      if (!kind) forumLooked();
    } else {
      const known = new Set(view.topics.map((topic) => topic.id));
      view = { ...view, topics: [...view.topics, ...answer.topics.filter((topic) => !known.has(topic.id))], next: answer.next };
    }
    draw();
  }
  // What went wrong stands in place of the list, or is told over one shown already.
  const open = () =>
    load().catch((error) => {
      if (gone) return;
      if (view.topics) toast(error.message);
      else fill(list, h('li', {}, h('p', { class: 'muted', role: 'status', text: held(error.message) })));
    });

  fill(container, h('div', { class: 'thread-page guild-forum' }, h('div', { class: 'thread-board' }, filters, corner, list, after)));
  draw();
  if (before) window.scrollTo(0, before.scroll);
  open();
  return {
    unmount() {
      gone = true;
      left = { key: listKey(), at: Date.now(), scroll: window.scrollY, view };
    },
  };
}

// The window of a new topic: what it is, its title and its words. Who writes them
// has the announcements among its kinds. It begins with the kind of the list shown, or
// with what was typed there before.
function newTopic(me, listed) {
  const kinds = [...(writes(me) ? ['talk', 'guide'] : []), ...(announces(me) ? ['notice'] : [])];
  return withRules(me, rules(), () => {
    const kept = draftOf('new');
    let written = { title: kept?.title ?? '', text: kept?.text ?? '' };
    let kind = [kept?.kind, listed, ...kinds].find((one) => kinds.includes(one));
    const keep = () => keepDraft('new', typed(written) && { ...written, kind });
    const picker = h('div', { class: `segmented guild-forum-kind${kinds.length === 3 ? ' segmented--three' : ''}`, role: 'group', 'aria-label': t('Rodzaj tematu') });
    const draw = () =>
      fill(
        picker,
        kinds.map((id) =>
          h('button', {
            type: 'button',
            class: 'segmented-option',
            'aria-pressed': String(id === kind),
            text: KINDS[id].one(),
            onClick: () => {
              kind = id;
              keep();
              draw();
            },
          }),
        ),
      );
    draw();
    writeSheet({
      heading: t('Nowy temat'),
      label: t('Treść'),
      confirm: t('Dodaj temat'),
      me,
      over: picker,
      ...written,
      typed(now) {
        written = now;
        keep();
      },
      async send(now) {
        const { id } = await call('POST', `${FORUM}/topics`, { kind, ...now });
        keepDraft('new', null);
        location.hash = topicHash(id);
      },
    });
  });
}

// --- One topic ---------------------------------------------------------------

export function mountForumTopic(container, asked) {
  const others = h('ul', { class: 'thread-topics thread-others' });
  const list = h('ol', { class: 'thread-post-list' });
  const foot = h('div', { class: 'thread-foot' });
  const thread = h('div', { class: 'thread' }, others, h('div', { class: 'thread-posts' }, list, foot));
  const page = h('div', { class: 'thread-page guild-forum' });
  let id = asked;
  let gone = false;
  let topic = null;
  let me = null;
  let first = null;
  let posts = [];
  // Where the answers before those begin, or null.
  let earlier = null;
  // The newest post read before this visit, under which the new ones begin.
  let seen = null;
  // The list beside it on a computer.
  let listed = null;
  let head = pageHeading(t('Forum'), null, { back: LIST });
  const postsOf = (query = '') => call('GET', `${FORUM}/topic?id=${id}${query}`);

  // --- Its posts

  const opens = (post) => post.id === first.id;
  function shown(post) {
    // Someone else's post is reported, one's own changed or taken down; who keeps
    // order has more to do with each, and with the topic also once its opening
    // post is gone, and so have the chat's moderators.
    const more = post.own || me.leads || me.moderates;
    const topicOnly = post.gone && opens(post) && me.leads;
    const tools = post.gone
      ? topicOnly && moreButton(t('Co zrobić z tym tematem'), () => postSheet(held(topic.title), null, topicActs(), removeAct(post)))
      : more
        ? moreButton(t('Co zrobić z tym wpisem'), () => postMenu(post))
        : h('button', { type: 'button', class: 'quiet-button guild-forum-report', 'aria-haspopup': 'dialog', text: t('Zgłoś'), onClick: () => postMenu(post) });
    const look = !post.gone && opens(post) ? `guild-forum-opening${topic.pinned ? ' thread-topic--gold' : ''}` : '';
    return postItem(post, { who: !post.gone && [writerName(post), writersRank(post)], tools, look });
  }

  function drawPosts() {
    const news = seen === null ? -1 : posts.findIndex((post) => post.id > seen && !post.own);
    fill(list, shown(first), earlier && h('li', {}, act(t('Pokaż wcześniejsze odpowiedzi'), showEarlier)), posts.map((post, index) => [index === news && newsLine(), shown(post)]));
  }

  async function showEarlier() {
    const answer = await postsOf(`&before=${earlier}`);
    if (gone) return;
    posts = [...answer.posts, ...posts];
    earlier = answer.earlier;
    drawPosts();
  }

  // --- What can be done with a post

  // The sheet of a post, as of a message of the chat: someone else's to report or to
  // hide its writer, one's own to change; who keeps order takes down
  // anyone's and pins or closes the topic, and a moderator of the chat has its decisions.
  function postMenu(post) {
    const moderates = !post.own && (me.moderates === 'admin' || (me.moderates === 'moderator' && !post.staff));
    const its = opens(post);
    postSheet(
      its ? held(topic.title) : post.name,
      its ? null : post,
      its && me.leads && topicActs(),
      post.own ? canCorrect(post) && act(t('Edytuj'), () => correct(post)) : strangerActs(post, { report: '/api/chat/report', hide: '/api/chat/block', body: { messageId: post.id }, hidden: load, quiet: me.leads }),
      (post.own || me.leads) && removeAct(post),
      moderates && moderationActs(post, { path: '/api/chat/moderate', opens: its, removed: () => removed(post, its) }),
    );
  }
  // An announcement is its writer's to change while it may write them.
  const canCorrect = (post) => !me.mutedUntil && (topic.kind === 'notice' && opens(post) ? announces(me) : writes(me));
  const removeAct = (post) => act(opens(post) && wholeTopic() ? t('Usuń temat') : t('Usuń'), () => remove(post), 'danger');
  const answered = () => earlier || posts.some((post) => !post.gone);
  // Whether the opening post takes its topic along: always by the hand of who keeps
  // order, and an announcement; one's own guide or talk only while nobody has
  // answered.
  const wholeTopic = () => me.leads || topic.kind === 'notice' || !answered();

  function topicActs() {
    const change = (path, value, words) => async () => {
      const { pinned = Boolean(topic.pinned), closed = Boolean(topic.closed) } = await call('POST', `${FORUM}/topics/${path}`, { topic: id, ...value });
      Object.assign(topic, { pinned, closed });
      closeSheet();
      toast(words);
      drawPosts();
      drawFoot();
      showOthers(true);
    };
    return [
      act(topic.pinned ? t('Odepnij') : t('Przypnij'), change('pin', { pinned: !topic.pinned }, topic.pinned ? t('Temat odpięty.') : t('Temat przypięty: stoi teraz na górze listy.'))),
      act(topic.closed ? t('Otwórz temat') : t('Zamknij temat'), change('close', { closed: !topic.closed }, topic.closed ? t('Temat otwarty.') : t('Temat zamknięty: nikt już w nim nie odpowie.'))),
    ];
  }

  function correct(post) {
    const draft = `post-${post.id}`;
    const kept = draftOf(draft);
    writeSheet({
      heading: opens(post) ? t('Edytuj temat') : t('Edytuj wpis'),
      label: t('Treść'),
      confirm: t('Zapisz'),
      me,
      title: opens(post) && topic.titled ? (kept?.title ?? topic.title) : null,
      text: kept?.text ?? post.text,
      typed: (written) => keepDraft(draft, typed(written)),
      cancelled: () => keepDraft(draft, null),
      async send(written) {
        const { title, ...after } = await call('POST', `${FORUM}/posts/edit`, { post: post.id, ...written });
        keepDraft(draft, null);
        Object.assign(post, after);
        if (title) {
          topic.title = title;
          drawHeading();
          showOthers(true);
        }
        drawPosts();
      },
    });
  }

  async function remove(post) {
    const whole = opens(post) && wholeTopic();
    const sure = await confirmAction({
      title: whole ? t('Usunąć temat?') : t('Usunąć wpis?'),
      text: held(
        whole
          ? answered()
            ? t('Temat zniknie u wszystkich razem z odpowiedziami. Tego nie da się cofnąć.')
            : t('Temat zniknie u wszystkich. Tego nie da się cofnąć.')
          : opens(post)
            ? t('Twój wpis zniknie, a tytuł i odpowiedzi zostaną. Tego nie da się cofnąć.')
            : t('Wpis zniknie u wszystkich. Tego nie da się cofnąć.'),
      ),
      confirmLabel: t('Usuń'),
      danger: true,
    });
    if (!sure) return;
    const { topicGone } = whole && me.leads ? await call('POST', `${FORUM}/topics/delete`, { topic: id }) : await call('POST', `${FORUM}/posts/delete`, { post: post.id });
    toast(topicGone ? t('Temat usunięty.') : t('Wpis usunięty.'));
    removed(post, topicGone);
  }

  // A post is gone: its line stays, or the whole topic went with it.
  function removed(post, topicGone) {
    if (topicGone) {
      location.hash = LIST;
      return;
    }
    const line = { id: post.id, gone: 'removed' };
    if (opens(post)) first = line;
    else posts = posts.map((one) => (one.id === post.id ? line : one));
    drawPosts();
  }

  // --- The line to write in

  // Made with the first topic one may answer in, and kept.
  let line = null;
  const answeringLine = () =>
    answerLine({ id: 'thread-reply', me, typed: (text) => keepDraft(`topic-${id}`, typed({ text })), send: (button) => withRules(me, rules(), () => withButton(button, answer)) });

  function drawFoot() {
    const note = (words) => fill(foot, h('p', { class: 'muted thread-note', text: held(words) }));
    if (topic.closed) return note(me.leads ? t('Ten temat jest zamknięty. Żeby ktoś mógł odpowiedzieć, otwórz go znowu.') : t('Ten temat jest zamknięty. Możesz go dalej czytać.'));
    if (me.mutedUntil) return note(silence(me));
    if (!writes(me)) return note(readsOnly());
    line ??= answeringLine();
    if (!line.element.isConnected) fill(foot, line.element);
    return line.write(draftOf(`topic-${id}`)?.text ?? '');
  }

  async function answer() {
    const last = posts.at(-1)?.id ?? first.id;
    let sent;
    try {
      sent = await call('POST', `${FORUM}/posts`, { topic: id, text: line.field.value, after: last });
    } catch (error) {
      // Closed, or taken down, since it was opened.
      if (error.status === 409 || error.status === 404) await open();
      throw error;
    }
    line.write('');
    const known = new Set(posts.map((post) => post.id));
    // More was written meanwhile than comes at once: the newest of it, with the way to
    // what is before.
    if (sent.earlier) [posts, earlier] = [sent.posts, sent.earlier];
    else posts = [...posts, ...sent.posts.filter((post) => !known.has(post.id))];
    drawPosts();
    list.lastElementChild?.scrollIntoView({ block: 'center' });
  }

  // --- The page

  // A title of many words in smaller letters, so that it leaves room for the posts.
  function drawHeading() {
    const next = pageHeading(held(topic.title), KINDS[topic.kind].one(), { back: LIST });
    next.classList.toggle('guild-forum-long', topic.title.length > LONG_TITLE);
    head.replaceWith(next);
    head = next;
  }

  async function load() {
    const opened = id;
    const answer = await postsOf();
    if (gone || opened !== id) return;
    ({ topic, me, first, posts, earlier, seen } = answer);
    // Read now, on the list to come back to as well.
    if (left?.view.topics) left.view = { ...left.view, topics: left.view.topics.map((one) => (one.id === id ? { ...one, fresh: false } : one)) };
    // An announcement is read on the guild's page too, and the tabs' dots go out.
    if (topic.kind === 'notice') channelRead('notice', first.id);
    if (guildTodoNews('forum')) checkGuildTodo({ now: true });
    if (!page.contains(thread)) fill(page, head, thread);
    drawHeading();
    drawPosts();
    drawFoot();
    showOthers();
    // Down to the new answers, where those read before fill the screen.
    const news = $('.thread-new', list);
    if (news && news.getBoundingClientRect().top > window.innerHeight * 0.7) window.scrollTo({ top: window.scrollY + news.getBoundingClientRect().top - ($('#topbar')?.getBoundingClientRect().bottom ?? 0) - 12 });
  }

  // The list beside the topic, asked for once, and again (`anew`) after a topic there
  // has changed by one's own hand.
  function showOthers(anew = false) {
    if (!desktopLayout()) return;
    const draw = () => fill(others, listed.map((one) => topicTile(one.id === id ? { ...one, fresh: false } : one, one.id === id)));
    if (listed && !anew) {
      listed = listed.map((one) => (one.id === id ? { ...one, fresh: false } : one));
      draw();
      return;
    }
    call('GET', FORUM)
      .then((answer) => {
        if (gone) return;
        listed = answer.topics;
        forumLooked();
        draw();
      })
      .catch(() => {});
  }

  const open = () =>
    load().catch((error) => {
      if (gone) return;
      const outside = error.code === 'no_guild' || error.code === 'not_found';
      fill(page, pageHeading(t('Forum'), null, { back: outside ? '#/gildia' : LIST }), h('p', { class: 'muted', role: 'status', text: held(error.message) }));
    });
  fill(page, head, loading());
  fill(container, page);
  open();
  return {
    // Another topic, from the list beside this one.
    follow(params) {
      if (params.tab !== 'forum' || !params.id) return false;
      id = Number(params.id);
      open();
      return true;
    },
    unmount() {
      gone = true;
      fromTopic = location.hash === LIST;
    },
  };
}
