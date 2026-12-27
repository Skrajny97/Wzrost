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
// one's own post, and the dots say what came since (../insight-news.js).
//
// What is exported draws the topics and the posts of the guild's Forum too
// (../guild-forum.js).

import { squareArt } from '../art.js';
import { chatLength, lengthState } from '../chat-length.js';
import { $, fill, h, icon } from '../dom.js';
import { countOf, dayFormat } from '../format.js';
import { language, t } from '../i18n.js';
import { insightLooked } from '../insight-news.js';
import { desktopLayout } from '../layout-mode.js';
import { openProfile } from '../profile.js';
import { sharp } from '../sharp.js';
import { call, serverNow, state } from '../state.js';
import { askTranslation } from '../translation.js';
import { closeSheet, confirmAction, framedName, openDecision, openSheet, pageHeading, toast, withButton } from '../ui.js';
import { openVoteForm, voteTools } from './insight-vote-form.js';
import { untilText, withWays } from './community.js';
import { bust } from './select.js';

// The subscription's own page (screens/insight-pass.js), which leads here.
const HOME = '#/sklep/wglad';
const TALKS = '#/wglad';
const LISTS = { ideas: TALKS, news: `${TALKS}/zapowiedzi`, votes: `${TALKS}/glosowania` };
const topicHash = (id) => `${TALKS}/temat/${id}`;
const voteHash = (id) => `${TALKS}/glosowanie/${id}`;
// The choices of a vote are A, B, C…
const letter = (index) => String.fromCharCode(65 + index);

export function mountInsightTalks(container, { params }) {
  const page = h('div', { class: 'insight' });
  fill(container, page);
  if (params.page === 'temat' && params.id) return topicPage(page, Number(params.id));
  if (params.page === 'glosowanie' && params.id) return votePage(page, Number(params.id));
  if (params.page?.startsWith('glosowani')) return votesPage(page);
  return topicsPage(page, params.page === 'zapowiedzi' ? 'news' : 'ideas');
}

// --- Words, days and faces ---------------------------------------------------

// A word of one letter ("w", "z") keeps to the next one, never last in its line.
export const held = (text) => [0, 1].reduce((said) => said.replace(/(^|[^\p{L}\p{N}])([aiouwz]) /giu, '$1$2\u00a0'), text);
const together = (text) => text.replaceAll(' ', '\u00a0');

const locale = () => (language() === 'en' ? 'en-GB' : 'pl-PL');
const midnight = (date) => new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
// „dziś, 10:42”, „wczoraj, 21:30”, else the day, by the player's clock.
export function whenOf(ms) {
  const [at, now] = [new Date(ms), new Date(serverNow())];
  const days = Math.round((midnight(now) - midnight(at)) / 86400000);
  if (days > 1) return together(new Intl.DateTimeFormat(locale(), { day: 'numeric', month: 'long', ...(at.getFullYear() !== now.getFullYear() && { year: 'numeric' }) }).format(at));
  return together(`${days < 1 ? t('dziś') : t('wczoraj')}, ${new Intl.DateTimeFormat(locale(), { hour: 'numeric', minute: '2-digit' }).format(at)}`);
}
// The last day of a vote, which ends at the midnight after it, Polish time.
const lastDay = (endsAt) => together(dayFormat.format(new Date(endsAt - 1)));

// The author's desk, a book with a quill by candlelight.
const desk = () => h('span', { class: 'insight-desk', 'aria-hidden': 'true', vars: { '--desk': `url("${squareArt('market-mine')}")` } });
// The face of a post or a topic: its writer's bust, or for the author the quill
// of the game's own picture (art/squares/hermit-scroll.png) in a gold frame,
// never a likeness; an empty frame for a character that is gone.
export const faceOf = (one) =>
  h(
    'span',
    { class: `select-portrait insight-face${one.author ? ' insight-face--author' : ''}`, 'aria-hidden': 'true' },
    one.author ? sharp(h('img', { class: 'sprite', src: squareArt('hermit-scroll'), alt: '', width: 126, height: 126 })) : one.look ? bust(one.look) : icon('person', { size: 28 }),
  );
