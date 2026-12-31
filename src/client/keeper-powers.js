// What each kind of Opiekun does to the other in its own move (data/keeper.json,
// kinds[].move.fx), painted on the fight's board (keeper-stage.js). Each is told who sends
// it, at whom and in which tones, and resolves at the moment it lands.

import { between, disc, easeIn, easeOut, jagged, line, square } from './keeper-ink.js';

const DUST = ['#8a6a4c', '#6f543c', '#573f2d'];
const HIT = ['#ffffff', '#ffe9b8', '#e8a55c', '#8a5a3a'];
// How long the tongues at both ends of a stream are.
const TONGUE = 56;

// The drawings each move needs (art/keeper/fx-<name>.png) and how many frames each has, side
// by side; the other moves are painted square by square.
export const POWER_DRAWINGS = {
  // (Nobody's own: the flash of every blow that lands.)
  blow: { hit: 8 },
  amber: { amber: 6 },
  forge: { forge: 8 },
  wave: { wave: 16 },
  gate: { gate: 1 },
  crystals: { crystal: 1 },
  frost: { ice: 1 },
  pool: { pool: 8 },
  fern: { fern: 14 },
  boulders: { boulder: 1 },
  volley: { shard: 1 },
};

/** The drawings of one move, by their names, each fetched by `load`: { picture, width, height, frames }. */
export async function powerArt(fx, load) {
  const drawn = Object.entries(POWER_DRAWINGS[fx] ?? {}).map(async ([name, frames]) => {
    const picture = await load(`art/keeper/fx-${name}.png`);
    return [name, { picture, frames, width: (picture.naturalWidth ?? picture.width) / frames, height: picture.naturalHeight ?? picture.height }];
  });
  return Object.fromEntries(await Promise.all(drawn));
}

