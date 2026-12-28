// A screen's parts as small pictures in a row, in place of its tabs (3788 B; the author,
// 28.12.2026: „Wszędzie tam gdzie są takie interfejsy zakładkowe i generyczne musimy je
// powoli zmieniać na kafelki itp. ładniejsze, przystępniejsze GUI jak w Tablicy zleceń w
// Osadzie”; DECISIONS.md, „Rzemiosło i Jubilerstwo w kafelkach”). The row knows nothing of
// whose parts they are: the screen says which one is open and shows it right under the row.

import { squareArt } from './art.js';
import { h } from './dom.js';
import { formatNumber } from './format.js';

/**
 * A part of a screen: its `id`, its `name` under the picture and `art`, a scene of
 * art/squares by its id; where there is one, `count`, how much waits there, in the picture's
 * corner (none for 0), `dot`, the words of a gold dot in the other corner, `said`, its name
 * for a screen reader when the name and the count do not say it, and `guide`, the narrator's
 * mark (data-guide). A part with a scene of its own among the places has its address in `wide`
 * in place of `art`, and `at`, which part of it the tile shows (as object-position), or
 * `whole`, for a thing drawn alone, which stands whole in the tile; one shown on the
 * character itself has `figure`, which draws it. `off`: why a part has nothing yet, under its
 * name, and it cannot be opened.
 * @typedef {{ id: string, name: string, art?: string, wide?: string | null, at?: string | null, whole?: boolean, figure?: (() => Node) | null, off?: string | null, count?: number, dot?: string | null, said?: string | null, guide?: string | null }} Part
 */

/**
 * The row of two to four `parts`. `open`: the id of the one shown now, `label`: what they are
 * the parts of. `onPick(id)`: a tap on another one, or a keyboard's arrows along the row.
 * The arrows alone keep the focus on the part picked, which the screen draws anew: Safari on
 * an iPhone frames an element focused by a script after a tap too (0.8.77).
 * @param {Part[]} parts
 * @param {{ open: string, label: string, onPick: (id: string) => void }} row
 */
export function partRow(parts, { open, label, onPick }) {
  const along = (event) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
    if (!step) return;
    event.preventDefault();
    const { id } = parts[(parts.findIndex((part) => part.id === open) + step + parts.length) % parts.length];
    if (id === open) return;
    onPick(id);
    document.querySelector(`.part-row [data-part="${id}"]`)?.focus({ preventScroll: true });
  };
  const tile = ({ id, name, art, wide = null, at = null, whole = false, figure = null, off = null, count = 0, dot = null, said = null, guide = null }) => {
    const scene = wide ?? squareArt(art);
    const words = [said ?? (count > 0 ? `${name}: ${formatNumber(count)}` : name), dot, off].filter(Boolean).join(', ');
    return h(
      'button',
      { type: 'button', class: 'part-row-tile', role: 'tab', 'aria-selected': String(id === open), 'aria-label': words, 'data-part': id, 'data-guide': guide, disabled: Boolean(off), onClick: () => id !== open && onPick(id) },
      h(
        'span',
        { class: 'part-row-scene' },
        figure?.(),
        scene && h('img', { class: `part-row-art${whole ? ' part-row-art--whole' : ''}`, src: scene, alt: '', width: 126, height: 126, decoding: 'async', draggable: 'false', style: at ? { objectPosition: at } : {} }),
        dot && h('span', { class: 'community-dot' }),
        count > 0 && h('span', { class: 'part-row-count', text: formatNumber(count) }),
      ),
      h('span', { class: 'part-row-name', text: name }),
      off && h('span', { class: 'lock-label part-row-off', text: off }),
    );
  };
  return h('div', { class: 'part-row', role: 'tablist', 'aria-label': label, 'data-count': String(parts.length), vars: { '--parts': String(parts.length) }, onKeydown: along }, parts.map(tile));
}
