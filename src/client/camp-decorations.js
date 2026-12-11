// „Ozdoby Obozu” (the author, 1.12.2026: „te ozdoby co wchodzą do Obozu to
// trzeba bedzię w Obozie zrobić na nie osobny moduł rozwijany z opcją
// włączania konkretnych ozdób i wyłączania jak ktoś je zdobędzie”): under
// the camp's board (screens/camp.js), once the character owns a decoration,
// a card folded at first, then as the player left it on this device (ui.js,
// foldPart). Each decoration the character owns for good, with its picture
// as the board draws it, its name, the day of the Szczodre Gody calendar
// it came from and a switch: on, it stands in the camp all year (camp-art.js,
// campTouches), off, out of sight. The server keeps the choice
// (POST /api/camp/decorations), and the board draws itself anew with the
// character it gives back.

import { h } from './dom.js';
import { t } from './i18n.js';
import { call, state } from './state.js';
import { foldPart, withButton } from './ui.js';

const ART = 48;

export function campDecorationsPart() {
  const owned = state.character?.campDecorations ?? [];
  const words = state.content?.winter?.texts;
  if (owned.length === 0 || !words) return null;
  return h(
    'section',
    { class: 'card camp-decor', 'aria-labelledby': 'camp-decor-title' },
    foldPart(
      { key: 'camp-decorations', title: words.decorTitle, line: words.decorLine, card: true, id: 'camp-decor-title', open: false },
      h(
        'ul',
        { class: 'camp-decor-list' },
        owned.map((decoration) => decorationRow(decoration, words)),
      ),
    ),
  );
}

// A decoration's row: its picture, its name, where it came from and its
// switch, whose words agree with the name (`gender`: „Włączona” for the
// podłaźniczka, „Włączony” for the snopek, „Włączone” for the sanie of
// Mikołaj's gift). A decoration from no day of the calendar says where it
// came from in its own words (`from`).
function decorationRow(decoration, words) {
  const nameId = `camp-decor-${decoration.id}`;
  const [onText, offText] =
    decoration.gender === 'f' ? [t('Włączona'), t('Wyłączona')] : decoration.gender === 'pl' ? [t('Włączone'), t('Wyłączone')] : [t('Włączony'), t('Wyłączony')];
  return h(
    'li',
    { class: `camp-decor-item${decoration.on ? '' : ' camp-decor-item--off'}` },
    h('img', { class: 'camp-decor-art', src: `/art/winter/${decoration.art}.png`, alt: '', width: ART, height: ART, decoding: 'async', draggable: 'false' }),
    h(
      'span',
      { class: 'camp-decor-text' },
      h('strong', { class: 'camp-decor-name', id: nameId, text: decoration.name }),
      decoration.day
        ? h('span', { class: 'camp-decor-from', text: t(words.decorFrom, { day: decoration.day }) })
        : decoration.from && h('span', { class: 'camp-decor-from', text: decoration.from }),
    ),
    h('button', {
      type: 'button',
      class: 'toggle camp-decor-switch',
      role: 'switch',
      'aria-checked': String(decoration.on),
      'aria-labelledby': nameId,
      text: decoration.on ? onText : offText,
      onClick: (event) => withButton(event.currentTarget, () => call('POST', '/api/camp/decorations', { id: decoration.id, on: !decoration.on })),
    }),
  );
}
