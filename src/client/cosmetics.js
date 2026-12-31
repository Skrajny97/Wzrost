// The Sklep Systemu's look (data/cosmetics.json; src/server/cosmetics.js): a
// portrait on the background worn, in place of the forest, and in the frame
// worn, with the frame's light, on Postać, in the shop's previews and on the
// card another player sees, the aura worn lighting the figure and the pet
// worn (chowaniec) at its feet or on its shoulder. In a frame the background,
// the figure and the pet stand in its window, smaller. The game's switch of
// animations stills the light and the pet (.calm in styles.css). A name in
// its frame's colour is ui.js framedName.

import { auraArt, cosmeticArt, formShown, portraitPerch, portraitPetSpot, portraitSprite, SPRITES } from './art.js';
import { crestFrame, crestGlint } from './crest.js';
import { h } from './dom.js';
import { evenFigure } from './figure-size.js';
// [Epickie skórki]
import { livingMap } from './art.js';
import { epicPortrait } from './epic-fx.js';
// [/Epickie skórki]
import { portrait } from './portraits.js';
import { evenly, sceneClock } from './scene-clock.js';
import { sharp } from './sharp.js';
import { state } from './state.js';

// How much of its portrait's height a figure takes, so that the background is seen
// round it (a moderator, 31.12.2026: „fajnie by było zobaczyć więcej tego tła”), and
// still the figure, not the background, is what one looks at (a player, the same day:
// „gdzieś w połowie tego co było a tego co jest”: 0.91 and 0.66), a little less on a
// computer, where the portrait is larger; an outfit shown for itself fills the portrait
// (WHOLE_FIGURE).
const FIGURE_PART = { phone: 0.8, computer: 0.74 };
const figurePart = () => (document.documentElement.dataset.layout === 'desktop' ? FIGURE_PART.computer : FIGURE_PART.phone);
export const WHOLE_FIGURE = 1;

// A frame's picture: its window and the points of its light are in its pixels.
const FRAME = { width: 180, height: 240 };
const across = (x) => `${(x / FRAME.width) * 100}%`;
const down = (y) => `${(y / FRAME.height) * 100}%`;

// The fireflies' ways, in the frame's pixels, one after another.
const FLIGHTS = [[3, -4], [-4, -2], [2, 4], [-3, 3], [4, 1], [-2, -4], [3, 3], [-4, 1], [1, -3]];

// An aura's motes: where each starts, in percent of the portrait across and
// down, and its way, in percent of the portrait, one after another.
const MOTES = [
  [22, 70, 6, -10], [74, 62, -5, -12], [30, 38, -6, -8], [68, 30, 5, -9], [16, 52, 4, -14], [82, 78, -6, -10],
  [40, 84, 3, -16], [58, 18, -4, -7], [26, 22, 5, -6], [76, 46, 4, -11], [48, 92, -3, -12], [62, 70, 6, -9],
];

// A cosmetic of the data by its id, or null.
export const cosmeticOf = (id) => (id ? (state.content?.cosmetics?.items.find((item) => item.id === id) ?? null) : null);

// The look of the player's own character, as a portrait takes it: its
// current form's, or the look of evolution it wears (cosmetics.form; art.js
// formShown). A member of its Drużyna on the way (scenes.js) has the same
// shape.
export const characterLook = (character) => ({
  classId: character.classId,
  appearance: character.appearance,
  skin: character.skin,
  evolution: formShown({ classId: character.classId, evolution: character.evolution?.current?.id, form: character.cosmetics?.form }),
  // The outfit worn (skórka), by the cosmetic's id.
  outfit: character.cosmetics?.outfit ?? null,
  // Its guild's crest, for the Ramka Sztandaru (crest.js).
  ...(character.guildCrest && { crest: character.guildCrest }),
});

