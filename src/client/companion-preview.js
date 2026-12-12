// What putting a bag item on a companion would change in its numbers (the
// server's companionPreview, GET /api/settlement/companion-preview): the
// verdict on the whole, the attributes it counts and each number that
// changes. Shown on the companion's own page (companion-page.js) and on the
// bag item's card for each companion who can put it on (screens/character.js;
// a player's idea through the author, 11.12.2026).

import { h } from './dom.js';
import { formatPrecise } from './format.js';
import { t } from './i18n.js';
import { state } from './state.js';

// The rows of the numbers, as the companion's card and what an item changes
// name them; the words in Polish, shown in the page's language (t()).
export const VALUE_NAMES = {
  damage: ['Obrażenia', ''],
  armor: ['Pancerz', ''],
  reduction: ['Redukcja obrażeń', '%'],
  maxHp: ['Maks. HP', ''],
  mana: ['Maks. mana', ''],
  dodge: ['Unik', '%'],
  crit: ['Trafienie krytyczne', '%'],
  magicRating: ['Odporność na magię', ''],
  magicResist: ['Redukcja obrażeń od magii', '%'],
  effectResist: ['Odporność na efekty', '%'],
  speed: ['Szybkość', ''],
};

// A change's name and unit: a number of VALUE_NAMES or a stat
// ("points.strength").
export function changeName(key) {
  if (VALUE_NAMES[key]) return [t(VALUE_NAMES[key][0]), VALUE_NAMES[key][1]];
  const [, id] = key.split('.');
  return [state.content.stats.find((stat) => stat.id === id)?.name ?? id, ''];
}

// The verdict of a change on the whole, in the companion's words: along
// its class's path, as the character's card has it (companionPreview), so
// "the same" is for its class, as the attributes under it say.
export const VERDICT_LINES = {
  better: 'Lepiej: towarzysz będzie silniejszy.',
  worse: 'Gorzej: towarzysz będzie słabszy.',
  mixed: 'Coś za coś: jedne wartości wzrosną, inne spadną.',
  same: 'Bez zmian dla klasy towarzysza.',
};

// The nodes of the server's answer: „Po założeniu”, the verdict, which
// attributes the verdict counts (as the character's own card says it, for
// a verdict against a number that goes up), then each number that changes.
// In the simplified mode (`judged` false) the numbers alone, under the
// card of the Moc that gives the verdict (powerCard, power.js).
export function previewNodes({ changes, verdict, path = [] }, { judged = true } = {}) {
  const rows = Object.entries(changes);
  const names = path.map((id) => state.content.stats.find((stat) => stat.id === id)?.name).filter(Boolean);
  return [
    h('p', { class: 'compare-title', text: t('Po założeniu') }),
    judged && h('p', { class: `verdict verdict-line verdict--${verdict}`, text: t(VERDICT_LINES[verdict]) }),
    judged && names.length > 0 && h('p', { class: 'muted small', text: t('Ocena liczy atrybuty klasy towarzysza: {stats}.', { stats: names.join(', ') }) }),
    rows.length > 0 &&
      h(
        'ul',
        { class: 'preview-list' },
        rows.map(([key, change]) => {
          const [label, unit] = changeName(key);
          return h(
            'li',
            { class: change > 0 ? 'preview-up' : 'preview-down' },
            h('span', { text: label }),
            h('span', { class: 'num', text: `${change > 0 ? '+' : '−'}${formatPrecise(Math.abs(change))}${unit}` }),
          );
        }),
      ),
  ];
}
