// The creatures' blows in a fight's playback (arena-fx.js). The author,
// 7.12.2026: „zwiększenie ilości rodzajów animacji ataków stworów, bo są
// powtarzalne. Pogrupujesz je jakoś sensownie i zrobisz chociaż
// kilkadziesiąt”. Every creature strikes in one of the kinds below, named by
// its attack's `fx` (data/monsters.json, data/world-bosses.json; Weles by
// its shape's): how it gets at its target (its card lunging, rearing,
// leaping or rushing; its own picture flying off its card, rolling, falling
// on its target or burrowing; or what it sends: a missile, a beam, a breath,
// a wave, something out of the sky or out of the ground) and what lands on
// the target. A blow lights its target in its tone: the attack's `fxTone`
// where the creature has one, else its element, else the kind's own. The
// numbers, "KRYTYK!", the camera, the shakes and the moment's stop stay
// arena-fx.js's. A creature without a kind of its own (an older report)
// gets one by its attack's sound or element. With the game's animations off
// a creature keeps arena-fx.js's calm moves (a short lunge and a cut, or a
// missile flying and a burst, its target lit in the tone).

import { monsterSprite } from './art.js';
import { h } from './dom.js';
import { boltArt, BROWN_FEATHER, cracksArt, curve, FANGS, FLAME, FLICKER, GLINT, LEAF, NOTES, rakesArt, SCYTHE } from './skill-fx.js';

const SVG_NS = 'http://www.w3.org/2000/svg';

// The kinds: the tone each lights its target in when the creature's attack
// has none of its own.
export const CREATURE_BLOWS = {
  // Kły (Fangs): a lunge, jaws snap shut on the target, blood flies.
  fangs: { tone: 'blood' },
  // Gryzienie (Gnawing): three quick nibbles of a rodent's incisors, chips fly.
  gnaw: { tone: 'wood' },
  // Jadowite ukąszenie (Venomous Bite): a weaving strike, two fangs sink in, venom drips.
  'venom-bite': { tone: 'poison' },
  // Wiele głów (Many Heads): each bite of a move snaps from another side.
  heads: { tone: 'poison' },
  // Paszcza (Maw): a huge maw opens over the target and slams shut.
  maw: { tone: 'blood' },
  // Wysysanie (Draining): it latches on and its target's blood streams after it home.
  drain: { tone: 'blood' },
  // Żądło (Sting): a sharp jab, the stinger stabs in, the spot swells.
  sting: { tone: 'poison' },
  // Rój (Swarm): a buzzing cloud of winged bugs (or of sparks) flies over and stings all around.
  swarm: { tone: 'gold' },
  // Szczypce (Pincers): pincers or mandibles open wide and snap shut on the target.
  pincers: { tone: 'shell' },
  // Pazury (Claws): three claw marks rake across.
  claws: { tone: 'blood' },
  // Cios łapą (Heavy Paw): it rears up, a great paw swipes down, claws out.
  maul: { tone: 'blood' },
  // Skok (Pounce): it leaps in an arc and lands on its target.
  pounce: { tone: 'blood' },
  // Szpony (Talons): it flies off its card and swoops on its target talons first.
  talons: { tone: 'physical' },
  // Dziobanie (Pecking): three quick pecks.
  peck: { tone: 'physical' },
  // Pikowanie (Dive): it flies up over its target and drops straight on it.
  plunge: { tone: 'wind' },
  // Przelot (Dart): it shoots straight through its target in a streak.
  dart: { tone: 'wind' },
  // Podmuch (Gust): beating wings send arcs of wind.
  gust: { tone: 'wind' },
  // Szarża (Charge): a long run, dust behind, a crash.
  charge: { tone: 'earth' },
  // Rogi (Horns): it rams in, its horns thrust into its target and hook out.
  gore: { tone: 'physical' },
  // Taran (Ram): it backs off and butts; stars circle its target's head.
  ram: { tone: 'physical' },
  // Tratowanie (Stomp): it rears and stamps; hoofprints and a shockwave.
  stomp: { tone: 'earth' },
  // Toczenie (Roll): it rolls at its target, spinning, and bounces back.
  roll: { tone: 'earth' },
  // Pięść (Punch): a fist drives in.
  punch: { tone: 'physical' },
  // Grzmotnięcie (Smash): it rears and swings down overhead; the ground cracks.
  smash: { tone: 'earth' },
  // Przygniecenie (Crushing Weight): it jumps up and falls on its target.
  crush: { tone: 'earth' },
  // Rzut (Throw): something thrown in a high arc.
  toss: { tone: 'earth' },
  // Chwyt (Grasp): hands rise out of the ground and clench.
  grasp: { tone: 'mud' },
  // Macki (Tentacles): tentacles reach out and wrap.
  tentacles: { tone: 'water' },
  // Duszenie (Constrict): coils wind around its target and squeeze.
  coil: { tone: 'scale' },
  // Smagnięcie (Lash): a whip-like lash cracks.
  lash: { tone: 'wood' },
  // Cięcie (Blade): a sword swung.
  blade: { tone: 'iron' },
  // Pchnięcie (Thrust): a spear thrust.
  spear: { tone: 'iron' },
  // Kosa (Scythe): a scythe sweeps across.
  scythe: { tone: 'bone' },
  // Odłamki (Shards): a fan of sharp shards.
  shards: { tone: 'glass' },
  // Strzała (Arrow): an arrow that sticks.
  arrow: { tone: 'physical' },
  // Ognista kula (Fireball): a fireball in an arc that bursts.
  fireball: { tone: 'fire' },
  // Ziejący ogień (Fire Breath): a stream of flame.
  'fire-breath': { tone: 'fire' },
  // Błędne ognie (Wisps): little flames drift over, weaving.
  wisps: { tone: 'fire' },
  // Spadająca gwiazda (Falling Star): a star falls out of the sky.
  meteor: { tone: 'fire' },
  // Chlust (Splash): a lobbed blob splats.
  splash: { tone: 'tar' },
  // Plucie (Spit): quick gobs that sizzle.
  spit: { tone: 'poison' },
  // Mroźny oddech (Frost Breath): a freezing breath; ice grows on the target.
  'frost-breath': { tone: 'frost' },
  // Lodowaty dotyk (Icy Touch): a cold touch; frost spreads from it.
  'icy-touch': { tone: 'frost' },
  // Wycie (Wail): rings of sound; the target shudders.
  wail: { tone: 'storm' },
  // Pieśń (Song): notes drift over and circle its target's head.
  song: { tone: 'dream' },
  // Piorun (Thunderbolt): lightning out of the sky.
  thunderbolt: { tone: 'lightning' },
  // Porażenie (Shock): an arc of lightning leaps across.
  shock: { tone: 'lightning' },
  // Opary (Fumes): clouds of fumes drift over and swallow.
  fumes: { tone: 'poison' },
  // Klątwa (Hex): a sigil flares under its target.
  hex: { tone: 'shadow' },
  // Pnącza (Vines): vines burst up and wrap.
  vines: { tone: 'nature' },
  // Urok (Lull): a spiral floats over and dazes.
  lull: { tone: 'dream' },
  // Strumień wody (Water Jet): a jet of water.
  'water-jet': { tone: 'water' },
  // Fala (Wave): a wave rolls and crashes.
  wave: { tone: 'water' },
  // Święte światło (Holy Light): a column of light from above.
  'holy-light': { tone: 'sacred' },
  // Promień (Ray): a beam.
  ray: { tone: 'light' },
  // Cienie (Shadows): dark tendrils creep over and rise around its target.
  shadow: { tone: 'shadow' },
  // Piasek (Sand): a stream of sand and a whirl.
  sand: { tone: 'sand' },
  // Spod ziemi (From Below): it burrows and bursts out under its target.
  burrow: { tone: 'earth' },
  // Cios z ukrycia (Ambush): it vanishes and strikes from beside its target.
  ambush: { tone: 'shadow' },
  // Sieć (Web): a sticky web lands over its target.
  web: { tone: 'silk' },
};

// The blows of the summons alone, which no creature strikes in.
const SUMMONED_BLOWS = {
  // Sople (Icicles): three spikes of ice form, dart over point first, stick in
  // the target and shatter.
  icicles: { tone: 'frost' },
};

// The creatures' own tones beside the elements' (arena-fx.js KINDS): the
// light of the flash and the specks that fly.
export const TONES = {
  blood: { glow: '#e0533f', specks: ['#ffb0a0', '#e0533f', '#9e1f2a'] },
  bone: { glow: '#e9e2cf', specks: ['#ffffff', '#efe6cf', '#c8b994'] },
  wood: { glow: '#c89a5a', specks: ['#f0d6a8', '#c89a5a', '#7a5530'] },
  iron: { glow: '#c3ccd6', specks: ['#ffffff', '#d5dde5', '#8a96a3'] },
  gold: { glow: '#f2c14e', specks: ['#fff3c4', '#f2c14e', '#b8860b'] },
  mud: { glow: '#a8844e', specks: ['#c8a978', '#8a6a3a', '#4f3a1e'] },
  tar: { glow: '#8a7a64', specks: ['#b8a890', '#6a5a46', '#3a2e22'] },
  glass: { glow: '#bfe8ff', specks: ['#ffffff', '#dff4ff', '#9fd0ef'] },
  wind: { glow: '#d8ecf2', specks: ['#ffffff', '#e6f4f8', '#b9d6df'] },
  dream: { glow: '#e6a8ff', specks: ['#ffffff', '#f2d4ff', '#c98af0'] },
  scale: { glow: '#a8b860', specks: ['#e4ecb0', '#a8b860', '#5f6a2e'] },
  shell: { glow: '#e8875a', specks: ['#ffd2b8', '#e8875a', '#8a3a1e'] },
  silk: { glow: '#f2f0e6', specks: ['#ffffff', '#f2f0e6', '#c9c4b0'] },
  sand: { glow: '#e0c48a', specks: ['#f4e4bc', '#e0c48a', '#a8864a'] },
  light: { glow: '#fff1a8', specks: ['#ffffff', '#fff6cf', '#f2d675'] },
};

// A creature without a kind of its own (an older report): by its blow's
// sound, a spell by its element.
const BY_SOUND = { bite: 'fangs', claw: 'claws', peck: 'peck', charge: 'charge', fist: 'punch', blade: 'blade', axe: 'blade', arrow: 'arrow' };
const BY_ELEMENT = { fire: 'fireball', frost: 'frost-breath', lightning: 'shock', poison: 'fumes', nature: 'vines', water: 'water-jet', sacred: 'holy-light', earth: 'crush', shadow: 'shadow' };

// The kind a unit's blow plays in: a creature's (not a summon's, not a
// character's), Weles's by the shape it is in (`shape`).
export function creatureKind(actor, shape = null) {
  if (!actor?.monsterId || actor.summon) return null;
  const named = shape ?? actor.fx;
  if (named && CREATURE_BLOWS[named]) return named;
  if (actor.strike === 'magic' || actor.sound === 'magic') return BY_ELEMENT[actor.element] ?? 'ray';
  return BY_SOUND[actor.sound] ?? 'fangs';
}

// The tone of a creature's blow, one of `palettes`' (the elements' and the
// creatures' own).
export function creatureTone(actor, kind, palettes) {
  if (actor?.fxTone && palettes[actor.fxTone]) return actor.fxTone;
  if (actor?.element && palettes[actor.element]) return actor.element;
  return (CREATURE_BLOWS[kind] ?? SUMMONED_BLOWS[kind])?.tone ?? 'physical';
}

// #384, the author (16.12.2026): „przywołańce Druida, a także wiele innych
// powinny mieć inne, dostosowane animacje, na przykład Niedźwiedź
// ugryzienie”. A summon whose skill draws no blow of its own strikes as a
// creature, by the figure on its card, its kinds in turn (`turn`, its
// blows so far): the bear bites, then swipes with its paw; the ent lashes
// with its branches, then slams down; the awakened oak's roots burst up
// and wrap, then its branches lash; the bison charges (its first blow, the
// charge that stuns), then gores; the Arkanista's elemental casts the
// element its foe is weakest to (combat.js summonActs): a ball of fire, icicles
// (the author, 27.12.2026: the frost breath „przypomina strzał armatką wodną”)
// or an arc of lightning, standing in that element (arena.js). (The wolves, the
// fourth and fifth forms' beasts and oaks, the dead and the knights keep
// their own blows, skill-fx.js.)
const HERD = { aurochs: ['charge', 'gore'], bear: ['fangs', 'maul'] };
const SUMMON_BLOWS = {
  'elemental-summon': { elemental: 'element' },
  'ent-summon': { ent: ['lash', 'smash'] },
  'bear-summon': { bear: HERD.bear },
  'oak-awakening': { oak: ['vines', 'lash'] },
  'bison-call': HERD,
  'ancient-herd': HERD,
};
const ELEMENTAL_BLOWS = { ...BY_ELEMENT, frost: 'icicles' };
export function summonKind(actor, event, turn = 0) {
  const kinds = actor?.summon ? SUMMON_BLOWS[event.skill]?.[actor.figure] : null;
  if (!kinds) return null;
  if (kinds === 'element') return ELEMENTAL_BLOWS[event.of] ?? 'ray';
  return kinds[turn % kinds.length];
}

// The recorded hit (sound.js playHit) of a summon's blow: its kind's, else
// its figure's (the summoning's own sound plays as it comes, not at every
// blow, skill-fx.js before()).
const KIND_SOUNDS = { fangs: 'bite', maul: 'claw', lash: 'fist', smash: 'fist', charge: 'charge', gore: 'charge' };
// The upiory of the Legion Nawii (2276 A) strike with their burning claws;
// until the code review (#370) they had no sound of their own since they
// took the skeletons' place.
const FIGURE_SOUNDS = { wolf: 'bite', 'alpha-wolf': 'bite', bear: 'claw', aurochs: 'charge', elk: 'charge', ent: 'fist', oak: 'fist', skeleton: 'blade', 'radiant-knight': 'blade', upior: 'claw' };
export function summonSound(actor, kind = null) {
  if (!actor?.summon) return actor?.sound;
  return (kind && KIND_SOUNDS[kind]) ?? FIGURE_SOUNDS[actor.figure];
}

// ——— The pictures (SVG, drawn in code) ———

// A rodent's incisors: two long front teeth over two short ones.
const INCISORS =
  '<svg viewBox="-50 -50 100 100" aria-hidden="true">' +
  '<g class="fx-c-jaw"><path d="M-17 -33Q0 -40 17 -33V-27Q0 -33 -17 -27Z" fill="#c9786c" stroke="#3a1a10" stroke-width="1.4" stroke-linejoin="round"/>' +
  '<path d="M-11 -30H-1V0Q-6 5 -11 0ZM1 -30H11V0Q6 5 1 0Z" fill="#fff6dc" stroke="#3a1a10" stroke-width="1.6" stroke-linejoin="round"/></g>' +
  '<g class="fx-c-jaw"><path d="M-14 31Q0 37 14 31V26Q0 31 -14 26Z" fill="#c9786c" stroke="#3a1a10" stroke-width="1.4" stroke-linejoin="round"/>' +
  '<path d="M-9 28H-1V9Q-5 4 -9 9ZM1 28H9V9Q5 4 1 9Z" fill="#fff6dc" stroke="#3a1a10" stroke-width="1.6" stroke-linejoin="round"/></g></svg>';

// A serpent's two long curved fangs, their points at (±8, 8).
const VENOM_FANGS =
  '<svg viewBox="-50 -50 100 100" aria-hidden="true"><g class="fx-c-jaw" fill="#fffaf0" stroke="#3a1a10" stroke-width="1.6" stroke-linejoin="round">' +
  '<path d="M-22 -42C-23 -20 -16 -4 -8 8C-11 -8 -11 -26 -9 -42Z"/><path d="M22 -42C23 -20 16 -4 8 8C11 -8 11 -26 9 -42Z"/></g>' +
  '<path d="M-17 -36C-17 -24 -14 -14 -10 -6M17 -36C17 -24 14 -14 10 -6" fill="none" stroke="#ffffff" stroke-width="1.2" stroke-linecap="round" opacity="0.8"/></svg>';

// A great maw: two gums with rows of teeth (shut when the upper is moved
// down 8 and the lower up 8).
const MAW = (() => {
  const row = (count, sign, length) =>
    Array.from({ length: count }, (_, k) => {
      const x = -34 + (68 * k) / (count - 1);
      const t = (x + 40) / 80;
      const y = sign * (4 + 64 * t * (1 - t));
      const long = length * (k === 1 || k === count - 2 ? 1.3 : 1);
      return `M${(x - 4.6).toFixed(1)} ${y.toFixed(1)}L${x.toFixed(1)} ${(y - sign * long).toFixed(1)}L${(x + 4.6).toFixed(1)} ${y.toFixed(1)}Z`;
    }).join('');
  const jaw = (gum, teeth) =>
    `<g class="fx-c-jaw"><path d="${gum}" fill="#6a1e22" stroke="#2a0a0c" stroke-width="1.6" stroke-linejoin="round"/>` +
    `<path d="${teeth}" fill="#fffaf0" stroke="#3a1a10" stroke-width="1.4" stroke-linejoin="round"/></g>`;
  return (
    '<svg viewBox="-50 -50 100 100" aria-hidden="true">' +
    jaw('M-47 -8Q0 -54 47 -8L40 -4Q0 -36 -40 -4Z', row(7, -1, 11)) +
    jaw('M-47 8Q0 54 47 8L40 4Q0 36 -40 4Z', row(6, 1, 9)) +
    '</svg>'
  );
})();

// A stinger, its point at the right end.
const STINGER =
  '<svg viewBox="0 -5 40 10" preserveAspectRatio="none" aria-hidden="true"><path d="M0 -4.2C14 -3.4 28 -1.4 40 0C28 1.4 14 3.4 0 4.2Z" fill="#20160a" stroke="#f6e7b8" stroke-width="1" vector-effect="non-scaling-stroke" stroke-linejoin="round"/>' +
  '<path d="M3 -1.6L30 -0.4" stroke="#ffffff" stroke-opacity="0.55" stroke-width="1" vector-effect="non-scaling-stroke" stroke-linecap="round"/></svg>';

// A claw pointing right (a crayfish's, a beetle's mandibles): its palm at
// the left and two fingers hinged on it, toothed inside, each on its pivot,
// the lower one the upper's mirror; their insides shaded, a shine along
// their backs, so it reads as hard shell.
const PINCER = (() => {
  const upper = 'M-30 -14C-14 -38 24 -34 44 -4L37 -7L33 -5L30 -10L24 -8L19 -11L14 -8C2 -10 -12 -6 -26 -2Z';
  const shade = 'M-26 -2C-12 -6 2 -10 14 -8L19 -11L24 -8L30 -10L33 -5L37 -7L44 -4C34 -16 18 -20 2 -19C-10 -18 -20 -12 -26 -2Z';
  const shine = 'M-14 -26C2 -30 18 -26 32 -14';
  // Every y of a path of absolute pairs, negated.
  const mirror = (d) => {
    let k = 0;
    return d.replace(/-?\d+(\.\d+)?/g, (number) => (k++ % 2 ? String(-Number(number)) : number));
  };
  const finger = (y, look) =>
    `<g class="fx-c-finger" style="transform-origin: -28px ${y}px"><path d="${look(upper)}" fill="currentColor"/>` +
    `<path d="${look(shade)}" fill="#3a1408" fill-opacity="0.3" stroke="none"/>` +
    `<path d="${look(shine)}" fill="none" stroke="#ffffff" stroke-opacity="0.55" stroke-width="2.2" stroke-linecap="round"/></g>`;
  const palm =
    '<path d="M-48 -16C-46 -24 -34 -24 -26 -16C-22 -8 -22 8 -26 16C-34 24 -46 24 -48 16C-50 8 -50 -8 -48 -16Z" fill="currentColor"/>' +
    '<path d="M-49 6C-46 15 -36 18 -27 12" fill="none" stroke="#3a1408" stroke-opacity="0.35" stroke-width="3.4" stroke-linecap="round"/>' +
    '<path d="M-44 -15C-40 -19 -34 -18 -31 -13" fill="none" stroke="#ffffff" stroke-opacity="0.55" stroke-width="2" stroke-linecap="round"/>';
  return (
    '<svg viewBox="-50 -50 100 100" aria-hidden="true"><g stroke="#2a140a" stroke-width="2.4" stroke-linejoin="round">' +
    finger(-6, (d) => d) +
    finger(6, mirror) +
    palm +
    '</g></svg>'
  );
})();