// The layers of a portrait of `look` ({ classId, appearance, skin,
// evolution, outfit, crest }): the forest, or the background worn, with the
// figure over it, lit by the aura worn, and the pet worn by the figure; with a
// frame worn, all this in its window and the frame over it, the Ramka
// Sztandaru with the crest of the guild.
export function portraitLayers(look, { frame = null, background = null, aura = null, pet = null } = {}, part = figurePart()) {
  const figure = portraitSprite(look.classId, look.appearance, { skin: look.skin, evolution: look.evolution, outfit: look.outfit });
  const back = cosmeticArt(cosmeticOf(background)?.art);
  // A look without its figure keeps the drawn stand-in, with its own forest.
  const scenery = !figure
    ? portrait(look.classId)
    : back
      ? sharp(h('img', { src: back, alt: '', class: 'sprite portrait-background', decoding: 'async', draggable: 'false' }))
      : portrait(look.classId, { figure: false });
  // The forest covers a frame's window, narrower than the portrait.
  if (scenery instanceof SVGElement) scenery.setAttribute('preserveAspectRatio', 'xMidYMid slice');
  const art = h('div', { class: 'portrait-art' }, scenery, figure);
  const lit = cosmeticOf(aura)?.aura;
  if (figure && lit) light(art, figure, lit);
  const even = [art];
  let lives = false;
  // [Epickie skórki]
  const life = figure && livingMap('portraits', look.appearance, look.outfit);
  if (life) {
    figure.after(epicPortrait(figure, life));
    lives = true;
  }
  // [/Epickie skórki]
  if (figure && (lives || part < WHOLE_FIGURE)) evenFigure(figure, even, { part, whole: lives });
  const kept = cosmeticOf(pet)?.pet;
  const petted = kept && petLayer(kept.portrait, look, pet);
  const framed = cosmeticOf(frame);
  const layer = framed && frameLayer(framed, look.crest);
  if (!layer) {
    if (petted) art.append(petted);
    return [art];
  }
  // The window, a pixel of the frame further on each side, so no seam shows.
  const [left, top, right, bottom] = framed.window;
  const place = { left: across(left - 1), top: down(top - 1), right: across(FRAME.width - right - 2), bottom: down(FRAME.height - bottom - 2) };
  Object.assign(art.style, place);
  if (!petted) return [art, layer];
  // The pet stands where it stands in the window, but over the frame, so the
  // frame never hides it (the author: „niech chowańce będą ponad ramką”; a
  // player's fox at the figure's feet was under the frame's border).
  const over = h('div', { class: 'portrait-art portrait-art--pet' }, petted);
  even.push(over);
  Object.assign(over.style, place);
  return [art, layer, over];
}

// A portrait in a box of its own, 3:4, its width from `className`: a
// preview in the shop, the card another player sees.
export function portraitBox(look, worn, className, part) {
  const layers = portraitLayers(look, worn, part);
  return h('div', { class: `portrait-box ${className}${layers.length > 1 ? ' portrait-box--framed' : ''}`, 'aria-hidden': 'true' }, layers);
}

// The frame over the portrait, and its light (effect.kind): a band sweeping
// across the gold now and then, and glints on its rubies as it passes
// (shine; frost the same in a cold light, the Szron of Szczodre Gody); a
// pulsing glow and a line of light running down it (pulse);
// fireflies drifting and blinking about it (fireflies); its ambers lit from
// within, one after another (amber, the Słupy chramu); the Szczelina at its
// top flaring, and its light running down through the cracks into the
// crystals (rift, the Ramka Szczeliny, with a picture of what shines in it,
// <art>-light, as the mask); the marks on its posts lit by pairs from the
// threshold up, and a light that lives in each lantern (lanterns, the Wrota).
// The band and the line light only the frame's own pixels. The Ramka Sztandaru
// has the banner of its wearer's guild, whose sign glints where it is the
// brightest; the banner's shape is the same for all, so the light's mask is too.
const BANNER_FRAME = 'frame-guild-banner';
function frameLayer(item, crest) {
  const src = cosmeticArt(item.art);
  if (!src) return null;
  const { kind, lights = [] } = item.effect;
  let { points = [] } = item.effect;
  const art = h('img', { alt: '', class: 'sprite portrait-frame-art', decoding: 'async', draggable: 'false' });
  if (item.id === BANNER_FRAME) {
    crestFrame(art, src, crest);
    const [stag, glint] = [crestGlint(null), crestGlint(crest)];
    points = points.map((point) => (String(point) === String(stag) ? glint : point));
  } else art.src = src;
  // (The banner's picture is painted first: crest.js.)
  art.addEventListener('load', () => sharp(art), { once: true });
  const layer = h('div', { class: `portrait-frame portrait-frame--${kind}` }, art);
  if (!['fireflies', 'amber', 'lanterns'].includes(kind)) {
    const light = h('span', { class: 'portrait-frame-light' });
    const mask = kind === 'rift' ? (cosmeticArt(`${item.art}-light`) ?? src) : src;
    light.style.maskImage = `url("${mask}")`;
    light.style.webkitMaskImage = `url("${mask}")`;
    layer.append(light);
  }
  points.forEach(([x, y], index) => {
    const glints = kind !== 'fireflies';
    const spark = h('span', { class: glints ? 'portrait-frame-glint' : 'portrait-frame-firefly' });
    spark.style.left = across(x + 0.5);
    spark.style.top = down(y + 0.5);
    if (glints) {
      // As the band, from the left, reaches the ruby; the light of the
      // Szczelina comes down from the top.
      spark.style.animationDelay = kind === 'amber' ? `${(index * 1.5).toFixed(2)}s` : kind === 'lanterns' ? `${(Math.floor(index / 2) * 0.7).toFixed(2)}s` : kind === 'rift' ? `${((y / FRAME.height) * 1.9).toFixed(2)}s` : `${(0.2 + (x / FRAME.width) * 1.3).toFixed(2)}s`;
    } else {
      const [dx, dy] = FLIGHTS[index % FLIGHTS.length];
      spark.style.setProperty('--dx', String(dx));
      spark.style.setProperty('--dy', String(dy));
      spark.style.setProperty('--drift', `${4 + (index % 3) * 1.3}s`);
      spark.style.setProperty('--blink', `${1.8 + (index % 4) * 0.6}s`);
      spark.style.animationDelay = `${-index * 0.7}s, ${-index * 0.45}s`;
    }
    layer.append(spark);
  });
  lights.forEach(([x, y], index) => {
    const lantern = h('span', { class: 'portrait-frame-lantern' }, h('i'));
    lantern.style.left = across(x + 0.5);
    lantern.style.top = down(y + 0.5);
    // No two of them at the same moment of their light.
    lantern.style.setProperty('--at', `${-index * 1.9}s`);
    layer.append(lantern);
  });
  return layer;
}

