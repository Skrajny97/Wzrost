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
import { appendFileSync, mkdirSync, readFileSync } from 'node:fs';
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
.nav { display: grid; grid-auto-flow: column; }
.nav button { background: none; border: 0; color: #fff; }
.foot { position: sticky; bottom: calc(68px + env(safe-area-inset-bottom)); padding: 8px; background: #008000; }
.talk { height: 300px; overflow: auto; background: #000080; }
</style></head><body>
<header class="top"><b id="what"></b><br><button type="button" id="now">Od razu</button><button type="button" id="later">Po chwili</button></header>
<main id="main"></main>
<nav class="nav"><button type="button" id="go">Postać</button><button type="button" id="chat">Rozmowa</button></nav><div class="tabs"></div>
<button class="bubble" id="open" type="button">Czat</button>
<dialog id="sheet"></dialog>
<script>
const words = ${JSON.stringify(query)};
const $ = (one) => document.querySelector(one);
$('#what').textContent = words.fix || 'bez naprawy';
const field = (id, label) => '<form id="' + id + '"><input aria-label="' + label + '" name="w" autocomplete="off"> <button>Wyślij</button></form>';
const rows = (many, name) => Array.from({ length: many }, (_, i) => '<p>' + name + ' ' + (i + 1) + '</p>');
const first = () => { const all = rows(70, 'Wiersz'); all[9] = '<div id="inpage">' + field('own', 'Pole') + '</div>'; return all.join(''); };
// A change of the screen as the game makes it (app.js): the new one in place of the old, the
// page at its top and the title in focus.
const screen = (html) => { $('#main').innerHTML = '<h1 tabindex="-1">Ekran</h1>' + html; scrollTo(0, 0); $('h1').focus({ preventScroll: true }); say('nowy ekran'); };
$('#main').innerHTML = first();
$('#go').onclick = () => screen(first());
// The Czat: the newest at the bottom, the line to write in over the bar.
$('#chat').onclick = () => { screen(rows(40, 'Wiadomość').join('') + '<div class="foot">' + field('talk', 'Napisz') + '</div>'); scrollTo(0, document.documentElement.scrollHeight - (words.fix?.startsWith('gra') ? innerHeight : 0)); };
// The sign-in: its view goes and the game's comes, with the keyboard still up.
if (words.n?.startsWith('logowanie')) { for (const one of ['.top', '.nav', '.tabs', '.bubble']) $(one).hidden = true; $('#main').innerHTML = '<h1>Insight</h1>' + rows(4, 'Wejście').join('') + field('sign', 'Hasło') + rows(6, 'Niżej').join(''); }
const sheet = $('#sheet');
const fill = () => { sheet.innerHTML = '<button type="button" id="close">Zamknij</button><div class="talk">' + '<p>Ktoś coś pisze</p>'.repeat(12) + '</div>' + field('talk', 'Wiadomość'); $('#close').onclick = () => sheet.close(); };
$('#open').onclick = () => { fill(); sheet.showModal(); };
sheet.addEventListener('close', () => { sheet.innerHTML = ''; say('okno zamknięte'); });
// As the game's forms: sent, and the page drawn anew with the field in it.
document.addEventListener('submit', (event) => { event.preventDefault(); if (event.target.id === 'sign') { for (const one of ['.top', '.nav', '.tabs', '.bubble']) $(one).hidden = false; screen(first()); } else if (event.target.id === 'own') { $('#inpage').innerHTML = '<p>Wysłane</p>'; } else { event.target.reset(); } say('wysłane'); });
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
// A field that brings no keyboard up, asked for in a tap and let go of at once or a moment later: whether the phone counts the page's height anew.
const ask = (ms) => { const one = document.createElement('input'); one.inputMode = 'none'; one.style.cssText = 'position:fixed;top:0;left:0;width:1px;height:1px;opacity:0;font-size:16px;border:0;padding:0;pointer-events:none'; document.body.append(one); one.focus({ preventScroll: true }); say('pole dane'); const go = () => { one.blur(); one.remove(); say('pole oddane'); }; if (ms) setTimeout(go, ms); else go(); };
$('#now').onclick = () => ask(0);
$('#later').onclick = () => ask(120);
setInterval(() => say('czas'), 250);
say('start');
</script>
${query.fix ? `<script src="/fix.js?way=${encodeURIComponent(query.fix)}"></script>` : ''}
</body></html>`;

// The ways to put it right that were tried, each by its name in the address (fix=…).
const WAYS = {
  // The parts moved down by as much as the page is seen too low.
  przesun: `const put = () => { const v = visualViewport; const writing = /INPUT|TEXTAREA/.test(document.activeElement?.tagName); const by = writing || Math.abs(v.scale - 1) > 0.01 ? 0 : Math.round(v.offsetTop); document.documentElement.style.setProperty('--drift', by + 'px'); };
    for (const one of ['scroll', 'resize']) visualViewport.addEventListener(one, put); for (const one of ['focusout', 'focusin']) addEventListener(one, () => setTimeout(put, 400)); addEventListener('scroll', put);
    const look = document.createElement('style'); look.textContent = ':is(.nav, .tabs, .bubble) { translate: 0 var(--drift, 0px); } .top { top: var(--drift, 0px); }'; document.head.append(look);`,
  // The page scrolled by a pixel and back once the field is left.
  szturchnij: `addEventListener('focusout', () => { for (const ms of [100, 450, 900]) setTimeout(() => { if (/INPUT|TEXTAREA/.test(document.activeElement?.tagName)) return; const y = scrollY; scrollTo(0, y > 0 ? y - 1 : y + 1); requestAnimationFrame(() => { scrollTo(0, y); say('szturchnięte ' + ms); }); }, ms); });`,
  // A field without a keyboard, in focus for a moment.
  pole: `let own = false; addEventListener('focusout', () => { if (own) return; setTimeout(() => { if (/INPUT|TEXTAREA/.test(document.activeElement?.tagName)) return; own = true; const one = document.createElement('input'); one.inputMode = 'none'; one.style.cssText = 'position:fixed;top:0;left:0;width:1px;height:1px;opacity:0;font-size:16px'; document.body.append(one); one.focus({ preventScroll: true }); setTimeout(() => { one.blur(); one.remove(); own = false; say('pole oddane'); }, 60); }, 450); });`,
  // The viewport asked for anew.
  okno: `addEventListener('focusout', () => setTimeout(() => { if (/INPUT|TEXTAREA/.test(document.activeElement?.tagName)) return; const tag = document.querySelector('meta[name=viewport]'), was = tag.content; tag.content = was.replace('initial-scale=1', 'initial-scale=1, minimum-scale=1.0001'); requestAnimationFrame(() => requestAnimationFrame(() => { tag.content = was; say('okno od nowa'); })); }, 450));`,
  // The fixed parts taken off the page and put back.
  przypnij: `addEventListener('focusout', () => setTimeout(() => { const all = [...document.querySelectorAll('.nav, .tabs, .bubble')]; for (const one of all) one.style.position = 'static'; document.body.offsetHeight; requestAnimationFrame(() => { for (const one of all) one.style.position = ''; say('przypięte od nowa'); }); }, 450));`,
};

// The game's own (src/client/screen-drift.js). `forced`: as if nobody wrote, so that a keyboard
// in use is taken for one gone: the parts go down behind it, and the next tap sends it away.
function ownWay(forced) {
  const file = readFileSync(new URL('../src/client/screen-drift.js', import.meta.url), 'utf8');
  const code = file.replaceAll('export ', '').replace(/^import .*$/gm, 'const zoomDrawn = () => 100;').replace('const writing = () =>', forced ? 'const writing = () => false &&' : 'const writing = () =>');
  return `${code}
keepFixedInPlace();
const look2 = document.createElement('style');
look2.textContent = '.drifted :is(.nav, .tabs, .bubble, dialog) { translate: 0 var(--drift); } .drifted .top { top: var(--drift); } .drifted .foot { bottom: calc(68px + env(safe-area-inset-bottom) - var(--drift)); }';
document.head.append(look2);`;
}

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
  if (url.pathname === '/fix.js') {
    response.writeHead(200, { 'Content-Type': 'text/javascript', 'Cache-Control': 'no-store' });
    const way = url.searchParams.get('way');
    return void response.end(way.startsWith('gra') ? ownWay(way === 'gra-na-niby') : (WAYS[way] ?? ''));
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
