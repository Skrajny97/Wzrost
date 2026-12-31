// MAKIETA: the made-up guild behind guild-people.js (?makieta=ludzie), nothing of
// it from the server. Fourteen invented people with old Slavic names, no player's;
// one has the longest name the game lets anybody have. The words are the mock-up's,
// in Polish alone.

const [MINUTE, HOUR] = [60000, 3600000];
// Thursday 14 January 2027, 18:40 in Poland.
export const NOW = Date.UTC(2027, 0, 14, 17, 40);
const day = (year, month, date, hour = 12, minute = 0) => Date.UTC(year, month - 1, date, hour - 1, minute);

export const GUILD = { size: 30, waiting: 2 };
/** Own ranks a guild may have besides its four standing ones. */
export const OWN_RANKS = 6;

/** What a rank may do: every one a tick in its window. */
export const RIGHTS = [
  { id: 'chest', name: 'Skrzynia Gildii', line: 'Bierze to, co jest dla wszystkich', art: 'icons/gate-chest' },
  { id: 'forum', name: 'Forum', line: 'Zakłada tematy i odpowiada', art: 'journal/all' },
  { id: 'recruit', name: 'Rekrutacja', line: 'Zaprasza i przyjmuje zgłoszenia', art: 'laboratory/recruitment' },
  { id: 'remove', name: 'Usuwanie', line: 'Usuwa Członków i Nowicjuszy', art: 'guild-court/gate' },
  { id: 'notices', name: 'Ogłoszenia', line: 'Pisze ogłoszenia dla gildii', art: 'guild-notice/trial-order' },
  { id: 'order', name: 'Porządek', line: 'Przypina i usuwa tematy na Forum', art: 'keeper/care-clean' },
  { id: 'crest', name: 'Herb i opis', line: 'Zmienia herb i opis gildii', art: 'icons/land-banner' },
  { id: 'rally', name: 'Zbiórki', line: 'Wyznacza godzinę zbiórki', art: 'icons/rally-horn' },
  { id: 'siege', name: 'Oblężenia', line: 'Wystawia czempionów', art: 'ways/duels' },
  { id: 'laboratory', name: 'Laboratorium', line: 'Wskazuje, na co wpłacać najpierw', art: 'guild-court/laboratory' },
  { id: 'council', name: 'Dowództwo', line: 'Czyta i pisze na czacie dowództwa', art: 'ways/company' },
];
const ALL = RIGHTS.map(({ id }) => id);

/** The wax seals to choose from, one to a rank. */
export const SEALS = [
  { id: 'merchants', name: 'waga', art: 'orders/seal-merchants' },
  { id: 'hunters', name: 'wilk', art: 'orders/seal-hunters' },
  { id: 'smiths', name: 'młot', art: 'orders/seal-smiths' },
  { id: 'weles', name: 'tur', art: 'guild-notice/seal-weles' },
  { id: 'herbalists', name: 'liść', art: 'orders/seal-herbalists' },
  { id: 'perun', name: 'topory', art: 'guild-notice/seal-perun' },
  { id: 'swarog', name: 'kowadło', art: 'guild-notice/seal-swarog' },
  { id: 'mokosz', name: 'kłos', art: 'guild-notice/seal-mokosz' },
];

/**
 * The ranks, from the highest. The four standing ones (`standing`) are in every
 * guild and keep their names; `sum`: what the rank may do, in a few words.
 */
export const RANKS = [
  { id: 'leader', name: 'Lider', standing: true, may: ALL, sum: 'Może wszystko. Tylko on nadaje rangi' },
  { id: 'deputy', name: 'Zastępca', seal: 'smiths', standing: true, may: ALL, sum: 'Wszystko poza nadawaniem rang' },
  { id: 'treasurer', name: 'Skarbnik', seal: 'merchants', may: ['chest', 'forum', 'laboratory', 'notices'], sum: 'Laboratorium i ogłoszenia' },
  { id: 'tactician', name: 'Taktyk', seal: 'hunters', may: ['chest', 'forum', 'rally', 'siege', 'council'], sum: 'Zbiórki, Oblężenia, Dowództwo' },
  { id: 'veteran', name: 'Weteran', seal: 'herbalists', may: ['chest', 'forum', 'recruit'], sum: 'Rekrutacja' },
  { id: 'member', name: 'Członek', standing: true, may: ['chest', 'forum'], sum: 'Skrzynia Gildii i Forum' },
  { id: 'novice', name: 'Nowicjusz', standing: true, may: ['forum'], sum: 'Tylko Forum, przez\u00a03\u00a0dni' },
];

