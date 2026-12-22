// How much of the game moves: "Animacje" in the Ustawienia. Full at first;
// economical ("Oszczędne", 3066 B; the author, 22.12.2026) leaves out what a
// slow phone feels most and the player misses least: December's snow, and
// the sparks and trails of the others on a Drużyna's trip; or off. The
// phone's own setting for less motion is not followed: with it on, the
// narrator's camera and parchment would stand still, and the author's phone
// has it on. The page's calm look is the `calm` class, the economical one
// `saving` (styles.css).

const MOTION_KEY = 'insight.motion';
// The choices, in the order the Ustawienia show them. "on" and "off" are
// what the switch of before 0.8.45 kept.
export const MOTIONS = ['on', 'saving', 'off'];
let motion = readMotion();

function readMotion() {
  try {
    const kept = localStorage.getItem(MOTION_KEY);
    return kept !== null && MOTIONS.includes(kept) ? kept : 'on';
  } catch {
    return 'on';
  }
}

// Whether anything moves, fully or economically.
export const motionOn = () => motion !== 'off';
// Whether the snow falls and everyone on the way has their sparks and trail.
export const fullMotion = () => motion === 'on';
export const motionChoice = () => motion;

export function setMotion(choice) {
  motion = MOTIONS.includes(choice) ? choice : 'on';
  try {
    localStorage.setItem(MOTION_KEY, motion);
  } catch {
    // Without storage the choice lasts until the page is closed.
  }
  applyMotion();
}

export function applyMotion() {
  document.documentElement.classList.toggle('calm', motion === 'off');
  document.documentElement.classList.toggle('saving', motion === 'saving');
}
