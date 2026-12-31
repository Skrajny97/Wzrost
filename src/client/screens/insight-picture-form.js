// The author's pictures from his phone (src/server/insight-pictures.js; the author,
// 31.12.2026: „dodaj także opcję dodawania obrazków z telefonu dla mnie do Autorskiego
// Wglądu w głosowania i w ogóle”): „Dodaj z telefonu” in the window of a vote
// (insight-vote-form.js) and under what he writes in the talks (insight-talks.js). Each one
// goes to the server as it is picked; what he writes then names it.

import { fill, h, icon } from '../dom.js';
import { phonePicture } from '../insight-pictures.js';
import { shrinkPicture } from '../screenshot.js';
import { call } from '../state.js';
import { toast } from '../ui.js';

async function sent(file) {
  const { blob, width, height, problem } = await shrinkPicture(file);
  if (problem) throw new Error(problem);
  const form = new FormData();
  form.set('image', blob, 'obrazek');
  form.set('width', String(width));
  form.set('height', String(height));
  return (await call('POST', '/api/insight/pictures', form)).picture;
}

// The button, which picks one picture or more and gives each to `added(picture)` once the
// server has it; no more than `room()` of them.
const LABEL = 'Dodaj z telefonu';
export function phoneButton({ added, room = () => 1 }) {
  const words = h('span', { text: LABEL });
  const button = h('button', { type: 'button', class: 'button button--world button--small insight-phone', onClick: () => input.click() }, icon('plus', { size: 18 }), words);
  const input = h('input', { type: 'file', accept: 'image/*', multiple: true, class: 'visually-hidden', tabindex: '-1', 'aria-hidden': 'true', onChange: () => send([...(input.files ?? [])]) });
  async function send(files) {
    // The same file can be picked again.
    input.value = '';
    const taken = files.slice(0, Math.max(0, room()));
    if (files.length > taken.length) toast(taken.length > 0 ? `Dodaję ${taken.length} z ${files.length}, więcej się tu nie zmieści.` : 'Więcej obrazków się tu nie zmieści.');
    button.disabled = true;
    words.textContent = 'Wysyłam…';
    try {
      for (const file of taken) added(await sent(file));
    } catch (error) {
      toast(error.message);
    } finally {
      button.disabled = false;
      words.textContent = LABEL;
    }
  }
  return h('span', { class: 'insight-phone-pick' }, button, input);
}

// The pictures picked, each with its „Usuń”, and the button for more; `most`: how many may
// be. `value()`: what goes with the words, `write(pictures)`: other ones in their place.
export function phonePicker({ most, start = [], changed = () => {} }) {
  let pictures = [...start];
  const shown = h('span', { class: 'insight-picked' });
  const more = phoneButton({ room: () => most - pictures.length, added: (picture) => write([...pictures, picture]) });
  function write(next) {
    pictures = [...next];
    shown.hidden = pictures.length === 0;
    fill(
      shown,
      pictures.map((picture, index) =>
        h(
          'span',
          { class: 'insight-picked-one' },
          phonePicture(picture),
          h('button', { type: 'button', class: 'insight-picked-drop', 'aria-label': `Usuń obrazek ${index + 1}`, onClick: () => write(pictures.filter((one) => one !== picture)) }, icon('close', { size: 16 })),
        ),
      ),
    );
    more.hidden = pictures.length >= most;
    changed(pictures);
  }
  write(pictures);
  return { element: h('div', { class: 'insight-picker' }, shown, more), value: () => pictures, write };
}
