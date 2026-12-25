// What of a picture of the game is drawn: the colours of a PNG of 8 bits a
// channel, RGBA or with a palette, a row at a time.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';

/** @param {string} file in src/client @returns {number[][][]} each pixel as red, green, blue and alpha */
export function coloursOf(file) {
  const png = readFileSync(new URL(`../../src/client/${file}`, import.meta.url));
  let at = 8;
  let head = null;
  let clear = null;
  let palette = null;
  const parts = [];
  while (at < png.length) {
    const size = png.readUInt32BE(at);
    const kind = png.toString('latin1', at + 4, at + 8);
    const body = png.subarray(at + 8, at + 8 + size);
    if (kind === 'IHDR') head = { width: body.readUInt32BE(0), height: body.readUInt32BE(4), depth: body[8], color: body[9] };
    if (kind === 'tRNS') clear = body;
    if (kind === 'PLTE') palette = body;
    if (kind === 'IDAT') parts.push(body);
    at += size + 12;
  }
  const { width, height, depth, color } = head;
  const channels = { 3: 1, 6: 4 }[color];
  assert.ok(channels && (depth === 8 || color === 3), `${file}: ${depth} bits, colour ${color}`);
  const raw = inflateSync(Buffer.concat(parts));
  const stride = Math.ceil((width * channels * depth) / 8);
  const bpp = Math.max(1, (channels * depth) / 8);
  // The colours of a palette once, shared by all their pixels.
  const colours = color === 3 && Array.from({ length: palette.length / 3 }, (_, one) => [...palette.subarray(one * 3, one * 3 + 3), clear?.[one] ?? 255]);
  const rows = [];
  let before = new Uint8Array(stride);
  for (let y = 0; y < height; y += 1) {
    const filter = raw[y * (stride + 1)];
    const row = Uint8Array.from(raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1)));
    for (let x = 0; filter > 0 && x < stride; x += 1) {
      const a = x >= bpp ? row[x - bpp] : 0;
      const b = before[x];
      const c = x >= bpp ? before[x - bpp] : 0;
      const p = a + b - c;
      const paeth = Math.abs(p - a) <= Math.abs(p - b) && Math.abs(p - a) <= Math.abs(p - c) ? a : Math.abs(p - b) <= Math.abs(p - c) ? b : c;
      row[x] += filter === 1 ? a : filter === 2 ? b : filter === 3 ? (a + b) >> 1 : paeth;
    }
    before = row;
    rows.push(Array.from({ length: width }, (_, x) => (colours ? colours[(row[Math.floor((x * depth) / 8)] >> (8 - depth - ((x * depth) % 8))) & ((1 << depth) - 1)] : [...row.subarray(x * 4, x * 4 + 4)])));
  }
  return rows;
}

/** @param {string} file in src/client @returns {number[][]} the alpha alone */
export const alphaOf = (file) => coloursOf(file).map((row) => row.map(([, , , alpha]) => alpha));
