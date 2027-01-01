// Looping scenes while the character works in a profession or explores
// (data/animations.json): the figure at work in the place of its profession,
// or walking in place on a path while the land of the exploration's region
// drifts behind it. With the game's animations off (motion.js) they stand
// still. They take the light of the hour in Poland, and now and then show a
// rare moment: a bird crossing the sky, steam from the cauldron, sparks from
// the hammer, or the shadow of a creature of the place passing far away. On
// the way the character's aura lights it, its trail glows behind it and up
// to three pets go with it (the Sklep Systemu; pet-places.js).

import { companionRiderId, companionWalkerId, companionWalkerSheet, dishSprite, herbSprite, itemSprite, monsterSprite, placeArt, potionSprite, riderFile, riderLook, walkerLook, walkerSheet } from './art.js';
import { bakedLight, reachOf } from './baked.js';
import { BRAID, FIVE, characterLook, cosmeticOf, riftRing } from './cosmetics.js';
import { h } from './dom.js';
// [Epickie skórki]
import { livingMap } from './art.js';
import { epicFlown, epicHooves, epicRide, epicSeat, epicWalk } from './epic-fx.js';
// [/Epickie skórki]
import { clearView, farView } from './far-view.js';
import { flyOn } from './flight-stage.js';
import { sizesOf } from './flight.js';
import { fullMotion, motionOn } from './motion.js';
import { besideSpot, petSpots, petsShown } from './pet-places.js';
import { WALK_BEATS, evenly, pictureAt, sceneClock } from './scene-clock.js';
import { state } from './state.js';
import { columnsOf, stripOf } from './strip.js';
import { bandPrint, isBand, livingBand, prepareBands } from './trail-bands.js';
import { clearLine, clearWidth, walkLine } from './walk-line.js';
import { zoomDrawn } from './zoom.js';

// Sheets and lands are drawn at twice their size (a sheet with its own
// scale at that), the path at three times.
// A land's strip is two land pictures side by side (the second mirrored, so
// it repeats without a seam), and the path one tile that repeats.
const SCALE = 2;
const LAND = { width: 384, height: 96 };
// The Walka scene is as high as its land.
const HEIGHT = LAND.height * SCALE;
const PATH = { width: 64, height: 16, scale: 3 };
// The bird is two frames of 11 × 5, drawn at three times.
const BIRD = { width: 11, height: 5, scale: 3 };
// How long a footprint of a trail glows, in seconds, drifting away with the path;
// and how far behind the walker's middle it begins, with its light.
const STEP_LIFE = 2.6;
const PRINT = 14;
// The shelf under a work holds this many things done.
const SHELF = 6;

const hourFormat = new Intl.DateTimeFormat('pl-PL', { hour: 'numeric', hourCycle: 'h23', timeZone: 'Europe/Warsaw' });
const config = () => state.content.animations;
const pick = (list) => list[Math.floor(Math.random() * list.length)];

// dawn, day, dusk or night at this hour in Poland, for the scenes and the
// camp board.
export function dayPart() {
  const hour = Number(hourFormat.format(new Date()));
  let part = 'day';
  for (const { id, from } of config().dayParts) if (hour >= from) part = id;
  return part;
}

// The address of a sheet, with the number of its frames and their size. A phone
// shows a picture from its own store for a day before the new one
// (src/client/_headers), so after a release that draws a sheet anew it would
// cut the old picture by the new numbers (0.8.64: the horses in pieces). With
// other numbers it is another address, which the store does not hold yet.
export const sheetUrl = (file, { frames, width, height }) => `/${file}?${frames}x${width}x${height}`;
const squareUrl = (sheet) => sheetUrl(sheet.file, { frames: sheet.frames, width: sheet.size, height: sheet.size });

// A sheet's frames, played in a loop.
function frames(sheet, className) {
  const element = h('div', { class: `scene-frames ${className}` });
  const size = sheet.size * (sheet.scale ?? SCALE);
  element.style.setProperty('--sheet', `url("${squareUrl(sheet)}")`);
  element.style.setProperty('--frame', `${size}px`);
  element.style.setProperty('--sheet-width', `${size * sheet.frames}px`);
  element.style.setProperty('--frames', String(sheet.frames));
  element.style.setProperty('--duration', `${sheet.frames / sheet.fps}s`);
  return element;
}

// The same in the Walka scene, where the scene's clock plays them
// (scene-clock.js) instead of CSS.
function clockedFrames(clock, sheet, className) {
  const element = frames(sheet, className);
  const size = sheet.size * (sheet.scale ?? SCALE);
  const part = clock.add({ ...evenly(sheet.frames, sheet.fps), draw: sheetDrawer(element, size) });
  PICTURES.set(element, [{ element, src: squareUrl(sheet), frames: sheet.frames, width: size, height: size, part }]);
  return element;
}

// Shows picture `index` of a row of them, each `width` pixels wide.
const sheetDrawer = (element, width) => (index) => {
  element.style.backgroundPosition = `${-index * width}px 0px`;
};

// A work's sheet, by its profession; a Kultywacja, which is none but stands
// among the orders of a queue as they do (work-queue.js), has its own.
const workSheet = (id) => (id === 'cultivation' ? config()?.cultivation : config()?.work[id]) ?? null;

// The scene of a work under way: the figure at work (over the picture of
// its place, when the place has one) and a shelf of the things done so far;
// with `avatar`, the Awatar Systemu's, in the System's light. Null for a
// profession without a scene.
export function workScene(professionId, activity, { avatar = false } = {}) {
  const stage = workFigure(professionId, { avatar });
  if (!stage) return null;
  const sheet = workSheet(professionId);
  const shelf = workShelf(activity);
  if (sheet.moment) nowAndThen(stage, () => (sheet.moment.kind === 'bird' ? bird(stage) : burst(stage, sheet.moment)));
  return { element: h('div', { class: 'scene', 'aria-hidden': 'true' }, stage, shelf.element), update: shelf.update };
}

// The stage of that scene alone, the figure at work in its place in the
// light of the hour; `small`, at half its size, for the workers on the
// Profesje tab (work-queue.js). Null for a profession without a scene.
export function workFigure(professionId, { avatar = false, small = false } = {}) {
  const sheet = workSheet(professionId);
  if (!sheet) return null;
  const scale = (sheet.scale ?? SCALE) / (small ? 2 : 1);
  const stage = h('div', { class: `scene-stage${small ? ' scene-stage--small' : ''} scene--${dayPart()}${avatar ? ' scene--avatar' : ''}`, 'aria-hidden': 'true' }, frames({ ...sheet, scale }, `scene-figure${scale < 1 ? ' scene-figure--shrunk' : ''}`));
  // The figure's loop at the phase of the page's clock, as the walk's: a
  // screen drawn anew, as a catch of a Kulka Profesji draws it (orbs.js),
  // goes on where it was (styles.css).
  stage.style.setProperty('--scene-phase', `${(-performance.now() / 1000).toFixed(3)}s`);
  const art = sheet.place && placeArt(sheet.place);
  if (art) {
    stage.classList.add('scene-stage--place');
    stage.style.setProperty('--place-art', `url("${art}")`);
  }
  return stage;
}

