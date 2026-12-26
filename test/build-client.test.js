// The page's files joined at every deploy (tools/build-client.mjs, 3068 A):
// whole, asking for nothing more, each named with its content's hash, with
// the page starting them and start.js watching that they came; and the
// workflow, which walks the introduction on the very files that go out. The
// sources start app.js and styles.css, as before.

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { before, test } from 'node:test';
import vm from 'node:vm';
import { joinScripts, joinedPage, startsSources } from '../tools/build-client.mjs';

const CLIENT = fileURLToPath(new URL('../src/client', import.meta.url));
const VERSION = '1.2.3 (abc1234)';
const source = (file) => readFileSync(join(CLIENT, file), 'utf8');
let joined;
let page;
before(async () => {
  [joined, page] = [await joinScripts(CLIENT), await joinedPage(CLIENT, VERSION)];
});

test('every module the page starts with is in it, and it asks for no other', () => {
  const found = new Set();
  const walk = (file) => {
    if (found.has(file)) return;
    found.add(file);
    for (const [, from, alone] of source(file).matchAll(/^(?:import|export)\s[^'"]*?from\s*'(\.[^']+)'|^import\s*'(\.[^']+)'/gm)) walk(join(dirname(file), from ?? alone));
  };
  walk('/app.js');
  assert.ok(found.size > 200, `${found.size} modules`);
  assert.deepEqual(joined.modules, [...found].sort());
  assert.ok(!/\bimport\s*[("'{*]/.test(joined.code.replace(/"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|`(?:[^`\\]|\\.)*`/g, '""')), 'an import is left');
});

test('they are scripts a browser can read, with the Polish as written', () => {
  const folder = mkdtempSync(join(tmpdir(), 'insight-joined-'));
  try {
    for (const [path, text] of page.files) {
      if (!path.endsWith('.js')) continue;
      const file = join(folder, 'joined.mjs');
      writeFileSync(file, text);
      execFileSync(process.execPath, ['--check', file], { stdio: 'pipe' });
    }
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
  const code = page.files.get(page.script);
  assert.ok(code.includes('Zgłoś błąd') && code.includes('Nie, dziękuję'));
});

test('the same sources give the same files, whichever runner makes them', async () => {
  const again = await joinedPage(CLIENT, VERSION);
  assert.deepEqual([...again.files], [...page.files]);
  assert.equal(again.html, page.html);
});

test('each file is named with what is in it, and the worker is asked for by its new name', () => {
  assert.equal(page.files.size, 3);
  for (const [path, text] of page.files) assert.ok(path.includes(createHash('sha256').update(text).digest('hex').slice(0, 16)), path);
  const worker = [...page.files.keys()].find((path) => path.includes('flight-worker'));
  const code = page.files.get(page.script);
  assert.ok(code.includes(`"${worker}"`) && !code.includes('"/flight-worker.js"'));
  assert.match(source('_headers'), /^\/joined\/\*\n {2}Cache-Control: public, max-age=31536000, immutable$/m);
});

test('the stylesheet keeps every rule: only its notes and spaces go', () => {
  const style = page.files.get(page.stylesheet);
  const written = source('styles.css').replace(/\/\*[^]*?\*\//g, '');
  const count = (text, sign) => text.split(sign).length - 1;
  assert.ok(style.length < source('styles.css').length * 0.75);
  assert.equal(count(style, '{'), count(written, '{'));
  assert.equal(count(style, '@keyframes'), count(written, '@keyframes'));
  // Addresses stay as they are, as the stylesheet moves to another folder.
  assert.ok(!/url\((?!["']?(?:\/|data:|#))/.test(style), 'an address that depends on the folder');
});

test('the page starts them only in a deploy; in the repository it starts the sources', () => {
  const html = source('index.html');
  assert.match(html, /<script type="module" src="\/app\.js"><\/script>/);
  assert.ok(page.html.includes(`<script type="module" src="${page.script}"></script>`));
  assert.ok(page.html.includes(`<link rel="stylesheet" href="${page.stylesheet}">`));
  assert.ok(page.html.includes(`data-page-version="${VERSION}"`) && page.html.includes('src="/start.js"'));
  assert.ok(!page.html.includes('"/app.js"') && !page.html.includes('"/styles.css"'));
  // The iPhone app's own copy starts the sources again (ios-client.mjs).
  assert.equal(startsSources(page.html), html);
});

// start.js on a page whose files came or not, `tries` of loading again behind it.
function watched({ started, styled, tries = 0 }) {
  const kept = new Map(tries ? [['insight-again', String(tries)]] : []);
  const said = { reloads: 0, waits: [], button: { hidden: true, addEventListener() {} } };
  let loaded = null;
  vm.runInNewContext(source('start.js'), {
    addEventListener: (event, then) => event === 'load' && (loaded = then),
    document: {
      documentElement: { hasAttribute: (name) => name === 'data-started' && started },
      querySelector: (selector) => (selector === '#retry-button' ? said.button : { sheet: styled ? {} : null }),
    },
    location: { reload: () => (said.reloads += 1) },
    sessionStorage: { getItem: (key) => kept.get(key) ?? null, setItem: (key, value) => kept.set(key, value), removeItem: (key) => kept.delete(key) },
    setTimeout: (then, ms) => {
      said.waits.push(ms);
      then();
    },
  });
  loaded();
  return { ...said, tries: Number(kept.get('insight-again') ?? 0) };
}

test('a page whose files did not come loads again by itself, a few times, and then asks the player', () => {
  assert.deepEqual([watched({ started: true, styled: true, tries: 3 })].map(({ reloads, tries }) => [reloads, tries]), [[0, 0]]);
  for (const missing of [{ started: false, styled: true }, { started: true, styled: false }]) {
    const first = watched(missing);
    assert.deepEqual([first.reloads, first.tries, first.waits, first.button.hidden], [1, 1, [1000], true]);
    assert.deepEqual(watched({ ...missing, tries: 4 }).waits, [5000]);
    const last = watched({ ...missing, tries: 5 });
    assert.deepEqual([last.reloads, last.button.hidden], [0, false]);
  }
  // app.js says it runs, with that very word.
  assert.match(source('app.js'), /document\.documentElement\.dataset\.started = '';/);
});

test('the introduction is walked on the joined files, and both deploys take those very files', () => {
  const workflow = readFileSync(new URL('../.github/workflows/deploy.yml', import.meta.url), 'utf8');
  const jobs = workflow.split(/^ {2}(?=[a-z-]+:$)/m);
  const job = (name) => jobs.find((one) => one.startsWith(`${name}:`));
  const walked = job('first-steps');
  assert.ok(walked.indexOf('node tools/build-client.mjs') > 0);
  assert.ok(walked.indexOf('node tools/build-client.mjs') < walked.indexOf('node tools/first-steps.cjs'));
  for (const name of ['deploy', 'test-version']) {
    // Server 1's own Worker, deployed before the game's, has no page to serve (tools/servers.mjs).
    const [before, after] = job(name).split(/npx wrangler deploy(?! --config wrangler\.s1\.json)/);
    assert.ok(after !== undefined && before.includes('node tools/build-client.mjs') && before.includes('= "$WALKED"'), name);
  }
});