const nameOf = (one) => (one.author ? t('Autor gry') : (one.name ?? t('postać usunięta')));
export const chip = (name, words, kind = 'answered') => h('span', { class: `chip insight-${kind}` }, icon(name, { size: 14 }), words);
// In the corner of a tab and of a topic while something there is new.
export const newDot = () => h('span', { class: 'community-dot', role: 'img', 'aria-label': t('nowe') });
// Under a title, its parts between dots, each whole in its line.
export const meta = (...parts) => h('span', { class: 'change-meta', text: parts.filter(Boolean).map(together).join('\u00a0· ') });

export const loading = () => h('p', { class: 'muted', text: t('Wczytywanie…') });
// Under what one whose subscription is over may only read.
const renew = () => h('a', { class: 'button button--system button--small insight-way-in', href: HOME, text: t('Przedłuż') });
export const act = (label, run, kind = 'world') => h('button', { type: 'button', class: `button button--${kind}`, text: label, onClick: (event) => withButton(event.currentTarget, run) });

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

// The frame of a list: its tabs, each with a dot while something in it is new,
// the button of what may be added there (under the author's desk where the
// screen is wide), the list and what stands under it. `show(waits, add, rows,
// ...more)` fills it.
function listFrame(page, here) {
  const tabs = h('nav', { class: 'segmented segmented--three news-tabs', 'aria-label': t('Rozmowy z autorem') });
  const corner = h('div', { class: 'insight-corner' });
  const list = h('ul', { class: 'insight-topics' }, h('li', {}, loading()));
  const after = h('div', { class: 'insight-after' });
  const names = { ideas: t('Pomysły'), news: t('Zapowiedzi'), votes: t('Głosowania') };
  const drawTabs = (waits = {}) =>
    fill(
      tabs,
      Object.entries(LISTS).map(([id, href]) => h('a', { class: 'segmented-option', href, 'aria-current': id === here ? 'page' : null }, names[id], waits[id] && newDot())),
    );
  drawTabs();
  fill(page, pageHeading(held(t('Rozmowy z autorem')), null, { back: HOME }), h('div', { class: 'insight-talks' }, tabs, corner, list, after));
  const picture = h('span', { class: 'insight-corner-art ornate' }, desk());
  fill(corner, picture);
  return {
    show(waits, add, rows, ...more) {
      drawTabs(waits);
      fill(corner, picture, add && h('button', { type: 'button', class: 'button button--system insight-add', onClick: add.run }, icon('plus', { size: 20 }), add.name));
      fill(list, rows);
      fill(after, more);
    },
  };
}

// A topic on the list, and beside an open one on a computer (`here`).
const topicTile = (topic, section, here = false) =>
  h(
    'li',
    {},
    h(
      'a',
      { class: ['card', 'insight-topic', topic.answered && 'insight-topic--answered', here && 'insight-topic--here'].filter(Boolean).join(' '), href: topicHash(topic.id), 'aria-current': here ? 'page' : null },
      faceOf(topic),
      h(
        'span',
        { class: 'insight-topic-text' },
        h('strong', { text: held(topic.title) }),
        meta(nameOf(topic), section === 'ideas' && countOf(topic.answers, 'odpowiedź', 'odpowiedzi', 'odpowiedzi'), whenOf(topic.at)),
        (topic.answered || topic.closed) && h('span', { class: 'insight-chips' }, topic.answered && chip('quill', t('Autor odpisał')), topic.closed && chip('lock', t('Zamknięty'), 'closed')),
      ),
      topic.fresh && newDot(),
    ),
  );

