// The guild's last Nocna straż to watch (guild-keeper.js; src/server/guild-keeper-night.js,
// lastKeeperNight): its Opiekun before the gate, wave after wave out of the forest, on the
// same board and with the same frames as the Sunday's fight (guild-keeper-fight.js). The
// first waves go by quickly, the last three as they were, and then come those the guild has
// raised before, each for one wave.

import { formatNumber } from './format.js';
import { fightWindow, kindOf } from './guild-keeper-fight.js';
import { hudFace, hudPanel, hudPlate, hudSide, moveEmblem } from './keeper-hud.js';
import { keeperNight } from './keeper-stage.js';
import { pictureFrom } from './pixel-scene.js';
import { readySounds, soundOfBlow, soundOfCry, soundOfFall, soundOfLanding, soundOfMove, soundOfPain } from './keeper-sounds.js';
import { playSound } from './sound.js';

const SLOW = 3;
const PACE = { quick: 1.75, slow: 1.15 };
const filled = (text, vars) => text.replace(/\{(\w+)\}/g, (_, name) => String(vars[name] ?? ''));

/**
 * The blows of a wave as they are shown: its plain ones one after another become one.
 * @param {{ act: string, amount: number, stands: number, taken: number, left: number, effects: string[] }[]} blows
 */
export function blowsShown(blows) {
  const shown = [];
  for (const blow of blows) {
    const last = shown.at(-1);
    if (blow.act === 'hit' && last?.act === 'hit') shown[shown.length - 1] = { ...blow, amount: last.amount + blow.amount, taken: last.taken + blow.taken, effects: null };
    else shown.push(blow);
  }
  return shown;
}

export function openKeeperNight(night, texts, guild) {
  const { guard, fights, waves, raised } = night;
  const { words, move } = guard;
  const stage = keeperNight(guard);
  const pictures = new Map();
  const wavesOf = (index) => ({ foe: fights[index].foes[0], name: filled(texts.nightWave, { number: index + 1 }), note: fights[index].area, hp: fights[index].hp });
  const own = hudSide({ ...guard, note: guild });
  const other = hudSide({ ...wavesOf(0), right: true });
  const plate = hudPlate();
  const panel = hudPanel();
  panel.show({ title: wavesOf(0).name, text: wavesOf(0).note });

  async function play(stopped) {
    await Promise.all([...new Set(fights.flatMap((wave) => wave.foes))].map(async (foe) => pictures.set(foe, await pictureFrom(`art/monsters/${foe}.png`))));
    for (const one of raised) stage.bring(one);
    // The camera comes near only for the first of its own moves, and in the last waves.
    let seen = false;
    const alone = fights.filter((wave) => wave.blows.length > 0).length;
    for (const [index, wave] of fights.entries()) {
      if (stopped()) return;
      const last = index >= alone - SLOW && index < alone;
      stage.swift(last ? PACE.slow : PACE.quick);
      if (index > 0) other.change(wavesOf(index));
      // The voices of this wave and the next, and of those who come back.
      readySounds([...raised, guard], fights.slice(index, index + 2).map(({ foes }) => foes[0]));
      await stage.wave(wave.foes.map((foe) => pictures.get(foe)));
      for (const blow of last ? wave.blows : blowsShown(wave.blows)) {
        if (stopped()) return;
        const { act, amount, stands, taken, left } = blow;
        const special = act !== 'hit';
        const { title, text } = special ? words.own : words.hit;
        if (special) plate.show(title, move.tones);
        const standing = Math.ceil((stands / wave.hp) * wave.foes.length);
        const close = last || !seen;
        seen ||= special;
        // Its cry only where there is time for it.
        if (special && close) soundOfCry(guard);
        await stage.turn({ side: 0, act, amount, text: `${act === 'heal' ? '+' : '−'}${formatNumber(amount)}`, standing, quick: true, close }, () => {
          if (stopped()) return;
          if (special) soundOfLanding(guard);
          if (stands === 0) soundOfFall(wave.foes[0]);
          if (act === 'heal') own.set(left + taken);
          else other.set(stands);
          const effects = blow.effects ?? [filled(texts.fight.damage, { amount: formatNumber(amount) })];
          panel.show({ art: special ? moveEmblem(kindOf(guard.art)) : hudFace(guard, 'keeper-face--panel'), title, text, effects, tones: special ? move.tones : null });
        }, (inMs) => stopped() || (special ? soundOfMove(guard) : soundOfBlow(guard, inMs)));
        if (taken > 0 && !stopped()) await stage.bite({ text: `−${formatNumber(taken)}`, last: left === 0 }, () => {
            own.set(left);
            soundOfPain(guard, last);
          });
      }
      if (stopped()) return;
      if (index === alone - 1) await stage.leave();
      if (wave.by !== null) await returned(raised[wave.by], wave, stopped);
    }
    if (!stopped()) await stage.daybreak();
  }
  // One of those raised before, back for this wave.
  async function returned(one, wave, stopped) {
    const amount = wave.blows.at(-1)?.stands ?? wave.hp;
    stage.swift(PACE.slow);
    own.change({ ...one, note: guild, hp: 1 });
    await stage.relieve(one);
    if (stopped()) return;
    plate.show(one.title, one.move.tones);
    soundOfCry(one);
    await stage.turn({ side: 0, act: 'strike', amount, text: `−${formatNumber(amount)}`, standing: 0, quick: true }, () => {
      if (stopped()) return;
      soundOfLanding(one);
      soundOfFall(wave.foes[0]);
      other.set(0);
      panel.show({ art: hudFace(one, 'keeper-face--panel'), title: one.title, text: filled(texts.nightReturns, one), tones: one.move.tones });
    }, () => stopped() || soundOfMove(one));
    if (!stopped()) await stage.leave(620);
  }
  function over(skipped) {
    plate.hide();
    if (skipped) {
      stage.still(true);
      own.set(0);
      // The last wave as it was left: driven back by one of the raised, or still standing.
      const last = fights.at(-1);
      other.change(wavesOf(fights.length - 1));
      other.set(last.by === null ? (last.blows.at(-1)?.stands ?? last.hp) : 0);
    }
    panel.show({ art: hudFace(guard, 'keeper-face--panel'), title: filled(waves > 0 ? texts.nightOver : texts.nightLost, { waves: night.text }), effects: night.record ? [texts.nightNew] : [], end: true });
    playSound(waves > 0 ? 'victory' : 'defeat');
  }
  fightWindow({ title: texts.night, won: waves > 0, stage, hud: [own.element, other.element, plate.element], panel: panel.element, play, over });
}
