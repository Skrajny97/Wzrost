// A screen that exists only in memory (Xvfb), read point by point: what a
// browser with a window really shows, put together by its graphics. A page's
// own screenshot is not that: WebKit 26.0 without a window often gave the
// same picture again of what the graphics alone move, so mounts that walked
// looked as if they stood (webkit-cost.mjs, 23.12.2026).

import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const NUMBER = ':77';

/** Starts one; `display` goes to the browser, `grab` reads a box of it (three numbers, red, green, blue, for each point). */
export async function virtualScreen(width = 900, height = 1000) {
  const folder = mkdtempSync(join(tmpdir(), 'screen-'));
  const server = spawn('Xvfb', [NUMBER, '-screen', '0', `${width}x${height}x24`, '-fbdir', folder, '-nolisten', 'tcp'], { stdio: 'ignore' });
  let gone = null;
  server.on('error', (error) => (gone = error));
  server.on('exit', () => (gone ??= new Error('Xvfb zakończył pracę')));
  // The screen's memory is a file: a head (its numbers in the XWD format), the
  // colours and the points, blue first.
  const memory = () => {
    const file = readFileSync(join(folder, 'Xvfb_screen0'));
    const head = (index) => file.readUInt32BE(index * 4);
    return { file, start: head(0) + head(19) * 12, line: head(12), bytes: head(11) / 8 };
  };
  for (let wait = 0; wait < 50; wait += 1) {
    await new Promise((resolve) => setTimeout(resolve, 100));
    if (gone) throw new Error(`nie ma ekranu: ${gone.message}`);
    try {
      if (memory().line > 0) break;
    } catch {
      // Not there yet.
    }
  }
  const grab = ({ x, y, width: wide, height: high }) => {
    const { file, start, line, bytes } = memory();
    const points = Buffer.alloc(wide * high * 3);
    let at = 0;
    for (let row = y; row < y + high; row += 1) {
      for (let column = x; column < x + wide; column += 1) {
        const from = start + row * line + column * bytes;
        points[at] = file[from + 2];
        points[at + 1] = file[from + 1];
        points[at + 2] = file[from];
        at += 3;
      }
    }
    return points;
  };
  return {
    display: NUMBER,
    grab,
    /** Where the page begins: the first point of a strip of pure magenta laid along its top. */
    corner() {
      const points = grab({ x: 0, y: 0, width, height });
      for (let at = 0; at < points.length; at += 3) {
        if (points[at] === 255 && points[at + 1] === 0 && points[at + 2] === 255) return { x: (at / 3) % width, y: Math.floor(at / 3 / width) };
      }
      return null;
    },
    close() {
      server.kill();
      rmSync(folder, { recursive: true, force: true });
    },
  };
}
