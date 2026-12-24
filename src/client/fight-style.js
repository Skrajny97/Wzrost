// How a line of evolution fights (`style`, evolutions.js in the engine; the
// author, 23.12.2026: „trzeba poinformować jakkolwiek graczy o tym, że klasa
// radzi sobie lepiej tu lub tu w jakimś sensownym miejscu i w odpowiedni
// sposób (nie łopatologicznie, tylko ładnie)”): a sentence of its fighting
// and the places of the game it shines in and has it harder, as small
// pictures with their names. On the card of an evolution, in the
// Statystyki and in the Drzewko ewolucji.

import { h } from './dom.js';
import { state } from './state.js';

const texts = () => state.content.evolutionTexts;

// The picture of a place, 32×32.
export const placeOfStyle = (id) => h('img', { class: 'style-place-art', src: `/art/ways/${id}.png`, alt: '', width: 32, height: 32 });

const place = (id) => h('li', { class: 'style-place' }, placeOfStyle(id), h('span', { text: texts().places[id] }));

const side = (label, ids, kind) => h('div', { class: `style-side style-side--${kind}` }, h('p', { class: 'style-side-name', text: label }), h('ul', { class: 'style-places' }, ids.map(place)));

// The whole of it: the sentence and both sides.
export const styleBlock = (style) =>
  h('div', { class: 'fight-style' }, h('p', { class: 'fight-style-words', text: style.text }), h('div', { class: 'style-sides' }, side(texts().shines, style.shines, 'strong'), side(texts().uphill, style.uphill, 'weak')));

// The pictures alone of the places a line shines in, over its path in the
// Drzewko ewolucji.
export const styleMarks = (style) => h('span', { class: 'style-marks' }, style.shines.map((id) => h('span', { class: 'style-mark', title: texts().places[id] }, placeOfStyle(id), h('span', { class: 'visually-hidden', text: texts().places[id] }))));

// The part of the Statystyki: how the character's line fights. Before the
// first evolution there is nothing yet: the names of the places tell a new
// player nothing (the author, 23.12.2026: „nowy gracz nie ma pojęcia
// zielonego o grze i nic mu to nie powie”).
export function fightStyleSection(character) {
  const style = character.evolution?.current?.style;
  return (
    style &&
    h(
      'section',
      { class: 'fight-style-section', 'aria-labelledby': 'fight-style-title' },
      h('h2', { class: 'section-title', id: 'fight-style-title', text: texts().style }),
      h('div', { class: 'card fight-style-card' }, styleBlock(style)),
    )
  );
}
