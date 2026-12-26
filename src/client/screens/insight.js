// „Autorski Wgląd” (the subscription with the talks with the author; mock-ups
// for the author to accept, on the made-up data of ../insight-sample.js): the
// card that leads to it in the Sklep Systemu (insightDoor) and its page before
// the purchase and once bought (#/sklep/wglad, #/sklep/wglad-aktywny). It asks
// no server and buys nothing. The talks and the votes are in insight-talks.js.
//
// The parts are the game's own: the packs and the ticks of the page of the
// Punkty Systemu (shop-points.js), the squares of the boards (square-doors.js)
// and the panels with gold corners (.ornate).

import { squareArt } from '../art.js';
import { characterLook, portraitBox } from '../cosmetics.js';
import { fill, h, icon } from '../dom.js';
import { INSIGHT } from '../insight-sample.js';
import { state } from '../state.js';
import { pageHeading } from '../ui.js';

const SHOP = '#/sklep';
const OFFER = '#/sklep/wglad';
const ACTIVE = '#/sklep/wglad-aktywny';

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
  const pages = { wglad: offerPage, 'wglad-aktywny': activePage };
  const page = h('div', { class: 'insight' });
  fill(container, page);
  pages[params.page](page);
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
