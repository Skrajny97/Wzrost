// The Portale's map (portal-board.js; PORTAL_BOARD): its two looks, each one
// picture from PixelLab with the six portals of the System on it, each
// portal a place to tap (art/portal-board/<look>.png, drawn whole, the
// drafts portal-board-ring 282442535 and portal-board-terraces 509654495 of
// 2.12.2026, art/prompts.json, fortress-board). Fixed numbers only, in the
// picture's own pixels:
// - `width`, `height`: the picture;
// - `edge`: the colour round it where the board is wider than it;
// - `focus`: the band, from its top to its bottom, that holds all the
//   portals and their plates, kept in sight where the board is lower than
//   the picture;
// - `places`: each portal's place by its id (data/portals.json): `box`, the
//   part of the picture a tap opens it from ([left, top, width, height]),
//   and `plate`, the middle of its stage's plate.
// ring: a round plaza in the forest round the System's crystal, a path of
//   runes to each portal; the plates on the flagstones in front of them.
// terraces: three terraces up a hillside, two portals on each beside the
//   stairs, the crystal at the top; the plates on the terraces' walls.
export const PORTAL_MAPS = {
  ring: {
    width: 320,
    height: 480,
    edge: '#101c1f',
    focus: [40, 445],
    places: {
      gold: { box: [55, 45, 103, 120], plate: [96, 182] },
      wood: { box: [168, 42, 102, 123], plate: [226, 180] },
      parts: { box: [0, 165, 92, 125], plate: [52, 298] },
      stone: { box: [226, 165, 94, 131], plate: [266, 304] },
      materials: { box: [30, 292, 122, 128], plate: [92, 430] },
      ore: { box: [188, 300, 130, 120], plate: [236, 430] },
    },
  },
  terraces: {
    width: 320,
    height: 480,
    edge: '#16282f',
    focus: [20, 470],
    places: {
      gold: { box: [40, 30, 100, 115], plate: [88, 156] },
      wood: { box: [185, 25, 100, 125], plate: [236, 156] },
      stone: { box: [30, 172, 100, 125], plate: [82, 304] },
      ore: { box: [192, 172, 100, 122], plate: [240, 304] },
      materials: { box: [32, 312, 100, 132], plate: [84, 456] },
      parts: { box: [192, 312, 100, 132], plate: [240, 456] },
    },
  },
};

// The look the map takes, the ring unless the page's address asks for the
// other (?portalArt=terraces): a switch for the mock-ups' screenshots
// (tools/portal-board-shots.cjs), which no player sees, as the Wieże's
// board had for its two looks.
export function portalMap() {
  const asked = new URLSearchParams(location.search).get('portalArt');
  const id = Object.hasOwn(PORTAL_MAPS, asked ?? '') ? asked : 'ring';
  return { id, art: `/art/portal-board/${id}.png`, ...PORTAL_MAPS[id] };
}
