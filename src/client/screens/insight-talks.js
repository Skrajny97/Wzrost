// The talks with the author and the votes of „Autorski Wgląd” (src/server/
// insight-talks.js, insight-votes.js), on the screens D, E and F the author
// accepted on 26.12.2026: the topics in three tabs (Pomysły, Zapowiedzi,
// Głosowania; #/wglad, #/wglad/zapowiedzi, #/wglad/glosowania), one topic with
// the author's posts in a gold frame (#/wglad/temat/12) and one vote
// (#/wglad/glosowanie/3).
//
// What the reader may do comes with every answer (`me`): one whose
// subscription is over reads and writes nothing, and the author, from the same
// screens, writes announcements, makes votes (insight-vote-form.js) and closes a
// topic. A post goes by the chat's rules, which are accepted before the first
// one; its reports, hidden players, silences and moderation are the chat's.
// Neither list asks for news by itself: they are drawn as they open and after
// one's own post, and the dots say what came since (../insight-news.js). What a
// topic and its posts are made of, the guild's Forum has too (../threads.js).

import { squareArt } from '../art.js';
import { $, fill, h, icon } from '../dom.js';
import { countOf, dayFormat } from '../format.js';
import { t } from '../i18n.js';
import { insightLooked } from '../insight-news.js';
import { fromPhone, phonePictures, pictureSrc } from '../insight-pictures.js';
import { desktopLayout } from '../layout-mode.js';
import { sharp } from '../sharp.js';
import { call } from '../state.js';
import { act, answerLine, chip, faceOf, goneName, held, loading, meta, moderationActs, moreButton, newDot, newsLine, postItem, postSheet, silence, strangerActs, together, whenOf, withRules, writeSheet, writerName } from '../threads.js';
import { closeSheet, confirmAction, pageHeading, toast, withButton } from '../ui.js';
import { phonePicker } from './insight-picture-form.js';
import { openVoteForm, voteTools } from './insight-vote-form.js';

// The subscription's own page (screens/insight-pass.js), which leads here.
const HOME = '#/sklep/wglad';
const TALKS = '#/wglad';
const LISTS = { ideas: TALKS, news: `${TALKS}/zapowiedzi`, votes: `${TALKS}/glosowania` };
const topicHash = (id) => `${TALKS}/temat/${id}`;
const voteHash = (id) => `${TALKS}/glosowanie/${id}`;
// The choices of a vote are A, B, C…
const letter = (index) => String.fromCharCode(65 + index);

export function mountInsightTalks(container, { params }) {
  const page = h('div', { class: 'insight thread-page' });
  fill(container, page);
  if (params.page === 'temat' && params.id) return topicPage(page, Number(params.id));
  if (params.page === 'glosowanie' && params.id) return votePage(page, Number(params.id));
  if (params.page?.startsWith('glosowani')) return votesPage(page);
  return topicsPage(page, params.page === 'zapowiedzi' ? 'news' : 'ideas');
}

// --- Days and faces ----------------------------------------------------------

// The last day of a vote, which ends at the midnight after it, Polish time.
const lastDay = (endsAt) => together(dayFormat.format(new Date(endsAt - 1)));

// The author's face: the quill of the game's own picture (art/squares/
// hermit-scroll.png) in a gold frame, never a likeness.
const quill = () => h('span', { class: 'select-portrait thread-face insight-face--author', 'aria-hidden': 'true' }, sharp(h('img', { class: 'sprite', src: squareArt('hermit-scroll'), alt: '', width: 126, height: 126 })));
const face = (one) => (one.author ? quill() : faceOf(one));
const nameOf = (one) => (one.author ? t('Autor gry') : (one.name ?? goneName()));

// Under what one whose subscription is over may only read.
const renew = () => h('a', { class: 'button button--system button--small insight-way-in', href: HOME, text: t('Przedłuż') });

