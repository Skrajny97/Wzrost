// The sizes and the scalings a player's screen really has, for `--sweep` of
// tools/layout-check.cjs (DECISIONS.md, „Układ na każdym ekranie i przy
// większych literach”; the author, 27.12.2026: „sprawdź jeszcze sytuację na
// różnych ekranach telefonu, rozdzielczościach i skalowaniach wszystkiego”).
// A setting: `name`, the window (`w`, `h`), and what else sets it apart:
//   text    only the letters larger or smaller, in percent, the boxes as they
//           were: an app's own browser (a WebView) on a phone with its letters
//           set large;
//   insets  the parts of the screen under a notch and a home bar
//           (env(safe-area-inset-*)), where nothing to tap may stand;
//   pixels  the screen's pixels to each of the page's, where a zoom changes it;
//   reach   each control is also looked for under the bars and past the edges.
// Letters set large in the phone itself come to the game's app and to Chrome
// as a narrower page, as many times narrower as they are larger, and so does
// the game's own "Widok": those are the widths no phone has. The screen's pixels
// stay as many, so there are more of them to each of the page's.

const phones = [
  { name: '277 (360 px, litery 130%)', w: 277, h: 600, pixels: 2.6, reach: true },
  { name: '288 (360 px, Widok 125%)', w: 288, h: 624, pixels: 2.5 },
  { name: '313 (360 px, litery 115%)', w: 313, h: 678, pixels: 2.3 },
  { name: '320', w: 320, h: 568, reach: true },
  { name: '344 (zewnętrzny ekran składanego)', w: 344, h: 882 },
  { name: '360 niski', w: 360, h: 640, reach: true },
  { name: '375', w: 375, h: 667 },
  { name: '384', w: 384, h: 832 },
  { name: '390', w: 390, h: 844, reach: true },
  { name: '412', w: 412, h: 915 },
  { name: '430', w: 430, h: 932 },
  { name: '480 (360 px, Widok 75%)', w: 480, h: 1040, pixels: 1.5 },
  { name: '360, same litery 115%', w: 360, h: 780, text: 115 },
  { name: '360, same litery 130%', w: 360, h: 780, text: 130, reach: true },
  { name: 'na boku 844', w: 844, h: 390, reach: true },
  { name: 'na boku 740', w: 740, h: 360, reach: true },
  { name: 'rozłożony 673', w: 673, h: 841 },
  { name: 'rozłożony na boku 841', w: 841, h: 673 },
];

const notches = [
  { name: 'iPhone 375', w: 375, h: 812, insets: { top: 50, bottom: 34 }, reach: true },
  { name: 'iPhone 393', w: 393, h: 852, insets: { top: 59, bottom: 34 }, reach: true },
  { name: 'iPhone 402', w: 402, h: 874, insets: { top: 62, bottom: 34 } },
  { name: 'iPhone 440', w: 440, h: 956, insets: { top: 62, bottom: 34 } },
  { name: 'iPhone na boku', w: 852, h: 393, insets: { left: 59, right: 59, bottom: 21 }, reach: true },
  { name: 'Android z gestami', w: 360, h: 780, insets: { top: 24, bottom: 24 }, reach: true },
];

const tablets = [
  [744, 1133],
  [768, 1024],
  [800, 1280],
  [834, 1194],
  [1024, 1366],
  [1133, 744],
  [1024, 768],
  [1180, 820],
  [1280, 800],
  [1366, 1024],
].map(([w, h]) => ({ name: `${w}×${h}`, w, h, reach: h < 800 }));

// Two computers' screens without the browser's own bars, at the browser's zooms:
// a page zoomed in is so much narrower, with so many more of the screen's pixels
// to each of its own. The system's scaling does the same (Windows at 125% makes
// 1536 of a screen of 1920). The game takes its computer's layout from 1100 px.
const zoomed = (screen, height, zooms) => zooms.map((zoom) => ({ name: zoom === 1 ? `${screen}` : `${screen} przy ${Math.round(zoom * 100)}%`, w: Math.round(screen / zoom), h: Math.round(height / zoom), pixels: zoom, reach: height / zoom < 700 }));
const computers = [
  ...zoomed(1366, 650, [1, 0.8, 0.9, 1.1, 1.25, 1.5]),
  ...zoomed(1920, 950, [1, 0.8, 0.9, 1.1, 1.25, 1.5]),
  { name: '1024', w: 1024, h: 660 },
  { name: '1100', w: 1100, h: 620, reach: true },
  { name: '2560', w: 2560, h: 1300 },
];

// By what a place is opened on: the page is loaded there once, then takes each
// of the settings in turn. Two pixels of the screen to the page's on a phone:
// the boards and the figures count in whole pixels of the screen, and at one
// they come out larger than on any phone.
module.exports = {
  phones: { name: 'telefon', width: 360, height: 780, mobile: true, pixels: 2, settings: phones },
  notches: { name: 'telefon z wycięciem', width: 393, height: 852, mobile: true, pixels: 3, settings: notches },
  tablets: { name: 'tablet', width: 1024, height: 768, mobile: true, pixels: 1, settings: tablets },
  computers: { name: 'komputer', width: 1366, height: 650, mobile: false, pixels: 1, settings: computers },
};
