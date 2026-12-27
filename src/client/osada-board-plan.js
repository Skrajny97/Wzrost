// Where everything on the Osada's new board stands (place-board.js), in the pixels of its drawings.
// Written by tools/place-board-art.py osada out of the artist's plan; nothing here is
// changed by hand.

export const OSADA = {
  width: 540,
  height: 940,
  // The columns that must be seen, with every place on them.
  narrow: 520,
  art: '/art/osada-board/',
  // The box of each place [first column, first row, columns, rows], and in it the
  // point where the dot of something waiting stands.
  places: {
    oak: { box: [211, 107, 126, 118], dot: [104, 14] },
    enchanter: { box: [72, 168, 100, 105], dot: [74, 26] },
    board: { box: [365, 103, 118, 93], dot: [104, 12] },
    forge: { box: [236, 289, 101, 105], dot: [82, 20] },
    'trial-hall': { box: [58, 312, 100, 92], dot: [80, 30] },
    casino: { box: [358, 243, 130, 105], dot: [78, 30] },
    market: { box: [182, 431, 177, 115], dot: [134, 10] },
    tannery: { box: [51, 480, 118, 86], dot: [68, 20] },
    tavern: { box: [374, 401, 113, 123], dot: [92, 24] },
    arena: { box: [199, 619, 119, 97], dot: [106, 22] },
    herbalist: { box: [58, 621, 109, 101], dot: [78, 28] },
    stable: { box: [354, 582, 134, 98], dot: [106, 10] },
    hermitage: { box: [373, 744, 102, 82], dot: [84, 12] },
  },
  // What stands between them, a picture turned round where it says so.
  props: [
    { art: 'gate', box: [212, 6, 116, 79] },
    { art: 'gate', box: [148, 822, 116, 79] },
    { art: 'well', box: [159, 100, 44, 50] },
    { art: 'signpost', box: [317, 772, 34, 44] },
    { art: 'garden', box: [72, 773, 113, 47] },
    { art: 'hay', box: [241, 769, 42, 39] },
    { art: 'cart', box: [190, 776, 49, 36], turned: true },
    { art: 'tree', box: [57, 97, 47, 53] },
    { art: 'tree', box: [108, 89, 47, 53], turned: true },
  ],
  // The torches: the box of each, burning and put out.
  torches: [
    { lit: [198, 42, 13, 56], unlit: [198, 54, 13, 44] },
    { lit: [330, 42, 13, 56], unlit: [330, 54, 13, 44] },
    { lit: [180, 318, 13, 56], unlit: [180, 330, 13, 44] },
    { lit: [321, 596, 13, 56], unlit: [321, 608, 13, 44] },
    { lit: [354, 732, 13, 56], unlit: [354, 744, 13, 44] },
    { lit: [137, 876, 13, 56], unlit: [137, 888, 13, 44] },
    { lit: [266, 876, 13, 56], unlit: [266, 888, 13, 44] },
  ],
};