// Nothing to show: to one who never had the subscription the way to it, else
// what went wrong.
function failed(page, error, back) {
  const stranger = error.code === 'no_insight' || error.code === 'not_found';
  fill(
    page,
    pageHeading(held(t('Rozmowy z autorem')), null, { back: stranger ? '#/sklep' : back }),
    h('p', { class: 'muted', role: 'status', text: held(error.message) }),
    error.code === 'no_insight' && h('a', { class: 'button button--system insight-way-in', href: HOME, text: t('Zobacz Autorski Wgląd') }),
  );
}

// --- The three lists ---------------------------------------------------------

// What each list is, on the card over it, in the look of the subscription's own page
// (screens/insight-pass.js): its picture, what it is for, and what stands in place of
// the list while it is empty (the author, 28.12.2026, of the bare tabs and the button:
// „taka brzydka tabela”).
const ABOUT = {
  ideas: { name: () => t('Pomysły'), title: () => t('Rozmowy z autorem'), icon: 'quill', art: 'hermit-scroll', line: () => t('Piszesz wprost do autora gry. Pomysły stąd czyta w pierwszej kolejności.') },
  news: { name: () => t('Zapowiedzi'), title: () => t('Rozmowy z autorem'), icon: 'scroll', art: 'market-mine', line: () => t('Autor opowiada tu, co powstaje w grze i co wejdzie następne.') },
  votes: { name: () => t('Głosowania'), title: () => t('Głosowania'), icon: 'ballot', art: 'board-orders', line: () => t('Zanim powstanie nowy moduł, wybierasz z innymi wspierającymi, jaki ma być.') },
};

// The frame of a list: the card of what it is with the tabs, each with a dot while
// something in it is new, the button of what may be added there, the list and what
// stands under it. `show(waits, add, rows, ...more)` fills it.
function listFrame(page, here) {
  const about = ABOUT[here];
  const tabs = h('nav', { class: 'insight-tabs', 'aria-label': t('Rozmowy z autorem') });
  const corner = h('div', { class: 'thread-corner' });
  const list = h('ul', { class: 'thread-topics' }, h('li', {}, loading()));
  const after = h('div', { class: 'thread-after' });
  const drawTabs = (waits = {}) =>
    fill(
      tabs,
      Object.entries(LISTS).map(([id, href]) => h('a', { class: 'chat-tab insight-tab', href, 'aria-current': id === here ? 'page' : null }, icon(ABOUT[id].icon, { size: 17 }), h('span', { text: ABOUT[id].name() }), waits[id] && newDot())),
    );
  drawTabs();
  const card = h(
    'section',
    { class: 'card ornate insight-gold insight-top' },
    h(
      'div',
      { class: `insight-hero insight-hero--${here}` },
      h('span', { class: 'insight-desk', 'aria-hidden': 'true', vars: { '--desk': `url("${squareArt(about.art)}")` } }),
      h('div', { class: 'insight-hero-words' }, h('p', { class: 'insight-lead', text: held(about.line()) })),
    ),
    tabs,
  );
  fill(page, pageHeading(held(about.title()), null, { back: HOME }), h('div', { class: 'thread-board insight-board' }, card, corner, list, after));
  return {
    show(waits, add, rows, ...more) {
      drawTabs(waits);
      fill(corner, add && h('button', { type: 'button', class: 'button button--system thread-add', onClick: add.run }, icon('plus', { size: 20 }), add.name));
      fill(list, rows);
      fill(after, more);
    },
  };
}

// In place of a list with nothing in it yet: what it waits for.
const nothing = (here, title, words) =>
  h('li', {}, h('div', { class: 'card insight-none' }, h('span', { class: 'insight-mark', 'aria-hidden': 'true' }, icon(ABOUT[here].icon, { size: 22 })), h('div', {}, h('strong', { text: held(title) }), h('p', { class: 'muted', text: held(words) }))));

