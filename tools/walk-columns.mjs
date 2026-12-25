// Which columns of its pictures everybody on the way is drawn in: those who
// walk (walk.walker.drawn in data/animations.json, by their look; a companion
// from the Kwatery under companion-<look>) and the pets (pet.walk.drawn in
// data/cosmetics.json), [from, to] over all the pictures of the walk. A
// guild's five stands clear of each other by them (src/client/walk-line.js
// clearLine). A mount has its own (walk.mounts.<id>.drawn), and nobody riding
// reaches out of it.
//
//   node tools/walk-columns.mjs           says what differs from the pictures
//   node tools/walk-columns.mjs --write   writes it down
//
// Run it after a walk or a pet is drawn (test/clear-line.test.js asks for it).

import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { inflateSync } from 'node:zlib';
import { SPRITES } from '../src/client/art.js';

const at = (path) => new URL(`../${path}`, import.meta.url);

/**
 * The first and one past the last column with anything drawn in it, of each
 * picture in a row of them, each `width` wide.
 * @param {string} file in src/client, a PNG with a palette or of RGBA
 * @param {number} width
 * @returns {[number, number][]}
 */
export function drawnInEach(file, width) {
  const png = readFileSync(at(`src/client/${file}`));
  let head = { width: 0, height: 0, depth: 0, color: 0 };
  let clear = Buffer.alloc(0);
  const parts = [];
  for (let from = 8; from < png.length; ) {
    const size = png.readUInt32BE(from);
    const kind = png.toString('latin1', from + 4, from + 8);
    const body = png.subarray(from + 8, from + 8 + size);
    if (kind === 'IHDR') head = { width: body.readUInt32BE(0), height: body.readUInt32BE(4), depth: body[8], color: body[9] };
    else if (kind === 'tRNS') clear = body;
    else if (kind === 'IDAT') parts.push(body);
    from += size + 12;
  }
  const { depth, color } = head;
  if (!(color === 6 && depth === 8) && color !== 3) throw new Error(`${file}: ${depth} bits, colour ${color}`);
  const raw = inflateSync(Buffer.concat(parts));
  const stride = Math.ceil((head.width * (color === 6 ? 4 : 1) * depth) / 8);
  const back = color === 6 ? 4 : 1;
  const seen = new Uint8Array(head.width);
  let before = new Uint8Array(stride);
  for (let y = 0; y < head.height; y += 1) {
    const filter = raw[y * (stride + 1)];
    const row = new Uint8Array(raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1)));
    for (let x = 0; filter && x < stride; x += 1) {
      const a = x >= back ? row[x - back] : 0;
      const b = before[x];
      if (filter === 1) row[x] += a;
      else if (filter === 2) row[x] += b;
      else if (filter === 3) row[x] += (a + b) >> 1;
      else {
        const c = x >= back ? before[x - back] : 0;
        const [toA, toB, toC] = [Math.abs(b - c), Math.abs(a - c), Math.abs(a + b - 2 * c)];
        row[x] += toA <= toB && toA <= toC ? a : toB <= toC ? b : c;
      }
    }
    for (let x = 0; x < head.width; x += 1) {
      if (seen[x]) continue;
      const alpha = color === 6 ? row[x * 4 + 3] : (clear[(row[(x * depth) >> 3] >> (8 - depth - ((x * depth) % 8))) & ((1 << depth) - 1)] ?? 255);
      if (alpha) seen[x] = 1;
    }
    before = row;
  }
  return Array.from({ length: Math.round(head.width / width) }, (_, index) => {
    const picture = seen.subarray(index * width, (index + 1) * width);
    return [picture.indexOf(1), picture.lastIndexOf(1) + 1];
  });
}

/** The same of all the pictures together. @param {string} file @param {number} width @returns {[number, number]} */
export const drawnColumns = (file, width) => drawnInEach(file, width).reduce(([from, to], [first, last]) => [Math.min(from, first), Math.max(to, last)]);

/** The columns of everybody who walks, by their look. @returns {Record<string, [number, number]>} */
export const walkersDrawn = ({ size }) =>
  Object.fromEntries([
    ...SPRITES.walkers.ids.map((id) => [id, drawnColumns(`art/walkers/${id}.png`, size)]),
    ...SPRITES['companion-walkers'].ids.map((id) => [`companion-${id}`, drawnColumns(`art/companion-walkers/${id}.png`, size)]),
  ]);

const inLine = (columns) => `{ ${Object.entries(columns).map(([id, [from, to]]) => `"${id}": [${from}, ${to}]`).join(', ')} }`;

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const write = process.argv.includes('--write');
  let differ = 0;
  const animations = readFileSync(at('data/animations.json'), 'utf8');
  const { walk } = JSON.parse(animations);
  const line = /^( *"walker": \{ "size": \d+, "frames": \d+, "fps": \d+, "scale": [\d.]+)(?:, "drawn": \{[^}]*\})? \}/m;
  const drawn = walkersDrawn(walk.walker);
  for (const [id, columns] of Object.entries(drawn)) if (`${walk.walker.drawn?.[id]}` !== `${columns}`) differ += 1;
  differ += Object.keys(walk.walker.drawn ?? {}).filter((id) => !drawn[id]).length;
  if (write) writeFileSync(at('data/animations.json'), animations.replace(line, (_, start) => `${start}, "drawn": ${inLine(drawn)} }`));
  // (A pet's walk stands on one line or on several.)
  const cosmetics = readFileSync(at('data/cosmetics.json'), 'utf8').replace(/("walk": )(\{\s*"file": "art\/pets\/[^{}]*\})/g, (_, name, text) => {
    const { file, size, drawn: had } = JSON.parse(text);
    const columns = drawnColumns(file, size);
    if (`${had}` !== `${columns}`) differ += 1;
    const [, start, space, end] = /^([^]*?)(\s*)(\})$/.exec(text.replace(/,\s*"drawn": \[[^\]]*\]/, ''));
    return `${name}${start},${space.includes('\n') ? `${space}  ` : ' '}"drawn": [${columns.join(', ')}]${space}${end}`;
  });
  if (write) writeFileSync(at('data/cosmetics.json'), cosmetics);
  console.log(differ === 0 ? 'Kolumny w danych zgadzają się z grafikami.' : `${write ? 'Zapisane' : 'Różni się od grafik'}: ${differ}.${write ? '' : ' Popraw: node tools/walk-columns.mjs --write'}`);
  if (differ > 0 && !write) process.exitCode = 1;
}
