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
// The way to the server is a door of its own (8788) before the game's (8787),
// so the app loses it for real: its connections break and new ones are
// refused. Never prints a login or a password: the job's log is public.
//
//   node ios/ci/host.mjs <simulator's id> <folder for films and pictures>

import { execFile, spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { appendFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { connect, createServer } from 'node:net';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

import { seed } from './seed.mjs';

const run = promisify(execFile);
const [device, out] = process.argv.slice(2);
const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const GAME = 8787;
const DOOR = 8788;
const HOST = 8790;
const APP = 'com.insightrpg.app';
mkdirSync(out, { recursive: true });

const simctl = (...args) => run('xcrun', ['simctl', ...args], { timeout: 60000 });
export const sql = (command) => run('npx', ['wrangler', 'd1', 'execute', 'DB', '--local', '--command', command], { cwd: ROOT, maxBuffer: 1 << 26 });

// The door before the game's server.
const passing = new Set();
let door = null;
function openDoor() {
  if (door) return Promise.resolve();
  door = createServer((from) => {
    const to = connect(GAME, '127.0.0.1');
    for (const [one, other] of [[from, to], [to, from]]) {
      passing.add(one);
      one.on('error', (error) => {
        console.log(`Drzwi: ${one === from ? 'aplikacja' : 'gra'} ${error.code}`);
        other.destroy();
      });
      one.on('close', () => {
        passing.delete(one);
        other.destroy();
      });
      one.pipe(other);
    }
  });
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
    return JSON.stringify(await seed({ base: `https://127.0.0.1:${GAME}`, sql, login: `gracz${randomBytes(3).toString('hex')}`, password: randomBytes(9).toString('hex') }));
  },
  async network(state) {
    if (state === 'off') closeDoor();
    else await openDoor();
    await statusBar(state !== 'off');
  },
  // How soon the game answers now, past the door and through it.
  async health(name) {
    const times = [];
    for (const port of [GAME, DOOR]) {
      const start = Date.now();
      const status = await fetch(`https://127.0.0.1:${port}/api/health`, { signal: AbortSignal.timeout(20000) }).then((answer) => answer.status, (error) => error.cause?.code ?? error.name);
      times.push(`${port}: ${status} po ${Date.now() - start} ms`);
    }
    console.log(`Gra (${name}): ${times.join(', ')}`);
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
    appendFileSync(join(out, 'measures.jsonl'), `${JSON.stringify({ at: name, ...found })}\n`);
  },
};

await openDoor();
if (device !== 'none') statusBar(true).then(() => console.log('Pasek stanu ustawiony.'), (error) => console.log(`Pasek stanu: ${error.code ?? 'failed'}`));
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
      // A command that failed names itself with all it was given: only what it
      // answered.
      const said = error?.stderr ? /(?:ERROR|error)[^\n]*/.exec(error.stderr)?.[0] ?? 'failed' : String(error?.message).split('\n')[0];
      console.log(`${word}: ${said}`);
      client.end('failed');
    }
  });
}).listen(HOST, '127.0.0.1', () => console.log('Pomocnik testów gotowy.'));
