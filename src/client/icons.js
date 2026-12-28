// Line icons on a 24×24 grid, drawn for this game (the ones from the
// character screen mockup included). Each icon is a list of SVG shapes.

const path = (d) => ['path', { d }];
const circle = (cx, cy, r) => ['circle', { cx, cy, r }];
// A solid shape, e.g. the sand in the hourglass.
const solid = (d) => ['path', { d, fill: 'currentColor' }];

export const ICONS = {
  search: [circle(10.5, 10.5, 6.5), path('M15.4 15.4L21 21')],
  unknown: [circle(12, 12, 8)],

  // Navigation
  person: [circle(12, 7.5, 3.5), path('M5 21c0-4.2 3.1-7.5 7-7.5s7 3.3 7 7.5')],
  // Społeczność: two figures side by side.
  people: [circle(9, 8, 3.2), path('M3 20.5c0-3.8 2.7-6.8 6-6.8s6 3 6 6.8'), circle(16.5, 9, 2.6), path('M15.2 14.1c.4-.1.9-.2 1.3-.2 2.5 0 4.5 2.6 4.5 5.8')],
  swords: [
    path('M4 4l10.5 10.5M20 4L9.5 14.5'),
    path('M4 4h3.5M4 4v3.5M20 4h-3.5M20 4v3.5'),
    path('M12.5 16.5l4 4M11.5 16.5l-4 4M14 13l3 3M10 13l-3 3'),
  ],
  leaf: [path('M5 19C5 10.5 10 5 19 5c0 9-5.5 14-14 14z'), path('M5 19l8-8')],
  house: [path('M3 11l9-7 9 7'), path('M5.5 9.5V20h13V9.5'), path('M10 20v-6h4v6')],
  book: [path('M4 5.5c3-1.2 6-1 8 .8 2-1.8 5-2 8-.8v13.4c-3-1.2-6-1-8 .8-2-1.8-5-2-8-.8z'), path('M12 6.3v14')],
  // "Co nowego?" in the top bar (594 C): a scroll with lines of writing.
  scroll: [path('M6 3h11a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6'), path('M6 3a2 2 0 0 0-2 2v1h4V5a2 2 0 0 0-2-2z'), path('M8 9h8M8 13h8M8 17h5')],
  // The FAQ (faq.js): a question mark in a ring.
  help: [circle(12, 12, 9), path('M9.2 9.3a2.8 2.8 0 0 1 5.6.2c0 2-2.8 2.2-2.8 4.3'), solid('M12 16a1.1 1.1 0 1 1 0 2.2 1.1 1.1 0 0 1 0-2.2z')],
  // A bigger change of "Co nowego?" rated (change-votes.js): a thumb up, a
  // thumb down, and the pin by the author's answer.
  thumbUp: [path('M7.5 11v9.5H4V11z'), path('M7.5 11l4-7.5c1.5 0 2.5 1.1 2.5 2.6V10h4.6c1.2 0 2 1 1.8 2.2l-1.2 6.6c-.2 1-1 1.7-2 1.7H7.5')],
  thumbDown: [path('M7.5 13V3.5H4V13z'), path('M7.5 13l4 7.5c1.5 0 2.5-1.1 2.5-2.6V14h4.6c1.2 0 2-1 1.8-2.2l-1.2-6.6c-.2-1-1-1.7-2-1.7H7.5')],
  pin: [path('M9 4h6l-1 6 3 3H7l3-3z'), path('M12 13v7')],
  // A link in the chat: two links of a chain.
  link: [path('M10 14a4.5 4.5 0 0 0 6.4 0l3-3a4.5 4.5 0 0 0-6.4-6.4l-1.2 1.2'), path('M14 10a4.5 4.5 0 0 0-6.4 0l-3 3a4.5 4.5 0 0 0 6.4 6.4l1.2-1.2')],
  back: [path('M15 5l-7 7 7 7')],
  stats: [path('M5 20V11M12 20V4M19 20v-7')],
  skills: [path('M12 3l2.5 6.5L21 12l-6.5 2.5L12 21l-2.5-6.5L3 12l6.5-2.5z')],
  core: [path('M12 2l8 4.5v11L12 22l-8-4.5v-11z'), path('M12 7l4 2.5v5L12 17l-4-2.5v-5z')],
  // Ewolucja: the class climbs a step.
  evolution: [path('M5 12.5l7-7 7 7'), path('M5 19.5l7-7 7 7')],
  // The Sklep Systemu: a market stall with the System's sign under its awning.
  shop: [
    path('M4.5 9L6 4.5h12L19.5 9'),
    path('M4.5 9a1.875 1.875 0 0 0 3.75 0a1.875 1.875 0 0 0 3.75 0a1.875 1.875 0 0 0 3.75 0a1.875 1.875 0 0 0 3.75 0'),
    path('M5.5 11v9.5h13V11'),
    path('M12 12.6l2.7 1.55v3.1L12 18.8l-2.7-1.55v-3.1z'),
  ],

  // Interface
  gear: [
    circle(12, 12, 3),
    circle(12, 12, 7),
    path('M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9L7 7M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1'),
  ],
  coin: [circle(12, 12, 8), circle(12, 12, 4)],
  // A die: the Salon Gier in the Osada's part of the menu.
  dice: [['rect', { x: 4, y: 4, width: 16, height: 16, rx: 3 }], solid('M9.4 8a1.4 1.4 0 1 1-2.8 0 1.4 1.4 0 0 1 2.8 0zM13.4 12a1.4 1.4 0 1 1-2.8 0 1.4 1.4 0 0 1 2.8 0zM17.4 16a1.4 1.4 0 1 1-2.8 0 1.4 1.4 0 0 1 2.8 0z')],
  eye: [path('M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z'), circle(12, 12, 3)],
  'eye-off': [path('M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z'), circle(12, 12, 3), path('M3 3l18 18')],
  lock: [['rect', { x: 5, y: 11, width: 14, height: 10, rx: 1 }], path('M8 11V8a4 4 0 0 1 8 0v3')],
  // An open padlock: a way that opens (the quests of inner regions to open).
  unlocked: [['rect', { x: 5, y: 11, width: 14, height: 10, rx: 1 }], path('M8 11V8a4 4 0 0 1 7.6-1.8')],
  plus: [path('M12 5v14M5 12h14')],
  minus: [path('M5 12h14')],
  // "Na górę" (back-to-top.js): an arrow up to the top's line.
  top: [path('M6 4.5h12'), path('M12 20V9'), path('M7.5 13.5L12 9l4.5 4.5')],
  close: [path('M6 6l12 12M18 6L6 18')],
  // Straight glass narrowing to the neck, with sand above and below.
  hourglass: [
    path('M6 3h12M6 21h12'),
    path('M8 3v3.5L12 12l-4 5.5V21M16 3v3.5L12 12l4 5.5V21'),
    solid('M10.2 8h3.6L12 10.4z'),
    solid('M9.5 20h5L12 17.2z'),
  ],
  // „Przecenione” in the Sklep Systemu (screens/shop.js): a price tag.
  tag: [path('M4 4h7.5L20.5 13 13 20.5 4 11.5z'), solid('M8.2 6.6a1.6 1.6 0 1 1 0 3.2 1.6 1.6 0 0 1 0-3.2z')],
  // The weeks of the year (weeks.js): a calendar's page with its rings.
  calendar: [path('M4 6.5h16V20H4z'), path('M4 10.5h16'), path('M8.5 4v4M15.5 4v4'), solid('M7.5 13.5h3v3h-3z')],
  chevron: [path('M9 5l7 7-7 7')],
  play: [path('M8 5.5v13l10.5-6.5z')],
  // The film of Mikołaj (wigilia.js): its sound on and off, and „Pomiń”.
  sound: [path('M4 9.5h3.5L12 5.5v13l-4.5-4H4z'), path('M15.5 9.5a3.5 3.5 0 0 1 0 5'), path('M18 7a7 7 0 0 1 0 10')],
  'sound-off': [path('M4 9.5h3.5L12 5.5v13l-4.5-4H4z'), path('M15.5 9.5l5 5M20.5 9.5l-5 5')],
  skip: [path('M6 5.5v13l9-6.5z'), path('M18 5.5v13')],
  // The Społeczność's list: the chat, the Ranking, the Gildie, the Upominek
  // and the chat's light muted.
  chat: [path('M4 5h16v11H10l-6 4.5z'), path('M8 9h8M8 12.5h5')],
  // A private message waiting (#397): an envelope.
  mail: [['rect', { x: 3.5, y: 6, width: 17, height: 12, rx: 1.5 }], path('M4.5 7.5l7.5 5.5 7.5-5.5')],
  // Niebo życzeń (newyear.js): a firework's burst.
  firework: [path('M12 3.5v4.5M12 16v4.5M3.5 12H8M16 12h4.5M6 6l3.2 3.2M14.8 14.8L18 18M18 6l-3.2 3.2M9.2 14.8L6 18')],
  trophy: [path('M8 3.5h8V9a4 4 0 0 1-8 0z'), path('M8 5.5H4.5c0 3 1.5 4.8 3.7 5M16 5.5h3.5c0 3-1.5 4.8-3.7 5'), path('M12 13v3.5M9 20.5h6M10 16.5h4v4h-4z')],
  banner: [path('M6 21V3'), path('M6 4h12l-3 4 3 4H6')],
  // What the player may change here: the guild's crest (crest-window.js).
  pencil: [path('M4 20l1-4.2L16.2 4.6a1.6 1.6 0 0 1 2.3 0l.9.9a1.6 1.6 0 0 1 0 2.3L8.2 19z'), path('M14 7l3 3')],
  // What can be done with a post (threads.js): three dots.
  more: [solid('M3.8 12a1.7 1.7 0 1 0 3.4 0a1.7 1.7 0 1 0-3.4 0z'), solid('M10.3 12a1.7 1.7 0 1 0 3.4 0a1.7 1.7 0 1 0-3.4 0z'), solid('M16.8 12a1.7 1.7 0 1 0 3.4 0a1.7 1.7 0 1 0-3.4 0z')],
  // [Autorski Wgląd]
  // „Autorski Wgląd” (screens/insight-pass.js): the author's quill over a written
  // line and a ballot going into its box.
  quill: [path('M20.5 3.5c-6.7.5-11.3 3.2-12.7 8.7-.4 1.5-.3 2.9.1 4.1 1.2.3 2.7.3 4.1-.1 1.4-.4 2.6-1 3.7-1.9l-1.9-.8 3.4-.7c1.7-2.2 2.9-5.3 3.3-9.3z'), path('M4 20.5L14.7 9.3'), path('M11 20.5h8')],
  ballot: [path('M3.5 13h17v7.5h-17z'), path('M7 13V4h10v9'), path('M9.6 8.4l1.9 1.9 3.3-3.7')],
  // [/Autorski Wgląd]
  // A champion's floor on the Wieże's board (tower-board.js): a crown of
  // three points over its band.
  crown: [path('M4.5 16.5L3 7.5l5 4.2 4-6.7 4 6.7 5-4.2-1.5 9z'), path('M4.5 19.5h15')],
  // The Sława of the characters (screens/fame.js): a five-pointed star.
  star: [path('M12 3.3l2.2 5.9 6.4.3-5 4 1.7 6.1L12 16.1l-5.3 3.5 1.7-6.1-5-4 6.4-.3z')],
  // The Siedziba Gildii: a keep with battlements and an arched gate.
  keep: [path('M4.5 21V6h3v2.5h3V6h3v2.5h3V6h3v15z'), path('M10 21v-4a2 2 0 0 1 4 0v4'), path('M12 11.5V13'), path('M3 21h18')],
  // The siege's Drabiny and Palisady (guild-siege.js, 1379 A): a ladder's
  // two poles and its rungs; three pointed stakes bound across.
  ladder: [path('M8 3v18M16 3v18'), path('M8 7h8M8 11.5h8M8 16h8')],
  palisade: [path('M5 21V8l2-3 2 3v13M10 21V8l2-3 2 3v13M15 21V8l2-3 2 3v13'), path('M3.5 11.5h17M3.5 17h17')],
  // A snowflake (Szczodre Gody, winter-calendar.js): three lines through the
  // middle, each with a fork at both ends.
  snowflake: [path('M12 3v18M4.2 7.5l15.6 9M4.2 16.5l15.6-9'), path('M9.6 4.6 12 7l2.4-2.4M9.6 19.4 12 17l2.4 2.4M4.1 10.4l3.3-.9-.9-3.3M19.9 13.6l-3.3.9.9 3.3M4.1 13.6l3.3.9-.9 3.3M19.9 10.4l-3.3-.9.9-3.3')],
  gift: [['rect', { x: 4, y: 10.5, width: 16, height: 10, rx: 1 }], path('M3 7h18v3.5H3z'), path('M12 7v13.5'), path('M12 7c-1.5-3.5-5.5-4.2-5.5-1.6C6.5 7 10 7 12 7zM12 7c1.5-3.5 5.5-4.2 5.5-1.6C17.5 7 14 7 12 7z')],
  bell: [path('M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 2h-15z'), path('M10 20.5a2 2 0 0 0 4 0')],
  swap: [path('M4 8h14M14.5 4.5L18 8l-3.5 3.5'), path('M20 16H6M9.5 12.5L6 16l3.5 3.5')],
  // The Skrzynia Gildii (guild-chest.js): a chest with a rounded lid, its
  // band and its lock.
  coffer: [path('M3.5 10.5V9c0-2.5 2-4.5 4.5-4.5h8c2.5 0 4.5 2 4.5 4.5v1.5'), ['rect', { x: 3.5, y: 10.5, width: 17, height: 9.5, rx: 1 }], path('M3.5 14h17'), path('M10.5 12.5h3v3.5h-3z')],
  check: [path('M5 12.5l4.5 4.5L19 7.5')],
  // A favourite item's star (screens/character.js), filled in by CSS.
  star: [path('M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z')],
  'bell-off': [path('M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 2h-15z'), path('M10 20.5a2 2 0 0 0 4 0'), path('M3.5 3.5l17 17')],
  tent: [path('M2.5 20L12 4l9.5 16'), path('M2.5 20h19'), path('M9 20l3-6 3 6'), path('M12 4l1.5-2')],
  hammer: [path('M13 4.5l6.5 6.5-2.5 2.5L10.5 7z'), path('M12 9L4 17l3 3 8-8')],
  // A tied pouch: the materials and parts of the Stół rozbiórki.
  pouch: [
    path('M9.5 7.5L8 4h8l-1.5 3.5'),
    path('M8.5 7.5h7'),
    path('M9.5 7.5C6 9.5 4 13 4 16.5 4 19.5 7 21 12 21s8-1.5 8-4.5c0-3.5-2-7-5.5-9'),
    path('M12 7.5v2.5'),
  ],
  // A phone with an arrow into it: install as an app.
  install: [['rect', { x: 6, y: 2.5, width: 12, height: 19, rx: 2 }], path('M12 6.5v8M8.8 11.5l3.2 3.2 3.2-3.2'), path('M10.5 18.5h3')],
  // A shopping bag with a play sign: the game in the Sklep Play.
  'store-play': [path('M4.5 8.5h15l-1.2 11.2a1.5 1.5 0 0 1-1.5 1.3H7.2a1.5 1.5 0 0 1-1.5-1.3z'), path('M9 8.5V7a3 3 0 0 1 6 0v1.5'), path('M10.5 12.2v5.6l4.6-2.8z')],

  // Camp resources (gold has the coin)
  logs: [circle(7.5, 16, 3.5), circle(16.5, 16, 3.5), circle(12, 8.5, 3.5), circle(12, 8.5, 1), circle(7.5, 16, 1), circle(16.5, 16, 1)],
  stone: [path('M3.5 18.5l2.5-7 5.5-5 6 2.5 3 6-1.5 3.5z'), path('M6 11.5l5 3.5 9-0.5')],
  ore: [path('M3.5 18.5l2.5-7 5.5-5 6 2.5 3 6-1.5 3.5z'), circle(10, 12.5, 1.2), circle(14.5, 10, 1.2), circle(13.5, 15.5, 1.2)],

  // Equipment slots
  head: [path('M4 16c0-5 3.6-9 8-9s8 4 8 9'), path('M4 16h16v3H4z'), path('M12 7V4')],
  amulet: [path('M6 3c0 6 3 9 6 9s6-3 6-9'), circle(12, 16, 4)],
  chest: [path('M8 3l4 3 4-3 4 3-2 5v10H6V11L4 6z'), path('M12 6v15')],
  hands: [path('M7 21v-6L5 10l2-1 2 3V6a1.5 1.5 0 0 1 3 0v4V5a1.5 1.5 0 0 1 3 0v5V7a1.5 1.5 0 0 1 3 0v8l-2 6z')],
  feet: [path('M8 3h5v10l6 3a2 2 0 0 1 1 2v2H6v-5z'), path('M6 20h14')],
  weapon: [path('M18 3h3v3L10.5 16.5l-3-3z'), path('M5.5 12.5l6 6'), path('M7 17l-3.5 3.5')],
  offhand: [path('M12 3l7 3v5c0 5-3 8.2-7 10-4-1.8-7-5-7-10V6z')],
  ring: [circle(12, 14, 6), path('M9 6l3-3 3 3-3 3z')],
  // Rybołówstwo's fish (1057): a body, its tail and an eye.
  fish: [path('M3 12c2.5-3.6 6.2-5.2 10-4.6 2.3.4 4 1.8 5 4.6-1 2.8-2.7 4.2-5 4.6-3.8.6-7.5-1-10-4.6z'), path('M18 12l3-3.5v7z'), circle(8, 11, 0.9)],
  // Gotowanie's pot (1059): a pot with its lid and steam over it.
  pot: [path('M4 11h16v3a6 6 0 0 1-6 6h-4a6 6 0 0 1-6-6z'), path('M3 11h18'), path('M10 8h4'), path('M9 4c0 1 1 1 1 2M13 3c0 1 1 1 1 2')],
  // Rolnictwo's sprout (1058): a stem with two leaves over the ground.
  // The oak of the Osada's board: its crown over the trunk.
  tree: [path('M8 15a4 4 0 0 1-1.6-7.6A5.6 5.6 0 0 1 17.2 6.6 4.3 4.3 0 0 1 16.4 15z'), path('M12 21v-9'), path('M12 16.5l2.8-2.7'), path('M8.5 21h7')],
  sprout: [path('M12 21v-9'), path('M12 12c0-4 2.8-7 7-7 0 4.2-3 7-7 7z'), path('M12 14.5c0-3.2-2.4-5.5-6-5.5 0 3.2 2.4 5.5 6 5.5z'), path('M6 21h12')],
  talisman: [path('M12 21c-5-4-7-9-4-15 1 3 4 4 4 4s3-1 4-4c3 6 1 11-4 15z'), path('M12 10v9')],

  // Talia Systemu's cards (cards.js): their Życie by their Atak's sword.
  heart: [path('M12 20s-7.5-4.6-7.5-10.2A4.2 4.2 0 0 1 12 7.3a4.2 4.2 0 0 1 7.5 2.5C19.5 15.4 12 20 12 20z')],

  // Item bases that look different from their slot
  sword: [path('M18 3h3v3L10.5 16.5l-3-3z'), path('M5.5 12.5l6 6'), path('M7 17l-3.5 3.5')],
  axe: [path('M4 20L15.5 8.5'), path('M12 6c3-3 6.5-3 8.5-1-1 3.5-3.5 5.5-6.5 6.5z')],
  dagger: [path('M16 4h4v4l-6 6-4-4z'), path('M8 12l4 4'), path('M9.5 14.5L5 19')],
  bow: [path('M6 3c8 3 8 15 0 18'), path('M6 3v18'), path('M6 12h14M17 9l3 3-3 3')],
  staff: [path('M5 21L16.5 7.5'), circle(18, 5.5, 2.5), path('M14.5 3l-1-1M22 9l-1-1')],
  aspergillum: [path('M4.5 19.5l8.5-8.5'), circle(16.5, 7.5, 4), path('M15 6h.01M18 7.5h.01M16 9.5h.01')],
  shield: [path('M12 3l7 3v5c0 5-3 8.2-7 10-4-1.8-7-5-7-10V6z')],
  quiver: [path('M8 8h8l-1 13H9z'), path('M10 8V3M12 8V2M14 8V3')],
  focus: [path('M12 3l5 6-5 12-5-12z'), path('M7 9h10')],
  hood: [path('M5 20c0-8 3-15 7-15s7 7 7 15'), path('M9 20c0-4 1.3-7 3-7s3 3 3 7')],

  // Monster families
  beast: [circle(7.5, 8.5, 1.8), circle(12, 6, 1.8), circle(16.5, 8.5, 1.8), path('M7 16.5c0-3 2.4-5 5-5s5 2 5 5c0 2-2 3-5 3s-5-1-5-3z')],
  bird: [path('M3 12.5c4-1 6.5-4.5 9.5-4.5 3.5 0 5.5 2.5 8.5 2.5-2 2.5-4.5 3.5-7.5 3.5l-3 5-1-5c-3 0-5-.5-6.5-1.5z')],
  snake: [path('M5 18.5c2.5 2 7 1.5 7.5-1.5S8 13 8.5 10s5.5-3.5 7-1.5'), path('M15.5 8.5c1-2 3.5-2.5 4.5-1')],
  spider: [circle(12, 14, 3), circle(12, 8.5, 2), path('M9.3 12.5L4 9M9 14.5H3M9.5 16.5L5 20M14.7 12.5L20 9M15 14.5h6M14.5 16.5L19 20')],
  spirit: [path('M12 3c3 4 6 6.5 6 10.5a6 6 0 0 1-12 0c0-2.2 1-3.5 2-4.5 0 2 1 3 2 3 0-3 0-6 2-9z')],
  // The Szczelina of Najazdy (invasions.js): a jagged crack in the air.
  rift: [path('M13.5 2.5 9 9l2.5 1.5-4 4.5 3 1L8 21.5l8.5-8-3-1.5 4-5-3.5-1z')],
  flask: [path('M10 3h4M10.5 3v5L6 17a2.6 2.6 0 0 0 2.3 4h7.4a2.6 2.6 0 0 0 2.3-4l-4.5-9V3'), path('M7.6 14h8.8')],
  insect: [
    path('M12 8.5c1.9 0 3 1.6 3 4.5s-1.1 6-3 6-3-3.1-3-6 1.1-4.5 3-4.5z'),
    path('M9.3 12.5h5.4M9.4 15.5h5.2'),
    path('M11 8.6C9 6 6 5.5 4.5 7s.5 3.5 4.7 3.6M13 8.6C15 6 18 5.5 19.5 7s-.5 3.5-4.7 3.6'),
    circle(12, 6.5, 1.5),
  ],
};

export const SLOT_ICONS = {
  head: 'head',
  amulet: 'amulet',
  chest: 'chest',
  hands: 'hands',
  feet: 'feet',
  weapon: 'weapon',
  offhand: 'offhand',
  ring: 'ring',
  talisman: 'talisman',
  core: 'core',
};

export const CLASS_ICONS = {
  warrior: 'sword',
  archer: 'bow',
  mage: 'staff',
  cleric: 'aspergillum',
  shadow: 'dagger',
};

// The icon of an item: its base when it has its own, otherwise its slot.
export const itemIcon = (item) => (ICONS[item.base] ? item.base : SLOT_ICONS[item.slot] ?? 'unknown');

export const RESOURCE_ICONS = {
  gold: 'coin',
  wood: 'logs',
  stone: 'stone',
  'iron-ore': 'ore',
};

// Punkty Systemu, the premium currency of the account.
export const SYSTEM_POINTS_ICON = 'core';
