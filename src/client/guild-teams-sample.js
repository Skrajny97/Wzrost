// The mock-ups of the Brama Wypraw with teams, roles and a leader (3705;
// DECISIONS.md, „Mapa za Bramą: drużyny z rolami, dowódcą i własną
// wyprawą”; guild-teams.js): the words of its screens and a guild made up
// for them, as the server's answer would tell of it. Nothing here is asked
// of a server. Once the author accepts the screens, the words go to
// data/guilds.json in both languages and the rest comes from the server.
//
// Which moment shows is named in the address, before the #: /?brama=leader.

export const WORDS = {
  // Under the page's name.
  line: 'Wyprawy drużyn Twojej gildii',
  heart: 'Serce mapy',
  heartWhen: 'niedziela, 20:00',
  // A team's five seats, and what a free one says.
  roles: { guard: 'obrońca', healer: 'uzdrowiciel', attack: 'atakujący' },
  free: { mine: 'dla Ciebie', guard: 'dla Wojownika', healer: 'dla Kleryka', attack: 'wolne', lacking: 'brakuje' },
  leader: { male: 'dowódca', female: 'dowódczyni' },
  levels: 'poz. {from}–{to}',
  // How far a team has got; not "miejsc", which a five has too.
  passed: 'droga: {done} z {all}',
  // A: the guild's teams, for who has none.
  find: { title: 'Znajdź drużynę', text: 'Co dzień drużyna wyrusza w kolejne miejsce, a za wygraną zgarniesz skrzynię. W niedzielę wszystkie drużyny razem zaatakują bossa.' },
  apply: 'Zgłoś się',
  applied: 'Zgłoszenie wysłane. Jeśli dowódca nie odpowie, wejdziesz do drużyny o północy.',
  undo: 'Cofnij zgłoszenie',
  others: 'Pozostałe drużyny',
  back: 'wróci o {until}',
  tooLow: 'za nisko dla Ciebie',
  found: { text: 'Możesz też założyć własną drużynę i nią dowodzić.', button: 'Załóż drużynę' },
  // A guild that cannot make a team (rule 10).
  small: { title: 'Jeszcze nie możecie wyruszyć', text: 'Do wyprawy potrzeba obrońcy i uzdrowiciela. W Twojej gildii brakuje teraz Kleryka.', have: 'Kogo już macie', button: 'Zaproś do gildii' },
  // B and C: the own team.
  next: { over: 'Następne miejsce', guard: 'Strażnik: {name}', text: 'Wyprawa trwa {hours} h. Za wygraną zgarniesz skrzynię.' },
  mine: 'Twoja drużyna',
  asking: 'Zgłoszenia',
  accept: 'Przyjmij',
  refuse: 'Odmów',
  chance: 'Szansa wygranej: około {percent}%',
  go: 'Wyruszamy',
  alone: 'Bez Twojego znaku drużyna wyruszy o północy.',
  lacking: { guard: 'Bez obrońcy nie wyruszycie. Może nim być każdy Wojownik.', healer: 'Bez uzdrowiciela nie wyruszycie. Może nim być każdy Kleryk.' },
  nobody: 'Nikt się jeszcze nie zgłosił. Twoją drużynę widzi cała gildia.',
  waits: '{name} da znak do wyruszenia. Jeśli tego nie zrobi, wyruszycie sami o północy.',
  leave: 'Opuść drużynę',
  way: { over: 'W drodze', until: 'Wrócicie o {until}, za {time}.', text: 'Poszły Wasze echa, więc w tym czasie możesz robić, co chcesz.' },
  vote: { title: 'Co zrobić po wygranej?', guild: 'Boss w Sercu osłabnie o {percent}%.', chest: 'Każdy z Was dostanie drugą skrzynię.' },
  // D: Sunday.
  sunday: {
    when: 'Walka dziś o 20:00, za {time}',
    text: 'Drużyny zaatakują go razem. Nie musisz być wtedy w grze.',
    weaker: 'Osłabiliście go już o {percent}%.',
    prize: 'Za wygraną zgarniesz własną nagrodę: przedmiot od epickiego do boskiego.',
    teams: 'Kto zaatakuje',
    ready: 'gotowa do walki',
    late: 'nie dotarła do Serca',
    won: '{boss} pokonany!',
    lost: '{boss} wytrzymał',
    left: 'Zostało mu {percent}% HP. Nowa mapa pojawi się o północy.',
    parts: 'Udział drużyn',
    own: 'Twoja nagroda',
    what: 'Wylosujesz przedmiot od epickiego do boskiego.',
    draw: 'Losuj nagrodę',
    drawn: 'Przedmiot jest już w Twoim plecaku.',
    great: 'Wielka skrzynia dla całej gildii',
    open: 'Otwórz',
    watch: 'Zobacz walkę',
  },
  links: ['Łupy', 'Kronika mapy', 'Zasady'],
};

