// The bonuses at work now: the strengthening potions and the strengthenings
// of events, such as the blue mushroom's (characters.js on the server gives
// them by kind; two of one kind make one bonus). Each with what it does and
// the fights of explorations it has left, above the character on Postać and
// before "Wyrusz" (the author: "powinny byc bonusy przed wyprawą napisane
// gdzieś i w oknie postaci, najlepiej nad postacią jakie aktualne są
// obecne"; "2 mikstury -> 4 walki i tak będziemy to wyświetlać i opisywać,
// wszędzie").

import { oakLeaf } from './oak-mark.js';
import { dishSprite, oakSprite, potionSprite } from './art.js';
import { h, icon } from './dom.js';
import { countOf, formatMinutes } from './format.js';
import { t } from './i18n.js';

// The fights a bonus has left: they go when a report is claimed
// (characters.js), so they stay as they are on an exploration.
export const activeBuffs = (character) => (character?.buffs ?? []).filter((buff) => buff.fights > 0);

// "4 walki", "1 walka".
export const fightsLeft = (fights) => countOf(fights, 'walka', 'walki', 'walk');

const leftText = (fights) => t('jeszcze {fights}', { fights: fightsLeft(fights) });

// The list, or null while no bonus works. A bonus's words are its name, a
// colon and what it does (data/professions.json, buffLabels).
export function bonusList(character) {
  const buffs = activeBuffs(character);
  // The meal at work (cooking.js; 999.5 v2), with the time of explorations
  // it still works for.
  const meal = character?.meal ?? null;
  // The Kultywacja's level and bonus are on the Statystyki, under the
  // Profesje (screens/stats.js; the author, 16.12.2026: „info o aktywnym
  // bonusie kultywacji usuń”), never among these.
  // Pełne juki, the privilege of the brotherhoods' oak (oak.js on the
  // server), while it waits for the day's first exploration.
  const bags = character?.oak?.bags ?? false;
  // The second dish at work (the oak's Druga potrawa).
  const side = character?.oak?.side?.current ?? null;
  if (buffs.length === 0 && !meal && !bags && !side) return null;
  return h(
    'section',
    { class: 'bonus-list', 'aria-label': t('Aktywne bonusy') },
    h('h2', { class: 'bonus-title', text: t('Aktywne bonusy') }),
    h(
      'ul',
      { class: 'bonus-rows' },
      buffs.map((buff) => {
        const [name, effect] = buff.label.split(/: (.*)/s);
        return h(
          'li',
          { class: 'bonus-row' },
          h('span', { class: 'bonus-art', 'aria-hidden': 'true' }, potionSprite(buff.potion) ?? icon(buff.kind === 'curse' || buff.kind === 'wounds' ? 'spirit' : 'flask', { size: 24 })),
          h(
            'span',
            { class: 'bonus-text' },
            h('span', { class: 'bonus-name' }, h('strong', { text: name }), effect && `: ${effect}`),
            h('span', { class: 'bonus-left', text: leftText(buff.fights) }),
          ),
        );
      }),
      bags &&
        h(
          'li',
          { class: 'bonus-row' },
          h('span', { class: 'bonus-art', 'aria-hidden': 'true' }, oakSprite('perk-full-bags', 32)),
          h(
            'span',
            { class: 'bonus-text' },
            h('span', { class: 'bonus-name' }, h('strong', { text: t('Pełne juki') }), `: ${t('o połowę więcej materiałów ze stworów')}`, localStorage.getItem('mock.marks') && oakLeaf()),
            h('span', { class: 'bonus-left', text: t('na pierwszą eksplorację dnia') }),
          ),
        ),
      localStorage.getItem('mock.marks') &&
        [
          ['shortcut', 'Krótsza droga', 'wracasz pół godziny wcześniej', 'na pierwszą eksplorację dnia'],
          ['big-game', 'Gruba zwierzyna', 'elity i czempioni o jedną czwartą częściej', 'na każdej eksploracji'],
        ].map(([id, name, effect, left]) =>
          h('li', { class: 'bonus-row' }, h('span', { class: 'bonus-art', 'aria-hidden': 'true' }, oakSprite(`perk-${id}`, 32)), h('span', { class: 'bonus-text' }, h('span', { class: 'bonus-name' }, h('strong', { text: name }), `: ${effect}`, oakLeaf()), h('span', { class: 'bonus-left', text: left }))),
        ),
      side &&
        h(
          'li',
          { class: 'bonus-row' },
          h('span', { class: 'bonus-art', 'aria-hidden': 'true' }, dishSprite(side.id) ?? icon('pot', { size: 24 })),
          h(
            'span',
            { class: 'bonus-text' },
            h('span', { class: 'bonus-name' }, h('strong', { text: t('Druga potrawa: {dish}', { dish: side.name }) }), `: ${side.bonus}`),
            h('span', { class: 'bonus-left', text: t('jeszcze {time} wypraw', { time: formatMinutes(side.left) }) }),
          ),
        ),
      meal &&
        h(
          'li',
          { class: 'bonus-row' },
          h('span', { class: 'bonus-art', 'aria-hidden': 'true' }, dishSprite(meal.id) ?? icon('pot', { size: 24 })),
          h(
            'span',
            { class: 'bonus-text' },
            h('span', { class: 'bonus-name' }, h('strong', { text: t('Posiłek: {dish}', { dish: meal.name }) }), `: ${meal.bonus}`),
            h('span', { class: 'bonus-left', text: t('jeszcze {time} wypraw', { time: formatMinutes(meal.left) }) }),
          ),
        ),
    ),
  );
}

