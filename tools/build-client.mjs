// Joins the page's files as they go out to the players (3068 A; the author,
// 22.12.2026): src/client/app.js with the two hundred and sixty modules it
// brings, which a phone asked for one after another, in up to four waves, at
// every start; the stylesheet without its notes; and the flight's worker.
//
//   APP_VERSION="0.8.71 (abc1234)" node tools/build-client.mjs
//
// Run in GitHub only (.github/workflows/deploy.yml), in the job that walks
// through the introduction and in both deploys, so the page a new player's
// first steps are checked on is the very page that goes out. It changes only
// that checkout: it writes the files into src/client/joined and has index.html
// start them instead of app.js and styles.css. Each has its content's hash in
// its name, so a phone keeps it for good (_headers) and asks for nothing at
// the next start, and a new version, under a new name, comes at once.
// start.js watches that they came. The modules stay as they are, for `npm run
// dev`, the tests and the iPhone app, which has its own copy of the code
// (ios-client.mjs); nothing in the repository starts the joined files.
//
// To go back: without the "Pliki strony w jednym" steps index.html starts
// app.js again. At once, without a deploy: the version before, in
// Cloudflare's panel (Workers & Pages, the Worker, Deployments, Rollback).

import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const FOLDER = 'joined';
const HTML = '<html lang="pl">';
const SCRIPT = '<script type="module" src="/app.js"></script>';
const STYLE = '<link rel="stylesheet" href="/styles.css">';
const WATCH = '<script async src="/start.js"></script>';
// The flight's drawing in a thread of its own (flight-stage.js), a script the
// page asks for by its address.
const WORKER = 'flight-worker.js';

const named = (name, end, text) => `/${FOLDER}/${name}-${createHash('sha256').update(text).digest('hex').slice(0, 16)}.${end}`;

/**
 * A script with everything it imports as one, and the modules in it (their
 * paths on the page, "/app.js" and the rest). Throws where the result is not
 * whole.
 */
export async function joinScripts(client, entry = 'app.js') {
  const { metafile, outputFiles } = await build({
    absWorkingDir: client,
    entryPoints: [entry],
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
    outfile: 'joined.js',
    logLevel: 'silent',
  });
  const [output] = Object.values(metafile.outputs);
  if (output.imports.length > 0) throw new Error(`The joined script still asks for ${output.imports.map(({ path }) => path).join(', ')}.`);
  return { code: outputFiles[0].text, modules: Object.keys(metafile.inputs).map((path) => `/${path}`).sort() };
}

/** The stylesheet without its notes and spaces, its rules as written. */
export async function joinStyles(client) {
  const { outputFiles } = await build({
    stdin: { contents: readFileSync(join(client, 'styles.css'), 'utf8'), loader: 'css' },
    minifyWhitespace: true,
    charset: 'utf8',
    legalComments: 'none',
    write: false,
    logLevel: 'silent',
  });
  return outputFiles[0].text;
}

const swap = (text, from, to, where) => {
  if (text.split(from).length !== 2) throw new Error(`${where} does not have ${from} once, as expected.`);
  return text.replace(from, () => to);
};

/**
 * The files the page goes out with: their texts by path, the page that starts
 * them, with the version it is of, and the modules they stand for.
 */
export async function joinedPage(client, version) {
  const [app, worker, style] = [await joinScripts(client), await joinScripts(client, WORKER), await joinStyles(client)];
  const files = new Map();
  const workerPath = named('flight-worker', 'js', worker.code);
  files.set(workerPath, worker.code);
  const code = swap(app.code, `"/${WORKER}"`, `"${workerPath}"`, 'The joined script');
  const [script, stylesheet] = [named('app', 'js', code), named('styles', 'css', style)];
  files.set(script, code);
  files.set(stylesheet, style);
  let html = readFileSync(join(client, 'index.html'), 'utf8');
  html = swap(html, HTML, `${HTML.slice(0, -1)} data-page-version="${version.replace(/[&"<>]/g, '')}">`, 'index.html');
  html = swap(html, STYLE, `${WATCH}\n  <link rel="stylesheet" href="${stylesheet}">`, 'index.html');
  html = swap(html, SCRIPT, `<script type="module" src="${script}"></script>`, 'index.html');
  return { html, files, script, stylesheet, modules: [...new Set([...app.modules, ...worker.modules])].sort() };
}

/** The same page starting app.js and styles.css again (ios-client.mjs). */
export const startsSources = (html) =>
  html
    .replace(/ data-page-version="[^"]*"/, '')
    .replace(`${WATCH}\n  `, '')
    .replace(new RegExp(`<link rel="stylesheet" href="/${FOLDER}/[^"]*">`), STYLE)
    .replace(new RegExp(`<script type="module" src="/${FOLDER}/[^"]*"></script>`), SCRIPT);

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = join(dirname(fileURLToPath(import.meta.url)), '..');
  const client = join(root, 'src/client');
  const { html, files, script, modules } = await joinedPage(client, process.env.APP_VERSION || 'dev');
  rmSync(join(client, FOLDER), { recursive: true, force: true });
  mkdirSync(join(client, FOLDER), { recursive: true });
  for (const [path, text] of files) writeFileSync(join(client, path), text);
  writeFileSync(join(client, 'index.html'), html);
  // What the joined files stand for, for the list of files the iPhone app keeps.
  mkdirSync(join(root, 'build'), { recursive: true });
  writeFileSync(join(root, 'build/bundled-modules.json'), JSON.stringify([...modules, '/styles.css']));
  writeFileSync(join(root, 'build/joined.txt'), [...files.keys()].join('\n'));
  console.log(`Strona z połączonych plików: ${script} zamiast ${modules.length}; ${[...files].map(([path, text]) => `${path.split('/').at(-1).split('-')[0]} ${(Buffer.byteLength(text) / 1048576).toFixed(1)} MB`).join(', ')}.`);
}
