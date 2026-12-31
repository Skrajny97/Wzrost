// Sound effects. Taps, the System and the camp are made with the Web Audio
// API. Blows, dodges and falls in the fight playback are short recordings
// (data/sounds.json, CC0 packs by Kenney), creatures and characters can have
// voices, and a sound played by name (a tab change, say) can have a
// recording in "effects"; whatever has no recording is synthesized. The
// volume is set in the settings and kept in this browser. The same audio
// context plays the background music (music.js).

import { haptic } from './native-app.js';

const VOLUME_KEY = 'insight.effectsVolume';
const OLD_SWITCH_KEY = 'wzrost.sound'; // the earlier on/off switch
// 40% at first: with the music at 100% the author found the two best balanced.
const DEFAULT_VOLUME = 40;
let context = null;
let master = null;
let noiseBuffer = null;
let volume = readVolume();
let recordings = null; // content.sounds
const buffers = new Map(); // file → its decoded sound, or the promise of it

function readVolume() {
  try {
    const stored = localStorage.getItem(VOLUME_KEY);
    if (stored !== null && Number.isFinite(Number(stored))) return clampVolume(Number(stored));
    return localStorage.getItem(OLD_SWITCH_KEY) === 'off' ? 0 : DEFAULT_VOLUME;
  } catch {
    return DEFAULT_VOLUME;
  }
}

export function clampVolume(value) {
  return Math.min(100, Math.max(0, Math.round(value)));
}

// The slider moves in even steps of loudness, not of the signal.
export function volumeGain(value) {
  return (value / 100) ** 2;
}

export const effectsVolume = () => volume;

export function setEffectsVolume(value) {
  volume = clampVolume(value);
  try {
    localStorage.setItem(VOLUME_KEY, String(volume));
  } catch {
    // Without storage the choice lasts until the page is closed.
  }
  if (master) master.gain.value = volumeGain(volume);
  // Raised from 0 with a finger on the slider: the effects get their audio
  // context now (unlockSound).
  else if (volume > 0) unlockSound();
}

// Browsers play sound only after the player has touched the page; every
// touch calls this. The audio context is made only once the effects can be
// heard: at 0% the game makes none for them, so a player listening to their
// own music has none of the game's sound in the phone's audio (the author,
// 10.11.2026, on the music off: „by można było słuchać swojej”). The music
// makes it when it plays (audioContext, music.js). Returns the audio
// context, or null.
export function unlockSound() {
  if (!context && volume === 0) return null;
  return audioContext();
}

// The audio context of the effects, the narrator and the music, made at its
// first need and woken at each. Null where the browser has none.
export function audioContext() {
  if (!context) {
    const AudioContext = window.AudioContext ?? window.webkitAudioContext;
    if (!AudioContext) return null;
    context = new AudioContext();
    master = context.createGain();
    master.gain.value = volumeGain(volume);
    // A limiter, so loud effects together never clip on a phone.
    const limiter = context.createDynamicsCompressor();
    limiter.threshold.value = -12;
    limiter.knee.value = 6;
    limiter.ratio.value = 8;
    limiter.attack.value = 0.002;
    limiter.release.value = 0.15;
    master.connect(limiter).connect(context.destination);
    loadRecordings();
  }
  // Safari also has the state "interrupted", e.g. after a phone call.
  if (context.state !== 'running') context.resume().catch(() => {});
  return context;
}