// A scene of one sheet looping in its stage in the light of the hour, as a
// work's figure plays (workScene), without a place, shelf or moments: the
// Kultywacja's (cultivation.js, data/animations.json `cultivation`); with
// `avatar`, an Awatar Systemu's, in the System's light as its work. Null
// without a sheet.
export function loopScene(sheet, className = '', { avatar = false } = {}) {
  if (!sheet) return null;
  const stage = h('div', { class: `scene-stage scene--${dayPart()}${avatar ? ' scene--avatar' : ''}` }, frames(sheet, 'scene-figure'));
  stage.style.setProperty('--scene-phase', `${(-performance.now() / 1000).toFixed(3)}s`);
  return h('div', { class: `scene${className ? ` ${className}` : ''}`, 'aria-hidden': 'true' }, stage);
}

// The Walka scene of an exploration under way: the character in its own look
// and skin tone (or its evolution's), or the System's figure for a look not
// drawn walking yet, in the light of its aura, with its trail behind and its
// pets beside it. On a Drużyna's trip the others who went walk beside it, each
// in its own look, on its own mount and with its own aura and trail, and with
// its first pet while there is room (640 A; a player's idea via the author: "dostawić dane klasy w danym
// odcieniu skóry i kolejności obok siebie w jakiejś odległości by sie nie
// nakladaly"; since 1.12.2026 the copies of the others), and the companions
// from the Kwatery who went walk in the same line, after them (648). So do all
// of a guild's five beyond the Brama Wypraw (guild-map.js, 25.12.2026).
// `character` is another than the player's own as it is only where pets are
// being chosen (pet-picker.js). `far`: seen from farther away where the
// screen allows it, as the exploration under way is (far-view.js, 3437 B).
// `clear`: from as far as it takes for nobody to be over anybody, each with
// what is its own (the five; walk-line.js clearLine), and as low as they are
// small; `width`: how wide the scene will be then, so it has its height from
// the first.
export function walkScene(activity, character = state.character, { far = false, clear = false, width = 0 } = {}) {
  const walk = config()?.walk;
  if (!walk) return null;
  const land = h('div', { class: 'scene-land' });
  const stage = h('div', { class: `scene-walk scene--${dayPart()}` }, land, h('div', { class: 'scene-path' }));
  // The scene's loops (the land, the path, the walk and the trot) at the
  // phase of the page's clock, all together as before: a screen drawn anew,
  // as a catch of a Kulka Systemu draws it (orbs.js), goes on where it was
  // instead of starting the land and the path over (styles.css).
  const phase = performance.now();
  stage.style.setProperty('--scene-phase', `${(-phase / 1000).toFixed(3)}s`);
  const clock = sceneClock(stage, land, phase);
  const party = [
    character,
    ...(activity.party?.walkers ?? []).map(wayCharacter),
    ...(activity.companions ?? []).map(companionWalker),
  ];
  const apart = clear && canZoom();
  const members = party.map((each, index) => member(clock, walk, each, index, party.length, apart));
  // A mount in the air (the Smok) goes behind those on the ground, so its
  // wings and tail hide nobody; of several the one behind over the one ahead,
  // so no wing covers the next one's head, and their riders over all of them
  // (styles.css, .scene-member--air).
  stage.append(...members.filter(inAir), ...members.filter((holder) => !inAir(holder)));
  const rides = members.flatMap((holder) => [...holder.querySelectorAll('.scene-ride')]);
  // Those on foot beside the pony walk bigger than beside a horse (1081 B:
  // walk.mounts.<id>.afoot); beside riders of both, the smallest scale.
  const afoot = rides.length > 0 ? Math.min(...rides.map((element) => Number(element.dataset.afoot) || AFOOT)) : 1;
  if (rides.length > 0) {
    stage.classList.add('scene-walk--riders');
    if (afoot !== AFOOT) stage.style.setProperty('--afoot-scale', String(afoot));
  }
  // With two or three riding, those on the ground too go in layers, the one
  // behind over the one ahead, so its head is seen (3437, styles.css
  // .scene-member--ground).
  if (rides.length > 1) for (const holder of members) if (!inAir(holder)) onGround(holder);
  // [Epickie skórki]
  const seen = () => (Number.parseFloat(stage.style.getPropertyValue('--far')) || 1) * screenRatio();
  for (const holder of members) LIVING.get(holder)?.(afoot, seen);
  // [/Epickie skórki]
  const strip = walk.lands[activity.regionId];
  if (strip) stage.style.setProperty('--land', `url("/${strip}")`);
  stage.style.setProperty('--land-width', `${LAND.width * SCALE}px`);
  stage.style.setProperty('--land-height', `${HEIGHT}px`);
  const pets = petsAlong(clock, stage, party, apart ? 1 : undefined);
  if (apart) standClear(stage, land, members, pets, { walk, party, afoot, width });
  else {
    const view = far ? () => seeFromAfar(stage, land) : null;
    view?.();
    arrange(stage, members, pets, { figure: boxOf(walk, members[0]), walkers: members.map((holder) => placeOf(walk, holder, afoot)), view });
  }
  stage.style.setProperty('--land-duration', `${(LAND.width * SCALE) / walk.landSpeed}s`);
  stage.style.setProperty('--path', `url("/${walk.path}")`);
  stage.style.setProperty('--path-width', `${PATH.width * PATH.scale}px`);
  stage.style.setProperty('--path-height', `${PATH.height * PATH.scale}px`);
  stage.style.setProperty('--path-duration', `${(PATH.width * PATH.scale) / walk.pathSpeed}s`);
  nowAndThen(stage, () => (pick(walk.moments) === 'shadow' ? shadow(stage, activity) : bird(stage)));
  return { element: h('div', { class: 'scene', 'aria-hidden': 'true' }, stage), update: () => {} };
}

// The scene seen from farther away (far-view.js), or as from near on a screen
// that has no even size for it; the scale of those in it. styles.css draws
// them, their pets and the path at --far (.scene-walk--far), and the land has
// a size of its own. `line`: of those who are to go clear of each other, how
// wide the scene is and what they need of it.
const SCENE = { height: HEIGHT, path: PATH.height * PATH.scale, land: { height: LAND.height, scale: SCALE } };
function seeFromAfar(stage, land, line = null) {
  const seen = line ? clearView(screenRatio(), SCENE, line) : farView(screenRatio(), SCENE);
  stage.classList.toggle('scene-walk--far', seen !== null);
  stage.style.setProperty('--far', String(seen?.scale ?? 1));
  land.style.setProperty('--land-width', `${LAND.width * (seen?.land ?? SCALE)}px`);
  land.style.setProperty('--land-height', `${LAND.height * (seen?.land ?? SCALE)}px`);
  if (line) stage.style.setProperty('--land-height', `${seen.height}px`);
  return seen?.scale ?? 1;
}

// How many of the screen's pixels one of the page's takes, the game's own size
// counted in (zoom.js); 1 where the browser cannot draw a part of the page
// smaller pixel for pixel (a Firefox before 126), so that it is not.
const canZoom = () => typeof CSS === 'object' && Boolean(CSS.supports?.('zoom', '0.5'));
const screenRatio = () => (canZoom() ? ((window.devicePixelRatio || 1) * zoomDrawn()) / 100 : 1);

