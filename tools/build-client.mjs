// Joins the page's scripts into one file (3068 A; the author, 22.12.2026):
// src/client/app.js with the two hundred modules it brings, which a phone
// asked for one after another, in up to four waves, at every start.
//
//   node tools/build-client.mjs [commit]
//
// Run in GitHub only (.github/workflows/deploy.yml), in the job that walks
// through the introduction and in both deploys, so the page a new player's
// first steps are checked on is the very page that goes out. It changes only
// that checkout: it writes src/client/bundle.js and has index.html start it
// instead of app.js, with the commit in its address, as the stylesheet's.
// The modules stay as they are, for `npm run dev`, the tests and a page
// opened before the deploy; nothing in the repository starts the bundle.
//
// To go back: without the "Jeden plik ze skryptami" steps index.html starts
// app.js again. At once, without a deploy: the version before, in
// Cloudflare's panel (Workers & Pages, the Worker, Deployments, Rollback).

import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const BUNDLE = 'bundle.js';
const START = '<script type="module" src="/app.js"></script>';

/**
 * The page's scripts as one, and the modules in it (their paths on the page,
 * "/app.js" and the rest). Throws where the result is not whole.
 */
export async function joinScripts(client) {
  const { metafile, outputFiles } = await build({
    absWorkingDir: client,
    entryPoints: ['app.js'],
    bundle: true,
    format: 'esm',
    minify: true,
    // Nothing newer than what the modules are written in.
    target: 'es2022',
    charset: 'utf8',
    legalComments: 'none',
    // Only what is said here, nothing from tsconfig.json.
    tsconfigRaw: '{}',
    metafile: true,
    write: false,
    outfile: BUNDLE,
    logLevel: 'silent',
  });
  const [output] = Object.values(metafile.outputs);
  if (output.imports.length > 0) throw new Error(`The bundle still asks for ${output.imports.map(({ path }) => path).join(', ')}.`);
  return { code: outputFiles[0].text, modules: Object.keys(metafile.inputs).map((path) => `/${path}`).sort() };
}

/** The page starting the bundle of this commit. */
export function startsBundle(html, commit) {
  if (html.split(START).length !== 2) throw new Error('index.html does not start app.js as expected.');
  return html.replace(START, `<script type="module" src="/${BUNDLE}?v=${commit}"></script>`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = join(dirname(fileURLToPath(import.meta.url)), '..');
  const client = join(root, 'src/client');
  const commit = process.argv[2] ?? 'dev';
  const { code, modules } = await joinScripts(client);
  const page = join(client, 'index.html');
  const html = startsBundle(readFileSync(page, 'utf8'), commit);
  writeFileSync(join(client, BUNDLE), code);
  writeFileSync(page, html);
  // What the bundle stands for, for the list of files the iPhone app keeps.
  mkdirSync(join(root, 'build'), { recursive: true });
  writeFileSync(join(root, 'build/bundled-modules.json'), JSON.stringify(modules));
  console.log(`${BUNDLE}: ${modules.length} plików w jednym, ${(code.length / 1048576).toFixed(1)} MB, sha256 ${createHash('sha256').update(code).digest('hex')}`);
}
