// The Sunday's fight of two Opiekunowie to watch (guild-keeper.js; src/server/
// guild-keeper-week.js, lastKeeperFight): the guild's own on the left, both on the
// field with their HP over it, a turn after a turn with its words under them, and at
// the end who won. „Pomiń” shows the end at once.

import { h } from './dom.js';
import { formatNumber } from './format.js';
import { keeperMeter, keeperPicture, keeperPixels } from './guild-keeper.js';
import { t } from './i18n.js';
import { afterSheet, openSheet } from './ui.js';

const TURN = 1300;
const SHOWN = 3;

export function openKeeperFight(fight, texts) {
  const { sides, turns, won } = fight;
  const bars = sides.map((side) => keeperMeter(100, 'keeper-meter--hp', side.name));
  const beasts = sides.map((side, index) => h('span', { class: `keeper-fighter${index ? ' keeper-fighter--other' : ''}` }, keeperPicture(side.art, 'keeper-fighter-art', side.size)));
  const lines = h('ol', { class: 'keeper-lines', 'aria-live': 'polite' });
  const end = h('p', { class: 'keeper-bonus', hidden: true, text: won ? texts.weekWon : texts.weekLost });
  const skip = h('button', { type: 'button', class: 'button button--world button--small', text: t('Pomiń'), onClick: () => finish() });
  let turn = 0;
  let timer = null;

  const set = (left) =>
    bars.forEach((bar, index) => {
      const part = Math.round((left[index] / sides[index].hp) * 1000) / 10;
      bar.setAttribute('aria-valuenow', String(Math.round(part)));
      bar.firstElementChild.style.setProperty('--part', `${part}%`);
    });
  function finish() {
    clearTimeout(timer);
    turn = turns.length;
    if (turns.length) set(turns.at(-1).left);
    lines.replaceChildren(...turns.slice(-SHOWN).map((one) => h('li', { text: one.text })));
    beasts[won ? 1 : 0].classList.add('keeper-fighter--fallen');
    end.hidden = false;
    skip.hidden = true;
  }
  function next() {
    if (turn >= turns.length) return finish();
    const { side, act, amount, left, text } = turns[turn];
    turn += 1;
    set(left);
    lines.append(h('li', { text }));
    if (lines.children.length > SHOWN) lines.firstElementChild.remove();
    const [own, foe] = [beasts[side], beasts[1 - side]];
    own.classList.remove('keeper-fighter--strikes');
    // The class begins its animation again only once the page has seen it gone.
    void own.offsetWidth;
    if (act !== 'heal') own.classList.add('keeper-fighter--strikes');
    const target = act === 'heal' ? own : foe;
    target.querySelector('.keeper-hit')?.remove();
    if (amount > 0) target.append(h('span', { class: `keeper-hit${act === 'heal' ? ' keeper-hit--heal' : ''}`, text: `${act === 'heal' ? '+' : '−'}${formatNumber(amount)}` }));
    timer = setTimeout(next, TURN);
  }

  openSheet(
    h('h2', { class: 'sheet-title', text: texts.week }),
    h(
      'div',
      { class: 'keeper-fight', vars: keeperPixels() },
      h(
        'div',
        { class: 'keeper-fight-bars' },
        sides.map((side, index) =>
          h(
            'div',
            { class: `keeper-fight-bar${index ? ' keeper-fight-bar--other' : ''}` },
            h('span', { class: 'keeper-fight-name', text: side.name }),
            bars[index],
            h('span', { class: 'keeper-fight-guild', text: side.wild ? texts.wild : side.guild }),
          ),
        ),
      ),
      h('div', { class: 'keeper-home keeper-field' }, keeperPicture('field', 'keeper-back', [320, 176]), beasts),
      lines,
      h('div', { class: 'keeper-fight-end' }, end, skip),
    ),
  );
  timer = setTimeout(next, TURN / 2);
  afterSheet(() => clearTimeout(timer));
}
