// Where everything in the Chata cut open lies (house-art.js), in the pixels of
// its drawings. Written by tools/house-art.py from the drawings' own plan: change
// it there.

export const HOUSE = {
  width: 356,
  height: 285,
  // The columns of the house itself, without the forest at its sides.
  narrow: 212,
  // From the back to the front, each picture (`art`) with its first column and row.
  // `room`: only once that room stands, at its level
  // `since` or higher; `without`: only until it does; `slot` and `look`: only while
  // that look is on. `place`: where the trophies hang and the guest stands.
  layers: [
    { art: 'ground', x: 0, y: 0 },
    { art: 'soil', x: 0, y: 205 },
    { art: 'smoke', x: 237, y: 1, room: 'main' },
    { art: 'shell', x: 73, y: 0 },
    { art: 'boards', x: 88, y: 120 },
    { art: 'attic-loft', x: 88, y: 20, without: 'hunter' },
    { art: 'attic-hunter', x: 88, y: 20, room: 'hunter' },
    { place: 'wall', room: 'hunter' },
    { art: 'main-walls-logs-entrance', x: 224, y: 125, slot: 'main-walls', look: 'logs' },
    { art: 'main-walls-logs', x: 88, y: 125, slot: 'main-walls', look: 'logs' },
    { art: 'main-walls-clay-entrance', x: 224, y: 125, slot: 'main-walls', look: 'clay' },
    { art: 'main-walls-clay', x: 88, y: 125, slot: 'main-walls', look: 'clay' },
    { art: 'main-walls-white-entrance', x: 224, y: 125, slot: 'main-walls', look: 'white' },
    { art: 'main-walls-white', x: 88, y: 125, slot: 'main-walls', look: 'white' },
    { art: 'glass-day', x: 170, y: 147 },
    { art: 'main-window-curtain', x: 162, y: 140, slot: 'main-window', look: 'curtain' },
    { art: 'main-window-flowers', x: 163, y: 143, slot: 'main-window', look: 'flowers' },
    { art: 'main-window-stained', x: 169, y: 146, slot: 'main-window', look: 'stained' },
    { art: 'lanterns', x: 151, y: 132, room: 'main' },
    { art: 'floor', x: 88, y: 200 },
    { art: 'sideboard', x: 192, y: 142, room: 'main', since: 2 },
    { art: 'main-stove-stone', x: 95, y: 132, slot: 'main-stove', look: 'stone', room: 'main' },
    { art: 'main-stove-white', x: 88, y: 132, slot: 'main-stove', look: 'white', room: 'main' },
    { art: 'main-stove-flowers', x: 88, y: 132, slot: 'main-stove', look: 'flowers', room: 'main' },
    { art: 'main-stove-berries', x: 88, y: 132, slot: 'main-stove', look: 'berries', room: 'main' },
    { art: 'main-stove-tiled', x: 88, y: 132, slot: 'main-stove', look: 'tiled', room: 'main' },
    { art: 'main-table-plain', x: 136, y: 170, slot: 'main-table', look: 'plain', room: 'main' },
    { art: 'main-table-napkin', x: 136, y: 170, slot: 'main-table', look: 'napkin', room: 'main' },
    { art: 'main-table-cloth', x: 135, y: 171, slot: 'main-table', look: 'cloth', room: 'main' },
    { art: 'main-table-festive', x: 137, y: 170, slot: 'main-table', look: 'festive', room: 'main' },
    { place: 'guest', room: 'main' },
    { art: 'cellar-walls', x: 98, y: 211, room: 'cellar' },
    { art: 'cellar', x: 110, y: 212, room: 'cellar' },
  ],
  // Each room: what a finger opens, the middle of its name's plate, and its piece of
  // the scene for a window: the middle column, the first row, the rows.
  rooms: {
    hunter: { box: [88, 20, 180, 100], plate: [178, 126], view: [178, 4, 121] },
    main: { box: [88, 132, 180, 68], plate: [178, 206], view: [178, 120, 92] },
    cellar: { box: [110, 217, 136, 50], plate: [178, 278], view: [178, 206, 72] },
  },
  // The guest's first column and the row under his feet; the last number of `view`:
  // the first column his window may show.
  guest: { x: 203, foot: 201, box: [201, 153, 38, 48], view: [221, 125, 83, 159] },
  // The middles of the places on the hunter's wall.
  wall: [[126, 81], [151, 61], [178, 41], [205, 60], [230, 80]],
  // The size of the small pictures of a slot's looks.
  tiles: {
    'main-walls': [51, 45],
    'main-window': [35, 33],
    'main-stove': [49, 69],
    'main-table': [50, 31],
  },
  // The tone of the rooms, for what the game draws elsewhere: the trophies.
  tone: { saturation: 0.9, light: 1.05, floor: 0.12, colour: [0.27, 0.275, 0.215], balance: [0.985, 1, 0.985], lights: true },
};
