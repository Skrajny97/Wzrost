// Whether Safari on an iPhone plays the game's film (Wigilia, 24.12.2026): the
// live game's file, and the same file from this machine given whole, in the
// parts Safari asks for, and as a blob the page has fetched itself. A page of
// this server plays each in turn and says how far it got.
// Run by .github/workflows/film-check.yml on a simulator; nothing of the game's
// data or of a player is touched.
//
//   node tools/film-check.mjs            the server and the results (port 8099)

import { createReadStream, readFileSync, statSync } from 'node:fs';
import { createServer } from 'node:http';

const FILM = new URL('../src/client/video/wigilia/mikolaj.mp4', import.meta.url);
const size = statSync(FILM).size;
const CASES = [
  ['w grze', 'https://insightrpg.com/video/wigilia/mikolaj.mp4'],
  ['całość z serwera bez kawałków', '/whole.mp4'],
  ['kawałki', '/parts.mp4'],
  ['pobrany przez stronę', 'blob:/whole.mp4'],
  ...(process.env.EXTRA ? [['dodatkowy adres', process.env.EXTRA]] : []),
];
const page = `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><body><script>
const cases = ${JSON.stringify(CASES)};
const wait = (ms) => new Promise((done) => setTimeout(done, ms));
const tell = (what) => fetch('/report', { method: 'POST', body: JSON.stringify(what) });
(async () => {
  await tell({ agent: navigator.userAgent.match(/Version\\/[\\d.]+|iPhone OS [\\d_]+/g) });
  for (const [name, from] of cases) {
    const film = document.createElement('video');
    const seen = [];
    for (const event of ['loadedmetadata', 'canplay', 'playing', 'stalled', 'suspend', 'error']) film.addEventListener(event, () => seen.push(event));
    film.muted = true;
    film.playsInline = true;
    film.setAttribute('playsinline', '');
    film.preload = 'auto';
    film.width = 240;
    document.body.append(film);
    const began = performance.now();
    let refused = null;
    try {
      film.src = from.startsWith('blob:') ? URL.createObjectURL(await (await fetch(from.slice(5))).blob()) : from;
      film.play().catch((error) => (refused = error.name));
    } catch (error) {
      refused = error.name;
    }
    let first = null;
    while (performance.now() - began < 12000) {
      await wait(100);
      if (first === null && film.currentTime > 0) first = Math.round(performance.now() - began);
    }
    await tell({ name, played: Number(film.currentTime.toFixed(1)), first, ready: film.readyState, error: film.error?.code ?? null, refused, seen: [...new Set(seen)] });
    film.remove();
  }
  await tell({ done: true });
})();
</script>`;

const asked = {};
const server = createServer((request, response) => {
  if (request.method === 'POST') {
    let body = '';
    request.on('data', (part) => (body += part));
    request.on('end', () => {
      response.end();
      const said = JSON.parse(body);
      if (said.done) {
        console.log(`prośby o plik: ${JSON.stringify(asked)}`);
        process.exit(0);
      }
      console.log(JSON.stringify(said));
    });
    return;
  }
  const film = request.url.match(/^\/(whole|parts)\.mp4/)?.[1];
  if (!film) return response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(page);
  (asked[film] ??= []).push(request.headers.range ?? 'bez zakresu');
  const range = film === 'parts' && request.headers.range?.match(/^bytes=(\d+)-(\d*)$/);
  const headers = { 'Content-Type': 'video/mp4' };
  if (!range) {
    response.writeHead(200, { ...headers, 'Content-Length': size });
    return createReadStream(FILM).pipe(response);
  }
  const start = Number(range[1]);
  const end = range[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
  response.writeHead(206, { ...headers, 'Accept-Ranges': 'bytes', 'Content-Range': `bytes ${start}-${end}/${size}`, 'Content-Length': end - start + 1 });
  response.end(readFileSync(FILM).subarray(start, end + 1));
});
server.on('clientError', (error, socket) => socket.destroy());
server.listen(8099, () => console.log('czekam na stronę'));
setTimeout(() => {
  console.log(`koniec czasu; prośby o plik: ${JSON.stringify(asked)}`);
  process.exit(1);
}, 420000);
