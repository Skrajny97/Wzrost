// MAKIETA: the made-up weeks behind guild-bet.js (?makieta=czart), nothing of them from the
// server: the Czart's contracts, who signed and what each has done. The people are those
// invented for the guild's last mock-up, no player's. The words are the mock-up's, in Polish
// alone.

/**
 * The contracts. `part`: how much of the goal one who signs takes on; `bonus`: what a bet won
 * adds to the stake, in percent; `art`: a picture of the game and its size; `small`: the small
 * print. Of the vote's three also how much it comes to in all (`goal`) and the `votes`.
 */
export const DEEDS = {
  hunts: { name: 'Piekielne łowy', art: ['monsters/burning-skull', 48], bonus: 100, part: 165, task: 'pokonajcie', forms: ['stwora', 'stwory', 'stworów'], small: 'Drobnym drukiem: liczą się tylko stwory z Piekielnych wypraw.' },
  herbs: { name: 'Zielnik wiedźmy', art: ['materials/witch-pouch', 32], bonus: 50, part: 115, task: 'zbierzcie', forms: ['zioło', 'zioła', 'ziół'], small: 'Bez haczyka. Naprawdę.', goal: '115 ziół', votes: 5, mine: true },
  night: { name: 'Nocna zmiana', art: ['minerals/star-ore', 32], bonus: 100, small: 'Liczy się tylko to, co wykopiecie nocą.', goal: '80 minerałów', votes: 3 },
  circles: { name: 'Siedem kręgów', art: ['journal/labyrinth', 48], bonus: 200, small: 'Pierwszy poziom się nie liczy.', goal: '7 poziomów Labiryntu', votes: 4 },
};
/** Those of the vote for the next week; the one with the most votes leads. */
export const OFFERS = ['herbs', 'night', 'circles'];

const person = (name, look, done, more = {}) => {
  const [classId, appearance, skin, evolution] = look;
  return { name, classId, appearance, skin, evolution, done, ...more };
};
/** Who signed, with what each has done by Saturday evening, the most first. */
export const SIGNED = [
  person('Radogost', ['warrior', 'male', 'brown', 'ravager'], 210),
  person('Witosława', ['archer', 'female', 'light', 'star-lord'], 188),
  person('Lubomira', ['mage', 'female', 'light', 'elder-druid'], 171),
  person('Stanimir', ['warrior', 'male', 'tan', 'world-shield'], 149, { own: true }),
  person('Zbysława', ['cleric', 'female', 'golden', 'archangel'], 132),
  person('Gniewomir', ['shadow', 'male', 'pale', 'navia-king'], 118),
  person('Wszechświętosławomir', ['cleric', 'male', 'light', 'heaven-avenger'], 96),
  person('Ziemowit', ['archer', 'male', 'tan', 'thunderer'], 84),
  person('Niegosława', ['shadow', 'female', 'pale', 'dark-prince'], 63),
  person('Dobrosława', ['mage', 'female', 'dark', 'frost-monarch'], 51),
  person('Bogna', ['warrior', 'female', 'golden', 'arena-legend'], 32),
  person('Sulisław', ['mage', 'male', 'light', 'elemental-avatar'], 18),
  person('Mścisław', ['archer', 'male', 'tan', 'master-hunter'], 0),
];

/** The player's stake: from the least to what three days of expeditions bring on its level (the
    author of the first eight hours: „Powinny być wyższe stawki albo wyższy zysk z tego”). */
export const STAKE = { least: 1000, most: 173000 };
/** What lies on the table before the player signs. */
export const POT = 1460000;
/** What came of last week's bet, the hunts: `done` where it was won, with the guild's Sława for
    it, and how many it fell short of where it was lost. */
export const LAST = { done: 2203, fame: 200, missing: 214 };

/** What the Czart says, by the state of the page. */
export const SAYS = {
  stawki: 'Siadajcie do stołu. Złoto kładźcie tutaj, podpis obok.',
  zaklad: 'Idzie wam lepiej, niż myślałem. Nie podoba mi się to.',
  wygrana: 'Niech będzie. Zabierajcie to złoto, zanim się rozmyślę.',
  przegrana: 'Miło się z wami robi interesy.',
};

/** How it works, in eight steps (`zasady` and „Jak to działa?”), each with a picture. Written
    anew after the author turned the first down (1.01.2027: „Bardzo nienaturalnie napisane, pełno
    jakichś błędów stylistycznych językowych i kalek z angielskiego ja nic nie rozumiem”). */
export const RULES = [
  { name: 'Wybór zakładu', art: 'materials/cyrograf', text: 'Co tydzień Czart ma dla Was trzy zakłady. Głosujecie, który przyjąć, a w poniedziałek rusza ten, który zebrał najwięcej głosów.' },
  { name: 'Twoja stawka', art: 'icons/gold', text: 'Do czwartku możesz postawić swoje złoto. Nikt Cię nie zmusza, a ile postawisz, to Twoja sprawa.' },
  { name: 'Trzy dni', art: 'icons/time-points', text: 'Od piątku do niedzieli robicie to, o co się założyliście. Na przykład w trzynaście osób macie pokonać 2145 stworów.' },
  { name: 'Liczy się suma', art: 'ways/alliance', text: 'Wychodzi po 165 stworów na osobę, ale jeśli ktoś nie ma czasu, reszta może zrobić to za niego.' },
  { name: 'Wygrana', art: 'labyrinth/room-treasure', text: 'Czart oddaje Ci złoto i dokłada do niego: połowę za łatwy zakład, drugie tyle za średni, a dwa razy tyle za trudny.' },
  { name: 'Przegrana', art: 'materials/cursed-coin', text: 'Czart zgarnia wszystko, co postawiliście, nawet jeśli zabrakło jednego stwora.' },
  { name: 'Haczyk', art: 'materials/twardowski-quill', text: 'Trudniejsze zakłady mają haczyk dopisany drobnym drukiem. Na przykład liczą się tylko stwory z Piekielnych wypraw.' },
  { name: 'Jazda na gapę', art: 'materials/weight-of-truth', text: 'Kto postawił złoto, ale nic nie zrobił, po wygranej dostanie z powrotem tylko to, co postawił.' },
];