const person = (name, rank, look, level, joined, away, fame, more = {}) => {
  const [classId, appearance, skin, evolution, className] = look;
  return { name, rank, classId, appearance, skin, evolution, className, level, joined, seen: NOW - away, online: away === 0, fame, ...more };
};
/** In the order of their ranks; `away`: how long since each was in the game. */
export const PEOPLE = [
  person('Stanimir', 'leader', ['warrior', 'male', 'tan', 'world-shield', 'Tarcza Świata'], 212, day(2026, 10, 14), 0, 268, { own: true }),
  person('Witosława', 'deputy', ['archer', 'female', 'light', 'star-lord', 'Pani Gwiazd'], 206, day(2026, 10, 14), 0, 241),
  person('Gniewomir', 'deputy', ['shadow', 'male', 'pale', 'navia-king', 'Król Nawii'], 188, day(2026, 10, 20), 84 * MINUTE, 176),
  person('Zbysława', 'treasurer', ['cleric', 'female', 'golden', 'archangel', 'Archanioł'], 171, day(2026, 10, 28), 0, 206),
  person('Radogost', 'tactician', ['warrior', 'male', 'brown', 'ravager', 'Burzyciel'], 174, day(2026, 11, 9), 0, 214),
  person('Niegosława', 'veteran', ['shadow', 'female', 'pale', 'dark-prince', 'Księżna Ciemności'], 160, day(2026, 11, 2), 26 * HOUR, 142),
  person('Ziemowit', 'veteran', ['archer', 'male', 'tan', 'thunderer', 'Gromowładny'], 155, day(2026, 11, 5), 9 * HOUR, 118),
  person('Lubomira', 'member', ['mage', 'female', 'light', 'elder-druid', 'Pradruidka'], 179, day(2026, 11, 12), 0, 198),
  person('Wszechświętosławomir', 'member', ['cleric', 'male', 'light', 'heaven-avenger', 'Mściciel Niebios'], 168, day(2026, 11, 18), 132 * MINUTE, 187),
  person('Dobrosława', 'member', ['mage', 'female', 'dark', 'frost-monarch', 'Lodowa Królowa'], 149, day(2026, 11, 30), 0, 131),
  person('Sulisław', 'member', ['mage', 'male', 'light', 'elemental-avatar', 'Awatar Żywiołów'], 141, day(2026, 12, 6), 50 * HOUR, 44),
  person('Bogna', 'member', ['warrior', 'female', 'golden', 'arena-legend', 'Legenda Areny'], 133, day(2026, 12, 14), 3 * HOUR, 87),
  person('Mścisław', 'member', ['archer', 'male', 'tan', 'master-hunter', 'Mistrz Łowów'], 118, day(2026, 12, 27), 170 * HOUR, 0),
  person('Unisława', 'novice', ['cleric', 'female', 'light', 'priest', 'Kapłanka'], 64, day(2027, 1, 12, 20), 36 * MINUTE, 36),
];

/** The card's squares, each with its picture. */
export const TILES = [
  { id: 'den', name: 'Leże Bestii', art: 'ways/bosses' },
  { id: 'trials', name: 'Próby', art: 'guild-notice/trial-order' },
  { id: 'conquest', name: 'Podbój', art: 'icons/land-banner' },
  { id: 'gate', name: 'Brama', art: 'ways/teams' },
  { id: 'siege', name: 'Oblężenie', art: 'ways/tower' },
  { id: 'gifts', name: 'Wpłaty', art: 'icons/gold' },
  { id: 'help', name: 'Pomoc', art: 'icons/guild-help' },
  { id: 'chest', name: 'Skrzynia', art: 'icons/gate-chest' },
];

/** What a member gives to the Laboratorium. */
export const GIFTS = { gold: 'Złoto', wood: 'Drewno', stone: 'Kamień', 'iron-ore': 'Ruda żelaza' };

/** Since when the game counts each of them, said under „Od początku”. */
export const SINCE = {
  fame: '2 listopada',
  den: '4 stycznia',
  trials: '2 listopada',
  conquest: '2 grudnia',
  gate: '21 grudnia',
  siege: '3 grudnia',
  gifts: '13 listopada',
  help: '19 listopada',
  chest: '4 stycznia',
};