// The scene laid out for its width: once it has one, and again when it
// changes, never in between. First the line of a Drużyna or the companions
// (walk-line.js; `walkers`, what each of them takes in it), kept whole in the
// scene, then the pets, each at its spot about the figures (pet-places.js),
// out of the line's measure. All in the scene's own pixels: from farther away
// (`view`) it is so much wider and higher for those in it.
function arrange(stage, members, pets, { figure, walkers, view }) {
  const company = members.length > 1;
  if (!company && pets.length === 0 && !view) return;
  const fit = () => {
    if (!stage.isConnected) return;
    const box = stage.getBoundingClientRect();
    if (box.width === 0) return;
    const scale = view?.() ?? 1;
    const width = box.width / scale;
    const line = company ? walkLine(walkers, width) : null;
    line?.at.forEach((x, index) => (members[index].style.left = `${x}px`));
    stage.style.setProperty('--scene-width', `${Math.round(width)}px`);
    const sky = Math.round(HEIGHT / scale) - HEIGHT;
    const shown = petsShown(pets, { width: box.width, company });
    const spots = petSpots(shown.map((index) => pets[index]), { width, sky, figure, line });
    pets.forEach(({ element }, index) => {
      const spot = spots[shown.indexOf(index)];
      element.hidden = !spot;
      if (spot) stand(pets[index], spot, figure);
    });
  };
  if (typeof ResizeObserver === 'function') new ResizeObserver(fit).observe(stage);
}

// The same for those who are to go clear of each other (a guild's five;
// walk-line.js clearLine): each by its own width with a gap to the next, seen
// from as far as they need, one pet at most behind its owner where there is a
// place for it, and each trail no longer than to the next one. Softly drawn
// where a pixel of a picture is less than one of the screen's (far-view.js
// clearView): all of them, or those on foot alone, who are smaller.
function standClear(stage, land, members, pets, { walk, party, afoot, width: known }) {
  const line = members.map((holder, index) => clearOf(walk, holder, party[index], afoot));
  const scaleOf = (holder) => (isAfoot(holder) ? afoot : 1);
  const beside = pets.map((pet) => ({ ...besideSpot(pet.pet, { riding: !isAfoot(members[pet.member]), scale: scaleOf(members[pet.member]) }), of: pet.member }));
  const need = clearWidth(line);
  const see = (width) => {
    const scale = seeFromAfar(stage, land, { width, need });
    const pixels = scale * screenRatio();
    stage.classList.toggle('scene-walk--soft', pixels < 0.99);
    stage.classList.toggle('scene-walk--soft-afoot', pixels * afoot < 0.99);
    return scale;
  };
  if (known > 0) see(known);
  const fit = () => {
    if (!stage.isConnected) return;
    const box = stage.getBoundingClientRect();
    if (box.width === 0) return;
    const width = box.width / see(box.width);
    const { at, pets: places, behind } = clearLine(line, width, beside, FIRE.get(members[0].querySelector('.scene-ride')) ?? 0);
    members.forEach((holder, index) => {
      holder.style.left = `${at[index]}px`;
      holder.style.setProperty('--trail-room', `${Math.floor(behind[index] / scaleOf(holder))}px`);
      TRAILS.set(holder, { room: behind[index], scale: scaleOf(holder) });
    });
    pets.forEach((pet, index) => {
      const place = places[index];
      pet.element.hidden = place === null;
      if (place !== null) stand(pet, { ...beside[index], x: place + beside[index].inset }, null);
    });
  };
  if (typeof ResizeObserver === 'function') new ResizeObserver(fit).observe(stage);
}
// How long a trail those have who go clear of each other, and what the one in
// the lead would like to have free before it (fly).
const TRAILS = new WeakMap();
const FIRE = new WeakMap();

// Another member of the trip as the scene draws a character, from its look on
// the way (activity.party.walkers, parties.js): in the shape of the player's
// own, with the outfit or the look of evolution it wears among its cosmetics.
function wayCharacter(look) {
  return {
    classId: look.classId,
    appearance: look.appearance,
    skin: look.skin,
    evolution: look.evolution ? { current: { id: look.evolution } } : null,
    mount: look.mount ? { id: look.mount } : null,
    cosmetics: { mountSkin: look.mountSkin, aura: look.aura, trail: look.trail, pets: look.pets, pet: look.pet, outfit: look.outfit ?? null, form: look.form ?? null },
  };
}

// A companion from the Kwatery who went along (activity.companions,
// characters.js): its class and its fixed look, its form's once it has
// evolved (#371), with no aura, trail or pet.
// From the character's first mount from the Stajnia on, each companion rides
// a horse of its own, all the same one and none of the Stajnia's (1559–1569:
// the author, „kiedy gracz kupuje wierzchowca to towarzysze idą za nim, a
// powinni jechać na swoich koniach”); only the look, nothing else changes.
// In a guild's five it may be somebody else's: then `rides` says whether that
// one has a mount (guild-map.js on the server).
const COMPANION_MOUNT = 'companion-horse';
function companionWalker({ classId, appearance, form = null, rides = Boolean(state.character?.mount) }) {
  return { classId, appearance, form, companion: true, mount: rides ? { id: COMPANION_MOUNT } : null };
}

// The sheet of a character walking in its look (cosmetics.js characterLook:
// its form's, or the outfit or the look of evolution it wears), or null.
function walkerOf(character) {
  const look = characterLook(character);
  return walkerSheet(look.classId, look.appearance, look.skin, look.evolution, look.outfit);
}

// That look as walk.walker.drawn has it, a companion's too.
function lookOf(character) {
  if (character.companion) return `companion-${companionWalkerId(character.classId, character.appearance, character.form)}`;
  const look = characterLook(character);
  return walkerLook(look.classId, look.appearance, look.evolution, look.outfit);
}

// Whether the one in this holder rides through the air (walk.mounts.<id>.flies),
// and whether it walks.
const inAir = (holder) => holder.querySelector('.scene-ride')?.dataset.flies !== undefined;
const isAfoot = (holder) => holder.classList.contains('scene-member--afoot');

// One on the ground among two or three riding: no layer of the holder's own,
// and one on foot in the layer of the mounts (.scene-member--ground).
function onGround(holder) {
  holder.style.zIndex = isAfoot(holder) ? '3' : '';
  if (!isAfoot(holder)) holder.classList.add('scene-member--ground');
}

