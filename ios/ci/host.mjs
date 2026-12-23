// The Mac's side of the simulator's tests (.github/workflows/ios.yml): what a
// test inside the simulator cannot do itself. The tests (ios/InsightUITests/
// Host.swift) send it a word with its arguments over a plain local
// connection, ended by a zero byte, and get an answer.
//
//   confirm-email          the link from the mail of the newest account opened
//   seed                   an account with a character in the middle of the
//                          game, among others who talk; answers with its
//                          login and password (made up here, for this run)
//   network off|on         the way to the game's server cut, and back
//   push <hash> <title> | <text>   a notification, as Apple would bring it
//   record <name>, stop    a film of the screen (H.264)
//   shot <name>            a picture of the screen
//   health <name>          how soon the game answers, into this log
//   measure <name>         the memory of the app's processes now
//
// The game itself runs here too, in the harness of the project's own tests,
// so its database is asked in the same process (another one's writing locks
// the game out of it on a Mac). The way to it is a door of its own over https
// (8788), as the live game's, so the app loses the server for real: its
// connections break and new ones are refused. Never prints a login or a
// password: the job's log is public.
//
//   node ios/ci/host.mjs <simulator's id> <folder for films and pictures> <key> <certificate>

import { execFile, spawn } from 'node:child_process';
import { generateKeyPairSync, randomBytes } from 'node:crypto';
import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { connect, createServer } from 'node:net';
import { join } from 'node:path';
import { createServer as createSecureServer } from 'node:tls';
import { promisify } from 'node:util';
import { createTestHarness } from 'wrangler';

import { newcomer, seed } from './seed.mjs';

const run = promisify(execFile);
const [device, out, key, certificate] = process.argv.slice(2);
const DOOR = 8788;
const HOST = 8790;
const APP = 'com.insightrpg.app';
mkdirSync(out, { recursive: true });

// Marked, as the harness writes the game's mails here too.
const say = (text) => console.log(`» ${text}`);
const simctl = (...args) => run('xcrun', ['simctl', ...args], { timeout: 60000 });

// The iPhone app's switches are the game's own (wrangler.jsonc). The keys they
// wait for are made up here, and Apple's addresses lead nowhere, so the app
// shows what a player sees (the buttons of Apple and Google, the row of the
// notifications) and nothing leaves the machine.
const secret = generateKeyPairSync('ec', { namedCurve: 'P-256' }).privateKey.export({ type: 'pkcs8', format: 'pem' });
const nowhere = 'http://127.0.0.1:9';
const vars = { GOOGLE_CLIENT_ID: 'made-up', GOOGLE_CLIENT_SECRET: 'made-up', APPLE_TEAM_ID: 'made-up', APPLE_SERVICE_KEY_ID: 'made-up', APPLE_SERVICE_KEY_P8: secret, APNS_URL: nowhere, APPLE_URL: nowhere };
const game = createTestHarness({ workers: [{ configPath: './wrangler.jsonc', vars }] });
const { url: inside } = await game.listen();
await game.getWorker().applyD1Migrations('DB');
const { DB } = await game.getWorker().getEnv();
const sql = (...statements) => DB.batch(statements.map((statement) => DB.prepare(statement)));

// The door before the game's server.
const passing = new Set();
let door = null;
function openDoor() {
  if (door) return Promise.resolve();
  door = createSecureServer({ key: readFileSync(key), cert: readFileSync(certificate) }, (from) => {
    const to = connect(Number(inside.port), inside.hostname);
    for (const [one, other] of [[from, to], [to, from]]) {
      passing.add(one);
      one.on('error', () => other.destroy());
      one.on('close', () => {
        passing.delete(one);
        other.destroy();
      });
      one.pipe(other);
    }
  });
  door.on('tlsClientError', (error) => say(`Drzwi: ${error.code}`));
  return new Promise((resolve) => door.listen(DOOR, '127.0.0.1', resolve));
}
function closeDoor() {
  door?.close();
  door = null;
  for (const one of passing) one.destroy();
}