// What each did, this week and from the start, as shares of the most there was to do.
const WEEK_MOST = { den: 12, trials: 10, conquest: 12, gate: 4, siege: 17 };
const ALL_MOST = { den: 33, trials: 145, conquest: 132, gate: 21, siege: 102 };
const made = (index, share) => {
  const of = (most, step) => Math.max(0, Math.min(most, Math.round(most * share - ((index * step) % 3))));
  const count = (most, factor) => Object.fromEntries(Object.entries(most).map(([id, all], at) => [id, factor === 1 ? [of(all, at + 1), all] : [Math.round(all * share)]]));
  return { week: count(WEEK_MOST, 1), all: count(ALL_MOST, 2) };
};

/** One person's card: the numbers of `week` and `all`, and what it did lately. */
export function cardOf(one) {
  const index = PEOPLE.indexOf(one);
  const share = one.fame / 268;
  const { week, all } = made(index, share);
  const gold = Math.round(1850000 * share);
  const places = [...PEOPLE].sort((a, b) => b.fame - a.fame);
  return {
    week: { fame: one.fame, place: places.indexOf(one) + 1, ...week, damage: Math.round(6400000 * share) * week.den[0], gifts: { gold, wood: Math.round(6200 * share), stone: Math.round(4800 * share), 'iron-ore': Math.round(2600 * share) }, help: Math.round(20 * share), chest: { put: Math.round(15 * share), took: Math.max(0, 9 - Math.round(4 * share)) } },
    all: { fame: one.fame * 11 + 32, place: places.indexOf(one) + 1, ...all, damage: Math.round(6100000 * share) * all.den[0], gifts: { gold: gold * 13, wood: Math.round(74000 * share), stone: Math.round(58000 * share), 'iron-ore': Math.round(31000 * share) }, help: Math.round(180 * share), chest: { put: Math.round(41 * share), took: Math.round(22 * share) } },
    ...(CARDS[one.name] ?? {}),
    lines: LINES.map((line) => ({ ...line, ...(line.kind === 'rank' && { text: `Nowa ranga: ${RANKS.find(({ id }) => id === one.rank).name}` }) })).filter((line) => line.kind !== 'rank' || !['member', 'novice'].includes(one.rank)),
  };
}

// The one the pictures show, by hand.
const CARDS = {
  Radogost: {
    week: {
      fame: 214,
      place: 3,
      den: [11, 12],
      trials: [9, 10],
      conquest: [12, 12],
      gate: [3, 4],
      siege: [13, 17],
      damage: 68412950,
      gifts: { gold: 1250000, wood: 4200, stone: 3600, 'iron-ore': 1850 },
      help: 18,
      chest: { put: 12, took: 7 },
    },
    all: {
      fame: 2386,
      place: 4,
      den: [31],
      trials: [112],
      conquest: [121],
      gate: [19],
      siege: [88],
      damage: 192640800,
      gifts: { gold: 18437500, wood: 61400, stone: 48250, 'iron-ore': 27900 },
      help: 146,
      chest: { put: 31, took: 16 },
    },
  },
};

const today = (hour, minute) => day(2027, 1, 14, hour, minute);
const RARITY = { epic: '#a87fd6', legendary: '#e0a03c', unique: '#5fa3d6' };
// Lately, the newest first. `kind`: the square it belongs to, or none.
const LINES = [
  { kind: 'chest', at: today(17, 52), text: 'Ze Skrzyni:', name: 'Topór Peruna +6', color: RARITY.legendary, art: 'items/perun-axe' },
  { kind: 'den', at: today(17, 20), text: 'Leże Bestii: 3 ataki' },
  { kind: 'conquest', at: today(12, 5), text: 'Podbój: Kopalnia II' },
  { kind: 'trials', at: day(2027, 1, 13, 21, 14), text: 'Próba: 12 walk na Arenie' },
  { kind: 'chest', at: day(2027, 1, 13, 20, 31), text: 'Do Skrzyni:', name: 'Tarcza Lecha +4', color: RARITY.epic, art: 'items/lech-shield' },
  { kind: 'chest', at: day(2027, 1, 12, 9, 47), text: 'Do Skrzyni:', name: 'Kwarc ×40', art: 'minerals/quartz' },
  { kind: 'rank', at: day(2027, 1, 11, 19, 3), text: 'Nowa ranga' },
  { kind: 'chest', at: day(2027, 1, 11, 8, 16), text: 'Ze Skrzyni:', name: 'Hełm Mieszka +5', color: RARITY.unique, art: 'items/mieszko-helmet' },
];
