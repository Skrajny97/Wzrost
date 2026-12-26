// Made-up data of the mock-ups of the talks of „Autorski Wgląd”
// (screens/insight.js): their texts, word for word as the author is to accept
// them, a few topics with their people, one topic and one vote. No server and
// no database behind it: with the talks built, the texts go to data/ and the
// rest comes from the server.

export const INSIGHT = {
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
