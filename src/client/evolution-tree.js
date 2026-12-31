// The Drzewko ewolucji (#540, the author, 21.12.2026: „Przygotuj
// interaktywne drzewko ewolucji jako przycisk w zakładce ewolucja. Niech
// otwiera osobną stronę na której będzie można wybrać klasę i zobaczyć każdą
// z jej kolejnych ewolucji wraz z umiejętnościami i wizerunkiem. Niech to
// będzie opcjonalne i również dostępne przy tworzeniu postaci”): the
// classes as tiles (as Rzemiosło's), the look (a man or a woman), and the
// class's paths side by side, each its first evolution and the forms it
// grows into, with the class level each comes at. A tap on a form shows its
// card, the Ewolucja tab's (evolution.js): beside the tree on a computer's
// wide screen, in a sheet on a narrower one. The character's own form, and
// those it came through, are marked. Opened from the Ewolucja tab (its own
// address, screens/evolution-tree.js) and from the character's creation
// (screens/create.js).

import { classSprite, placeArt, portraitFace } from './art.js';
import { classArt } from './class-art.js';
import { stepTiles } from './craft-tiles.js';
import { fill, h, icon } from './dom.js';
import { evolutionCard } from './evolution.js';
import { styleMarks } from './fight-style.js';
import { formatNumber } from './format.js';
import { t } from './i18n.js';
import { CLASS_ICONS } from './icons.js';
import { call, state } from './state.js';
import { openSheet, pageHeading, systemPanel } from './ui.js';

// The trees asked for, by class and look: they do not change while the
// game is open. A failed ask is asked again next time.
const trees = new Map();
function treeOf(classId, appearance) {
  const key = `${classId}:${appearance}`;
  if (!trees.has(key)) {
    const asked = call('GET', `/api/evolution/tree?class=${encodeURIComponent(classId)}&look=${encodeURIComponent(appearance)}`);
    asked.catch(() => trees.delete(key));
    trees.set(key, asked);
  }
  return trees.get(key);
}

// Where the page is wide enough the chosen form's card stands beside the
// tree (styles.css, .evo-tree-layout); elsewhere the side is hidden and the
// card opens in a sheet.
const shownBeside = (side) => getComputedStyle(side).display !== 'none';

// The longest names of one word („Niepowstrzymana”) with soft hyphens between their syllables:
// where only the letters are enlarged, in another app's own browser, they break there rather
// than run out of their path. Four letters at least stay on either side.
const SYLLABLE = /[aeiouyąęó](?:[lłmnńrj](?=[^aeiouyąęó])|ch(?=w))?(?=[^aeiouyąęó]+[aeiouyąęó])/g;
const syllabled = (name) =>
  name.replace(/\p{L}{13,}/gu, (word) =>
    word.replace(SYLLABLE, (end, at) => {
      const left = at + end.length;
      return left > 3 && left < word.length - 3 ? `${end}\u00ad` : end;
    }),
  );

// "na 100., 200., 300. i 400. poziomie klasy": the levels in a list.
function levelList(levels) {
  const named = levels.map((level) => `${formatNumber(level)}.`);
  return named.length > 1 ? `${named.slice(0, -1).join(', ')}${t(' i ')}${named.at(-1)}` : (named[0] ?? '');
}

/**
 * @param {HTMLElement} container
 * @param {{ classId?: string | null, appearance?: string | null, skin?: string | null, current?: string | null, back?: Node | null, backHash?: string | null }} options
 *   classId: the class shown first; appearance and skin: the figures' look;
 *   current: the character's form, marked; back: the way back, over the
 *   heading; backHash: the view „Powrót” beside the heading leads to.
 */
