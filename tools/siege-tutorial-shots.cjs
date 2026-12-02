// Screenshots of the Oblężenie's tutorial (src/client/siege-tutorial.js;
// SIEGE_TUTORIAL; DECISIONS.md, "Nowa Gildia: plac grodu i Oblężenia
// Grodów", point 14) for the author's review page, against a dev server
// started with --var SIEGE_TUTORIAL:on and the clips in
// src/client/video/siege-tutorial (tools/siege-clips.cjs): the guild of
// tools/siege-clips.cjs with its sieges (tools/siege-scene.cjs), the
// Oblężenie opened for the first time on the device, so that the tutorial
// opens by itself, on its first step (step1), on its fourth (step4), on a
// phone also on its last (step5), in English (en-step1) and the siege's
// "Jak to działa?" with "Obejrzyj samouczek" (again): on a phone (390 × 844
// at twice the pixels) and on computers (1366 × 768 and 1920 × 1080), each
// once its clip plays. On each step it also looks, at those sizes and at
// 320, 360 and 430 px, for a window wider than the screen and text out of
// its frame (as tools/layout-check.cjs does), and lists them.
//   NODE_PATH=$(npm root -g) node tools/siege-tutorial-shots.cjs [base URL] [folder] [--all]
// Exit code 1 when a screen has a problem or a step fails.

const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
const { lay, setUp } = require('./siege-clips.cjs');

const args = process.argv.slice(2);
// --all: the phones of 320, 360 and 430 px kept too, not only looked at.
const ALL = args.includes('--all') ? (args.splice(args.indexOf('--all'), 1), true) : false;
const BASE = args[0] ?? 'http://localhost:8787';
const OUT = args[1] ?? path.join(process.cwd(), 'siege-tutorial-shots');

const SIZES = [
  { id: '390', width: 390, height: 844, scale: 2, mobile: true },
  { id: '1366', width: 1366, height: 768, scale: 1, mobile: false },
  { id: '1920', width: 1920, height: 1080, scale: 1, mobile: false },
];
// Only looked at, not kept.
const CHECKED = [
  { id: '320', width: 320, height: 568, scale: 1, mobile: true },
  { id: '360', width: 360, height: 740, scale: 1, mobile: true },
  { id: '430', width: 430, height: 932, scale: 1, mobile: true },
];

