// „Autorski Wgląd” (the subscription with the talks with the author; mock-ups
// for the author to accept, on the made-up data of ../insight-sample.js): the
// card that leads to it in the Sklep Systemu (insightDoor), its page before
// the purchase and once bought (#/sklep/wglad, #/sklep/wglad-aktywny), the
// talks (#/wglad), one topic (#/wglad/temat) and one vote
// (#/wglad/glosowanie). It asks no server and buys nothing.
//
// The parts are the game's own: the packs and the ticks of the page of the
// Punkty Systemu (shop-points.js), the tabs and the tiles of „Co nowego?”
// (news.js), the characters' busts of the lists (select.js), the squares of
// the boards (square-doors.js), the chat's names, line to write in and
// sheet, and the panels with gold corners (.ornate).

import { squareArt } from '../art.js';
import { characterLook, portraitBox } from '../cosmetics.js';
import { fill, h, icon } from '../dom.js';
import { INSIGHT, PEOPLE, TOPIC, TOPICS, VOTE } from '../insight-sample.js';
import { sharp } from '../sharp.js';
import { state } from '../state.js';
import { closeSheet, openSheet, pageHeading } from '../ui.js';
import { bust } from './select.js';

const SHOP = '#/sklep';
const OFFER = '#/sklep/wglad';
const ACTIVE = '#/sklep/wglad-aktywny';
const TALKS = '#/wglad';
const TOPIC_PAGE = '#/wglad/temat';

// The author's desk, a book with a quill by candlelight, behind the words.
const desk = () => h('span', { class: 'insight-desk', 'aria-hidden': 'true', vars: { '--desk': `url("${squareArt('market-mine')}")` } });
// An icon in its small frame, in gold, or in the System's colour for its points.
const mark = (name) => h('span', { class: `insight-mark${name === 'core' ? ' insight-mark--system' : ''}`, 'aria-hidden': 'true' }, icon(name, { size: 22 }));
const price = (text) => h('strong', { class: 'insight-price', text });
// The desk with a few words over it, at the top of a card.
const hero = (...words) => h('div', { class: 'insight-hero' }, desk(), h('div', { class: 'insight-hero-words' }, words));

// The card in the Sklep Systemu, under the points and over the tabs.
export function insightDoor() {
  const { title, door } = INSIGHT;
  return h(
    'section',
    { class: 'card ornate insight-gold insight-door', 'aria-labelledby': 'insight-door' },
    hero(h('h2', { class: 'card-title', id: 'insight-door', text: title }), h('p', { text: door.text })),
    h('div', { class: 'insight-door-foot' }, price(door.price), h('a', { class: 'button button--system button--small', href: OFFER, text: door.open })),
  );
}

export function mountInsight(container, { params }) {
  const pages = { wglad: offerPage, 'wglad-aktywny': activePage, temat: topicPage, glosowanie: votePage };
  const page = h('div', { class: 'insight' });
  fill(container, page);
  (pages[params.page] ?? talksPage)(page);
  return {};
}

// The page's first card: the desk with a few words over it, then its rows.
const about = (words, rows) => h('section', { class: 'card ornate insight-gold insight-about' }, hero(words), rows);

