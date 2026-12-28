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
  // The windows, the lamps and the fires of a picture, for the light on the board
  // (board-light.js): [column, row, how many pixels, 1 for a fire].
  shines: {
    'forge': [[65, 68, 20], [33, 75, 33], [10, 95, 7]],
    'forge-snow': [[65, 68, 20], [33, 75, 33], [10, 95, 7]],
    'trial-hall': [[67, 66, 18], [28, 66, 10]],
    'trial-hall-snow': [[67, 66, 18], [28, 67, 7]],
    'casino': [[114, 52, 7], [17, 57, 7], [90, 70, 5], [40, 80, 24], [92, 80, 26]],
    'casino-snow': [[55, 54, 12], [40, 80, 24], [92, 80, 26]],
    'tavern': [[83, 69, 10], [34, 72, 12], [63, 78, 11], [83, 82, 25], [23, 86, 16], [63, 91, 23], [102, 92, 26], [71, 105, 29]],
    'tavern-snow': [[83, 69, 10], [34, 72, 12], [63, 78, 11], [83, 82, 25], [23, 86, 16], [63, 91, 23], [101, 92, 23], [71, 106, 28]],
    'arena': [[45, 38, 7], [69, 45, 10], [84, 64, 13]],
    'herbalist': [[28, 27, 14], [42, 35, 15], [24, 37, 14], [34, 45, 15], [75, 59, 17], [32, 66, 13], [79, 70, 6], [84, 84, 31], [22, 90, 28]],
    'herbalist-snow': [[28, 26, 9], [75, 59, 17], [32, 66, 13], [79, 70, 6], [84, 86, 12], [23, 91, 7]],
    'stable': [[104, 57, 45], [57, 78, 44]],
    'stable-snow': [[104, 57, 43], [57, 78, 42], [15, 81, 90]],
    'gate': [[17, 37, 63], [97, 37, 63], [36, 43, 9], [78, 43, 9]],
    'gate-snow': [[17, 37, 63], [97, 37, 63], [36, 43, 9], [78, 43, 9]],
  },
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