// A topic on the list, and beside an open one on a computer (`here`).
const topicTile = (topic, section, here = false) =>
  h(
    'li',
    {},
    h(
      'a',
      { class: ['card', 'thread-topic', topic.answered && 'thread-topic--gold', here && 'thread-topic--here'].filter(Boolean).join(' '), href: topicHash(topic.id), 'aria-current': here ? 'page' : null },
      face(topic),
      h(
        'span',
        { class: 'thread-topic-text' },
        h('strong', { text: held(topic.title) }),
        meta(nameOf(topic), section === 'ideas' && countOf(topic.answers, 'odpowiedź', 'odpowiedzi', 'odpowiedzi'), whenOf(topic.at)),
        (topic.answered || topic.closed) && h('span', { class: 'thread-chips' }, topic.answered && chip('quill', t('Autor odpisał')), topic.closed && chip('lock', t('Zamknięty'), 'quiet')),
      ),
      topic.fresh && newDot(),
    ),
  );

function topicsPage(page, section) {
  const frame = listFrame(page, section);
  let gone = false;
  let topics = [];
  const words = {
    ideas: { add: t('Nowy temat'), none: [t('Nie ma jeszcze tematów'), t('Zacznij od swojego pomysłu.')] },
    news: { add: t('Nowa zapowiedź'), none: [t('Nie ma jeszcze zapowiedzi'), t('Gdy autor coś zapowie, zobaczysz to tutaj.')] },
  }[section];

  // The first page, or the next one under it.
  async function load(before = null) {
    const answer = await call('GET', `/api/insight/talks?section=${section}${before ? `&before=${before}` : ''}`);
    if (gone) return;
    const known = new Set(topics.map((topic) => topic.id));
    topics = before ? [...topics, ...answer.topics.filter((topic) => !known.has(topic.id))] : answer.topics;
    if (!before) insightLooked(section);
    const me = { ...answer.me, links: answer.me.author };
    frame.show(
      answer.waits,
      answer.me.opens && { name: words.add, run: () => newTopic(section, me) },
      topics.length > 0 ? topics.map((topic) => topicTile(topic, section)) : nothing(section, ...words.none),
      answer.next && act(t('Pokaż starsze'), () => load(answer.next)),
    );
  }
  load().catch((error) => !gone && failed(page, error, HOME));
  return { unmount: () => (gone = true) };
}

// The chat's rules, which hold here too.
const rules = () => ({ lead: t('W rozmowach z autorem obowiązują te same zasady co na czacie.'), path: '/api/insight/rules' });

// What the author may put under his post besides its words, in its window (threads.js): the
// pictures from his phone.
function underPost(me, start) {
  if (!me.author) return null;
  const picker = phonePicker({ most: me.pictures, start });
  return { element: picker.element, written: () => ({ pictures: picker.value() }) };
}

const newTopic = (section, me) =>
  withRules(me, rules(), () =>
    writeSheet({
      heading: section === 'news' ? t('Nowa zapowiedź') : t('Nowy temat'),
      label: section === 'news' ? t('Treść') : t('Twój pomysł'),
      confirm: section === 'news' ? t('Opublikuj') : t('Dodaj temat'),
      me,
      title: '',
      under: underPost(me),
      send: async (written) => {
        const { id } = await call('POST', '/api/insight/topics', { section, ...written });
        location.hash = topicHash(id);
      },
    }),
  );

// --- One topic ---------------------------------------------------------------

// What was typed under each topic and not sent yet, for its next visit.
const drafts = new Map();

