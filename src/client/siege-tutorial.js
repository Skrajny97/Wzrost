// The Oblężenie's tutorial (DECISIONS.md, "Nowa Gildia: plac grodu i
// Oblężenia Grodów", point 14; SIEGE_TUTORIAL, the server's features.js;
// data/guilds.json, siege.tutorial): a sheet of a few steps, each a short
// clip recorded from the game (a muted MP4 that loops,
// video/siege-tutorial/<language>/<clip>.mp4, made by
// tools/siege-clips.cjs) with the step's title and one tip under it, the
// steps' dots between "Pomiń" (on the first step) or "Wstecz" and "Dalej"
// (on the last "Zamknij"). It opens by itself on the first look at the
// Oblężenie on this device, once the narrator has nothing to say and no
// other window is open, and again from "Obejrzyj samouczek" in "Jak to
// działa?". The words come with the siege's answer, in the page's language;
// a clip missing in it plays in Polish.

import { fill, h, icon } from './dom.js';
import { language } from './i18n.js';
import { narratorIdle } from './narrator.js';
import { state } from './state.js';
import { afterSheet, closeSheet, openSheet } from './ui.js';

// Seen on this device: the tutorial does not open by itself again.
const SEEN_KEY = 'insight-siege-tutorial';
const filled = (text, vars) => text.replace(/\{(\w+)\}/g, (whole, name) => (Object.hasOwn(vars, name) ? String(vars[name]) : whole));
const clipUrl = (clip, lang = language()) => `/video/siege-tutorial/${lang}/${clip}.mp4`;

function seen() {
  try {
    return localStorage.getItem(SEEN_KEY) === '1';
  } catch {
    return false;
  }
}

function keepSeen() {
  try {
    localStorage.setItem(SEEN_KEY, '1');
  } catch {
    // Seen for this visit only.
  }
}

// A step's clip: muted, playing at once and looping, inline on a phone,
// without controls; the Polish one where the page's language has none.
function clip(step, words) {
  const video = h('video', {
    class: 'siege-tour-video',
    src: clipUrl(step.clip),
    muted: true,
    autoplay: true,
    loop: true,
    playsinline: true,
    preload: 'auto',
    disablepictureinpicture: true,
    'aria-label': filled(words.video, { title: step.title }),
  });
  video.muted = true;
  video.addEventListener(
    'error',
    () => {
      if (language() !== 'pl') video.src = clipUrl(step.clip, 'pl');
    },
    { once: true },
  );
  return video;
}

// The tutorial in the sheet, from step `start` (0 the first).
export function openSiegeTutorial(tutorial, start = 0) {
  const { steps, texts } = tutorial;
  let at = Math.max(0, Math.min(steps.length - 1, start));
  const body = h('div', { class: 'siege-tour' });
  function draw() {
    const step = steps[at];
    const last = at === steps.length - 1;
    const titleId = `siege-tour-title-${step.id}`;
    body.setAttribute('aria-labelledby', titleId);
    // On a phone the clip over the tip and the buttons; on a computer the
    // clip beside them (styles.css).
    fill(
      body,
      h('p', { class: 'siege-tour-label' }, icon('keep', { size: 14 }), h('span', { text: `${texts.title} · ${filled(texts.step, { n: at + 1, count: steps.length })}` })),
      h('h2', { class: 'sheet-title siege-tour-title', id: titleId, text: step.title }),
      h(
        'div',
        { class: 'siege-tour-main' },
        h('div', { class: 'siege-tour-clip' }, clip(step, texts)),
        h(
          'div',
          { class: 'siege-tour-side' },
          h('p', { class: 'siege-tour-tip', text: step.text }),
          h(
            'div',
            { class: 'siege-tour-nav' },
            at === 0
              ? h('button', { type: 'button', class: 'button button--world button--small siege-tour-skip', text: texts.skip, onClick: closeSheet })
              : h('button', { type: 'button', class: 'button button--world button--small siege-tour-back', onClick: () => go(at - 1) }, icon('back', { size: 16 }), h('span', { text: texts.back })),
            h(
              'ol',
              { class: 'siege-tour-dots', 'aria-hidden': 'true' },
              steps.map((_, index) => h('li', { class: `siege-tour-dot${index === at ? ' siege-tour-dot--now' : index < at ? ' siege-tour-dot--seen' : ''}` })),
            ),
            last
              ? h('button', { type: 'button', class: 'button button--system button--small siege-tour-close', text: texts.close, onClick: closeSheet })
              : h('button', { type: 'button', class: 'button button--system button--small siege-tour-next', onClick: () => go(at + 1) }, h('span', { text: texts.next }), icon('chevron', { size: 16 })),
          ),
        ),
      ),
    );
    // The next step's clip is fetched meanwhile, so it starts at once.
    if (!last) fetch(clipUrl(steps[at + 1].clip)).catch(() => {});
  }
  function go(next) {
    at = next;
    draw();
    body.querySelector(at === steps.length - 1 ? '.siege-tour-close' : '.siege-tour-next')?.focus();
  }
  draw();
  openSheet(body);
  // Seen once closed, however: "Pomiń", "Zamknij", the cross or Escape.
  afterSheet(keepSeen);
}

// On the first look at the Oblężenie on this device (`view`: the siege's
// answer, with the tutorial where it is on): the tutorial once the narrator
// is quiet and no window is open, while the Oblężenie is still on the
// screen (`here`), for at most two minutes. Not with "Pomijaj objaśnienia
// narratora" on (the account's): it waits in "Jak to działa?".
export function firstSiegeTutorial(view, here) {
  if (!view?.tutorial || seen() || state.user?.skipTutorials) return;
  const quiet = () => (state.character?.tutorial === null || narratorIdle()) && !document.querySelector('dialog[open]');
  let tries = 0;
  const look = () => {
    if (!here() || seen()) return;
    if (quiet()) openSiegeTutorial(view.tutorial);
    else if (++tries < 240) setTimeout(look, 500);
  };
  setTimeout(look, 600);
}

// "Obejrzyj samouczek" in "Jak to działa?" of the Oblężenie.
export const siegeTutorialButton = (tutorial) =>
  h('button', { type: 'button', class: 'button button--world button--small siege-tour-again', onClick: () => openSiegeTutorial(tutorial) }, icon('play', { size: 16 }), h('span', { text: tutorial.texts.again }));
