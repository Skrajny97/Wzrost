// Made-up data of the mock-ups of „Autorski Wgląd” (screens/insight.js), the
// subscription with the talks with the author: its texts, word for word as
// the author is to accept them, a few topics with their people, one topic
// and one vote. No server, no database and no payment behind it: with the
// module built, the texts go to data/ and the rest comes from the server.

export const INSIGHT = {
  title: 'Autorski Wgląd',
  // The card in the Sklep Systemu.
  door: {
    text: 'Rozmowy z\u00a0autorem gry, głosowania przed nowymi modułami i\u00a080 Punktów Systemu każdego dnia.',
    price: '49,99\u00a0zł / 30\u00a0dni',
    open: 'Zobacz',
  },
  // The page before the purchase.
  lead: 'Wspierasz Insight i\u00a0masz wpływ na to, co w\u00a0nim powstaje.',
  gains: [
    { icon: 'quill', title: 'Rozmowy z\u00a0autorem', text: 'Piszesz wprost do autora gry. Pomysły stąd czyta w\u00a0pierwszej kolejności.' },
    { icon: 'ballot', title: 'Głosowania', text: 'Zanim powstanie nowy moduł, wybierasz z\u00a0innymi wspierającymi, jaki\u00a0ma\u00a0być.' },
    { icon: 'core', title: '80 Punktów Systemu dziennie', text: 'Razem 2400 w\u00a030 dni. Gdy jakiegoś dnia nie zagrasz, punkty poczekają na odbiór.' },
    { icon: 'gift', title: 'Co miesiąc coś wyjątkowego', text: 'Przedmiot, którego nie ma w\u00a0Sklepie. Zostaje z\u00a0Tobą na zawsze. Na początek skórka wspierającego.' },
  ],
  pay: {
    title: 'Jak chcesz płacić?',
    ways: [
      { id: 'monthly', name: 'Co 30 dni', price: '49,99\u00a0zł', text: 'Odnawia się samo, a\u00a0zrezygnujesz, kiedy zechcesz.', means: 'Karta, Apple\u00a0Pay, Google\u00a0Pay' },
      { id: 'once', name: 'Tylko 30 dni', price: '49,99\u00a0zł', text: 'Bez odnawiania, potem możesz kupić znowu.', means: 'BLIK, Przelewy24, karta' },
    ],
    // As on the page of the Punkty Systemu (shop-points.js), and the third.
    terms: { before: 'Akceptuję', link: 'Regulamin Autorskiego\u00a0Wglądu' },
    adult: 'Mam ukończone 18 lat.',
    now: 'Chcę, żeby Autorski\u00a0Wgląd zaczął działać od\u00a0razu.',
    buy: 'Kupuję i\u00a0płacę 49,99\u00a0zł',
    note: 'Masz 14 dni na odstąpienie od umowy. Zapłacisz wtedy tylko za dni, w\u00a0których Autorski\u00a0Wgląd już działał.',
  },
  // The same page once bought.
  active: {
    works: 'Działa.',
    next: 'Następna płatność: 25\u00a0stycznia, 49,99\u00a0zł.',
    points: { today: 'Punkty Systemu na dziś: 80.', kept: 'Czekają też punkty z\u00a02 dni, razem 240.', claim: 'Odbierz 240' },
    month: { text: 'Styczeń: skórka wspierającego.', wear: 'Załóż' },
    tiles: [
      { id: 'talks', name: 'Rozmowy z\u00a0autorem', note: '3 nowe odpowiedzi', hash: '#/wglad' },
      { id: 'votes', name: 'Głosowania', note: '1 otwarte', hash: '#/wglad/glosowanie' },
    ],
    resign: 'Zrezygnuj z\u00a0odnawiania',
    after: 'Po rezygnacji wszystko działa do 25\u00a0stycznia, a\u00a0punkty i\u00a0skórki zostają.',
  },
  // The talks with the author.
  talks: {
    title: 'Rozmowy z\u00a0autorem',
    tabs: [
      { id: 'ideas', name: 'Pomysły', hash: '#/wglad' },
      { id: 'news', name: 'Zapowiedzi', hash: '#/wglad' },
      { id: 'votes', name: 'Głosowania', hash: '#/wglad/glosowanie' },
    ],
    add: 'Nowy temat',
    answered: 'Autor odpisał',
  },
  author: 'Autor gry',
  reply: 'Twoja odpowiedź',
  send: 'Wyślij',
  report: 'Zgłoś',
  hide: 'Ukryj tę osobę',
};

