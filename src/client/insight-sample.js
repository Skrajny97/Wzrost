// Made-up data of the mock-ups of „Autorski Wgląd” (screens/insight.js), the
// subscription with the talks with the author: its texts, word for word as
// the author is to accept them. No server, no database and no payment behind
// it: with the module built, the texts go to data/ and the rest comes from the
// server, as the talks and the votes do (screens/insight-talks.js).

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
};