// Its posts, the author's in gold, and the line to write in; on a computer the
// other topics of its list stand beside it, and stay as another is opened.
function topicPage(page, id) {
  const others = h('ul', { class: 'thread-topics thread-others' });
  const list = h('ol', { class: 'thread-post-list' });
  const foot = h('div', { class: 'thread-foot' });
  const thread = h('div', { class: 'thread' }, others, h('div', { class: 'thread-posts' }, list, foot));
  let gone = false;
  let topic = null;
  let me = null;
  let first = null;
  let posts = [];
  let earlier = false;
  // The newest post read before this visit, under which the new ones begin.
  let seen = null;
  let listed = null;

  const heading = (title, section) => pageHeading(held(title), null, { back: LISTS[section] });
  const postsOf = (query = '') => call('GET', `/api/insight/topic?id=${id}${query}`);

  // --- Its posts

  const opens = (post) => post.id === first?.id;
  const tools = (post) => (!post.author || post.own) && moreButton(post.own ? `${t('Popraw')}, ${t('Usuń')}` : `${t('Zgłoś')}, ${t('Ukryj tę osobę')}`, () => postMenu(post));
  const shown = (post) => {
    if (post.gone) return postItem(post);
    const who = post.author ? h('strong', { class: 'insight-author' }, icon('quill', { size: 18 }), t('Autor gry')) : [writerName(post), post.role && h('span', { class: `chat-role chat-role--${post.role}`, text: `(${post.role})` })];
    return postItem(post, { who, tools: tools(post), face: face(post), look: post.author ? 'insight-gold insight-post--author' : '', path: '/api/insight/posts/translate', under: phonePictures(post.pictures) });
  };

  function drawPosts() {
    const news = seen === null ? -1 : posts.findIndex((post) => post.id > seen && !post.own);
    fill(
      list,
      shown(first),
      earlier && h('li', {}, act(t('Pokaż wcześniejsze odpowiedzi'), showEarlier)),
      posts.map((post, index) => [index === news && newsLine(), shown(post)]),
    );
  }

  async function showEarlier() {
    const answer = await postsOf(`&before=${posts[0].id}`);
    if (gone) return;
    posts = [...answer.posts, ...posts];
    earlier = answer.earlier;
    drawPosts();
  }

  // --- What can be done with a post

  // The sheet of a post, as of a message of the chat: someone else's to report
  // or to hide its writer, one's own to correct for a while or take down; the
  // moderation's decisions, and the author's on the whole topic.
  function postMenu(post) {
    const moderates = !post.own && (me.moderates === 'admin' || (me.moderates === 'moderator' && !post.role));
    postSheet(
      nameOf(post),
      post,
      !post.own && strangerActs(post, { report: '/api/insight/posts/report', hide: '/api/insight/posts/hide', body: { post: post.id }, hidden: load }),
      post.own && post.editable && me.writes && act(t('Popraw'), () => correct(post)),
      post.own && act(t('Usuń'), () => remove(post), 'danger'),
      me.author && opens(post) && act(topic.closed ? t('Otwórz temat') : t('Zamknij temat'), close),
      moderates && moderationActs(post, { path: '/api/insight/posts/moderate', opens: opens(post), removed: () => removed(post, opens(post)) }),
    );
  }

  const correct = (post) =>
    writeSheet({
      heading: t('Popraw wpis'),
      label: t('Treść'),
      confirm: t('Zapisz'),
      me,
      title: opens(post) ? topic.title : null,
      text: post.text,
      under: underPost(me, post.pictures),
      send: async (written) => {
        const { title, ...after } = await call('POST', '/api/insight/posts/edit', { post: post.id, ...written });
        Object.assign(post, after);
        if (title) {
          topic.title = title;
          drawHeading();
        }
        drawPosts();
      },
    });

  async function remove(post) {
    const whole = opens(post) && posts.length === 0 && !earlier;
    const sure = await confirmAction({
      title: whole ? t('Usunąć temat?') : t('Usunąć wpis?'),
      text: whole ? t('Temat zniknie u wszystkich. Tego nie da się cofnąć.') : opens(post) ? held(t('Twój wpis zniknie, a tytuł i odpowiedzi zostaną. Tego nie da się cofnąć.')) : t('Wpis zniknie u wszystkich. Tego nie da się cofnąć.'),
      confirmLabel: t('Usuń'),
      danger: true,
    });
    if (!sure) return;
    const { topicGone } = await call('POST', '/api/insight/posts/delete', { post: post.id });
    toast(topicGone ? t('Temat usunięty.') : t('Wpis usunięty.'));
    await removed(post, topicGone);
  }

  // A post is gone: its line stays, or the whole topic went with it.
  async function removed(post, topicGone) {
    if (topicGone) {
      location.hash = LISTS[topic.section];
      return;
    }
    if (opens(post)) first = { id: post.id, gone: 'removed' };
    else posts = posts.map((one) => (one.id === post.id ? { id: one.id, gone: 'removed' } : one));
    drawPosts();
  }

  async function close() {
    const { closed } = await call('POST', '/api/insight/topics/close', { topic: id, closed: !topic.closed });
    topic.closed = closed;
    closeSheet();
    toast(closed ? t('Temat zamknięty: odpowiadasz w nim już tylko Ty.') : t('Temat otwarty.'));
    drawFoot();
  }

  // --- The line to write in

  // Made with the first topic one may answer in, and kept.
  let line = null;
  // The pictures the author puts under his answer, over its line.
  let photos = null;
  const answeringLine = () => answerLine({ id: 'thread-reply', me, over: me.author ? (photos = phonePicker({ most: me.pictures })).element : null, typed: (words) => drafts.set(id, words), send: (button) => withRules(me, rules(), () => withButton(button, answer)) });

  function drawFoot() {
    const note = (words, ...rest) => fill(foot, h('p', { class: 'muted thread-note', text: held(words) }), rest);
    if (!me.writes) return note(t('Twój Autorski Wgląd się skończył. Możesz dalej czytać, a pisać znowu, gdy go przedłużysz.'), renew());
    if (!me.answers && topic.section === 'news') return note(t('Zapowiedzi pisze tylko autor gry. Swoje pomysły dodasz w zakładce „Pomysły”.'));
    if (topic.closed && !me.author) return note(t('Autor zamknął ten temat. Możesz go dalej czytać.'));
    if (me.mutedUntil) return note(silence(me));
    line ??= answeringLine();
    if (!line.element.isConnected) fill(foot, line.element);
    return line.write(drafts.get(id) ?? '');
  }

  async function answer() {
    const last = posts.at(-1)?.id ?? first.id;
    let sent;
    try {
      sent = await call('POST', '/api/insight/posts', { topic: id, text: line.field.value, after: last, ...(photos && { pictures: photos.value() }) });
    } catch (error) {
      // Closed, or taken down, since it was opened.
      if (error.status === 409 || error.status === 404) await load();
      throw error;
    }
    line.write('');
    photos?.write([]);
    const known = new Set(posts.map((post) => post.id));
    posts = [...posts, ...sent.posts.filter((post) => !known.has(post.id))];
    drawPosts();
    list.lastElementChild?.scrollIntoView({ block: 'center' });
  }

  // --- The page

  let head = heading(t('Rozmowy z autorem'), 'ideas');
  function drawHeading() {
    const next = heading(topic.title, topic.section);
    head.replaceWith(next);
    head = next;
  }

  async function load() {
    const opened = id;
    const answer = await postsOf();
    if (gone || opened !== id) return;
    ({ topic, first, posts, earlier, seen } = answer);
    me = { ...answer.me, links: answer.me.author };
    insightLooked('answer');
    if (!page.contains(thread)) fill(page, head, thread);
    drawHeading();
    drawPosts();
    drawFoot();
    showOthers();
    // Down to the new answers, where those read before fill the screen.
    const news = $('.thread-new', list);
    if (news && news.getBoundingClientRect().top > window.innerHeight * 0.7) window.scrollTo({ top: window.scrollY + news.getBoundingClientRect().top - ($('#topbar')?.getBoundingClientRect().bottom ?? 0) - 12 });
  }

  // The list beside the topic, asked for once for each of the two lists.
  function showOthers() {
    if (!desktopLayout()) return;
    const drawOthers = () => fill(others, listed.topics.map((one) => topicTile(one.id === id ? { ...one, fresh: false } : one, listed.section, one.id === id)));
    if (listed?.section === topic.section) {
      listed.topics = listed.topics.map((one) => (one.id === id ? { ...one, fresh: false } : one));
      drawOthers();
      return;
    }
    call('GET', `/api/insight/talks?section=${topic.section}`)
      .then((answer) => {
        if (gone) return;
        listed = answer;
        drawOthers();
      })
      .catch(() => {});
  }

  const open = () => load().catch((error) => !gone && failed(page, error, topic ? LISTS[topic.section] : TALKS));
  fill(page, head, loading());
  open();
  return {
    // Another topic, from the list beside this one.
    follow(params) {
      if (params.page !== 'temat' || !params.id) return false;
      id = Number(params.id);
      open();
      return true;
    },
    unmount() {
      gone = true;
    },
  };
}