/** What each `fx` does; `art` holds the drawings of those in the fight (powerArt). */
export function keeperPowers({ ink, ground, art, effect, pass, slide, spray, dust, flash, shake, middleOf, mouthOf }) {
  // A tongue of fire standing on the ground, its tip swaying.
  function flame(x, high, passed, tones) {
    for (const [share, color] of [[1, tones[3]], [0.8, tones[2]], [0.56, tones[1]], [0.3, tones[0]]]) {
      const tall = Math.round(high * share);
      ink.fillStyle = color;
      for (let row = 0; row < tall; row++) {
        const up = row / tall;
        const half = Math.max(0, Math.round(high * 0.24 * share * Math.sin(Math.PI * (0.32 + up * 0.68)) + Math.sin(passed / 55 + row * 0.6 + x) * 0.8));
        ink.fillRect(Math.round(x + Math.sin(passed / 90 + x + up * 2.4) * up * 5) - half, ground + 3 - row, 2 * half + 1, 1);
      }
    }
  }
  // A place on the body of the one that is hit.
  const aim = (foe) => {
    const [x, y] = middleOf(foe);
    return [x + between(-0.24, 0.24) * foe.size[0], y + between(-0.2, 0.26) * foe.size[1]];
  };
  // So many things thrown one after another, `late` apart, each on its own arc.
  function thrown(count, flight, late, make, paintOne) {
    for (let index = 0; index < count; index++) {
      const one = make(index);
      const { from, to, arc } = one;
      const at = (p) => [from[0] + (to[0] - from[0]) * p, from[1] + (to[1] - from[1]) * p - Math.sin(p * Math.PI) * arc];
      effect(index * late + flight, (_, passed) => {
        const p = (passed - index * late) / flight;
        if (p > 0) paintOne(at, p, one);
      });
    }
    pass(flight + count * late, () => Math.random() < 0.18 && spray(...make(0).to, { count: 2, colors: HIT, speed: [40, 140] }));
  }

  // One frame of a drawing with the middle of its foot at (x, y), turned with `dir`; `rise`:
  // how much of its height has come out of the ground.
  function standing(name, cell, x, y, { dir = 1, rise = 1 } = {}) {
    const { picture, width, height } = art[name];
    const out = Math.round(height * rise);
    if (out < 1) return;
    ink.save();
    ink.translate(Math.round(x), Math.round(y));
    ink.scale(dir, 1);
    ink.drawImage(picture, cell * width, 0, width, out, -Math.round(width / 2), -out, width, out);
    ink.restore();
  }
  // A thing that flies, its middle at (x, y), turned by `angle`.
  function thing(name, x, y, angle) {
    const { picture, width, height } = art[name];
    ink.save();
    ink.translate(Math.round(x), Math.round(y));
    ink.rotate(angle);
    ink.drawImage(picture, -width / 2, -height / 2);
    ink.restore();
  }

  // What of a stream's picture is there between `near` and `far` of its length: both ends are
  // tongues, the middle of the stream ahead of its edges, and never a straight cut.
  function tongue({ picture, width, height }, cell, near, far, deep) {
    for (let row = 0; row < height; row += 2) {
      const off = Math.abs(row + 1 - height / 2) / (height / 2);
      const back = off * off * TONGUE * 0.75 + ((((row >> 2) * 7 + cell * 3) % 5) / 4) * TONGUE * 0.25;
      const [from, to] = [Math.round(Math.max(0, near - TONGUE + back)), Math.round(Math.min(width, far - back))];
      if (to <= from) continue;
      ink.drawImage(picture, cell * width + from, row, to - from, 2, from, row - Math.round(height / 2), to - from, 2);
      // Its dark rim, where the stream is as wide as this row.
      if (to < width && off * height < 6 + to * 0.34) square(ink, to, row + 1 - Math.round(height / 2), 2, deep);
    }
  }

  // A stream out of its mouth that reaches the other, holds and dies away from the mouth on.
  async function breathes(name, actor, foe, tones) {
    const { width, frames } = art[name];
    // (Its mouth opens a moment after the head comes forward.)
    const [opens, reach, holds, ends] = [45, 190, 520, 240];
    const whole = width + TONGUE;
    effect(opens + reach + holds + ends, (_, passed) => {
      if (passed < opens) return;
      const far = whole * Math.min(1, (passed - opens) / reach);
      const near = whole * Math.max(0, (passed - opens - reach - holds) / ends);
      const [x, y] = mouthOf(actor);
      ink.save();
      ink.translate(Math.round(x), Math.round(y));
      ink.scale(actor.dir, 1);
      tongue(art[name], Math.floor(passed / 60) % frames, near, far, tones[3]);
      ink.restore();
      if (Math.random() < 0.6) spray(x + actor.dir * between(Math.min(near, width), Math.min(far, width)), y + between(-14, 14), { count: 1, colors: tones, speed: [20, 90], pull: 160, sizes: [1, 3] });
    });
    await pass(opens + reach + 20);
    pass(holds, () => Math.random() < 0.75 && spray(...middleOf(foe), { count: 3, colors: tones, spread: 2.2, speed: [50, 190], sizes: [2, 4] }));
  }

  // Spikes bursting out of the ground from it to the other, each higher than the one before.
  async function bursts(name, actor, foe, tones) {
    const start = actor.x + actor.dir * actor.size[0] * 0.56;
    const steps = 6;
    const late = 42;
    for (let step = 0; step <= steps; step++) {
      const x = start + ((foe.x + actor.dir * 8 - start) * step) / steps;
      const [whole, stays] = [step === steps ? 1 : 0.3 + (step / steps) * 0.4, step === steps ? 1050 : 420];
      const dir = step % 2 ? -actor.dir : actor.dir;
      effect(step * late + stays, (_, passed) => {
        const age = passed - step * late;
        if (age > 0) standing(name, 0, x, ground + 5, { dir, rise: whole * (age < 80 ? easeOut(age / 80) : age > stays - 170 ? Math.max(0, (stays - age) / 170) : 1) });
      });
      pass(step * late + 1).then(() => {
        spray(x, ground, { count: step === steps ? 24 : 6, colors: tones, spread: 0.9, speed: [50, 190], pull: 420, sizes: [2, 4] });
        shake(step === steps ? 6 : 1.5);
      });
    }
    await pass(steps * late + 50);
  }

  // The blow of something slammed down, along the ground to the other.
  async function shockwave(actor, foe, tones) {
    const [from, to] = [actor.x + actor.dir * actor.size[0] * 0.5, foe.x];
    effect(260, (part) => {
      const front = from + (to - from) * part;
      for (let ring = 0; ring < 5; ring++) {
        const x = front - actor.dir * ring * 12;
        const high = (42 - ring * 7) * Math.min(1, part * 5);
        for (let row = 0; row < high; row++) square(ink, x + actor.dir * (Math.sqrt(1 - (row / high) ** 2) * 14 - 14), ground + 2 - row, 4, tones[Math.min(3, ring)]);
      }
      if (Math.random() < 0.7) spray(front, ground, { count: 2, colors: DUST, spread: 0.8, speed: [30, 120], pull: 200, sizes: [2, 4] });
    });
    await pass(260);
  }

  return {
    async bolt(actor, foe, tones) {
      const [x] = middleOf(foe);
      const way = (points, size, color, alpha = 1) => {
        ink.globalAlpha = alpha;
        points.slice(1).forEach((point, index) => line(ink, points[index], point, size, color));
        ink.globalAlpha = 1;
      };
      for (const [strong, ms, rest] of [[0.5, 70, 110], [0.6, 60, 120], [1, 330, 50]]) {
        const down = jagged([x + between(-70, 70), -4], [x + between(-8, 8), ground - foe.size[1] * 0.4], 15);
        const arms = [0.3, 0.5, 0.7, 0.82].slice(0, strong === 1 ? 4 : 2).map((place) => {
          const from = down[Math.floor(down.length * place)];
          return jagged(from, [from[0] + between(28, 84) * (Math.random() < 0.5 ? -1 : 1), from[1] + between(30, 78)], 8);
        });
        effect(ms, (part) => {
          const [wide, faint] = part > 0.55 ? [0.6, 0.55] : [1, 1];
          way(down, Math.round(15 * strong * wide), tones[2], 0.28 * faint);
          for (const arm of arms) way(arm, Math.max(1, Math.round(6 * strong * wide)), tones[2], 0.35 * faint);
          way(down, Math.max(2, Math.round(8 * strong * wide)), tones[1], faint);
          for (const arm of arms) way(arm, Math.max(1, Math.round(3 * strong * wide)), tones[1], faint);
          way(down, Math.max(1, Math.round(4 * strong * wide)), tones[0]);
          for (const arm of arms) way(arm, 1, tones[0], faint);
        });
        flash(tones[2], strong * 0.5, ms);
        if (strong === 1) spray(x, ground - 6, { count: 26, colors: tones, spread: 1.3, speed: [80, 220], pull: 420 });
        await pass(rest);
      }
    },
    // A dragon's breath of burning amber, an iron wolf's of forge fire.
    amber: (actor, foe, tones) => breathes('amber', actor, foe, tones),
    forge: (actor, foe, tones) => breathes('forge', actor, foe, tones),
    // Crystals off its back: up in a fan, then down at the other.
    async volley(actor, foe, tones) {
      const [x, y] = middleOf(actor);
      const flying = (index) => ({ from: [x + actor.dir * between(-50, 24), y - actor.size[1] * 0.3], to: aim(foe), arc: between(34, 96) - index });
      thrown(16, 380, 24, flying, (at, p) => {
        const [tail, tip] = [at(Math.max(0, p - 0.06)), at(p)];
        thing('shard', tip[0], tip[1], Math.atan2(tip[1] - tail[1], tip[0] - tail[0]));
        if (Math.random() < 0.25) spray(...tail, { count: 1, colors: tones, speed: [4, 20], pull: 30, life: [180, 340], sizes: [1, 2] });
      });
      await pass(400);
    },
    // Boulders in a high arc, turning over as they fly; the ground shakes under each.
    async boulders(actor, foe, tones) {
      const [x, y] = middleOf(actor);
      const flying = () => ({ from: [x + actor.dir * between(-20, 30), y - actor.size[1] * 0.2], to: aim(foe), arc: between(84, 132), turn: Math.random() < 0.5 ? -1 : 1 });
      thrown(6, 480, 95, flying, (at, p, { turn }) => thing('boulder', ...at(p), (Math.floor(p * 6) * turn * Math.PI) / 2));
      for (let landed = 0; landed < 6; landed++) {
        pass(480 + landed * 95).then(() => {
          shake(4);
          dust(foe, 5);
          spray(...aim(foe), { count: 7, colors: [tones[1], tones[2], tones[3]], speed: [50, 170], pull: 420, sizes: [2, 5] });
        });
      }
      await pass(490);
    },
    // Stars falling out of the sky.
    async stars(actor, foe, tones) {
      thrown(8, 380, 70, () => {
        const to = aim(foe);
        return { from: [to[0] - actor.dir * between(120, 200), -20], to, arc: 0, wide: between(4, 8) };
      }, (at, p, { wide }) => {
        const [cx, cy] = at(p);
        for (const [far, share, color] of [[0.42, 0.8, tones[3]], [0.3, 1, tones[2]], [0.14, 1.1, tones[1]]]) {
          const [tx, ty] = at(Math.max(0, p - far));
          for (let step = 0; step <= 26; step++) disc(ink, tx + ((cx - tx) * step) / 26, ty + ((cy - ty) * step) / 26, wide * share * (step / 26), color);
        }
        disc(ink, cx, cy, wide, tones[1]);
        disc(ink, cx, cy, wide * 0.6, tones[0]);
      });
      await pass(400);
    },
    // A wave as high as a tower rolls over the whole ground and breaks on the other.
    async wave(actor, foe, tones) {
      const { height, frames } = art.wave;
      // (Its first frames stand left of the drawing's middle, its foam at the end right of it.)
      const [from, to] = [actor.x + actor.dir * (actor.size[0] * 0.25 + 38), foe.x - actor.dir * 44];
      effect(980, (part, passed) => {
        const x = from + (to - from) * Math.min(1, passed / 500);
        standing('wave', Math.min(frames - 1, Math.floor(part * frames)), x, ground + 6, { dir: actor.dir, rise: Math.min(1, passed / 170) });
        if (passed < 480) spray(x, ground - height * 0.8, { count: 1, colors: [tones[0], tones[1]], angle: -Math.PI / 2 - actor.dir * 0.5, spread: 0.6, speed: [30, 110], sizes: [1, 3] });
      });
      await pass(500);
      spray(foe.x, ground - 30, { count: 50, colors: tones, spread: 1.3, speed: [80, 270], pull: 420, sizes: [2, 4] });
    },
    // Ice bursting out of the ground, nearer and nearer, higher and higher.
    frost: (actor, foe, tones) => bursts('ice', actor, foe, tones),
    // Ribbons that fly out and wind round the other.
    async wrap(actor, foe, tones) {
      const [toX, toY] = middleOf(foe);
      // A woven band: its dark hem, the red of it, and the white pattern down the middle.
      const band = (points) => {
        for (const [x, y] of points) square(ink, x, y, 10, tones[3]);
        for (const [x, y] of points) square(ink, x, y, 8, tones[2]);
        points.forEach(([x, y], index) => index % 9 < 4 && square(ink, x, y, 4, index % 18 < 9 ? tones[0] : tones[1]));
      };
      effect(300, (part, passed) => {
        const from = mouthOf(actor);
        band(
          Array.from({ length: Math.round(90 * Math.min(1, part * 1.6)) }, (_, step) => {
            const p = step / 90;
            return [from[0] + (toX - from[0]) * p, from[1] + (toY - from[1]) * p + Math.sin(p * 11 - passed / 60) * 14 * (1 - p * 0.6)];
          }),
        );
      });
      await pass(260);
      for (const under of [true, false]) {
        effect(
          1150,
          (part, passed) => {
            const tight = 1 - 0.28 * easeOut(Math.min(1, part * 2));
            const points = [];
            for (let step = 0; step < 330 * Math.min(1, part * 3); step++) {
              const p = step / 330;
              const turned = p * Math.PI * 7 + passed / 260;
              if (Math.sin(turned) > 0 !== under) points.push([foe.x + foe.push + Math.cos(turned) * foe.size[0] * 0.56 * tight, ground - 8 - p * foe.size[1] * 0.78 + Math.sin(turned) * 9]);
            }
            band(points);
          },
          under,
        );
      }
      await pass(260);
    },
    // A charge with the ground on fire behind it.
    async charge(actor, foe, tones) {
      const near = foe.x - actor.dir * (foe.size[0] * 0.38 + actor.size[0] * 0.56);
      const from = actor.x;
      dust(actor, 14);
      let burnt = 0;
      const run = pass(330, (part) => {
        actor.lift = Math.abs(Math.sin(part * Math.PI * 2)) * 7;
        while (burnt < part * 12) {
          const x = from + ((near - from) * burnt) / 12;
          const high = between(20, 40);
          effect(980 - burnt * 24, (age, passed) => {
            const tall = high * (age > 0.7 ? (1 - age) / 0.3 : Math.min(1, age * 8));
            flame(x, tall, passed, tones);
          });
          burnt += 1;
        }
      });
      await slide(actor, near, 330, easeIn);
      await run;
      pass(260).then(async () => {
        const back = slide(actor, actor.home, 340, easeOut);
        await pass(340, (part) => (actor.lift = Math.sin(part * Math.PI) * 26));
        await back;
      });
    },
    // Its gate slams shut before it, and the blow of it goes out along the ground.
    async gate(actor, foe, tones) {
      const { width, height } = art.gate;
      const [x, half] = [actor.x + actor.dir * actor.size[0] * 0.16, width / 2];
      effect(1080, (part, passed) => {
        const apart = Math.round(70 * (1 - easeIn(Math.min(1, passed / 170))));
        ink.globalAlpha = part > 0.72 ? (1 - part) / 0.28 : 1;
        for (const [left, side] of [[0, -1], [half, 1]]) ink.drawImage(art.gate.picture, left, 0, half, height, Math.round(x + (side < 0 ? -half : 0) + side * apart), ground + 8 - height, half, height);
        ink.globalAlpha = 1;
      });
      await pass(170);
      actor.shield = tones;
      flash(tones[1], 0.3);
      shake(7);
      spray(x, ground - height * 0.45, { count: 30, colors: tones, speed: [40, 190], pull: 200, sizes: [2, 4] });
      dust(actor, 18);
      await shockwave(actor, foe, tones);
    },
    // Malachite grows out of the ground before it, and on towards the other.
    async crystals(actor, foe, tones) {
      actor.shield = tones;
      flash(tones[2], 0.25);
      await bursts('crystal', actor, foe, tones);
    },
    // It sleeps on a pool of the deep: rings on the water, lights rising from it.
    async pool(actor, foe, tones) {
      const { height, frames } = art.pool;
      const [x, wide] = [middleOf(actor)[0], actor.size[0] * 0.5];
      effect(
        1250,
        (part, passed) => {
          ink.globalAlpha = Math.min(1, passed / 160, (1 - part) * 5);
          standing('pool', Math.floor(passed / 80) % frames, x, ground + height * 0.42);
          ink.globalAlpha = 1;
        },
        true,
      );
      effect(1150, (part, passed) => {
        for (let bubble = 0; bubble < 11; bubble++) {
          const p = (passed / 620 + bubble * 0.37) % 1;
          if (passed < 90 || (part > 0.7 && p < 0.2)) continue;
          const [bx, by, r] = [x + Math.sin(bubble * 2.4) * wide + Math.sin(passed / 130 + bubble) * 3, ground - 4 - p * actor.size[1] * 1.05, 2 + (bubble % 3)];
          disc(ink, bx, by, r + 1, tones[2]);
          disc(ink, bx, by, r - 1, tones[1]);
          square(ink, bx - r / 2, by - r / 2, 1, tones[0]);
        }
      });
      await pass(420);
    },
    // The fern flower opens over its back.
    async fern(actor, foe, tones) {
      const { height, frames } = art.fern;
      const [x] = middleOf(actor);
      const y = ground - actor.size[1] * 0.5;
      effect(
        1400,
        (part, passed) => {
          ink.globalAlpha = Math.min(1, (1 - part) * 5);
          // Once open, it glimmers over its last four frames.
          const cell = Math.floor(passed / 40);
          standing('fern', cell < frames ? cell : frames - 1 - (Math.floor(passed / 120) % 4), x, y);
          ink.globalAlpha = 1;
        },
        true,
      );
      pass(1000, () => Math.random() < 0.6 && spray(x + between(-66, 66), y - height * between(0.2, 0.9), { count: 1, colors: ['#fff6d8', '#ffc45c', '#f0702c'], speed: [8, 34], pull: 40, life: [600, 1300], sizes: [2, 3] }));
      await pass(460);
      flash(tones[1], 0.16);
    },
  };
}