// A great paw, its claws up: furred toes over curved claws, dark pads.
const PAW =
  '<svg viewBox="-50 -50 100 100" aria-hidden="true"><g stroke="#1e1008" stroke-width="2" stroke-linejoin="round">' +
  '<g fill="#fff6dc" stroke="#3a2a14" stroke-width="1.2"><path d="M-30 -20Q-36 -32 -33 -42Q-28 -32 -24 -24Z"/><path d="M-13 -32Q-16 -44 -11 -50Q-8 -40 -6 -33Z"/><path d="M6 -33Q8 -44 13 -50Q16 -40 13 -32Z"/><path d="M24 -24Q30 -32 33 -42Q36 -32 30 -20Z"/></g>' +
  '<g fill="#8a5a34"><path d="M-30 4C-32 -12 -18 -22 0 -22C18 -22 32 -12 30 4C28 22 14 32 0 32C-14 32 -28 22 -30 4Z"/>' +
  '<ellipse cx="-26" cy="-17" rx="9" ry="10"/><ellipse cx="-9" cy="-27" rx="9" ry="10"/><ellipse cx="9" cy="-27" rx="9" ry="10"/><ellipse cx="26" cy="-17" rx="9" ry="10"/></g>' +
  '<g fill="#2e1a0e" stroke="none"><path d="M-16 10C-17 0 -8 -6 0 -6C8 -6 17 0 16 10C15 18 7 20 0 16C-7 20 -15 18 -16 10Z"/>' +
  '<ellipse cx="-25" cy="-16" rx="4.6" ry="5.4"/><ellipse cx="-9" cy="-26" rx="4.6" ry="5.4"/><ellipse cx="9" cy="-26" rx="4.6" ry="5.4"/><ellipse cx="25" cy="-16" rx="4.6" ry="5.4"/></g>' +
  '<path d="M-22 -2C-20 -10 -12 -15 -4 -16" fill="none" stroke="#ffffff" stroke-opacity="0.35" stroke-width="2" stroke-linecap="round"/></g></svg>';

// A bird's beak, its point to the right: a dark horn upper bill over a
// lighter lower one.
const BEAK =
  '<svg viewBox="-32 -14 64 28" aria-hidden="true"><g stroke="#1a120a" stroke-width="2" stroke-linejoin="round">' +
  '<path d="M-28 -11C-10 -12 12 -8 30 0C12 -1 -10 0 -28 1Z" fill="#5a4a3a"/>' +
  '<path d="M-28 2C-10 2 8 2 24 2C8 6 -10 9 -28 10Z" fill="#8a7458"/></g>' +
  '<path d="M-22 -7C-8 -8 6 -6 18 -2" fill="none" stroke="#ffffff" stroke-opacity="0.45" stroke-width="1.6" stroke-linecap="round"/></svg>';

// A cloven hoof's print.
const HOOF =
  '<svg viewBox="-24 -24 48 48" aria-hidden="true"><g fill="#2e2216" fill-opacity="0.92" stroke="#d8c49c" stroke-width="1.6">' +
  '<path d="M-3 -20C-14 -19 -20 -8 -19 4C-18 14 -12 20 -3 20Z"/><path d="M3 -20C14 -19 20 -8 19 4C18 14 12 20 3 20Z"/></g></svg>';

// A fist driving to the right.
const FIST =
  '<svg viewBox="-50 -50 100 100" aria-hidden="true"><g stroke="#3a2416" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round">' +
  '<path d="M-46 -12H-16V14H-46Z" fill="#9a7a56"/>' +
  '<path d="M-18 -20H20C28 -20 32 -14 32 -7V14C32 21 27 25 20 25H-12C-16 25 -18 21 -18 17Z" fill="#e6cfa8"/>' +
  '<path d="M7 -20V-5M20 -20V-5M-6 -20V-5M-18 -5H32M-18 5C-8 4 -2 8 0 15" fill="none"/></g></svg>';

// A clod, a stone or a berry, in the blow's colour.
const CLOD =
  '<svg viewBox="-12 -12 24 24" aria-hidden="true"><path d="M-9 -3C-8 -9 -1 -11 5 -9C10 -7 11 0 9 5C7 10 0 11 -5 9C-10 7 -10 2 -9 -3Z" fill="currentColor" stroke="#24180c" stroke-width="1.6" stroke-linejoin="round"/>' +
  '<path d="M-5 -5C-3 -7 0 -7.4 2.4 -6.4" fill="none" stroke="#ffffff" stroke-opacity="0.6" stroke-width="1.5" stroke-linecap="round"/><circle cx="3" cy="3" r="1.6" fill="#000000" fill-opacity="0.25"/></svg>';

// An open hand out of the ground, its fingers to clench.
const HAND =
  '<svg viewBox="-30 -42 60 84" aria-hidden="true"><g fill="currentColor" stroke="#1e140a" stroke-width="2" stroke-linejoin="round">' +
  '<g class="fx-c-fingers"><rect x="-17" y="-36" width="7.5" height="30" rx="3.7"/><rect x="-8" y="-41" width="7.5" height="35" rx="3.7"/><rect x="1" y="-40" width="7.5" height="34" rx="3.7"/><rect x="10" y="-34" width="7.5" height="28" rx="3.7"/></g>' +
  '<path d="M-18 -10H18C19 6 16 24 10 40H-10C-16 24 -19 6 -18 -10Z"/>' +
  '<path d="M-17 -2C-25 -8 -29 -16 -27 -21C-23 -20 -18 -12 -14 -8Z"/></g></svg>';

// A shard, point up.
const SHARD =
  '<svg viewBox="-7 -16 14 32" aria-hidden="true"><path d="M0 -15L5.5 -3L2.4 13L0 15L-2.4 13L-5.5 -3Z" fill="currentColor" stroke="#ffffff" stroke-opacity="0.85" stroke-width="1.2" stroke-linejoin="round"/>' +
  '<path d="M0 -11V11" stroke="#ffffff" stroke-width="1" stroke-linecap="round" opacity="0.75"/></svg>';

// An arrow pointing right, its point at the right end.
const ARROW =
  '<svg viewBox="0 -6 44 12" aria-hidden="true"><path d="M4 0H35" stroke="#7a5a32" stroke-width="2.2" stroke-linecap="round"/>' +
  '<path d="M34 -4.5L44 0L34 4.5Z" fill="#dfe4ea" stroke="#2a2a2a" stroke-width="0.9" stroke-linejoin="round"/>' +
  '<path d="M0 -4.5L5 0L0 4.5H6L10 0L6 -4.5Z" fill="#c0392b" stroke="#4a1410" stroke-width="0.7" stroke-linejoin="round"/></svg>';

// A falling star.
const STAR =
  '<svg viewBox="-20 -20 40 40" aria-hidden="true"><path d="M0 -19L4.2 -4.2L19 0L4.2 4.2L0 19L-4.2 4.2L-19 0L-4.2 -4.2Z" fill="#fff6d6"/><circle r="6" fill="#ffffff"/></svg>';

// A blob of goo, and its splat with drips running down.
const BLOB =
  '<svg viewBox="-14 -14 28 28" aria-hidden="true"><path d="M0 -12C8 -12 13 -6 12 2C11 10 4 13 -3 12C-10 11 -13 4 -12 -3C-11 -9 -6 -12 0 -12Z" fill="currentColor" stroke="#1a120a" stroke-opacity="0.7" stroke-width="1.4"/>' +
  '<ellipse cx="-4" cy="-5" rx="3.6" ry="2.4" fill="#ffffff" fill-opacity="0.55"/></svg>';
const SPLAT = (() => {
  const spots = [[0, 0, 22], [28, -6, 10], [20, 20, 9], [-4, 28, 8], [-24, 16, 10], [-30, -8, 9], [-15, -26, 10], [10, -28, 8], [33, 11, 6], [-36, 8, 5], [24, -23, 5]];
  const drips = [[-12, 18, 5, 22], [6, 20, 4, 16], [18, 14, 3.4, 18]];
  return (
    '<svg viewBox="-50 -50 100 100" aria-hidden="true"><g fill="currentColor">' +
    spots.map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}"/>`).join('') +
    drips.map(([x, y, w, l]) => `<rect x="${x - w / 2}" y="${y}" width="${w}" height="${l}" rx="${w / 2}"/>`).join('') +
    '</g><ellipse cx="-8" cy="-8" rx="8" ry="5" fill="#ffffff" fill-opacity="0.3"/></svg>'
  );
})();

// A spider's web: spokes and sagging rings.
const WEB = (() => {
  const spokes = 8;
  const at = (k, r) => {
    const angle = (k / spokes) * Math.PI * 2 + 0.2;
    return `${(Math.cos(angle) * r).toFixed(1)} ${(Math.sin(angle) * r).toFixed(1)}`;
  };
  const lines = Array.from({ length: spokes }, (_, k) => `M0 0L${at(k, 46)}`).join('');
  const rings = [12, 22, 32, 42]
    .map((r) => {
      let d = `M${at(0, r)}`;
      for (let k = 1; k <= spokes; k++) d += `Q${at(k - 0.5, r * 0.84)} ${at(k, r)}`;
      return d;
    })
    .join('');
  return `<svg viewBox="-50 -50 100 100" aria-hidden="true"><g fill="none" stroke="#f4f2ea" stroke-linecap="round"><path d="${lines}" stroke-width="1.5"/><path d="${rings}" stroke-width="1.2"/></g></svg>`;
})();

// A dazing spiral.
const SPIRAL = (() => {
  const points = Array.from({ length: 64 }, (_, k) => {
    const t = k / 63;
    const angle = t * Math.PI * 6;
    const r = 3 + t * 42;
    return `${(Math.cos(angle) * r).toFixed(1)} ${(Math.sin(angle) * r).toFixed(1)}`;
  }).join('L');
  return (
    `<svg viewBox="-50 -50 100 100" aria-hidden="true"><g fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="M${points}" stroke="currentColor" stroke-width="4.4"/>` +
    `<path d="M${points}" stroke="#ffffff" stroke-width="1.4" opacity="0.8"/></g></svg>`
  );
})();

// A hex's sigil: two rings with their marks and an eye in the middle.
const SIGIL = (() => {
  const ticks = Array.from({ length: 12 }, (_, k) => {
    const angle = (k / 12) * Math.PI * 2;
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    return `M${(c * 36).toFixed(1)} ${(s * 36).toFixed(1)}L${(c * (k % 3 ? 42 : 46)).toFixed(1)} ${(s * (k % 3 ? 42 : 46)).toFixed(1)}`;
  }).join('');
  const thorns = Array.from({ length: 3 }, (_, k) => {
    const angle = -Math.PI / 2 + (k * Math.PI * 2) / 3;
    const tip = `${(Math.cos(angle) * 30).toFixed(1)} ${(Math.sin(angle) * 30).toFixed(1)}`;
    const left = `${(Math.cos(angle - 0.5) * 16).toFixed(1)} ${(Math.sin(angle - 0.5) * 16).toFixed(1)}`;
    const right = `${(Math.cos(angle + 0.5) * 16).toFixed(1)} ${(Math.sin(angle + 0.5) * 16).toFixed(1)}`;
    return `M${left}L${tip}L${right}`;
  }).join('');
  return (
    '<svg viewBox="-50 -50 100 100" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">' +
    '<circle r="46" stroke-width="2.4"/><circle r="34" stroke-width="1.6"/>' +
    `<path d="${ticks}" stroke-width="2"/><path d="${thorns}" stroke-width="2.2"/></g>` +
    '<g class="fx-c-eye"><path d="M-13 0Q0 -10 13 0Q0 10 -13 0Z" fill="#120a1c" stroke="currentColor" stroke-width="1.8"/><circle r="3.6" fill="currentColor"/></g></svg>'
  );
})();

// A wave rolling to the right, its crest curling over.
const WAVE =
  '<svg viewBox="0 0 100 70" aria-hidden="true"><path d="M0 70V44C10 40 18 30 26 18C36 4 56 -2 72 6C84 12 90 24 86 34C80 26 70 24 62 30C54 36 56 50 66 54C76 58 90 56 100 50V70Z" fill="currentColor" stroke="#0e2a40" stroke-width="2" stroke-linejoin="round"/>' +
  '<path d="M28 20C38 8 56 4 70 10C78 14 84 22 84 30" fill="none" stroke="#ffffff" stroke-width="3" stroke-linecap="round" opacity="0.85"/>' +
  '<path d="M6 52C14 50 20 46 26 40M40 60C48 60 54 58 60 56" fill="none" stroke="#ffffff" stroke-width="2" stroke-linecap="round" opacity="0.5"/></svg>';

// An arc of wind or of sound, bulging to the right.
const ARC =
  '<svg viewBox="-50 -50 100 100" aria-hidden="true"><g fill="none" stroke-linecap="round"><path d="M-8 -38A44 44 0 0 1 -8 38" stroke="currentColor" stroke-width="6"/>' +
  '<path d="M-8 -38A44 44 0 0 1 -8 38" stroke="#ffffff" stroke-width="2" opacity="0.8"/></g></svg>';

// A bull's pair of horns, sweeping out and up to their points: pale, dark
// at the points, two growth rings at the base; the right one the left's
// mirror.
const HORNS = (() => {
  const left = 'M-4 36C-38 36 -50 6 -40 -36C-30 -8 -22 12 -2 22Z';
  // (The point: the outline's last fifth, cut across.)
  const point = 'M-43.4 -10.2C-43.3 -18.1 -42.2 -26.8 -40 -36C-36.8 -27 -33.8 -18.9 -30.6 -11.6Q-37 -7.9 -43.4 -10.2Z';
  const rings = 'M-14 35.5C-12 31 -11 27 -10.5 23.5M-24 33C-21 28 -19 24 -17.5 20';
  const shine = 'M-12 32C-32 30 -42 12 -41 -18';
  // Every x of a path of absolute pairs, negated.
  const mirror = (d) => {
    let k = 0;
    return d.replace(/-?\d+(\.\d+)?/g, (number) => (k++ % 2 ? number : String(-Number(number))));
  };
  const horn = (look) =>
    `<path d="${look(left)}" fill="#efe3c4"/><path d="${look(point)}" fill="#3e2e1a" stroke="none"/>` +
    `<path d="${look(rings)}" fill="none" stroke="#a08560" stroke-width="1.8" stroke-linecap="round"/>` +
    `<path d="${look(shine)}" fill="none" stroke="#ffffff" stroke-opacity="0.75" stroke-width="1.8" stroke-linecap="round"/>` +
    `<path d="${look(left)}" fill="none"/>`;
  return `<svg viewBox="-50 -50 100 100" aria-hidden="true"><g stroke="#2a1c0c" stroke-width="2.2" stroke-linejoin="round">${horn((d) => d)}${horn(mirror)}</g></svg>`;
})();

// A crash: rays out of a point.
const BANG = (() => {
  const rays = Array.from({ length: 10 }, (_, k) => {
    const angle = (k / 10) * Math.PI * 2 + 0.15;
    const inner = k % 2 ? 17 : 12;
    const outer = k % 2 ? 34 : 46;
    return `M${(Math.cos(angle) * inner).toFixed(1)} ${(Math.sin(angle) * inner).toFixed(1)}L${(Math.cos(angle) * outer).toFixed(1)} ${(Math.sin(angle) * outer).toFixed(1)}`;
  }).join('');
  return `<svg viewBox="-50 -50 100 100" aria-hidden="true"><g fill="none" stroke-linecap="round"><path class="fx-c-glow" d="${rays}" stroke-width="8"/><path class="fx-c-core" d="${rays}" stroke-width="3"/></g></svg>`;
})();

// A mound of earth heaved up by something under it.
const MOUND =
  '<svg viewBox="-30 -16 60 22" aria-hidden="true"><path d="M-29 6C-22 -2 -13 -13 0 -13C13 -13 22 -2 29 6Z" fill="#6b4f2a" stroke="#2a1e10" stroke-width="1.6" stroke-linejoin="round"/>' +
  '<path d="M-12 -8C-6 -11 4 -11 10 -8" fill="none" stroke="#a5865a" stroke-width="1.8" stroke-linecap="round"/><circle cx="-14" cy="2" r="2.6" fill="#4a3520"/><circle cx="12" cy="0" r="2.2" fill="#8a6a3a"/></svg>';

// A coil around a target, banded like a snake's scales (or a chain's links).
const COIL =
  '<svg viewBox="-50 -20 100 40" aria-hidden="true"><g fill="none"><ellipse rx="45" ry="13" stroke="#1a140a" stroke-width="10"/><ellipse rx="45" ry="13" stroke="currentColor" stroke-width="7"/>' +
  '<ellipse rx="45" ry="13" stroke="#000000" stroke-opacity="0.35" stroke-width="7" stroke-dasharray="3 6"/><ellipse rx="45" ry="11" stroke="#ffffff" stroke-opacity="0.35" stroke-width="1.4"/></g></svg>';

// A whirl of dots (sand), three rings of them.
const WHIRL =
  '<svg viewBox="-50 -50 100 100" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-linecap="round">' +
  '<circle r="44" stroke-width="3.4" stroke-dasharray="0.1 9"/><circle r="32" stroke-width="3" stroke-dasharray="0.1 8" opacity="0.85"/><circle r="20" stroke-width="2.6" stroke-dasharray="0.1 7" opacity="0.7"/></g></svg>';

// A crystal of ice, point up.
const ICICLE =
  '<svg viewBox="-7 -18 14 36" aria-hidden="true"><path d="M0 -17L6 -2L3 16H-3L-6 -2Z" fill="#e6f7ff" stroke="#4fa8e0" stroke-width="1.3" stroke-linejoin="round"/><path d="M0 -13V13" stroke="#ffffff" stroke-width="1" stroke-linecap="round"/></svg>';

// A spike of ice, its point to the right end: a crystal with a lit side and a
// shaded one.
const ICE_SPIKE =
  '<svg viewBox="0 -10 64 20" aria-hidden="true"><path d="M1 0L9 -8L30 -6.5L63 0L30 6.5L9 8Z" fill="#8ed0f4" stroke="#1f5f9a" stroke-width="1.8" stroke-linejoin="round"/>' +
  '<path d="M2 0L9 -7L30 -5.6L60 0Z" fill="#f4fcff"/><path d="M9 -7L18 0L9 7M30 -5.6L36 0L30 5.8" fill="none" stroke="#4fa8e0" stroke-width="1.2" stroke-linejoin="round"/>' +
  '<path d="M20 -3.4L46 -1.2" stroke="#ffffff" stroke-width="1.6" stroke-linecap="round"/></svg>';

const FROST_CRACKS = cracksArt(17, 8);
const GROUND_CRACKS = cracksArt(31, 7);
const DUST = ['#b9ab92', '#8d806b', '#6f6453'];
const BLOOD = ['#e0533f', '#b3263b', '#7a1424'];
const CHIPS = ['#f0d6a8', '#c89a5a', '#7a5530'];
const PLUMAGE = ['#8a6a45', '#c8a87a', '#5c4024', '#e8dcc4'];
const WATER = ['#ffffff', '#a8d6ff', '#4fa3e0'];
const GREENS = ['#6f9a3a', '#8bbf4a', '#5c8a2e', '#a6c45a'];

const EASE_IN = 'cubic-bezier(0.55, 0, 0.9, 0.45)';
// The time between a gnawing creature's bites, a pecking bird's pecks.
const NIBBLE = 95;
const EASE_OUT = 'cubic-bezier(0.2, 0.8, 0.3, 1)';
const deg = (radians) => (radians * 180) / Math.PI;
const lerp = (p, q, t) => ({ x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t });
const between = (low, high) => low + Math.random() * (high - low);
const xy = (point) => `${point.x.toFixed(1)} ${point.y.toFixed(1)}`;
// A piece's transform: its middle at `point` (left and top 0), turned and
// scaled about its middle.
const moved = (point, turn = 0, scale = 1, sy = scale) =>
  `translate(${point.x.toFixed(1)}px, ${point.y.toFixed(1)}px) translate(-50%, -50%) rotate(${turn.toFixed(1)}deg) scale(${scale.toFixed(3)}, ${sy.toFixed(3)})`;
// The same with the piece's right end's middle at `point` (an arrow's point).
const tipAt = (point, turn, scale = 1) => `translate(${point.x.toFixed(1)}px, ${point.y.toFixed(1)}px) translate(-50%, -50%) rotate(${turn.toFixed(1)}deg) scale(${scale}) translate(-50%, 0)`;
// A piece placed by its left and top, its middle there.
const centred = (scale = 1, turn = 0) => `translate(-50%, -50%) rotate(${turn.toFixed(1)}deg) scale(${scale})`;
// A card's own move (arena-fx.js's lunge's pose).
const pose = (x, y, scale = 1, turn = 0, sy = scale) => `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) scale(${scale.toFixed(3)}, ${sy.toFixed(3)}) rotate(${turn.toFixed(1)}deg)`;
const REST = pose(0, 0);