// The motes of a braid (bloom), a half of them in each strand.
export const BRAID = 22;
// The heights the five lanterns (five) go round the figure at.
export const FIVE = [58, 66, 50, 62, 54];

// An aura (the Sklep Systemu; the author: "416 akcept", "417 akcept"): its
// light around the figure's outline, a halo behind it that swells and fades,
// and its motes drifting about the figure (drift), sparks rising from it
// (rise) or snow falling about it (fall, the Śnieżyca of Szczodre Gody). The
// auras of #431 (the author, 17.12.2026: „opcja dodania nowych aur do
// Sklepu Systemu”) move otherwise: leaves falling and swaying (leaves, the
// Aura Puszczy), sparks shooting up over a halo that beats as a heart
// (flare, the Aura Gniewu), motes circling the figure (orbit, the Aura
// Czarów), stars flashing in their places (twinkle, the Aura Jasności) and
// sparks flying off to the sides (sparkler, the Złote Iskry of New Year),
// and five lanterns going round the figure one after another (five, the
// Aura Wypraw of the Mapa za Bramą).
// The Aura Szczeliny (shards) has pictures of its own: crystals that go
// round the figure, behind it and before it, drawn by a clock (riftRing).
// The halo is the figure again, under it, all in the light; the game's
// switch of animations stills it all (.calm in styles.css).
export function light(art, figure, { glow, glow2 = glow, spark, spark2 = spark, sparks }) {
  art.style.setProperty('--aura-glow', glow);
  art.style.setProperty('--aura-glow-2', glow2);
  art.style.setProperty('--aura-spark', spark);
  art.style.setProperty('--aura-spark-2', spark2);
  art.classList.add(`aura-art--${sparks}`);
  figure.classList.add('aura-figure');
  const halo = figure.cloneNode(true);
  halo.classList.replace('aura-figure', 'aura-halo');
  figure.before(halo);
  if (sparks === 'shards') {
    // About the figure (96 × 128), a little wider and higher than it.
    const { width, height } = SPRITES.portraits;
    const [behind, before] = [0, 1].map(() => h('div', { class: 'portrait-pet-figure' }));
    const rings = riftRing(sceneClock(before, before, 0), { box: [-2, -5, 100, 133], within: [width, height], unit: 2 });
    behind.append(rings.behind);
    before.append(rings.before);
    halo.before(h('div', { class: 'portrait-pet-space' }, behind));
    art.append(h('div', { class: 'portrait-pet-space' }, before));
    return;
  }
  const motes = h('div', { class: `aura-motes aura-motes--${sparks}` });
  // Snow falls thicker: the motes twice, the second time mirrored.
  const spots = sparks === 'five' ? FIVE.map((y) => [50, y, 0, 0]) : sparks === 'bloom' ? Array.from({ length: BRAID }, () => [50, 92, 0, 0]) : sparks === 'fall' ? [...MOTES, ...MOTES.map(([x, y, dx, dy]) => [100 - x, Math.min(96, y + 8), -dx, dy])] : MOTES;
  spots.forEach((spot, index) => {
    const mote = h('span');
    const { x, y, dx, dy } = moteWay(sparks, spot, index);
    mote.style.left = `${x}%`;
    mote.style.top = `${y}%`;
    mote.style.setProperty('--dx', `${dx}cqw`);
    mote.style.setProperty('--dy', `${dy}cqh`);
    mote.style.animationDelay = `${(-index * (sparks === 'bloom' ? 8.4 / BRAID : sparks === 'five' ? 1.4 : 0.53)).toFixed(2)}s`;
    motes.append(mote);
  });
  art.append(motes);
}