// The status bar of a phone at rest, or of one without a network.
const statusBar = (online) =>
  simctl('status_bar', device, 'override', '--time', '9:41', '--batteryState', 'discharging', '--batteryLevel', '100', '--dataNetwork', online ? 'wifi' : 'hide', '--wifiMode', online ? 'active' : 'failed', '--wifiBars', online ? '3' : '0', '--cellularMode', online ? 'active' : 'failed', '--cellularBars', online ? '4' : '0');

let film = null;
const words = {
  async 'confirm-email'() {
    await sql('UPDATE users SET email_confirmed_at = 1 WHERE id = (SELECT MAX(id) FROM users)');
  },
  async seed() {
    return JSON.stringify(await seed({ base: inside.origin, sql, login: `gracz${randomBytes(3).toString('hex')}`, password: randomBytes(9).toString('hex') }));
  },
  // A new character before the introduction; then the last one there again,
  // or past all of it (`null`).
  async newcomer() {
    return JSON.stringify(await newcomer({ base: inside.origin, sql, login: `nowy${randomBytes(3).toString('hex')}`, password: randomBytes(9).toString('hex') }));
  },
  async again(read) {
    await sql(`UPDATE characters SET tutorial = ${read === 'null' ? 'NULL' : "'[]'"}, time_points = 60, version = version + 1 WHERE id = (SELECT MAX(id) FROM characters)`);
  },
  // Who holds the Mac's memory: `top` counts also what is compressed or lent
  // to the graphics, which `ps` leaves out.
  async memory(name) {
    const [{ stdout: top }, { stdout: vm }, { stdout: ps }] = await Promise.all([run('top', ['-l', '1', '-o', 'mem', '-n', '14', '-stats', 'mem,command']), run('vm_stat'), run('ps', ['-axo', 'time=,comm='])]);
    // Processor time so far, in seconds, of those who draw the page.
    const used = {};
    for (const [, minutes, seconds, path] of ps.matchAll(/^\s*(\d+):([\d.]+)\s+(.*)$/gm)) {
      const process = ['WebKit.WebContent', 'WebKit.GPU', 'SimRenderServer', 'SimMetalHost', 'Insight.app/Insight'].find((one) => path.includes(one));
      if (process) used[process] = Math.round((used[process] ?? 0) + Number(minutes) * 60 + Number(seconds));
    }
    const pages = Object.fromEntries([...vm.matchAll(/^"?([^":]+)"?:\s+(\d+)\./gm)].map(([, key, count]) => [key, Math.round((Number(count) * 16384) / 1048576)]));
    const at = new Date().toISOString().slice(11, 19);
    appendFileSync(join(out, 'pamiec.jsonl'), `${JSON.stringify({ at, name, used, free: pages['Pages free'], wired: pages['Pages wired down'], compressor: pages['Pages occupied by compressor'], compressed: pages['Pages stored in compressor'], anonymous: pages['Anonymous pages'], file: pages['File-backed pages'], top: top.slice(top.indexOf('\nMEM')).trim().split('\n').slice(1).map((line) => line.trim().replace(/\s+/, ' ')) })}\n`);
  },
  async network(state) {
    if (state === 'off') closeDoor();
    else await openDoor();
    await statusBar(state !== 'off');
  },
  // How soon the game answers now, past the door.
  async health(name) {
    const start = Date.now();
    const status = await fetch(`${inside.origin}/api/health`, { signal: AbortSignal.timeout(20000) }).then((answer) => answer.status, (error) => error.cause?.code ?? error.name);
    say(`Gra (${name}): ${status} po ${Date.now() - start} ms`);
  },
  async push(rest) {
    const [, url, title, body] = /^(\S+) (.*?) \| (.*)$/.exec(rest);
    const file = join(process.env.RUNNER_TEMP ?? '/tmp', 'push.json');
    writeFileSync(file, JSON.stringify({ aps: { alert: { title, body }, sound: 'default' }, url }));
    await simctl('push', device, APP, file);
  },
  async record(name) {
    film = spawn('xcrun', ['simctl', 'io', device, 'recordVideo', '--codec=h264', '--force', join(out, `${name}.mp4`)], { stdio: ['ignore', 'ignore', 'pipe'] });
    // It says so once the first frame is in.
    await new Promise((resolve, reject) => {
      film.stderr.on('data', (data) => String(data).includes('Recording started') && resolve());
      film.on('exit', () => reject(new Error('the recording ended at once')));
      setTimeout(resolve, 15000);
    });
  },
  async stop() {
    if (!film) return;
    const ended = new Promise((resolve) => film.on('exit', resolve));
    film.kill('SIGINT');
    await ended;
    film = null;
  },
  async shot(name) {
    await simctl('io', device, 'screenshot', join(out, `${name}.png`));
  },
  async measure(name) {
    const { stdout } = await run('ps', ['-axo', 'rss=,%cpu=,comm=']);
    const found = {};
    for (const line of stdout.split('\n')) {
      const [, rss, cpu, path] = /^\s*(\d+)\s+([\d.,]+)\s+(.*)$/.exec(line) ?? [];
      const process = path && ['Insight.app/Insight', 'WebKit.WebContent', 'WebKit.GPU', 'WebKit.Networking'].find((one) => path.includes(one));
      if (process) found[process.replace('Insight.app/', 'app ').replace('WebKit.', '')] = { mb: Math.round(Number(rss) / 1024), cpu: Number(cpu.replace(',', '.')) };
    }
    // And what weighs on the Mac itself, the simulator's own processes too.
    const biggest = stdout
      .split('\n')
      .map((line) => /^\s*(\d+)\s+([\d.,]+)\s+(.*)$/.exec(line))
      .filter(Boolean)
      .map(([, rss, cpu, path]) => ({ name: path.split('/').at(-1).slice(0, 30), mb: Math.round(Number(rss) / 1024), cpu: Number(cpu.replace(',', '.')) }));
    const top = (by) => [...biggest].sort((a, b) => b[by] - a[by]).slice(0, 5).map((one) => `${one.name} ${one.mb} MB ${one.cpu}%`);
    const { stdout: swap } = await run('sysctl', ['-n', 'vm.swapusage']);
    appendFileSync(join(out, 'measures.jsonl'), `${JSON.stringify({ at: name, ...found, heavy: top('mb'), busy: top('cpu'), swap: /used = (\S+)/.exec(swap)?.[1] })}\n`);
  },
};

// A second that takes much longer: this process stood still, and the game
// behind the door with it.
let last = Date.now();
setInterval(() => {
  const gap = Date.now() - last;
  last = Date.now();
  if (gap > 4000) say(`Postój ${Math.round(gap / 1000)} s do ${new Date().toISOString().slice(11, 19)}`);
}, 1000);

await openDoor();
if (device !== 'none') statusBar(true).then(() => say('Pasek stanu ustawiony.'), (error) => say(`Pasek stanu: ${error.code ?? 'failed'}`));
createServer((client) => {
  let heard = '';
  client.on('error', () => {});
  client.on('data', async (data) => {
    heard += data;
    if (!heard.endsWith('\0')) return;
    const [word, ...rest] = heard.slice(0, -1).split(' ');
    try {
      client.end((await words[word](rest.join(' '))) ?? 'ok');
    } catch (error) {
      say(`${word}: ${error?.stderr ? 'polecenie symulatora nie wyszło' : String(error?.message).split('\n')[0].slice(0, 200)}`);
      client.end('failed');
    }
  });
}).listen(HOST, '127.0.0.1', () => say('Pomocnik testów gotowy.'));
