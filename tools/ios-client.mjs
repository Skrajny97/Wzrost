// The page's code as the iPhone app has it: the browser's, without the
// modules that are off in the game. A dormant part of the page never shows,
// but the App Store does not want one in the package. Two uses:
// - ios-bundle.mjs puts it in the app as the app is built;
// - run at every deployment (.github/workflows/deploy.yml), it writes the
//   same into src/client/ios with a list of its own, from which the app
//   brings its copy up to date (ios/Insight/ClientUpdater.swift):
//     APP_VERSION="0.8.62 (abc1234)" node tools/ios-client.mjs [--env test]
//
// The browser's files stay as they are. What belongs to a module stands in
// them between two marks, each a comment on a line of its own:
//     // [Bractwa]        or  /* [Bractwa] */  or  <!-- [Bractwa] -->
//     …only with the module…
//     // [Bractwa: else]
//     // …what stands there without it, as a comment…
//     // [/Bractwa]
// A script nothing leads to any more goes by itself, so a module's own files
// need no marks. With the module on, all of it is there.

import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, posix } from 'node:path';
import { fileURLToPath } from 'node:url';

import { FOLDER as JOINED, startsSources } from './build-client.mjs';
import { MANIFEST, clientManifest } from './client-manifest.mjs';
import { epicSkinShown } from '../src/engine/cosmetics.js';
import { varsOf } from './legal-pages.mjs';

const CLIENT = join(dirname(fileURLToPath(import.meta.url)), '../src/client');
// Where on the game's address the app's code lies.
export const FOLDER = 'ios';

// The modules that can be off, by their marks, with their pictures and
// sounds (`media`), which the app's list does not name then.
export const MODULES = [
  {
    mark: 'Bractwa',
    on: (vars) => vars.BROTHERHOODS === 'on',
    media: /^\/(art\/(brotherhoods[^/]*\/|squares\/world-|residents\/(wiesna|twardosz|jarogniew|sobieslawa)\b)|audio\/narration\/(en\/)?(settlement-)?brotherhoods[-.])/,
  },
  {
    mark: 'Epickie skórki',
    on: (vars) => ['on', 'test'].includes(vars.EPIC_SKINS),
  },
  {
    // The subscription and the talks it opens (screens/insight-pass.js,
    // screens/insight-talks.js), sold on the game's page in a browser and in Google
    // Play. Apple lets an app have what is bought elsewhere only where the app
    // sells it too (3.1.3 b), so it says nothing of it, whatever the game has:
    // no setting of the game is INSIGHT_IOS.
    mark: 'Autorski Wgląd',
    on: (vars) => vars.INSIGHT_IOS === 'on',
  },
  {
    // The new board of the Obóz and the Warownia (camp-board.js).
    mark: 'Nowy Obóz',
    on: (vars) => vars.CAMP_BOARD === 'on',
    media: /^\/art\/camp-board\//,
  },
  {
    // The new board of the Osada (place-board.js, osada-board-plan.js).
    mark: 'Nowa Osada',
    on: (vars) => vars.OSADA_BOARD === 'on',
    media: /^\/art\/osada-board\//,
  },
  {
    // The new board of the guild's gród (place-board.js, guild-court-plan.js).
    mark: 'Nowy Gród',
    on: (vars) => vars.COURT_BOARD === 'on',
    media: /^\/art\/guild-court\//,
  },
  {
    // The styles both of them share.
    mark: 'Plansze miejsc',
    on: (vars) => vars.OSADA_BOARD === 'on' || vars.COURT_BOARD === 'on',
  },
  {
    // The Chata, a character's own house in the Obóz (screens/house.js).
    mark: 'Chata',
    on: (vars) => vars.HOUSE === 'on',
    media: /^\/art\/(house\/|icons\/house\.)/,
  },
  {
    // The creatures' trophies, which come with the Chata and with the Bractwa
    // module (trophiesOn in src/server/features.js).
    mark: 'Trofea',
    on: (vars) => vars.HOUSE === 'on' || vars.BROTHERHOODS === 'on',
  },
  {
    // The guild's Tablica in squares and notes (guild-notice-board.js).
    mark: 'Tablica gildii',
    on: (vars) => vars.NOTICE_TILES === 'on',
    media: /^\/art\/(guild-notice\/|squares\/guild-(trials|requests)\.)/,
  },
  {
    // The choice of the server (screens/servers.js), once every player has it.
    mark: 'Serwery',
    on: (vars) => vars.SERVERS === 'on',
  },
];
// The pictures of the epic skins go one by one: one may be in the game while
// another waits (EPIC_SKINS; src/engine/cosmetics.js epicSkinShown).
const LIVING = JSON.parse(readFileSync(new URL('../data/cosmetics.json', import.meta.url), 'utf8')).items.filter((item) => item.living);
const waitingLooks = (vars) => LIVING.filter((item) => !epicSkinShown(item, vars.EPIC_SKINS)).map(({ look }) => `/${look}-`);