function topicsPage(page, section) {
  const frame = listFrame(page, section);
  let gone = false;
  let topics = [];
  const words = { ideas: { add: t('Nowy temat'), none: t('Nikt jeszcze nie założył tematu. Zacznij od swojego pomysłu.') }, news: { add: t('Nowa zapowiedź'), none: t('Nie ma jeszcze zapowiedzi.') } }[section];

  // The first page, or the next one under it.
  async function load(before = null) {
    const answer = await call('GET', `/api/insight/talks?section=${section}${before ? `&before=${before}` : ''}`);
    if (gone) return;
    const known = new Set(topics.map((topic) => topic.id));
    topics = before ? [...topics, ...answer.topics.filter((topic) => !known.has(topic.id))] : answer.topics;
    if (!before) insightLooked(section);
    frame.show(
      answer.waits,
      answer.me.opens && { name: words.add, run: () => newTopic(section, answer.me) },
      topics.length > 0 ? topics.map((topic) => topicTile(topic, section)) : h('li', {}, h('p', { class: 'muted', text: held(words.none) })),
      answer.next && act(t('Pokaż starsze'), () => load(answer.next)),
    );
  }
  load().catch((error) => !gone && failed(page, error, HOME));
  return { unmount: () => (gone = true) };
}

const newTopic = (section, me) =>
  withRules(me, () =>
    writeSheet({
      heading: section === 'news' ? t('Nowa zapowiedź') : t('Nowy temat'),
      label: section === 'news' ? t('Treść') : t('Twój pomysł'),
      confirm: section === 'news' ? t('Opublikuj') : t('Dodaj temat'),
      me,
      title: '',
      send: async (written) => {
        const { id } = await call('POST', '/api/insight/topics', { section, ...written });
        location.hash = topicHash(id);
      },
    }),
  );

// --- Writing -----------------------------------------------------------------

// Runs what one does to write, unless the account is silenced; the chat's rules
// are shown first to one who has not accepted them, once.
const silence = (me) => t('Czat jest dla Ciebie wyciszony {until}.', { until: untilText(me.mutedUntil) });
function withRules(me, run) {
  if (me.mutedUntil) return toast(silence(me));
  if (me.rulesAccepted) return run();
  openSheet(
    h('h2', { class: 'sheet-title', text: t('Zasady czatu') }),
    h('p', { class: 'sheet-text', text: held(t('W rozmowach z autorem obowiązują te same zasady co na czacie.')) }),
    h('div', { class: 'insight-rules' }, state.content.chat.rules.map((line) => h('p', { text: line }))),
    h(
      'div',
      { class: 'chat-sheet-actions' },
      act(
        t('Akceptuję zasady czatu'),
        async () => {
          await call('POST', '/api/insight/rules');
          me.rulesAccepted = true;
          closeSheet();
          await run();
        },
        'system',
      ),
    ),
  );
}

// The signs used of the most a post may have, counted as the server counts
// them, over the field's edge as in the chat (../chat-length.js).
export function counted(field, me) {
  const counter = h('span', { class: 'chat-count', hidden: true });
  const count = () => {
    const used = chatLength(field.value, me.author, true);
    const look = lengthState(used, me.post);
    counter.hidden = used === 0;
    counter.classList.toggle('chat-count--near', look === 'near');
    counter.classList.toggle('chat-count--full', look === 'full');
    counter.textContent = used === 0 ? '' : `${used}/${me.post}`;
  };
  field.addEventListener('input', count);
  count();
  return counter;
}
// The author's addresses go beyond the length his post shows.
const mostTyped = (me) => String(me.author ? state.content.chat.linkMaxLength : me.post);

// The window of a new topic, or of a post corrected: a title where it has one
// (`title`, null for an answer) and its words, under what else is chosen with
// them (`over`, the kinds of the guild's Forum). It closes only by its own
// buttons, so nothing typed is lost by a tap beside it.
export function writeSheet({ heading, label, confirm, me, over = null, title = null, text = '', send }) {
  const name = title === null ? null : h('input', { type: 'text', id: 'insight-title', autocomplete: 'off', maxlength: String(me.title.max), value: title });
  const words = h('textarea', { id: 'insight-words', class: 'insight-words', rows: '6', maxlength: mostTyped(me) });
  words.value = text;
  const failure = h('p', { class: 'form-error', role: 'alert', hidden: true });
  const field = (input, said, more = null) => h('div', { class: 'field' }, h('label', { for: input.id, text: said }), h('span', { class: 'chat-field' }, input, more));
  openDecision(
    h('h2', { class: 'sheet-title', text: heading }),
    h(
      'form',
      {
        class: 'insight-form',
        onSubmit: (event) => {
          event.preventDefault();
          withButton($('.insight-form [type="submit"]'), async () => {
            try {
              await send({ text: words.value, ...(name && { title: name.value }) });
              closeSheet();
            } catch (error) {
              failure.textContent = error.message;
              failure.hidden = false;
            }
          });
        },
      },
      over,
      name && field(name, t('Tytuł')),
      field(words, label, counted(words, me)),
      failure,
      h('div', { class: 'sheet-actions' }, h('button', { type: 'button', class: 'button button--world', text: t('Anuluj'), onClick: closeSheet }), h('button', { type: 'submit', class: 'button button--system', text: confirm })),
    ),
  );
  (name ?? words).focus();
}

