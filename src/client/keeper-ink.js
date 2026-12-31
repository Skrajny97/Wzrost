// How the Opiekunowie's fights are drawn: squares, discs and lines of the board's own
// pixels on its canvas (keeper-stage.js, keeper-powers.js).

export const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
export const between = (low, high) => low + Math.random() * (high - low);
export const easeIn = (p) => p * p;
export const easeOut = (p) => 1 - (1 - p) * (1 - p);

export function square(ink, x, y, size, color) {
  ink.fillStyle = color;
  ink.fillRect(Math.round(x - size / 2), Math.round(y - size / 2), size, size);
}

export function disc(ink, x, y, radius, color) {
  ink.fillStyle = color;
  const [cx, cy, r] = [Math.round(x), Math.round(y), Math.round(radius)];
  for (let row = -r; row <= r; row++) {
    const half = Math.round(Math.sqrt(r * r - row * row));
    ink.fillRect(cx - half, cy + row, 2 * half + 1, 1);
  }
}

export function line(ink, from, to, size, color) {
  const steps = Math.max(1, Math.round(Math.max(Math.abs(to[0] - from[0]), Math.abs(to[1] - from[1]))));
  for (let step = 0; step <= steps; step++) square(ink, from[0] + ((to[0] - from[0]) * step) / steps, from[1] + ((to[1] - from[1]) * step) / steps, size, color);
}

// A jagged way between two points, as lightning takes it.
export function jagged(from, to, swing) {
  const parts = Math.max(3, Math.round(Math.hypot(to[0] - from[0], to[1] - from[1]) / 16));
  return Array.from({ length: parts + 1 }, (_, index) => {
    const p = index / parts;
    const off = index === 0 || index === parts ? 0 : between(-swing, swing);
    return [from[0] + (to[0] - from[0]) * p + off, from[1] + (to[1] - from[1]) * p + off / 3];
  });
}