// --- The votes ---------------------------------------------------------------

// A scene of the game at its own size in the square of a face.
const sceneFace = (scene) => h('span', { class: 'select-portrait thread-face insight-face--scene', 'aria-hidden': 'true' }, h('img', { class: fromPhone(scene) ? 'insight-own-scene' : 'sprite', src: pictureSrc(scene), alt: '', width: 192, height: 96 }));

function voteTile(vote, me) {
  const asks = vote.open && vote.mine === null && me.writes;
  return h(
    'li',
    {},
    h(
      'a',
      { class: `card thread-topic${asks ? ' thread-topic--gold' : ''}`, href: voteHash(vote.id) },
      sceneFace(vote.scene),
      h(
        'span',
        { class: 'thread-topic-text' },
        h('strong', { text: held(vote.title) }),
        meta(vote.open ? t('Trwa do {day}', { day: lastDay(vote.endsAt) }) : t('Zakończone {day}', { day: lastDay(vote.endsAt) })),
        (asks || vote.mine !== null) && h('span', { class: 'thread-chips' }, asks ? chip('ballot', t('Zagłosuj')) : chip('check', t('Twój głos: {letter}', { letter: letter(vote.mine) }), 'quiet')),
      ),
    ),
  );
}

function votesPage(page) {
  const frame = listFrame(page, 'votes');
  let gone = false;
  call('GET', '/api/insight/votes')
    .then(({ votes, waits, me, make }) => {
      if (gone) return;
      insightLooked('vote');
      const add = make && { name: t('Nowe głosowanie'), run: () => openVoteForm({ rules: make, send: async (vote) => (location.hash = voteHash((await call('POST', '/api/insight/votes', vote)).id)) }) };
      frame.show(waits, add, votes.length > 0 ? votes.map((vote) => voteTile(vote, me)) : nothing('votes', t('Nie ma jeszcze głosowań'), t('Pierwsze pojawi się, gdy autor zacznie nowy moduł.')));
    })
    .catch((error) => !gone && failed(page, error, HOME));
  return { unmount: () => (gone = true) };
}

