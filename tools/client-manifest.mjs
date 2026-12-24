// Writes src/client/client-manifest.json: the page's files with their
// SHA-256, for the iPhone app (ios/), which carries a copy of them. The app
// compares it with its own, fetches what changed and switches the whole set
// at once (ios/Insight/ClientFiles.swift). The first build in TestFlight reads
// this list; later ones read the one of ios-client.mjs, made from it without
// the modules that are off. Run before every deployment
// (.github/workflows/deploy.yml), after the last change to the files:
//   APP_VERSION="0.8.43 (abc1234)" node tools/client-manifest.mjs
//
// - version: the server's APP_VERSION, as /api/health says it;
// - minAppBuild: the oldest build of the app these files work with. Raise it
//   when the page starts to need something new from the app: older ones then
//   ask the player to update them in the App Store;
// - code: the scripts, styles, fonts and small pictures of the page's frame,
//   with whole hashes. The app needs all of them before it switches;
// - media: the pictures, sounds and films, which the app fetches one by one
//   as the page asks for them; 16 characters of the hash tell a changed one.

import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

export const MANIFEST = 'client-manifest.json';
export const MIN_APP_BUILD = 1;

const MEDIA = /^\/(art|audio|video)\//;
// Not the app's: the pages of their own (the legal ones open in the phone's
// browser), the service worker with its offline page, the browser's icons, and
// the app's own copy of the code (ios-client.mjs), which has its own list.
const BROWSER_ONLY = /^\/(ios\/.*|\.well-known\/.*|_headers|client-manifest\.json|sw\.js|en\.js|offline\..*|legal\.css|og\.png|badge-96\.png|icon-(maskable-)?512\.png|manifest.*\.webmanifest|(?!index\.)[^/]+\.html|fonts\/.*\.txt)$/;

function filesIn(folder) {
  return readdirSync(folder, { withFileTypes: true }).flatMap((entry) => (entry.isDirectory() ? filesIn(join(folder, entry.name)) : [join(folder, entry.name)]));
}

// `joined`: the scripts the page's one file holds already
// (tools/build-client.mjs), which the app need not carry as well.
export function clientManifest(folder, version, joined = []) {
  const inside = new Set(joined);
  const code = {};
  const media = {};
  for (const file of filesIn(folder).sort()) {
    const path = `/${relative(folder, file).split(sep).join('/')}`;
    if (BROWSER_ONLY.test(path) || inside.has(path)) continue;
    const hash = createHash('sha256').update(readFileSync(file)).digest('hex');
    if (MEDIA.test(path)) media[path] = hash.slice(0, 16);
    else code[path] = hash;
  }
  return { version, minAppBuild: MIN_APP_BUILD, code, media };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const folder = join(dirname(fileURLToPath(import.meta.url)), '../src/client');
  const list = join(folder, '../../build/bundled-modules.json');
  const joined = existsSync(list) ? JSON.parse(readFileSync(list, 'utf8')) : [];
  const manifest = clientManifest(folder, process.env.APP_VERSION || 'dev', joined);
  writeFileSync(join(folder, MANIFEST), JSON.stringify(manifest));
  console.log(`${MANIFEST}: ${manifest.version}, plików strony ${Object.keys(manifest.code).length}, grafik i dźwięków ${Object.keys(manifest.media).length}.`);
}
