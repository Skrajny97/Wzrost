// The folded list of what a work can be made of (screens/professions.js:
// the herbs and the fish; setting-form.js: the gems).

import { fill, h, icon } from './dom.js';
import { t } from './i18n.js';

// A folded list of the herbs, recipes or patterns, which grew too many for
// tiles (the author: the screens were long to scroll). Folded, its button
// shows the choice; open, a row for each known one and, last, the shadows
// still hidden, a row for each hint under them, by level: one for each level
// the System shows them at (`unknown(count)` names them: "3 nieznane
// zioła"). A choice folds the list, except in a list of several choices at once
// (`multi`), folded by its button or "Gotowe".
export function choiceList(label, { multi = false, unknown }) {
  let open = false;
  const chosen = h('span', { class: 'choice-chosen' });
  const action = h('span', { class: 'choice-action' });
  const rows = h('ul', { class: 'choice-rows', 'aria-label': label });
  const body = h('div', { class: 'choice-body', hidden: true }, rows, multi && h('button', { type: 'button', class: 'button button--world', text: t('Gotowe'), onClick: () => setOpen(false) }));
  const toggle = h('button', { type: 'button', class: 'choice-toggle', 'aria-expanded': false, onClick: () => setOpen(!open) }, chosen, action);
  function setOpen(value) {
    open = value;
    body.hidden = !open;
    toggle.setAttribute('aria-expanded', String(open));
    fill(action, open ? t('Zwiń') : t('Zmień'), icon('chevron', { size: 16 }));
    // Folded after a choice far down the list, the button comes back into view.
    if (!open) toggle.scrollIntoView({ block: 'nearest' });
  }
  const text = (name, meta) => h('span', { class: 'choice-text' }, h('span', { class: 'choice-name', text: name }), meta && h('span', { class: 'choice-meta', text: meta }));
  fill(action, t('Zmień'), icon('chevron', { size: 16 }));
  return {
    element: h('div', { class: 'choice-list' }, toggle, body),
    // `picked`: the choice in the button, { art, name, meta }; `entries`:
    // the known ones, { id, art, name, meta, on }; `hidden`: the shadows,
    // { art, level, hint }; `pick(id)` takes one.
    show(picked, entries, hidden, pick) {
      fill(chosen, h('span', { class: 'choice-art' }, picked.art), text(picked.name, picked.meta));
      // The shadows by level, and by their hint within a level.
      const hints = [...new Set([...hidden].sort((a, b) => a.level - b.level).map((each) => each.hint))];
      fill(
        rows,
        entries.map((entry) =>
          h(
            'li',
            {},
            h(
              'button',
              {
                type: 'button',
                class: 'choice-row',
                'aria-pressed': entry.on,
                onClick: () => {
                  pick(entry.id);
                  if (!multi) setOpen(false);
                },
              },
              h('span', { class: 'choice-art' }, entry.art),
              text(entry.name, entry.meta),
              entry.on && icon('check', { size: 18 }),
            ),
          ),
        ),
        hints.map((hint) => {
          const group = hidden.filter((each) => each.hint === hint);
          return h(
            'li',
            { class: 'choice-hidden', role: 'img', 'aria-label': `${unknown(group.length)}. ${group[0].hint}` },
            h('span', { class: 'choice-shadows' }, group.map((each) => h('span', { class: 'choice-shadow' }, each.art))),
            h('span', { class: 'choice-meta', text: group[0].hint }),
          );
        }),
      );
    },
  };
}
