// „Autorski Wgląd” (the subscription with the talks with the author; mock-ups
// for the author to accept, on the made-up data of ../insight-sample.js): the
// talks (#/wglad), one topic (#/wglad/temat) and one vote
// (#/wglad/glosowanie). It asks no server. Its card in the Sklep Systemu and
// its page there are in insight-pass.js.
//
// The parts are the game's own: the tabs and the tiles of „Co nowego?”
// (news.js), the characters' busts of the lists (select.js), the squares of
// the boards (square-doors.js), the chat's names, line to write in and
// sheet, and the panels with gold corners (.ornate).

import { squareArt } from '../art.js';
import { fill, h, icon } from '../dom.js';
import { INSIGHT, PEOPLE, TOPIC, TOPICS, VOTE } from '../insight-sample.js';
import { sharp } from '../sharp.js';
import { closeSheet, openSheet, pageHeading } from '../ui.js';
import { desk } from './insight-pass.js';
import { bust } from './select.js';

const PASS = '#/sklep/wglad';
const TALKS = '#/wglad';
const TOPIC_PAGE = '#/wglad/temat';

export function mountInsight(container, { params }) {
  const pages = { temat: topicPage, glosowanie: votePage };
  const page = h('div', { class: 'insight' });
  fill(container, page);
  (pages[params.page] ?? talksPage)(page);
  return {};
}

// The face of a post or a topic: the character's bust, or for the author the
// quill of the game's own picture (art/squares/hermit-scroll.png) in a gold
// frame, never a likeness.
const face = (who) => h('span', { class: 'select-portrait insight-face', 'aria-hidden': 'true' }, bust(PEOPLE[who]));
const authorFace = () => h('span', { class: 'select-portrait insight-face insight-face--author', 'aria-hidden': 'true' }, sharp(h('img', { class: 'sprite', src: squareArt('hermit-scroll'), alt: '', width: 126, height: 126 })));
const answered = () => h('span', { class: 'chip insight-answered' }, icon('quill', { size: 14 }), INSIGHT.talks.answered);

const topicTile = (topic, here = false) =>
  h(
    'li',
    {},
    h(
      'a',
      { class: ['card', 'insight-topic', topic.answered && 'insight-topic--answered', here && 'insight-topic--here'].filter(Boolean).join(' '), href: TOPIC_PAGE, 'aria-current': here ? 'page' : null },
      face(topic.who),
      h(
        'span',
        { class: 'insight-topic-text' },
        h('strong', { text: topic.title }),
        h('span', { class: 'change-meta', text: [topic.who, topic.answers, topic.when].join(' · ') }),
        topic.answered && answered(),
      ),
    ),
  );

// The talks: their tabs, „Nowy temat” (under the author's desk where the
// screen is wide) and the topics, the newest first.
function talksPage(page) {
  const { title, tabs, add } = INSIGHT.talks;
  fill(
    page,
    pageHeading(title, null, { back: PASS }),
    h(
      'div',
      { class: 'insight-talks' },
      h('nav', { class: 'segmented segmented--three news-tabs', 'aria-label': title }, tabs.map((tab, index) => h('a', { class: 'segmented-option', href: tab.hash, 'aria-current': index === 0 ? 'page' : null, text: tab.name }))),
      h('div', { class: 'insight-corner' }, h('span', { class: 'insight-corner-art ornate' }, desk()), h('button', { type: 'button', class: 'button button--system insight-add' }, icon('plus', { size: 20 }), add)),
      h('ul', { class: 'insight-topics' }, TOPICS.map((topic) => topicTile(topic))),
    ),
  );
}

// A post's menu, in the sheet of the chat's messages (community.js).
function postMenu(post) {
  openSheet(
    h('h2', { class: 'sheet-title chat-sheet', text: post.who }),
    h('p', { class: 'sheet-text chat-sheet-text', text: post.text }),
    h(
      'div',
      { class: 'chat-sheet-actions' },
      h('button', { type: 'button', class: 'button button--danger', text: INSIGHT.report, onClick: closeSheet }),
      h('button', { type: 'button', class: 'button button--world', text: INSIGHT.hide, onClick: closeSheet }),
    ),
  );
}