// The phone's other audio, such as the player's own music in another app,
// while the game plays none of its own (the music off or at 0%, music.js):
// the game's effects and narrator should mix with it rather than stop it
// (the author, 10.11.2026: „Opcja wyłączenia nie tylko wyciszenia
// głośności muzyki, by można było słuchać swojej.”). Best effort, platform
// by platform:
// - Safari on iPhone and iPad from iOS 16.4 (and on a Mac) has the Audio
//   Session API. navigator.audioSession.type = 'ambient' mixes the page's
//   sound with the other apps' audio, silenced by the silent switch as the
//   game's sound always was; 'auto', the default, lets a playing <audio>
//   element (the music) take over the phone's audio, as before. It is set
//   before the audio context is made, and again at each change.
// - Older iOS has no such setting: there sound made with the Web Audio API
//   alone (the effects, the narrator) mixes with other audio, and only an
//   <audio> element took the phone's audio over, which the game does not
//   make while the music is off.
// - Chrome on Android (and the app from Google Play, which runs in it) takes
//   the phone's audio focus, which pauses other music, for <audio> and
//   <video> elements, not for the Web Audio API: with the music off there is
//   no element, so the player's music plays on under the effects.
// - On a computer every app's sound mixes anyway.
// Where the API is missing or refuses, nothing changes and the sound works
// as before.
export function mixWithOtherAudio(mix) {
  try {
    const session = navigator.audioSession;
    if (!session || !('type' in session)) return;
    const type = mix ? 'ambient' : 'auto';
    if (session.type !== type) session.type = type;
  } catch {
    // As above.
  }
}

// One oscillator note. `lowpass` softens the brighter waves (triangle,
// sawtooth) into a warmer, lower sound that phone speakers still carry.
function tone({ type = 'sine', from, to = from, duration, gain = 0.2, delay = 0, attack = 0.008, lowpass }) {
  const start = context.currentTime + delay;
  const oscillator = context.createOscillator();
  const amplitude = context.createGain();
  oscillator.type = type;
  oscillator.frequency.setValueAtTime(from, start);
  oscillator.frequency.exponentialRampToValueAtTime(Math.max(1, to), start + duration);
  amplitude.gain.setValueAtTime(0.0001, start);
  amplitude.gain.exponentialRampToValueAtTime(gain, start + Math.min(attack, duration / 3));
  amplitude.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  let node = oscillator;
  if (lowpass) {
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = lowpass;
    node = oscillator.connect(filter);
  }
  node.connect(amplitude).connect(master);
  oscillator.start(start);
  oscillator.stop(start + duration + 0.02);
}

function noise({ duration, gain = 0.2, filter = 'lowpass', from = 1000, to = from, q = 1, delay = 0 }) {
  if (!noiseBuffer) {
    noiseBuffer = context.createBuffer(1, Math.round(context.sampleRate * 0.5), context.sampleRate);
    const samples = noiseBuffer.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
  }
  const start = context.currentTime + delay;
  const source = context.createBufferSource();
  source.buffer = noiseBuffer;
  const shaper = context.createBiquadFilter();
  shaper.type = filter;
  shaper.Q.value = q;
  shaper.frequency.setValueAtTime(from, start);
  shaper.frequency.exponentialRampToValueAtTime(Math.max(1, to), start + duration);
  const amplitude = context.createGain();
  amplitude.gain.setValueAtTime(gain, start);
  amplitude.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  source.connect(shaper).connect(amplitude).connect(master);
  source.start(start);
  source.stop(start + duration + 0.02);
}

// A struck bell: a few inharmonic partials that fade at their own pace.
function bell(base, { gain = 0.08, delay = 0, length = 1.1 } = {}) {
  [
    [1, 1, 1],
    [2, 0.45, 0.7],
    [2.76, 0.3, 0.5],
    [5.4, 0.1, 0.3],
  ].forEach(([ratio, level, fade]) => tone({ from: base * ratio, duration: length * fade, gain: gain * level, delay, attack: 0.004 }));
}

// A knock on wood: a short low note and a soft click of its attack.
function knock({ from = 240, gain = 0.1, delay = 0 } = {}) {
  tone({ type: 'triangle', from, to: from * 0.7, duration: 0.07, gain, delay, lowpass: 1300 });
  noise({ duration: 0.025, gain: gain * 0.25, filter: 'bandpass', from: 900, q: 1.2, delay });
}

// The crackle of a firework's sparks going out: `count` tiny snaps within
// about a second from `delay` on.
function crackle(count, gain, delay) {
  for (let at = 0; at < count; at += 1) noise({ duration: 0.018 + Math.random() * 0.02, gain: gain * (0.4 + Math.random() * 0.6), filter: 'highpass', from: 2200 + Math.random() * 1800, delay: delay + Math.random() * 0.8 });
}