// The shards of the Aura Szczeliny: how high each goes round the figure, how
// wide and how tilted its round is, all in shares of the box about the figure
// (none before the face).
const SHARDS = [[0.39, 0.38, 0.08], [0.7, 0.34, -0.06], [0.5, 0.41, 0.08], [0.83, 0.36, -0.06], [0.12, 0.3, -0.07], [0.61, 0.39, 0.06]];
// Their sheet (art.js, auras): six pictures of a turn, 12 × 16, a row each
// shard's; until what share of the turn each of them stands, the first once
// more at its end.
const SHARD = { width: 12, height: 16, rows: 4, turn: [0.28, 0.4, 0.5, 0.6, 0.72, 0.84] };
// One round in seven seconds, and in how many pictures of it a shard turns
// about itself, the same number of times in every round.
const ROUND = evenly(168, 24);
const TURNS = [28, 42, 56];
let shardSheet = null;

/**
 * The shards on their way round, those behind the figure and those before it
 * on a canvas each, so a shard passes behind the figure and comes out again.
 * The scene's clock draws them with the rest that moves there: as CSS
 * animations, a dozen of them on each side, they cost the page more than all
 * that walks in the scene.
 * @param {ReturnType<typeof sceneClock>} clock
 * @param {{ box: number[], within: number[], unit?: number }} place the box
 *   they go round (x, y, width, height) in the element the canvases lie in,
 *   of the size `within`, both in the pixels of the figure; `unit`: so many
 *   of the canvas's to one of these
 */
export function riftRing(clock, { box: [left, top, wide, high], within: [width, height], unit = 1 }) {
  // Room for a shard at the edge of the box.
  const room = 10;
  const [across, down] = [wide + 2 * room, high + 2 * room];
  const [behind, before] = ['aura-ring aura-ring--behind', 'aura-ring'].map((className) => {
    const canvas = h('canvas', { class: className, width: across * unit, height: down * unit });
    Object.assign(canvas.style, {
      left: `${((left - room) / width) * 100}%`,
      top: `${((top - room) / height) * 100}%`,
      width: `${(across / width) * 100}%`,
      height: `${(down / height) * 100}%`,
    });
    return canvas;
  });
  const [far, near] = [behind, before].map((canvas) => canvas.getContext?.('2d') ?? null);
  const draw = (index) => {
    for (const brush of [far, near]) brush.clearRect(0, 0, across * unit, down * unit);
    SHARDS.forEach(([y, dx, dy], shard) => {
      const part = (index / ROUND.at.length + shard / SHARDS.length) % 1;
      const angle = part * 2 * Math.PI;
      const turned = (index % TURNS[shard % TURNS.length]) / TURNS[shard % TURNS.length];
      const picture = SHARD.turn.findIndex((until) => turned < until);
      (part < 0.5 ? near : far).drawImage(
        shardSheet,
        Math.max(0, picture) * SHARD.width,
        (shard % SHARD.rows) * SHARD.height,
        SHARD.width,
        SHARD.height,
        Math.round((room + wide * (0.5 - dx * Math.cos(angle)) - SHARD.width / 2) * unit),
        Math.round((room + high * (y + dy * Math.sin(angle)) - SHARD.height / 2) * unit),
        SHARD.width * unit,
        SHARD.height * unit,
      );
    });
  };
  if (far && near) {
    for (const brush of [far, near]) brush.imageSmoothingEnabled = false;
    shardsHere().then(() => clock.add({ ...ROUND, draw })).catch(() => {});
  }
  return { behind, before };
}

