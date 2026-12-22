// The line on how smoothly the game runs that goes with "Zgłoś błąd" (3069 A;
// the author, 22.12.2026): the player reads it above "Wyślij" in the page's
// language, and the author gets the very same facts in Polish (app.js,
// screens/author.js). What it says is counted on this page (smoothness.js)
// and leaves it only with a report the player sends.

import { formatDecimal } from './format.js';
import { motionChoice } from './motion.js';
import { inPlayApp } from './play-billing.js';
import { deviceWords, smoothness } from './smoothness.js';

// t() for the author, whose panel is in Polish.
const polish = (text, vars = {}) => text.replace(/\{(\w+)\}/g, (whole, name) => (name in vars ? String(vars[name]) : whole));

// What the line says, as it is now, taken as the window opens.
export function smoothFacts() {
  const { userAgent = '', maxTouchPoints = 0 } = globalThis.navigator ?? {};
  const { width, height } = globalThis.screen ?? {};
  return {
    smooth: smoothness(),
    motion: motionChoice(),
    device: deviceWords(userAgent, maxTouchPoints),
    app: inPlayApp(),
    size: width && height ? `${width}\u00a0×\u00a0${height}${devicePixelRatio > 1 ? ` (×${Math.round(devicePixelRatio * 100) / 100})` : ''}` : '',
  };
}

// In Polish for the author, or in the page's language with its t().
export function smoothLine({ smooth, motion, device, app, size }, t = polish) {
  const tenths = Math.round((smooth?.longest ?? 0) / 100) / 10;
  const seconds = t === polish ? String(tenths).replace('.', ',') : formatDecimal(tenths);
  return [
    smooth
      ? t('Klatki na sekundę w ostatnich minutach: zwykle {usual}, najmniej {slowest} ({screen}).', { usual: smooth.usual, slowest: Math.round(smooth.slowest.fps), screen: smooth.slowest.screen })
      : t('Klatek na sekundę gra jeszcze nie policzyła.'),
    smooth && (smooth.pauses > 0 ? t('Dłuższe pauzy: {count}, najdłuższa {seconds} s.', { count: smooth.pauses, seconds }) : t('Bez dłuższych pauz.')),
    motion === 'on' ? t('Animacje pełne.') : motion === 'saving' ? t('Animacje oszczędne.') : t('Animacje wyłączone.'),
    [device, app && t('aplikacja ze Sklepu Play'), size && t('ekran {size}', { size })].filter(Boolean).join(', '),
  ]
    .filter(Boolean)
    .join(' ');
}