// Low, soft sounds: taps are knocks on wood, the System speaks with a bell,
// blows land with a thud.
const SOUNDS = {
  tap: () => knock({ from: 250, gain: 0.09 }),
  tab: () => {
    knock({ from: 210, gain: 0.08 });
    knock({ from: 280, gain: 0.07, delay: 0.06 });
  },
  open: () => noise({ duration: 0.18, gain: 0.04, filter: 'lowpass', from: 300, to: 1000 }),
  swing: () => noise({ duration: 0.12, gain: 0.08, filter: 'bandpass', from: 450, to: 1300, q: 1.4 }),
  hit: () => {
    noise({ duration: 0.13, gain: 0.3, from: 1100, to: 180 });
    tone({ type: 'triangle', from: 170, to: 70, duration: 0.17, gain: 0.22, lowpass: 900 });
  },
  crit: () => {
    noise({ duration: 0.17, gain: 0.34, from: 1500, to: 220 });
    tone({ type: 'triangle', from: 150, to: 55, duration: 0.24, gain: 0.28, lowpass: 900 });
    // A dull clang of metal.
    tone({ type: 'triangle', from: 330, duration: 0.22, gain: 0.05, lowpass: 1600 });
    tone({ type: 'triangle', from: 497, duration: 0.18, gain: 0.035, lowpass: 1600 });
  },
  // An arrow leaves the bow (its hit is the recording "arrow").
  shot: () => {
    noise({ duration: 0.16, gain: 0.09, filter: 'bandpass', from: 1700, to: 500, q: 2.4 });
    knock({ from: 200, gain: 0.07, delay: 0.14 });
  },
  magic: () => {
    tone({ from: 200, to: 440, duration: 0.32, gain: 0.1 });
    tone({ type: 'triangle', from: 300, to: 660, duration: 0.32, gain: 0.035, lowpass: 1200 });
    noise({ duration: 0.3, gain: 0.025, filter: 'bandpass', from: 600, to: 1400, q: 3 });
  },
  dodge: () => noise({ duration: 0.15, gain: 0.07, filter: 'bandpass', from: 900, to: 320, q: 1.8 }),
  effect: () => tone({ type: 'sawtooth', from: 160, to: 120, duration: 0.22, gain: 0.05, lowpass: 650 }),
  tick: () => tone({ type: 'triangle', from: 200, to: 150, duration: 0.09, gain: 0.07, lowpass: 900 }),
  kill: () => {
    tone({ type: 'triangle', from: 130, to: 45, duration: 0.42, gain: 0.26, lowpass: 700 });
    noise({ duration: 0.3, gain: 0.1, from: 450, to: 90 });
  },
  // A short, warm fanfare, like a horn in the forest.
  victory: () =>
    [
      [196, 0, 0.18],
      [262, 0.1, 0.18],
      [330, 0.2, 0.42],
    ].forEach(([from, delay, duration]) => {
      tone({ type: 'sawtooth', from, duration, gain: 0.05, delay, attack: 0.03, lowpass: 1100 });
      tone({ from: from / 2, duration, gain: 0.05, delay, attack: 0.03 });
    }),
  defeat: () => {
    tone({ type: 'sawtooth', from: 220, to: 110, duration: 0.8, gain: 0.06, attack: 0.04, lowpass: 700 });
    tone({ from: 110, to: 82, duration: 0.9, gain: 0.07, attack: 0.05 });
  },
  system: () => {
    bell(262, { gain: 0.07 });
    bell(392, { gain: 0.06, delay: 0.14 });
  },
  // The camp: hammer knocks for a new build, a soft pick-up when a store is
  // collected, and a bell when a building is ready.
  build: () => [0, 0.17, 0.34].forEach((delay) => knock({ from: 190, gain: 0.1, delay })),
  collect: () => {
    knock({ from: 230, gain: 0.08 });
    tone({ type: 'triangle', from: 330, duration: 0.12, gain: 0.05, delay: 0.06, lowpass: 1400 });
    tone({ type: 'triangle', from: 440, duration: 0.18, gain: 0.05, delay: 0.13, lowpass: 1400 });
  },
  done: () => bell(330, { gain: 0.07, length: 0.9 }),
  // What is sold or claimed for gold, and a way opened by magic (the
  // Szczelina of the Najazdy): both were asked for with no sound of their own
  // until 24.12.2026, so they borrow the ones the game has.
  coin: () => SOUNDS.collect(),
  portal: () => playSound('magic'),
  // Fireworks (newyear.js), made here, without recordings: a rocket's hiss
  // going up, a burst (a deep boom, its echo off the hills and a crackle),
  // the same far off and soft for the others', the ticks of the last ten
  // seconds, and midnight, a big bell over a volley.
  'firework-up': () => {
    noise({ duration: 0.6, gain: 0.05, filter: 'bandpass', from: 700, to: 2600, q: 5 });
    tone({ from: 420, to: 980, duration: 0.55, gain: 0.018, attack: 0.05 });
  },
  'firework-burst': () => {
    noise({ duration: 0.34, gain: 0.34, from: 1500, to: 110 });
    tone({ type: 'triangle', from: 105, to: 38, duration: 0.5, gain: 0.3, lowpass: 600 });
    noise({ duration: 0.5, gain: 0.07, from: 420, to: 80, delay: 0.24 });
    crackle(9, 0.06, 0.3);
  },
  'firework-far': () => {
    noise({ duration: 0.4, gain: 0.05, from: 520, to: 80 });
    tone({ type: 'triangle', from: 84, to: 40, duration: 0.42, gain: 0.05, lowpass: 380 });
  },
  'firework-tick': () => {
    knock({ from: 320, gain: 0.12 });
    tone({ type: 'triangle', from: 640, duration: 0.09, gain: 0.04, lowpass: 1600 });
  },
  'firework-midnight': () => {
    bell(131, { gain: 0.16, length: 2.6 });
    bell(196, { gain: 0.08, length: 2.2, delay: 0.02 });
    [0.35, 0.62, 0.8].forEach((delay) => noise({ duration: 0.34, gain: 0.2, from: 1200, to: 100, delay }));
    crackle(14, 0.05, 0.9);
  },
  // A quest chest, when its recording of coins cannot play: a few bright bells.
  chest: () => [0, 0.07, 0.15, 0.24].forEach((delay, index) => bell(660 + index * 110, { gain: 0.04, delay, length: 0.5 })),
};

