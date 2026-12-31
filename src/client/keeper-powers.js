// What each kind of Opiekun does to the other in its own move (data/keeper.json,
// kinds[].move.fx), painted on the fight's board (keeper-stage.js). Each is told who sends
// it, at whom and in which tones, and resolves at the moment it lands.

import { between, disc, easeIn, easeOut, jagged, line, square } from './keeper-ink.js';

const HIT = ['#ffffff', '#ffe9b8', '#e8a55c', '#8a5a3a'];

export function keeperPowers({ ink, ground, effect, pass, slide, spray, dust, flash, shake, middleOf, mouthOf }) {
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
    async breath(actor, foe, tones) {
      const flight = 330;
      const blobs = [];
      let sent = 0;
      effect(1050, (part, passed) => {
        while (sent < passed / 7 && passed < 620) {
          const [toX, toY] = middleOf(foe);
          blobs.push({ from: mouthOf(actor), to: [toX + actor.dir * between(-34, 10), toY + between(-22, 30)], born: sent * 7, size: between(4, 8.5), arc: between(-4, 24), sway: between(-1, 1) });
          sent += 1;
        }
        const shown = blobs.map((blob) => ({ ...blob, p: (passed - blob.born) / flight })).filter((blob) => blob.p < 1);
        // All of their rims first, then the hearts, so they flow into one stream.
        for (const [more, color] of [[2, tones[3]], [0, tones[2]], [-2.5, tones[1]], [-5, tones[0]]]) {
          for (const { from, to, p, size, arc, sway } of shown) {
            const wide = (size + more) * (0.55 + p * 0.95);
            if (wide >= 1) disc(ink, from[0] + (to[0] - from[0]) * p, from[1] + (to[1] - from[1]) * p - Math.sin(p * Math.PI) * arc + Math.sin(passed / 60 + p * 9) * 3 * sway, wide, color);
          }
        }
      });
      await pass(flight + 40);
      pass(560, () => Math.random() < 0.75 && spray(...middleOf(foe), { count: 3, colors: tones, spread: 2.2, speed: [50, 190], sizes: [2, 4] }));
    },
    // Crystals off its back, one after another.
    async volley(actor, foe, tones) {
      const [x, y] = middleOf(actor);
      thrown(9, 330, 45, (index) => ({ from: [x + between(-46, 26), y - actor.size[1] * 0.3], to: aim(foe), arc: between(26, 62) }), (at, p) => {
        const [tail, tip] = [at(Math.max(0, p - 0.1)), at(p)];
        for (const [size, color] of [[11, tones[3]], [9, tones[2]], [6, tones[1]], [2, tones[0]]]) {
          for (let step = 0; step <= 14; step++) {
            const u = step / 14;
            square(ink, tail[0] + (tip[0] - tail[0]) * u, tail[1] + (tip[1] - tail[1]) * u, Math.max(1, Math.round(size * Math.sin(Math.PI * (0.12 + u * 0.8)))), color);
          }
        }
      });
      await pass(340);
    },
    // Boulders in a high arc.
    async boulders(actor, foe, tones) {
      const [x, y] = middleOf(actor);
      thrown(4, 480, 90, () => ({ from: [x + actor.dir * 20, y - 30], to: aim(foe), arc: between(80, 128), wide: between(12, 18) }), (at, p, { wide }) => {
        // A lump of three stones grown together, turning over as it flies.
        const [cx, cy] = at(p);
        const lumps = [0, 1, 2].map((lump) => [cx + Math.cos(p * 7 + lump * 2.1) * wide * 0.42, cy + Math.sin(p * 7 + lump * 2.1) * wide * 0.42, wide * (0.72 - lump * 0.08)]);
        for (const [x0, y0, size] of lumps) disc(ink, x0, y0, size + 2, tones[3]);
        for (const [x0, y0, size] of lumps) disc(ink, x0, y0, size, tones[2]);
        for (const [x0, y0, size] of lumps) disc(ink, x0 - size * 0.25, y0 - size * 0.35, size * 0.45, tones[1]);
        square(ink, lumps[0][0], lumps[0][1], 3, tones[0]);
      });
      await pass(490);
      dust(foe, 12);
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
    // A wave as high as a tower, over the whole ground.
    async wave(actor, foe, tones) {
      const [from, to] = [actor.x + actor.dir * 40, foe.x + actor.dir * 70];
      effect(820, (part, passed) => {
        const front = from + (to - from) * Math.min(1, part * 1.15);
        const high = 96 * Math.min(1, part * 4) * (part > 0.8 ? (1 - part) / 0.2 : 1);
        for (let back = 0; back < 128; back++) {
          const u = back / 128;
          const x = Math.round(front - actor.dir * back);
          const crest = Math.round(high * (u < 0.12 ? easeOut(u / 0.12) : (1 - (u - 0.12) / 0.88) ** 1.25) + Math.sin(x * 0.45 + passed / 45) * 2);
          if (crest < 2) continue;
          const foot = ground + 5;
          for (const [share, color] of [[1, tones[0]], [0.93, tones[1]], [0.8, tones[2]], [0.34, tones[3]]]) {
            const tall = Math.round(crest * share);
            ink.fillStyle = color;
            ink.fillRect(x, foot - tall, 1, tall);
          }
        }
        if (part < 0.8) spray(front, ground - high * 0.85, { count: 2, colors: [tones[0], tones[1]], angle: -Math.PI / 2 + actor.dir * 0.7, spread: 0.7, speed: [40, 150], sizes: [1, 3] });
      });
      await pass(520);
    },
    // Ice bursting out of the ground, nearer and nearer.
    async frost(actor, foe, tones) {
      const start = actor.x + actor.dir * actor.size[0] * 0.45;
      const steps = Math.max(4, Math.round(Math.abs(foe.x - start) / 17));
      const spike = (x, high, wide, lean, late, stays) =>
        effect(late + stays, (part, passed) => {
          const age = passed - late;
          if (age < 0) return;
          const tall = Math.round(high * (age < 90 ? easeOut(age / 90) : age > stays - 160 ? (stays - age) / 160 : 1));
          for (let row = 0; row < tall; row++) {
            const half = Math.max(1, Math.round(wide * (1 - row / tall)));
            const cx = Math.round(x + (lean * row) / high);
            ink.fillStyle = tones[3];
            ink.fillRect(cx - half - 1, ground + 3 - row, 2 * half + 2, 1);
            ink.fillStyle = tones[2];
            ink.fillRect(cx - half, ground + 3 - row, 2 * half, 1);
            ink.fillStyle = tones[1];
            ink.fillRect(cx - half, ground + 3 - row, half, 1);
            ink.fillStyle = tones[0];
            ink.fillRect(cx - half, ground + 3 - row, 1, 1);
          }
        });
      for (let step = 0; step < steps; step++) {
        const x = start + ((foe.x - start) * step) / steps;
        spike(x, 16 + (step / steps) * 22 + between(-3, 6), 5 + (step / steps) * 3, between(-5, 9) * actor.dir, step * 24, 620);
        pass(Math.max(1, step * 24)).then(() => spray(x, ground, { count: 3, colors: tones, spread: 0.9, speed: [40, 130] }));
      }
      for (let one = 0; one < 7; one++) spike(foe.x + (one - 3) * foe.size[0] * 0.13, between(34, 62), between(7, 10), (one - 3) * 5, steps * 24 + Math.abs(one - 3) * 22, 1250);
      await pass(steps * 24 + 60);
    },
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
    // It shuts itself in, and the blow of it goes out along the ground.
    async dome(actor, foe, tones) {
      actor.shield = tones;
      flash(tones[2], 0.3);
      shake(5);
      const [from, to] = [actor.x + actor.dir * actor.size[0] * 0.5, foe.x];
      effect(330, (part) => {
        const front = from + (to - from) * part;
        for (let ring = 0; ring < 4; ring++) {
          const x = front - actor.dir * ring * 13;
          const high = (34 - ring * 7) * Math.min(1, part * 5);
          for (let row = 0; row < high; row++) square(ink, x + actor.dir * (Math.sqrt(1 - (row / high) ** 2) * 12 - 12), ground + 2 - row, 3, tones[Math.min(3, ring)]);
        }
        dust(foe, 1);
      });
      await pass(330);
    },
    // Petals and light rising round it.
    async bloom(actor, foe, tones) {
      const [x] = middleOf(actor);
      const wide = actor.size[0] * 0.46;
      effect(
        900,
        (part) => {
          ink.globalCompositeOperation = 'lighter';
          ink.globalAlpha = 0.09 * Math.sin(part * Math.PI);
          ink.fillStyle = tones[2];
          for (let ring = 0; ring < 4; ring++) ink.fillRect(Math.round(x - wide + ring * 9), 0, Math.round(2 * (wide - ring * 9)), ground + 4 - ring);
          ink.globalAlpha = 1;
          ink.globalCompositeOperation = 'source-over';
        },
        true,
      );
      for (const under of [true, false]) {
        effect(
          1000,
          (part, passed) => {
            for (let petal = 0; petal < 26; petal++) {
              const p = part * 1.25 - (petal % 13) * 0.02;
              if (p <= 0 || p >= 1) continue;
              const turned = petal * 2.4 + passed / 190;
              if (Math.sin(turned) > 0 === under) continue;
              disc(ink, x + Math.cos(turned) * wide * (1.05 - p * 0.35), ground - p * actor.size[1] * 1.15 + Math.sin(turned) * 8, 2.4 * (1 - p * 0.5), tones[petal % 3]);
            }
          },
          under,
        );
      }
      await pass(420);
    },
  };
}