// --- One topic ---------------------------------------------------------------

// What was typed under each topic and not sent yet, for its next visit.
const drafts = new Map();

// Its posts, the author's in gold, and the line to write in; on a computer the
// other topics of its list stand beside it, and stay as another is opened.
function topicPage(page, id) {
  const others = h('ul', { class: 'insight-topics insight-others' });
  const list = h('ol', { class: 'insight-post-list' });
  const foot = h('div', { class: 'insight-foot' });
  const thread = h('div', { class: 'insight-thread' }, others, h('div', { class: 'insight-posts' }, list, foot));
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

  const more = (post) =>
    h(
      'button',
      { type: 'button', class: 'quiet-button insight-more', 'aria-haspopup': 'dialog', 'aria-label': post.own ? `${t('Popraw')}, ${t('Usuń')}` : `${t('Zgłoś')}, ${t('Ukryj tę osobę')}`, onClick: () => postMenu(post) },
      icon('more', { size: 20 }),
    );
  const opens = (post) => post.id === first?.id;

  function postItem(post) {
    if (post.gone) {
      const words = { removed: t('Ten wpis został usunięty.'), waits: t('Ten wpis czeka na decyzję moderacji.'), hidden: t('Wpis osoby, którą ukrywasz.') };
      return h('li', { class: 'card insight-post insight-post--gone' }, h('p', { class: 'muted', text: held(words[post.gone]) }));
    }
    return h(
      'li',
      { class: `card insight-post${post.author ? ' insight-gold insight-post--author' : ''}` },
      faceOf(post),
      h(
        'div',
        { class: 'insight-post-body' },
        h(
          'div',
          { class: 'insight-post-head' },
          h(
            'span',
            { class: 'insight-who' },
            post.author
              ? h('strong', { class: 'insight-author' }, icon('quill', { size: 18 }), t('Autor gry'))
              : [
                  framedName(h('button', { type: 'button', class: 'chat-name', 'aria-label': t('{name}: zobacz postać', { name: post.name }), onClick: (event) => withButton(event.currentTarget, () => openProfile(post.name)), text: post.name }), post.nameColor, post.name),
                  post.role && h('span', { class: `chat-role chat-role--${post.role}`, text: `(${post.role})` }),
                ],
            h('span', { class: 'insight-when', text: whenOf(post.at) }),
          ),
          (!post.author || post.own) && more(post),
        ),
        h('p', { class: 'insight-said' }, withWays({ ...post, text: held(post.text) }), post.edited && h('span', { class: 'insight-edited', text: ` (${t('poprawiony')})` })),
        translation(post),
      ),
    );
  }

  // "A→ Przetłumacz" under a post in the other language, as in the chat.
  function translation(post) {
    if (post.own || !post.language || post.language === language()) return null;
    const words = h('div', { class: 'chat-translation', hidden: true });
    let made = false;
    const turn = async () => {
      if (!made) {
        const translated = await askTranslation(post.id, '/api/insight/posts/translate');
        if (translated === null) return;
        fill(words, h('p', { class: 'chat-translation-text', text: translated }), h('small', { class: 'chat-translation-note', text: t('Tłumaczenie maszynowe') }));
        made = true;
      }
      words.hidden = !words.hidden;
      button.textContent = words.hidden ? t('A→ Przetłumacz') : t('A→ Oryginał');
    };
    const button = h('button', { type: 'button', class: 'chat-translate', text: t('A→ Przetłumacz'), onClick: () => withButton(button, turn) });
    return [words, button];
  }

  function drawPosts() {
    const news = seen === null ? -1 : posts.findIndex((post) => post.id > seen && !post.own);
    fill(
      list,
      postItem(first),
      earlier && h('li', {}, act(t('Pokaż wcześniejsze odpowiedzi'), showEarlier)),
      posts.map((post, index) => [index === news && h('li', { class: 'insight-new' }, h('span', { text: t('Nowe odpowiedzi') })), postItem(post)]),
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
    const decide = (action, words) => async () => {
      await call('POST', '/api/insight/posts/moderate', { messageId: post.id, action });
      closeSheet();
      toast(words);
      if (action === 'hide') await removed(post, opens(post));
    };
    openSheet(
      h('h2', { class: 'sheet-title chat-sheet', text: nameOf(post) }),
      h('p', { class: 'sheet-text chat-sheet-text insight-said' }, withWays(post)),
      h(
        'div',
        { class: 'chat-sheet-actions' },
        !post.own && [
          act(
            t('Zgłoś'),
            async () => {
              const { text } = await call('POST', '/api/insight/posts/report', { post: post.id });
              closeSheet();
              toast(text);
            },
            'danger',
          ),
          act(t('Ukryj tę osobę'), async () => {
            await call('POST', '/api/insight/posts/hide', { post: post.id });
            closeSheet();
            toast(t('Wiadomości postaci {name} są ukryte. Pokażesz je znowu w ustawieniach czatu, pod zębatką przy tytule.', { name: post.name }));
            await load();
          }),
        ],
        post.own && post.editable && me.writes && act(t('Popraw'), () => correct(post)),
        post.own && act(t('Usuń'), () => remove(post), 'danger'),
        me.author && opens(post) && act(topic.closed ? t('Otwórz temat') : t('Zamknij temat'), close),
        moderates && [
          h('p', { class: 'chat-sheet-label', text: t('Moderacja') }),
          act(opens(post) ? t('Usuń temat') : t('Usuń wpis'), decide('hide', opens(post) ? t('Temat usunięty.') : t('Wpis usunięty.')), 'danger'),
          act(t('Wycisz na dobę'), decide('muteDay', t('Czat wyciszony na dobę.'))),
          act(t('Wycisz na stałe'), decide('muteForever', t('Czat wyciszony na stałe.')), 'danger'),
        ],
      ),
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

  const field = h('textarea', { id: 'insight-reply', rows: '1', autocomplete: 'off', placeholder: t('Twoja odpowiedź'), 'aria-label': t('Twoja odpowiedź') });
  const send = h('button', { type: 'submit', class: 'button button--system chat-send', text: t('Wyślij') });
  // Made with the first topic one may answer in, and kept.
  let form = null;
  // As tall as its words, up to a part of the screen (styles.css).
  const grow = () => {
    field.style.height = '';
    if (field.scrollHeight > field.clientHeight) field.style.height = `${field.scrollHeight + 2}px`;
  };
  function writeIn(words) {
    field.value = words;
    field.dispatchEvent(new Event('input'));
  }
  function writingForm() {
    field.maxLength = Number(mostTyped(me));
    const counter = counted(field, me);
    field.addEventListener('input', () => {
      drafts.set(id, field.value);
      grow();
    });
    const submit = (event) => {
      event.preventDefault();
      if (field.value.trim()) withRules(me, () => withButton(send, answer));
    };
    return h('form', { class: 'chat-form', onSubmit: submit }, h('div', { class: 'chat-form-row' }, h('span', { class: 'chat-field' }, field, counter), send));
  }

  function drawFoot() {
    const note = (words, ...rest) => fill(foot, h('p', { class: 'muted insight-note', text: held(words) }), rest);
    if (!me.writes) return note(t('Twój Autorski Wgląd się skończył. Możesz dalej czytać, a pisać znowu, gdy go przedłużysz.'), renew());
    if (!me.answers && topic.section === 'news') return note(t('Zapowiedzi pisze tylko autor gry. Swoje pomysły dodasz w zakładce „Pomysły”.'));
    if (topic.closed && !me.author) return note(t('Autor zamknął ten temat. Możesz go dalej czytać.'));
    if (me.mutedUntil) return note(silence(me));
    form ??= writingForm();
    if (!form.isConnected) fill(foot, h('div', { class: 'chat-footer insight-write' }, form));
    return writeIn(drafts.get(id) ?? '');
  }

  async function answer() {
    const last = posts.at(-1)?.id ?? first.id;
    let sent;
    try {
      sent = await call('POST', '/api/insight/posts', { topic: id, text: field.value, after: last });
    } catch (error) {
      // Closed, or taken down, since it was opened.
      if (error.status === 409 || error.status === 404) await load();
      throw error;
    }
    writeIn('');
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
    ({ topic, me, first, posts, earlier, seen } = answer);
    insightLooked('answer');
    if (!page.contains(thread)) fill(page, head, thread);
    drawHeading();
    drawPosts();
    drawFoot();
    showOthers();
    // Down to the new answers, where those read before fill the screen.
    const news = $('.insight-new', list);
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
const sceneFace = (scene) => h('span', { class: 'select-portrait insight-face insight-face--scene', 'aria-hidden': 'true' }, h('img', { class: 'sprite', src: `/${scene}.png`, alt: '', width: 192, height: 96 }));

function voteTile(vote, me) {
  const asks = vote.open && vote.mine === null && me.writes;
  return h(
    'li',
    {},
    h(
      'a',
      { class: `card insight-topic${asks ? ' insight-topic--answered' : ''}`, href: voteHash(vote.id) },
      sceneFace(vote.scene),
      h(
        'span',
        { class: 'insight-topic-text' },
        h('strong', { text: held(vote.title) }),
        meta(vote.open ? t('Trwa do {day}', { day: lastDay(vote.endsAt) }) : t('Zakończone {day}', { day: lastDay(vote.endsAt) })),
        (asks || vote.mine !== null) && h('span', { class: 'insight-chips' }, asks ? chip('ballot', t('Zagłosuj')) : chip('check', t('Twój głos: {letter}', { letter: letter(vote.mine) }), 'closed')),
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
      frame.show(waits, add, votes.length > 0 ? votes.map((vote) => voteTile(vote, me)) : h('li', {}, h('p', { class: 'muted', text: held(t('Nie ma jeszcze głosowań.')) })));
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

  const pictures = ({ art }, index) =>
    h(
      'span',
      { class: `insight-choice-art ${['insight-choice-art--none', '', 'insight-choice-art--two'][art.length]}`.trim(), 'aria-hidden': 'true' },
      art.map((one) => sharp(h('img', { class: 'sprite', src: `/${one}.png`, alt: '', width: 32, height: 32 }))),
      h('b', { text: letter(index) }),
    );

  function choiceItem(choice, index, shares) {
    const mine = shares && vote.mine === index;
    const shown = [
      pictures(choice, index),
      h(
        'span',
        { class: 'insight-choice-text' },
        h('span', { class: 'insight-choice-name' }, h('strong', { text: held(choice.name) }), mine && h('span', { class: 'chip insight-mine', text: t('Twój głos') })),
        choice.text && h('span', { class: 'muted', text: held(choice.text) }),
        shares && h('span', { class: 'insight-share' }, h('span', { class: 'insight-share-bar' }, h('i', { style: { width: `${choice.share}%` } })), h('b', { text: `${choice.share}%` })),
      ),
    ];
    const look = `card insight-choice${mine ? ' insight-choice--mine' : ''}`;
    if (!vote.open || !me.writes) return h('div', { class: look, role: 'radio', 'aria-checked': vote.mine === index, 'aria-disabled': 'true' }, shown);
    return h(
      'button',
      {
        type: 'button',
        role: 'radio',
        class: look,
        'aria-checked': (chosen ?? vote.mine) === index,
        onClick: () => {
          chosen = index === vote.mine ? null : index;
          drawChoices();
        },
      },
      shown,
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
      vote.open && !me.writes && [h('p', { class: 'muted insight-note', text: held(t('Twój Autorski Wgląd się skończył. Zagłosujesz znowu, gdy go przedłużysz.')) }), renew()],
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
          { class: 'card ornate insight-gold insight-pond', vars: { '--scene': `url("/${vote.scene}.png")` } },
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