// One walker on the way, in a holder of its own with its light and its
// trail. With others on the way (`count` over one: a Drużyna, the
// companions) the holders stand in a line (arrange): the character in front,
// on the right, leading the way, and each next one behind it to the left, on
// the same ground.
// One on foot (.scene-member--afoot) walks smaller beside a rider. `apart`: in
// a line where they go clear of each other (standClear).
function member(clock, walk, character, index, count, apart = false) {
  const own = character?.companion ? companionWalkerSheet(character.classId, character.appearance, character.form) : character ? walkerOf(character) : null;
  // With the next one in the line close behind.
  const near = index < count - 1;
  const ridden = ride(clock, walk, character, index, near);
  const figure = ridden ?? (own ? clockedFrames(clock, { ...walk.walker, file: own }, 'scene-walker scene-walker--own') : clockedFrames(clock, walk.figure, 'scene-walker'));
  const holder = h('div', { class: `scene-member${index > 0 ? ' scene-member--other' : ''}${ridden ? '' : ' scene-member--afoot'}` }, figure);
  if (apart && own && !ridden) holder.dataset.look = lookOf(character);
  if (count > 1 && inAir(holder)) holder.classList.add('scene-member--air');
  else if (count > 1) holder.style.zIndex = String(2 + count - index);
  const worn = character?.cosmetics;
  const aura = cosmeticOf(worn?.aura)?.aura;
  if (aura) lightWalker(clock, holder, figure, aura);
  const trail = cosmeticOf(worn?.trail)?.trail;
  // Nothing in the air leaves a print on the path: only a trail that itself
  // floats is left there, under the claws.
  if (trail && (!inAir(holder) || FLOATING.has(trail.style))) footprints(clock, holder, trail, walk, { riding: figure.classList.contains('scene-ride'), flying: inAir(holder), wanted: index > 0 ? fullMotion : motionOn, apart });
  // [Epickie skórki]
  // An epic skin lives by itself, and the road answers its steps, unless a
  // trail from the shop lies there; once it is known how large it walks beside
  // those who ride (walkScene).
  const life = own && livingOn(ridden ? 'riders' : 'walkers', character, index);
  const hooves = HOOVES.get(figure);
  if (life && hooves && !trail) epicHooves(clock, holder, { ...hooves, living: life.living, speed: walk.pathSpeed, apart });
  if (life && !ridden) {
    const { size, frames } = walk.walker;
    LIVING.set(holder, (scale, seen) => epicWalk(clock, holder, figure, { src: squareUrl({ ...walk.walker, file: own }), life, size: { width: size, height: size, frames }, seed: index, marks: !trail, speed: walk.pathSpeed / scale, bottom: 'var(--walker-bottom)', apart, near, ...(scale !== 1 && { pixels: () => scale * seen() }) }));
  }
  // [/Epickie skórki]
  return holder;
}
// [Epickie skórki]

// What the look of one on the way lives by (art.js livingMap): null for any but
// an epic skin and, with the economical animations, for the others with the
// player, as their sparks and trails are.
function livingOn(kind, character, index) {
  if (character.companion || (index > 0 && !fullMotion())) return null;
  const { appearance, outfit } = characterLook(character);
  return livingMap(kind, appearance, outfit);
}
// The walkers who do, by their holders, and what a flight's rider does it by,
// by its ride; and where the hooves of a ride come down
// (walk.mounts.<id>.hooves), and how its pictures go, for what an epic skin's
// mount throws up.
const LIVING = new WeakMap();
const HOOVES = new WeakMap();
// [/Epickie skórki]

// The box about a walker's body for its aura's motes (.scene-aura-motes in
// styles.css).
const BODY = [80, 110];

// The aura on the way: its light around the walking figure (or the rider and
// the mount), and its motes about it, or sparks rising, as on the portrait.
function lightWalker(clock, holder, figure, { glow, glow2 = glow, spark, spark2 = spark, sparks }) {
  holder.style.setProperty('--aura-glow', glow);
  holder.style.setProperty('--aura-glow-2', glow2);
  holder.style.setProperty('--aura-spark', spark);
  holder.style.setProperty('--aura-spark-2', spark2);
  // One in the air has its light on its own canvases (fly).
  if (!figure.querySelector('canvas')) figure.classList.add('scene-aura');
  const riding = figure.classList.contains('scene-ride');
  // The Aura Szczeliny goes round behind the figure too: a layer on each side
  // of it, in the ride's box or about the walker's body (.scene-aura-motes).
  if (sparks === 'shards') {
    const size = riding ? ['--ride-width', '--ride-height'].map((name) => parseFloat(figure.style.getPropertyValue(name))) : BODY;
    const rings = riftRing(clock, { box: [0, 0, ...size], within: size });
    const layers = [rings.behind, rings.before].map((ring, index) => h('div', { class: `scene-aura-motes${riding ? ' scene-aura-motes--ride' : ''}${index === 0 ? ' scene-aura-motes--behind' : ''} aura-motes` }, ring));
    if (riding) for (const layer of layers) for (const name of ['--ride-width', '--ride-height']) layer.style.setProperty(name, figure.style.getPropertyValue(name));
    figure.before(layers[0]);
    figure.after(layers[1]);
    bakeAura(figure, glow2 === glow ? glow : [glow, glow2]);
    return;
  }
  const motes = h('div', { class: `scene-aura-motes${riding ? ' scene-aura-motes--ride' : ''} aura-motes aura-motes--${sparks}` });
  // Riding, the motes go about the rider and the mount, the ride's own box.
  if (riding) for (const name of ['--ride-width', '--ride-height']) motes.style.setProperty(name, figure.style.getPropertyValue(name));
  for (let index = 0; index < (sparks === 'bloom' ? BRAID : sparks === 'five' ? FIVE.length : 8); index += 1) {
    const mote = h('span');
    const { x, y, dx, dy } = walkerMote(sparks, index);
    mote.style.left = `${x}%`;
    mote.style.top = `${y}%`;
    mote.style.setProperty('--dx', `${dx}px`);
    mote.style.setProperty('--dy', `${dy}px`);
    mote.style.animationDelay = `${(-index * (sparks === 'bloom' ? 8.4 / BRAID : sparks === 'five' ? 1.4 : 0.6)).toFixed(2)}s`;
    motes.append(mote);
  }
  figure.after(motes);
  bakeAura(figure, glow2 === glow ? glow : [glow, glow2]);
}

// The aura's light as the filter of .scene-aura (styles.css) draws it, but
// drawn once for all the frames of a walker, a mount or its reins, and of
// the rider (baked.js), each light under its own picture and moving with it;
// the filter goes once they are all there.
const AURA_BLURS = [2, 5];
function bakeAura(figure, color) {
  const pictures = PICTURES.get(figure) ?? [];
  const pad = reachOf(AURA_BLURS);
  const lights = pictures.map(({ src, frames, width, height }) => bakedLight(src, { frames, columns: columnsOf(frames, width + 2 * pad), width, height, color, blurs: AURA_BLURS }));
  Promise.all(lights).then((made) => {
    if (made.length === 0 || made.includes(null)) return;
    pictures.forEach(({ element, frames, width, height, part, riding, stand }, index) => {
      const [cell, tall] = [width + 2 * pad, height + 2 * pad];
      const light = h('div', { class: `${element.className.replace(/\bscene-aura\b/, '')} scene-light` });
      if (stand) {
        Object.assign(light.style, { height: `${tall}px`, margin: `${-pad}px` });
        const strip = stand(light, { src: made[index], frames, columns: columnsOf(frames, cell), width: cell, height: tall, coarse: 2 });
        element.before(light);
        const { draw } = part;
        part.draw = (at) => {
          draw(at);
          strip.show(at);
        };
        part.shown = undefined;
        return;
      }
      for (const name of ['--frame', '--sheet-width']) light.style.setProperty(name, element.style.getPropertyValue(name));
      Object.assign(light.style, { width: `${cell}px`, height: `${tall}px`, margin: `${-pad}px`, background: `url("${made[index]}") 0 0 / ${cell * frames}px 100% no-repeat` });
      element.before(light);
      const drawer = riding ? null : sheetDrawer(light, cell);
      const { draw } = part;
      part.draw = (at) => {
        draw(at);
        if (drawer) drawer(at);
        else light.style.transform = element.style.transform;
      };
      part.shown = undefined;
    });
    figure.classList.remove('scene-aura');
  });
}
// The pictures a figure on the way is drawn with, for its aura's light: of
// each its element, its file, its frames and their size, and what the
// scene's clock plays it by, or how the phone's graphics step it (`step`) or
// move it with the saddle (`follow`).
const PICTURES = new WeakMap();

