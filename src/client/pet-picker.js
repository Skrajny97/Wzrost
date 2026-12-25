// Which pets (chowańce) go along, at the top of the Sklep Systemu's Chowańce
// tab (screens/shop.js; the author, 22.12.2026: „możliwość włączenia na raz
// więcej niż jednego chowańca (do 3) na ekranie eksploracji (z jednym
// wyświetlanym tylko w portrecie na karcie postaci - lub wcale)”): the Walka
// scene as it will be, and under it a tile for each pet the character has. A
// tap takes one along, or leaves it, and the number on the tile is its place
// in the order; a fourth tap says that three is the most. Then the portrait
// with the pet that stands on it, and the same tiles for it, with „Żaden”.
//
// A tap shows at once and goes to the server (POST /api/cosmetics/pets) by
// itself, one request at a time, the last choice of a quick hand only; a
// refusal puts back what the server has.

import { characterLook, portraitBox } from './cosmetics.js';
import { fill, h } from './dom.js';
import { t } from './i18n.js';
import { walkScene } from './scenes.js';
import { call, state } from './state.js';
import { toast } from './ui.js';

// The land behind the character here: the first one of the game.
const LAND = 'windfalls';

// A pet's name without what it is („Chowaniec: Lis”): the tab says it.
export const petName = (item) => item.name.split(': ').at(-1);

// The pets the character has, in the shop's order.
export const ownPets = (character) => (state.content?.cosmetics?.items ?? []).filter((item) => item.kind === 'pet' && character.cosmetics.owned.includes(item.id));

// The choice after a tap on `id`: it leaves, or comes last while there is
// room; null with no room.
export function tapped(pets, id, limit) {
  if (pets.includes(id)) return pets.filter((each) => each !== id);
  return pets.length < limit ? [...pets, id] : null;
}

// The picker, for as long as the page is open: `element` stays the same, and
// `render` draws it anew from the character.
export function petPicker() {
  const element = h('section', { class: 'card pet-picker', 'aria-label': t('Twoje chowańce') });
  // What was tapped and the server has not confirmed yet: { pets, portrait }.
  let wanted = null;
  let sending = false;
  // The pets whose scene is on the page: it is built anew only for others, and
  // after another tab, which has let go of a mount drawn by a worker
  // (flight-stage.js): kept, it would stand still.
  let scene = null;

  const chosen = () => {
    const { pets, pet } = state.character.cosmetics;
    return { pets, portrait: pet, ...wanted };
  };

  async function send() {
    if (sending) return;
    sending = true;
    try {
      while (wanted) {
        const asked = wanted;
        await call('POST', '/api/cosmetics/pets', asked);
        if (wanted === asked) wanted = null;
      }
    } catch (error) {
      wanted = null;
      toast(error.message);
    } finally {
      sending = false;
      render();
    }
  }
  function choose(part) {
    wanted = { ...wanted, ...part };
    render();
    send();
  }

  function take(item) {
    const limit = state.content.cosmetics.petsOnTrip;
    const pets = tapped(chosen().pets, item.id, limit);
    if (pets) return choose({ pets });
    toast(t('Na wyprawę idą najwyżej {count} chowańce. Najpierw odznacz jednego z nich.', { count: limit }));
    const count = element.querySelector('.pet-count');
    count?.classList.remove('pet-count--full');
    // Read, so the same animation starts again.
    void count?.offsetWidth;
    count?.classList.add('pet-count--full');
  }

  // A pet standing, the first frame of its walk, with its name under it.
  const face = (item) => {
    const { file, size, frames, roam } = item.pet.walk;
    return [h('span', { class: `pet-tile-art${roam ? ' pet-tile-art--hop' : ''}`, style: { backgroundImage: `url("/${file}")`, backgroundSize: `${size * frames}px ${size}px` } }), h('span', { class: 'pet-tile-name', text: petName(item) })];
  };
  const wayTile = (item, pets) => {
    const place = pets.indexOf(item.id) + 1;
    return h(
      'button',
      { type: 'button', class: 'pet-tile', 'data-pet': item.id, 'aria-pressed': place > 0, 'aria-label': place > 0 ? t('{name}, idzie na wyprawę, {place}. w kolejności', { name: petName(item), place }) : petName(item), onClick: () => take(item) },
      face(item),
      place > 0 && h('span', { class: 'pet-tile-place', text: String(place) }),
    );
  };
  const portraitTile = (item, portrait) =>
    h(
      'button',
      { type: 'button', class: 'pet-tile', 'data-portrait': item?.id ?? 'none', 'aria-pressed': (item?.id ?? null) === portrait, onClick: () => (item?.id ?? null) !== portrait && choose({ portrait: item?.id ?? null }) },
      item ? face(item) : [h('span', { class: 'pet-tile-art pet-tile-art--none' }), h('span', { class: 'pet-tile-name', text: t('Żaden') })],
    );

  // The scene with the pets chosen, alone on the way.
  function preview(character, pets) {
    const key = JSON.stringify([pets, character.cosmetics.mountSkin, character.mount?.id, character.cosmetics.aura, character.cosmetics.trail, characterLook(character)]);
    if (scene?.key !== key || !scene.element?.isConnected) scene = { key, element: walkScene({ regionId: LAND }, { ...character, cosmetics: { ...character.cosmetics, pets } })?.element ?? null };
    // Put on the page again, its loops start again: at the phase of the
    // page's clock, so it goes on where it was (scenes.js).
    else scene.element?.firstElementChild.style.setProperty('--scene-phase', `${(-performance.now() / 1000).toFixed(3)}s`);
    return scene.element;
  }

  function render() {
    const { character } = state;
    const items = ownPets(character);
    const { pets, portrait } = chosen();
    const limit = state.content.cosmetics.petsOnTrip;
    const { frame, background, aura } = character.cosmetics;
    // The tile under the thumb keeps the focus through the new tiles.
    const held = element.contains(document.activeElement) ? document.activeElement.dataset : null;
    fill(
      element,
      h(
        'div',
        { class: 'pet-picker-part' },
        h('div', { class: 'pet-picker-head' }, h('h2', { text: t('Na wyprawie') }), h('span', { class: 'chip pet-count', text: t('{count} z {all}', { count: pets.length, all: limit }) })),
        preview(character, pets),
        h('div', { class: 'pet-tiles', role: 'group', 'aria-label': t('Na wyprawie') }, items.map((item) => wayTile(item, pets))),
        items.length > 1 && h('p', { class: 'muted pet-picker-hint', text: t('Numer to kolejność: pierwszy idzie z przodu.') }),
      ),
      h(
        'div',
        { class: 'pet-picker-part' },
        h('div', { class: 'pet-picker-head' }, h('h2', { text: t('Na portrecie') })),
        h(
          'div',
          { class: 'pet-portrait' },
          portraitBox(characterLook(character), { frame, background, aura, pet: portrait }, 'pet-portrait-box'),
          h('div', { class: 'pet-tiles', role: 'group', 'aria-label': t('Na portrecie') }, portraitTile(null, portrait), items.map((item) => portraitTile(item, portrait))),
        ),
        h('p', { class: 'muted pet-picker-hint', text: t('Widać go na karcie postaci, u innych graczy też.') }),
      ),
    );
    if (held?.pet) element.querySelector(`[data-pet="${held.pet}"]`)?.focus({ preventScroll: true });
    else if (held?.portrait) element.querySelector(`[data-portrait="${held.portrait}"]`)?.focus({ preventScroll: true });
  }

  return { element, render };
}
