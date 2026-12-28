// Somebody else's Obóz or Warownia to look at, a view below the screen of its Chata
// (screens/house.js; src/server/camp-visit.js; DECISIONS.md, „Czyjś Obóz z jego
// Chaty”): its board as its player sees it, with the buildings' levels, the
// decorations kept on and the look worn, and nothing on it to tap. The board is the
// one its player chose: of somebody that wears „Stary Obóz” the old one, whatever the
// one who looks wears.

import { materialSprite } from './art.js';
import { boardFireworks } from './board-fireworks.js';
import { BOARD_WIDTH, CORNERSTONE_SPOT, PLOT_HEIGHT, PLOT_WIDTH, boardArt, boardHeight, campPlots, campTouchesArt, chestSpot, cornerstoneArt, plotArt, withHome } from './camp-art.js';
// [Nowy Obóz]
import { boxOf, campScene } from './camp-board.js';
// [/Nowy Obóz]
import { h } from './dom.js';
import { t } from './i18n.js';
import { OLD_LOOK, fitOldBoard } from './old-boards.js';
import { dayPart } from './scenes.js';
import { state } from './state.js';

/** What the camp is called on its own screen: an Obóz, or once it is one, a Warownia. */
export const campTitle = ({ name, fortress }) => (fortress ? t('Warownia: {name}', { name }) : t('Obóz: {name}', { name }));
const labelOf = (camp) => (camp.fortress ? t('Plansza Warowni') : t('Plansza obozu'));

// The name of a building and its level, under its drawing; none under a place where
// nothing stands yet.
const named = ({ name, level }) => level > 0 && h('span', { class: 'camp-plot-label' }, h('span', { text: name }), h('strong', { class: 'camp-plot-level', text: String(level) }));

/** The board of a camp, as large as the page has room for: its element, and `draw` to lay it out once it is on the page and each time the room changes. */
export function visitedBoard(camp) {
  // [Nowy Obóz]
  if (state.content.campBoard && camp.style !== OLD_LOOK) return newBoard(camp);
  // [/Nowy Obóz]
  return oldBoard(camp);
}

// [Nowy Obóz]
function newBoard({ settlement, underway, ...camp }) {
  const seen = {
    ...camp,
    hour: dayPart(),
    buildings: [...camp.buildings.map((building) => ({ ...building, underway: building.id === underway })), { id: 'chest' }, ...(camp.fortress || settlement ? [{ id: 'cornerstone' }] : [])],
    decorations: camp.decorations.map(({ art }) => art),
  };
  const over = (shown, { box }) => [
    camp.buildings.filter(({ level }) => level > 0).map((building) => h('div', { class: 'camp-site camp-site--seen', vars: box(boxOf(shown, building)) }, h('div', { class: 'camp-plot' }, named(building)))),
    boardFireworks(),
  ];
  const { element, draw } = campScene({ label: labelOf(camp), over, again: () => draw(seen) });
  return { element, draw: () => draw(seen) };
}
// [/Nowy Obóz]

function oldBoard(camp) {
  const tall = camp.fortress ? 'fortress' : camp.settlement;
  const style = camp.style === OLD_LOOK ? null : camp.style;
  // The board of the camp of the future has no place for the Chata.
  const shape = style ? tall : withHome(tall);
  const plots = campPlots(shape);
  const across = (x) => `${(x / BOARD_WIDTH) * 100}%`;
  const down = (y) => `${(y / boardHeight(shape)) * 100}%`;
  const placed = ({ x, y, scale = 1 }, ...content) =>
    h('div', { class: 'camp-plot-wrap', style: { left: across(x - (PLOT_WIDTH * scale) / 2), top: down(y - (PLOT_HEIGHT * scale) / 2), width: across(PLOT_WIDTH * scale) } }, h('div', { class: 'camp-plot' }, content));
  const chest = chestSpot(shape);
  const element = h(
    'div',
    {
      class: ['camp-board camp-board--seen', `camp-board--${dayPart()}`, tall && 'camp-board--tall', tall === 'fortress' && 'camp-board--fortress', shape !== tall && 'camp-board--home', style && `camp-board--style-${style}`].filter(Boolean).join(' '),
      role: 'group',
      'aria-label': labelOf(camp),
    },
    boardArt(camp.level, shape, null, camp.winter, style),
    camp.buildings
      .filter(({ id }) => plots[id])
      .map((building) => placed(plots[building.id], plotArt(building.id, { level: building.level, building: building.id === camp.underway, tier: building.look, style, outside: building.outside }), named(building))),
    campTouchesArt(shape, camp.decorations, null, camp.winter, style),
    h('div', { class: 'camp-chest', 'aria-hidden': 'true', style: { left: across(chest.x), top: down(chest.y) } }, h('span', { class: 'camp-chest-art' }, materialSprite('chest'))),
    tall && placed(CORNERSTONE_SPOT, cornerstoneArt(style)),
    boardFireworks(),
  );
  return { element, draw: () => fitOldBoard(element, tall) };
}