export function renderEvolutionTree(container, { classId = null, appearance = null, skin = null, current = null, back = null, backHash = null } = {}) {
  const classes = state.content.classes;
  let shown = classes.some((one) => one.id === classId) ? classId : classes[0].id;
  let look = appearance ?? state.content.appearances[0].id;
  const tone = skin ?? state.content.skins.default;
  let picked = null;
  let tree = null;
  // Each draw has its number: a slower answer for a class left meanwhile
  // draws nothing.
  let drawn = 0;

  const art = placeArt(state.content.evolutionPlace);
  const place = art ? { '--place-art': `url("${art}")` } : {};
  const heading = backHash
    ? [pageHeading(t('Drzewko ewolucji'), null, { back: backHash }), art && h('div', { class: 'place-picture', 'aria-hidden': 'true', vars: place })]
    : h('div', { class: `page-heading${art ? ' evolution-heading' : ''}`, vars: place }, h('h1', { class: 'page-title', tabindex: '-1', text: t('Drzewko ewolucji') }));
  const intro = h('div', { class: 'evo-tree-intro' });
  const picker = h('div', { class: 'evo-tree-picker' });
  const board = h('div', { class: 'evo-tree-board' });
  const side = h('aside', { class: 'evo-tree-detail', 'aria-live': 'polite' });
  fill(container, h('div', { class: 'evo-tree-page' }, back, heading, intro, picker, h('div', { class: 'evo-tree-layout' }, board, side)));

  const figure = () => ({ classId: shown, appearance: look, skin: tone });
  const forms = () => tree?.paths.flatMap((path) => path.forms) ?? [];

  // The forms the character came through to its own, in its path.
  function marks() {
    const mine = new Map();
    for (const path of tree?.paths ?? []) {
      const at = path.forms.findIndex((form) => form.id === current);
      if (at < 0) continue;
      path.forms.forEach((form, index) => {
        if (index < at) mine.set(form.id, 'passed');
      });
      mine.set(current, 'mine');
    }
    return mine;
  }

  function showPicker() {
    const looks = state.content.appearances.map((one) =>
      h('button', {
        type: 'button',
        class: 'segmented-option',
        'aria-pressed': String(one.id === look),
        text: one.name,
        onClick: () => {
          if (one.id === look) return;
          look = one.id;
          load();
        },
      }),
    );
    fill(
      picker,
      stepTiles(
        t('Klasa'),
        classes.map((one) => ({ id: one.id, art: classSprite(one.id) ?? classArt(one.id) ?? icon(CLASS_ICONS[one.id] ?? 'unknown', { size: 22 }), name: one.name })),
        shown,
        (id) => {
          shown = id;
          picked = null;
          load();
        },
      ),
      h('div', { class: 'evo-tree-look' }, h('span', { class: 'field-label', id: 'evo-tree-look', text: t('Wygląd') }), h('div', { class: 'segmented', role: 'group', 'aria-labelledby': 'evo-tree-look' }, looks)),
    );
  }

  function showIntro() {
    const first = tree?.paths[0]?.forms ?? [];
    const lines = [t('Każda klasa ma trzy ścieżki. Na {level}. poziomie klasy wybierasz ewolucję jednej z dwóch ścieżek, które rozwijasz.', { level: formatNumber(first[0]?.level ?? 50) })];
    if (first.length > 1) lines.push(t('Potem ewolucja rośnie w kolejne formy: na {levels} poziomie klasy.', { levels: levelList(first.slice(1).map((form) => form.level)) }));
    lines.push(t('Stuknij formę, żeby zobaczyć jej wizerunek i umiejętności.'));
    fill(intro, systemPanel(...lines));
  }

  function card(form) {
    return evolutionCard(form, { look: figure() });
  }

  function pick(id, { open = true } = {}) {
    picked = id;
    for (const node of board.querySelectorAll('.evo-node')) node.setAttribute('aria-pressed', String(node.dataset.form === id));
    const form = forms().find((one) => one.id === id);
    if (!form) return;
    fill(side, card(form));
    if (open && !shownBeside(side)) openSheet(card(form));
  }

  function showTree() {
    const mine = marks();
    fill(
      board,
      h(
        'div',
        { class: 'evo-tree', vars: { '--paths': String(tree.paths.length) } },
        tree.paths.map((path) =>
          h(
            'section',
            { class: 'evo-path', 'aria-label': t('Ścieżka: {path}', { path: path.name ?? '' }) },
            h('p', { class: 'evo-path-name' }, h('span', { class: 'evo-path-label', text: t('Ścieżka') }), h('strong', { text: path.name ?? '' }), path.forms[0]?.style && styleMarks(path.forms[0].style)),
            h(
              'ol',
              { class: 'evo-path-forms' },
              path.forms.map((form) =>
                h(
                  'li',
                  { class: `evo-step${mine.has(form.id) ? ` evo-step--${mine.get(form.id)}` : ''}` },
                  h(
                    'button',
                    {
                      type: 'button',
                      class: 'evo-node',
                      'aria-pressed': String(form.id === picked),
                      dataset: { form: form.id, stage: String(form.stage) },
                      onClick: () => pick(form.id),
                    },
                    h('span', { class: 'evo-face', 'aria-hidden': 'true' }, portraitFace(shown, look, { skin: tone, evolution: form.id, span: 40 }) ?? icon('person', { size: 24 })),
                    h('span', { class: 'evo-node-name', text: syllabled(form.name) }),
                    h('span', { class: 'evo-node-level', text: t('{level}. poz. klasy', { level: formatNumber(form.level) }) }),
                    mine.get(form.id) === 'mine' && h('span', { class: 'evo-node-mine', text: t('Twoja forma') }),
                  ),
                ),
              ),
            ),
          ),
        ),
      ),
    );
    // Where the card stands beside the tree, one is there from the start:
    // the character's form, else the class's first.
    const first = forms().find((form) => form.id === (picked ?? current)) ?? forms()[0];
    if (first && shownBeside(side)) pick(first.id, { open: false });
  }

  async function load() {
    const mine = ++drawn;
    showPicker();
    fill(board, h('p', { class: 'muted evo-tree-wait', text: t('Wczytywanie…') }));
    fill(side);
    try {
      const answer = await treeOf(shown, look);
      if (mine !== drawn) return;
      tree = answer;
      showIntro();
      showTree();
    } catch (failure) {
      if (mine !== drawn) return;
      fill(board, systemPanel(failure.message));
    }
  }

  load();
}