/** `text` without what stands between the marks of `mark`. */
export function without(mark, text) {
  const kept = [];
  let part = null;
  for (const [at, line] of text.split('\n').entries()) {
    const [, word] = /^\s*(?:\/\/|\/\*|<!--) \[(\/?[^\]:]+(?:: else)?)\](?: (?:\*\/|-->))?$/.exec(line) ?? [];
    const wrong = (why) => new Error(`${why} [${mark}] w linii ${at + 1}.`);
    if (word === mark) {
      if (part) throw wrong('Zagnieżdżony znacznik');
      part = 'off';
    } else if (word === `${mark}: else`) {
      if (part !== 'off') throw wrong('„else” bez początku');
      part = 'else';
    } else if (word === `/${mark}`) {
      if (!part) throw wrong('Koniec bez początku');
      part = null;
    } else if (!part) kept.push(line);
    else if (part === 'else') {
      const [, space, code] = /^(\s*)\/\/ (.*)$/.exec(line) ?? [];
      if (code === undefined) throw wrong('Po „else” mają być same komentarze');
      kept.push(space + code);
    }
  }
  if (part) throw new Error(`Brak końca znacznika [/${mark}].`);
  return kept.join('\n');
}

// The page goes out with its scripts and styles joined (build-client.mjs,
// 3068 A), all the modules in them. The app reads them from the phone, one by
// one, as they stand in the repository.
const SCRIPT = /\.js$/;
const TEXT = /\.(js|css|html)$/;
// The scripts one names: its imports, and a worker's file.
export function namedBy(path, text) {
  const code = text.replace(/^\s*(\/\/|\/?\*).*$/gm, '');
  return [...code.matchAll(/(?:\bfrom|\bimport|\bimport\(|\bnew Worker\()\s*'([^']+\.js)'/g)].map(([, name]) => (name.startsWith('.') ? posix.join(posix.dirname(path), name) : name));
}

/**
 * The app's code: { manifest, files }, the list as the app reads it
 * (client-manifest.mjs) and the text of every script, style and page of it,
 * by its path; the other files of the list are the browser's own.
 */
export function iosClient(version, vars, client = CLIENT) {
  const off = MODULES.filter((module) => !module.on(vars));
  const manifest = clientManifest(client, version);
  const files = new Map();
  for (const path of Object.keys(manifest.code)) if (TEXT.test(path) && !path.startsWith(`/${JOINED}/`)) files.set(path, off.reduce((text, { mark }) => without(mark, text), readFileSync(join(client, path), 'utf8')));

  files.set('/index.html', startsSources(files.get('/index.html')));

  const led = new Set();
  const next = [...files.get('/index.html').matchAll(/<script[^>]* src="([^"?]+\.js)/g)].map(([, src]) => src);
  while (next.length > 0) {
    const path = next.pop();
    if (led.has(path)) continue;
    if (!files.has(path)) throw new Error(`Aplikacja na iPhone’a prosiłaby o ${path}, którego nie ma.`);
    led.add(path);
    next.push(...namedBy(path, files.get(path)));
  }
  for (const path of files.keys()) if (SCRIPT.test(path) && !led.has(path)) files.delete(path);

  const code = {};
  for (const [path, hash] of Object.entries(manifest.code)) {
    if (files.has(path)) code[path] = createHash('sha256').update(files.get(path)).digest('hex');
    else if (!TEXT.test(path)) code[path] = hash;
  }
  const waiting = waitingLooks(vars);
  const media = Object.fromEntries(Object.entries(manifest.media).filter(([path]) => !off.some((module) => module.media?.test(path)) && !waiting.some((look) => path.includes(look))));
  return { manifest: { ...manifest, code, media }, files };
}

/** Writes the app's code and its list into `folder`; answers its size. */
export function writeCode({ manifest, files }, folder, client = CLIENT) {
  let size = 0;
  for (const path of Object.keys(manifest.code)) {
    const data = files.has(path) ? Buffer.from(files.get(path)) : readFileSync(join(client, path));
    size += data.length;
    mkdirSync(dirname(join(folder, path)), { recursive: true });
    writeFileSync(join(folder, path), data);
  }
  writeFileSync(join(folder, MANIFEST), JSON.stringify(manifest));
  return size;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const vars = varsOf(process.argv[2] === '--env' ? process.argv[3] : null);
  const folder = join(CLIENT, FOLDER);
  rmSync(folder, { recursive: true, force: true });
  const client = iosClient(process.env.APP_VERSION || 'dev', vars);
  const size = writeCode(client, folder);
  const left = MODULES.filter((module) => !module.on(vars)).map(({ mark }) => mark);
  console.log(`Kod dla aplikacji na iPhone’a: ${client.manifest.version}, plików ${Object.keys(client.manifest.code).length}, ${(size / 1048576).toFixed(1)} MB${left.length ? `, bez: ${left.join(', ')}` : ''}.`);
}
