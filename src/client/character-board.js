// The Postać's board (#368, 15.12.2026; the author: „Zmieniamy też Okno
// Postaci na kafelkowość z podziałem na Ekwipunek (główna aktualna warstwa
// okna Postać), Statystyki, Umiejętności, Ewolucja i Rdzeń. Czyli - tak jak
// do tej pory, tylko dochodzi jeden kafelek, a na pasku na dole jest na stałe
// główne menu” and „kafelek "Osiągnięcia" […] dostanie osobny kafelek i
// otwierać się będzie cała strona, zamiast rozwijanej listy”): the Postać tab
// opens its six parts as squares, each with its scene from PixelLab
// (art/squares/) and its name under it, as the Walka's board
// (combat-modes.js): two in a row on a phone, three over three on a computer
// (styles.css). The bottom bar keeps the main menu on every screen of the
// Postać; where the character's own bar stood (Powrót, Statystyki,
// Umiejętności, Ewolucja, Rdzeń), each part's screen has its name with
// "Powrót" to the board, and the Ekwipunek keeps its old address (#/postac),
// so the links to it stay as they were. A part still locked stays grey under
// its lock, with the level it opens at. What waits in a part lights its
// square with the gold dot (free points, a skill to choose, an evolution, an
// achievement's reward), as it lights Postać in the menu (layout.js). Its
// words are shown in the page's language (t(), i18n.js).

import { checkAchievements } from './achievements.js';
import { fill } from './dom.js';
import { t } from './i18n.js';
import { squareDoors } from './square-doors.js';
import { isUnlocked, state, unlockInfo } from './state.js';
import { pageHeading } from './ui.js';

// The board's address.
export const CHARACTER_HUB = '#/postac/plansza';

// The parts in their order, with the address of each, its line icon in
// the computer's menu where art/nav/ has no picture of it (art.js navArt)
// and its unlock (data/unlocks.json). Their names go
// through t() as they are drawn, as the page loads its English after this
// module.
export const CHARACTER_PARTS = [
  { id: 'equipment', label: 'Ekwipunek', hash: '#/postac', icon: 'pouch' },
  { id: 'stats', label: 'Statystyki', hash: '#/postac/statystyki', icon: 'stats', unlock: 'stats' },
  { id: 'skills', label: 'Umiejętności', hash: '#/postac/umiejetnosci', icon: 'skills', unlock: 'skills' },
  { id: 'evolution', label: 'Ewolucja', hash: '#/postac/ewolucja', icon: 'evolution', unlock: 'evolution' },
  { id: 'core', label: 'Rdzeń', hash: '#/postac/rdzen', icon: 'core', unlock: 'core' },
  { id: 'achievements', label: 'Osiągnięcia', hash: '#/postac/osiagniecia', icon: 'trophy' },
];

// What waits to be done in the Postać: free stat points, a skill to choose
// or a Skill Point to spend, the evolutions to choose from (or the form the
// evolution grows into), and an achievement's reward to claim, as the server
// last told how many (state.js, achievements.js).
export const pointsWaiting = () => (state.character?.freePoints ?? 0) > 0 && isUnlocked('stats');
export const skillsWaiting = () => Boolean(state.character?.skills?.ready) && isUnlocked('skills');
export const evolutionWaiting = () => ((state.character?.evolution?.choices?.length ?? 0) > 0 || Boolean(state.character?.evolution?.next)) && isUnlocked('evolution');
export const achievementsWaiting = () => Boolean(state.character) && (state.achievementsWaiting ?? 0) > 0;

// Each part's dot: whether something waits there, and its words for a
// screen reader.
const PART_NEWS = {
  stats: () => pointsWaiting() && t('wolne punkty do rozdania'),
  skills: () => skillsWaiting() && t('umiejętność czeka'),
  evolution: () => evolutionWaiting() && t('ewolucja czeka'),
  achievements: () => achievementsWaiting() && t('czeka do odebrania'),
};

// The words of a part's lock, or null while it is open: the level of the
// character or of its class it waits for, or "zablokowane" for the Rdzeń,
// which its first guardian of the Labirynt opens.
function lockOf(part) {
  if (!part.unlock || isUnlocked(part.unlock)) return null;
  const unlock = unlockInfo(part.unlock);
  if (unlock.level) return { words: t('poz. {level}', { level: unlock.level }), said: t('{name}: od poziomu postaci {level}', { name: t(part.label), level: unlock.level }) };
  if (unlock.classLevel) return { words: t('poz. kl. {level}', { level: unlock.classLevel }), said: t('{name}: od poziomu klasy {level}', { name: t(part.label), level: unlock.classLevel }) };
  return { words: t('zablokowane'), said: t('{name}: zablokowane', { name: t(part.label) }) };
}

// The parts this deployment has (one whose unlock the content lacks is left
// out, as the Ewolucja where the evolutions are off), each with its lock.
export function characterPartList() {
  return CHARACTER_PARTS.filter((part) => !part.unlock || unlockInfo(part.unlock)).map((part) => ({ ...part, lock: lockOf(part) }));
}

// The words of a part's dot, or null: never on a part still locked.
export function characterPartNews(id) {
  const part = CHARACTER_PARTS.find((one) => one.id === id);
  if (!state.character || !PART_NEWS[id] || (part?.unlock && !isUnlocked(part.unlock))) return null;
  return PART_NEWS[id]() || null;
}

// The board: the Postać's name over its six squares.
export function mountCharacterHub(container) {
  const render = () =>
    fill(
      container,
      pageHeading(t('Postać')),
      squareDoors(
        characterPartList().map((part) => ({
          id: part.id,
          art: `character-${part.id}`,
          name: t(part.label),
          hash: part.hash,
          dot: characterPartNews(part.id),
          lock: part.lock,
        })),
        { label: t('Części postaci'), guide: 'character-door', open: () => {} },
      ),
    );
  render();
  // Whether achievements wait, asked anew as Postać opens unless an answer
  // told it within the last minute (achievements.js).
  checkAchievements(60000);
  // A new skill, free points or an achievement's reward while the board is
  // open light their squares (app.js draws the screen anew on a change).
  return { update: render };
}

// The heading of a part's screen: its name (`title`, the Ekwipunek's the
// character's name with its class under it) with "Powrót" to the board.
export const characterHeading = (title, subtitle = null, options = {}) => pageHeading(title, subtitle, { ...options, back: CHARACTER_HUB, backGuide: 'character-back' });
