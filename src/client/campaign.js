// The Kampania (the author, 30.12.2026: „interesuje mnie tez zrobienie kampanii czyli
// czegos w rodzaju modułu fabularnego podzielonego na akty w zakładce walki, bardzo
// rozbudowanego”): #/kampania shows the act with the path of its chapters, and
// #/kampania/<chapter> the chapter itself, scene by scene: a drawing with who is there, the
// words under it and what the character may do.

import { h, icon } from './dom.js';
import { formatNumber } from './format.js';
import { held } from './threads.js';
import { t } from './i18n.js';
import { insideScene, insideView } from './inside-scene.js';
import { fitBoard, paintPieces, pictureFrom, pixelScene } from './pixel-scene.js';
import { pageHeading } from './ui.js';

const ART = '/art/campaign/';
const HOME = '#/kampania';

// --- A chapter's scene ------------------------------------------------------------------

// Who speaks stands in the drawing at its side, down to its lower edge, in the same pixels.
const WHO = { width: 96, height: 128, left: 58, right: 246 };

const scenes = new Map();
function sceneOf(src, label) {
  if (!scenes.has(src)) {
    scenes.set(
      src,
      insideScene({
        kind: 'story-scene',
        label,
        src: `${ART}${src}.png`,
        pieces: (says) => (says ? JSON.parse(says).map(({ art, side }) => pictureFrom(`${ART}${art}.png`).then((one) => [one, WHO[side], 240 - one.naturalHeight])) : []),
      }),
    );
  }
  return scenes.get(src);
}

// One line of a scene: told, said by someone, or shown by the System in its own window.
function line(one) {
  if (one.system) return h('div', { class: 'story-system' }, h('span', { class: 'story-system-label', text: '[ SYSTEM ]' }), h('span', { text: held(one.system) }));
  if (one.who) return h('div', { class: 'story-said' }, h('p', { class: 'story-who', text: one.who }), h('p', { text: held(one.text) }));
  return h('p', { class: 'story-told', text: held(one.text) });
}

// How far the decisions have led, from the Puszcza on the left to the System on the right.
export const leaning = (share) =>
  h(
    'div',
    { class: 'story-leaning', role: 'img', 'aria-label': t('Twoje decyzje: między Puszczą a Systemem') },
    h('span', { class: 'story-side story-side--wild' }, icon('leaf', { size: 18 }), t('Puszcza')),
    h('span', { class: 'story-scale' }, h('i', { style: { left: `${share}%` } })),
    h('span', { class: 'story-side story-side--system' }, t('System'), icon('core', { size: 18 })),
  );

/** One step of a chapter: `step` { scene, who, lines, choices | done }; `choose(index)` answers it. */
export function storyStep({ title, note, step, choose }) {
  const scene = sceneOf(step.scene, step.label);
  const card = h(
    'section',
    { class: 'card story-card' },
    step.lines.map(line),
    step.choices && h('div', { class: 'story-choices' }, step.choices.map((text, index) => h('button', { type: 'button', class: 'story-choice', onClick: () => choose(index) }, h('span', { text: held(text) }), icon('chevron', { size: 18 })))),
    step.done && [
      h('div', { class: 'story-kept' }, h('p', { class: 'story-kept-title', text: t('Gra zapamięta tę decyzję.') }), h('p', { class: 'muted', text: t('Tak samo wybrało {percent}% graczy.', { percent: formatNumber(step.done.same) }) }), leaning(step.done.share)),
      h('button', { type: 'button', class: 'button button--system story-on', text: t('Dalej'), onClick: () => choose(null) }),
    ],
  );
  return { nodes: [pageHeading(title, note, { back: HOME }), insideView(scene, card)], draw: () => scene.draw(JSON.stringify(step.who ?? [])) };
}

// --- The act's page ---------------------------------------------------------------------

// The act's map, 384 by 512 in whole pixels of the screen, from edge to edge on a phone, with
// its chapters where they happen (`at`, in its own pixels). A later one shows only its number.
const MAP = { width: 384, height: 512, narrow: 344 };
function actMap(act) {
  const spot = (chapter, index, { at }) => {
    const later = chapter.state === 'later';
    return h(
      later ? 'span' : 'a',
      { class: `story-spot story-spot--${chapter.state}`, vars: at(chapter.at), ...(!later && { href: `${HOME}/${chapter.id}` }), 'aria-label': later ? t('Rozdział {number}, jeszcze zamknięty', { number: index + 1 }) : `${index + 1}. ${chapter.name}` },
      h('span', { class: 'story-spot-medal' }, chapter.state === 'done' ? icon('check', { size: 18 }) : h('b', { text: String(index + 1) })),
      !later && h('span', { class: 'story-spot-name', text: chapter.name }),
    );
  };
  const scene = pixelScene({ kind: 'story-map', label: t('Mapa aktu'), again: () => paint() });
  const paint = () => scene.draw({ width: MAP.width, rows: MAP.height, fit: (own, room, phone, ratio) => fitBoard(MAP, own, phone, ratio), paint: (canvas, place) => paintPieces(canvas, [pictureFrom(`${ART}${act.map}.png`).then((picture) => [picture, 0, 0])], place, { says: act.map }), over: (places) => act.chapters.map((chapter, index) => spot(chapter, index, places)) });
  return { element: scene.element, draw: paint };
}

/** The Kampania's page: what comes next in the act, its map, and the acts after it. */
export function actPage(campaign) {
  const { act, next, decisions, later } = campaign;
  const done = act.chapters.filter((one) => one.state === 'done').length;
  const map = actMap(act);
  const nodes = [
    pageHeading(act.name, t('Kampania, akt {number}: {land}', { number: act.numeral, land: act.land }), { back: '#/walki' }),
    h(
      'div',
      { class: 'story-act' },
      h(
        'section',
        { class: 'card story-next' },
        h('p', { class: 'story-next-count', text: t('Rozdział {number} z {all}', { number: done + 1, all: act.chapters.length }) }),
        h('h2', { text: next.name }),
        h('p', { class: 'muted', text: held(next.text) }),
        next.task
          ? h('div', { class: 'story-task' }, icon(next.task.icon, { size: 22 }), h('span', { text: held(next.task.text) }), h('b', { text: next.task.count }))
          : h('a', { class: 'button button--system', href: `${HOME}/${next.id}`, text: t('Zacznij rozdział') }),
      ),
      h('div', { class: 'story-act-map' }, map.element),
      h(
        'div',
        { class: 'story-act-side' },
        h('section', { class: 'card story-decisions' }, h('h3', { text: t('Twoje decyzje') }), leaning(decisions.share), h('ul', {}, decisions.list.map((one) => h('li', {}, h('span', { text: held(one.text) }), h('small', { text: t('{percent}% graczy', { percent: one.same }) }))))),
        h('section', { class: 'card story-later' }, h('h3', { text: t('Kolejne akty') }), h('ol', {}, later.map((one) => h('li', {}, icon('lock', { size: 14 }), h('span', { text: one.land }), h('small', { text: t('od {level}. poziomu', { level: one.level }) }))))),
      ),
    ),
  ];
  return { nodes, draw: map.draw };
}
