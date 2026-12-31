// The Kampania's screens with a story of their own, before the server tells it (mock-ups only).
import { fill, h } from './dom.js';
import { actPage, storyStep } from './campaign.js';

const steps = {
  jary: {
    title: 'Nikogo tu nie ma',
    note: 'Akt I, rozdział 2: Lisie Jary',
    ask: {
      scene: 'jary',
      label: 'Lisie Jary',
      who: [{ art: 'wilga', side: 'left' }],
      lines: [
        { text: 'W błocie odciśnięte są bose stopy. Małe i świeże, woda dopiero do nich napływa.' },
        { system: 'W pobliżu nie ma nikogo.' },
        { who: 'Głos z góry', text: '„Kłamie”.' },
        { text: 'Na zwalonej brzozie siedzi dziewczyna w płaszczu z kory. Nie ma nad nią ani imienia, ani poziomu.' },
      ],
      choices: ['Zapytaj, kim jest', 'Schowaj broń i usiądź', 'Zgłoś ją Systemowi'],
    },
    done: {
      scene: 'jary',
      label: 'Lisie Jary',
      who: [{ art: 'wilga', side: 'left' }],
      lines: [
        { text: 'Chowasz broń i siadasz na mokrych korzeniach. Dziewczyna długo milczy.' },
        { who: 'Wilga', text: '„Zabiłeś tego wilka trzy razy i trzy razy wrócił. Naprawdę nikt z was się nie dziwi?”' },
        { system: 'Z kim rozmawiasz?' },
      ],
      done: { same: 41, share: 38 },
    },
  },
};

const campaign = {
  acts: 7,
  act: {
    numeral: 'I',
    land: 'Skraj Puszczy',
    name: 'Ten sam wilk',
    map: location.search.includes('mapa=2') ? 'map-2' : 'map',
    chapters: [
      ['wilk', 'Ten sam wilk', 'done', [205, 470], [215, 478]],
      ['jary', 'Nikogo tu nie ma', 'now', [92, 422], [72, 452]],
      ['haft', 'Stary haft', 'later', [292, 398], [282, 372]],
      ['drwale', 'Drwale', 'later', [96, 318], [100, 322]],
      ['pustelnik', 'Pustelnik milczy', 'later', [312, 276], [296, 250]],
      ['krag', 'Wilcze Kręgi', 'later', [104, 190], [104, 192]],
      ['kamienie', 'Kamienie śpiewają', 'later', [300, 150], [276, 146]],
      ['serce', 'Serce Uroczyska', 'later', [200, 72], [130, 72]],
    ].map(([id, name, state, one, two]) => ({ id, name, state, at: location.search.includes('mapa=2') ? two : one })),
  },
  next: { id: 'jary', name: 'Nikogo tu nie ma', text: 'Trop wilka urywa się w Lisich Jarach. Ktoś był tam przed Tobą.', task: null },
  decisions: { share: 44, list: [{ text: 'Pochowałeś wilka po staremu, zamiast sprzedać skórę.', same: 27 }] },
  later: [
    { land: 'Torfowiska', level: 51 },
    { land: 'Szumiący Bór', level: 126 },
    { land: 'Łysogóry', level: 201 },
    { land: 'Nawia', level: 276 },
    { land: 'Drzewo Świata', level: 351 },
    { land: 'Prawia', level: 426 },
  ],
};

export function mountCampaign(container, { params }) {
  const { id } = params;
  let done = false;
  function render() {
    const story = steps[id];
    if (!story) {
      const page = actPage(campaign);
      fill(container, h('div', { class: 'story-page' }, page.nodes));
      return page.draw();
    }
    const { nodes, draw } = storyStep({ title: story.title, note: story.note, step: done ? story.done : story.ask, choose: (index) => { if (index !== null) done = true; render(); } });
    fill(container, h('div', { class: 'story-page' }, nodes));
    return draw();
  }
  render();
  return { update: () => {}, unmount: () => {} };
}