// A mote about the walker, as on the portrait (cosmetics.js moteWay), in
// pixels: up (rise, and flare higher), down and swaying (leaves), round the
// figure (orbit) or about its place (drift, fall, twinkle).
function walkerMote(sparks, index) {
  const x = 20 + ((index * 37) % 60);
  const y = 15 + ((index * 53) % 70);
  const side = index % 2 ? 1 : -1;
  if (sparks === 'flare') return { x, y: Math.min(95, y + 10), dx: side * (2 + (index % 3) * 2), dy: -60 - (index % 4) * 12 };
  if (sparks === 'leaves') return { x, y: Math.max(0, y - 20), dx: 6 + (index % 3) * 3, dy: 30 + (index % 4) * 8 };
  if (sparks === 'sparkler') return { x: 50 + side * 8, y: Math.min(75, y), dx: side * (16 + (index % 3) * 8), dy: -8 - (index % 4) * 6 };
  if (sparks === 'bloom') return { x: 50, y: 96, dx: side * 30, dy: -112 };
  if (sparks === 'orbit') return { x: 50, y, dx: 30 + (index % 3) * 4, dy: side * 4 };
  if (sparks === 'five') return { x: 50, y: FIVE[index], dx: 32, dy: 7 };
  return { x, y, dx: side * (4 + (index % 3) * 3), dy: sparks === 'rise' ? -40 - (index % 4) * 10 : -10 - (index % 3) * 6 };
}

// The trails that float in the air, left by a flying mount too, and how high
// its claws are over the ride's bottom.
const FLOATING = new Set(['smoke']);
const CLAWS = 18;

// The trail on the way: a glowing footprint under the figure at each step
// (two to a stride of the walk, or of the mount's trot), each staying where it
// fell as the path drifts on, fading. Only while the scene is on the screen,
// the page in view and the animations on; with the animations off a few
// footprints stand behind the figure. They go in the walker's holder, so
// each member of a Drużyna leaves its own. The trails of #432 (the author,
// 17.12.2026: „Ślady, bo są tylko świetliste, a trzeba by dodać inne”)
// leave otherwise, each its `style` in styles.css: a puff of smoke (smoke,
// the Cieniste ślady), or a band along the ground as long as a stride
// (fire, frost and forest, trail-bands.js), the bands of the steps joined
// into one ribbon behind the walker. `wanted`: whether it leaves them now,
// the character's own while the animations are on, another's only while
// they are full (motion.js). `apart`: they fade before they come to the next
// one in the line (standClear), and nothing of them is drawn past there.
function footprints(clock, holder, { color, style = 'glow' }, walk, { riding, flying, wanted, apart }) {
  holder.style.setProperty('--trail', color);
  const bottom = flying ? `var(--ride-bottom) + ${CLAWS}px` : riding ? 'var(--ride-bottom) + 2px' : 'var(--walker-bottom)';
  const band = isBand(style);
  const kind = style === 'glow' ? '' : ` scene-step--${band ? 'band' : style}`;
  // A band shows what of it has passed the heel, so the ribbon starts at the
  // heel however far the newest band has drifted: the bands lie in a box that
  // ends there and cuts them off.
  const ground = band || apart ? h('div', { class: `scene-ribbon${band ? '' : ' scene-ribbon--prints'}${apart ? ' scene-ribbon--short' : ''}` }) : holder;
  if (ground !== holder) holder.append(ground);
  if (band) prepareBands(style);
  // How long they last, and how far the path takes them in that time.
  const lasts = () => {
    const { room, scale } = TRAILS.get(holder) ?? { room: Infinity, scale: 1 };
    const life = Math.min(STEP_LIFE, Math.max(0, room - PRINT) / walk.pathSpeed);
    return { life, away: (walk.pathSpeed * life) / scale };
  };
  const parts = new Map();
  const step = (offset, age = 0) => {
    const far = !band && offset % 2;
    const print = h('span', { class: `scene-step${kind}${far ? ' scene-step--far' : ''}` });
    const { life, away } = lasts();
    print.style.bottom = `calc(${bottom} + ${far ? 4 : 0}px)`;
    print.style.setProperty('--away', `${-away}px`);
    print.style.setProperty('--life', `${life}s`);
    if (band && age) print.append(bandPrint(style, offset));
    else if (band) {
      const { element, part } = livingBand(style, offset, life);
      print.append(element);
      parts.set(print, clock.add({ ...part, once: clock.now(), beats: WALK_BEATS }));
    }
    if (age) {
      print.style.transform = `translateX(${-walk.pathSpeed * age}px)`;
      print.style.opacity = String(Math.max(0.15, 1 - age / STEP_LIFE));
      print.classList.add('scene-step--still');
    }
    ground.append(print);
    return print;
  };
  if (!motionOn()) {
    for (let index = 1; index <= 4; index += 1) step(index, index * 0.5);
    return;
  }
  const stride = (walk.walker.frames / walk.walker.fps) / 2;
  let count = 0;
  const next = () =>
    setTimeout(() => {
      if (!holder.isConnected) return;
      if (wanted() && !document.hidden) {
        const print = step(count);
        setTimeout(() => {
          print.remove();
          if (parts.has(print)) clock.drop(parts.get(print));
          parts.delete(print);
        }, lasts().life * 1000);
        count += 1;
      }
      next();
    }, stride * 1000);
  next();
}

// The box the character stands in on the way, as its pets take it: its size
// in pixels, whether it is a ride's (the mount with the rider), and the
// bottom it stands at over the scene's (in styles.css, on .scene-walk): the
// ride's, the character's own walking frame's or the System's figure's.
function boxOf(walk, holder) {
  const riding = holder.querySelector('.scene-ride');
  if (riding) {
    const pixels = (name) => Number.parseFloat(riding.style.getPropertyValue(name));
    return { width: pixels('--ride-width'), height: pixels('--ride-height'), bottom: 'var(--ride-bottom)', riding: true };
  }
  const own = holder.querySelector('.scene-walker--own');
  const sheet = own ? walk.walker : walk.figure;
  const size = sheet.size * (sheet.scale ?? SCALE);
  return { width: size, height: size, bottom: own ? 'var(--walker-bottom)' : 'var(--figure-bottom)', riding: false };
}

// What the one in this holder takes in the line of those on the way
// (walk-line.js): the box of its mount or of its walking frame, at the scale
// it has beside riders (`afoot`), and what of it is drawn: a mount in all its
// pictures, one on foot with its cloak or bow behind and its foot ahead.
const DRAWN_ON_FOOT = { left: 46, right: 30 };
const PLACES = new WeakMap();
function placeOf(walk, holder, afoot) {
  const riding = PLACES.get(holder.querySelector('.scene-ride'));
  if (riding) return riding;
  const { width } = boxOf(walk, holder);
  return { rides: false, half: (width * afoot) / 2, left: DRAWN_ON_FOOT.left * afoot, right: DRAWN_ON_FOOT.right * afoot };
}

