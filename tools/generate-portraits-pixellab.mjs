// Draws portrait drafts with PixelLab's Pro image generation
// (generate-image-v2; pixellab.ai), PixelLab being the main tool for the
// game's art (DECISIONS.md, "Druga ewolucja: portrety z PixelLab" and
// "Druga ewolucja: odpowiedzi autora na trzecią rundę portretów"), and since
// 3.11.2026 of every picture, backgrounds too ("wszystko w PixelLab"). Each
// prompt of a kind in art/prompts.json is drawn at the kind's size, on a
// transparent background unless the kind keeps its own (removeBackground:
// false: the places' circles, the lands), in the style of the kind's style image
// (pixellab.style: an approved picture, for its pixel size, outline, shading
// and detail, not its colours; pixellab.styles[id] for one prompt of its
// own, e.g. a broad creature that fills its frame; null for none, e.g. a
// rider drawn from its portrait alone), with up to four
// references of its own
// (pixellab.references[id]): a path, used as the other half of a
// man-and-woman pair so both wear the same (or as pixellab.usage says), or
// {path, usage} with its own words, e.g. the approved portrait for the look
// and the grey mannequin of the walk for the pose (kind walk-starts, the start
// frames of the walks). One call gives four versions of a picture of 86 to
// 170 px, but 25 of 48 × 48 and 64 of 32 × 32, so a small one is drawn by Pro
// Flash, one picture a call ({prompt, tool: 'flash'}), or after examples padded
// to 96 × 96 ({prompt, tool: 'style', styles}): never more than four versions
// of one thing at a time (the author, 15.11.2026). A prompt
// {tool: 'inpaint', input, mask, prompt} redraws only the white of its mask
// in its input picture instead (inpaint-v3), e.g. the Warownia's board (kind
// fortress-board); {tool: 'resize', input, width, height, prompt} brings a
// finished picture to another size as pixel art (/resize). Run by the
// "Grafiki (szkice)" workflow (kinds evolutions-pixellab and
// walk-starts-pixellab), which keeps the drafts on the art-drafts branch:
//   node tools/generate-portraits-pixellab.mjs --kind evolutions --ids a,b [--calls 1] [--max-cost 1] [--dry-run]
// The balance is read first, and the run stops before its calls could cost
// more than --max-cost dollars (one call at most CALL_USD).

import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { randomInt } from 'node:crypto';
import { parseArgs } from 'node:util';

const API = 'https://api.pixellab.ai/v2';
const POLL_MS = 6000;
const POLL_LIMIT = 100;
// A Pro image call of four small versions, with room.
const CALL_USD = 0.1;

