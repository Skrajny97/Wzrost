// What the fights of the Opiekunowie sound like (guild-keeper-fight.js, guild-keeper-
// night.js). Each kind has recordings of its own (the author, 31.12.2026: „trzeba chyba
// dedykowane wygenerować”): its cry as it rears up, its blow, its own move as it flies and
// as it lands, its pain and its fall (data/sounds.json, voices, `keeper-<kind>`). The
// creatures of the Nocna straż have their voices from the rest of the game.

import { playVoice, preloadVoices } from './sound.js';

// The younger, the higher its voice.
const PITCH = { baby: 1.3, young: 1.14, adult: 1, elder: 0.93 };

// The voice and the stage of a side by its picture, `<kind>-<stage>`.
const voiceOf = ({ art }) => {
  const at = art.lastIndexOf('-');
  return [`keeper-${art.slice(0, at)}`, PITCH[art.slice(at + 1)] ?? 1];
};
function heard(one, sound, delay = 0) {
  const [who, rate] = voiceOf(one);
  playVoice(who, sound, { delay, rate });
}

/** The recordings of the `sides` of a fight and of the creatures `foes`, decoded before they are heard. */
export const readySounds = (sides, foes = []) => preloadVoices([...foes, ...sides.map((side) => voiceOf(side)[0])]);

/** It rears up for its own move. */
export const soundOfCry = (one) => heard(one, 'cry');

/** A common blow, which lands in `inMs`. */
export const soundOfBlow = (one, inMs) => heard(one, 'blow', inMs / 1000);

/** Its own move, as it is sent and as it lands. */
export const soundOfMove = (one) => heard(one, 'move');
export const soundOfLanding = (one) => heard(one, 'land');

/** The one that has been hit cries out, of a common blow every other time. */
export function soundOfPain(one, always = false) {
  if (always || Math.random() < 0.5) heard(one, 'hurt', 0.12);
}

/** The last cry of the one that falls: an Opiekun's, or of a creature by its id. */
export const soundOfFall = (one) => (typeof one === 'string' ? playVoice(one, 'death') : heard(one, 'death'));