// And in a line where nobody is over anybody (walk-line.js clearLine): all that
// is drawn of it. Of one riding, the mount with its wings, as no rider reaches
// out of it; of one on foot, its own look's columns (walk.walker.drawn), or for
// the System's figure its whole frame. An aura's light is gone 10 px from the
// figure, and its motes go so far from the middle of one on foot.
const LIGHT = 10;
const MOTES = 42;
function clearOf(walk, holder, character, afoot) {
  const lit = Boolean(cosmeticOf(character?.cosmetics?.aura)?.aura);
  const riding = PLACES.get(holder.querySelector('.scene-ride'));
  if (riding) return { ...riding.whole, glow: lit ? [LIGHT, LIGHT] : undefined };
  const { width } = boxOf(walk, holder);
  const [from, to] = walk.walker.drawn?.[holder.dataset.look] ?? [0, width];
  const [left, right] = [width / 2 - from, to - width / 2].map((side) => Math.ceil(side * afoot));
  return { left, right, glow: lit ? [left, right].map((side) => Math.max(LIGHT, Math.ceil(MOTES * afoot) - side)) : undefined };
}

// The pets that may go with those on the way (the Sklep Systemu's chowańce;
// the author: "Zatwierdzam 540.1, 540.2 i 540.3"), in the scene: all of the
// character's own, up to three, in the player's order, then the first of
// each other member, their frames drawn for the walking frame's scale. Which
// of them show and where is `arrange`'s, with the scene's width. A trip that
// set out before there were three has the one (`pet`) of each alone. `own`: so
// many of the character's own at most.
function petsAlong(clock, stage, party, own = undefined) {
  const pets = party.flatMap((character, member) =>
    (character?.cosmetics?.pets ?? [character?.cosmetics?.pet])
      .slice(0, member === 0 ? own : 1)
      .map((id) => cosmeticOf(id)?.pet)
      .filter(Boolean)
      .map((pet) => ({ pet, member })),
  );
  for (const each of pets) {
    const { walk } = each.pet;
    const element = frames({ ...walk, scale: 1 }, 'scene-pet');
    element.hidden = true;
    stage.append(element);
    each.element = element;
    // Its frames, and what of its way changes at once: a flying one's turns
    // (data below) and whether one that flies or roams is in front.
    each.parts = [
      clock.add({ ...evenly(walk.frames, walk.fps), draw: sheetDrawer(element, walk.size) }),
      walk.fly &&
        clock.add({
          at: TURNS.map(({ at }) => at),
          period: FLIGHT,
          draw: (index) => {
            if (!element.classList.contains('scene-pet--fly')) return;
            const { z, back } = motionOn() ? TURNS[index] : { z: each.z, back: false };
            element.style.zIndex = String(z);
            element.style.scale = back ? '-1 1' : '';
          },
        }),
      walk.roam &&
        clock.add({
          at: [0, 0.75 * ROAM_HOPS * (walk.frames / walk.fps) * 1000],
          period: ROAM_HOPS * (walk.frames / walk.fps) * 1000,
          draw: (index) => {
            if (element.classList.contains('scene-pet--roam')) element.style.zIndex = String(!motionOn() ? each.z : index ? 1 : 3);
          },
        }),
    ].filter(Boolean);
  }
  return pets;
}

// A flying pet's loop across the scene (styles.css, scene-pet-fly-x, 16 s):
// at each turn it faces the other way, and goes before everybody or behind.
const FLIGHT = 16000;
const TURNS = [
  { at: 0, z: 11 },
  { at: 0.3 * FLIGHT, z: 1, back: true },
  { at: 0.52 * FLIGHT, z: 11 },
  { at: 0.75 * FLIGHT, z: 1, back: true },
];
// A roaming pet's hops to a loop (styles.css, scene-pet-roam), the last two
// back, behind the figure.
const ROAM_HOPS = 8;

// A pet at its spot (pet-places.js): where it stands, by the two properties
// of its place (styles.css, .scene-pet), and how it moves there: it walks,
// or keeps a pace of its own (pace), hops in its place (hop) or about the
// figure (roam: the Mchowiec; the author: "mógłby skakać na przykład po
// ekranie"), or flies about the whole scene, now in front of everybody and
// now behind (fly: the wisps; the author: "niech lata po ekranie wtedy całym
// tak samo tego niebieskiego"). With the animations off each stands on its
// first frame at its place.
const MOTIONS = ['walk', 'pace', 'hop', 'roam', 'fly'];
function stand(pet, { x, rise, from, z, motion, heights, lag }, figure) {
  const { element, parts } = pet;
  for (const each of MOTIONS) element.classList.toggle(`scene-pet--${each}`, each === motion);
  // Beside others in the air, or in a higher sky, it keeps to heights of its
  // own; else it has those of styles.css.
  const [low, top] = heights ?? [];
  const flight = heights ? { '--fly-low': low, '--fly-top': top, '--fly-start': Math.round(low + (top - low) * 0.36) } : { '--fly-low': null, '--fly-top': null, '--fly-start': null };
  for (const [name, value] of Object.entries(flight)) {
    if (value === null) element.style.removeProperty(name);
    else element.style.setProperty(name, `${-value}px`);
  }
  element.style.setProperty('--x', `${x}px`);
  element.style.setProperty('--y', from === 'figure' ? `calc(${figure.bottom} + ${rise}px)` : `${rise}px`);
  element.style.setProperty('--lag', `${lag}s`);
  pet.z = z;
  element.style.zIndex = String(z);
  element.style.removeProperty('scale');
  // (Its frames ahead by whole pictures of the walk, so they change together.)
  for (const part of parts) Object.assign(part, { lag: Math.round(lag * 8) * 125, shown: undefined });
}

// With a mount from the Stajnia the character rides it (the author:
// "zbudować szkielet jazdy na każdym wierzchowcu i przerobić na niego
// wszystkie portrety, czy chody"): the mount's trot (walk.mounts in
// data/animations.json) and over it the rider in the character's look and
// skin tone, sitting where the saddle is in each frame (`seats`, found by
// tools/ride-sheets.py; the rider's own `seat` in walk.rider). The rider's
// rise and fall is drawn with the mount's frames, so the two keep in step.
// Null without a mount, or while the mount or the look has no pictures. A
// mount's look from the Sklep Systemu (the Tygrys szablozębny) trots in its place, by its own key in
// walk.mounts, once that is drawn; till then the mount itself does.
// Those on foot beside a rider: at this scale (659 B), or at a mount's own
// `afoot` when it has one.
const AFOOT = 0.7;