// `kit`: arena-fx.js's helpers (its stage and effects layer, the arena's
// animation helpers and the blows' shared pieces).
export function creatureFx(kit) {
  const { fx, stage, animate, track, later, pace, run, motion, playSound, specks, flare, ring, tint, quake, slashArc, pierce, bolts, boxOf, centerOf, pictureOf, reachOf, fireball, swing } = kit;

  const alive = (c) => c.id === run();
  const soon = (i, ms, then) =>
    later(ms).then(() => {
      if (i.id === run()) then();
    });

  function place(element, point) {
    element.style.left = `${point.x.toFixed(1)}px`;
    element.style.top = `${point.y.toFixed(1)}px`;
    return element;
  }

  // A piece of a blow on the effects layer: its picture (`html`), size and
  // colours (`color` for the picture's own, `glow` for its light).
  function piece(className, { html = '', size = 0, width = 0, height = 0, color = null, glow = null } = {}) {
    const element = h('span', { class: `fx-c ${className}`, 'aria-hidden': 'true' });
    if (html) element.innerHTML = html;
    const wide = width || size;
    const high = height || size;
    if (wide) element.style.width = `${Math.round(wide)}px`;
    if (high) element.style.height = `${Math.round(high)}px`;
    if (color) element.style.color = color;
    if (glow) element.style.setProperty('--fx', glow);
    fx.append(element);
    return element;
  }
  const gone = (element, frames, options) => animate(element, frames, options).then(() => element.remove());

  // An SVG over the whole stage, drawn in its pixels.
  function field(className, glow) {
    const width = stage.clientWidth;
    const height = stage.clientHeight;
    const element = document.createElementNS(SVG_NS, 'svg');
    element.setAttribute('class', `fx-c fx-c-field ${className}`);
    element.setAttribute('width', `${width}`);
    element.setAttribute('height', `${height}`);
    element.setAttribute('viewBox', `0 0 ${width} ${height}`);
    element.setAttribute('aria-hidden', 'true');
    if (glow) element.style.setProperty('--fx', glow);
    fx.append(element);
    return element;
  }
  // A line of it, hidden until drawn along itself (`grow`).
  function stroke(parent, d, className, width) {
    const line = document.createElementNS(SVG_NS, 'path');
    line.setAttribute('d', d);
    line.setAttribute('class', className);
    line.setAttribute('stroke-width', `${width}`);
    line.setAttribute('pathLength', '100');
    line.setAttribute('stroke-dasharray', '100 100');
    line.setAttribute('stroke-dashoffset', '100');
    parent.append(line);
    return line;
  }
  // Drawn from its start (100 → 0), taken back to it (0 → 100), or gone into
  // its end (0 → −100).
  const grow = (line, duration, delay = 0, from = 100, to = 0, easing = 'cubic-bezier(0.3, 0, 0.2, 1)') =>
    animate(line, [{ strokeDashoffset: from }, { strokeDashoffset: to }], { duration, delay, easing, fill: 'both' });

  // Inside the stage, for a piece `size` big.
  function inside(point, size) {
    const half = size / 2 + 2;
    return {
      x: Math.min(Math.max(point.x, half), Math.max(half, stage.clientWidth - half)),
      y: Math.min(Math.max(point.y, half), Math.max(half, stage.clientHeight - half)),
    };
  }

  // Where a line out of a box's middle along (ux, uy) leaves it, `out`
  // beyond.
  function edgeOf(box, ux, uy, out = 0) {
    const tx = Math.abs(ux) > 1e-3 ? box.width / 2 / Math.abs(ux) : Infinity;
    const ty = Math.abs(uy) > 1e-3 ? box.height / 2 / Math.abs(uy) : Infinity;
    const t = Math.min(tx, ty) + out;
    return { x: box.x + box.width / 2 + ux * t, y: box.y + box.height / 2 + uy * t };
  }

  // The blow's way: the cards' middles, the pictures, where a blow leaves
  // its striker's card (`mouth`, so nothing covers its own card) and where
  // it lands on its target's picture (`spot`).
  function geometry(from, to) {
    const a = centerOf(from);
    const b = centerOf(to);
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const distance = Math.hypot(dx, dy) || 1;
    const ux = dx / distance;
    const uy = dy / distance;
    const mine = pictureOf(from);
    const theirs = pictureOf(to);
    const card = boxOf(from);
    const target = boxOf(to);
    // How far a box reaches from its middle along the blow's way.
    const extentOf = (box) => Math.min(Math.abs(ux) > 1e-3 ? box.width / 2 / Math.abs(ux) : Infinity, Math.abs(uy) > 1e-3 ? box.height / 2 / Math.abs(uy) : Infinity);
    const extent = extentOf(card);
    const spot = { x: theirs.x + theirs.width / 2, y: theirs.y + theirs.height * 0.55 };
    const mouth = edgeOf(card, ux, uy, 2);
    return {
      a,
      b,
      dx,
      dy,
      distance,
      ux,
      uy,
      mine,
      theirs,
      card,
      target,
      spot,
      mouth,
      own: { x: mine.x + mine.width / 2, y: mine.y + mine.height / 2 },
      // The room between the two cards along the blow's way.
      extent,
      gap: Math.max(0, distance - extent - extentOf(target)),
      figure: Math.min(theirs.width, theirs.height),
      size: Math.min(mine.width, mine.height),
      // Which way to swing out: toward the arena's middle.
      side: spot.x < stage.clientWidth / 2 ? 1 : -1,
      n: { x: -uy, y: ux },
    };
  }

  // ——— The striker's card ———

  // A move of the card that holds where it ends until the card goes back.
  const hold = (card, frames, duration) => track(card.animate(frames, { duration: duration / pace(), easing: 'linear', fill: 'forwards' }));

  // The card back to its place from where its move left it.
  async function back(c, held, end, { duration = 340, past = null } = {}) {
    if (!alive(c)) return;
    const frames = past
      ? [{ transform: end, easing: 'ease-out' }, { transform: past, offset: 0.2, easing: 'cubic-bezier(0.3, 0, 0.4, 1.3)' }, { transform: REST }]
      : [{ transform: end, easing: 'cubic-bezier(0.3, 0, 0.4, 1)' }, { transform: REST }];
    await animate(c.from, frames, { duration });
    held?.cancel();
    if (alive(c)) c.from.classList.remove('unit--acting');
  }

  // The blow lands (arena.js's impact), the moment stops for its frames.
  async function land(c) {
    if (!alive(c)) return false;
    c.onImpact();
    await c.settle();
    return alive(c);
  }

  // How far a card goes at its target: until it touches its target's card,
  // `bite` pixels into it (its card, grown to `scale`, covers nothing of its
  // target's picture, where the blow lands), at most `reach` of the way.
  const toward = (g, reach, bite, scale) => Math.max(0, Math.min(g.distance * reach, g.gap + bite - (scale - 1) * g.extent));

  // The card's lunge at its target: a wind-up (a crouch back, a rise up or
  // a weave aside) and the dash.
  async function lunge(c, { reach = 0.62, windup = 130, dash = 150, crouch = 9, scale = 1.08, lean = 3, rise = 0, weave = 0, bite = 8 } = {}) {
    const { g, from } = c;
    from.classList.add('unit--acting');
    playSound('swing');
    const travel = toward(g, reach, bite, scale);
    const hit = { x: g.ux * travel, y: g.uy * travel };
    const tilt = g.ux >= 0 ? lean : -lean;
    const end = pose(hit.x, hit.y, scale, tilt);
    const share = windup / (windup + dash);
    const frames = [
      { transform: REST, easing: 'cubic-bezier(0.3, 0, 0.4, 1)' },
      { transform: pose(-g.ux * crouch + g.n.x * weave, -g.uy * crouch + g.n.y * weave - rise, rise ? 1.06 : 0.95, -tilt * (rise ? 2 : 1)), offset: share, easing: EASE_IN },
    ];
    if (weave) frames.push({ transform: pose(hit.x * 0.45 - g.n.x * weave, hit.y * 0.45 - g.n.y * weave, 1.02), offset: share + (1 - share) * 0.5, easing: EASE_IN });
    frames.push({ transform: end });
    const held = hold(from, frames, windup + dash);
    await held.finished.catch(() => {});
    return { held, end, hit, tilt, scale };
  }
  const past = (c, move, by = 6) => pose(move.hit.x + c.g.ux * by, move.hit.y + c.g.uy * by, move.scale - 0.02, move.tilt * 0.5);

  // A lunge, the blow and back.
  async function melee(c, options = {}) {
    const move = await lunge(c, options);
    if (!(await land(c))) return;
    await back(c, move.held, move.end, { past: options.rebound ? pose(move.hit.x - c.g.ux * 14, move.hit.y - c.g.uy * 14, 1.02, 0) : past(c, move) });
    await later(120);
  }

  // Quick bites or pecks: the blow lands with the first, two more follow
  // (`NIBBLE` ms apart).
  async function nibble(c, { reach = 0.5, bites = 3 } = {}) {
    const move = await lunge(c, { reach, windup: 90, dash: 100, crouch: 6, scale: 1.05, lean: 2, bite: 6 });
    if (!(await land(c))) return;
    const off = pose(move.hit.x - c.g.ux * 8, move.hit.y - c.g.uy * 8, move.scale - 0.03, -move.tilt);
    const frames = [{ transform: move.end }];
    for (let k = 1; k < bites; k++) {
      frames.push({ transform: off, offset: (k - 0.5) / (bites - 1), easing: EASE_IN });
      frames.push({ transform: move.end, offset: k / (bites - 1) });
    }
    const again = hold(c.from, frames, NIBBLE * (bites - 1));
    move.held.cancel();
    await again.finished.catch(() => {});
    await back(c, again, move.end, { past: past(c, move) });
    await later(100);
  }

  // A card that rears up before it comes down on its target.
  const rear = (c, { reach = 0.55, rise = 16 } = {}) => melee(c, { reach, windup: 240, dash: 120, crouch: 4, rise, scale: 1.1, lean: 3, bite: 10 });

  // A leap in an arc onto the target.
  async function leap(c, { reach = 0.64 } = {}) {
    const { g, from } = c;
    from.classList.add('unit--acting');
    playSound('swing');
    const travel = toward(g, reach, 12, 1.08);
    const hit = { x: g.ux * travel, y: g.uy * travel };
    const lift = Math.min(46, g.distance * 0.3);
    const tilt = g.ux >= 0 ? 4 : -4;
    const crouch = 130;
    const jump = 250;
    const frames = [{ transform: REST, easing: 'ease-out' }, { transform: pose(-g.ux * 5, -g.uy * 5 + 4, 1.04, -tilt, 0.86), offset: crouch / (crouch + jump) }];
    const steps = 6;
    for (let k = 1; k < steps; k++) {
      const t = k / steps;
      frames.push({ transform: pose(hit.x * t, hit.y * t - lift * 4 * t * (1 - t), 1 + 0.12 * Math.sin(Math.PI * t)), offset: (crouch + jump * t) / (crouch + jump) });
    }
    const end = pose(hit.x, hit.y, 1.08, tilt);
    frames.push({ transform: end });
    const held = hold(from, frames, crouch + jump);
    await held.finished.catch(() => {});
    if (!(await land(c))) return;
    await back(c, held, end, { past: pose(hit.x, hit.y + 3, 1.12, tilt, 0.92), duration: 380 });
    await later(120);
  }

  // A long run at the target, dust kicked up behind (a toss on its horns, a
  // butt that bounces back).
  async function rush(c, { reach = 0.72, windup = 210, dash = 150, crouch = 16, toss = false, rebound = false } = {}) {
    const { g, from } = c;
    later(windup).then(() => {
      if (!alive(c) || !motion()) return;
      // Dust kicked up behind it, and a streak along each side of its way
      // (beside its card, not over it).
      const heel = edgeOf(g.card, -g.ux, -g.uy, 2);
      specks.burst({ x: heel.x, y: heel.y, count: 7, colors: DUST, angle: Math.atan2(-g.uy, -g.ux), spread: 1, speed: [30, 90], life: [500, 820], size: [4, 7], shape: 'dust', drag: 2.2, gravity: -10 });
      const across = (Math.abs(g.n.x) * g.card.width) / 2 + (Math.abs(g.n.y) * g.card.height) / 2 + 4;
      const length = toward(g, reach, 14, 1.1) + g.extent * 0.8;
      const along = `translate(0px, -50%) rotate(${deg(Math.atan2(g.dy, g.dx)).toFixed(1)}deg)`;
      const onStage = (point) => point.x >= 2 && point.x <= stage.clientWidth - 2 && point.y >= 2 && point.y <= stage.clientHeight - 2;
      for (const side of [-1, 1]) {
        const start = { x: g.a.x + g.n.x * across * side - g.ux * g.extent * 0.6, y: g.a.y + g.n.y * across * side - g.uy * g.extent * 0.6 };
        // (Not on a side off the stage, by a card at its edge.)
        if (!onStage(start) || !onStage({ x: start.x + g.ux * length, y: start.y + g.uy * length })) continue;
        const streak = piece('fx-c-speed', { width: length, height: 2, glow: c.glow });
        place(streak, start);
        streak.style.transformOrigin = '0 50%';
        gone(streak, [{ transform: `${along} scaleX(0)`, opacity: 0.8 }, { transform: `${along} scaleX(1)`, opacity: 0.7, offset: 0.5 }, { transform: `${along} scaleX(1)`, opacity: 0 }], { duration: dash + 260, easing: 'ease-out' });
      }
    });
    const move = await lunge(c, { reach, windup, dash, crouch, scale: 1.1, lean: 4, bite: 14 });
    if (!(await land(c))) return;
    if (toss) {
      // A flick up on its horns.
      const up = pose(move.hit.x, move.hit.y - 9, move.scale, -move.tilt * 3);
      const flick = hold(from, [{ transform: move.end }, { transform: up, easing: 'ease-out' }], 130);
      move.held.cancel();
      await flick.finished.catch(() => {});
      await back(c, flick, up);
    } else {
      await back(c, move.held, move.end, { past: rebound ? pose(move.hit.x - g.ux * 16, move.hit.y - g.uy * 16, 1.02, 0) : past(c, move, 4) });
    }
    await later(120);
  }

  // A blade's or a spear's swing with its picture (arena-fx.js swing()).
  async function wield(c, weapon, { windup, dash }) {
    const { g, from, to } = c;
    from.classList.add('unit--acting');
    playSound('swing');
    const travel = toward(g, 0.5, -4, 1.08);
    const hit = { x: g.ux * travel, y: g.uy * travel };
    const windBack = { x: -g.ux * 9, y: -g.uy * 9 };
    const tilt = g.ux >= 0 ? 3 : -3;
    const end = pose(hit.x, hit.y, 1.08, tilt);
    const held = hold(from, [{ transform: REST, easing: 'cubic-bezier(0.3, 0, 0.4, 1)' }, { transform: pose(windBack.x, windBack.y, 0.95, -tilt), offset: windup / (windup + dash), easing: EASE_IN }, { transform: end }], windup + dash);
    const swung = swing({ weapon, from, to, a: g.a, b: g.b, ux: g.ux, uy: g.uy, back: windBack, hit, windup, lunge: dash, color: c.blow.kind === 'iron' ? '#f1e6cc' : c.glow });
    await held.finished.catch(() => {});
    if (!alive(c)) return;
    if (swung) c.blow.swing = swung;
    if (!(await land(c))) return;
    const through = { x: hit.x + g.ux * 7, y: hit.y + g.uy * 7 };
    await Promise.all([swung?.follow(through), back(c, held, end, { past: pose(through.x, through.y, 1.06, tilt * 0.5), duration: 380 })]);
    await later(120);
  }

  // A blow sent from the card: drawn back (a spell gathering), let go, the
  // card's recoil playing on while it flies.
  async function cast(c, { pull = 5, scale = 1.06, duration = 200, sound = 'magic', rise = 0 } = {}) {
    const { g, from } = c;
    if (sound) playSound(sound);
    if (sound === 'magic') tint(from, c.glow, 0.4, 320);
    const wound = pose(-g.ux * pull, -g.uy * pull - rise, scale);
    const letGo = pose(g.ux * 3, g.uy * 3, 1.02);
    const held = hold(from, [{ transform: REST, easing: 'ease-out' }, { transform: wound, offset: 0.72, easing: 'ease-in' }, { transform: letGo }], duration);
    await held.finished.catch(() => {});
    if (!alive(c)) return false;
    animate(from, [{ transform: letGo }, { transform: pose(-g.ux * 1.5, -g.uy * 1.5, 0.99), offset: 0.45 }, { transform: REST }], { duration: 300, easing: 'ease-out' }).then(() => held.cancel());
    return true;
  }

  // Something sent: `fly` sends it and says when it first reaches the
  // target (`arrived`) and when all of it is done.
  async function send(c, fly, options = {}) {
    if (!(await cast(c, options))) return;
    const flight = fly(c);
    await flight.arrived;
    if (!(await land(c))) return;
    await flight.done;
    await later(200);
  }

  // A piece thrown from `from` to `to` in an arc `lift` high: up, or (thrown
  // down at a target under its striker) bowing out a little toward the
  // arena's middle, so it does not fly back over its striker's card.
  function lob(element, { from, to, lift, duration, delay = 0, spin = 0, scaleFrom = 0.8, scaleTo = 1 }) {
    const steps = 10;
    const length = Math.hypot(to.x - from.x, to.y - from.y) || 1;
    let n = { x: (to.y - from.y) / length, y: -(to.x - from.x) / length };
    const down = Math.abs(n.y) < 0.35;
    if (down) {
      const middle = stage.clientWidth / 2 > (from.x + to.x) / 2 ? 1 : -1;
      if (Math.sign(n.x) !== middle) n = { x: -n.x, y: -n.y };
    } else if (n.y > 0) n = { x: -n.x, y: -n.y };
    // (A quadratic curve's apex is half way to its control point.)
    const bow = lift * (down ? 1.2 : 2);
    const mid = lerp(from, to, 0.5);
    const control = { x: Math.min(Math.max(mid.x + n.x * bow, 8), stage.clientWidth - 8), y: Math.max(-lift * 0.3, mid.y + n.y * bow) };
    const frames = Array.from({ length: steps + 1 }, (_, k) => {
      const t = k / steps;
      return { transform: moved(curve(from, control, to, t), spin * t, scaleFrom + (scaleTo - scaleFrom) * t), opacity: k === 0 ? 0 : 1 };
    });
    return animate(element, frames, { duration, delay, easing: 'linear', fill: 'both' });
  }

  // ——— The creature's own picture off its card ———

  // The picture in a card (not its level).
  const pictureIn = (card) => card.querySelector('.unit-art')?.firstElementChild ?? null;

  // Its picture flying: the card's own dims meanwhile.
  function figure(c, size, dim = true) {
    const picture = monsterSprite(c.actor.monsterId);
    if (!picture) return null;
    const element = piece('fx-c-figure', { size });
    element.append(picture);
    element.style.transform = moved(c.g.own);
    const art = pictureIn(c.from);
    // At once, so it does not look as if there were two of it.
    if (art && dim) c.dim = hold(art, [{ opacity: 1 }, { opacity: 0.15 }], 40);
    return element;
  }
  function restore(c) {
    const art = pictureIn(c.from);
    const dim = c.dim;
    c.dim = null;
    if (!art || !dim) return;
    animate(art, [{ opacity: 0.15 }, { opacity: 1 }], { duration: 200 }).then(() => dim.cancel());
  }
  const path = (from, control, to, steps = 12, power = 1) => Array.from({ length: steps + 1 }, (_, k) => curve(from, control, to, (k / steps) ** power));
  // Which way its picture (which faces right) looks flying from `from` to
  // `to`: 1 right, −1 left.
  const facing = (from, to) => (to.x < from.x - 1 ? -1 : 1);
  // The frames of its picture flying through `points` (its middle), facing
  // `face` all the way (no flip in mid-air) and tilted a little with its
  // path, at `scales`.
  const flight = (points, scales, face) =>
    points.map((point, index) => {
      const next = points[Math.min(points.length - 1, index + 1)];
      const prev = points[Math.max(0, index - 1)];
      const tilt = Math.max(-30, Math.min(30, deg(Math.atan2(next.y - prev.y, Math.abs(next.x - prev.x) || 0.001)) * 0.5));
      const scale = scales[index];
      return { transform: `translate(${point.x.toFixed(1)}px, ${point.y.toFixed(1)}px) translate(-50%, -50%) rotate(${(tilt * face).toFixed(1)}deg) scale(${(face * scale).toFixed(3)}, ${scale.toFixed(3)})` };
    });

  // It flies out in an arc and swoops on its target, then back.
  async function swoop(c) {
    const { g } = c;
    const flier = figure(c, g.size);
    if (!flier) return melee(c);
    const start = g.own;
    const head = { x: g.spot.x, y: g.spot.y - g.figure * 0.12 };
    const bend = inside({ x: (start.x + head.x) / 2 + g.side * Math.max(44, g.distance * 0.5), y: Math.min(start.y, head.y) - g.figure * 0.35 }, g.size);
    playSound('swing');
    const out = path(start, bend, head, 12, 1.3);
    await animate(flier, flight(out, out.map((_, k) => 1 + (k / 12) * 0.18), facing(start, head)), { duration: 400, easing: 'linear', fill: 'forwards' });
    if (!(await land(c))) return flier.remove();
    const bendBack = inside({ x: (start.x + head.x) / 2 - g.side * Math.max(30, g.distance * 0.35), y: Math.min(start.y, head.y) - g.figure * 0.2 }, g.size);
    const home = path(head, bendBack, start);
    await animate(flier, flight(home, home.map((_, k) => 1.18 - (k / 12) * 0.18), facing(head, start)), { duration: 400, easing: 'cubic-bezier(0.3, 0, 0.6, 1)', fill: 'forwards' });
    flier.remove();
    restore(c);
    await later(100);
  }

  // It flies up over its target, hangs there a moment and drops on it.
  async function plunge(c) {
    const { g } = c;
    const flier = figure(c, g.size);
    if (!flier) return melee(c);
    const start = g.own;
    const top = inside({ x: g.spot.x + g.side * g.figure * 0.1, y: g.theirs.y - g.figure * 0.7 }, g.size);
    const head = { x: g.spot.x, y: g.spot.y - g.figure * 0.05 };
    const bend = inside({ x: (start.x + top.x) / 2 + g.side * 34, y: Math.min(start.y, top.y) - g.size * 0.35 }, g.size);
    playSound('swing');
    const face = facing(start, head);
    const up = path(start, bend, top, 10);
    await animate(flier, flight(up, up.map(() => 1), face), { duration: 340, easing: 'ease-out', fill: 'forwards' });
    if (!alive(c)) return flier.remove();
    const hover = flight([top], [1], face)[0].transform;
    await animate(flier, [{ transform: hover }, { transform: `${hover} scale(1.08, 0.9)`, offset: 0.5 }, { transform: hover }], { duration: 120, fill: 'forwards' });
    if (!alive(c)) return flier.remove();
    const streak = piece('fx-c-speed', { width: Math.hypot(head.x - top.x, head.y - top.y), height: 3, glow: c.glow });
    place(streak, top);
    streak.style.transformOrigin = '0 50%';
    const along = `translate(0px, -50%) rotate(${deg(Math.atan2(head.y - top.y, head.x - top.x)).toFixed(1)}deg)`;
    gone(streak, [{ transform: `${along} scaleX(0)`, opacity: 0.9 }, { transform: `${along} scaleX(1)`, opacity: 0.8, offset: 0.4 }, { transform: `${along} scaleX(1)`, opacity: 0 }], { duration: 360 });
    const down = [top, lerp(top, head, 0.5), head];
    await animate(flier, flight(down, [1.02, 1.1, 1.16], face), { duration: 150, easing: 'cubic-bezier(0.6, 0, 1, 0.6)', fill: 'forwards' });
    if (!(await land(c))) return flier.remove();
    const home = path(head, inside({ x: (head.x + start.x) / 2 - g.side * 30, y: Math.min(head.y, start.y) - g.size * 0.2 }, g.size), start);
    await animate(flier, flight(home, home.map((_, k) => 1.16 - (k / 12) * 0.16), facing(head, start)), { duration: 380, easing: 'cubic-bezier(0.3, 0, 0.6, 1)', fill: 'forwards' });
    flier.remove();
    restore(c);
    await later(100);
  }

  // It shoots straight through its target and comes back to its card.
  async function dart(c) {
    const { g } = c;
    const size = g.size * 0.9;
    const flier = figure(c, size);
    if (!flier) return melee(c, { reach: 0.66, windup: 90, dash: 90 });
    const start = g.own;
    const head = g.spot;
    const beyond = inside({ x: head.x + g.ux * g.figure * 0.8, y: head.y + g.uy * g.figure * 0.8 }, size);
    playSound('swing');
    const face = facing(start, head);
    const aim = { x: start.x - g.ux * 6, y: start.y - g.uy * 6 };
    await animate(flier, flight([start, aim], [1, 0.94], face), { duration: 110, easing: 'ease-out', fill: 'forwards' });
    if (!alive(c)) return flier.remove();
    const streak = piece('fx-c-speed', { width: Math.hypot(beyond.x - aim.x, beyond.y - aim.y), height: 4, glow: c.glow });
    place(streak, aim);
    streak.style.transformOrigin = '0 50%';
    const along = `translate(0px, -50%) rotate(${deg(Math.atan2(beyond.y - aim.y, beyond.x - aim.x)).toFixed(1)}deg)`;
    gone(streak, [{ transform: `${along} scaleX(0)`, opacity: 0.9 }, { transform: `${along} scaleX(0.75)`, opacity: 0.9, offset: 0.45 }, { transform: `${along} scaleX(1)`, opacity: 0 }], { duration: 420, easing: 'ease-out' });
    await animate(flier, flight([aim, lerp(aim, head, 0.5), head], [0.96, 1, 1.04], face), { duration: 150, easing: EASE_IN, fill: 'forwards' });
    if (!(await land(c))) return flier.remove();
    await animate(
      flier,
      flight([head, lerp(head, beyond, 0.5), beyond], [1.04, 1, 0.9], face).map((frame, k) => ({ ...frame, opacity: k === 2 ? 0 : 1 })),
      { duration: 150, easing: 'ease-out', fill: 'forwards' },
    );
    flier.remove();
    restore(c);
    await later(160);
  }

  // It rolls at its target spinning, and bounces back.
  async function roll(c) {
    const { g } = c;
    const size = g.size * 0.92;
    const flier = figure(c, size);
    if (!flier) return rush(c);
    const start = g.own;
    const stop = { x: g.spot.x - g.ux * g.figure * 0.3, y: g.spot.y - g.uy * g.figure * 0.3 };
    const spin = g.ux >= 0 ? 1 : -1;
    playSound('swing');
    if (motion()) specks.trail({ from: start, to: stop, duration: 380, colors: c.colors, rate: 60, sizes: [2.4, 4], life: [360, 620], shape: c.blow.kind === 'fire' ? 'ember' : 'dust' });
    await animate(flier, [0, 0.25, 0.5, 0.75, 1].map((t) => ({ transform: moved(lerp(start, stop, t), spin * 720 * t) })), { duration: 380, easing: 'cubic-bezier(0.5, 0, 0.9, 0.6)', fill: 'forwards' });
    if (!(await land(c))) return flier.remove();
    const bounce = lerp(stop, start, 0.3);
    await animate(flier, [{ transform: moved(stop, spin * 720) }, { transform: moved({ x: bounce.x, y: bounce.y - 14 }, spin * 600), offset: 0.35 }, { transform: moved(start, spin * 360) }], { duration: 380, easing: 'ease-out', fill: 'forwards' });
    flier.remove();
    restore(c);
    await later(100);
  }

  // It jumps up high and falls on its target with all its weight.
  async function crush(c) {
    const { g } = c;
    const flier = figure(c, g.size);
    if (!flier) return rear(c);
    const start = g.own;
    const above = inside({ x: g.spot.x, y: g.theirs.y - g.size * 0.45 }, g.size);
    const head = { x: g.spot.x, y: g.spot.y - g.figure * 0.1 };
    const bend = inside({ x: (start.x + above.x) / 2, y: Math.min(start.y, above.y) - g.size * 0.5 }, g.size);
    playSound('swing');
    const up = path(start, bend, above, 8);
    await animate(flier, up.map((point, k) => ({ transform: moved(point, 0, 1 + 0.12 * (k / 8)) })), { duration: 320, easing: 'ease-out', fill: 'forwards' });
    if (!alive(c)) return flier.remove();
    await later(60);
    await animate(flier, [{ transform: moved(above, 0, 1.12) }, { transform: moved(head, 0, 1.18) }], { duration: 150, easing: 'cubic-bezier(0.6, 0, 1, 0.5)', fill: 'forwards' });
    if (!(await land(c))) return flier.remove();
    await animate(flier, [{ transform: moved(head, 0, 1.18) }, { transform: moved({ x: head.x, y: head.y + 5 }, 0, 1.3, 0.9), offset: 0.35 }, { transform: moved(head, 0, 1.12) }], { duration: 170, fill: 'forwards' });
    const home = path(head, bend, start, 8);
    await animate(flier, home.map((point, k) => ({ transform: moved(point, 0, 1.12 - 0.12 * (k / 8)) })), { duration: 330, easing: 'ease-in-out', fill: 'forwards' });
    flier.remove();
    restore(c);
    await later(100);
  }

  // It burrows into the ground, a mound runs to its target and it bursts
  // out under it.
  async function burrow(c) {
    const { g, from } = c;
    from.classList.add('unit--acting');
    playSound('swing');
    const sunk = pose(0, 8, 1, 0, 0.7);
    const sink = hold(from, [{ transform: REST, opacity: 1 }, { transform: sunk, opacity: 0.25 }], 220);
    const start = { x: g.card.x + g.card.width / 2, y: g.card.y + g.card.height - 8 };
    if (motion()) specks.burst({ x: start.x, y: start.y, count: 6, colors: DUST, angle: -Math.PI / 2, spread: 1.4, speed: [20, 60], life: [500, 800], size: [3, 6], shape: 'dust', drag: 2.4, gravity: -10 });
    await sink.finished.catch(() => {});
    if (!alive(c)) return;
    const end = { x: g.spot.x, y: g.theirs.y + g.theirs.height - 4 };
    const mound = piece('fx-c-mound', { html: MOUND, width: g.size * 0.72, height: g.size * 0.26 });
    if (motion()) specks.trail({ from: start, to: end, duration: 380, colors: DUST, rate: 40, sizes: [2.6, 4.6], life: [420, 700], shape: 'dust' });
    await animate(mound, [{ transform: moved(start, 0, 0.6), opacity: 0 }, { transform: moved(lerp(start, end, 0.15), 0, 0.9), opacity: 1, offset: 0.15 }, { transform: moved(end, 0, 1.1), opacity: 1 }], { duration: 380, easing: 'ease-in-out', fill: 'forwards' });
    if (!alive(c)) return mound.remove();
    const riser = figure(c, g.size, false);
    const low = { x: end.x, y: end.y + g.size * 0.15 };
    const high = { x: g.spot.x, y: g.spot.y - g.figure * 0.08 };
    if (riser) await animate(riser, [{ transform: moved(low, 0, 0.6, 0.3), opacity: 0 }, { transform: moved(high, 0, 1.08), opacity: 1 }], { duration: 140, easing: EASE_OUT, fill: 'forwards' });
    if (!(await land(c))) {
      riser?.remove();
      mound.remove();
      return;
    }
    gone(mound, [{ opacity: 1 }, { opacity: 0 }], { duration: 300 });
    if (riser) await gone(riser, [{ transform: moved(high, 0, 1.08), opacity: 1 }, { transform: moved(low, 0, 0.7, 0.4), opacity: 0 }], { duration: 200, easing: 'ease-in' });
    await animate(from, [{ transform: sunk, opacity: 0.25 }, { transform: REST, opacity: 1 }], { duration: 260, easing: 'ease-out' });
    sink.cancel();
    if (alive(c)) from.classList.remove('unit--acting');
    await later(100);
  }

  // It fades out of its card and strikes from beside its target.
  async function ambush(c) {
    const { g, from } = c;
    playSound('swing');
    const hidden = pose(0, 0, 0.94);
    const fade = hold(from, [{ opacity: 1, transform: REST }, { opacity: 0.12, transform: hidden }], 200);
    await fade.finished.catch(() => {});
    if (!alive(c)) return;
    const by = inside({ x: g.spot.x + g.side * (g.theirs.width * 0.5 + g.size * 0.15), y: g.spot.y }, g.size);
    const into = { x: g.spot.x + g.side * g.size * 0.12, y: g.spot.y };
    const shade = figure(c, g.size, false);
    if (shade) {
      shade.classList.add('fx-c-shade');
      shade.style.setProperty('--fx', c.glow);
      // The picture faces right: on the right of its target it turns.
      const face = g.side > 0 ? -1 : 1;
      const at = (point, scale = 1, opacity = 1) => ({ transform: `${moved(point)} scale(${face * scale}, ${scale})`, opacity });
      await animate(shade, [at(by, 0.9, 0), at(by, 1, 1)], { duration: 150, easing: 'ease-out', fill: 'forwards' });
      if (!alive(c)) return shade.remove();
      await animate(shade, [at(by, 1, 1), at(into, 1.08, 1)], { duration: 100, easing: EASE_IN, fill: 'forwards' });
      if (!(await land(c))) return shade.remove();
      await gone(shade, [at(into, 1.08, 1), at(by, 1, 0)], { duration: 220, easing: 'ease-out' });
    } else if (!(await land(c))) return;
    await animate(from, [{ opacity: 0.12, transform: hidden }, { opacity: 1, transform: REST }], { duration: 220 });
    fade.cancel();
    await later(100);
  }

  // ——— What is sent ———

  const MISSILES = {
    toss(c) {
      const rock = piece('fx-c-clod', { html: CLOD, size: c.g.figure * 0.38, color: c.glow });
      const done = lob(rock, { from: c.g.mouth, to: c.g.spot, lift: Math.min(90, c.g.distance * 0.5), duration: 420, spin: 540 }).then(() => rock.remove());
      return { arrived: done, done };
    },
    shards(c) {
      const { g } = c;
      const flights = [0, -1, 1, -2, 2].map((k) => {
        const shard = piece('fx-c-shard', { html: SHARD, width: g.figure * 0.13, height: g.figure * 0.29, color: c.glow, glow: c.glow });
        const to = { x: g.spot.x + g.n.x * k * g.figure * 0.13, y: g.spot.y + g.n.y * k * g.figure * 0.13 + Math.abs(k) * 3 };
        const from = { x: g.mouth.x + g.n.x * k * 3, y: g.mouth.y + g.n.y * k * 3 };
        const turn = deg(Math.atan2(to.y - from.y, to.x - from.x)) + 90;
        return animate(
          shard,
          [{ transform: moved(from, turn, 0.6), opacity: 0 }, { transform: moved(lerp(from, to, 0.2), turn, 0.9), opacity: 1, offset: 0.2 }, { transform: moved(to, turn, 1), opacity: 1 }],
          { duration: 250, delay: Math.abs(k) * 40, easing: 'cubic-bezier(0.4, 0, 0.9, 0.6)', fill: 'both' },
        ).then(() => shard.remove());
      });
      return { arrived: flights[0], done: Promise.all(flights) };
    },
    // Three spikes of ice: they grow in the air before their striker, aimed,
    // and dart over point first, the longest in the middle and ahead.
    icicles(c) {
      const { g } = c;
      const grown = 170;
      const flight = 210;
      const flights = [0, -1, 1].map((k) => {
        const width = g.figure * (k ? 0.56 : 0.78);
        const spike = piece('fx-c-spike', { html: ICE_SPIKE, width, height: (width * 20) / 64 });
        const to = { x: g.spot.x + g.n.x * k * g.figure * 0.2, y: g.spot.y + g.n.y * k * g.figure * 0.2 };
        const base = { x: g.mouth.x + g.n.x * k * g.figure * 0.27, y: g.mouth.y + g.n.y * k * g.figure * 0.27 };
        const way = Math.hypot(to.x - base.x, to.y - base.y) || 1;
        const start = { x: base.x + ((to.x - base.x) / way) * width * 0.9, y: base.y + ((to.y - base.y) / way) * width * 0.9 };
        const turn = deg(Math.atan2(to.y - base.y, to.x - base.x));
        const delay = Math.abs(k) * 45;
        const whole = grown + flight;
        // Splinters fall off behind it.
        const tail = { x: to.x - start.x + base.x, y: to.y - start.y + base.y };
        later(delay + grown + flight * 0.35).then(() => {
          if (alive(c) && motion()) specks.trail({ from: base, to: tail, duration: flight * 0.65, colors: ['#ffffff', '#dff4ff', '#8fd3ff'], rate: k ? 80 : 150, sizes: [1.2, 2.4], life: [200, 400], shape: 'shard' });
        });
        return animate(
          spike,
          [
            { transform: tipAt(start, turn, 0.15), opacity: 0, easing: 'cubic-bezier(0.2, 0.9, 0.3, 1.2)' },
            { transform: tipAt(start, turn), opacity: 1, offset: (grown * 0.7) / whole },
            { transform: tipAt(lerp(start, to, -0.06), turn), opacity: 1, offset: grown / whole, easing: 'cubic-bezier(0.5, 0, 0.95, 0.6)' },
            { transform: tipAt(to, turn), opacity: 1 },
          ],
          { duration: whole, delay, easing: 'linear', fill: 'both' },
        ).then(() => spike.remove());
      });
      return { arrived: flights[0], done: Promise.all(flights) };
    },
    arrow(c) {
      const { g } = c;
      const width = g.figure * 0.62;
      const arrow = piece('fx-c-arrow', { html: ARROW, width, height: (width * 12) / 44, glow: c.glow });
      const turn = deg(Math.atan2(g.spot.y - g.mouth.y, g.spot.x - g.mouth.x));
      const way = Math.hypot(g.spot.x - g.mouth.x, g.spot.y - g.mouth.y) || 1;
      const start = { x: g.mouth.x + ((g.spot.x - g.mouth.x) / way) * width * 0.6, y: g.mouth.y + ((g.spot.y - g.mouth.y) / way) * width * 0.6 };
      const done = animate(arrow, [{ transform: tipAt(start, turn), opacity: 0 }, { transform: tipAt(lerp(start, g.spot, 0.15), turn), opacity: 1, offset: 0.15 }, { transform: tipAt(g.spot, turn), opacity: 1 }], { duration: 230, easing: 'cubic-bezier(0.4, 0, 0.9, 0.6)', fill: 'forwards' }).then(() => arrow.remove());
      if (motion()) specks.trail({ from: start, to: g.spot, duration: 230, colors: ['#efe3c8', '#ffffff'], rate: 40, sizes: [0.8, 1.4], life: [160, 280], shape: 'spark' });
      return { arrived: done, done };
    },
    fireball(c) {
      const done = fireball(c.g.mouth, c.g.spot, c.id);
      return { arrived: done, done };
    },
    wisps(c) {
      const { g } = c;
      const flights = [0, 1, 2].map((k) => {
        const flame = piece('fx-c-wisp', { html: FLAME, width: g.figure * 0.3, height: g.figure * 0.42, glow: c.glow });
        const amp = [14, -18, 10][k];
        const waves = [1.5, 1, 2][k];
        const to = { x: g.spot.x + g.n.x * (k - 1) * g.figure * 0.22, y: g.spot.y + g.n.y * (k - 1) * g.figure * 0.22 - g.figure * 0.05 };
        const steps = 10;
        const frames = Array.from({ length: steps + 1 }, (_, s) => {
          const t = s / steps;
          const at = lerp(g.mouth, to, t);
          const off = Math.sin(t * Math.PI * waves) * amp * (1 - t * 0.4);
          return { transform: moved({ x: at.x + g.n.x * off, y: at.y + g.n.y * off }, Math.sin(t * 11 + k * 2) * 9, 0.6 + 0.4 * t), opacity: s === 0 ? 0 : 1 };
        });
        return animate(flame, frames, { duration: 460 + k * 60, delay: k * 80, easing: 'linear', fill: 'both' }).then(() => flame.remove());
      });
      if (motion()) specks.trail({ from: g.mouth, to: g.spot, duration: 560, colors: c.colors, rate: 50, sizes: [1.2, 2.4], life: [260, 460], shape: 'ember' });
      return { arrived: flights[0], done: Promise.all(flights) };
    },
    splash(c) {
      const blob = piece('fx-c-blob', { html: BLOB, size: c.g.figure * 0.38, color: c.glow });
      const done = lob(blob, { from: c.g.mouth, to: c.g.spot, lift: Math.min(70, c.g.distance * 0.4), duration: 400, spin: 220, scaleFrom: 0.6, scaleTo: 1.1 }).then(() => blob.remove());
      return { arrived: done, done };
    },
    spit(c) {
      const { g } = c;
      const flights = [0, 1, 2].map((k) => {
        const drop = piece('fx-c-blob', { html: BLOB, size: g.figure * (0.27 - k * 0.04), color: c.glow });
        const to = { x: g.spot.x + (k - 1) * g.figure * 0.16, y: g.spot.y + (k % 2) * 6 - 3 };
        return lob(drop, { from: g.mouth, to, lift: Math.min(30, g.distance * 0.16), duration: 240, delay: k * 75, spin: 120, scaleFrom: 0.6, scaleTo: 1 }).then(() => drop.remove());
      });
      return { arrived: flights[0], done: Promise.all(flights) };
    },
    song(c) {
      const { g } = c;
      const flights = [0, 1, 2, 3].map((k) => {
        const note = piece('fx-c-note', { html: NOTES[k % 2], size: g.figure * 0.36, color: '#fffaf0', glow: c.glow });
        const to = { x: g.spot.x + g.n.x * (k - 1.5) * g.figure * 0.17, y: g.spot.y + g.n.y * (k - 1.5) * g.figure * 0.17 - g.figure * 0.12 };
        const steps = 10;
        const frames = Array.from({ length: steps + 1 }, (_, s) => {
          const t = s / steps;
          const at = lerp(g.mouth, to, t);
          const bob = Math.sin(t * Math.PI * 2 + k) * 10;
          return { transform: moved({ x: at.x + g.n.x * bob, y: at.y + g.n.y * bob - Math.sin(t * Math.PI) * 10 }, Math.sin(t * 8 + k) * 12, 0.6 + 0.4 * t), opacity: s === 0 ? 0 : 1 };
        });
        return animate(note, frames, { duration: 560, delay: k * 90, easing: 'linear', fill: 'both' }).then(() => note.remove());
      });
      return { arrived: flights[0], done: Promise.all(flights) };
    },
    fumes(c) {
      const { g } = c;
      const flights = [0, 1, 2, 3, 4].map((k) => {
        const puff = piece('fx-c-puff', { size: g.figure * 0.52, glow: c.glow });
        const to = { x: g.spot.x + between(-0.24, 0.24) * g.figure, y: g.spot.y + between(-0.2, 0.14) * g.figure };
        return animate(
          puff,
          [
            { transform: moved(g.mouth, 0, 0.3), opacity: 0 },
            { transform: moved(lerp(g.mouth, to, 0.3), 0, 0.6), opacity: 0.85, offset: 0.25 },
            { transform: moved(to, 0, 1.1), opacity: 0.8, offset: 0.7 },
            { transform: moved({ x: to.x, y: to.y - 8 }, 0, 1.35), opacity: 0 },
          ],
          { duration: 760, delay: k * 70, easing: 'ease-out', fill: 'both' },
        ).then(() => puff.remove());
      });
      return { arrived: later(500), done: Promise.all(flights) };
    },
    lull(c) {
      const { g } = c;
      const spiral = piece('fx-c-spiral', { html: SPIRAL, size: g.figure * 0.62, color: c.glow, glow: c.glow });
      const steps = 8;
      const frames = Array.from({ length: steps + 1 }, (_, s) => {
        const t = s / steps;
        const at = lerp(g.mouth, g.spot, t);
        const sway = Math.sin(t * Math.PI * 2) * 12;
        return { transform: moved({ x: at.x + g.n.x * sway, y: at.y + g.n.y * sway }, 540 * t, 0.35 + 0.65 * t), opacity: s === 0 ? 0 : 1 };
      });
      const done = animate(spiral, frames, { duration: 480, easing: 'ease-in-out', fill: 'forwards' }).then(() => spiral.remove());
      return { arrived: done, done };
    },
    web(c) {
      const ball = piece('fx-c-web fx-c-web--ball', { html: WEB, size: c.g.figure * 0.46 });
      const done = lob(ball, { from: c.g.mouth, to: c.g.spot, lift: Math.min(50, c.g.distance * 0.28), duration: 360, spin: 360, scaleFrom: 0.6, scaleTo: 1 }).then(() => ball.remove());
      return { arrived: done, done };
    },
  };

  // A swarm flying over in a buzzing cloud and circling its target.
  async function swarm(c) {
    const { g, from } = c;
    playSound('swing');
    await animate(from, [0, 2, -2, 2, -2, 1, 0].map((x) => ({ transform: pose(x, 0) })), { duration: 200 });
    if (!alive(c)) return;
    const flight = 900;
    const offsets = [0, 0.22, 0.42, 0.56, 0.7, 0.85, 1];
    // Bugs with wings, or (a swarm of sparks, of stars) specks of light.
    const lights = ['fire', 'light', 'lightning', 'sacred'].includes(c.blow.kind);
    const bugs = Array.from({ length: 12 }, (_, k) => {
      const bug = piece(lights ? 'fx-c-bug fx-c-bug--glow' : 'fx-c-bug', { glow: c.glow });
      const start = { x: g.mouth.x + between(-10, 10), y: g.mouth.y + between(-6, 6) };
      const points = [start];
      for (const t of [0.35, 0.7]) {
        const at = lerp(start, g.spot, t);
        const off = between(-22, 22);
        points.push({ x: at.x + g.n.x * off, y: at.y + g.n.y * off });
      }
      const r = g.figure * 0.4;
      for (let s = 0; s < 4; s++) {
        const angle = between(0, Math.PI * 2);
        const far = between(0.3, 1);
        points.push({ x: g.spot.x + Math.cos(angle) * r * far, y: g.spot.y + Math.sin(angle) * r * far });
      }
      return animate(bug, points.map((point, s) => ({ transform: moved(point), opacity: s === 0 || s === points.length - 1 ? 0 : 1, offset: offsets[s] })), { duration: flight, delay: k * 18, easing: 'linear', fill: 'both' }).then(() => bug.remove());
    });
    await later(flight * 0.5);
    if (!(await land(c))) return;
    await Promise.all(bugs);
    await later(80);
  }

  // Beating wings (or a cry): arcs of wind (or of sound) fly at the target.
  async function arcs(c, { cry = false } = {}) {
    const { g, from } = c;
    playSound(cry ? 'magic' : 'swing');
    if (cry) tint(from, c.glow, 0.4, 320);
    const beat = cry ? [REST, pose(0, 0, 1.1), REST, pose(0, 0, 1.1), REST] : [REST, pose(0, -3, 1.08, 0, 0.94), pose(0, 0, 0.96, 0, 1.04), pose(0, -3, 1.08, 0, 0.94), REST];
    await animate(from, beat.map((transform) => ({ transform })), { duration: 300 });
    if (!alive(c)) return;
    const turn = deg(Math.atan2(g.spot.y - g.mouth.y, g.spot.x - g.mouth.x));
    const travel = 380;
    const waves = [0, 1, 2].map((k) => {
      const arc = piece(cry ? 'fx-c-cry' : 'fx-c-gust', { html: ARC, size: g.figure * (cry ? 0.8 : 0.7), color: c.glow, glow: c.glow });
      return animate(
        arc,
        [
          { transform: moved(g.mouth, turn, 0.4), opacity: 0 },
          { transform: moved(lerp(g.mouth, g.spot, 0.3), turn, 0.7), opacity: 0.9, offset: 0.25 },
          { transform: moved(g.spot, turn, 1.1), opacity: 0.75, offset: 0.85 },
          { transform: moved(lerp(g.mouth, g.spot, 1.05), turn, 1.2), opacity: 0 },
        ],
        { duration: travel, delay: k * 85, easing: 'ease-in', fill: 'both' },
      ).then(() => arc.remove());
    });
    if (!cry && motion()) specks.trail({ from: g.mouth, to: g.spot, duration: 420, colors: c.colors, rate: 70, sizes: [1.2, 2.2], life: [300, 520], shape: 'mote' });
    await later(travel * 0.85);
    if (!(await land(c))) return;
    await Promise.all(waves);
    await later(140);
  }

  // A breath: a stream of puffs from the striker's mouth over its target.
  async function breath(c) {
    if (!(await cast(c, { pull: 6, duration: 220 }))) return;
    const { g } = c;
    const count = 12;
    const every = 32;
    const travel = 300;
    const puffs = Array.from({ length: count }, (_, k) => {
      const puff = piece('fx-c-breath', { size: g.figure * 0.62, glow: c.glow });
      const spread = between(-0.2, 0.2) * g.figure;
      const to = { x: g.spot.x + g.n.x * spread, y: g.spot.y + g.n.y * spread };
      return animate(
        puff,
        [
          { transform: moved(g.mouth, 0, 0.18), opacity: 0 },
          { transform: moved(lerp(g.mouth, to, 0.15), 0, 0.3), opacity: 0.95, offset: 0.12 },
          { transform: moved(to, between(0, 90), 0.9), opacity: 0.85, offset: 0.85 },
          { transform: moved(lerp(g.mouth, to, 1.06), 0, 1.05), opacity: 0 },
        ],
        { duration: travel, delay: k * every, easing: 'ease-out', fill: 'both' },
      ).then(() => puff.remove());
    });
    if (motion()) specks.trail({ from: g.mouth, to: g.spot, duration: count * every + travel * 0.6, colors: c.colors, rate: 90, sizes: [1.4, 2.8], life: [260, 480], shape: c.blow.kind === 'frost' ? 'mote' : 'ember' });
    await later(travel * 0.85);
    if (!(await land(c))) return;
    await Promise.all(puffs);
    await later(160);
  }

  // A beam out of the striker at its target (a ray, a jet of water), or an
  // arc of lightning leaping across.
  async function beam(c, kind) {
    if (!(await cast(c, { pull: 4 }))) return;
    const { g } = c;
    const from = g.mouth;
    const to = g.spot;
    if (kind === 'shock') {
      const zap = () => {
        const made = boltArt(from, to, { jag: 1.1, forks: 1 });
        const bolt = h('span', { class: 'fx-zap', 'aria-hidden': 'true' });
        bolt.style.setProperty('--fx', c.glow);
        bolt.innerHTML = made.html;
        fx.append(place(bolt, made));
        gone(bolt, FLICKER, { duration: 260 });
      };
      zap();
      await later(40);
      if (!(await land(c))) return;
      zap();
      await later(100);
      if (alive(c)) zap();
      await later(300);
      return;
    }
    const wet = kind === 'water-jet';
    const length = Math.hypot(to.x - from.x, to.y - from.y);
    const turn = deg(Math.atan2(to.y - from.y, to.x - from.x));
    const ray = piece(`fx-c-ray${wet ? ' fx-c-ray--water' : ''}`, { width: length, height: wet ? Math.max(9, g.figure * 0.15) : Math.max(8, g.figure * 0.13), glow: c.glow });
    place(ray, from);
    ray.style.transformOrigin = '0 50%';
    const at = (sx, sy = 1) => `translate(0px, -50%) rotate(${turn.toFixed(1)}deg) scale(${sx}, ${sy})`;
    const reach = wet ? 170 : 110;
    animate(ray, [{ transform: at(0, 0.6) }, { transform: at(1, 1) }], { duration: reach, easing: 'ease-in', fill: 'forwards' });
    if (motion()) specks.trail({ from, to, duration: reach + 240, colors: wet ? WATER : c.colors, rate: wet ? 80 : 40, sizes: [1, 2.2], life: [240, 440], shape: wet ? 'ember' : 'mote' });
    await later(reach);
    if (!(await land(c))) return ray.remove();
    await gone(
      ray,
      wet
        ? [{ transform: at(1, 1), opacity: 1 }, { transform: at(1, 0.75), offset: 0.25 }, { transform: at(1, 1.12), offset: 0.5 }, { transform: at(1, 0.85), opacity: 0.9, offset: 0.75 }, { transform: at(1, 0.2), opacity: 0 }]
        : [{ transform: at(1, 1), opacity: 1 }, { transform: at(1, 1.5), opacity: 0.75, offset: 0.2 }, { transform: at(1, 0.9), opacity: 1, offset: 0.45 }, { transform: at(1, 0.3), opacity: 0 }],
      { duration: wet ? 340 : 300 },
    );
    await later(140);
  }

  // Whether the straight way from `a` to `b` passes over a box grown by
  // `margin` all round (Liang and Barsky's clipping).
  function crosses(a, b, box, margin = 0) {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const edges = [
      [-dx, a.x - (box.x - margin)],
      [dx, box.x + box.width + margin - a.x],
      [-dy, a.y - (box.y - margin)],
      [dy, box.y + box.height + margin - a.y],
    ];
    let from = 0;
    let to = 1;
    for (const [p, q] of edges) {
      if (p === 0) {
        if (q < 0) return false;
        continue;
      }
      if (p < 0) from = Math.max(from, q / p);
      else to = Math.min(to, q / p);
      if (from > to) return false;
    }
    return true;
  }

  // The strikers' cards lifted over the blows (behind()), till their blow is
  // over or the fight is let go (reset()).
  const lifted = new Set();

  // A blow out of the sky whose way down (from `sky` to its target, `wide`
  // pixels either side) would pass over its striker's own card, standing
  // over its target: it goes behind that card instead.
  function behind(c, sky, wide) {
    if (!crosses(sky, c.g.spot, c.g.card, wide)) return;
    c.from.classList.add('unit--over');
    lifted.add(c.from);
  }

  function lower(card) {
    card.classList.remove('unit--over');
    lifted.delete(card);
  }

  // Out of the sky onto the target: a bolt of lightning, a column of light
  // or a falling star.
  async function above(c, kind) {
    if (!(await cast(c, { pull: 2, rise: 6, duration: 240 }))) return;
    try {
      await fromSky(c, kind);
    } finally {
      lower(c.from);
    }
  }

  async function fromSky(c, kind) {
    const { g } = c;
    if (kind === 'thunderbolt') {
      await later(80);
      if (!alive(c)) return;
      const sky = { x: g.spot.x + between(-14, 14), y: 0 };
      behind(c, sky, 24);
      const made = boltArt(sky, g.spot, { jag: 1.3, forks: 2, width: 1.5 });
      const bolt = h('span', { class: 'fx-zap', 'aria-hidden': 'true' });
      bolt.style.setProperty('--fx', c.glow);
      bolt.innerHTML = made.html;
      fx.append(place(bolt, made));
      const flash = gone(bolt, FLICKER, { duration: 420 });
      if (!(await land(c))) return;
      await later(320);
      // (Its striker's card stays over it till it is gone.)
      await flash;
      return;
    }
    if (kind === 'holy-light') {
      const width = g.figure * 0.72;
      // (The column widens to 1.4 of its width as it fades.)
      behind(c, { x: g.spot.x, y: 0 }, width * 0.7);
      const column = piece('fx-c-column', { width, height: g.spot.y + g.figure * 0.3, glow: c.glow });
      place(column, { x: g.spot.x, y: 0 });
      column.style.transformOrigin = '50% 0';
      const at = (sx, sy) => `translateX(-50%) scale(${sx}, ${sy})`;
      const shine = gone(column, [{ transform: at(0.3, 0), opacity: 0.6 }, { transform: at(1, 1), opacity: 1, offset: 0.35 }, { transform: at(1, 1), opacity: 1, offset: 0.7 }, { transform: at(1.4, 1), opacity: 0 }], { duration: 640, easing: 'ease-out' });
      await later(640 * 0.35);
      if (!alive(c)) return;
      ring({ x: g.spot.x, y: g.theirs.y + g.figure * 0.08 }, c.glow, g.figure * 0.5, 520);
      if (!(await land(c))) return;
      await later(380);
      await shine;
      return;
    }
    const size = g.figure * 0.42;
    // (From the side toward the arena's middle, clear of a striker's card
    // standing over its target.)
    const start = inside({ x: g.spot.x + g.side * g.figure * 1.6, y: size * 0.6 }, size);
    behind(c, start, size * 0.5);
    const turn = deg(Math.atan2(g.spot.y - start.y, g.spot.x - start.x));
    const star = piece('fx-c-star', { html: STAR, size, glow: c.glow });
    const tail = piece('fx-c-tail', { width: g.figure * 1.2, height: size * 0.34, glow: c.glow });
    const fall = 360;
    const easing = 'cubic-bezier(0.5, 0, 0.9, 0.5)';
    if (motion()) specks.trail({ from: start, to: g.spot, duration: fall, colors: c.colors, rate: 120, sizes: [1.4, 3], life: [300, 560], shape: 'ember' });
    animate(tail, [{ transform: tipAt(start, turn, 0.4), opacity: 0 }, { transform: tipAt(lerp(start, g.spot, 0.3), turn, 1), opacity: 0.9, offset: 0.3 }, { transform: tipAt(g.spot, turn, 1), opacity: 0.9 }], { duration: fall, easing, fill: 'forwards' });
    await animate(star, [{ transform: moved(start, 0, 0.5), opacity: 0 }, { transform: moved(lerp(start, g.spot, 0.2), 70, 0.8), opacity: 1, offset: 0.2 }, { transform: moved(g.spot, 360, 1.15), opacity: 1 }], { duration: fall, easing, fill: 'forwards' });
    star.remove();
    gone(tail, [{ opacity: 0.9 }, { opacity: 0 }], { duration: 180 });
    if (!(await land(c))) return;
    await later(300);
  }

  // Out of the ground under the target: hands that clench, or vines.
  async function grasp(c) {
    if (!(await cast(c, { pull: 3, scale: 0.97, sound: 'swing' }))) return;
    const { g } = c;
    const size = g.figure * 0.64;
    const bottom = g.target.y + g.target.height;
    const hands = [-1, 1].map((side) => {
      const hand = piece('fx-c-hand', { html: HAND, width: size * 0.72, height: size, color: c.glow });
      const low = { x: g.spot.x + side * g.theirs.width * 0.27, y: Math.min(bottom - size * 0.2, g.spot.y + g.figure * 0.75) };
      const high = { x: g.spot.x + side * g.theirs.width * 0.2, y: g.spot.y + g.figure * 0.1 };
      const turn = -side * 14;
      animate(hand, [{ transform: moved(low, turn, 0.6), opacity: 0 }, { transform: moved(high, turn, 1), opacity: 1 }], { duration: 220, easing: EASE_OUT, fill: 'forwards' });
      return { hand, low, high, turn };
    });
    await later(220);
    if (!alive(c)) return hands.forEach(({ hand }) => hand.remove());
    for (const { hand } of hands) animate(hand.querySelector('.fx-c-fingers'), [{ transform: 'scale(1, 1)' }, { transform: 'scale(1, 0.6)' }], { duration: 90, fill: 'forwards' });
    if (!(await land(c))) return hands.forEach(({ hand }) => hand.remove());
    await later(240);
    await Promise.all(hands.map(({ hand, low, high, turn }) => gone(hand, [{ transform: moved(high, turn, 1), opacity: 1 }, { transform: moved(low, turn, 0.7), opacity: 0 }], { duration: 240, easing: 'ease-in' })));
    await later(100);
  }

  async function vines(c) {
    if (!(await cast(c, { pull: 2, rise: 4 }))) return;
    const { g } = c;
    const art = field('fx-c-vines', c.glow);
    // Out of the ground at its target's feet (over its picture, not its
    // name), arching around it like a cage: never crossing into an X, the
    // mark of a fallen unit.
    const base = g.theirs.y + g.theirs.height - 3;
    const width = g.theirs.width;
    const tops = [-1, 0, 1].map((k) => {
      const x0 = g.spot.x + k * width * 0.24;
      const top = { x: g.spot.x + k * width * 0.1 + (k === 0 ? width * 0.08 : 0), y: g.spot.y - g.figure * (k === 0 ? 0.4 : 0.28) };
      const sway = k === 0 ? -width * 0.14 : k * width * 0.22;
      const d = `M${x0.toFixed(1)} ${base.toFixed(1)}C${(x0 + sway).toFixed(1)} ${(base - g.figure * 0.35).toFixed(1)} ${(top.x + (k === 0 ? width * 0.16 : sway)).toFixed(1)} ${(top.y + g.figure * 0.28).toFixed(1)} ${xy(top)}`;
      grow(stroke(art, d, 'fx-c-vine-glow', 8), 280, k * 40 + 40);
      grow(stroke(art, d, 'fx-c-vine', 3.6), 280, k * 40 + 40);
      return top;
    });
    await later(340);
    if (!alive(c)) return art.remove();
    const leaves = tops.map((top, k) => {
      const leaf = piece('fx-c-leaf', { html: LEAF(GREENS[k % GREENS.length]), width: g.figure * 0.14, height: g.figure * 0.22 });
      return gone(leaf, [{ transform: moved(top, k * 50 - 50, 0.2), opacity: 0 }, { transform: moved(top, k * 50 - 40, 1), opacity: 1, offset: 0.3 }, { transform: moved(top, k * 50 - 30, 1), opacity: 1, offset: 0.75 }, { transform: moved(top, k * 50 - 20, 0.8), opacity: 0 }], { duration: 700 });
    });
    if (!(await land(c))) return art.remove();
    await later(260);
    for (const line of art.querySelectorAll('path')) grow(line, 260, 0, 0, 100, 'ease-in');
    await later(260);
    art.remove();
    await Promise.all(leaves);
  }

  // Tentacles reaching out from the striker and wrapping its target.
  async function tentacles(c) {
    if (!(await cast(c, { pull: -3, sound: 'swing', duration: 220 }))) return;
    const { g } = c;
    const art = field('fx-c-tentacles', c.glow);
    for (const k of [-1, 0, 1]) {
      const start = { x: g.mouth.x + g.n.x * k * 12, y: g.mouth.y + g.n.y * k * 12 };
      const tip = { x: g.spot.x + g.n.x * k * g.figure * 0.3, y: g.spot.y + g.n.y * k * g.figure * 0.3 };
      const wave = (k === 0 ? 1 : k) * g.distance * 0.12;
      const c1 = lerp(start, tip, 0.3);
      const c2 = lerp(start, tip, 0.7);
      const d = `M${xy(start)}C${xy({ x: c1.x + g.n.x * wave, y: c1.y + g.n.y * wave })} ${xy({ x: c2.x - g.n.x * wave, y: c2.y - g.n.y * wave })} ${xy(tip)}`;
      grow(stroke(art, d, 'fx-c-arm-edge', 9), 300, Math.abs(k) * 40);
      grow(stroke(art, d, 'fx-c-arm', 6.4), 300, Math.abs(k) * 40);
      grow(stroke(art, d, 'fx-c-arm-shine', 1.6), 300, Math.abs(k) * 40);
    }
    await later(320);
    if (!(await land(c))) return art.remove();
    await later(240);
    for (const line of art.querySelectorAll('path')) grow(line, 260, 0, 0, 100, 'ease-in');
    await later(260);
    art.remove();
    await later(80);
  }

  // A lash cracking: a whip, a tail, a branch, a tongue.
  async function lash(c) {
    if (!(await cast(c, { pull: 7, sound: 'swing', duration: 230 }))) return;
    const { g } = c;
    const art = field('fx-c-lash', c.glow);
    const bend = g.distance * 0.26 * (Math.random() < 0.5 ? -1 : 1);
    const c1 = lerp(g.mouth, g.spot, 0.3);
    const c2 = lerp(g.mouth, g.spot, 0.7);
    const d = `M${xy(g.mouth)}C${xy({ x: c1.x + g.n.x * bend, y: c1.y + g.n.y * bend })} ${xy({ x: c2.x - g.n.x * bend * 0.8, y: c2.y - g.n.y * bend * 0.8 })} ${xy(g.spot)}`;
    const lines = [stroke(art, d, 'fx-c-lash-edge', 5.6), stroke(art, d, 'fx-c-lash-core', 3)];
    for (const line of lines) grow(line, 170, 0, 100, 0, 'cubic-bezier(0.5, 0, 0.9, 0.5)');
    await later(170);
    if (!(await land(c))) return art.remove();
    for (const line of lines) grow(line, 200, 60, 0, 100, 'ease-in');
    await later(260);
    art.remove();
    await later(120);
  }

  // A wave rolling from the striker over its target and crashing on it.
  async function wave(c) {
    if (!(await cast(c, { pull: 3, rise: 5, duration: 240 }))) return;
    const { g } = c;
    const width = g.figure * 1.25;
    const height = width * 0.7;
    const water = piece('fx-c-wave', { html: WAVE, width, height, color: c.glow });
    const flip = g.ux < -0.1 ? -1 : 1;
    const start = lerp(g.mouth, g.spot, 0.08);
    const end = { x: g.spot.x - g.ux * width * 0.12, y: g.spot.y + height * 0.05 };
    const at = (point, scale, turn) => `${moved(point, flip * turn)} scale(${flip * scale}, ${scale})`;
    await animate(water, [{ transform: at(start, 0.35, -8), opacity: 0 }, { transform: at(lerp(start, end, 0.3), 0.6, -6), opacity: 1, offset: 0.25 }, { transform: at(end, 1.05, 4), opacity: 1 }], { duration: 400, easing: 'ease-in', fill: 'forwards' });
    if (!alive(c)) return water.remove();
    gone(water, [{ transform: at(end, 1.05, 4), opacity: 1 }, { transform: at({ x: end.x + g.ux * 6, y: end.y + 6 }, 1.12, 20), opacity: 0.8, offset: 0.4 }, { transform: at({ x: end.x + g.ux * 10, y: end.y + 12 }, 1.15, 28), opacity: 0 }], { duration: 320, easing: 'ease-out' });
    if (!(await land(c))) return;
    await later(320);
  }

  // Dark tendrils creeping from the striker to its target and rising
  // around it, the striker's picture darkened meanwhile.
  async function creep(c) {
    const art = c.from.querySelector('.unit-art');
    const dark = art ? hold(art, [{ filter: 'brightness(1)' }, { filter: 'brightness(0.45) saturate(0.6)' }], 220) : null;
    if (!(await cast(c, { pull: 3 }))) return;
    const { g } = c;
    const lines = field('fx-c-tendrils', c.glow);
    const foot = { x: g.spot.x, y: Math.min(g.target.y + g.target.height - 6, g.spot.y + g.figure * 0.7) };
    for (const k of [-1, 0, 1]) {
      const start = { x: g.mouth.x + g.n.x * k * 14, y: g.mouth.y + g.n.y * k * 14 };
      const end = { x: g.spot.x + k * g.theirs.width * 0.34, y: g.spot.y - g.figure * 0.28 + Math.abs(k) * g.figure * 0.16 };
      const c1 = lerp(start, foot, 0.45);
      const d = `M${xy(start)}C${xy({ x: c1.x + g.n.x * k * 22, y: c1.y + g.n.y * k * 22 })} ${xy({ x: foot.x + k * g.theirs.width * 0.5, y: foot.y })} ${xy(end)}`;
      grow(stroke(lines, d, 'fx-c-tendril-glow', 12), 380, Math.abs(k) * 40);
      grow(stroke(lines, d, 'fx-c-tendril', 7), 380, Math.abs(k) * 40);
      grow(stroke(lines, d, 'fx-c-tendril-core', 2.4), 380, Math.abs(k) * 40);
    }
    await later(400);
    if (!(await land(c))) return lines.remove();
    await later(220);
    for (const line of lines.querySelectorAll('path')) grow(line, 260, 0, 0, 100, 'ease-in');
    if (art && dark) animate(art, [{ filter: 'brightness(0.45) saturate(0.6)' }, { filter: 'brightness(1)' }], { duration: 260 }).then(() => dark.cancel());
    await later(260);
    lines.remove();
    await later(80);
  }

  // A stream of sand and a whirl of it around the target.
  async function sand(c) {
    if (!(await cast(c, { pull: 4 }))) return;
    const { g } = c;
    if (motion()) {
      specks.trail({ from: g.mouth, to: g.spot, duration: 380, colors: c.colors, rate: 160, sizes: [0.8, 1.6], life: [280, 520], shape: 'drop' });
      specks.trail({ from: g.mouth, to: g.spot, duration: 380, colors: c.colors, rate: 40, sizes: [3, 5], life: [400, 700], shape: 'dust' });
    }
    const whirl = piece('fx-c-whirl', { html: WHIRL, size: g.figure * 1.05, color: c.glow, glow: c.glow });
    place(whirl, g.spot);
    gone(whirl, [{ transform: centred(0.4, 0), opacity: 0 }, { transform: centred(1, 300), opacity: 1, offset: 0.45 }, { transform: centred(1.1, 720), opacity: 0 }], { duration: 780, easing: 'ease-out' });
    await later(340);
    if (!(await land(c))) return;
    await later(420);
  }

  // A sigil flaring under the target.
  async function hex(c) {
    if (!(await cast(c, { pull: 2, rise: 5, duration: 240 }))) return;
    const { g } = c;
    const sigil = piece('fx-c-sigil', { html: SIGIL, size: g.figure * 1.05, color: c.glow, glow: c.glow });
    place(sigil, g.spot);
    gone(sigil, [{ transform: centred(0.3, -60), opacity: 0 }, { transform: centred(1, 0), opacity: 1, offset: 0.35 }, { transform: centred(1, 30), opacity: 1, offset: 0.62 }, { transform: centred(1.15, 80), opacity: 0 }], { duration: 840, easing: 'ease-out' });
    animate(sigil.querySelector('.fx-c-eye'), [{ transform: 'scale(1, 0.1)' }, { transform: 'scale(1, 0.1)', offset: 0.6 }, { transform: 'scale(1.2, 1.2)' }], { duration: 300, fill: 'forwards' });
    await later(300);
    if (!(await land(c))) return;
    await later(480);
  }

  // ——— The blows by kind ———

  const STRIKES = {
    fangs: (c) => melee(c),
    gnaw: (c) => nibble(c),
    'venom-bite': (c) => melee(c, { reach: 0.58, windup: 190, dash: 150, crouch: 8, weave: 9, lean: 0 }),
    heads: (c) => melee(c, { reach: 0.55, windup: 120, dash: 140 }),
    maw: (c) => melee(c, { reach: 0.6, windup: 210, dash: 170, crouch: 12, scale: 1.12 }),
    // The bite, then the blood drunk flowing after its card going home (it
    // does not linger over the cards on its way).
    drain: async (c) => {
      const move = await lunge(c, { reach: 0.56, windup: 150, dash: 150 });
      if (!(await land(c))) return;
      const { g } = c;
      if (!c.blow.missed && motion()) {
        specks.trail({ from: g.spot, to: g.own, duration: 420, colors: c.colors, rate: 120, sizes: [1.6, 3], life: [280, 460], shape: 'drop' });
        later(380).then(() => {
          if (alive(c)) tint(c.from, c.glow, 0.45, 480);
        });
      }
      await back(c, move.held, move.end, { past: past(c, move) });
      await later(240);
    },
    sting: (c) => melee(c, { reach: 0.58, windup: 170, dash: 85, crouch: 13, scale: 1.05, lean: 0 }),
    swarm: (c) => swarm(c),
    pincers: (c) => melee(c, { reach: 0.6 }),
    claws: (c) => melee(c),
    maul: (c) => rear(c, { reach: 0.56, rise: 16 }),
    pounce: (c) => leap(c),
    talons: (c) => swoop(c),
    peck: (c) => nibble(c, { reach: 0.52 }),
    plunge: (c) => plunge(c),
    dart: (c) => dart(c),
    gust: (c) => arcs(c),
    charge: (c) => rush(c),
    gore: (c) => rush(c, { reach: 0.66, windup: 170, crouch: 12, toss: true }),
    ram: (c) => rush(c, { reach: 0.66, windup: 280, dash: 110, crouch: 20, rebound: true }),
    stomp: (c) => rear(c, { reach: 0.5, rise: 18 }),
    roll: (c) => roll(c),
    punch: (c) => melee(c, { reach: 0.6, windup: 110, dash: 110 }),
    smash: (c) => rear(c, { reach: 0.55, rise: 20 }),
    crush: (c) => crush(c),
    toss: (c) => send(c, MISSILES.toss, { pull: 8, sound: 'swing', duration: 230 }),
    grasp: (c) => grasp(c),
    tentacles: (c) => tentacles(c),
    coil: (c) => melee(c, { reach: 0.5, windup: 190, dash: 150, crouch: 8, weave: 8, lean: 0 }),
    lash: (c) => lash(c),
    blade: (c) => wield(c, c.actor.sound === 'axe' ? { base: 'war-axe', family: 'axe' } : { base: 'sword', family: 'sword' }, c.actor.sound === 'axe' ? { windup: 190, dash: 120 } : { windup: 130, dash: 150 }),
    spear: (c) => wield(c, { base: 'maurice-spear', family: 'dagger' }, { windup: 120, dash: 110 }),
    scythe: (c) => melee(c, { reach: 0.32, windup: 180, dash: 140, scale: 1.04 }),
    shards: (c) => send(c, MISSILES.shards, { pull: 5, sound: 'shot' }),
    icicles: (c) => send(c, MISSILES.icicles, { pull: 6 }),
    arrow: (c) => send(c, MISSILES.arrow, { pull: 6, sound: 'shot', duration: 260 }),
    fireball: (c) => send(c, MISSILES.fireball),
    'fire-breath': (c) => breath(c),
    wisps: (c) => send(c, MISSILES.wisps),
    meteor: (c) => above(c, 'meteor'),
    splash: (c) => send(c, MISSILES.splash, { pull: 6, sound: 'swing' }),
    spit: (c) => send(c, MISSILES.spit, { pull: 5, sound: 'swing' }),
    'frost-breath': (c) => breath(c),
    'icy-touch': (c) => melee(c, { reach: 0.55, windup: 200, dash: 230, crouch: 4, scale: 1.04, lean: 0 }),
    wail: (c) => arcs(c, { cry: true }),
    song: (c) => send(c, MISSILES.song),
    thunderbolt: (c) => above(c, 'thunderbolt'),
    shock: (c) => beam(c, 'shock'),
    fumes: (c) => send(c, MISSILES.fumes, { pull: 4, scale: 1.05 }),
    hex: (c) => hex(c),
    vines: (c) => vines(c),
    lull: (c) => send(c, MISSILES.lull),
    'water-jet': (c) => beam(c, 'water-jet'),
    wave: (c) => wave(c),
    'holy-light': (c) => above(c, 'holy-light'),
    ray: (c) => beam(c, 'ray'),
    shadow: (c) => creep(c),
    sand: (c) => sand(c),
    burrow: (c) => burrow(c),
    ambush: (c) => ambush(c),
    web: (c) => send(c, MISSILES.web, { pull: 5, sound: 'swing' }),
  };

  // ——— What lands on the target ———

  function drops(i, count, colors = i.colors, at = i.spot) {
    specks.burst({ x: at.x, y: at.y, count, colors, angle: -Math.PI / 2, spread: 1.4, speed: [60, 150], life: [450, 750], size: [1.3, 2.3], shape: 'drop', gravity: 420, drag: 1.2 });
  }
  const bleed = (i, count) => drops(i, count, i.tone === 'blood' ? BLOOD : i.colors);
  function sparks(i, count, options = {}) {
    specks.burst({ x: i.spot.x, y: i.spot.y, count, colors: i.colors, angle: i.angle, spread: 1.2, speed: [110, 250], life: [220, 440], size: [1.1, 2.1], shape: 'spark', drag: 3.5, gravity: 200, ...options });
  }
  function dust(at, count, options = {}) {
    specks.burst({ x: at.x, y: at.y, count, colors: DUST, angle: -Math.PI / 2, spread: 1.6, speed: [25, 70], life: [500, 820], size: [3, 6], shape: 'dust', drag: 2.4, gravity: -10, ...options });
  }
  const feet = (i) => ({ x: i.spot.x, y: i.theirs.y + i.theirs.height - 2 });

  // A piece over the target: in (from `from` times its size), held, out.
  function stamp(i, className, { html, size, at = i.spot, turn = 0, from = 1.15, duration = 560, color = null, glow = i.glow } = {}) {
    const element = piece(className, { html, size, color, glow });
    place(element, at);
    gone(element, [{ transform: centred(from, turn), opacity: 0 }, { transform: centred(1, turn), opacity: 1, offset: 0.1 }, { transform: centred(1, turn), opacity: 1, offset: 0.62 }, { transform: centred(1.05, turn), opacity: 0 }], { duration, easing: 'ease-out' });
    return element;
  }

  // Jaws over a point: open, then shut (`shut` past each other's edge).
  function snap(i, { art = FANGS, size = i.reach * 0.8, at = i.spot, turn = 0, open = 16, shut = 0, duration = 115, className = 'fx-bite' } = {}) {
    const element = stamp(i, className, { html: art, size, at, turn });
    const [upper, lower] = element.querySelectorAll('.fx-jaw, .fx-c-jaw');
    const easing = 'cubic-bezier(0.5, 0, 0.9, 0.5)';
    animate(upper, [{ transform: `translate(0px, ${-open}px)` }, { transform: `translate(0px, ${-open}px)`, offset: 0.35 }, { transform: `translate(0px, ${shut}px)` }], { duration, easing, fill: 'both' });
    if (lower) animate(lower, [{ transform: `translate(0px, ${open}px)` }, { transform: `translate(0px, ${open}px)`, offset: 0.35 }, { transform: `translate(0px, ${-shut}px)` }], { duration, easing, fill: 'both' });
    soon(i, duration, () => flare(at, '#fff1dc', size * 0.45, 240));
    return element;
  }

  // Claw marks (`count`) raking across, drawn along their lines.
  function rakes(i, count, { size = i.reach * 0.95, turn = between(18, 34) * (Math.random() < 0.5 ? -1 : 1), at = i.spot } = {}) {
    const element = stamp(i, 'fx-rakes', { html: rakesArt(count), size, at, turn, from: 1 });
    for (const [index, line] of [...element.querySelectorAll('path')].entries()) {
      line.setAttribute('stroke-dasharray', '100 100');
      animate(line, [{ strokeDashoffset: 100 }, { strokeDashoffset: 0 }], { duration: 110, delay: (index % count) * 30, easing: 'cubic-bezier(0.3, 0, 0.2, 1)', fill: 'both' });
    }
  }

  // `at` moved on along the blow's way (at most `most` pixels) till the
  // near edge of what is drawn there, `rise` pixels back toward its striker,
  // keeps off the striker's card, which has lunged up to its target.
  function off(i, at, rise, most) {
    const box = i.mine;
    if (!box) return at;
    const ux = Math.cos(i.angle);
    const uy = Math.sin(i.angle);
    const over = (x, y) => x > box.x - 2 && x < box.x + box.width + 2 && y > box.y - 2 && y < box.y + box.height + 2;
    for (let by = 0; by < most; by += 2) {
      if (!over(at.x + ux * (by - rise), at.y + uy * (by - rise))) return { x: at.x + ux * by, y: at.y + uy * by };
    }
    return { x: at.x + ux * most, y: at.y + uy * most };
  }

  // Where a card is now, moved as it is (in its lunge), in the stage's
  // pixels (the stage maybe zoomed).
  function nowOf(card) {
    const frame = stage.getBoundingClientRect();
    const box = card.getBoundingClientRect();
    const scale = frame.width / (stage.offsetWidth || frame.width || 1) || 1;
    return { x: (box.left - frame.left) / scale, y: (box.top - frame.top) / scale, width: box.width / scale, height: box.height / scale };
  }

  // A crash's rays (kept off the striker's card).
  function bang(i, at = i.spot, size = i.reach * 0.9) {
    at = off(i, at, size * 0.5, size * 0.3);
    const element = piece('fx-c-bang', { html: BANG, size, glow: i.glow });
    place(element, at);
    gone(element, [{ transform: centred(0.4, 0), opacity: 1 }, { transform: centred(1.1, 8), opacity: 1, offset: 0.35 }, { transform: centred(1.25, 10), opacity: 0 }], { duration: 340, easing: 'ease-out' });
  }

  // The target's picture squashed for a moment, its feet kept where they
  // stand (its picture, as the card's knock moves the card meanwhile).
  function squash(i, sx = 1.06, sy = 0.88) {
    const art = pictureIn(i.card);
    if (!art) return;
    const drop = (art.offsetHeight * (1 - sy)) / 2;
    animate(art, [{ transform: 'translateY(0px) scale(1, 1)' }, { transform: `translateY(${drop.toFixed(1)}px) scale(${sx}, ${sy})`, offset: 0.3 }, { transform: 'translateY(0px) scale(1, 1)' }], { duration: 300, easing: 'ease-out' });
  }
  // The target's picture shudders.
  function shudder(i, power = 4) {
    const art = pictureIn(i.card);
    if (art) animate(art, [0, power, -power, power * 0.8, -power * 0.8, power * 0.5, 0].map((x) => ({ transform: `translateX(${x}px)` })), { duration: 280 });
  }
  function push(i, power, angle = i.angle) {
    i.blow.push = { power, angle };
  }

  // The bites of the heads of a creature with many: each from another side.
  const bites = new Map();

  const IMPACTS = {
    fangs(i) {
      snap(i, { size: i.reach * 1.05, open: 18 });
      bleed(i, 6);
    },
    gnaw(i) {
      const size = i.reach * 0.62;
      const element = stamp(i, 'fx-bite', { html: INCISORS, size, duration: 640 });
      const [upper, lower] = element.querySelectorAll('.fx-c-jaw');
      const after = i.blow.stop;
      // Three snaps with the card's three nibbles (strike's nibble()).
      const frames = (sign) => {
        const list = [];
        const times = [0, after + NIBBLE, after + NIBBLE * 2];
        const whole = after + NIBBLE * 2 + 90;
        for (const time of times) {
          list.push({ transform: `translate(0px, ${sign * 12}px)`, offset: time / whole });
          list.push({ transform: 'translate(0px, 0px)', offset: (time + 70) / whole });
        }
        list.push({ transform: 'translate(0px, 0px)', offset: 1 });
        return list;
      };
      animate(upper, frames(-1), { duration: after + NIBBLE * 2 + 90, fill: 'both' });
      animate(lower, frames(1), { duration: after + NIBBLE * 2 + 90, fill: 'both' });
      for (const time of [0, after + NIBBLE, after + NIBBLE * 2]) {
        soon(i, time + 60, () => specks.burst({ x: i.spot.x, y: i.spot.y, count: 4, colors: CHIPS, shape: 'shard', speed: [70, 160], life: [300, 520], size: [1.4, 2.4], gravity: 380, angle: -Math.PI / 2, spread: 1.3, drag: 1.5 }));
      }
    },
    'venom-bite'(i) {
      const size = i.reach * 0.72;
      snap(i, { art: VENOM_FANGS, size, open: 22, duration: 140, className: 'fx-bite' });
      soon(i, 140, () => {
        for (const side of [-1, 1]) {
          const hole = piece('fx-c-hole', { size: Math.max(6, size * 0.1), glow: i.glow });
          place(hole, { x: i.spot.x + side * size * 0.08, y: i.spot.y + size * 0.08 });
          gone(hole, [{ transform: centred(0.3), opacity: 1 }, { transform: centred(1.3), opacity: 1, offset: 0.3 }, { transform: centred(1), opacity: 0 }], { duration: 760, easing: 'ease-out' });
        }
        drops(i, 5, i.colors, { x: i.spot.x, y: i.spot.y + size * 0.1 });
        specks.burst({ x: i.spot.x, y: i.spot.y, count: 6, colors: i.colors, angle: -Math.PI / 2, spread: 1, speed: [15, 45], rise: 40, life: [600, 900], size: [1.6, 3], shape: 'bubble', drag: 1 });
      });
    },
    heads(i) {
      const key = i.blow.actor?.id ?? '';
      const count = bites.get(key) ?? 0;
      bites.set(key, count + 1);
      const turn = [-38, 38, 0][count % 3];
      const at = { x: i.spot.x + Math.sin((turn * Math.PI) / 180) * i.reach * 0.14, y: i.spot.y - i.reach * 0.04 };
      snap(i, { at, turn, size: i.reach * 0.7 });
      ring(at, i.glow, i.reach * 0.7, 380);
      sparks(i, 6, { colors: i.colors });
    },
    maw(i) {
      const size = i.reach * 1.22;
      const near = off(i, i.spot, size * 0.34 + 26, size * 0.16);
      // (Its gums, 0.47 of its size either side, kept on the stage by a card
      // at its edge.)
      const half = size * 0.47 + 2;
      const at = { x: Math.min(Math.max(near.x, half), Math.max(half, stage.clientWidth - half)), y: near.y };
      snap(i, { art: MAW, size, at, open: 26, shut: 8, duration: 150, className: 'fx-c-maw' });
      soon(i, 150, () => {
        if (!i.blow.heavy) quake(3);
        bleed(i, 8);
      });
    },
    drain(i) {
      const size = i.reach * 0.7;
      snap(i, { art: VENOM_FANGS, size, open: 14, duration: 110 });
      bleed(i, 4);
    },
    sting(i) {
      const length = i.reach * 0.6;
      const stinger = piece('fx-c-stinger', { html: STINGER, width: length, height: Math.max(6, length * 0.2), glow: i.glow });
      const turn = deg(i.angle);
      const tip = (by) => ({ x: i.spot.x - Math.cos(i.angle) * by, y: i.spot.y - Math.sin(i.angle) * by });
      gone(stinger, [{ transform: tipAt(tip(16), turn), opacity: 0 }, { transform: tipAt(tip(-4), turn), opacity: 1, offset: 0.25 }, { transform: tipAt(tip(-4), turn), opacity: 1, offset: 0.6 }, { transform: tipAt(tip(14), turn), opacity: 0 }], { duration: 420, easing: 'ease-out' });
      soon(i, 90, () => {
        ring(i.spot, i.glow, i.reach * 0.55, 420);
        flare(i.spot, i.glow, i.reach * 0.4, 300);
        specks.burst({ x: i.spot.x, y: i.spot.y, count: 5, colors: i.colors, angle: -Math.PI / 2, spread: 1.2, speed: [15, 50], rise: 30, life: [500, 800], size: [1.4, 2.6], shape: 'bubble', drag: 1 });
      });
    },
    swarm(i) {
      for (let k = 0; k < 6; k++) {
        soon(i, k * 45, () => {
          const at = { x: i.spot.x + between(-0.32, 0.32) * i.figure, y: i.spot.y + between(-0.3, 0.25) * i.figure };
          flare(at, i.glow, i.reach * 0.18, 200);
        });
      }
      specks.burst({ x: i.spot.x, y: i.spot.y, count: 12, colors: i.colors, spread: Math.PI, speed: [40, 110], life: [260, 460], size: [1, 1.8], shape: 'plus', drag: 3, area: { width: i.figure * 0.6, height: i.figure * 0.6 } });
    },
    pincers(i) {
      // The claw comes in aslant, from the arena's middle (its palm by its
      // target's shoulder, off its face and off its striker's card), opens
      // wide a moment and shuts on its target.
      const size = i.reach * 0.8;
      const way = i.angle + (i.spot.x < stage.clientWidth / 2 ? 0.6 : -0.6);
      const at = { x: i.spot.x + Math.cos(way) * size * 0.04, y: i.spot.y + Math.sin(way) * size * 0.04 };
      const element = stamp(i, 'fx-c-pincer', { html: PINCER, size, at, turn: deg(way), color: i.glow, duration: 620 });
      const shut = 160;
      [...element.querySelectorAll('.fx-c-finger')].forEach((finger, k) => {
        const open = `rotate(${k ? 30 : -30}deg)`;
        animate(finger, [{ transform: open }, { transform: open, offset: 0.55 }, { transform: 'rotate(0deg)' }], { duration: shut, easing: 'cubic-bezier(0.5, 0, 0.9, 0.5)', fill: 'both' });
      });
      soon(i, shut, () => {
        const tip = { x: at.x + Math.cos(way) * size * 0.4, y: at.y + Math.sin(way) * size * 0.4 };
        flare(tip, '#fff1dc', size * 0.35, 220);
        sparks(i, 8);
        squash(i, 0.92, 1.02);
      });
    },
    claws(i) {
      rakes(i, i.strong ? 4 : 3);
      bleed(i, 5);
    },
    maul(i) {
      // The paw swipes down across its target, its claws first, and leaves
      // their rakes (whose lines run from top left to bottom right, turned).
      const turn = between(-12, 12);
      const size = i.reach * 1.05;
      const angle = Math.atan2(72, 32) + (turn * Math.PI) / 180;
      const way = { x: Math.cos(angle), y: Math.sin(angle) };
      const start = { x: i.spot.x - way.x * size * 0.4, y: i.spot.y - way.y * size * 0.4 };
      const end = { x: i.spot.x + way.x * size * 0.28, y: i.spot.y + way.y * size * 0.28 };
      const aim = deg(angle) + 90;
      const paw = piece('fx-c-paw', { html: PAW, size: i.reach * 0.62 });
      gone(
        paw,
        [
          { transform: moved(start, aim - 24, 1.08), opacity: 0 },
          { transform: moved(lerp(start, end, 0.4), aim - 14, 1.04), opacity: 1, offset: 0.25 },
          { transform: moved(end, aim - 4, 1), opacity: 1, offset: 0.62 },
          { transform: moved(lerp(start, end, 1.12), aim, 0.96), opacity: 0 },
        ],
        { duration: 400, easing: 'ease-out' },
      );
      soon(i, 40, () => rakes(i, 3, { size, turn }));
      dust(feet(i), 6, { spread: 1.2, speed: [40, 100] });
      if (!i.blow.heavy) quake(3);
      bleed(i, 5);
    },
    pounce(i) {
      const ground = piece('fx-ring fx-c-flat', { glow: i.glow });
      ground.style.setProperty('--size', `${Math.round(i.reach * 1.3)}px`);
      place(ground, feet(i));
      gone(ground, [{ transform: 'translate(-50%, -50%) scale(0.3, 0.1)', opacity: 0.9 }, { transform: 'translate(-50%, -50%) scale(1, 0.32)', opacity: 0 }], { duration: 460, easing: 'ease-out' });
      rakes(i, 2, { size: i.reach * 0.8 });
      dust(feet(i), 6, { spread: 1.3, speed: [40, 110] });
      bleed(i, 4);
      push(i, 1.3);
    },
    talons(i) {
      rakes(i, 3, { size: i.reach * 0.8, turn: between(-14, 14), at: { x: i.spot.x, y: i.spot.y - i.figure * 0.06 } });
      for (const side of [-1, 1]) {
        const feather = piece('fx-c-feather', { html: BROWN_FEATHER, width: i.figure * 0.1, height: i.figure * 0.25 });
        const start = { x: i.spot.x + side * i.figure * 0.2, y: i.spot.y - i.figure * 0.15 };
        gone(feather, [0, 0.25, 0.5, 0.75, 1].map((t) => ({ transform: moved({ x: start.x + Math.sin(t * Math.PI * 2) * 10 * side, y: start.y + t * i.figure * 0.55 }, side * 40 + Math.sin(t * Math.PI * 2) * 30), opacity: t < 0.7 ? 1 : (1 - t) / 0.3 })), { duration: 900, easing: 'linear' });
      }
      bleed(i, 4);
    },
    peck(i) {
      // Three jabs of the beak around the damage number (which pops over the
      // middle of the card): the head's left, the right shoulder, the left
      // side. The beak comes in along the blow, strikes and draws back.
      const after = i.blow.stop;
      const length = i.figure * 0.42;
      [0, after + NIBBLE, after + NIBBLE * 2].forEach((time, k) => {
        soon(i, time, () => {
          const at = { x: i.spot.x + [-0.24, 0.27, -0.25][k] * i.figure, y: i.spot.y + [-0.42, -0.04, 0.06][k] * i.figure };
          const turn = deg(i.angle) + [0, -22, 22][k];
          const way = { x: Math.cos((turn * Math.PI) / 180), y: Math.sin((turn * Math.PI) / 180) };
          // The beak's middle, its point `d` px short of `at`.
          const mid = (d) => ({ x: at.x - way.x * (length * 0.47 + d), y: at.y - way.y * (length * 0.47 + d) });
          const beak = piece('fx-c-beak', { html: BEAK, width: length, height: length * 0.44 });
          gone(
            beak,
            [
              { transform: moved(mid(18), turn, 0.92), opacity: 0 },
              { transform: moved(mid(0), turn), opacity: 1, offset: 0.28 },
              { transform: moved(mid(0), turn), opacity: 1, offset: 0.5 },
              { transform: moved(mid(14), turn, 0.95), opacity: 0 },
            ],
            { duration: 300, easing: 'ease-out' },
          );
          later(80).then(() => {
            if (i.id !== run()) return;
            const mark = piece('fx-c-peck', { width: i.reach * 0.26, height: i.reach * 0.09, glow: i.glow });
            place(mark, at);
            gone(mark, [{ transform: `${centred(0.4, turn)}`, opacity: 1 }, { transform: `${centred(1, turn)}`, opacity: 1, offset: 0.3 }, { transform: `${centred(1, turn)}`, opacity: 0 }], { duration: 380, easing: 'ease-out' });
            flare(at, '#fff1dc', i.reach * 0.24, 200);
            specks.burst({ x: at.x, y: at.y, count: 4, colors: PLUMAGE, angle: -Math.PI / 2, spread: 1.4, speed: [40, 110], life: [500, 800], size: [1.6, 2.6], shape: 'shard', gravity: 160, drag: 2 });
          });
        });
      });
    },
    plunge(i) {
      flare(i.spot, i.glow, i.reach * 0.7, 360);
      const splash = piece('fx-ring fx-c-flat', { glow: i.glow });
      splash.style.setProperty('--size', `${Math.round(i.reach * 1.2)}px`);
      place(splash, feet(i));
      gone(splash, [{ transform: 'translate(-50%, -50%) scale(0.3, 0.1)', opacity: 0.9 }, { transform: 'translate(-50%, -50%) scale(1, 0.3)', opacity: 0 }], { duration: 440, easing: 'ease-out' });
      specks.burst({ x: i.spot.x, y: i.spot.y, count: 10, colors: [...i.colors, ...PLUMAGE], angle: -Math.PI / 2, spread: 1.3, speed: [80, 190], life: [420, 720], size: [1.4, 2.6], shape: 'shard', gravity: 360, drag: 1.4 });
      push(i, 1.2, Math.PI / 2);
    },
    dart(i) {
      pierce(i.spot, deg(i.angle), i.glow, i.strong, i.card);
      sparks(i, 10, { spread: 0.5, speed: [160, 320] });
    },
    gust(i) {
      const whirl = stamp(i, 'fx-c-gust', { html: ARC, size: i.reach * 0.72, color: i.glow, from: 0.6, duration: 460 });
      // (Its picture spins, in place: the piece's own transform centres it.)
      animate(whirl.querySelector('svg'), [{ transform: 'rotate(0deg)' }, { transform: 'rotate(200deg)' }], { duration: 460, easing: 'ease-out' });
      specks.burst({ x: i.spot.x, y: i.spot.y, count: 10, colors: i.colors, angle: i.angle, spread: 0.8, speed: [120, 240], life: [360, 600], size: [1.2, 2.2], shape: 'mote', drag: 2 });
      push(i, 1.7);
    },
    charge(i) {
      bang(i, { x: i.spot.x - Math.cos(i.angle) * i.figure * 0.15, y: i.spot.y - Math.sin(i.angle) * i.figure * 0.15 });
      dust(feet(i), 9, { spread: 1.5, speed: [40, 120], size: [4, 8] });
      sparks(i, 8);
      push(i, 1.6);
    },
    gore(i) {
      // The horns thrust into the target aslant, from the arena's middle
      // (as a head lowered to gore, off its striker's card), points first,
      // and hook out and up.
      const size = i.reach * 0.86;
      const lean = i.spot.x < stage.clientWidth / 2 ? 1 : -1;
      const way = i.angle + lean * 0.55;
      const horns = piece('fx-c-horns', { html: HORNS, size });
      const turn = deg(way) + 90;
      const base = off(i, i.spot, size * 0.5, size * 0.16);
      const at = (by) => ({ x: base.x + Math.cos(way) * by, y: base.y + Math.sin(way) * by });
      gone(
        horns,
        [
          { transform: moved(at(-size * 0.26), turn, 0.9), opacity: 0 },
          { transform: moved(at(-size * 0.04), turn, 1), opacity: 1, offset: 0.18 },
          { transform: moved(at(-size * 0.08), turn, 1), opacity: 1, offset: 0.55 },
          { transform: moved(at(-size * 0.22), turn - lean * 18, 0.96), opacity: 0 },
        ],
        { duration: 540, easing: 'ease-out' },
      );
      soon(i, 90, () => {
        flare(at(size * 0.26), '#fff1dc', size * 0.4, 220);
        sparks(i, 8);
        bleed(i, 3);
      });
      push(i, 1.4, i.angle - Math.PI / 6);
    },
    ram(i) {
      bang(i, { x: i.spot.x - Math.cos(i.angle) * i.figure * 0.2, y: i.spot.y - Math.sin(i.angle) * i.figure * 0.2 }, i.reach * 1.05);
      const top = { x: i.spot.x, y: i.theirs.y + i.figure * 0.1 };
      const radius = i.figure * 0.3;
      for (let k = 0; k < 3; k++) {
        const star = piece('fx-c-dizzy', { html: GLINT, size: i.figure * 0.16, color: '#f2d675' });
        const frames = Array.from({ length: 9 }, (_, s) => {
          const angle = (k / 3) * Math.PI * 2 + (s / 8) * Math.PI * 2;
          return { transform: moved({ x: top.x + Math.cos(angle) * radius, y: top.y + Math.sin(angle) * radius * 0.35 }, s * 30, 1), opacity: s === 0 ? 0 : s === 8 ? 0 : 1 };
        });
        gone(star, frames, { duration: 760, delay: 80, easing: 'linear', fill: 'both' });
      }
      push(i, 1.35);
    },
    stomp(i) {
      [-1, 1].forEach((side, k) => {
        soon(i, k * 90, () => stamp(i, 'fx-c-hoof', { html: HOOF, size: i.reach * 0.42, at: { x: i.spot.x + side * i.figure * 0.16, y: i.spot.y + (k ? 0.08 : -0.06) * i.figure }, from: 1.6, duration: 620 }));
      });
      const wave = piece('fx-ring fx-c-flat', { glow: i.glow });
      wave.style.setProperty('--size', `${Math.round(i.reach * 1.6)}px`);
      place(wave, feet(i));
      gone(wave, [{ transform: 'translate(-50%, -50%) scale(0.2, 0.07)', opacity: 1 }, { transform: 'translate(-50%, -50%) scale(1, 0.34)', opacity: 0 }], { duration: 520, easing: 'ease-out' });
      dust(feet(i), 10, { spread: 1.5, speed: [50, 130], size: [4, 8] });
      if (!i.blow.heavy) quake(3);
    },
    roll(i) {
      bang(i, { x: i.spot.x - Math.cos(i.angle) * i.figure * 0.2, y: i.spot.y - Math.sin(i.angle) * i.figure * 0.2 }, i.reach * 0.8);
      dust(feet(i), 8, { spread: 1.4, speed: [40, 110] });
      sparks(i, 8, { shape: i.tone === 'fire' ? 'ember' : 'spark' });
      push(i, 1.4);
    },
    punch(i) {
      const size = i.reach * 0.75;
      const fist = piece('fx-c-fist', { html: FIST, size, glow: i.glow });
      const turn = deg(i.angle);
      // (Its wrist off its striker's card, which has lunged up to its target.)
      const base = off(i, i.spot, size * 0.62, size * 0.2);
      const at = (by) => ({ x: base.x - Math.cos(i.angle) * by, y: base.y - Math.sin(i.angle) * by });
      gone(fist, [{ transform: moved(at(size * 0.3), turn, 1.2), opacity: 0 }, { transform: moved(at(size * 0.12), turn, 1), opacity: 1, offset: 0.2 }, { transform: moved(at(size * 0.1), turn, 1), opacity: 1, offset: 0.6 }, { transform: moved(at(size * 0.2), turn, 0.95), opacity: 0 }], { duration: 440, easing: 'ease-out' });
      soon(i, 60, () => bang(i, at(-size * 0.25), i.reach * 0.8));
      dust(i.spot, 3, { spread: 1.2 });
    },
    smash(i) {
      // A heavy swing down onto the target from its striker's side, begun
      // within its picture (the striker's card stands just over its card's
      // top), and the ground cracking under it.
      const side = Math.cos(i.angle) > 0.2 ? -1 : 1;
      const art = field('fx-c-smash', i.glow);
      const top = { x: i.spot.x + side * i.figure * 0.28, y: i.theirs.y + i.figure * 0.04 };
      const bottom = { x: i.spot.x - side * i.figure * 0.08, y: i.spot.y + i.figure * 0.32 };
      const d = `M${xy(top)}Q${xy({ x: i.spot.x + side * i.figure * 0.32, y: i.spot.y + i.figure * 0.12 })} ${xy(bottom)}`;
      const lines = [stroke(art, d, 'fx-c-swoosh-glow', 12), stroke(art, d, 'fx-c-swoosh-core', 4)];
      for (const line of lines) grow(line, 110);
      gone(art, [{ opacity: 1 }, { opacity: 1, offset: 0.5 }, { opacity: 0 }], { duration: 420 });
      const cracks = piece('fx-c-cracks', { html: GROUND_CRACKS, width: i.reach, height: i.reach * 0.4, color: '#2a1e10' });
      place(cracks, feet(i));
      gone(cracks, [{ transform: centred(0.3), opacity: 1 }, { transform: centred(1), opacity: 1, offset: 0.25 }, { transform: centred(1), opacity: 0 }], { duration: 760, easing: 'ease-out' });
      dust(feet(i), 9, { spread: 1.4, speed: [40, 120], size: [4, 8] });
      if (!i.blow.heavy) quake(4);
    },
    crush(i) {
      squash(i);
      dust(feet(i), 6, { angle: 0, spread: 0.4, speed: [60, 140] });
      dust(feet(i), 6, { angle: Math.PI, spread: 0.4, speed: [60, 140] });
      specks.burst({ x: i.spot.x, y: i.spot.y, count: 8, colors: i.colors, angle: -Math.PI / 2, spread: 1.3, speed: [80, 180], life: [400, 700], size: [1.6, 3], shape: 'shard', gravity: 400, drag: 1.4 });
      if (!i.blow.heavy) quake(4);
    },
    toss(i) {
      flare(i.spot, i.glow, i.reach * 0.5, 280);
      specks.burst({ x: i.spot.x, y: i.spot.y, count: 9, colors: i.colors, angle: i.angle - Math.PI, spread: 1.6, speed: [70, 180], life: [400, 700], size: [1.6, 3], shape: 'shard', gravity: 400, drag: 1.4 });
      dust(i.spot, 4);
    },
    grasp(i) {
      squash(i, 0.93, 0.96);
      drops(i, 5, i.colors, { x: i.spot.x, y: i.spot.y + i.figure * 0.2 });
    },
    tentacles(i) {
      squash(i, 0.93, 0.97);
      for (const [k, scale] of [1.1, 0.8].entries()) {
        const band = piece('fx-c-coil', { html: COIL, width: i.figure * scale, height: i.figure * scale * 0.4, color: i.glow });
        place(band, { x: i.spot.x, y: i.spot.y + (k ? 0.18 : -0.12) * i.figure });
        gone(band, [{ transform: centred(1.4), opacity: 0 }, { transform: centred(1), opacity: 0.9, offset: 0.3 }, { transform: centred(0.95), opacity: 0.9, offset: 0.7 }, { transform: centred(1), opacity: 0 }], { duration: 620, delay: k * 60, easing: 'ease-out', fill: 'both' });
      }
      drops(i, 4, WATER);
    },
    coil(i) {
      squash(i, 0.92, 0.98);
      [-0.22, 0.02, 0.26].forEach((offset, k) => {
        const band = piece('fx-c-coil', { html: COIL, width: i.figure * 1.15, height: i.figure * 0.4, color: i.glow });
        place(band, { x: i.spot.x, y: i.spot.y + offset * i.figure });
        gone(band, [{ transform: centred(1.45, -6), opacity: 0 }, { transform: centred(1, -4), opacity: 1, offset: 0.3 }, { transform: centred(0.94, -4), opacity: 1, offset: 0.75 }, { transform: centred(1.05, -4), opacity: 0 }], { duration: 680, delay: k * 60, easing: 'ease-out', fill: 'both' });
      });
    },
    lash(i) {
      slashArc(i.spot, i.angle, i.glow, i.strong, i.card);
      flare(i.spot, '#ffffff', i.reach * 0.35, 200);
      sparks(i, 9, { speed: [160, 300] });
    },
    blade(i) {
      slashArc(i.point, i.angle, i.glow, i.strong, i.card, i.blow.swing?.along ?? null);
      sparks(i, 10);
    },
    spear(i) {
      pierce(i.point, i.blow.swing?.along ?? deg(i.angle), i.glow, i.strong, i.card);
      sparks(i, 8, { spread: 0.6 });
    },
    scythe(i) {
      const size = i.reach * 1.2;
      const blade = piece('fx-scythe', { html: SCYTHE, size, glow: i.glow });
      place(blade, { x: i.spot.x - size * 0.15, y: i.spot.y });
      gone(blade, [{ transform: centred(1, -80), opacity: 0 }, { transform: centred(1, -60), opacity: 1, offset: 0.15 }, { transform: centred(1, 40), opacity: 1, offset: 0.55 }, { transform: centred(1, 55), opacity: 0 }], { duration: 420, easing: 'cubic-bezier(0.4, 0, 0.3, 1)' });
      soon(i, 90, () => slashArc(i.spot, i.angle, i.glow, i.strong, i.card, 10));
      bleed(i, 4);
    },
    shards(i) {
      for (let k = 0; k < 4; k++) {
        const at = { x: i.spot.x + between(-0.25, 0.25) * i.figure, y: i.spot.y + between(-0.2, 0.2) * i.figure };
        stamp(i, 'fx-c-shard', { html: SHARD, size: i.figure * 0.24, at, turn: deg(i.angle) + 90 + between(-20, 20), from: 1, duration: 520, color: i.glow });
      }
      specks.burst({ x: i.spot.x, y: i.spot.y, count: 10, colors: i.colors, angle: i.angle, spread: 1.3, speed: [100, 230], life: [300, 520], size: [1.4, 2.4], shape: 'shard', gravity: 300, drag: 2 });
    },
    // The spikes stay in the target, frost cracks out from them, and then they
    // shatter, their shards thrown on along the blow.
    icicles(i) {
      const n = { x: -Math.sin(i.angle), y: Math.cos(i.angle) };
      const cracks = piece('fx-c-frost', { html: FROST_CRACKS, size: i.reach * 0.95, color: '#ffffff', glow: i.glow });
      place(cracks, i.spot);
      gone(cracks, [{ transform: centred(0.2), opacity: 1 }, { transform: centred(1), opacity: 1, offset: 0.3 }, { transform: centred(1.02), opacity: 0 }], { duration: 620, easing: 'ease-out' });
      flare(i.spot, '#e6f7ff', i.reach * 0.7, 260);
      const shatter = (at, count) => specks.burst({ x: at.x, y: at.y, count, colors: ['#ffffff', '#cfeeff', '#8ed0f4', '#4fa8e0'], angle: i.angle, spread: 1.5, speed: [90, 260], life: [320, 640], size: [1.8, 3.4], shape: 'shard', gravity: 320, drag: 2 });
      shatter(i.spot, 8);
      for (const k of [0, -1, 1]) {
        const width = i.figure * (k ? 0.56 : 0.78);
        const spike = piece('fx-c-spike', { html: ICE_SPIKE, width, height: (width * 20) / 64 });
        const turn = deg(i.angle) + k * 4;
        const at = { x: i.spot.x + n.x * k * i.figure * 0.2 + Math.cos(i.angle) * width * 0.12, y: i.spot.y + n.y * k * i.figure * 0.2 + Math.sin(i.angle) * width * 0.12 };
        const held = 330 + Math.abs(k) * 60;
        gone(spike, [{ transform: tipAt(at, turn) }, { transform: tipAt(at, turn + 4), offset: 0.15 }, { transform: tipAt(at, turn - 3), offset: 0.3 }, { transform: tipAt(at, turn), offset: 0.45 }, { transform: tipAt(at, turn, 1.06) }], { duration: held });
        soon(i, held, () => {
          const middle = { x: at.x - Math.cos(i.angle) * width * 0.4, y: at.y - Math.sin(i.angle) * width * 0.4 };
          flare(middle, '#a8dcf8', i.reach * 0.24, 160);
          shatter(middle, k ? 8 : 13);
        });
      }
    },
    arrow(i) {
      const width = i.figure * 0.62;
      const arrow = piece('fx-c-arrow', { html: ARROW, width, height: (width * 12) / 44, glow: i.glow });
      const turn = deg(i.angle);
      const at = { x: i.spot.x + Math.cos(i.angle) * width * 0.18, y: i.spot.y + Math.sin(i.angle) * width * 0.18 };
      gone(arrow, [{ transform: tipAt(at, turn), opacity: 1 }, { transform: tipAt(at, turn + 5), offset: 0.1 }, { transform: tipAt(at, turn - 4), offset: 0.2 }, { transform: tipAt(at, turn + 2), offset: 0.3 }, { transform: tipAt(at, turn), opacity: 1, offset: 0.7 }, { transform: tipAt(at, turn), opacity: 0 }], { duration: 700 });
      flare(i.spot, i.glow, i.reach * 0.4, 260);
      specks.burst({ x: i.spot.x, y: i.spot.y, count: 5, colors: CHIPS, angle: i.angle - Math.PI, spread: 1.2, speed: [60, 150], life: [300, 520], size: [1.2, 2], shape: 'shard', gravity: 300, drag: 2 });
    },
    fireball(i) {
      flare(i.spot, i.glow, i.reach * 1.05);
      ring(i.spot, i.glow, i.reach * 1.15, 440);
      specks.burst({ x: i.spot.x, y: i.spot.y, count: i.strong ? 18 : 13, colors: i.colors, angle: -Math.PI / 2, spread: Math.PI * 0.9, speed: [40, 150], life: [500, 900], size: [1.6, 3.2], shape: 'ember', gravity: -70, drag: 1.6 });
      specks.burst({ x: i.spot.x, y: i.spot.y - 6, count: 3, colors: ['#4a3d35', '#5d4c40'], angle: -Math.PI / 2, spread: 0.8, speed: [10, 30], life: [600, 900], size: [6, 9], shape: 'dust', gravity: -24, drag: 1.5 });
    },
    'fire-breath'(i) {
      flare(i.spot, i.glow, i.reach * 0.9, 520);
      specks.burst({ x: i.spot.x, y: i.spot.y, count: 14, colors: i.colors, angle: -Math.PI / 2, spread: 1.2, speed: [30, 110], life: [600, 1000], size: [1.6, 3.2], shape: i.tone === 'frost' ? 'mote' : 'ember', gravity: -60, drag: 1.4, area: { width: i.figure * 0.5, height: i.figure * 0.3 } });
    },
    wisps(i) {
      for (let k = 0; k < 3; k++) {
        soon(i, k * 85, () => {
          const at = { x: i.spot.x + [0, -0.22, 0.22][k] * i.figure, y: i.spot.y + [0, 0.05, -0.05][k] * i.figure };
          flare(at, i.glow, i.reach * 0.42, 320);
          specks.burst({ x: at.x, y: at.y, count: 5, colors: i.colors, angle: -Math.PI / 2, spread: 1.1, speed: [30, 90], life: [400, 700], size: [1.4, 2.6], shape: 'ember', gravity: -60, drag: 1.6 });
        });
      }
    },
    meteor(i) {
      flare(i.spot, '#ffffff', i.reach * 1.1, 420);
      ring(i.spot, i.glow, i.reach * 1.25, 460);
      soon(i, 90, () => ring(i.spot, i.glow, i.reach * 0.9, 380));
      specks.burst({ x: i.spot.x, y: i.spot.y, count: 16, colors: i.colors, spread: Math.PI, speed: [120, 280], life: [300, 600], size: [1.2, 2.4], shape: 'spark', drag: 3, gravity: 160 });
      if (!i.blow.heavy) quake(3);
    },
    splash(i) {
      stamp(i, 'fx-c-splat', { html: SPLAT, size: i.reach * 0.95, from: 0.4, duration: 700, color: i.glow });
      drops(i, 7, i.colors, { x: i.spot.x, y: i.spot.y + i.figure * 0.1 });
    },
    spit(i) {
      stamp(i, 'fx-c-splat', { html: SPLAT, size: i.reach * 0.55, from: 0.4, duration: 560, color: i.glow });
      specks.burst({ x: i.spot.x, y: i.spot.y, count: 6, colors: ['#e8e4d8', '#cfc8b4'], angle: -Math.PI / 2, spread: 0.8, speed: [20, 50], life: [600, 900], size: [3, 5], shape: 'dust', gravity: -30, drag: 1.5 });
      specks.burst({ x: i.spot.x, y: i.spot.y, count: 6, colors: i.colors, angle: -Math.PI / 2, spread: 1, speed: [15, 45], rise: 40, life: [600, 900], size: [1.6, 3], shape: 'bubble', drag: 1 });
    },
    'frost-breath'(i) {
      for (let k = 0; k < 5; k++) {
        const angle = -Math.PI / 2 + (k - 2) * 0.62;
        const at = { x: i.spot.x + Math.cos(angle) * i.figure * 0.4, y: i.spot.y + Math.sin(angle) * i.figure * 0.36 + i.figure * 0.12 };
        stamp(i, 'fx-c-icicle', { html: ICICLE, size: i.figure * 0.3, at, turn: deg(angle) + 90 + 180, from: 0.2, duration: 760 });
      }
      flare(i.spot, i.glow, i.reach * 0.8, 420);
      soon(i, 460, () => specks.burst({ x: i.spot.x, y: i.spot.y, count: 10, colors: i.colors, spread: Math.PI, speed: [80, 180], life: [300, 520], size: [1.4, 2.4], shape: 'shard', drag: 3, gravity: 200, area: { width: i.figure * 0.6, height: i.figure * 0.5 } }));
    },
    'icy-touch'(i) {
      const element = piece('fx-c-frost', { html: FROST_CRACKS, size: i.reach * 1.05, color: '#dff4ff', glow: i.glow });
      place(element, i.spot);
      gone(element, [{ transform: centred(0.15), opacity: 1 }, { transform: centred(1), opacity: 1, offset: 0.45 }, { transform: centred(1.02), opacity: 0 }], { duration: 760, easing: 'ease-out' });
      specks.burst({ x: i.spot.x, y: i.spot.y, count: 10, colors: ['#ffffff', '#dff4ff', '#8fd3ff'], spread: Math.PI, speed: [30, 90], life: [600, 1000], size: [1.4, 2.4], shape: 'plus', drag: 1.6, gravity: 40 });
    },
    wail(i) {
      shudder(i, 4);
      ring(i.spot, i.glow, i.reach * 0.9, 420);
      soon(i, 110, () => ring(i.spot, i.glow, i.reach * 1.2, 420));
    },
    song(i) {
      const head = { x: i.spot.x, y: i.theirs.y + i.figure * 0.15 };
      for (let k = 0; k < 3; k++) {
        const note = piece('fx-c-note', { html: NOTES[k % 2], size: i.figure * 0.27, color: '#fffaf0', glow: i.glow });
        const frames = Array.from({ length: 9 }, (_, s) => {
          const angle = (k / 3) * Math.PI * 2 + (s / 8) * Math.PI * 1.5;
          return { transform: moved({ x: head.x + Math.cos(angle) * i.figure * 0.34, y: head.y + Math.sin(angle) * i.figure * 0.12 }, Math.sin(s) * 10, 1), opacity: s === 0 || s === 8 ? 0 : 1 };
        });
        gone(note, frames, { duration: 760, easing: 'linear' });
      }
      specks.burst({ x: i.spot.x, y: i.spot.y, count: 8, colors: i.colors, angle: -Math.PI / 2, spread: 1.4, speed: [20, 60], rise: 30, life: [600, 900], size: [1.2, 2.2], shape: 'mote', drag: 1.2 });
    },
    thunderbolt(i) {
      bolts(i.spot, i.reach * 0.62, i.strong ? 5 : 4);
      flare(i.spot, '#fff7c2', i.reach * 0.9, 300);
      sparks(i, 12, { spread: Math.PI, speed: [150, 300], life: [200, 380], gravity: 0 });
      if (!i.blow.heavy) quake(2);
    },
    shock(i) {
      bolts(i.spot, i.reach * 0.5, 3);
      shudder(i, 3);
      sparks(i, 10, { spread: Math.PI, speed: [150, 300], life: [200, 380], gravity: 0 });
    },
    fumes(i) {
      for (let k = 0; k < 3; k++) {
        const puff = piece('fx-c-puff', { size: i.figure * 0.6, glow: i.glow });
        const at = { x: i.spot.x + (k - 1) * i.figure * 0.22, y: i.spot.y + (k % 2 ? -0.1 : 0.12) * i.figure };
        gone(puff, [{ transform: moved(at, 0, 0.6), opacity: 0 }, { transform: moved(at, 0, 1), opacity: 0.75, offset: 0.3 }, { transform: moved({ x: at.x, y: at.y - 10 }, 0, 1.3), opacity: 0 }], { duration: 760, delay: k * 60, easing: 'ease-out', fill: 'both' });
      }
      specks.burst({ x: i.spot.x, y: i.spot.y, count: 8, colors: i.colors, angle: -Math.PI / 2, spread: 1.2, speed: [15, 50], rise: 40, life: [700, 1100], size: [2, 3.5], shape: 'bubble', drag: 1 });
    },
    hex(i) {
      ring(i.spot, i.glow, i.reach * 1.2, 420, true);
      flare(i.spot, '#2a1e40', i.reach * 0.7, 420);
      specks.burst({ x: i.spot.x, y: i.spot.y, count: 10, colors: i.colors, angle: -Math.PI / 2, spread: 1.3, speed: [20, 70], rise: 40, life: [600, 1000], size: [1.4, 2.6], shape: 'mote', drag: 1.2 });
    },
    vines(i) {
      squash(i, 0.94, 0.97);
      specks.burst({ x: i.spot.x, y: i.spot.y, count: 10, colors: GREENS, angle: -Math.PI / 2, spread: 1.5, speed: [30, 90], life: [600, 1000], size: [1.6, 2.8], shape: 'mote', gravity: 60, drag: 1.4 });
    },
    lull(i) {
      const spiral = piece('fx-c-spiral', { html: SPIRAL, size: i.figure * 0.8, color: i.glow, glow: i.glow });
      place(spiral, { x: i.spot.x, y: i.spot.y - i.figure * 0.08 });
      gone(spiral, [{ transform: centred(0.7, 0), opacity: 1 }, { transform: centred(1, 360), opacity: 0.9, offset: 0.5 }, { transform: centred(0.6, 720), opacity: 0 }], { duration: 720, easing: 'ease-out' });
      const art = i.card.querySelector('.unit-art');
      if (art) animate(art, [{ filter: 'brightness(1)' }, { filter: 'brightness(0.6) saturate(0.7)', offset: 0.3 }, { filter: 'brightness(1)' }], { duration: 720 });
      specks.burst({ x: i.spot.x, y: i.spot.y, count: 8, colors: i.colors, angle: -Math.PI / 2, spread: 1.4, speed: [15, 50], rise: 25, life: [700, 1100], size: [1.4, 2.4], shape: 'mote', drag: 1.2 });
    },
    'water-jet'(i) {
      ring(i.spot, i.glow, i.reach, 420);
      specks.burst({ x: i.spot.x, y: i.spot.y, count: 14, colors: WATER, angle: -Math.PI / 2, spread: 1.4, speed: [90, 200], life: [450, 750], size: [1.4, 2.6], shape: 'drop', gravity: 420, drag: 1 });
      push(i, 1.3);
    },
    wave(i) {
      ring(i.spot, i.glow, i.reach * 1.2, 460);
      specks.burst({ x: i.spot.x, y: i.spot.y, count: 18, colors: WATER, angle: -Math.PI / 2, spread: 1.5, speed: [100, 230], life: [450, 800], size: [1.4, 2.8], shape: 'drop', gravity: 440, drag: 1 });
      specks.burst({ x: i.spot.x, y: i.spot.y, count: 6, colors: WATER, angle: -Math.PI / 2, spread: 1, speed: [15, 45], rise: 40, life: [600, 900], size: [1.6, 3], shape: 'bubble', drag: 1 });
      push(i, 1.5);
    },
    'holy-light'(i) {
      flare(i.spot, i.glow, i.reach * 0.85, 420);
      specks.burst({ x: i.spot.x, y: i.spot.y, count: 14, colors: i.colors, angle: -Math.PI / 2, spread: Math.PI, speed: [20, 70], rise: 50, life: [600, 1000], size: [1.2, 2.2], shape: 'mote', drag: 1.2, area: { width: i.figure * 0.5, height: i.figure * 0.4 } });
      specks.burst({ x: i.spot.x, y: i.spot.y, count: 5, colors: ['#ffffff', i.glow], spread: Math.PI, speed: [30, 70], life: [500, 800], size: [1.6, 2.4], shape: 'plus', drag: 2 });
    },
    ray(i) {
      flare(i.spot, i.glow, i.reach * 0.7, 380);
      ring(i.spot, i.glow, i.reach * 0.75, 360);
      sparks(i, 10, { spread: 1, speed: [90, 220] });
    },
    shadow(i) {
      ring(i.spot, i.glow, i.reach * 1.25, 420, true);
      flare(i.spot, '#2a1e40', i.reach * 0.85, 440);
      specks.burst({ x: i.spot.x, y: i.spot.y, count: 12, colors: i.colors, spread: Math.PI, speed: [50, 130], life: [400, 700], size: [1.6, 3], shape: 'ember', drag: 3 });
    },
    sand(i) {
      flare(i.spot, i.glow, i.reach * 0.6, 320);
      specks.burst({ x: i.spot.x, y: i.spot.y, count: 14, colors: i.colors, spread: Math.PI, speed: [30, 90], life: [500, 850], size: [0.9, 1.7], shape: 'drop', gravity: 160, drag: 1.5, area: { width: i.figure * 0.6, height: i.figure * 0.5 } });
    },
    burrow(i) {
      const crack = piece('fx-c-cracks', { html: GROUND_CRACKS, width: i.reach * 1.1, height: i.reach * 0.42, color: '#2a1e10' });
      place(crack, feet(i));
      gone(crack, [{ transform: centred(0.3), opacity: 1 }, { transform: centred(1), opacity: 1, offset: 0.25 }, { transform: centred(1), opacity: 0 }], { duration: 700, easing: 'ease-out' });
      specks.burst({ x: i.spot.x, y: feet(i).y, count: 12, colors: ['#8a6a3a', '#6b4f2a', '#4a3520'], angle: -Math.PI / 2, spread: 0.9, speed: [120, 260], life: [450, 750], size: [1.6, 2.8], shape: 'drop', gravity: 520, drag: 1.2 });
      dust(feet(i), 7, { spread: 1.4, speed: [40, 110] });
      push(i, 1.2, -Math.PI / 2);
    },
    ambush(i) {
      rakes(i, 2, { size: i.reach * 0.85 });
      flare(i.spot, '#2a1e40', i.reach * 0.6, 320);
      bleed(i, 4);
    },
    web(i) {
      const element = piece('fx-c-web', { html: WEB, size: i.reach * 1.08 });
      place(element, i.spot);
      gone(element, [{ transform: centred(0.3, -30), opacity: 0 }, { transform: centred(1.05, 0), opacity: 1, offset: 0.2 }, { transform: centred(1, 0), opacity: 1, offset: 0.75 }, { transform: centred(1, 0), opacity: 0 }], { duration: 1000, easing: 'ease-out' });
      tint(i.card, '#f2f0e6', 0.35, 900);
    },
  };

  // A creature's blow from its card at its target, in its kind; arena-fx.js
  // calls it only with the animations on (it keeps the calm moves without).
  function strike(kind, { actor, target, from, to, onImpact, settle, id, blow }) {
    const c = { kind, actor, target, from, to, onImpact, settle, id, blow, glow: blow.glow, colors: blow.palette.specks, g: geometry(from, to), dim: null };
    return (STRIKES[kind] ?? STRIKES.fangs)(c);
  }

  // What the blow leaves on its target (arena-fx.js hit(), with the
  // animations on); `striker`, its striker's card.
  function impact(blow, card, point, angle, striker = null) {
    const kind = blow.creature;
    const theirs = pictureOf(card);
    const figure = Math.min(theirs.width, theirs.height);
    const i = { blow, card, point, angle, theirs, figure, spot: { x: theirs.x + theirs.width / 2, y: theirs.y + theirs.height * 0.55 }, reach: reachOf(card), strong: blow.strong, glow: blow.glow, colors: blow.palette.specks, tone: blow.kind, id: run(), mine: striker ? nowOf(striker) : null };
    (IMPACTS[kind] ?? IMPACTS.fangs)(i);
  }

  function reset() {
    bites.clear();
    for (const card of [...lifted]) lower(card);
  }

  return { strike, impact, reset };
}
