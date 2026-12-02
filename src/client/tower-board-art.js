// The Wieże's board (tower-board.js; TOWER_BOARD): its two looks, each one
// floor of the tower drawn in PixelLab and cut to repeat up the board
// without a seam (art/tower-board/<look>.png, tools/tower-board-tiles.py).
// Fixed numbers only, in the tile's own pixels:
// - `width`, `height`: the tile, one floor;
// - `place`: where the floor's place is, the character's feet on its floor;
// - `plate`: the middle of the floor's plate, its number and its marks;
// - `glow`: the middle of the light of a floor with an elite or champions;
// - `sky`: the colour round the tile where the board is wider than it.
// outside: the tower from outside, one tier a floor: its window is the
//   floor's place, the plate hangs on the walkway's parapet under it.
// inside: the tower from inside, one landing a floor: its glowing seal is
//   the floor's place, the plate hangs on the alcove's wall over it.
export const TOWER_LOOKS = {
  outside: { width: 320, height: 173, place: [160, 138], plate: [160, 151], glow: [160, 112], sky: '#15182b' },
  inside: { width: 320, height: 127, place: [160, 102], plate: [160, 34], glow: [160, 95], sky: '#0e1115' },
};

// The look the board takes, the outside one unless the page's address asks
// for another (?towerArt=inside): a switch for the mock-ups' screenshots
// (tools/tower-board-shots.cjs), which no player sees.
export function towerLook() {
  const asked = new URLSearchParams(location.search).get('towerArt');
  return Object.hasOwn(TOWER_LOOKS, asked ?? '') ? asked : 'outside';
}
