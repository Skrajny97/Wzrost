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
// takes another. The button shows the option picked last and the list
// marks it, for a caller that keeps the list as it is too (the Gildia's
// rally hour; the code review, #370: it showed the first hour after
// another was picked, and picking the first again was not heard).
export function pickList({ id, label, options, picked, onPick }) {
  let current = options.find((option) => option.id === picked) ?? options[0];
  const list = h('ul', { class: 'potion-kind-options pick-list-options', hidden: true, role: 'listbox', 'aria-label': label });
  const shown = h('span', { class: 'potion-kind-name', text: current?.name ?? '' });
  const toggle = h(
    'button',
    { type: 'button', id, class: 'potion-kind pick-list-button', 'aria-haspopup': 'listbox', 'aria-expanded': 'false', onClick: () => setOpen(list.hidden) },
    h('span', { class: 'potion-kind-current' }, shown),
    h('span', { class: 'potion-kind-caret', 'aria-hidden': 'true', text: '▾' }),
  );
  function setOpen(open) {
    list.hidden = !open;
    toggle.setAttribute('aria-expanded', String(open));
  }
  const buttons = options.map((option) =>
    h(
      'button',
      {
        type: 'button',
        role: 'option',
        class: 'potion-kind-option pick-list-option',
        'aria-selected': String(option === current),
        onClick: () => {
          setOpen(false);
          if (option === current) return;
          current = option;
          shown.textContent = option.name;
          buttons.forEach((button, index) => button.setAttribute('aria-selected', String(options[index] === current)));
          onPick(option.id);
        },
      },
      h('span', { class: 'potion-kind-name', text: option.name }),
    ),
  );
  list.append(...buttons.map((button) => h('li', {}, button)));
  return h('div', { class: 'market-choice pick-list' }, h('label', { class: 'bag-sort-label', for: id, text: label }), toggle, list);
}