function ride(clock, walk, character, place = 0, near = false) {
  const id = mountLook(walk, character);
  const trot = id && walk.mounts?.[id];
  const rider = trot ? riderOf(walk, character) : null;
  if (!rider) return null;
  const { file, box, look } = rider;
  // A mount drawn small beside the rider stands bigger (`scale`, the pony:
  // the author, „kuc jest za mały albo postacie za duże”), its saddle with
  // it; the rider has a scale of its own (below).
  const scale = trot.scale ?? 1;
  const width = Math.round(trot.width * scale);
  const height = Math.round(trot.height * scale);
  const seats = trot.seats.map(([seatXi, seatYi]) => [Math.round(seatXi * scale), Math.round(seatYi * scale)]);
  const [x, y] = seats[0];
  // The wings and the tail of one in the air reach over its place among the
  // others by so much on the left and on the right (`reach`).
  const [reachLeft, reachRight] = trot.reach ?? [0, 0];
  // Every rider is as big as a person beside it (the author: „skalowanie
  // postaci gracza jest trochę bezsensowne, trzeba to policzyć tak by się
  // zgadzało perspektywicznie”): its look's picture drawn at its own scale
  // (walk.rider.scales, measured against the companions' riders and the
  // walkers), its seat and nudge with it. A look without one keeps its size.
  const factor = walk.rider.scales?.[look] ?? 1;
  const riderWidth = Math.round(box.width * factor);
  const riderHeight = Math.round(box.height * factor);
  const seatX = (box.seat[0] * riderWidth) / box.width;
  const seatY = (box.seat[1] * riderHeight) / box.height;
  // A rider sitting wrong on one mount only moves there (walk.rider.nudge:
  // the author, „na Tygrysie szablozębnym za nisko i za bardzo w lewo siedzi”).
  const [nudgeX, nudgeY] = (walk.rider.nudge?.[look]?.[id] ?? [0, 0]).map((value) => value * factor);
  const top = Math.max(0, Math.ceil(seatY - nudgeY - Math.min(...seats.map((seat) => seat[1]))));
  // A mount whose reins are a layer of their own (the Renifer: the author,
  // „jeden sznur wodzy na reniferze wisi w powietrzu”; walk.mounts.<id>.reins,
  // tools/reindeer-reins.py) has them over its trot and under the rider: the
  // reins most riders hold, or a rider's own picture of them when it holds
  // reins of its own, from the bit to their ends.
  const reins = trot.reins && (trot.reins.riders?.[look] ? trot.reins.file.replace(/\.png$/, `-${look}.png`) : trot.reins.file);
  const mount = h('div', { class: 'scene-ride-mount' });
  let person = h('img', { src: `/${file}`, alt: '', width: riderWidth, height: riderHeight, class: 'scene-ride-rider', draggable: 'false' });
  // [Epickie skórki]
  const life = livingOn('riders', character, place);
  const ahead = (Math.round(place * trot.frames * 0.37) * 1000) / trot.fps;
  if (life && !trot.layers) person = epicRide(clock, person, { src: `/${file}`, life, size: { width: box.width, height: box.height, frames: 1 }, seed: place, fps: trot.fps, lag: ahead, near });
  // [/Epickie skórki]
  const element = h('div', { class: 'scene-ride' }, mount, person);
  if (trot.afoot) element.dataset.afoot = String(trot.afoot);
  if (trot.flies) element.dataset.flies = '';
  element.style.setProperty('--ride-width', `${width - reachLeft - reachRight}px`);
  element.style.setProperty('--ride-height', `${height + top}px`);
  element.style.setProperty('--mount-height', `${height}px`);
  element.style.setProperty('--rider-x', `${Math.round(x - reachLeft - seatX + nudgeX)}px`);
  element.style.setProperty('--rider-y', `${Math.round(top + y - seatY + nudgeY)}px`);
  // Of one in the air its place counts: its wings may reach over the others.
  const middle = (width + reachLeft - reachRight) / 2;
  // [Epickie skórki]
  if (life && trot.layers) LIVING.set(element, epicFlown(life, place, trot.fps, near));
  if (life && trot.hooves) HOOVES.set(element, { hooves: { ...trot.hooves, falls: trot.hooves.falls.map(([picture, hoofX, hoofY]) => [picture, Math.round(hoofX * scale), Math.round(hoofY * scale)]) }, fps: trot.fps, lag: ahead, off: Boolean(trot.layers), left: -Math.round((width - reachLeft - reachRight) / 2) - reachLeft, bottom: 'var(--ride-bottom)', ground: height - 1 });
  // [/Epickie skórki]
  const [from, to] = trot.drawn?.map((column) => column * scale) ?? [reachLeft, width - reachRight];
  const whole = trot.drawn ? { left: middle - from, right: to - middle } : { left: middle, right: width - middle };
  PLACES.set(element, { rides: true, half: (width - reachLeft - reachRight) / 2, left: middle - from, right: to - middle, whole });
  if (trot.layers) {
    fly(clock, element, { trot, place, width, height, seats, reachLeft, glow: cosmeticOf(character.cosmetics?.aura)?.aura?.glow, factor, file, mount, person, riderWidth, riderHeight });
    return element;
  }
  // The mount's pictures are drawn one at a time on its canvas (strip.js), and
  // the rider follows the saddle picture by picture, at one with it. Riders
  // side by side do not step as one.
  const lag = (Math.round(place * trot.frames * 0.37) * 1000) / trot.fps;
  const stand = (window, pictures) => {
    // Its hooves may reach out of its place among the others (`reach`).
    window.style.left = `${-reachLeft}px`;
    window.style.width = `${pictures.width}px`;
    const strip = stripOf(pictures);
    window.append(strip.canvas);
    clock.hold(strip);
    return strip;
  };
  // The reins lie on the mount's own canvas, over it.
  const pictures = { src: [trot.file, reins].filter(Boolean).map((one) => sheetUrl(one, trot)), frames: trot.frames, width, height };
  const strip = stand(mount, pictures);
  const part = {
    ...evenly(trot.frames, trot.fps),
    beats: 24 / trot.fps,
    lag,
    draw: (index) => {
      strip.show(index);
      sit(person, seats, index);
    },
  };
  // Where it is in its step now, for the frames until the scene is seen: one
  // drawn anew goes on from there.
  part.draw(motionOn() ? pictureAt(part, clock.now()).index : 0);
  clock.add(part);
  PICTURES.set(element, [{ ...pictures, element: mount, part, stand }, { element: person, src: `/${file}`, frames: 1, width: riderWidth, height: riderHeight, part, riding: true }]);
  return element;
}

// The rider in the saddle where it is in picture `index` of the mount.
function sit(person, seats, index) {
  person.style.transform = `translate(${seats[index][0] - seats[0][0]}px, ${seats[index][1] - seats[0][1]}px)`;
}

// A long flight (walk.mounts.<id>.layers, the Smok's) in place of a mount's row
// of pictures: on a canvas, with its shadow on the path, its own light and, in
// the lead, its fire now and then; the rider on another over it
// (flight-stage.js). Beside others each is at another place of its loop.
function fly(clock, element, { trot, place, width, height, seats, reachLeft, glow, factor, file, mount, person, riderWidth, riderHeight }) {
  const pad = glow ? reachOf(AURA_BLURS) : 0;
  const light = glow ? { color: glow, blurs: AURA_BLURS, pad } : null;
  const layers = trot.layers.filter(({ lead }) => !lead || place === 0).map((layer) => ({ ...layer, file: sheetUrl(layer.file, layer).slice(1) }));
  const room = Math.max(0, ...layers.map((layer) => (layer.unlit ? Math.max(...layer.at.map(([x]) => x)) + layer.width - width : 0)));
  const highest = Math.min(...seats.map((seat) => seat[1]));
  // A rider drawn at a scale of its own (walk.rider.scales) keeps to its style,
  // as on any mount.
  const drawn = factor === 1;
  const rider = drawn ? { src: `/${file}`, width: riderWidth, height: riderHeight, rises: seats.map((seat) => seat[1] - highest) } : null;
  // [Epickie skórki]
  if (rider && LIVING.has(element)) rider.lives = LIVING.get(element);
  // [/Epickie skórki]
  const lag = Math.round(place * 0.37 * trot.frames);
  const flown = { flight: { width, height, room, layers }, rider, light };
  const { under, over } = flyOn(clock, flown, { frames: trot.frames, fps: trot.fps, lag }, { under: 'scene-ride-mount', over: 'scene-ride-rider' }, () => element.classList.add('scene-aura'));
  const canvas = sizesOf(flown).under;
  if (place === 0) FIRE.set(element, room);
  Object.assign(under.style, { left: `${-reachLeft - pad}px`, bottom: `${height + pad - canvas.height}px`, width: `${canvas.width}px`, height: `${canvas.height}px` });
  mount.replaceWith(under);
  if (over) {
    Object.assign(over.style, { left: `calc(var(--rider-x) - ${pad}px)`, top: `calc(var(--rider-y) - ${seats[0][1] - highest + pad}px)` });
    // [Epickie skórki]
    if (rider.lives) Object.assign(over.style, epicSeat(rider, pad, seats[0][1] - highest));
    // [/Epickie skórki]
    person.replaceWith(over);
    return;
  }
  const part = clock.add({ ...evenly(trot.frames, trot.fps), beats: 24 / trot.fps, lag: (lag * 1000) / trot.fps, draw: (index) => sit(person, seats, index) });
  PICTURES.set(element, [{ element: person, src: `/${file}`, frames: 1, width: riderWidth, height: riderHeight, part, riding: true }]);
}