// One vote: the picture with its last day, the author's words, and the choices;
// once voted, or once it is over, how many chose each.
function votePage(page, id) {
  let gone = false;
  let vote = null;
  let me = null;
  let make = null;
  // Another choice tapped, not sent yet.
  let chosen = null;
  const box = h('div', { class: 'insight-vote' });

  // The game's pictures by the letter; the author's own go large under the words.
  const pictures = (art, index) =>
    h(
      'span',
      { class: `insight-choice-art ${['insight-choice-art--none', '', 'insight-choice-art--two'][art.length]}`.trim(), 'aria-hidden': 'true' },
      art.map((one) => sharp(h('img', { class: 'sprite', src: pictureSrc(one), alt: '', width: 32, height: 32 }))),
      h('b', { text: letter(index) }),
    );

  function choiceItem(choice, index, shares) {
    const mine = shares && vote.mine === index;
    const words = [
      pictures(choice.art.filter((one) => !fromPhone(one)), index),
      h(
        'span',
        { class: 'insight-choice-text' },
        h('span', { class: 'insight-choice-name' }, h('strong', { text: held(choice.name) }), mine && h('span', { class: 'chip insight-mine', text: t('Twój głos') })),
        choice.text && h('span', { class: 'muted', text: held(choice.text) }),
        shares && h('span', { class: 'insight-share' }, h('span', { class: 'insight-share-bar' }, h('i', { style: { width: `${choice.share}%` } })), h('b', { text: `${choice.share}%` })),
      ),
    ];
    const votes = vote.open && me.writes;
    const on = (votes ? (chosen ?? vote.mine) : vote.mine) === index;
    const choose = () => {
      chosen = index === vote.mine ? null : index;
      drawChoices();
    };
    // A tap anywhere in its frame chooses it, but for the author's pictures, which a tap opens.
    return h(
      'div',
      { class: `card insight-choice${on ? ' insight-choice--on' : ''}${mine ? ' insight-choice--mine' : ''}` },
      votes
        ? h('button', { type: 'button', role: 'radio', class: 'insight-choose', 'aria-checked': on, onClick: choose }, words)
        : h('div', { role: 'radio', class: 'insight-choose', 'aria-checked': on, 'aria-disabled': 'true' }, words),
      phonePictures(choice.art),
    );
  }

  function drawChoices() {
    // Another choice hides how the others voted, until it is sent.
    const shares = vote.votes !== undefined && chosen === null;
    fill(
      box,
      h('div', { class: 'insight-choices', role: 'radiogroup', 'aria-label': vote.title }, vote.choices.map((choice, index) => choiceItem(choice, index, shares))),
      vote.open && me.writes && (chosen !== null || vote.mine === null) && h('button', { type: 'button', class: 'button button--system points-buy', disabled: chosen === null, text: t('Głosuj'), onClick: (event) => withButton(event.currentTarget, cast) }),
      shares && h('p', { class: 'muted insight-votes', text: countOf(vote.votes, 'głos', 'głosy', 'głosów') }),
      vote.open && !me.writes && [h('p', { class: 'muted thread-note', text: held(t('Twój Autorski Wgląd się skończył. Zagłosujesz znowu, gdy go przedłużysz.')) }), renew()],
      vote.edit && voteTools({ vote, rules: make, changed: show, removed: () => (location.hash = LISTS.votes) }),
    );
  }

  async function cast() {
    try {
      show(await call('POST', '/api/insight/vote', { id, choice: chosen }));
    } catch (error) {
      // Over, or corrected, since it was opened.
      if (error.status === 409 || error.status === 404) await load();
      throw error;
    }
  }

  function show(answer) {
    ({ vote, me, make } = answer);
    chosen = null;
    const day = lastDay(vote.endsAt);
    const until = !vote.open ? t('Głosowanie zakończyło się {day}.', { day }) : me.writes ? t('Głosowanie trwa do {day}. Swój głos możesz zmienić do końca.', { day }) : t('Głosowanie trwa do {day}.', { day });
    fill(
      page,
      pageHeading(held(vote.title), null, { back: LISTS.votes }),
      h(
        'div',
        { class: 'insight-columns' },
        h(
          'section',
          { class: `card ornate insight-gold insight-pond${fromPhone(vote.scene) ? ' insight-pond--own' : ''}`, vars: { '--scene': `url("${pictureSrc(vote.scene)}")` } },
          h('div', { class: 'insight-scene' }, h('p', { class: 'insight-lead', text: held(until) })),
          vote.words && h('div', { class: 'insight-pond-words' }, vote.words.split(/\n+/).map((line) => h('p', { text: held(line) }))),
        ),
        box,
      ),
    );
    drawChoices();
  }

  async function load() {
    const answer = await call('GET', `/api/insight/vote?id=${id}`);
    if (!gone) show(answer);
  }
  fill(page, pageHeading(t('Głosowania'), null, { back: LISTS.votes }), loading());
  load().catch((error) => !gone && failed(page, error, LISTS.votes));
  return { unmount: () => (gone = true) };
}