const postItem = (post) =>
  h(
    'li',
    { class: `card insight-post${post.author ? ' insight-gold insight-post--author' : ''}` },
    post.author ? authorFace() : face(post.who),
    h(
      'div',
      { class: 'insight-post-body' },
      h(
        'div',
        { class: 'insight-post-head' },
        post.author ? h('strong', { class: 'insight-author' }, icon('quill', { size: 18 }), INSIGHT.author) : h('button', { type: 'button', class: 'chat-name', text: post.who }),
        !post.author && h('button', { type: 'button', class: 'quiet-button insight-more', 'aria-haspopup': 'dialog', 'aria-label': `${INSIGHT.report}, ${INSIGHT.hide}`, onClick: () => postMenu(post) }, icon('more', { size: 20 })),
      ),
      h('p', { text: post.text }),
    ),
  );

// One topic: its posts, the author's in gold, and the line to write in; on a
// computer the other topics stand beside it.
function topicPage(page) {
  const field = h('input', { type: 'text', id: 'insight-reply', autocomplete: 'off', enterkeyhint: 'send', placeholder: INSIGHT.reply, 'aria-label': INSIGHT.reply });
  fill(
    page,
    pageHeading(TOPIC.title, null, { back: TALKS }),
    h(
      'div',
      { class: 'insight-thread' },
      h('ul', { class: 'insight-topics insight-others' }, TOPICS.map((topic) => topicTile(topic, topic.title === TOPIC.title))),
      h(
        'div',
        { class: 'insight-posts' },
        h('ol', { class: 'insight-post-list' }, TOPIC.posts.map(postItem)),
        h('div', { class: 'chat-footer insight-write' }, h('form', { class: 'chat-form', onSubmit: (event) => event.preventDefault() }, h('div', { class: 'chat-form-row' }, h('span', { class: 'chat-field' }, field), h('button', { type: 'submit', class: 'button button--system chat-send', text: INSIGHT.send })))),
      ),
    ),
  );
}

// One vote: the choices with their pictures, then, once voted, their shares.
function votePage(page) {
  let chosen = null;
  let mine = null;
  const box = h('div', { class: 'insight-vote' });
  const pictures = (choice) => h('span', { class: `insight-choice-art${choice.art.length > 1 ? ' insight-choice-art--two' : ''}`, 'aria-hidden': 'true' }, choice.art.map((art) => sharp(h('img', { class: 'sprite', src: `/art/${art}.png`, alt: '', width: 32, height: 32 }))), h('b', { text: choice.id }));
  const choiceItem = (choice) =>
    h(
      'button',
      {
        type: 'button',
        role: 'radio',
        class: `card insight-choice${mine === choice.id ? ' insight-choice--mine' : ''}`,
        'aria-checked': (mine ?? chosen) === choice.id,
        onClick: () => {
          chosen = choice.id;
          mine = null;
          draw();
        },
      },
      pictures(choice),
      h(
        'span',
        { class: 'insight-choice-text' },
        h('span', { class: 'insight-choice-name' }, h('strong', { text: choice.name }), mine === choice.id && h('span', { class: 'chip insight-mine', text: VOTE.mine })),
        h('span', { class: 'muted', text: choice.text }),
        mine && h('span', { class: 'insight-share' }, h('span', { class: 'insight-share-bar' }, h('i', { style: { width: `${choice.share}%` } })), h('b', { text: `${choice.share}%` })),
      ),
    );
  function draw() {
    fill(
      box,
      h('div', { class: 'insight-choices', role: 'radiogroup', 'aria-label': VOTE.title }, VOTE.choices.map(choiceItem)),
      mine
        ? h('p', { class: 'muted insight-votes', text: VOTE.votes })
        : h('button', {
            type: 'button',
            class: 'button button--system points-buy',
            disabled: !chosen,
            text: VOTE.vote,
            onClick: () => {
              mine = chosen;
              draw();
            },
          }),
    );
  }
  draw();
  fill(
    page,
    pageHeading(VOTE.title, null, { back: TALKS }),
    h('div', { class: 'insight-columns' }, h('section', { class: 'card ornate insight-gold insight-pond' }, h('p', { class: 'insight-lead', text: VOTE.text })), box),
  );
}