// The rider's picture, its canvas and its look's id: a companion in its fixed
// look, its form's once it has evolved, on the larger canvas
// (companionRiderId), the character in its look
// (characterLook: its form's, or the outfit or the look of evolution it
// wears), on the larger canvas (walk.rider.large, with its own place of the
// seat) when its helmet, bow or cloak needs more room. Null while the look
// has no picture.
function riderOf(walk, character) {
  if (character.companion) {
    const id = companionRiderId(character.classId, character.appearance, character.form);
    return id && walk.rider.large ? { file: `art/companion-riders/${id}.png`, box: walk.rider.large, look: `companion-${id}` } : null;
  }
  const worn = characterLook(character);
  const file = riderFile(worn.classId, worn.appearance, worn.skin, worn.evolution, worn.outfit);
  if (!file) return null;
  const look = riderLook(worn.classId, worn.appearance, worn.evolution, worn.outfit);
  return { file, box: walk.rider.large?.ids.includes(look) ? walk.rider.large : walk.rider, look };
}

// The key of the trot the character rides in walk.mounts: its mount's look
// worn, while that has a trot, else its Stajnia's mount, which rides as the
// Rumak till a trot of its own is drawn; null without one.
function mountLook(walk, character) {
  if (!character?.mount) return null;
  const look = cosmeticOf(character.cosmetics?.mountSkin);
  if (look && walk.mounts?.[look.art]) return look.art;
  return walk.mounts?.[character.mount.id] ? character.mount.id : 'steed';
}

// Herbs in the basket, potions on the shelf, items on the table: the things
// done so far, more as the work goes on. A gathering's herbs are counted
// only in its report, so its basket fills with the time.
function workShelf(activity) {
  const herbs = activity.kind === 'herbs';
  const slots = Array.from({ length: herbs ? SHELF : Math.min(SHELF, activity.count ?? 0) }, () => h('span', { class: 'scene-slot' }));
  const count = h('span', { class: 'scene-count' });
  const element = h('div', { class: 'scene-shelf' }, ...slots, count);
  const art = (i) => {
    if (herbs) return activity.herbs.length > 0 ? herbSprite(activity.herbs[i % activity.herbs.length].id) : null;
    if (activity.kind === 'potions') return activity.potion ? potionSprite(activity.potion.id) : null;
    // A cooking's dishes (1059).
    if (activity.kind === 'dishes') return activity.dish ? dishSprite(activity.dish.id) : null;
    return activity.base ? itemSprite({ base: activity.base.id }) : null;
  };
  let shown = -1;
  function update(done) {
    const part = Math.min(1, Math.max(0, done));
    const ready = herbs ? Math.ceil(part * SHELF) : Math.min(activity.count, Math.floor(activity.count * part));
    if (ready === shown) return;
    shown = ready;
    slots.forEach((slot, i) => {
      if (i >= ready) slot.replaceChildren();
      else if (!slot.firstChild) {
        const sprite = art(i);
        if (sprite) slot.append(sprite);
      }
    });
    count.textContent = !herbs && ready > 0 ? `× ${ready}` : '';
  }
  return { element, update };
}

// Rare moments: the first soon after the scene opens, the next ones now and
// then, only while the scene is on the screen, the page in view and the
// animations on.
function nowAndThen(stage, moment) {
  const { firstSeconds, seconds } = config().moments;
  const wait = ([min, max]) => (min + Math.random() * (max - min)) * 1000;
  const next = (range) =>
    setTimeout(() => {
      if (!stage.isConnected) return;
      if (motionOn() && !document.hidden) moment();
      next(seconds);
    }, wait(range));
  next(firstSeconds);
}

function show(stage, element, seconds) {
  stage.append(element);
  setTimeout(() => element.remove(), seconds * 1000);
}

// The way across the scene, in its own pixels.
const across = (stage) => `${stage.clientWidth / (Number(stage.style.getPropertyValue('--far')) || 1)}px`;

// A small bird far away, crossing the top of the scene one way or the other.
function bird(stage) {
  const flight = h('div', { class: `scene-bird${Math.random() < 0.5 ? ' scene-bird--back' : ''}` }, h('span'));
  flight.style.top = `${Math.round(4 + Math.random() * 12)}%`;
  flight.style.setProperty('--across', across(stage));
  flight.style.setProperty('--bird', `url("/${config().bird}")`);
  flight.style.setProperty('--bird-width', `${BIRD.width * BIRD.scale}px`);
  flight.style.setProperty('--bird-height', `${BIRD.height * BIRD.scale}px`);
  show(stage, flight, 7);
}

// Steam rising from the cauldron, or sparks flying from the hammer, at the
// moment's point of the frame.
function burst(stage, { kind, x = 0, y = 0 }) {
  const steam = kind === 'steam';
  const cloud = h('div', { class: `scene-${kind}` });
  cloud.style.left = `${x * SCALE}px`;
  cloud.style.top = `${y * SCALE}px`;
  for (let i = 0; i < (steam ? 4 : 10); i += 1) {
    const bit = h('span');
    bit.style.setProperty('--dx', `${Math.round((Math.random() - 0.5) * (steam ? 28 : 80))}px`);
    bit.style.setProperty('--dy', `${Math.round(steam ? -60 - Math.random() * 30 : -18 - Math.random() * 42)}px`);
    bit.style.animationDelay = `${steam ? i * 0.3 : Math.random() * 0.12}s`;
    cloud.append(bit);
  }
  show(stage, cloud, 4);
}

// The shadow of one of the inner region's creatures running past far away.
function shadow(stage, activity) {
  const area = state.content.regions.find((region) => region.id === activity.regionId)?.areas.find((place) => place.id === activity.areaId);
  const sprite = area?.dangers.length ? monsterSprite(pick(area.dangers).monsterId) : null;
  if (!sprite) {
    bird(stage);
    return;
  }
  const runner = h('div', { class: 'scene-shadow' }, sprite);
  runner.style.setProperty('--across', across(stage));
  show(stage, runner, 8);
}
