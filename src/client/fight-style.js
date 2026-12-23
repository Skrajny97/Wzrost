// How a line of evolution fights (`style`, evolutions.js in the engine; the
// author, 23.12.2026: „trzeba poinformować jakkolwiek graczy o tym, że klasa
// radzi sobie lepiej tu lub tu w jakimś sensownym miejscu i w odpowiedni
// sposób (nie łopatologicznie, tylko ładnie)”): a sentence of its fighting
// and the places of the game it shines in and has it harder, as small
// pictures with their names. On the card of an evolution, in the
// Statystyki, in the Drzewko ewolucji and, by the three ways of a class, at
// the choice of the class.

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

// The part of the Statystyki: how the character's line fights, or, before
// its first evolution, the ways it may take.
export function fightStyleSection(character) {
  const style = character.evolution?.current?.style;
  const ways = !style && !character.evolution?.current && classWays(character.classId, { female: character.appearance === 'female' });
  return (
    (style || ways) &&
    h(
      'section',
      { class: 'fight-style-section', 'aria-labelledby': 'fight-style-title' },
      h('h2', { class: 'section-title', id: 'fight-style-title', text: texts().style }),
      h('div', { class: 'card fight-style-card' }, style ? styleBlock(style) : ways),
    )
  );
}

// The three ways of a class, each its first evolution's name with the places
// it shines in. `female`: the names of a woman's look.
export function classWays(classId, { female = false } = {}) {
  const ways = state.content.classes.find((one) => one.id === classId)?.ways?.filter((way) => way.style) ?? [];
  return (
    ways.length > 0 &&
    h(
      'span',
      { class: 'class-ways' },
      h('span', { class: 'class-ways-name', text: texts().ways }),
      ways.map((way) =>
        h(
          'span',
          { class: 'class-way' },
          h('span', { class: 'class-way-arts', 'aria-hidden': 'true' }, way.style.shines.slice(0, 2).map(placeOfStyle)),
          h('span', { class: 'class-way-words' }, h('strong', { text: (female && way.nameFemale) || way.name }), h('span', { class: 'class-way-places', text: way.style.shines.map((id) => texts().places[id]).join(', ') })),
        ),
      ),
      h('span', { class: 'class-ways-hint', text: texts().waysHint.replace('{level}', String(state.content.classEvolutionLevels[0])) }),
    )
  );
}
