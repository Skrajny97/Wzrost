// A row that tells in short what a whole card told and unfolds the rest under it, where the
// card would push what a player comes for off the screen (3788 B): an Awatar's work and the
// level of the Rzemiosło and of the Jubilerstwo (screens/professions.js). As foldPart in
// ui.js, but the row holds more than a title, and what it hides is made only once it is
// asked for, as a scene of a work goes on moving.

import { fill, h, icon } from './dom.js';

// The rows the player unfolded, by their ids: they stay so while the page draws itself anew.
const unfolded = new Set();

/** The row `id` with `summary` in it; `body()` makes what unfolds. `look`: its class. */
export function foldingRow(id, look, summary, body) {
  const under = h('div', { class: 'folding-row-body' });
  let made = false;
  const make = () => {
    if (made) return;
    made = true;
    fill(under, body());
  };
  if (unfolded.has(id)) make();
  return h(
    'details',
    {
      class: `folding-row ${look}`,
      open: unfolded.has(id),
      onToggle: (event) => {
        if (!event.currentTarget.open) {
          unfolded.delete(id);
          return;
        }
        unfolded.add(id);
        make();
      },
    },
    h('summary', {}, summary, icon('chevron', { size: 16 })),
    under,
  );
}