// The people of the topics, each of another class, in the look of a form.
export const PEOPLE = {
  Zorka: { classId: 'archer', evolution: 'hunter', appearance: 'female' },
  Bolko: { classId: 'warrior', evolution: 'bastion', appearance: 'male' },
  Mira: { classId: 'mage', evolution: 'winter-lord', appearance: 'female' },
  Wit: { classId: 'shadow', evolution: 'shadow-lord', appearance: 'male' },
  Jagna: { classId: 'cleric', evolution: 'healer', appearance: 'female' },
};

export const TOPICS = [
  { title: 'Łowienie ryb w\u00a0Stawie Midasa', who: 'Zorka', answers: '14 odpowiedzi', when: 'dziś,\u00a010:42', answered: true },
  { title: 'Kolejność przedmiotów w\u00a0Skrzyni Konta', who: 'Bolko', answers: '6 odpowiedzi', when: 'dziś,\u00a08:15', answered: false },
  { title: 'Więcej zdarzeń zimą', who: 'Mira', answers: '23 odpowiedzi', when: 'wczoraj,\u00a021:30', answered: true },
  { title: 'Muzyka w\u00a0Osadzie po zmroku', who: 'Wit', answers: '3 odpowiedzi', when: 'wczoraj,\u00a018:04', answered: false },
  { title: 'Drugi zestaw umiejętności na Arenę', who: 'Jagna', answers: '31 odpowiedzi', when: '24\u00a0grudnia', answered: true },
];

// The topic opened, the first of the list; `author`: the author's own post.
export const TOPIC = {
  title: 'Łowienie ryb w\u00a0Stawie Midasa',
  posts: [
    { who: 'Zorka', text: 'Staw stoi w\u00a0Obozie i\u00a0aż się prosi, żeby coś w\u00a0nim złowić. Może raz dziennie, z\u00a0małą szansą na rzadką rybę do Gotowania?' },
    { author: true, text: 'Podoba mi się. Zapytam o\u00a0to w\u00a0głosowaniu, gdy skończę to, co teraz robię. Jakie ryby byście w\u00a0nim widzieli?' },
    { who: 'Bolko', text: 'Karp, szczupak i\u00a0jedna złota rybka na sto połowów.' },
    { who: 'Mira', text: 'I\u00a0żeby zimą trzeba było najpierw wyrąbać przerębel.' },
  ],
};

export const VOTE = {
  title: 'Co złowimy w\u00a0Stawie Midasa?',
  text: 'Głosowanie trwa do 4\u00a0stycznia. Swój głos możesz zmienić do końca.',
  choices: [
    { id: 'A', name: 'Ryby do Gotowania', text: 'Nowe potrawy z\u00a0ryb, w\u00a0każdej krainie inne.', art: ['fish/golden-carp'], share: 51 },
    { id: 'B', name: 'Skrzynki z\u00a0dna', text: 'Raz dziennie skrzynka z\u00a0materiałami z\u00a0Twojej krainy.', art: ['icons/gate-chest'], share: 32 },
    { id: 'C', name: 'Jedno i\u00a0drugie, ale rzadziej', text: 'Ryba albo skrzynka, raz na dwa dni.', art: ['fish/golden-carp', 'icons/gate-chest'], share: 17 },
  ],
  vote: 'Głosuj',
  mine: 'Twój głos',
  votes: '41 głosów',
};
