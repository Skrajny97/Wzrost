// Where everything on the new board of the guild's gród stands (place-board.js), in the pixels of its drawings.
// Written by tools/place-board-art.py grod out of the artist's plan; nothing here is
// changed by hand.

export const COURT = {
  width: 540,
  height: 940,
  // The columns that must be seen, with every place on them.
  narrow: 520,
  art: '/art/guild-court/',
  // The box of each place [first column, first row, columns, rows], and in it the
  // point where the dot of something waiting stands.
  places: {
    hall: { box: [103, 138, 134, 114], dot: [92, 14] },
    notice: { box: [240, 129, 121, 97], dot: [66, 16] },
    laboratory: { box: [362, 180, 107, 118], dot: [58, 22] },
    keeper: { box: [89, 280, 145, 68], dot: [106, 12] },
    shrine: { box: [65, 389, 118, 105], dot: [72, 20] },
    market: { box: [321, 419, 154, 119], dot: [118, 22] },
    den: { box: [69, 540, 130, 102], dot: [86, 8] },
    tent: { box: [279, 567, 118, 109], dot: [80, 20] },
    gate: { box: [360, 788, 121, 116], dot: [106, 12] },
  },
  // What stands between them, a picture turned round where it says so.
  props: [
    { art: 'well', box: [275, 408, 43, 46] },
    { art: 'fire', box: [279, 459, 40, 30] },
  ],
  // The windows, the lamps and the fires of a picture, for the light on the board
  // (board-light.js): [column, row, how many pixels, 1 for a fire].
  shines: {
    'laboratory': [[74, 87, 34], [72, 100, 9]],
    'laboratory-snow': [[14, 22, 15], [74, 87, 34], [72, 100, 9]],
    'shrine': [[95, 83, 90], [75, 92, 16], [107, 93, 13], [99, 100, 21]],
    'shrine-snow': [[95, 83, 89], [75, 93, 15], [107, 94, 5], [99, 100, 12]],
    'den': [[125, 50, 68], [63, 66, 68], [90, 97, 5]],
    'den-snow': [[125, 52, 46], [63, 66, 68], [90, 97, 5]],
    'tent': [[66, 25, 4], [94, 80, 38]],
    'tent-snow': [[94, 80, 38]],
    'gate': [[100, 44, 18], [96, 46, 18], [65, 62, 14], [100, 62, 36], [60, 64, 14], [36, 74, 18], [32, 76, 18], [36, 91, 35]],
    'gate-snow': [[100, 44, 18], [96, 46, 18], [65, 62, 14], [100, 62, 36], [60, 64, 14], [36, 74, 18], [32, 76, 18], [36, 91, 35]],
    'fire': [[20, 12, 153, 1]],
    'fire-snow': [[20, 13, 124, 1]],
  },
  // A siege on it (guild-siege.js): the rows of the board its field shows, and each
  // section, a wall's line, a ring's ground, the gatehouse's box or the hall where it
  // stands, with the place of its name.
  siege: {
    top: 0,
    bottom: 832,
    sections: {
      gate: { box: [224, 708, 88, 88], label: [268, 799] },
      'west-wall': { walls: [[158, 74], [54, 154], [52, 656], [58, 696], [112, 744], [222, 744]], label: [8, 470], align: 'left' },
      'east-wall': { walls: [[354, 74], [486, 178], [488, 656], [480, 696], [442, 744], [314, 744]], label: [532, 470], align: 'right' },
      'north-tower': { walls: [[160, 62], [172, 66], [338, 66], [350, 62]], label: [256, 35] },
      'upper-yard': { area: [[66, 172], [170, 92], [338, 92], [476, 212], [478, 372], [386, 354], [292, 360], [250, 354], [160, 342], [66, 338]], label: [366, 250] },
      'lower-yard': { area: [[66, 372], [160, 376], [252, 386], [300, 398], [386, 390], [478, 404], [478, 652], [444, 724], [112, 724], [66, 664]], label: [262, 600] },
      hall: { hall: true, label: [170, 268] },
    },
  },
};