// The people: the class, the form and the class level each has.
const person = (name, classId, appearance, evolution, className, level, more = {}) => ({ name, classId, appearance, evolution, className, level, skin: 'light', ...more });
const P = {
  dziwisz: person('Dziwisz', 'warrior', 'male', 'colossus', 'Kolos', 221, { mount: 'steed' }),
  unka: person('Unka', 'archer', 'female', 'marksman', 'Strzelczyni Wyborowa', 198, { skin: 'tan' }),
  jaczemir: person('Jaczemir', 'mage', 'male', 'elemental-avatar', 'Awatar Żywiołów', 205),
  cieszyrad: person('Cieszyrad', 'shadow', 'male', 'godslayer', 'Bogobójca', 214, { mount: 'horse' }),
  lutogniewa: person('Lutogniewa', 'mage', 'female', 'druid', 'Druidka', 189, { skin: 'golden' }),
  wyszomira: person('Wyszomira', 'cleric', 'female', 'prophet', 'Prorokini', 236),
  godzimir: person('Godzimir', 'warrior', 'male', 'arena-legend', 'Legenda Areny', 228, { skin: 'brown' }),
  bratumil: person('Bratumił', 'shadow', 'male', 'shadow-lord', 'Władca Cieni', 209),
  strzezka: person('Strzeżka', 'archer', 'female', 'perun-chosen', 'Wybranka Peruna', 201),
  milowit: person('Miłowit', 'mage', 'male', 'winter-lord', 'Pan Zimy', 187),
  mirogod: person('Mirogod', 'warrior', 'male', 'bastion', 'Bastion', 176),
  tomila: person('Tomiła', 'cleric', 'female', 'high-priest', 'Arcykapłanka', 181),
  goscirad: person('Gościrad', 'shadow', 'male', 'necromancer', 'Nekromanta', 169),
  dobrawka: person('Dobrawka', 'archer', 'female', 'master-hunter', 'Mistrzyni Łowów', 172),
  chwalimir: person('Chwalimir', 'warrior', 'male', 'guardian', 'Strażnik', 74),
  siemirad: person('Siemirad', 'shadow', 'male', 'assassin', 'Skrytobójca', 81),
  wiecemir: person('Więcemir', 'mage', 'male', 'elementalist', 'Elementalista', 66),
  // The small guild's.
  wszerad: person('Wszerad', 'warrior', 'male', 'barbarian', 'Barbarzyńca', 63),
  zdzisna: person('Zdzisna', 'mage', 'female', 'arcanist', 'Arkanistka', 58),
  dalewin: person('Dalewin', 'shadow', 'male', 'poisoner', 'Truciciel', 55),
};
// The player's own character: the page puts it in its seat.
const ME = 'me';

