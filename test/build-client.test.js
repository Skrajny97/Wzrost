// The page's scripts joined into one file at every deploy
// (tools/build-client.mjs, 3068 A): whole, asking for nothing more, with the
// page starting it; and the workflow, which walks the introduction on the
// very file that goes out. The sources start app.js, as before.

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { before, test } from 'node:test';
import { joinScripts, startsBundle } from '../tools/build-client.mjs';

const CLIENT = fileURLToPath(new URL('../src/client', import.meta.url));
let joined;
before(async () => {
  joined = await joinScripts(CLIENT);
});

test('every module the page starts with is in it, and it asks for no other', () => {
  const found = new Set();
  const walk = (file) => {
    if (found.has(file)) return;
    found.add(file);
    const code = readFileSync(join(CLIENT, file), 'utf8');
    for (const [, from, alone] of code.matchAll(/^(?:import|export)\s[^'"]*?from\s*'(\.[^']+)'|^import\s*'(\.[^']+)'/gm)) walk(join(dirname(file), from ?? alone));
  };
  walk('/app.js');
  assert.ok(found.size > 200, `${found.size} modules`);
  assert.deepEqual(joined.modules, [...found].sort());
  assert.ok(!/\bimport\s*[("'{*]/.test(joined.code.replace(/"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|`(?:[^`\\]|\\.)*`/g, '""')), 'an import is left');
});

test('it is a script a browser can read, with the Polish as written', () => {
  const folder = mkdtempSync(join(tmpdir(), 'insight-bundle-'));
  try {
    const file = join(folder, 'bundle.mjs');
    writeFileSync(file, joined.code);
    execFileSync(process.execPath, ['--check', file], { stdio: 'pipe' });
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
  assert.ok(joined.code.includes('Zgłoś błąd') && joined.code.includes('Nie, dziękuję'));
});

test('the same sources give the same file, whichever runner makes it', async () => {
  assert.equal((await joinScripts(CLIENT)).code, joined.code);
});

test('the page starts it only in a deploy; in the repository it starts app.js', () => {
  const html = readFileSync(join(CLIENT, 'index.html'), 'utf8');
  assert.match(html, /<script type="module" src="\/app\.js"><\/script>/);
  const built = startsBundle(html, 'abc1234');
  assert.match(built, /<script type="module" src="\/bundle\.js\?v=abc1234"><\/script>/);
  assert.ok(!built.includes('/app.js"'));
  assert.throws(() => startsBundle(built, 'abc1234'), /does not start app\.js/);
});

test('the introduction is walked on the joined file, and both deploys take that very file', () => {
  const workflow = readFileSync(new URL('../.github/workflows/deploy.yml', import.meta.url), 'utf8');
  const [, walked, deployed] = workflow.split(/^ {2}(?=first-steps:|configuration:)/m);
  assert.ok(walked.indexOf('node tools/build-client.mjs') < walked.indexOf('node tools/first-steps.cjs'));
  assert.ok(walked.indexOf('node tools/build-client.mjs') > 0);
  const deploys = deployed.split('npx wrangler deploy').slice(0, 2);
  for (const steps of deploys) assert.ok(steps.includes('node tools/build-client.mjs') && steps.includes('= "$WALKED"'));
});
