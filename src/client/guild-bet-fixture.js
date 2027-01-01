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
  hunts: { name: 'Piekielne łowy', art: ['monsters/burning-skull', 48], bonus: 50, part: 165, task: 'pokonajcie', forms: ['stwora', 'stwory', 'stworów'], small: 'Drobnym drukiem: liczą się tylko Piekielne wyprawy.' },
  herbs: { name: 'Zielnik wiedźmy', art: ['materials/witch-pouch', 32], bonus: 25, part: 115, task: 'zbierzcie', forms: ['zioło', 'zioła', 'ziół'], small: 'Bez haczyka. Naprawdę.', goal: '1380 ziół', votes: 5, mine: true },
  night: { name: 'Nocna zmiana', art: ['minerals/star-ore', 32], bonus: 50, small: 'Liczy się tylko to, co wykopiecie nocą.', goal: '960 minerałów', votes: 3 },
  circles: { name: 'Siedem kręgów', art: ['journal/labyrinth', 48], bonus: 100, small: 'Pierwszy poziom się nie liczy.', goal: '84 poziomy Labiryntu', votes: 4 },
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

/** The player's stake: from the least to what eight hours of expeditions bring on its level. */
export const STAKE = { least: 100, most: 17000 };
/** What lies on the table before the player signs. */
export const POT = 148000;
/** What came of last week's bet, the hunts: `done` where it was won, with the guild's Sława for
    it, and how many it fell short of where it was lost. */
export const LAST = { done: 2203, fame: 100, missing: 214 };

/** What the Czart says, by the state of the page. */
export const SAYS = {
  stawki: 'Siadajcie do stołu. Złoto kładźcie tutaj, podpis obok.',
  zaklad: 'Idzie wam lepiej, niż myślałem. Nie podoba mi się to.',
  wygrana: 'Niech będzie. Zabierajcie to złoto, zanim się rozmyślę.',
  przegrana: 'Miło się z wami robi interesy.',
};

/** The idea in eight sentences (`zasady`), each with a picture. */
export const RULES = [
  { name: 'Trzy cyrografy', art: 'materials/cyrograf', text: 'Czart co tydzień kładzie na stół trzy zakłady. Gildia głosuje, który przyjmie na następny tydzień.' },
  { name: 'Twoje złoto', art: 'icons/gold', text: 'Od poniedziałku do czwartku stawiasz, ile chcesz, albo nic. Na\u00a0150. poziomie najwięcej 17 000 zł.' },
  { name: 'Wspólny cel', art: 'ways/alliance', text: 'Każdy podpis dokłada do celu swoją część. 13 osób po 165 stworów to razem 2145.' },
  { name: 'Trzy dni', art: 'icons/time-points', text: 'Od piątku do niedzieli liczy się to, co zrobią ci, którzy podpisali. Kto zrobi więcej, nadrabia za innych.' },
  { name: 'Drobny druk', art: 'materials/twardowski-quill', text: 'Trudniejszy zakład ma haczyk, na przykład liczą się tylko Piekielne wyprawy.' },
  { name: 'Wygrana', art: 'labyrinth/room-treasure', text: 'Odzyskujesz stawkę i zgarniasz nawiązkę: 25%, 50% albo 100%. Z 17 000 zł robi się 25 500 zł.' },
  { name: 'Przegrana', art: 'materials/cursed-coin', text: 'Wystarczy, że zabraknie jednego stwora, a Czart zabiera wszystko, co leży na stole.' },
  { name: 'Bez wykrętów', art: 'materials/weight-of-truth', text: 'Kto podpisał i nic nie zrobił, po wygranej odzyska samą stawkę, bez nawiązki.' },
];