const LAND = {
  id: 'fir-forest',
  // The road is the same for every team of the guild; how far each has got
  // on it is its own.
  places: [
    { kind: 'ford', name: 'Bród', guard: { id: 'great-slug', name: 'Pomrów' } },
    { kind: 'chapel', name: 'Kapliczka' },
    { kind: 'mill', name: 'Stary Młyn', guard: { id: 'hedge-witch', name: 'Wiedźma' }, deeds: { guild: 'Otworzyć śluzę', chest: 'Wejść na strych' } },
    { kind: 'manor', name: 'Zrujnowany Dwór' },
  ],
  hours: 4,
  weaker: 3,
  boss: { id: 'twardowski', name: 'Pan Twardowski', hp: 4820000 },
};
// A team: whose it is, how many places it has passed and its five seats in
// their order: the guard's, the healer's, the three for whoever strikes; null
// for a free one.
const TEAMS = {
  dziwisz: { leader: P.dziwisz, done: 2, seats: [P.dziwisz, null, P.unka, P.jaczemir, null] },
  wyszomira: { leader: P.wyszomira, done: 1, seats: [P.godzimir, P.wyszomira, P.bratumil, P.strzezka, null] },
  milowit: { leader: P.milowit, done: 3, until: '17:40', seats: [P.mirogod, P.tomila, P.milowit, P.goscirad, P.dobrawka] },
  chwalimir: { leader: P.chwalimir, done: 1, tooLow: true, seats: [P.chwalimir, null, P.siemirad, P.wiecemir, null] },
};
const MINE = { leader: P.dziwisz, done: 2, own: true, seats: [P.dziwisz, ME, P.unka, P.jaczemir, P.cieszyrad] };
const THEIRS = { ...TEAMS.wyszomira, seats: [P.godzimir, P.wyszomira, P.bratumil, P.strzezka, P.lutogniewa] };

export const MOMENTS = {
  // A: no team yet; and a small guild without a healer.
  teams: { teams: [TEAMS.dziwisz, TEAMS.wyszomira, TEAMS.milowit, TEAMS.chwalimir] },
  small: { small: { seats: [P.wszerad, null, ME, P.zdzisna, P.dalewin] } },
  // B: the own team, led by the player: ready to go, and new, without a guard.
  leader: { team: { leader: ME, done: 2, chance: 65, seats: [P.godzimir, ME, P.strzezka, P.bratumil, null], asking: [P.cieszyrad, P.lutogniewa] } },
  went: { team: { leader: ME, done: 2, seats: [P.godzimir, ME, P.strzezka, P.bratumil, P.cieszyrad], away: { time: '4 h', until: '19:30', areaId: 'witch-glade' }, votes: { guild: [ME], chest: [] } } },
  gather: { team: { leader: ME, done: 0, seats: [null, ME, P.unka, null, null], asking: [] } },
  // C: the same as one of the five, waiting and on the way.
  member: { team: MINE },
  road: { team: { ...MINE, away: { time: '2 h 14 min', until: '17:40', areaId: 'witch-glade' }, votes: { guild: [P.dziwisz, ME, P.jaczemir], chest: [P.cieszyrad] } } },
  // D: Sunday before the fight, won (the reward still to be drawn, and
  // drawn) and lost.
  sunday: { fight: { time: '2 h 15 min', weaker: 18, teams: [MINE, THEIRS, { ...TEAMS.milowit, until: '18:10' }, { ...TEAMS.chwalimir, late: true }] } },
  won: { fight: { won: true, left: 0, teams: [{ ...MINE, part: 41 }, { ...THEIRS, part: 34 }, { ...TEAMS.milowit, part: 25 }] } },
  drawn: {
    fight: {
      won: true,
      left: 0,
      teams: [{ ...MINE, part: 41 }, { ...THEIRS, part: 34 }, { ...TEAMS.milowit, part: 25 }],
      item: { base: 'lysiec-cross', name: 'Kruczy Krzyż Świętokrzyski Kapliczki', color: '#e0a03c', rarityName: 'legendarny', slotName: 'broń', level: 210 },
    },
  },
  lost: { fight: { won: false, left: 14, teams: [{ ...MINE, part: 36 }, { ...THEIRS, part: 29 }, { ...TEAMS.milowit, part: 21 }] } },
};
for (const moment of Object.values(MOMENTS)) moment.land = LAND;

// The moment the address names, else the first screen.
export function momentNow() {
  const asked = new URLSearchParams(globalThis.location?.search ?? '').get('brama');
  return MOMENTS[asked] ?? MOMENTS.teams;
}
