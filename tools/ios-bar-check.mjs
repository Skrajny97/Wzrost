// Where Safari on an iPhone leaves what the page fixes to the screen (the bottom bar, the
// tabs on its edge) once the keyboard has gone: a player's pictures of 1.01.2027 have the bar
// in the middle of the screen. A page of this server laid out as the game's, each part in a
// colour of its own; the test in the simulator (ios/InsightUITests/BarTests.swift) types in it
// and puts the keyboard away in the ways a player does. What the page knows of its place goes
// into log.jsonl and the phone's screen into pictures. Run by .github/workflows/ios-bar.yml;
// nothing of the game's data or of a player is touched.
//
//   node tools/ios-bar-check.mjs <simulator's id> <folder>     (pages: 8099, words: 8790)

import { execFile } from 'node:child_process';
import { appendFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { createServer as createWire } from 'node:net';
import { join } from 'node:path';

const [device, out] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const log = (line) => appendFileSync(join(out, 'log.jsonl'), `${JSON.stringify(line)}\n`);

const page = (query) => `<!doctype html><html lang="pl"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><title>Pasek</title>
<style>
html { -webkit-text-size-adjust: 100%; }
body { margin: 0; min-height: 100vh; min-height: 100dvh; background: #202020; color: #fff; font: 17px/1.45 sans-serif; }
[hidden] { display: none !important; }
.top { position: sticky; top: 0; z-index: 20; height: 120px; padding-top: env(safe-area-inset-top); background: #00ffff; color: #000; }
main { padding: 16px 16px calc(96px + env(safe-area-inset-bottom)); }
main p { margin: 0 0 8px; padding: 12px; background: #404040; }
.nav { position: fixed; right: 0; bottom: 0; left: 0; z-index: 20; height: calc(68px + env(safe-area-inset-bottom)); padding-bottom: env(safe-area-inset-bottom); background: #ff00ff; }
.tabs { position: fixed; top: 38%; left: 0; z-index: 15; width: 30px; height: 96px; background: #ffff00; }
.bubble { position: fixed; right: 12px; bottom: calc(80px + env(safe-area-inset-bottom)); z-index: 40; width: 90px; height: 52px; }
input { font-size: 16px; width: 70%; padding: 10px; }
button { font-size: 16px; padding: 10px; }
dialog { position: fixed; inset: auto 0 0; width: auto; max-width: none; max-height: 86dvh; margin: 0; padding: 16px 16px calc(16px + env(safe-area-inset-bottom)); border: 0; background: #0000ff; color: #fff; overflow: auto; }
dialog::backdrop { background: rgba(0, 0, 0, 0.5); }
.talk { height: 300px; overflow: auto; background: #000080; }
</style></head><body>
<header class="top"><b id="what"></b></header>
<main id="main"></main>
<nav class="nav"></nav><div class="tabs"></div>
<button class="bubble" id="open" type="button">Czat</button>
<dialog id="sheet"></dialog>
<script>
const words = ${JSON.stringify(query)};
const $ = (one) => document.querySelector(one);
$('#what').textContent = words.fix || 'bez naprawy';
const field = (id, label) => '<form id="' + id + '"><input aria-label="' + label + '" name="w" autocomplete="off"> <button>Wyślij</button></form>';
$('#main').innerHTML = Array.from({ length: 70 }, (_, i) => i === 9 ? '<div id="inpage">' + field('own', 'Pole') + '</div>' : '<p>Wiersz ' + (i + 1) + '</p>').join('');
const sheet = $('#sheet');
const fill = () => { sheet.innerHTML = '<button type="button" id="close">Zamknij</button><div class="talk">' + '<p>Ktoś coś pisze</p>'.repeat(12) + '</div>' + field('talk', 'Wiadomość'); $('#close').onclick = () => sheet.close(); };
$('#open').onclick = () => { fill(); sheet.showModal(); };
sheet.addEventListener('close', () => { sheet.innerHTML = ''; say('okno zamknięte'); });
// As the game's forms: sent, and the page drawn anew with the field in it.
document.addEventListener('submit', (event) => { event.preventDefault(); if (event.target.id === 'own') { $('#inpage').innerHTML = '<p>Wysłane</p>'; } else { event.target.reset(); } say('wysłane'); });
let last = '';
function state() {
  const v = visualViewport, n = $('.nav').getBoundingClientRect();
  return { offsetTop: +v.offsetTop.toFixed(1), pageTop: +v.pageTop.toFixed(1), height: +v.height.toFixed(1), scale: +v.scale.toFixed(3), innerHeight, clientHeight: document.documentElement.clientHeight, scrollY: +scrollY.toFixed(1), navBottom: +n.bottom.toFixed(1), tabsTop: +$('.tabs').getBoundingClientRect().top.toFixed(1), active: document.activeElement?.tagName, shift: getComputedStyle(document.documentElement).getPropertyValue('--drift').trim() };
}
function say(why) {
  const now = state(), words_ = JSON.stringify(now);
  if (why === 'czas' && words_ === last) return;
  last = words_;
  fetch('/log', { method: 'POST', body: JSON.stringify({ why, at: Math.round(performance.now()), ...now }) }).catch(() => {});
}
for (const one of ['scroll', 'resize']) visualViewport.addEventListener(one, () => say('widok ' + one));
for (const one of ['focusin', 'focusout', 'resize']) addEventListener(one, () => say(one));
setInterval(() => say('czas'), 250);
say('start');
</script>
${query.fix ? '<script type="module" src="/fix.js"></script>' : ''}
</body></html>`;

createServer((request, response) => {
  const url = new URL(request.url, 'http://localhost');
  if (request.method === 'POST') {
    let body = '';
    request.on('data', (part) => (body += part));
    request.on('end', () => {
      response.end();
      log(JSON.parse(body));
    });
    return;
  }
  const file = new URL('../src/client/keyboard-drift.js', import.meta.url);
  if (url.pathname === '/fix.js') {
    response.writeHead(200, { 'Content-Type': 'text/javascript', 'Cache-Control': 'no-store' });
    return void response.end(existsSync(file) ? `${readFileSync(file, 'utf8')}\nkeepFixedInPlace();\nconst look = document.createElement('style');\nlook.textContent = ':root.drifted :is(.nav, .tabs, .bubble, dialog) { translate: 0 var(--drift); }';\ndocument.head.append(look);` : '');
  }
  if (url.pathname !== '/') return void response.writeHead(404).end();
  response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
  response.end(page(Object.fromEntries(url.searchParams)));
}).listen(8099);

// The words of the test in the simulator, as ios/ci/host.mjs takes them: ended by a zero byte.
const words = {
  mark: async (text) => log({ mark: text }),
  shot: (name) => new Promise((done) => execFile('xcrun', ['simctl', 'io', device, 'screenshot', join(out, `${name}.png`)], { timeout: 60000 }, (error) => done(log({ shot: name, ...(error && { failed: true }) })))),
};
createWire((socket) => {
  let text = '';
  socket.on('error', () => {});
  socket.on('data', async (data) => {
    text += data;
    if (!text.endsWith('\0')) return;
    const [, word, rest] = /^(\S+) ?(.*)\0$/.exec(text) ?? [];
    await words[word]?.(rest);
    socket.end('ok');
  });
}).listen(8790);
console.log('» gotowe');
