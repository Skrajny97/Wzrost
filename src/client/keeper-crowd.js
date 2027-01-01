// The creatures of a wave of the Nocna straż on the board (keeper-stage.js, which gives
// this its own tools): they run out of the forest and stand where the other Opiekun would
// in a Sunday's fight, bite back together, and fly off one by one as they are struck.

const SMOKE = ['#dfe8ff', '#8fa2d0', '#4a5688', '#262c4c'];
// Where each stands: across from the middle of the wave, and so far behind or before it.
const ROWS = [-10, 6, -4, 12, 0, -14, 9, -7];
const SIDE = 48;

const between = (low, high) => low + Math.random() * (high - low);
const clamp = (value, low, high) => Math.max(low, Math.min(high, value));

/**
 * @param {{ ink: CanvasRenderingContext2D, ground: number, clock: () => number, pass: (ms: number, each?: ((part: number) => void) | null) => Promise<void>, spray: Function, whitened: (picture: CanvasImageSource, width: number, height: number) => CanvasImageSource, home: () => number, edge: () => number }} kit
 */
export function keeperCrowd({ ink, ground, clock, pass, spray, whitened, home, edge }) {
  let foes = [];
  const standing = () => foes.filter((foe) => !foe.gone);

  // A wave comes, one picture for each of its creatures; resolves once they stand.
  function come(pictures) {
    pictures.forEach((picture, index) =>
      foes.push({ picture, x: edge() + 24 + index * 20 + between(0, 14), row: ROWS[index % ROWS.length], place: (index % 4) * 26 - 46 + between(0, 8), speed: between(250, 320), phase: index * 1.7, fade: 1, white: 0, lift: 0, push: 0, gone: 0, away: false }),
    );
    return pass(760);
  }

  // Only `left` of them stand after a blow: the others, the nearest first, fly off.
  function fall(left, power = 1) {
    const all = standing().sort((one, other) => one.x - other.x);
    for (const foe of all.slice(0, Math.max(0, all.length - left))) {
      Object.assign(foe, { gone: clock(), white: 1, flip: Math.random() < 0.5, vx: between(110, 280) * power, vy: -between(170, 330) * power });
      spray(foe.x, ground + foe.row - 24, { count: 11, colors: SMOKE, speed: [40, 150], pull: 60, life: [400, 900] });
    }
    for (const foe of standing()) foe.white = 0.7;
  }

  // Those that stand jump at the Opiekun; resolves as they bite.
  function bite() {
    standing()
      .sort((one, other) => one.x - other.x)
      .slice(0, 4)
      .forEach((foe, index) => pass(300 + index * 40, (part) => (foe.push = -Math.sin(part * Math.PI) * 44)));
    return pass(150);
  }

  function flee() {
    for (const foe of standing()) foe.away = true;
  }

  function move(step) {
    const now = clock();
    for (const foe of foes) {
      foe.white = Math.max(0, foe.white - step * 5);
      if (foe.gone) {
        foe.vy += 620 * step;
        foe.x += foe.vx * step;
        foe.lift -= foe.vy * step;
        foe.fade = clamp(1 - (now - foe.gone) / 700, 0, 1);
      } else if (foe.away) {
        foe.x += foe.speed * step;
        foe.lift = Math.abs(Math.sin(now / 95 + foe.phase)) * 6;
        if (foe.x > edge() + 60) foe.fade = 0;
      } else {
        const far = foe.x - home() - foe.place;
        const runs = far > 2;
        if (runs) foe.x -= Math.min(far, foe.speed * step);
        foe.lift = Math.abs(Math.sin(now / (runs ? 95 : 200) + foe.phase)) * (runs ? 6 : 2);
      }
    }
    foes = foes.filter((foe) => foe.fade > 0);
  }

  // Those behind the Opiekun first, then, with `front`, those before it.
  function paint(front) {
    for (const foe of foes.filter((one) => one.row >= 0 === front).sort((one, other) => one.row - other.row)) {
      const [x, foot] = [Math.round(foe.x + foe.push), ground + foe.row];
      if (!foe.gone) {
        ink.fillStyle = 'rgba(4, 4, 10, 0.45)';
        ink.fillRect(x - 17, foot - 2, 34, 4);
        ink.fillRect(x - 12, foot - 3, 24, 6);
      }
      const over = Boolean(foe.gone && foe.flip);
      const top = over ? 0 : 2 - SIDE;
      ink.save();
      ink.translate(x, foot - Math.round(foe.lift));
      ink.scale(foe.away ? 1 : -1, over ? -1 : 1);
      ink.globalAlpha = foe.fade;
      ink.drawImage(foe.picture, -SIDE / 2, top, SIDE, SIDE);
      if (foe.white > 0) {
        ink.globalAlpha = Math.min(foe.white, foe.fade);
        ink.drawImage(whitened(foe.picture, SIDE, SIDE), 0, 0, SIDE, SIDE, -SIDE / 2, top, SIDE, SIDE);
      }
      ink.restore();
    }
  }

  return { come, fall, bite, flee, move, paint, clear: () => (foes = []) };
}