const { values } = parseArgs({
  options: {
    kind: { type: 'string', default: 'evolutions' },
    ids: { type: 'string', default: '' },
    calls: { type: 'string', default: '1' },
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

const kind = JSON.parse(readFileSync('art/prompts.json', 'utf8'))[values.kind];
if (!kind?.prompts) fail(`Nie ma rodzaju „${values.kind}” w art/prompts.json.`);
const settings = kind.pixellab ?? {};
const ids = values.ids.split(',').map((id) => id.trim()).filter(Boolean);
if (!ids.length) fail('Podaj --ids.');
const unknown = ids.filter((id) => !kind.prompts[id]);
if (unknown.length) fail(`Brak opisów w art/prompts.json (${values.kind}): ${unknown.join(', ')}.`);
const calls = Math.max(1, Math.min(4, Number(values.calls) || 1));
const maxCost = Number(values['max-cost']);
if (!(maxCost > 0)) fail('--max-cost musi być dodatnią kwotą w dolarach.');
const maxCalls = Math.floor(maxCost / CALL_USD);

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
const describeBalance = (balance) =>
  [
    balance?.credits && `${Number(balance.credits.usd ?? 0).toFixed(2)} USD`,
    balance?.subscription && `${balance.subscription.generations}/${balance.subscription.total} generacji (${balance.subscription.plan ?? 'plan'})`,
  ]
    .filter(Boolean)
    .join(', ') || 'nieznane';

const width = kind.width;
const height = kind.height;
const png = (path) => ({ type: 'base64', base64: readFileSync(path).toString('base64'), format: 'png' });
// A reference goes with its own size (PixelLab refuses one that is not the
// size given): a PNG keeps it in its header, after the signature.
const sizeOf = (path) => {
  const bytes = readFileSync(path);
  return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
};
const reference = (path) => ({ image: png(path), size: sizeOf(path) });
const promptOf = (id) => (typeof kind.prompts[id] === 'string' ? kind.prompts[id] : kind.prompts[id].prompt);
// The style image of a prompt: its own (styles[id]), none when that is null,
// else the kind's.
const styleOf = (id) => (settings.styles && id in settings.styles ? settings.styles[id] : settings.style) ?? null;

// An inpainting prompt ({tool: 'inpaint', input, mask, prompt}) redraws only
// the white of its mask in its input picture and keeps the rest (inpaint-v3,
// both at most 512 × 512 and of one size), e.g. the stone walls of the
// Warownia's board in place of the camp's palisade.
function inpainting(entry, seed) {
  const size = sizeOf(entry.input);
  const mask = sizeOf(entry.mask);
  if (size.width !== mask.width || size.height !== mask.height) throw new Error(`maska ${entry.mask} ma inny rozmiar niż ${entry.input}`);
  return {
    description: entry.prompt,
    inpainting_image: { image: png(entry.input), size },
    mask_image: { image: png(entry.mask), size },
    seed,
    // A building completed past the edges of its old frame comes on a
    // transparent background (`transparent`), a board's piece on its own.
    no_background: entry.transparent ?? false,
    crop_to_mask: true,
  };
}

// One call: sent, then polled until PixelLab has drawn its four versions. A
// full queue of jobs (429) waits and tries again.
async function draw(id, seed) {
  const refs = settings.references?.[id] ?? [];
  const style = styleOf(id);
  const entry = kind.prompts[id];
  const tool = (typeof entry === 'object' && entry.tool) || settings.tool;
  const inpaint = tool === 'inpaint';
  const size = { width: entry?.width ?? width, height: entry?.height ?? height };
  // At most four versions of one thing at a time (the author, 15.11.2026):
  // a Pro call gives 25 of 48 × 48, so a small picture goes either to Pro
  // Flash, one native picture a call (`flash`, called up to four times), or
  // to generate-with-style-v2 (`style`), whose canvas is that of its style
  // images: a sprite padded to 96 × 96 gives four versions at the sprite's
  // own scale (entry.styles: up to four such pictures, else the style image).
  if (tool === 'flash') {
    const body = {
      description: promptOf(id),
      image_size: size,
      seed,
      no_background: entry?.transparent ?? kind.removeBackground !== false,
      ...(style && {
        style_image: reference(style),
        style_options: { color_palette: false, outline: true, detail: true, shading: true },
      }),
    };
    return poll(await submit('/create-image-pro-flash', body), refs, '/create-image-pro-flash');
  }
  if (tool === 'style') {
    const body = {
      description: promptOf(id),
      style_images: (entry.styles ?? [style]).slice(0, 4).map((path) => ({ image: png(path), ...sizeOf(path) })),
      ...(entry.styleDescription && { style_description: entry.styleDescription }),
      seed,
      no_background: entry?.transparent ?? kind.removeBackground !== false,
    };
    return poll(await submit('/generate-with-style-v2', body), entry.styles ?? [], '/generate-with-style-v2');
  }
  // A finished picture made smaller (or larger) as pixel art by PixelLab
  // itself ({tool: 'resize', input, width, height, prompt}), e.g. a rider
  // composed at its walk's size brought to the rider's: no rows or columns are
  // dropped. `palette`: a picture whose colours alone are used; `init`, with
  // `strength`: a picture of the new size to start from. It answers at once.
  if (tool === 'resize') {
    const result = await submit('/resize', {
      description: entry.prompt,
      reference_image: png(entry.input),
      reference_image_size: sizeOf(entry.input),
      target_size: size,
      view: 'side',
      direction: 'east',
      no_background: true,
      ...(entry.palette && { color_image: png(entry.palette) }),
      ...(entry.init && { init_image: png(entry.init), init_image_strength: entry.strength ?? 150 }),
      seed,
    });
    return { state: { last_response: { image: result.image }, usage: result.usage ?? null }, refs, path: '/resize' };
  }
  const path = inpaint ? '/inpaint-v3' : '/generate-image-v2';
  const body = inpaint ? inpainting(entry, seed) : {
    description: promptOf(id),
    // A prompt may have its own size ({prompt, width, height}), e.g. the
    // pieces of the Warownia's walls beside the board's inpaintings.
    image_size: size,
    seed,
    // A kind drawn with its background (removeBackground: false, e.g. the
    // places' circles and the lands) keeps it; every other is transparent,
    // and so is a prompt marked `transparent`.
    no_background: entry?.transparent ?? kind.removeBackground !== false,
    ...(style && {
      style_image: reference(style),
      style_options: { color_palette: false, outline: true, detail: true, shading: true },
    }),
    ...(refs.length && {
      reference_images: refs.slice(0, 4).map((ref) => {
        const { path, usage } = typeof ref === 'string' ? { path: ref, usage: settings.usage ?? 'the same character and outfit, the other gender' } : ref;
        return { ...reference(path), usage_description: usage };
      }),
    }),
  };
  return poll(await submit(path, body), refs, path);
}

// Sent; a full queue of jobs (429) waits and tries again.
async function submit(path, body) {
  for (let attempt = 0; ; attempt++) {
    try {
      return await request('POST', path, body);
    } catch (error) {
      if (error.status !== 429 || attempt >= 20) throw error;
      await wait(30000);
    }
  }
}

// Polled until PixelLab has drawn its versions.
async function poll(job, refs, path) {
  for (let attempt = 0; attempt < POLL_LIMIT; attempt++) {
    await wait(POLL_MS);
    const state = await request('GET', `/background-jobs/${job.background_job_id}`);
    if (state.status === 'failed') throw new Error(`rysowanie nie powiodło się: ${JSON.stringify(state.last_response ?? {}).slice(0, 300)}`);
    if (state.status === 'completed') return { state, refs, path };
  }
  throw new Error(`rysowanie trwa zbyt długo (zadanie ${job.background_job_id})`);
}

// The pictures of a finished job: `images`, `image`, or any {base64} found
// deeper in the answer (Pro Flash gives its own shape).
function picturesOf(result) {
  if (result.images) return result.images;
  if (result.image) return [result.image];
  const found = [];
  (function walk(value) {
    if (!value || typeof value !== 'object') return;
    if (typeof value.base64 === 'string') return found.push(value);
    Object.values(value).forEach(walk);
  })(result);
  return found;
}

// The answer without its pictures, for the draft's notes.
const shapeOf = (value) =>
  JSON.parse(JSON.stringify(value ?? {}, (key, item) => (typeof item === 'string' && item.length > 120 ? `${item.slice(0, 40)}… (${item.length})` : item)));

const outDir = `art/drafts/${values.kind}`;
mkdirSync(outDir, { recursive: true });
const stamp = new Date().toISOString().replace(/[-:]/g, '').slice(0, 13);
const lines = [];
const failed = [];
const jobs = ids.flatMap((id) => Array.from({ length: calls }, () => id)).slice(0, maxCalls);
const skipped = ids.length * calls - jobs.length;

const before = await request('GET', '/balance');
if (values['dry-run']) {
  for (const id of jobs)
    lines.push(
      kind.prompts[id].tool === 'inpaint'
        ? `| ${id} | do zrobienia (domalowanie ${kind.prompts[id].input}, maska ${kind.prompts[id].mask}) |`
        : `| ${id} | do zrobienia (wzór: ${styleOf(id) ?? 'brak'}, odniesienia: ${(settings.references?.[id] ?? []).length}) |`,
    );
} else {
  const queue = [...jobs];
  async function worker() {
    while (queue.length) {
      const id = queue.shift();
      const seed = randomInt(1, 2 ** 31);
      try {
        const { state, refs, path } = await draw(id, seed);
        const result = state.last_response ?? {};
        const images = picturesOf(result);
        // A picture may come as a data address (data:image/png;base64,…).
        images.forEach((image, index) => writeFileSync(`${outDir}/${id}-${stamp}-${seed}-${index}.png`, Buffer.from(image.base64.replace(/^data:[^,]*,/, ''), 'base64')));
        writeFileSync(
          `${outDir}/${id}-${stamp}-${seed}.json`,
          `${JSON.stringify({ id, tool: `pixellab ${path.slice(1)}`, description: promptOf(id), style: styleOf(id), input: kind.prompts[id].input ?? null, mask: kind.prompts[id].mask ?? null, references: refs, usage: state.usage ?? null, images: images.length, ...(!images.length && { answer: shapeOf(result) }) }, null, 2)}\n`,
        );
        const usage = state.usage ? (state.usage.type === 'usd' ? `${Number(state.usage.usd).toFixed(3)} USD` : JSON.stringify(state.usage)) : '';
        lines.push(`| ${id} | ${images.length} obrazki ${usage} |`);
      } catch (error) {
        failed.push(id);
        lines.push(`| ${id} | błąd: ${error.message} |`);
      }
    }
  }
  await Promise.all([worker(), worker(), worker()]);
}
const after = values['dry-run'] ? before : await request('GET', '/balance').catch(() => null);

summary(
  [
    `## Portrety (PixelLab)${values['dry-run'] ? ' (tylko sprawdzenie)' : ''}`,
    '',
    '| Portret | Wynik |',
    '| --- | --- |',
    ...lines,
    '',
    `Saldo przed: ${describeBalance(before)}. Po: ${describeBalance(after)}.`,
    ...(skipped ? [`Pominięte, bo przekroczyłyby limit ${maxCost} USD: ${skipped}.`] : []),
  ].join('\n'),
);
console.log(lines.join('\n'));
console.log(`Saldo przed: ${describeBalance(before)}. Po: ${describeBalance(after)}.`);
if (failed.length) {
  console.log(`::error::Nie udało się: ${failed.join(', ')}.`);
  process.exitCode = 1;
}
