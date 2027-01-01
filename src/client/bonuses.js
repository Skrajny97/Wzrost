// The bonuses at work now: the strengthening potions, the strengthenings of
// events, such as the blue mushroom's, and the Ołtarz Systemu's blessing
// (characters.js on the server gives them by kind; two of one kind make one
// bonus). Each with what it does and
// the fights of explorations it has left, above the character on Postać and
// before "Wyrusz" (the author: "powinny byc bonusy przed wyprawą napisane
// gdzieś i w oknie postaci, najlepiej nad postacią jakie aktualne są
// obecne"; "2 mikstury -> 4 walki i tak będziemy to wyświetlać i opisywać,
// wszędzie").

import { dishSprite, labyrinthArt, oakSprite, potionSprite } from './art.js';
import { h, icon } from './dom.js';
import { countOf, formatMinutes } from './format.js';
import { t } from './i18n.js';
import { serverNow } from './state.js';

// The fights a bonus has left: they go when a report is claimed
// (characters.js), so they stay as they are on an exploration.
export const activeBuffs = (character) => (character?.buffs ?? []).filter((buff) => buff.fights > 0);

// "4 walki", "1 walka".
export const fightsLeft = (fights) => countOf(fights, 'walka', 'walki', 'walk');

const leftText = (fights) => t('jeszcze {fights}', { fights: fightsLeft(fights) });

// Its picture: the potion's, an altar with its light for the Ołtarz's
// blessing, a sign for what an event did.
const buffArt = ({ kind, potion }) => (kind === 'blessing' ? labyrinthArt('room-altar', 32, icon('spirit', { size: 24 })) : (potionSprite(potion) ?? icon(kind === 'curse' || kind === 'wounds' ? 'spirit' : 'flask', { size: 24 })));

// The dishes at work (cooking.js), the meal and under it the oak's Druga potrawa: each
// { now, then }, what of it works on the exploration under way (activityView's `meals`, till the
// trip is over) and what is left for the next ones (the character's `meal`, `oak.side.current`).
// The trip takes its time off a meal as it sets out, so without `now` a meal it uses up was gone
// from here while it worked (a player, 1.01.2027: „raz pokazują się obydwie potrawy zjedzone do
// wyprawy, raz tylko jedna, a czasem w ogóle się nie pokazują”).
export function mealsAtWork(character) {
  const activity = character?.activity ?? null;
  const onTrip = activity?.endsAt > serverNow() ? (activity.meals ?? []) : [];
  const pair = (second, then) => {
    const now = onTrip.find((meal) => Boolean(meal.second) === second) ?? null;
    const same = !now || !then || now.id === then.id;
    return [(now || then) && { second, now, then: same ? then : null }, !same && { second, now: null, then }].filter(Boolean);
  };
  return [...pair(false, character?.meal ?? null), ...pair(true, character?.oak?.side?.current ?? null)];
}

// For how long a dish works: on this exploration, all of it or its part,
// and on the next ones.
function mealTime({ now, then }) {
  if (!now) return t('jeszcze {time} wypraw', { time: formatMinutes(then.left) });
  if (now.minutes < now.whole) return t('działa przez {time} z {whole} tej wyprawy', { time: formatMinutes(now.minutes), whole: formatMinutes(now.whole) });
  return then ? t('działa przez całą tę wyprawę, potem jeszcze {time}', { time: formatMinutes(then.left) }) : t('działa przez całą tę wyprawę');
}

// A dish at work as a row: its picture, its name with its bonus, and for
// how long; also under "Szczegóły" of the exploration under way
// (screens/combat.js).
export function mealRow(meal) {
  const { id, name, bonus } = meal.now ?? meal.then;
  return h(
    'li',
    { class: 'bonus-row' },
    h('span', { class: 'bonus-art', 'aria-hidden': 'true' }, dishSprite(id) ?? icon('pot', { size: 24 })),
    h(
      'span',
      { class: 'bonus-text' },
      h('span', { class: 'bonus-name' }, h('strong', { text: t(meal.second ? 'Druga potrawa: {dish}' : 'Posiłek: {dish}', { dish: name }) }), `: ${bonus}`),
      h('span', { class: 'bonus-left', text: mealTime(meal) }),
    ),
  );
}

// The list, or null while no bonus works. A bonus's words are its name, a
// colon and what it does (data/professions.json, buffLabels).
export function bonusList(character) {
  const buffs = activeBuffs(character);
  const meals = mealsAtWork(character);
  // The Kultywacja's level and bonus are on the Statystyki, under the
  // Profesje (screens/stats.js; the author, 16.12.2026: „info o aktywnym
  // bonusie kultywacji usuń”), never among these.
  // Pełne juki, the privilege of the brotherhoods' oak (oak.js on the
  // server), while it waits for the day's first exploration.
  const bags = character?.oak?.bags ?? false;
  if (buffs.length === 0 && meals.length === 0 && !bags) return null;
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
          h('span', { class: 'bonus-art', 'aria-hidden': 'true' }, buffArt(buff)),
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
            h('span', { class: 'bonus-name' }, h('strong', { text: t('Pełne juki') }), `: ${t('o połowę więcej materiałów ze stworów')}`),
            h('span', { class: 'bonus-left', text: t('na pierwszą eksplorację dnia') }),
          ),
        ),
      meals.map(mealRow),
    ),
  );
}