// Before the purchase: what it gives, and beside it on a computer how to
// pay, the ticks and the button that says it buys and pays.
function offerPage(page) {
  const { title, lead, gains, pay } = INSIGHT;
  let way = null;
  const ticks = { terms: false, adult: false, now: false };
  const buy = h('div', { class: 'insight-buy' });
  const check = (id, label) => {
    const box = h('input', {
      type: 'checkbox',
      id: `insight-${id}`,
      class: 'points-check-box',
      checked: ticks[id],
      onChange: () => {
        ticks[id] = box.checked;
        draw();
      },
    });
    return h('label', { class: 'points-check', for: box.id }, box, label);
  };
  const wayCard = (each) =>
    h(
      'button',
      {
        type: 'button',
        role: 'radio',
        class: 'points-pack insight-way',
        'aria-checked': way === each.id,
        onClick: () => {
          way = each.id;
          draw();
        },
      },
      h('span', { class: 'insight-way-name', text: each.name }),
      h('span', { class: 'insight-way-price', text: each.price }),
      h('span', { class: 'insight-way-text', text: each.text }),
      h('span', { class: 'insight-way-means', text: each.means }),
    );
  function draw() {
    fill(
      buy,
      h('h2', { class: 'section-title', id: 'insight-ways', text: pay.title }),
      h('div', { class: 'points-packs', role: 'radiogroup', 'aria-labelledby': 'insight-ways' }, pay.ways.map(wayCard)),
      h(
        'div',
        { class: 'points-consents' },
        check('terms', h('span', {}, pay.terms.before, ' ', h('a', { href: '/zakupy', target: '_blank', rel: 'noopener', text: pay.terms.link }), '.')),
        check('adult', h('span', { text: pay.adult })),
        check('now', h('span', { text: pay.now })),
      ),
      h('button', { type: 'button', class: 'button button--system points-buy', disabled: !way || Object.values(ticks).includes(false), text: pay.buy, onClick: () => (location.hash = ACTIVE) }),
      h('p', { class: 'muted insight-note', text: pay.note }),
    );
  }
  draw();
  fill(
    page,
    pageHeading(title, null, { back: SHOP }),
    h(
      'div',
      { class: 'insight-columns' },
      about(
        h('p', { class: 'insight-lead', text: lead }),
        h(
          'ul',
          { class: 'insight-rows' },
          gains.map((gain) => h('li', { class: 'insight-row' }, mark(gain.icon), h('div', { class: 'insight-row-text' }, h('strong', { text: gain.title }), h('p', { class: 'muted', text: gain.text })))),
        ),
      ),
      buy,
    ),
  );
}

// Once bought: until when, the day's points, the month's skin, the ways to
// the talks and the votes, and quietly at the end the way out.
function activePage(page) {
  const { title, active } = INSIGHT;
  // The dot stays by the name's last word.
  const named = (name) => {
    const words = name.split(' ');
    const last = words.pop();
    return [words.map((word) => `${word} `), h('span', { class: 'insight-last' }, last, h('span', { class: 'community-dot', 'aria-hidden': 'true' }))];
  };
  const square = (tile) =>
    h(
      'a',
      { class: 'combat-door', href: tile.hash },
      h('span', { class: 'combat-door-scene' }, h('img', { class: `combat-door-art insight-door-art--${tile.id}`, src: tile.id === 'talks' ? squareArt('hermit-scroll') : '/art/places/wanted-board.png', alt: '', decoding: 'async', draggable: 'false' })),
      h('span', { class: 'combat-door-name' }, named(tile.name)),
      h('span', { class: 'combat-door-level combat-door-note', text: tile.note }),
    );
  fill(
    page,
    pageHeading(title, null, { back: SHOP }),
    h(
      'div',
      { class: 'insight-columns' },
      about(
        [h('p', { class: 'insight-lead insight-works' }, icon('check', { size: 22 }), h('strong', { text: active.works })), h('p', { class: 'insight-next', text: active.next })],
        h(
          'ul',
          { class: 'insight-rows' },
          h(
            'li',
            { class: 'insight-row insight-row--act' },
            mark('core'),
            h('div', { class: 'insight-row-text' }, h('strong', { text: active.points.today }), h('p', { class: 'muted', text: active.points.kept })),
            h('button', { type: 'button', class: 'button button--system button--small', text: active.points.claim }),
          ),
          h(
            'li',
            { class: 'insight-row insight-row--skin' },
            // The skin is still to be drawn: the character's shape in black
            // for now, as a creature not met yet, in a gold light.
            portraitBox(characterLook(state.character), {}, 'insight-skin'),
            h('div', { class: 'insight-row-text' }, h('strong', { text: active.month.text }), h('button', { type: 'button', class: 'button button--system button--small', text: active.month.wear })),
          ),
        ),
      ),
      h(
        'div',
        { class: 'insight-ways' },
        h('nav', { class: 'combat-doors', 'aria-label': title }, h('div', { class: 'combat-doors-row' }, active.tiles.map(square))),
        h('div', { class: 'insight-resign' }, h('button', { type: 'button', class: 'quiet-button', text: active.resign }), h('p', { class: 'muted insight-note', text: active.after })),
      ),
    ),
  );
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
    pageHeading(title, null, { back: ACTIVE }),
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