// The sounds the iPhone app answers with a tap of the phone (native-app.js):
// a reward taken, something finished.
const TAPS = { chest: 'success', done: 'success', 'evolution-transform': 'success' };

export function playSound(name) {
  if (volume > 0 && TAPS[name]) haptic(TAPS[name]);
  if (volume === 0 || !context || context.state !== 'running') return;
  try {
    const recorded = recordings?.effects?.[name];
    if (!recorded || !playRecording(recorded)) SOUNDS[name]?.();
  } catch {
    // Sound is a nicety; a failure never stops the game.
  }
}

// A skill's own recording (effects "skill-<id>" in data/sounds.json), or the
// sound named `instead` while it has none. `skillIds` may list the skills a
// second form's skill stands in with (art.js artChain), best first.
const skillEffect = (skillIds) => [skillIds].flat().map((id) => `${SKILL}${id}`).find((each) => recordings?.effects?.[each]);
export function playSkill(skillIds, instead) {
  const sound = skillEffect(skillIds) ?? instead;
  if (sound) playSound(sound);
}

// Recordings

export function setRecordings(sounds) {
  recordings = sounds;
  loadRecordings();
}

// What is decoded after the first touch. At once only the few named effects
// any screen may play (AHEAD); then, one file after another so that nothing
// waits for them, the blows and the rest of the named effects: some forty
// short files. The skills' recordings (134 by 0.8.42, most of all the
// decoded sound) and the creatures' voices wait for a fight with them
// (preloadSkills, preloadVoices): decoded all at once at every start they
// slowed the game down on phones.
const SKILL = 'skill-';
const AHEAD = ['tab', 'chest', 'swing', 'magic'];
function loadRecordings() {
  if (!recordings || !context) return;
  const effects = recordings.effects ?? {};
  for (const name of AHEAD) for (const file of effects[name]?.files ?? []) decode(file);
  const named = Object.keys(effects).filter((name) => !name.startsWith(SKILL));
  decodeInTurn([...Object.values(recordings.sounds), ...named.map((name) => effects[name])].flatMap((sound) => sound.files));
  preload(wantedSkills, [...wantedSkills], KEPT_SKILLS, skillFiles);
  preload(wantedVoices, [...wantedVoices], KEPT_VOICES, voiceFiles);
}

