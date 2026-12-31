// Animates the Stajnia's mounts trotting, with PixelLab (pixellab.ai): each
// mount, drawn once from the side by Retro Diffusion (art/mounts.json: its
// start frame on a canvas with room for the legs), moves in the frames of
// a seamless trot (animate-with-text-v3). The riders are put on these frames
// afterwards (tools/ride-sheets.py). Run by the "Grafiki (szkice)" workflow
// (kind mounts-pixellab), which keeps the drafts on the art-drafts branch,
// each frame as a PNG of its own (-1, -2…):
//   node tools/animate-mounts.mjs --ids pony,horse --variants 2 --max-cost 1 [--dry-run]
// The Sklep Systemu's pets move the same way, from their own list (kind
// pets-animate: --config art/pets.json --group pets --out art/drafts/pets-animate),
// and the professions' work scenes with their backgrounds (kind scenes-animate:
// --config art/scenes.json --group scenes --out art/drafts/scenes-animate).
// The run stops before its animations could cost more than --max-cost
// dollars (one is a few generations of PixelLab, at most JOB_USD).

import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { randomInt } from 'node:crypto';
import { parseArgs } from 'node:util';

const API = 'https://api.pixellab.ai/v2';
const POLL_MS = 5000;
const POLL_LIMIT = 120;
const JOB_USD = 0.1;

const { values } = parseArgs({
  options: {
    config: { type: 'string', default: 'art/mounts.json' },
    group: { type: 'string', default: 'mounts' },
    out: { type: 'string', default: 'art/drafts/mounts-pixellab' },
    title: { type: 'string', default: 'Animacje wierzchowców (PixelLab)' },
    label: { type: 'string', default: 'Wierzchowiec' },
    ids: { type: 'string', default: 'all' },
    variants: { type: 'string', default: '1' },
    'max-cost': { type: 'string', default: '1' },
    'dry-run': { type: 'boolean', default: false },
  },
});

function fail(message) {
  console.log(`::error::${message}`);
  process.exit(1);
}

function summary(markdown) {
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${markdown}\n`);
}

const token = process.env.PIXELLAB_API_KEY;
if (!token) fail('Brak sekretu PIXELLAB_API_KEY. Dodaj klucz PixelLab w ustawieniach repozytorium.');

const config = JSON.parse(readFileSync(values.config, 'utf8'));
const animals = config[values.group] ?? {};
const ids = values.ids === 'all' ? Object.keys(animals) : values.ids.split(',').map((id) => id.trim()).filter(Boolean);
const unknown = ids.filter((id) => !animals[id]);
if (unknown.length) fail(`Brak w ${values.config} (${values.group}): ${unknown.join(', ')}.`);
const variants = Math.max(1, Math.min(4, Number(values.variants) || 1));
const maxCost = Number(values['max-cost']);
if (!(maxCost > 0)) fail('--max-cost musi być dodatnią kwotą w dolarach.');
const maxJobs = Math.floor(maxCost / JOB_USD);

const headers = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };

async function request(method, path, body) {
  const response = await fetch(`${API}${path}`, { method, headers, body: body && JSON.stringify(body) });
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    const error = new Error(`PixelLab odpowiedział ${response.status}: ${JSON.stringify(data ?? {}).slice(0, 400)}`);
    error.status = response.status;
    throw error;
  }
  return data;
}

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function animate(id, seed) {
  const mount = animals[id];
  const picture = (path) => ({ type: 'base64', base64: readFileSync(path).toString('base64'), format: 'png' });
  // A motion that comes back to its first picture (`loop`), or ends in one of its own
  // (`last`): the frames in between are drawn from the one to the other, so a loop
  // closes by itself.
  const ends = (mount.loop || mount.last) && { last_frame: picture(mount.last ?? mount.start) };
  // `model: 'minimax'`: PixMiniMax (4 to 40 frames, a multiple of four), which is told
  // the movement alone.
  const minimax = mount.model === 'minimax';
  const body = {
    first_frame: picture(mount.start),
    ...ends,
    ...(minimax ? { description: mount.action ?? config.action, view: 'side', direction: 'east' } : { action: mount.action ?? config.action }),
    frame_count: mount.frames ?? config.frames,
    seed,
    // A scene keeps its own background (noBackground: false in the config,
    // e.g. the professions' work scenes); a mount or a pet is cut out.
    no_background: mount.noBackground ?? config.noBackground ?? true,
  };
  let job;
  for (let attempt = 0; ; attempt++) {
    try {
      job = await request('POST', minimax ? '/animate-pixminimax' : '/animate-with-text-v3', body);
      break;
    } catch (error) {
      if (error.status !== 429 || attempt >= 20) throw error;
      await wait(30000);
    }
  }
  for (let attempt = 0; attempt < POLL_LIMIT; attempt++) {
    await wait(POLL_MS);
    const state = await request('GET', `/background-jobs/${job.background_job_id}`);
    if (state.status === 'failed') throw new Error(`animacja nie powiodła się: ${JSON.stringify(state.last_response ?? {}).slice(0, 300)}`);
    if (state.status === 'completed') return { state, body };
  }
  throw new Error(`animacja trwa zbyt długo (zadanie ${job.background_job_id})`);
}

const outDir = values.out;
mkdirSync(outDir, { recursive: true });
const stamp = new Date().toISOString().replace(/[-:]/g, '').slice(0, 13);
const lines = [];
const failed = [];
const jobs = ids.flatMap((id) => Array.from({ length: variants }, () => id)).slice(0, maxJobs);
const skipped = ids.length * variants - jobs.length;

if (values['dry-run']) {
  for (const id of jobs) lines.push(`| ${id} | do zrobienia (start: ${animals[id].start}) |`);
} else {
  const queue = [...jobs];
  async function worker() {
    while (queue.length) {
      const id = queue.shift();
      const seed = randomInt(1, 2 ** 31);
      try {
        const { state, body } = await animate(id, seed);
        const images = state.last_response?.images ?? [];
        images.forEach((image, index) => writeFileSync(`${outDir}/${id}-${stamp}-${seed}-${index + 1}.png`, Buffer.from(image.base64, 'base64')));
        const sent = { ...body, first_frame: animals[id].start, ...(body.last_frame && { last_frame: animals[id].last ?? animals[id].start }) };
        writeFileSync(`${outDir}/${id}-${stamp}-${seed}.json`, `${JSON.stringify({ id, payload: sent, usage: state.usage ?? null, frames: images.length }, null, 2)}\n`);
        const usage = state.usage ? `${state.usage.type === 'usd' ? `${Number(state.usage.usd).toFixed(3)} USD` : JSON.stringify(state.usage)}` : '';
        lines.push(`| ${id} | ${images.length} klatek ${usage} |`);
      } catch (error) {
        failed.push(id);
        lines.push(`| ${id} | błąd: ${error.message} |`);
      }
    }
  }
  await Promise.all([worker(), worker(), worker()]);
}

summary(
  [
    `## ${values.title}${values['dry-run'] ? ' (tylko sprawdzenie)' : ''}`,
    '',
    `| ${values.label} | Wynik |`,
    '| --- | --- |',
    ...lines,
    ...(skipped ? ['', `Pominięte, bo przekroczyłyby limit ${maxCost} USD: ${skipped}.`] : []),
  ].join('\n'),
);
console.log(lines.join('\n'));
if (failed.length) {
  console.log(`::error::Nie udało się: ${failed.join(', ')}.`);
  process.exitCode = 1;
}
