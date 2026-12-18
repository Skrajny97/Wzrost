// A list to open in the game's own look (the author, 18.12.2026, of the
// phone's own list of the classes over „Co możesz wykonać”: „nie może się
// otwierać zewnętrzna lista spoza menu wygladajacego jak z gry”). A
// <select> opens a list each phone draws in its own colours over the game;
// in its place a button with the option picked and an arrow, whose tap
// unfolds the options under it, framed as the lists of the potions and the
// meals before a hunt (hunt-supplies.js, 959 B), and a tap on one picks it
// and folds them. It still is a list to open, as on the Targowisko and in
// the Ranking (975 B).

import { h } from './dom.js';

// `id` names the button for the `label` over it; `options` [{ id, name }]
// (an id may be null, as "any"); `picked` the id picked now; `onPick(id)`
// takes another.
export function pickList({ id, label, options, picked, onPick }) {
  const current = options.find((option) => option.id === picked) ?? options[0];
  const list = h('ul', { class: 'potion-kind-options pick-list-options', hidden: true, role: 'listbox', 'aria-label': label });
  const toggle = h(
    'button',
    { type: 'button', id, class: 'potion-kind pick-list-button', 'aria-haspopup': 'listbox', 'aria-expanded': 'false', onClick: () => setOpen(list.hidden) },
    h('span', { class: 'potion-kind-current' }, h('span', { class: 'potion-kind-name', text: current?.name ?? '' })),
    h('span', { class: 'potion-kind-caret', 'aria-hidden': 'true', text: '▾' }),
  );
  function setOpen(open) {
    list.hidden = !open;
    toggle.setAttribute('aria-expanded', String(open));
  }
  list.append(
    ...options.map((option) =>
      h(
        'li',
        {},
        h(
          'button',
          {
            type: 'button',
            role: 'option',
            class: 'potion-kind-option pick-list-option',
            'aria-selected': String(option === current),
            onClick: () => {
              setOpen(false);
              if (option !== current) onPick(option.id);
            },
          },
          h('span', { class: 'potion-kind-name', text: option.name }),
        ),
      ),
    ),
  );
  return h('div', { class: 'market-choice pick-list' }, h('label', { class: 'bag-sort-label', for: id, text: label }), toggle, list);
}