async function decodeInTurn(files) {
  for (const file of new Set(files)) await decode(file);
}

// Decodes ahead what `keys` name, and keeps decoded only what the newest
// `most` of all the keys asked for (`wanted`, the newest last) use.
function preload(wanted, keys, most, filesOf) {
  for (const key of keys) {
    wanted.delete(key);
    wanted.add(key);
  }
  while (wanted.size > most) {
    const oldest = wanted.values().next().value;
    wanted.delete(oldest);
    for (const file of filesOf(oldest)) buffers.delete(file);
  }
  if (!context) return;
  for (const key of keys) if (wanted.has(key)) for (const file of filesOf(key)) decode(file);
}

// The recordings of the skills of a fight, decoded ahead of its playback:
// each skill as playSkill takes it, its id or the list it stands in with.
const KEPT_SKILLS = 32;
const wantedSkills = new Set(); // the effects' names, the newest last
export function preloadSkills(skills) {
  preload(wantedSkills, new Set(skills.map(skillEffect).filter(Boolean)), KEPT_SKILLS, skillFiles);
}

const skillFiles = (name) => recordings.effects[name].files;

// The voices of the creatures and characters of a fight (by creature id or
// look), decoded ahead of its playback. Only the voices of the last few
// fights are kept decoded.
const KEPT_VOICES = 24;
const wantedVoices = new Set(); // in the order asked for, the newest last
export function preloadVoices(whos) {
  if (!recordings) return;
  preload(wantedVoices, new Set(whos.filter((who) => who && recordings.voices[who])), KEPT_VOICES, voiceFiles);
}

const voiceFiles = (who) => Object.values(recordings.voices[who] ?? {}).flatMap((voice) => voice.files);

// A recording decoded once: the sound, or the promise of it (null when it
// cannot be had).
function decode(file) {
  if (buffers.has(file)) return buffers.get(file);
  const loading = fetch(`/${file}`)
    .then((response) => {
      if (!response.ok) throw new Error(`sound ${response.status}`);
      return response.arrayBuffer();
    })
    // The callback form also works in older Safari.
    .then((data) => new Promise((resolve, reject) => context.decodeAudioData(data, resolve, reject)))
    .then((buffer) => {
      // Not kept if it was let go while it was being decoded.
      if (buffers.get(file) === loading) buffers.set(file, buffer);
      return buffer;
    })
    .catch(() => {
      if (buffers.get(file) === loading) buffers.delete(file);
      return null;
    });
  buffers.set(file, loading);
  return loading;
}

// Plays one of a sound's recordings, a little higher or lower each time.
// False when none is ready.
function playRecording(sound, { gain = 1, delay = 0, rate = 1 } = {}) {
  const ready = sound.files.map((file) => buffers.get(file)).filter((buffer) => buffer instanceof AudioBuffer);
  if (ready.length === 0) return false;
  const source = context.createBufferSource();
  source.buffer = ready[Math.floor(Math.random() * ready.length)];
  source.playbackRate.value = rate * (0.94 + Math.random() * 0.12);
  const amplitude = context.createGain();
  amplitude.gain.value = sound.gain * gain;
  source.connect(amplitude).connect(master);
  source.start(context.currentTime + delay);
  return true;
}

