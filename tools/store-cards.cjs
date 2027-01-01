// The cards of the game's page in Google Play, from raw screens of the running
// game (tools/store-scenes.cjs), its own scenery and heroes and a caption
// (android/store/cards.json), drawn on tools/store-cards.html:
//
//   NODE_PATH=$(npm root -g) node tools/store-cards.cjs --raw <folder> --out <folder> [--only phone/1,promo] [--lang pl,en]
//
// The raw screens lie in <folder>/<pl|en>/<phone|tab7|tab10>/<scene>.png. A
// pixel of the game's art is always a whole number of the picture's, and a
// screen keeps its own pixels unless the card says `width`.
const { chromium } = require('playwright');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const arg = (name, otherwise = '') => (process.argv.includes(`--${name}`) ? process.argv[process.argv.indexOf(`--${name}`) + 1] : otherwise);
const RAW = path.resolve(arg('raw'));
const OUT = path.resolve(arg('out'));
const LANGS = arg('lang', 'pl,en').split(',');
const ONLY = arg('only').split(',').filter(Boolean);
const TYPES = { '.html': 'text/html; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg', '.woff2': 'font/woff2' };
const FOLDERS = { art: path.join(ROOT, 'src/client/art'), fonts: path.join(ROOT, 'src/client/fonts'), raw: RAW };

const server = http.createServer((request, response) => {
  const [, folder, ...rest] = decodeURIComponent(request.url.split('?')[0]).split('/');
  const file = folder in FOLDERS ? path.join(FOLDERS[folder], ...rest) : path.join(__dirname, 'store-cards.html');
  if (!fs.existsSync(file)) return response.writeHead(404).end();
  response.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] ?? 'application/octet-stream' });
  fs.createReadStream(file).pipe(response);
});

// Draws one card in the page: what it is made of stands in cards.json.
function draw({ size: [width, height], card, lang, kind }) {
  const box = document.querySelector('.card');
  box.replaceChildren();
  const root = document.documentElement.style;
  const px = (value) => `${value}px`;
  const set = (values) => Object.entries(values).forEach(([name, value]) => value !== undefined && root.setProperty(`--${name}`, typeof value === 'number' ? px(value) : value));
  const add = (tag, name, parent = box) => parent.appendChild(Object.assign(document.createElement(tag), { className: name }));
  for (const name of ['light', 'fade', 'dark', 'glow-y']) root.removeProperty(`--${name}`);
  set({ w: width, h: height, deep: card.deep, accent: card.accent, light: card.light && String(card.light), fade: card.fade, dark: card.dark, 'glow-y': card.glow });
  const waits = [];
  const picture = (src, name, scale, parent) => {
    const img = add('img', name, parent);
    waits.push(new Promise((done, fail) => ((img.onload = () => (scale && (img.style.width = px(img.naturalWidth * scale)), done())), (img.onerror = () => fail(new Error(`no picture ${src}`))))));
    img.src = src;
    return img;
  };
  // A tablet's picture is the game's screen as it is: Google asks for no words of our own there.
  if (card.plain) return (picture(`/raw/${lang}/${kind}/${card.plain}.png`, '').style.cssText = `position:absolute;left:0;top:0;width:${width}px`), Promise.all(waits);
  const scene = picture(`/art/${card.scene}.png`, 'pixel scene', card.sceneScale ?? 8);
  if (card.sceneX) scene.style.left = `calc(50% + ${card.sceneX}px)`;
  if (card.sceneY) scene.style.top = px(card.sceneY);
  add('div', 'shade');
  if (card.glow !== false) add('div', 'glow');
  const hero = ({ art, scale = 8, x, y, flip, dim, tall = 128, wide = 96, frames }) => {
    const img = picture(`/art/${art}.png`, 'pixel hero', scale);
    // Of a strip of an animation's frames (`frames` of them side by side) the first alone.
    if (frames) img.style.clipPath = `inset(0 ${(100 * (frames - 1)) / frames}% 0 0)`;
    // x is the middle of the figure, y where its feet stand.
    Object.assign(img.style, { left: px(x - (wide * scale) / 2), top: px(y - tall * scale), ...(flip && { transform: 'scaleX(-1)' }), ...(dim && { filter: `brightness(${dim})` }) });
  };
  (card.behind ?? []).forEach(hero);
  if (card.screen) {
    const { file, x, y, w, h, top = 0, shot = {} } = { ...card.screen, ...card.screen[lang] };
    set({ fx: x, fy: y, fw: w, fh: h });
    const screen = add('div', 'screen', add('div', 'frame'));
    const img = picture(`/raw/${lang}/${kind}/${file}.png`, '', null, screen);
    Object.assign(img.style, { top: px(-top), ...shot });
  }
  (card.heroes ?? []).forEach(hero);
  if (card.title) {
    const title = add('h1', '');
    title.innerHTML = card.title[lang];
    set({ 'title-y': card.titleY ?? 120, 'title-w': card.titleW ?? width - 120, 'title-size': card.titleSize?.[lang] ?? card.titleSize ?? 150 });
  }
  return Promise.all([...waits, document.fonts.load('800 100px Alegreya', 'Zażółć gęślą')]).then(() => box.scrollWidth - width);
}

(async () => {
  const { kinds } = JSON.parse(fs.readFileSync(path.join(ROOT, 'android/store/cards.json'), 'utf8'));
  await new Promise((open) => server.listen(0, '127.0.0.1', open));
  const browser = await chromium.launch();
  const page = await browser.newPage({ deviceScaleFactor: 1 });
  await page.goto(`http://127.0.0.1:${server.address().port}/`);
  for (const lang of LANGS) {
    for (const [kind, { size, cards }] of Object.entries(kinds)) {
      await page.setViewportSize({ width: size[0], height: size[1] });
      for (const card of cards) {
        const name = `${kind}/${card.id}`;
        if (ONLY.length && !ONLY.some((one) => name === one || name.startsWith(`${one}-`) || kind === one)) continue;
        try {
          await page.evaluate(draw, { size, card, lang, kind: card.from ?? kind });
          await page.waitForTimeout(60);
          const file = path.join(OUT, lang, `${name.replace('/', '-')}.jpg`);
          fs.mkdirSync(path.dirname(file), { recursive: true });
          await page.screenshot({ path: file, type: 'jpeg', quality: 93 });
          console.log(lang, name, Math.round(fs.statSync(file).size / 1024), 'KB');
        } catch (failure) {
          console.log(lang, name, 'NIE:', String(failure.message).split('\n')[0]);
        }
      }
    }
  }
  await browser.close();
  server.close();
})();
