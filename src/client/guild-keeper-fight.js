// The Sunday's fight of two Opiekunowie to watch (guild-keeper.js; src/server/
// guild-keeper-week.js, lastKeeperFight): the guild's own on the left, both on the wide
// board before the gród (keeper-stage.js) with their names and their HP in its sky, the
// words of the last move under it, and at the end who won. „Pomiń” shows the end at
// once; with the game's animations off it stands there from the beginning.

import { h } from './dom.js';
import { formatNumber } from './format.js';
import { t } from './i18n.js';
import { keeperStage } from './keeper-stage.js';
import { motionOn } from './motion.js';
import { playSound } from './sound.js';
import { afterSheet, openSheet } from './ui.js';

// The HP of a side: the bar falls at once, and the light behind it after a while.
function hpBar({ name, hp }) {
  const fill = h('span', { class: 'keeper-hp-fill' });
  const late = h('span', { class: 'keeper-hp-late' });
  const bar = h('span', { class: 'keeper-hp', role: 'meter', 'aria-label': name, 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': '100' }, late, fill);
  return {
    bar,
    set(left) {
      const part = Math.round((left / hp) * 1000) / 10;
      bar.setAttribute('aria-valuenow', String(Math.round(part)));
      for (const one of [fill, late]) one.style.setProperty('--part', `${part}%`);
    },
  };
}

export function openKeeperFight(fight, texts) {
  const { sides, turns, won } = fight;
  const stage = keeperStage(sides);
  const bars = sides.map(hpBar);
  const says = h('p', { class: 'keeper-says', 'aria-live': 'polite' });
  const end = h('p', { class: 'keeper-says keeper-says--end', hidden: true, text: won ? texts.weekWon : texts.weekLost });
  const skip = h('button', { type: 'button', class: 'button button--world button--small', text: t('Pomiń'), onClick: () => over() });
  let left = sides.map((side) => side.hp);
  let done = false;

  function show(turn) {
    left = turn.left;
    bars.forEach((bar, index) => bar.set(left[index]));
    says.textContent = turn.text;
  }
  function told() {
    done = true;
    says.hidden = true;
    end.hidden = false;
    skip.hidden = true;
    playSound(won ? 'victory' : 'defeat');
  }
  function over() {
    if (done) return;
    if (turns.length) show(turns.at(-1));
    stage.still(won);
    told();
  }
  async function play() {
    for (const turn of turns) {
      if (done) return;
      const { side, act, amount } = turn;
      // What the burn of the move before has taken by now.
      const burnt = left[side] - turn.left[side] + (act === 'heal' ? amount : 0);
      if (burnt > 0) {
        stage.smoulder(side, `−${formatNumber(burnt)}`);
        left = left.map((hp, index) => (index === side ? hp - burnt : hp));
        bars[side].set(left[side]);
      }
      await stage.turn({ side, act, amount, text: `${act === 'heal' ? '+' : '−'}${formatNumber(amount)}`, final: turn === turns.at(-1) }, () => {
        if (done) return;
        playSound(act === 'hit' ? 'hit' : act === 'heal' || act === 'shield' ? 'magic' : 'crit');
        show(turn);
      });
    }
    if (done) return;
    await stage.finish(won);
    if (!done) told();
  }

  const dialog = openSheet(
    h('h2', { class: 'sheet-title', text: texts.week }),
    h(
      'div',
      { class: 'keeper-ring' },
      stage.canvas,
      h(
        'div',
        { class: 'keeper-ring-top' },
        sides.map((side, index) =>
          h(
            'div',
            { class: `keeper-side-of${index ? ' keeper-side-of--other' : ''}` },
            h('span', { class: 'keeper-side-name', text: side.name }),
            bars[index].bar,
            h('span', { class: 'keeper-side-guild', text: side.wild ? texts.wild : side.guild }),
          ),
        ),
      ),
    ),
    h('div', { class: 'keeper-ring-end' }, says, end, skip),
  );
  const fit = () => {
    stage.fit();
    stage.paint();
  };
  window.addEventListener('resize', fit);
  afterSheet(() => {
    done = true;
    window.removeEventListener('resize', fit);
    stage.stop();
  });
  stage.ready.then(() => {
    if (!dialog.open || done) return;
    if (!motionOn()) {
      over();
      return stage.paint();
    }
    stage.start();
    return play();
  }, over);
}