const canPlay = () => volume > 0 && context && context.state === 'running';

// The narrator's voice (narrator.js): one line at a time, a little louder
// than the effects it plays with. `onEnd` follows its end or its stop, and
// comes at once for a line that cannot be heard.
const NARRATION_GAIN = 2.2;
let narration = null; // { source, stopped, onEnd } of the line being read

// "Głos narratora" on the creation screen and in the settings, kept in this
// browser. Switched off, it silences the line being read.
const VOICE_KEY = 'insight.narratorVoice';
let voiceOn = readVoice();

function readVoice() {
  try {
    return localStorage.getItem(VOICE_KEY) !== 'off';
  } catch {
    return true;
  }
}

export const narratorVoiceOn = () => voiceOn;

// The voice would be heard, but the browser has not let the sound out yet:
// nothing was touched since the page opened.
export const narrationWaits = () => voiceOn && volume > 0 && context?.state !== 'running';

export function setNarratorVoice(on) {
  voiceOn = on;
  try {
    localStorage.setItem(VOICE_KEY, on ? 'on' : 'off');
  } catch {
    // Without storage the choice lasts until the page is closed.
  }
  if (!on) stopNarration();
}

export function playNarration(file, { onStart, onEnd } = {}) {
  stopNarration();
  if (!voiceOn || !canPlay()) {
    onEnd?.();
    return;
  }
  const current = { source: null, stopped: false, onEnd, file };
  narration = current;
  Promise.resolve(decode(file)).then((buffer) => {
    if (current.stopped || narration !== current) return;
    if (!buffer) {
      stopNarration();
      return;
    }
    const source = context.createBufferSource();
    source.buffer = buffer;
    const amplitude = context.createGain();
    amplitude.gain.value = NARRATION_GAIN;
    source.connect(amplitude).connect(master);
    source.onended = () => {
      if (narration === current) stopNarration();
    };
    current.source = source;
    source.start();
    onStart?.(buffer.duration);
  });
}

// A line's recording, fetched and decoded ahead of its turn.
export function preloadNarration(file) {
  if (context) decode(file);
}

export function stopNarration() {
  if (!narration) return;
  const current = narration;
  narration = null;
  current.stopped = true;
  try {
    current.source?.stop();
  } catch {
    // Already over.
  }
  // A line is read once: its decoded sound, seconds long, is let go.
  if (current.source) buffers.delete(current.file);
  current.onEnd?.();
}

// A blow lands: the recording of the attack's kind (weapon or monster), with
// a heavier layer for a critical hit.
export function playHit(kind, strong) {
  if (!canPlay()) return;
  const sound = recordings?.sounds[kind];
  try {
    if (!sound || !playRecording(sound)) {
      SOUNDS[strong ? 'crit' : 'hit']();
      return;
    }
    if (strong) playRecording(recordings.sounds.crit, { delay: 0.012 });
  } catch {
    // Sound is a nicety; a failure never stops the game.
  }
}

// A dodge or a fall, recorded where there is a recording.
export function playMoment(kind) {
  if (!canPlay()) return;
  const sound = recordings?.sounds[kind];
  try {
    if (!sound || !playRecording(sound)) SOUNDS[kind]?.();
  } catch {
    // As above.
  }
}

// A creature (by its id) or a character (by its look) cries out when hit
// ("hurt") or defeated ("death"), if it has a voice. `delay` seconds from now
// it is to be heard: a recording that swings before it hits (`lead`) starts
// so much sooner; `rate` its pitch.
export function playVoice(who, kind, { delay = 0.04, rate = 1 } = {}) {
  const voice = who && recordings?.voices[who]?.[kind];
  if (!voice || !canPlay()) return;
  try {
    playRecording(voice, { delay: Math.max(0, delay - (voice.lead ?? 0)), rate });
  } catch {
    // As above.
  }
}
