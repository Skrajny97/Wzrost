// What the fights of the Opiekunowie sound like (guild-keeper-fight.js, guild-keeper-
// night.js): the recordings the game has already, of its creatures and of the skills. Which
// of them are a kind's voice, its blow and its own move: data/keeper.json, `voice`,
// `blow.sound` and `move.sound`.

import { playHit, playMoment, playSkill, playVoice, preloadSkills, preloadVoices } from './sound.js';

/** The recordings of the `sides` of a fight and of the creatures `foes`, decoded before they are heard. */
export function readySounds(sides, foes = []) {
  preloadVoices([...foes, ...sides.flatMap(({ sounds }) => [sounds.voice, sounds.move.cry])]);
  preloadSkills(sides.flatMap(({ sounds }) => sounds.move.skill ?? []));
}

/** A kind's own move as it is sent: a skill's recording or a creature's, the wave's own. */
export function soundOfMove({ sounds: { move } }) {
  if (move.cry) playVoice(move.cry, 'death');
  else playSkill(move.skill, 'magic');
}

/** A blow as it lands: a common one by its kind, one of its own move with all its weight. */
export function soundOfBlow({ sounds }, act) {
  if (act === 'hit') playHit(sounds.blow, false);
  else if (act !== 'heal') playMoment('crit');
}

/** The one that has been hit cries out, of a common blow every other time. */
export function soundOfPain({ sounds }, always = false) {
  if (always || Math.random() < 0.5) playVoice(sounds.voice, 'hurt');
}

/** The last cry of the one that falls: an Opiekun's, or of a creature by its id. */
export const soundOfFall = (one) => playVoice(one.sounds?.voice ?? one, 'death');
