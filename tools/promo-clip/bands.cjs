// The captions over the game's bars and the clip's last picture, in the hand of the store's
// cards (tools/store-cards.html): --work <folder>, into <folder>/bands. See record.cjs.
const { chromium } = require('playwright');
const fs = require('node:fs');
const path = require('node:path');
const SRC = path.join(__dirname, '../../src/client');
const WORK = path.resolve(process.argv[process.argv.indexOf('--work') + 1]);
const TYPES = { '.png': 'image/png', '.woff2': 'font/woff2' };
const BANDS = {
  wyprawa: ['Twoja postać walczy, <br><em>gdy Ciebie nie ma</em>', 'maps/world-summit', '#0a1220', -560],
  boss: ['Ponad 350 stworów <br><em>ze słowiańskich podań</em>', 'maps/new-moon-depths', '#120d1f', -420],
  postac: ['5 klas, <em>75 ewolucji</em>', 'maps/peat-bogs', '#160c08', -380],
  oboz: ['Własny Obóz <br><em>do rozbudowy</em>', 'maps/stone-glade', '#0c140a', -380],
  labirynt: ['Codziennie <br><em>inny Labirynt</em>', 'maps/new-moon-depths', '#16060a', -520],
  gildia: ['Gildie i ich <br><em>Opiekunowie</em>', 'maps/veles-meadows', '#08140c', -460],
  podboj: ['Walka <br><em>o całą krainę</em>', 'maps/veles-meadows', '#08140c', -460],
  arena: ['Pojedynki graczy <br><em>na Arenie</em>', 'maps/peat-bogs', '#1a1009', -420],
};
const html = (w, h, css, body) => `<!doctype html><meta charset=utf-8><style>
  @font-face { font-family: Alegreya; font-weight: 400 900; src: url('http://clip/fonts/alegreya-latin.woff2') format('woff2'); unicode-range: U+0000-00FF, U+2000-206F; }
  @font-face { font-family: Alegreya; font-weight: 400 900; src: url('http://clip/fonts/alegreya-latin-ext.woff2') format('woff2'); unicode-range: U+0100-02FF; }
  * { box-sizing: border-box; margin: 0; } body { width: ${w}px; height: ${h}px; overflow: hidden; position: relative; }
  img { image-rendering: pixelated; position: absolute; }
  h1, p { position: absolute; left: 0; width: 100%; text-align: center; color: #fbf1d8; text-shadow: 0 .045em 0 #1a1207, 0 0 .1em rgba(0,0,0,.9), 0 .08em .32em rgba(0,0,0,.85); font: 800 92px/1.02 Alegreya, serif; }
  em { font-style: normal; color: #ffd873; } ${css}</style>${body}`;
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  await page.route('http://clip/**', (route) => {
    const file = path.join(SRC, new URL(route.request().url()).pathname);
    return path.extname(file) in TYPES && fs.existsSync(file) ? route.fulfill({ body: fs.readFileSync(file), contentType: TYPES[path.extname(file)] ?? 'application/octet-stream', headers: { 'Access-Control-Allow-Origin': '*' } }) : route.fulfill({ status: 404 });
  });
  await page.goto('about:blank');
  const draw = async (name, w, h, css, body) => {
    await page.setViewportSize({ width: w, height: h });
    await page.setContent(html(w, h, css, body), { waitUntil: 'load' });
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(150);
    await page.screenshot({ path: path.join(WORK, 'bands', `${name}.png`) });
  };
  for (const [name, [title, scene, deep, top]] of Object.entries(BANDS)) {
    const two = title.includes('<br>');
    await draw(name, 1080, 300, `
      body { background: ${deep}; } img { left: 50%; transform: translateX(-50%); top: ${top}px; width: 1540px; filter: saturate(1.25) brightness(.9); }
      .shade { position: absolute; inset: 0; background: linear-gradient(180deg, ${deep}55 0, ${deep}22 40%, ${deep} 100%); border-bottom: 3px solid #a77a2f; }
      h1 { top: ${two ? 50 : 96}px; }`, `<img src="http://clip/art/${scene}.png"><div class=shade></div><h1>${title}</h1>`);
  }
  const hero = (art, x, y, k, z = 1) => `<img src="http://clip/art/portraits/${art}.png" style="left:${x - 48 * k}px;top:${y - 128 * k}px;width:${96 * k}px;z-index:${z};filter:drop-shadow(0 0 14px rgba(0,0,0,.55))">`;
  await draw('koniec', 1080, 1920, `
    body { background: #0a1220; } .scene { left: 50%; transform: translateX(-50%); top: -40px; height: 1500px; filter: saturate(1.25) brightness(1.15); }
    .shade { position: absolute; inset: 0; background: linear-gradient(180deg, #0a1220cc 0, transparent 26%), linear-gradient(180deg, transparent 50%, #0a1220 78%); }
    .glow { position: absolute; left: -10%; top: 560px; width: 120%; height: 900px; background: radial-gradient(closest-side, #7fc4ff66, transparent 72%); mix-blend-mode: screen; }
    h1 { top: 250px; font-size: 270px; } .a { top: 1455px; font-size: 128px; color: #ffd873; } .b { top: 1625px; font-size: 62px; font-weight: 700; }`,
    `<img class=scene src="http://clip/art/maps/world-summit.png"><div class=shade></div><div class=glow></div>
     ${hero('gods-champion-female-golden', 170, 1390, 5, 1)}${hero('demiurge-female-golden', 910, 1390, 5, 1)}${hero('star-lord-male-light', 350, 1405, 5, 2)}${hero('dark-king-female-light', 735, 1405, 5, 2)}${hero('heaven-sword-female-light', 540, 1425, 6, 3)}
     <h1 style="z-index:4">Insight</h1><p class=a>insightrpg.com</p><p class=b>w przeglądarce i w Google Play</p>`);
  await browser.close();
})();
