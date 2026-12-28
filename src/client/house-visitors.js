// „Odwiedzili Cię”: who has looked into the player's own Chata (screens/house.js,
// house-visitors.js on the server; the author, 28.12.2026: „może zobaczyć też w
// jakimś miejscu osobnym kto go odwiedził”). The faces of the last ones over the forest
// beside the house, with a dot while somebody new is among them, open the window with
// all of them: each in the look it wears now, when it came, and the way back to it, to
// its card and to its Chata. How they walk through the house is in house-walk.js.

import { formShown, portraitFace, portraitSprite } from './art.js';
import { h, icon } from './dom.js';
import { formatNumber } from './format.js';
import { t } from './i18n.js';
import { openProfile } from './profile.js';
import { agoText } from './screens/friends.js';
import { serverNow } from './state.js';
import { withButton } from './ui.js';

const FACES = 3;
const PAGE = 10;

// How a visitor looks now, as the figures and the portraits take it.
export const lookOf = ({ look }) => ({ ...look, evolution: formShown(look) });
const faceOf = (visitor) => {
  const look = lookOf(visitor);
  return portraitFace(look.classId, look.appearance, look) ?? icon('person', { size: 18 });
};
const figureOf = (visitor) => {
  const look = lookOf(visitor);
  return portraitSprite(look.classId, look.appearance, look) ?? icon('person', { size: 28 });
};
const whenOf = ({ at }) => agoText(at, serverNow());
// Words that go to the next line together.
const whole = (text) => h('span', { class: 'house-visitor-whole', text });

/** The faces beside the house; `news`: somebody new is among them; `open()`: the window. */
export function visitorsBadge(visitors, { news, open }) {
  const said = [t('Odwiedzili Cię'), news && t('ktoś nowy')].filter(Boolean).join(', ');
  return h(
    'button',
    { type: 'button', class: 'house-corner house-visitors', 'aria-haspopup': 'dialog', 'aria-label': said, title: t('Odwiedzili Cię'), onClick: open },
    h('span', { class: 'house-visitors-faces', 'aria-hidden': 'true' }, visitors.slice(0, FACES).map((one) => h('span', { class: 'house-visitors-face' }, faceOf(one)))),
    news && h('span', { class: 'community-dot', 'aria-hidden': 'true' }),
  );
}

/**
 * The window with all of them, the last first and so many at a time; `visit(name)`:
 * the button to one's Chata.
 */
export function visitorsWindow(visitors, { visit }) {
  const list = h('ul', { class: 'house-visitors-list' });
  const more = h('button', { type: 'button', class: 'button button--world', onClick: () => show() });
  let shown = 0;
  function show() {
    const page = visitors.slice(shown, shown + PAGE);
    shown += page.length;
    list.append(
      ...page.map((one) =>
        h(
          'li',
          { class: `house-visitor${one.fresh ? ' is-new' : ''}` },
          h('span', { class: 'house-visitor-art', 'aria-hidden': 'true' }, figureOf(one)),
          h(
            'div',
            { class: 'house-visitor-words' },
            h('button', { type: 'button', class: 'chat-name', text: one.name, 'aria-label': t('{name}: zobacz postać', { name: one.name }), onClick: (event) => withButton(event.currentTarget, () => openProfile(one.name)) }),
            h('span', {}, one.className, ' · ', whole(t('poz. {level}', { level: formatNumber(one.level) }))),
            h('small', {}, one.fresh && [h('strong', { text: t('Nowy gość') }), ' · '], whole(whenOf(one))),
          ),
          one.house && visit(one.name),
        ),
      ),
    );
    more.textContent = t('Pokaż kolejne ({count})', { count: formatNumber(visitors.length - shown) });
    more.hidden = shown >= visitors.length;
  }
  show();
  return [h('h2', { class: 'sheet-title', text: t('Odwiedzili Cię') }), list, more];
}
