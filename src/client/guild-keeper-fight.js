// The Sunday's fight of two Opiekunowie to watch (guild-keeper.js; src/server/
// guild-keeper-week.js, lastKeeperFight): the guild's own on the left, both on the wide
// board before the gród (keeper-stage.js) with the frames of the fight round it
// (keeper-hud.js), and at the end who won. „Pomiń” shows the end at once; with the game's
// animations off it stands there from the beginning.

import { h } from './dom.js';
import { formatNumber } from './format.js';
import { t } from './i18n.js';
import { hudFace, hudPanel, hudPixels, hudPlate, hudSide, moveEmblem } from './keeper-hud.js';
import { readySounds, soundOfBlow, soundOfCry, soundOfFall, soundOfLanding, soundOfMove, soundOfPain } from './keeper-sounds.js';
import { keeperStage } from './keeper-stage.js';
import { motionOn } from './motion.js';
import { playResultMusic } from './music.js';
import { playSound } from './sound.js';
import { afterSheet, openSheet } from './ui.js';

// The kind of a form's drawing: „zelazny-wilk-adult”.
export const kindOf = (art) => art.slice(0, art.lastIndexOf('-'));

/**
 * A window with a fight on a board: what is round the board is the caller's (`hud`, in its
 * sky, and `panel` under it), and so is how it plays (`play`) and how it stands at its end
 * (`over`). `stage` is the board's (keeper-stage.js). The music is that of a report with the
 * same result (`won`).
 */
export function fightWindow({ title, won, stage, hud, panel, play, over }) {
  const skip = h('button', { type: 'button', class: 'button button--world button--small', text: t('Pomiń'), onClick: () => end() });
  let done = false;
  function end() {
    if (done) return;
    done = true;
    skip.hidden = true;
    over(true);
  }
  const quiet = playResultMusic(won ? 'success' : 'fainted');
  const ring = h('div', { class: 'keeper-ring', vars: hudPixels(360) }, stage.canvas, h('div', { class: 'keeper-hud' }, hud), panel);
  const dialog = openSheet(h('h2', { class: 'sheet-title', text: title }), ring, h('div', { class: 'keeper-ring-end' }, skip));
  const frames = () => {
    for (const [name, value] of Object.entries(hudPixels(ring.clientWidth))) ring.style.setProperty(name, value);
  };
  frames();
  const fit = () => {
    frames();
    stage.fit();
    stage.paint();
  };
  window.addEventListener('resize', fit);
  afterSheet(() => {
    done = true;
    window.removeEventListener('resize', fit);
    stage.stop();
    quiet();
  });
  stage.ready.then(async () => {
    if (!dialog.open || done) return;
    if (!motionOn()) {
      end();
      stage.paint();
      return;
    }
    stage.start();
    await play(() => done);
    if (done) return;
    done = true;
    skip.hidden = true;
    over(false);
  }, end);
}

export function openKeeperFight(fight, texts) {
  const { sides, turns, won } = fight;
  const stage = keeperStage(sides);
  readySounds(sides);
  const bars = sides.map((side, index) => hudSide({ ...side, note: side.wild ? texts.wild : side.guild, right: index === 1 }));
  const plate = hudPlate();
  const panel = hudPanel();
  let left = sides.map((side) => side.hp);

  function show(turn) {
    left = turn.left;
    bars.forEach((bar, index) => bar.set(left[index]));
    const { side, act, title, text, effects } = turn;
    const { art, move } = sides[side];
    panel.show({ art: act === 'hit' ? hudFace(sides[side], 'keeper-face--panel') : moveEmblem(kindOf(art)), title, text, effects, tones: act === 'hit' ? null : move.tones });
  }
  const [own, other] = sides;
  panel.show({ title: texts.week, text: texts.fight.versus.replace('{name}', own.name).replace('{rival}', other.name) });
  async function play(stopped) {
    for (const turn of turns) {
      if (stopped()) return;
      const { side, act, amount, title } = turn;
      // What the burn of the move before has taken by now.
      const burnt = left[side] - turn.left[side] + (act === 'heal' ? amount : 0);
      if (burnt > 0) {
        stage.smoulder(side, `−${formatNumber(burnt)}`);
        left = left.map((hp, index) => (index === side ? hp - burnt : hp));
        bars[side].set(left[side]);
      }
      if (act !== 'hit') {
        plate.show(title, sides[side].move.tones);
        soundOfCry(sides[side]);
      }
      const landed = () => {
        if (stopped()) return;
        if (act !== 'hit') soundOfLanding(sides[side]);
        if (act !== 'heal') soundOfPain(sides[1 - side], act !== 'hit');
        show(turn);
      };
      await stage.turn({ side, act, amount, text: `${act === 'heal' ? '+' : '−'}${formatNumber(amount)}`, final: turn === turns.at(-1) }, landed, (inMs) => stopped() || (act === 'hit' ? soundOfBlow(sides[side], inMs) : soundOfMove(sides[side])));
    }
    if (stopped()) return;
    soundOfFall(sides[won ? 1 : 0]);
    await stage.finish(won);
  }
  function over(skipped) {
    plate.hide();
    if (skipped) {
      if (turns.length) show(turns.at(-1));
      stage.still(won);
    }
    panel.show({ art: hudFace(sides[won ? 0 : 1], 'keeper-face--panel'), title: won ? texts.weekWon : texts.weekLost, end: true });
    playSound(won ? 'victory' : 'defeat');
  }
  fightWindow({ title: texts.week, won, stage, hud: [bars.map((bar) => bar.element), plate.element], panel: panel.element, play, over });
}