// What is out of place in the window (as in tools/guild-board-shots.cjs):
// a window wider than the screen, text wider than its box, elements past
// its right edge; and a window taller than the screen, which scrolls.
function audit() {
  const found = [];
  const sheet = document.querySelector('#sheet');
  const label = (el) => `${el.tagName.toLowerCase()}${typeof el.className === 'string' && el.className.trim() ? `.${el.className.trim().split(/\s+/).slice(0, 2).join('.')}` : ''}`;
  const wider = sheet.scrollWidth - sheet.clientWidth;
  if (wider > 1) found.push(`okienko przewija się na boki o ${wider} px`);
  const taller = sheet.scrollHeight - sheet.clientHeight;
  if (taller > 1) found.push(`okienko przewija się w pionie o ${taller} px`);
  const box = sheet.getBoundingClientRect();
  const right = box.left + sheet.clientLeft + sheet.clientWidth;
  if (document.documentElement.scrollWidth > document.documentElement.clientWidth + 1) found.push('strona szersza od ekranu');
  for (const el of sheet.querySelectorAll('*')) {
    if (el.closest('[hidden], [aria-hidden="true"]')) continue;
    const style = getComputedStyle(el);
    if (style.display === 'none' || style.visibility === 'hidden') continue;
    const rect = el.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) continue;
    const text = [...el.childNodes].filter((node) => node.nodeType === 3).map((node) => node.textContent).join('').trim();
    if (text && style.display !== 'inline' && el.clientWidth > 0 && el.scrollWidth > el.clientWidth + 1 && style.overflowX === 'visible') {
      found.push(`${label(el)}: „${text.slice(0, 40)}” wychodzi z ramki (${el.scrollWidth} px w ${el.clientWidth} px)`);
    }
    if (rect.right > right + 1 && rect.left < right) found.push(`${label(el)}: ${Math.round(rect.right - right)} px za prawą krawędzią okienka`);
  }
  return [...new Set(found)];
}

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch();
  const stamp = Date.now().toString(36).slice(-5);
  const account = await setUp(browser, stamp, BASE);
  lay(stamp);
  let problems = 0;
  const runs = [...SIZES.map((size) => ({ size, keep: true, lang: 'pl' })), ...CHECKED.map((size) => ({ size, keep: ALL, lang: 'pl' })), { size: SIZES[0], keep: true, lang: 'en' }];
  for (const { size, keep, lang } of runs) {
    if (lang === 'en') await account.language('en');
    const context = await browser.newContext({
      viewport: { width: size.width, height: size.height },
      deviceScaleFactor: size.scale,
      isMobile: size.mobile,
      hasTouch: size.mobile,
      locale: lang === 'en' ? 'en-GB' : 'pl-PL',
      timezoneId: 'Europe/Warsaw',
      storageState: account.storage,
    });
    await context.addInitScript((lang) => {
      localStorage.setItem('insight.english', 'on');
      localStorage.setItem('insight.language', lang);
    }, lang);
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    const name = (what) => path.join(OUT, `${lang === 'en' ? 'en-' : ''}${what}-${size.id}.png`);
    // The step's clip playing for a moment, then the screen and its check.
    const take = async (what, save = keep) => {
      await page.waitForFunction(() => {
        const video = document.querySelector('#sheet .siege-tour-video');
        return video && video.readyState >= 2 && video.currentTime > 1.2;
      }, null, { timeout: 15000 });
      const found = await page.evaluate(audit);
      for (const one of found) console.log(`✖ ${lang} ${size.id} ${what}: ${one}`);
      problems += found.length;
      if (save) await page.screenshot({ path: name(what) });
    };
    let step = 'step1';
    try {
      await page.goto(`${BASE}/?siege=attack#/gildia/siege`);
      // The tutorial opens by itself on the first look.
      await page.locator('#sheet[open] .siege-tour').waitFor({ timeout: 20000 });
      await take('step1');
      if (lang === 'pl') {
        step = 'step4';
        for (let next = 0; next < 3; next += 1) {
          await page.locator('#sheet .siege-tour-next').click();
          await page.waitForTimeout(250);
        }
        await take('step4');
        step = 'step5';
        await page.locator('#sheet .siege-tour-next').click();
        await page.waitForTimeout(250);
        // The last step, with "Zamknij", kept on the phone only.
        await take('step5', keep && size.id === '390');
        // Closed, it stays closed on the next look, and opens again from
        // "Jak to działa?".
        step = 'again';
        await page.locator('#sheet .siege-tour-close').click();
        await page.waitForTimeout(400);
        await page.reload();
        await page.locator('.siege-foot .how-toggle').waitFor({ timeout: 20000 });
        await page.waitForTimeout(1500);
        if ((await page.locator('#sheet[open]').count()) > 0) throw new Error('Samouczek otworzył się drugi raz.');
        await page.locator('.siege-foot .how-toggle').click();
        await page.locator('.siege-tour-again').scrollIntoViewIfNeeded();
        await page.waitForTimeout(400);
        if (keep && size.id === '390') {
          const box = await page.locator('.siege-foot').boundingBox();
          await page.screenshot({ path: name('again'), clip: { x: 0, y: Math.max(0, box.y - 8), width: size.width, height: Math.min(size.height - Math.max(0, box.y - 8), box.height + 16) } });
        }
        await page.locator('.siege-tour-again').click();
        await page.locator('#sheet[open] .siege-tour').waitFor({ timeout: 5000 });
      }
    } catch (error) {
      problems += 1;
      console.log(`✖ ${lang} ${size.id} (${step}): ${error.message.split('\n').slice(0, 6).join(' | ')}`);
      await page.screenshot({ path: path.join(OUT, `error-${lang}-${size.id}.png`) }).catch(() => {});
    }
    if (errors.length > 0) {
      problems += errors.length;
      console.log(`✖ ${lang} ${size.id}: błędy strony: ${errors.join(' | ')}`);
    }
    await context.close();
  }
  await account.language('pl');
  await account.close();
  await browser.close();
  console.log(problems === 0 ? `✔ Zrzuty w ${OUT}, bez problemów.` : `✖ Problemów: ${problems}. Zrzuty w ${OUT}.`);
  process.exit(problems === 0 ? 0 : 1);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
