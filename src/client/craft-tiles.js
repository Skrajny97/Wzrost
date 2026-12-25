// Choosing what to make as tiles (#457; the author, 18.12.2026: „Niech
// Rzemiosło będzie łatwiejsze w operowaniu, bo teraz trzeba scrollować
// bardzo nisko wybierając przedmiot który chce się robić. Niech to będzie
// tak że w Rzemiośle, Jubilerstwie itp. klika się kolejne kafelki małe
// najpierw wybierając klasę później miejsce przedmiotu i pozniej ikonamj z
// lvlem przypisanym dany przedmiot (po kliknięciu ikony wyświetla się więcej
// informacji)”). A step is a row of small tiles, each a picture and a short
// name (a class, a slot); the things to make are their pictures in frames,
// as in the bag and the shops (shop-tiles.js), each with its level under it
// as a shop's tile has its price. The one picked is lit in the System's
// colour and told of under the icons; those the System still hides are
// shadows with a lock, and a tap on one says at which level it shows.

import { haveText } from './chest-goods.js';
import { fill, h, icon } from './dom.js';
import { formatNumber } from './format.js';
import { glideIntoSight } from './fx-kit.js';
import { t } from './i18n.js';

// A step's tiles under its title: `options` [{ id, art, name }], the one
// `picked` pressed; `onPick(id)` takes another. The tiles share the row
// evenly (`--count`), six of them in two rows of three on a phone.
export function stepTiles(title, options, picked, onPick) {
  return h(
    'div',
    { class: 'craft-step' },
    h('p', { class: 'craft-step-title', text: title }),
    h(
      'div',
      { class: 'craft-step-tiles', role: 'group', 'aria-label': title, 'data-count': String(options.length), vars: { '--count': String(options.length) } },
      options.map((option) =>
        h(
          'button',
          {
            type: 'button',
            class: 'craft-step-tile',
            'data-step': option.id,
            'aria-pressed': String(option.id === picked),
            onClick: () => {
              if (option.id !== picked) onPick(option.id);
            },
          },
          h('span', { class: 'craft-step-art', 'aria-hidden': 'true' }, option.art),
          h('span', { class: 'craft-step-name', text: option.name }),
        ),
      ),
    ),
  );
}

// The things to make as icons with their level under each (`note` tells
// what that level is), and under them what the one picked is (`panel()`),
// or a hidden one's words after a tap on its shadow. `entries` [{ id, art,
// level, label, on, count }], `count` where given how many the character
// has, in the icon's corner as in the bag; `hidden` [{ art, hint }] as
// shadows after them; `onPick(id)` takes one.
export function itemTiles(title, note, entries, hidden, panel, onPick) {
  const box = h('div', { class: 'craft-items-box' });
  let shadow = null;
  function draw(glide = false) {
    const below = shadow ? h('p', { class: 'craft-items-hint', text: shadow.hint }) : panel();
    fill(
      box,
      h('p', { class: 'craft-step-title', text: title }),
      note && h('p', { class: 'craft-items-note', text: note }),
      h(
        'ul',
        { class: 'craft-items', 'aria-label': title },
        entries.map((entry) =>
          h(
            'li',
            { class: 'craft-item' },
            h(
              'button',
              {
                type: 'button',
                class: 'slot slot--bag craft-item-pick',
                'data-pattern': entry.id,
                'aria-pressed': String(entry.on && !shadow),
                'aria-label': entry.label,
                onClick: () => {
                  if (entry.on) {
                    shadow = null;
                    draw(true);
                  } else onPick(entry.id);
                },
              },
              entry.art,
              entry.count !== undefined && h('span', { class: 'craft-item-count', 'aria-hidden': 'true', text: formatNumber(entry.count) }),
            ),
            h('span', { class: 'craft-item-level', 'aria-hidden': 'true', text: t('poz. {level}', { level: formatNumber(entry.level) }) }),
          ),
        ),
      ),
      // The shadows, smaller, in a row of their own under the known ones,
      // each with a lock in its corner (a list of 31 Alchemia recipes is
      // mostly shadows at first).
      hidden.length > 0 &&
        h(
          'ul',
          { class: 'craft-items craft-items--hidden', 'aria-label': t('Ukryte przez System') },
          hidden.map((each) =>
            h(
              'li',
              { class: 'craft-item' },
              h(
                'button',
                {
                  type: 'button',
                  class: 'slot slot--bag slot--locked craft-item-pick craft-item-shadow',
                  'aria-pressed': String(shadow === each),
                  'aria-label': each.hint,
                  onClick: () => {
                    shadow = shadow === each ? null : each;
                    draw(true);
                  },
                },
                h('span', { class: 'choice-shadow' }, each.art),
                h('span', { class: 'craft-item-lock', 'aria-hidden': 'true' }, icon('lock', { size: 10 })),
              ),
            ),
          ),
        ),
      below,
    );
    // No panel while nothing is picked (a shadow's hint tapped away).
    if (glide && below) glideIntoSight(below);
  }
  draw();
  return box;
}

// What the character has of each (`entries` [{ id, art, name, count, chest }],
// `chest`: how many of them lie in the Skrzynia Konta),
// high on the form (the author, 18.12.2026: „niech w tych zbierackich i
// gotowaniu rolnictwie itp. pokazuje ile czego jest w spiżarni czy
// gdziekolwiek dość wysoko”): their pictures in a row, each with its count
// beside it, under `title`, which says where they are kept.
export function stockStrip(title, entries) {
  if (entries.length === 0) return null;
  return h(
    'div',
    { class: 'stock-strip' },
    h('p', { class: 'craft-step-title', text: title }),
    h(
      'ul',
      { class: 'stock-items', 'aria-label': title },
      entries.map((each) =>
        h(
          'li',
          { class: each.count > 0 ? 'stock-item' : 'stock-item stock-item--none', title: `${each.name}: ${haveText(each.count, each.chest)}`, 'aria-label': `${each.name}: ${haveText(each.count, each.chest)}` },
          h('span', { class: 'stock-art', 'aria-hidden': 'true' }, each.art),
          h('span', { class: 'stock-count', 'aria-hidden': 'true', text: formatNumber(each.count) }),
        ),
      ),
    ),
  );
}

// Its title: where the goods are kept, with the Skrzynia Konta while some of
// them lie there.
const anyInChest = (entries) => entries.some((one) => one.chest > 0);
export const bagTitle = (entries) => (anyInChest(entries) ? t('W plecaku i Skrzyni Konta') : t('W plecaku'));
export const pantryTitle = (entries) => (anyInChest(entries) ? t('W Spiżarni i Skrzyni Konta') : t('W Spiżarni'));

// The panel of the one picked: its picture in a frame, its name and under
// it `lines`, each a line of what it is, and `short` in red, what it still
// lacks.
export function itemPanel({ art, name, lines, short = null }) {
  return h(
    'div',
    { class: 'craft-item-panel' },
    h('div', { class: 'item-head' }, h('span', { class: 'item-art' }, art), h('h3', { class: 'item-title', text: name })),
    lines.filter(Boolean).map((line) => h('p', { class: 'item-meta', text: line })),
    short && h('p', { class: 'item-meta catalog-short', text: short }),
  );
}

// The level under a pattern's icon: the class level it is worn from by its
// Tier, 1 where it asks for none (the author: „ikonami z lvlem przypisanym
// dany przedmiot”).
export const patternTierLevel = (pattern) => pattern.classLevel ?? 1;

// How the panel says that level.
export const tierLine = (pattern) => t('Założysz go od {level}. poziomu klasy.', { level: formatNumber(patternTierLevel(pattern)) });
