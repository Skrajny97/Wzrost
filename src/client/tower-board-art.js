// The Wieże's board (tower-board.js): the tower seen from outside (1408 A),
// one floor of it drawn in PixelLab and cut to repeat up the board without
// a seam (art/tower-board/outside.png, tools/tower-board-tiles.py), one
// tier a floor: its window is the floor's place, the plate hangs on the
// walkway's parapet under it. Fixed numbers only, in the tile's own pixels:
// - `width`, `height`: the tile, one floor;
// - `place`: the character's feet on its floor, in the window;
// - `plate`: the middle of the floor's plate, its number and its marks;
// - `glow`: the middle of the light of a floor with an elite or champions;
// - `sky`: the colour round the tile where the board is wider than it.
export const TOWER_TILE = { art: '/art/tower-board/outside.png', width: 320, height: 173, place: [160, 138], plate: [160, 151], glow: [160, 112], sky: '#15182b' };
