// Where the sheets of the Opiekunowie's fight stand (keeper-stage.js), written by
// tools/guardian-sheets.py --moves. `idle`: the ground of the form in the sheet it stands
// in at home, the middle of its body and the row under its feet; `mouth`: from there on
// and up; a move: the width and the height of its frame and the same ground in it.
export const KEEPER_MOVES = {
  'jantar-elder': { idle: [72, 142], mouth: [67, 84], attack: [211, 184, 72, 184], special: [208, 183, 72, 183], hurt: [210, 180, 72, 180], fall: [200, 140, 72, 140] },
  'gromorun-elder': { idle: [74, 156], mouth: [58, 70], attack: [211, 183, 73, 183], special: [150, 190, 73, 189], hurt: [167, 166, 73, 166], fall: [209, 188, 73, 186] },
};