// Their sheet, loaded once for all.
async function shardsHere() {
  if (shardSheet) return;
  const image = new Image();
  image.src = auraArt('rift-shards');
  await image.decode();
  shardSheet = image;
}

// Where a mote of the portrait starts and where it goes (in hundredths of
// the portrait): about its place (drift, twinkle in it), up (rise, and
// flare higher), out to its side in an arc (sparkler), down from higher up,
// snow (fall) and swaying leaves
// (leaves, --dx its sway), or round the figure at its height (orbit, --dx
// the round's half width, --dy how far it tilts).
function moteWay(sparks, [x, y, dx, dy], index) {
  if (sparks === 'rise') return { x, y, dx, dy: -14 - (index % 4) * 4 };
  if (sparks === 'flare') return { x, y: Math.min(96, y + 6), dx: dx / 2, dy: -24 - (index % 4) * 6 };
  if (sparks === 'sparkler') return { x: 50 + (x - 50) * 0.45, y: Math.min(78, y * 0.8), dx: (x < 50 ? -1 : 1) * (10 + (index % 4) * 5), dy: -6 - (index % 3) * 4 };
  if (sparks === 'fall') return { x, y: Math.max(0, y - 24), dx: dx / 2, dy: 16 + (index % 4) * 5 };
  if (sparks === 'leaves') return { x, y: Math.max(0, y - 30), dx: 4 + (index % 3) * 2, dy: 24 + (index % 4) * 5 };
  if (sparks === 'bloom') return { x: 50, y: 93, dx: (index % 2 ? -1 : 1) * 32, dy: -84 };
  if (sparks === 'orbit') return { x: 50, y, dx: 30 + (index % 3) * 5, dy: (index % 2 ? 1 : -1) * 3 };
  if (sparks === 'five') return { x: 50, y, dx: 36, dy: 7 };
  return { x, y, dx, dy };
}

// A pet on the portrait (the Sklep Systemu's chowaniec; the author: "541.1,
// 541.2, 541.3 A wszystko"): its frames at its place in the figure's own
// pixels (pet.portrait in data/cosmetics.json), counted from the portrait's
// corner, or from the shoulder of the portrait of `look` where a pet
// perches (anchor "shoulder"; art.js portraitPerch), in a box standing where
// the figure is drawn (.sprite--portrait), so the pet keeps its place on a
// portrait of any size and in a frame's window. Its frames play in steps,
// as the scenes' sheets do; with the animations off it stands on the first.
function petLayer({ file, size, frames, fps, x, y, anchor }, look, petId) {
  const { width, height } = SPRITES.portraits;
  const [fromX, fromY] = anchor === 'shoulder' ? portraitPerch(look.classId, look.appearance, look.evolution, look.outfit) : [0, 0];
  // Some portraits hold something where the pet would be; there it has a
  // place of its own (art.js petSpots).
  const [left, top] = portraitPetSpot(petId, look.classId, look.appearance, look.evolution, look.outfit) ?? [fromX + x, fromY + y];
  const pet = h('span', { class: 'portrait-pet' });
  Object.assign(pet.style, {
    left: `${(left / width) * 100}%`,
    top: `${(top / height) * 100}%`,
    width: `${(size / width) * 100}%`,
    height: `${(size / height) * 100}%`,
  });
  pet.style.setProperty('--sheet', `url("/${file}")`);
  pet.style.setProperty('--sheet-width', `${frames * 100}%`);
  // A background's position in percent moves it by that part of what it is
  // wider than the box: the last frame is at 100%.
  if (frames > 1) {
    sceneClock(pet, pet, 0).add({
      ...evenly(frames, fps),
      draw: (index) => {
        pet.style.backgroundPosition = `${(index / (frames - 1)) * 100}% 0`;
      },
    });
  }
  // One on the ground keeps to the portrait's bottom, wherever the figure's feet are.
  const ground = top + size > height;
  return h('div', { class: 'portrait-pet-space' }, h('div', { class: `portrait-pet-figure${ground ? ' portrait-pet-figure--ground' : ''}` }, pet));
}
