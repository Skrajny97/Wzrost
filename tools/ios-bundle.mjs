// Gathers what the iPhone app is built with (ios/): the page's code, without
// the modules that are off (ios-client.mjs), and the art and sounds of a
// player's first days, about a tenth of all. The rest
// the app fetches when the page first asks for it, and keeps
// (ios/Insight/ClientFiles.swift). Run before xcodebuild:
//   APP_VERSION="0.8.43 (abc1234)" node tools/ios-bundle.mjs [folder, ios/build/web]

import { cpSync, mkdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { iosClient, writeCode } from './ios-client.mjs';
import { varsOf } from './legal-pages.mjs';

const CLIENT = join(dirname(fileURLToPath(import.meta.url)), '../src/client');

// What a player meets on the main screens; not the evolutions, the
// companions, the winter's looks and what else comes later or for a while.
const CARRIED = [
  // The login, the choice of the class, the narrator.
  /^\/art\/portraits\/(warrior|archer|mage|cleric|shadow)-(fe)?male(-[a-z]+)?\.png$/,
  /^\/art\/walkers\/(warrior|archer|mage|cleric|shadow)-(fe)?male(-[a-z]+)?\.png$/,
  /^\/art\/(classes|narrator|nav|icons|resources|professions|squares|lands|places)\//,
  // The explorations and their fights, the bag, the camp and the Osada.
  /^\/art\/(areas|boards|monsters|items|potions|herbs|board|board-tall|camp|settlement|settlement-board)\//,
];

// The first music, and the sounds the page asks for at its first touch
// (src/client/sound.js): the blows and the named effects.
const sounds = JSON.parse(readFileSync(join(CLIENT, '../../data/sounds.json'), 'utf8'));
const HEARD = new Set(['/audio/music/background-v1.mp3', ...[sounds.sounds, sounds.effects].flatMap(Object.values).flatMap((sound) => sound.files.map((file) => `/${file}`))]);

export const mediaOf = (media) => Object.keys(media).filter((path) => HEARD.has(path) || CARRIED.some((pattern) => pattern.test(path)));

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const out = process.argv[2] ?? join(CLIENT, '../../ios/build/web');
  rmSync(out, { recursive: true, force: true });
  const client = iosClient(process.env.APP_VERSION || 'dev', varsOf());
  const sizes = { code: writeCode(client, out), media: 0 };
  for (const path of mediaOf(client.manifest.media)) {
    const from = join(CLIENT, path);
    sizes.media += statSync(from).size;
    mkdirSync(dirname(join(out, path)), { recursive: true });
    cpSync(from, join(out, path));
  }
  const mb = (bytes) => `${(bytes / 1048576).toFixed(1)} MB`;
  console.log(`Pliki strony w aplikacji: kod ${mb(sizes.code)}, grafiki i dźwięki ${mb(sizes.media)}.`);
}
