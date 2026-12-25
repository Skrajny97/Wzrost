// What the browser started by a tool takes from the computer
// (webkit-cost.mjs, iphone-glade.mjs): the processor time of its threads and
// its memory, read from /proc. A Mac has none, so there both are nothing.

import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync } from 'node:fs';

const TICKS = Number(execFileSync('getconf', ['CLK_TCK']));
const stat = (path) => {
  const text = readFileSync(path, 'utf8');
  const rest = text.slice(text.lastIndexOf(')') + 2).split(' ');
  return { parent: Number(rest[1]), name: text.slice(text.indexOf('(') + 1, text.lastIndexOf(')')), ms: ((Number(rest[11]) + Number(rest[12])) * 1000) / TICKS };
};
const numbers = (path) => readdirSync(path).filter((name) => /^\d+$/.test(name));
// A Chromium's processes all have its name, and say what they are for among
// the words they were started with.
const forPages = (pid, name) => /WebProc|WebKitWeb|WPEWebProcess|renderer/i.test(name) || readFileSync(`/proc/${pid}/cmdline`, 'utf8').includes('--type=renderer');
// The browser's own processes, by their number, with their name.
function processes() {
  const all = new Map();
  if (!existsSync('/proc/self/stat')) return all;
  for (const pid of numbers('/proc')) {
    try {
      all.set(Number(pid), stat(`/proc/${pid}/stat`));
    } catch {
      // Gone meanwhile.
    }
  }
  const under = (pid) => {
    for (let at = all.get(pid); at; at = all.get(at.parent)) if (at.parent === process.pid) return true;
    return false;
  };
  return new Map([...all].filter(([pid, { name }]) => under(pid) || /webkit|minibrowser|wpe/i.test(name)).map(([pid, { name }]) => [pid, name]));
}
// The time (ms) every thread of the browser's processes has used, by its
// number, with its name; the first thread of a web process, where the page's
// scripts, styles, layout and the lists of what to draw are worked out, is
// "page".
function threads() {
  const found = new Map();
  for (const [pid, own] of processes()) {
    try {
      const pages = forPages(pid, own);
      for (const thread of numbers(`/proc/${pid}/task`)) {
        const { name, ms } = stat(`/proc/${pid}/task/${thread}/stat`);
        const first = Number(thread) === pid;
        found.set(Number(thread), { ms, name: first && pages ? 'page' : first ? `(${own})` : name.replace(/[-:]?\d+$/, '') });
      }
    } catch {
      // Gone meanwhile.
    }
  }
  return found;
}
/**
 * The time a second of the game takes: { page, other, by: each thread's name }.
 * @param {{ waitForTimeout: (ms: number) => Promise<void> }} page
 * @param {number} seconds
 */
export async function cpu(page, seconds) {
  const before = threads();
  const started = performance.now();
  await page.waitForTimeout(seconds * 1000);
  const took = (performance.now() - started) / 1000;
  const by = {};
  for (const [thread, now] of threads()) {
    const used = (now.ms - (before.get(thread)?.ms ?? 0)) / took;
    if (used >= 1) by[now.name] = (by[now.name] ?? 0) + used;
  }
  const all = Object.values(by).reduce((sum, ms) => sum + ms, 0);
  return { page: by.page ?? 0, other: all - (by.page ?? 0), by };
}

/** The memory of the browser's processes in MB, what several share counted once. */
export function memory() {
  let sum = 0;
  for (const pid of processes().keys()) {
    try {
      sum += Number(/^Pss:\s+(\d+)/m.exec(readFileSync(`/proc/${pid}/smaps_rollup`, 'utf8'))?.[1] ?? 0);
    } catch {
      // Gone meanwhile, or not ours to read.
    }
  }
  return sum / 1024;
}
