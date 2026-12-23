// The mounts of the Walka scene filmed in a browser, every frame looked at:
// is a part of a mount ever missing? (Reports after 0.8.64: mounts in pieces
// and flickering on some phones.) Against a running `npm run dev`:
//   BROWSER=webkit BASE=http://localhost:8787 node tools/mount-films.cjs
// BROWSER: chromium, firefox or webkit of the installed Playwright; SLOW=6
// slows Chromium's processor so many times. For each mount it prints how much
// of it the emptiest frame shows against the middle one, and how many frames
// show less than nine tenths.
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const pw = require(process.env.PLAYWRIGHT ?? 'playwright');
const { BROWSER = 'chromium', BASE = 'http://localhost:8787', SLOW = '1', FLAGS = '', MOUNTS = 'pony,horse,steed,sabertooth,reindeer,bison,stag,dragon', SECONDS = '4' } = process.env;
const [W, H] = [400, 270];
(async () => {
  const browser = await pw[BROWSER].launch({ args: FLAGS ? FLAGS.split(' ') : [] });
  const dir = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'films-'));
  let bad = 0;
  console.log(`${BROWSER} ${browser.version()}${SLOW !== '1' ? `, processor ${SLOW} times slower` : ''}${FLAGS ? `, ${FLAGS}` : ''}`);
  for (const aura of [false, true]) {
    for (const id of MOUNTS.split(',')) {
      const context = await browser.newContext({ viewport: { width: W, height: H }, recordVideo: { dir, size: { width: W, height: H } } });
      const page = await context.newPage();
      const errors = [];
      // The page behind the scene is not a player's: only what the scene itself says.
      page.on('pageerror', (error) => /scenes|strip|scene-clock|baked|flight/.test(error.stack ?? '') && errors.push(error.message));
      const from = Date.now();
      await page.goto(BASE);
      await page.waitForFunction(() => document.body.children.length > 0);
      await page.waitForTimeout(2500);
      errors.length = 0;
      await page.evaluate(
        async ([id, aura]) => {
          const { walkScene } = await import('/scenes.js');
          const { state } = await import('/state.js');
          document.body.innerHTML = '';
          document.body.style.cssText = 'display:block;margin:0;background:#00c800';
          state.character = { classId: 'cleric', appearance: 'female', skin: 'fair', evolution: null, mount: { id }, cosmetics: aura ? { aura: 'aura-wrath' } : {}, activity: null };
          const scene = walkScene({ kind: 'exploration', companions: [{ classId: 'cleric', appearance: 'male' }, { classId: 'warrior', appearance: 'male' }], party: null });
          document.body.append(scene.element ?? scene);
          const style = document.createElement('style');
          style.textContent = '.scene-land,.scene-path,.scene-aura-motes,.scene-aura-motes *,.scene-walk::before,.scene-walk::after{visibility:hidden!important}.scene-walk{background:#00c800!important;filter:none!important;border:0!important}';
          document.head.append(style);
        },
        [id, aura],
      );
      await page.waitForTimeout(2000);
      if (SLOW !== '1' && BROWSER === 'chromium') await (await context.newCDPSession(page)).send('Emulation.setCPUThrottlingRate', { rate: Number(SLOW) });
      const start = (Date.now() - from) / 1000;
      await page.waitForTimeout(Number(SECONDS) * 1000);
      await context.close();
      const film = await page.video().path();
      const raw = execFileSync(process.env.FFMPEG ?? 'ffmpeg', ['-v', 'error', '-ss', String(start + 0.3), '-t', String(Number(SECONDS) - 0.8), '-i', film, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { maxBuffer: 2 ** 30 });
      const size = W * H * 3;
      const shown = [];
      for (let at = 0; at + size <= raw.length; at += size) {
        let count = 0;
        for (let i = at; i < at + size; i += 9) if (!(raw[i + 1] > 150 && raw[i] < 90 && raw[i + 2] < 90)) count += 1;
        shown.push(count);
      }
      const middle = [...shown].sort((a, b) => a - b)[Math.floor(shown.length / 2)] ?? 0;
      const least = Math.min(...shown);
      const lost = shown.filter((count) => count < middle * 0.93).length;
      if (lost > 0 || errors.length > 0 || middle < 1000) bad += 1;
      console.log(`  ${id}${aura ? ' with an aura' : ''}: ${shown.length} frames, the emptiest ${Math.round((100 * least) / middle)}% of the middle one, too little in ${lost}${errors.length ? `, errors: ${errors[0]}` : ''}`);
      if (lost > 0 && process.env.KEEP) {
        const which = shown.indexOf(least);
        execFileSync(process.env.FFMPEG ?? 'ffmpeg', ['-v', 'error', '-y', '-ss', String(start + 0.3 + which / 25), '-i', film, '-frames:v', '1', path.join(process.env.KEEP, `${BROWSER}-${id}${aura ? '-aura' : ''}.png`)]);
      }
      fs.rmSync(film, { force: true });
    }
  }
  await browser.close();
  console.log(bad === 0 ? 'every mount whole in every frame' : `${bad} films with a fault`);
})();
