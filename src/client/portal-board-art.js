// The Portale's map (portal-board.js): one picture from PixelLab with the
// six portals of the System round a round plaza in the forest, the System's
// crystal in its middle and a path of runes to each portal (the author's
// choice 1437 A, the draft portal-board-ring 282442535 of 2.12.2026,
// art/prompts.json, fortress-board), drawn whole: art/portal-board/ring.png.
// Each portal is a place to tap. Fixed numbers only, in the picture's own
// pixels:
// - `width`, `height`: the picture;
// - `edge`: the colour round it where the board is wider than it;
// - `focus`: the band, from its top to its bottom, that holds all the
//   portals and their plates, kept in sight where the board is lower than
//   the picture;
// - `places`: each portal's place by its id (data/portals.json): `box`, the
//   part of the picture a tap opens it from ([left, top, width, height]),
//   and `plate`, the middle of its stage's plate, on the flagstones in front
//   of it.
export const PORTAL_MAP = {
  art: '/art/portal-board/ring.png',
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
};
