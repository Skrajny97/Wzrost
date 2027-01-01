// Pixel-art sprites drawn with Retro Diffusion (prompts in art/prompts.json):
// one for each monster and item base listed below, in /art/<kind>/<id>.png,
// and a full-figure portrait for each class and look. Whatever has no sprite
// yet keeps its line icon or vector art.

import { append, h, icon } from './dom.js';
// [Epickie skórki]
import { evenBust } from './epic-size.js';
// [/Epickie skórki]
import { RESOURCE_ICONS } from './icons.js';
import { sharp } from './sharp.js';
import { state } from './state.js';

// The wisps' own places on the portraits (SPRITES.portraits.petSpots): the
// ember wisp is the blue wisp's sprite in fire, so it floats where the
// blue one does.
const WISP_SPOTS = {
  'arcanist-female': [-3, 52], 'arcanist-male': [-3, 52], 'archmage-female': [-1, 11], 'archmage-male': [-1, 11],
  'druid-female': [64, 4], 'druid-male': [2, 8], 'elementalist-female': [1, 14], 'healer-female': [-2, 16], 'healer-male': [-3, 14],
  'high-priest-female': [0, 15], 'hunter-female': [0, 16], 'hunter-male': [2, 14], 'ice-lord-female': [-1, 13], 'ice-lord-male': [-1, 9],
  'inquisitor-female': [-2, 11], 'marksman-female': [-3, 40], 'marksman-male': [-3, -4], 'master-hunter-male': [0, 9],
  'miracle-worker-female': [-1, 15], 'miracle-worker-male': [-3, 14], 'necromancer-female': [-3, 18], 'night-dancer-female': [1, 17],
  'phantom-male': [2, 8], 'skin-gods-archer-female': [-3, -3], 'skin-gods-archer-male': [-3, -3], 'skin-gods-cleric-female': [66, -3],
  'skin-gods-cleric-male': [66, -2], 'skin-narrator-female': [64, 1], 'skin-narrator-male': [64, 0],
  'skin-system-female': [-3, -3], 'skin-system-male': [-3, -3], 'sniper-male': [-3, 52],
};

// The raven's own place on every portrait (SPRITES.portraits.petSpots): the
// top left corner of its frame, on a shoulder beside the head, never over the
// face or on the hair, a hood or a crown, picked look by look on enlarged
// portraits (the author: „Trzeba ustawić odpowiednio pozycję chowańca - kruka
// na wszystkich postaciach i skinach, by nie zasłaniał twarzy i pasował do
// danego skina”). Where the figure holds something at its left shoulder (the
// Łowca's falcon, the Władczyni Puszczy's eagle, the staff's head of the Szaty
// Świtu, the Szata Zaćmienia and the Serafin), the raven sits on the other one.
const RAVEN_SPOTS = {
  'all-seeing-female': [16, 14], 'all-seeing-male': [17, 13], 'arcanist-female': [15, 4], 'arcanist-male': [19, 11],
  'archangel-female': [15, 11], 'archangel-male': [16, 5], 'archdruid-female': [21, 20], 'archdruid-male': [17, 13],
  'archer-female': [15, 24], 'archer-male': [18, 13], 'archmage-female': [18, 5], 'archmage-male': [18, 5],
  'arena-champion-female': [16, 14], 'arena-champion-male': [18, 23], 'arena-legend-female': [19, 6],
  'arena-legend-male': [20, 6], 'assassin-female': [20, 5], 'assassin-male': [19, 4], 'barbarian-female': [20, 11],
  'barbarian-male': [17, 6], 'bastion-female': [13, 7], 'bastion-male': [15, 6], 'beast-lord-female': [15, 25],
  'beast-lord-male': [17, 13], 'berserker-female': [17, 16], 'berserker-male': [16, 7], 'bow-master-female': [19, 9],
  'bow-master-male': [20, 17], 'celestial-archer-female': [15, 28], 'celestial-archer-male': [21, 0],
  'cleric-female': [13, 26], 'cleric-male': [14, 27], 'colossus-female': [19, 6], 'colossus-male': [14, 11],
  'dark-king-female': [18, 12], 'dark-king-male': [19, 7], 'dark-prince-female': [17, 12], 'dark-prince-male': [18, 5],
  'demiurge-female': [16, 16], 'demiurge-male': [16, 7], 'demon-slayer-female': [19, -2], 'demon-slayer-male': [22, -1],
  'druid-female': [19, 9], 'druid-male': [16, 10], 'elder-druid-female': [19, 15], 'elder-druid-male': [18, 12],
  'elemental-avatar-female': [22, 6], 'elemental-avatar-male': [20, 4], 'elementalist-female': [19, 8],
  'elementalist-male': [14, 15], 'frost-god-female': [18, 11], 'frost-god-male': [16, 9], 'frost-monarch-female': [18, 10],
  'frost-monarch-male': [18, 8], 'gladiator-female': [15, 11], 'gladiator-male': [14, 12], 'gods-champion-female': [17, 12],
  'gods-champion-male': [20, 6], 'godslayer-female': [18, 18], 'godslayer-male': [21, 15],
  'grand-inquisitor-female': [18, 6], 'grand-inquisitor-male': [18, 3], 'guardian-female': [17, 9],
  'guardian-male': [17, 13], 'healer-female': [12, 22], 'healer-male': [7, 20], 'heaven-avenger-female': [18, 6],
  'heaven-avenger-male': [18, 3], 'heaven-sword-female': [16, 14], 'heaven-sword-male': [18, 5],
  'high-priest-female': [19, 9], 'high-priest-male': [17, 9], 'horde-slayer-female': [18, 4], 'horde-slayer-male': [17, 3],
  'hunt-god-female': [19, 9], 'hunt-god-male': [16, 10], 'hunter-female': [5, 13], 'hunter-male': [9, 12],
  'ice-lord-female': [16, 14], 'ice-lord-male': [18, 3], 'immortal-female': [19, 7], 'immortal-male': [17, 25],
  'inquisitor-female': [8, 17], 'inquisitor-male': [12, 13], 'kingslayer-female': [22, 7], 'kingslayer-male': [19, 4],
  'lich-female': [20, 6], 'lich-male': [21, 12], 'mage-female': [15, 27], 'mage-male': [13, 30], 'marksman-female': [11, 3],
  'marksman-male': [13, 2], 'master-hunter-female': [16, 9], 'master-hunter-male': [16, 15],
  'miracle-worker-female': [15, 12], 'miracle-worker-male': [9, 20], 'navia-emperor-female': [18, 10],
  'navia-emperor-male': [19, 10], 'navia-king-female': [20, 8], 'navia-king-male': [20, 7], 'necromancer-female': [12, 13],
  'necromancer-male': [18, 18], 'night-dancer-female': [15, 15], 'night-dancer-male': [17, 7],
  'perun-chosen-female': [21, 4], 'perun-chosen-male': [19, 9], 'perun-son-female': [17, 11], 'perun-son-male': [17, 7],
  'phantom-female': [15, 21], 'phantom-male': [14, 28], 'poisoner-female': [19, 5], 'poisoner-male': [18, 4],
  'priest-female': [16, 15], 'priest-male': [16, 16], 'primordial-female': [20, 5], 'primordial-male': [17, 6],
  'prophet-female': [18, 21], 'prophet-male': [16, 3], 'ravager-female': [18, 8], 'ravager-male': [13, 7],
  'saint-female': [19, 16], 'saint-male': [21, 10], 'seer-female': [18, 20], 'seer-male': [18, 8], 'seraph-female': [53, 15],
  'seraph-male': [53, 13], 'shadow-female': [16, 16], 'shadow-lord-female': [18, 8], 'shadow-lord-male': [18, 5],
  'shadow-male': [20, 10], 'skin-dawn-female': [52, 16], 'skin-dawn-male': [56, 21], 'skin-deep-female': [19, 14],
  'skin-deep-male': [18, 20], 'skin-dragon-scale-female': [16, 17], 'skin-dragon-scale-male': [17, 17],
  'skin-eclipse-female': [51, 13], 'skin-eclipse-male': [51, 8], 'skin-forest-lord-female': [18, 27],
  'skin-forest-lord-male': [17, 26], 'skin-fox-female': [28, 28], 'skin-fox-male': [16, 12],
  'skin-night-raven-female': [18, 14], 'skin-night-raven-male': [17, 12], 'skin-paladin-female': [19, 9],
  'skin-paladin-male': [18, 10], 'skin-perun-female': [17, 12], 'skin-perun-male': [17, 26], 'skin-steppe-female': [17, 23],
  'skin-steppe-male': [18, 18], 'skin-winter-archer-female': [17, 20], 'skin-winter-archer-male': [17, 20],
  'skin-winter-cleric-female': [16, 21], 'skin-winter-cleric-male': [17, 20], 'skin-winter-mage-female': [18, 17],
  'skin-winter-mage-male': [18, 19], 'skin-winter-shadow-female': [15, 7], 'skin-winter-shadow-male': [18, 3],
  'skin-newyear-female': [16, 24], 'skin-newyear-male': [16, 17],
  'skin-narrator-female': [55, 8], 'skin-narrator-male': [56, 6], 'skin-system-female': [14, 9], 'skin-system-male': [15, 2],
  'skin-gods-warrior-female': [18, 11], 'skin-gods-warrior-male': [60, 5], 'skin-gods-archer-female': [16, 14], 'skin-gods-archer-male': [16, 15],
  'skin-gods-mage-female': [57, 11], 'skin-gods-mage-male': [50, 14], 'skin-gods-cleric-female': [14, 21],
  'skin-gods-cleric-male': [15, 20], 'skin-gods-shadow-female': [54, 9], 'skin-gods-shadow-male': [13, 14],
  'skin-winter-warrior-female': [20, 5], 'skin-winter-warrior-male': [19, 5], 'sniper-female': [12, 11],
  'sniper-male': [13, 8], 'soul-lord-female': [14, 7], 'soul-lord-male': [14, 8], 'soul-reaper-female': [15, 14],
  'soul-reaper-male': [16, 9], 'star-lord-female': [18, 9], 'star-lord-male': [15, 8], 'storm-archer-female': [11, 12],
  'storm-archer-male': [17, 5], 'thunder-lord-female': [18, 12], 'thunder-lord-male': [19, 3], 'thunderer-female': [20, 7],
  'thunderer-male': [18, 7], 'titan-female': [21, 5], 'titan-male': [18, 3], 'unstoppable-female': [19, 3],
  'unstoppable-male': [19, 7], 'warrior-female': [17, 12], 'warrior-male': [16, 20], 'wild-lord-female': [56, 14],
  'wild-lord-male': [20, 4], 'wilds-father-female': [18, 11], 'wilds-father-male': [18, 6],
  'winter-incarnate-female': [20, 6], 'winter-incarnate-male': [21, 4], 'winter-lord-female': [19, 10],
  'winter-lord-male': [17, 3], 'world-shield-female': [20, 10], 'world-shield-male': [19, 2]
};

// The companions' forms (#371), <class>-<look>-<form>: every evolution of
// the five classes (data/evolutions.json) in both looks, each with its
// bust, whole figure, walk and rider as the author accepted them on the
// review page (the last ones on 19.12.2026, 2948–2955).
const COMPANION_FORMS = [
  'archer-female-beast-lord', 'archer-female-bow-master', 'archer-female-celestial-archer', 'archer-female-hunt-god', 'archer-female-hunter',
  'archer-female-marksman', 'archer-female-master-hunter', 'archer-female-perun-chosen', 'archer-female-perun-son', 'archer-female-sniper',
  'archer-female-star-lord', 'archer-female-storm-archer', 'archer-female-thunder-lord', 'archer-female-thunderer', 'archer-female-wild-lord',
  'archer-male-beast-lord', 'archer-male-bow-master', 'archer-male-celestial-archer', 'archer-male-hunt-god', 'archer-male-hunter',
  'archer-male-marksman', 'archer-male-master-hunter', 'archer-male-perun-chosen', 'archer-male-perun-son', 'archer-male-sniper',
  'archer-male-star-lord', 'archer-male-storm-archer', 'archer-male-thunder-lord', 'archer-male-thunderer', 'archer-male-wild-lord',
  'cleric-female-all-seeing', 'cleric-female-archangel', 'cleric-female-demon-slayer', 'cleric-female-grand-inquisitor', 'cleric-female-healer',
  'cleric-female-heaven-avenger', 'cleric-female-heaven-sword', 'cleric-female-high-priest', 'cleric-female-inquisitor', 'cleric-female-miracle-worker',
  'cleric-female-priest', 'cleric-female-prophet', 'cleric-female-saint', 'cleric-female-seer', 'cleric-female-seraph',
  'cleric-male-all-seeing', 'cleric-male-archangel', 'cleric-male-demon-slayer', 'cleric-male-grand-inquisitor', 'cleric-male-healer',
  'cleric-male-heaven-avenger', 'cleric-male-heaven-sword', 'cleric-male-high-priest', 'cleric-male-inquisitor', 'cleric-male-miracle-worker',
  'cleric-male-priest', 'cleric-male-prophet', 'cleric-male-saint', 'cleric-male-seer', 'cleric-male-seraph',
  'mage-female-arcanist', 'mage-female-archdruid', 'mage-female-archmage', 'mage-female-demiurge', 'mage-female-druid',
  'mage-female-elder-druid', 'mage-female-elemental-avatar', 'mage-female-elementalist', 'mage-female-frost-god', 'mage-female-frost-monarch',
  'mage-female-ice-lord', 'mage-female-primordial', 'mage-female-wilds-father', 'mage-female-winter-incarnate', 'mage-female-winter-lord',
  'mage-male-arcanist', 'mage-male-archdruid', 'mage-male-archmage', 'mage-male-demiurge', 'mage-male-druid',
  'mage-male-elder-druid', 'mage-male-elemental-avatar', 'mage-male-elementalist', 'mage-male-frost-god', 'mage-male-frost-monarch',
  'mage-male-ice-lord', 'mage-male-primordial', 'mage-male-wilds-father', 'mage-male-winter-incarnate', 'mage-male-winter-lord',
  'shadow-female-assassin', 'shadow-female-dark-king', 'shadow-female-dark-prince', 'shadow-female-godslayer', 'shadow-female-kingslayer',
  'shadow-female-lich', 'shadow-female-navia-emperor', 'shadow-female-navia-king', 'shadow-female-necromancer', 'shadow-female-night-dancer',
  'shadow-female-phantom', 'shadow-female-poisoner', 'shadow-female-shadow-lord', 'shadow-female-soul-lord', 'shadow-female-soul-reaper',
  'shadow-male-assassin', 'shadow-male-dark-king', 'shadow-male-dark-prince', 'shadow-male-godslayer', 'shadow-male-kingslayer',
  'shadow-male-lich', 'shadow-male-navia-emperor', 'shadow-male-navia-king', 'shadow-male-necromancer', 'shadow-male-night-dancer',
  'shadow-male-phantom', 'shadow-male-poisoner', 'shadow-male-shadow-lord', 'shadow-male-soul-lord', 'shadow-male-soul-reaper',
  'warrior-female-arena-champion', 'warrior-female-arena-legend', 'warrior-female-barbarian', 'warrior-female-bastion', 'warrior-female-berserker',
  'warrior-female-colossus', 'warrior-female-gladiator', 'warrior-female-gods-champion', 'warrior-female-guardian', 'warrior-female-horde-slayer',
  'warrior-female-immortal', 'warrior-female-ravager', 'warrior-female-titan', 'warrior-female-unstoppable', 'warrior-female-world-shield',
  'warrior-male-arena-champion', 'warrior-male-arena-legend', 'warrior-male-barbarian', 'warrior-male-bastion', 'warrior-male-berserker',
  'warrior-male-colossus', 'warrior-male-gladiator', 'warrior-male-gods-champion', 'warrior-male-guardian', 'warrior-male-horde-slayer',
  'warrior-male-immortal', 'warrior-male-ravager', 'warrior-male-titan', 'warrior-male-unstoppable', 'warrior-male-world-shield',
];

// Who asks for the orders on the Tablica zleceń (data/settlement.json,
// orders.people), each cut to its outline, with its width and height in
// pixels, so that a note keeps their place before the picture comes.
const ORDER_FOLK = {
  dobrochna: [29, 40], dzierzka: [21, 41], gniewko: [23, 40], goworek: [26, 41], mikora: [22, 40], mszczuj: [28, 37],
  nawojka: [19, 41], pakoslawa: [29, 40], przeclaw: [21, 38], stronislawa: [26, 42], wojslaw: [28, 43], zegota: [23, 38],
};

// The ids with a sprite file, and the size it was drawn at.
export const SPRITES = {
  monsters: {
    size: 48,
    ids: [
      'wolf', 'alpha-wolf', 'fox', 'lynx', 'bear', 'boar', 'badger', 'crow', 'owl', 'viper', 'spider', 'wisp', 'likho',
      // Wiatrołomy and Uroczysko Kamieni from 26.10.2026, with their champions.
      'stag', 'marten', 'hornets', 'planetnik', 'tusker', 'stoneling', 'bat', 'eagle-owl', 'she-wolf', 'basilisk',
      // Pajęczy Parów from 28.10.2026.
      'tarantula', 'bird-eater', 'spiderlings',
      // Zarośnięte Rozlewiska and Torfowe Mszary from 28.10.2026; the Ognik
      // takes the old Błędnica sprite.
      'otter', 'heron', 'reedling', 'giant-mosquito', 'beaver', 'mosquitoes', 'eel', 'eagle', 'catfish', 'toad', 'cormorant',
      'crocodile', 'willow-spirit', 'wraith', 'mistling', 'skeleton', 'drowner', 'sludger', 'mud-goblin', 'water-spirit',
      'drowned-maiden', 'elk', 'crane', 'leech', 'crayfish', 'harrier', 'sundew', 'peatling', 'salamander', 'will-o-wisp',
      'peat-cutter', 'bog-worm', 'mud-lord', 'kikimora',
      // The bandits of the wounded woman's event (data/events.json).
      'bandit-thug', 'bandit-knifer', 'bandit-crossbow',
      // Four regular creatures per inner region of levels 1–50, from 28.10.2026.
      'squirrel', 'grass-snake', 'raccoon-dog', 'antlion', 'capercaillie', 'weasel', 'stag-beetle', 'snake-hawk',
      'wildcat', 'black-stork', 'mossling', 'imp', 'cross-spider', 'mouflon', 'falcon', 'werewolf', 'wolf-shepherd',
      'aurochs', 'aesculapian-snake', 'strzyga',
      // Four regular creatures per inner region of levels 66–100, from 29.10.2026.
      'phantasm', 'black-grouse', 'diving-beetle', 'little-owl', 'zmij', 'fume-spirit', 'mine-spirit', 'giant-rat',
      // The Upiór of the haunted shrine and the leshy of the duel, events'
      // foes from 31.10.2026.
      'upior', 'leshy',
      // The outlaws of the Osada's wanted posters (619 B, 622), and three
      // named ones from 5.11.2026 (635.1–635.3).
      'bandit-chief', 'poacher', 'horse-thief', 'smuggler', 'arsonist', 'highwaywoman', 'grave-robber',
      // The mimic of the party event „Zakopana skrzynia” (848.5, 849 A).
      'mimic',
      // The foes of the events of 951 (14.11.2026).
      'robber-knight', 'snake-king', 'viper-knot',
      // Czarne Bagno (101–125) from 3.11.2026.
      'pond-turtle', 'mink', 'dragonfly', 'pike', 'water-spider', 'black-tern', 'wooden-idol', 'veles-serpent', 'pagan-priest', 'bog-demon', 'tick', 'night-heron', 'bies', 'black-goat', 'klobuk', 'mamuna', 'rokita',
      // Sosnowe Wydmy (126–150) from 3.11.2026.
      'sandman', 'heather-mare', 'nightjar', 'resin-golem', 'barkborer', 'tar-moth', 'drought-husk', 'sand-whirl', 'barrow-wight', 'tar-burner', 'charcoal-imp', 'latawiec', 'charred-pine', 'ash-wraith', 'spark-swarm', 'noon-wraith', 'rarog',
      // Głucha Knieja and Ostępy Nowiu (151–200) from 6.11.2026.
      'needleback', 'smooth-snake', 'rustler', 'millipede', 'fernling', 'mantis', 'dog-headed', 'ghost-coachman', 'gadfly', 'rootwad', 'murkling',
      'strangler', 'bone-gnawer', 'carcass', 'smoke-hound', 'nightingale-robber', 'night-huntsman', 'lichen-beard', 'hollow-dweller',
      'murmur-wraith', 'rotwood', 'puffball', 'earwig', 'headless', 'chochol', 'smetek', 'deadman', 'burying-beetle', 'bell-ringer', 'abomination',
      'koltun', 'bebok', 'plague-maiden', 'moon-eater',
      // Łysogóry (201–275) from 15.11.2026.
      'marmot', 'roller', 'echo', 'chamois', 'wallcreeper', 'swift', 'stone-rooster', 'cicada', 'hoopoe', 'wolverine', 'vulture', 'shrike',
      'stone-knight', 'dormouse', 'bee-eater', 'griffin', 'stolem', 'tarpan', 'jay', 'black-woodpecker', 'wood-ant', 'changeling', 'nightshade', 'great-slug',
      'mistletoe-leech', 'kingfisher', 'witch-cauldron', 'witch-broom', 'hedge-witch', 'empty-armor', 'haunted-portrait', 'black-grimoire', 'cuckoo', 'twardowski', 'fire-wheel', 'nutcracker',
      'seeress', 'mortar', 'witch-hare', 'broom-witch', 'dance-frenzy', 'magpie', 'cursed-piper', 'offering-oven', 'wax-doll', 'fate-spinner', 'hen-leg-hut', 'black-goose',
      'burning-skull', 'kostucha', 'baba-yaga',
      // The World Bosses (data/world-bosses.json `art`; 1226 A), drawn in
      // PixelLab, as the author chose them on 24.11.2026. A boss not here
      // shows the creature of its `sprite` in its place (worldBossSprite).
      'wb-pochwist', 'wb-kotolak', 'wb-rusalka', 'wb-zmora', 'wb-triglav-steed', 'wb-stone-baba', 'wb-borowy',
      'wb-wapierz', 'wb-czart', 'wb-dziwozona', 'wb-boruta', 'wb-gorynych', 'wb-jaszczur', 'wb-czarnobog',
      // Nawia (276–350) from 19.11.2026.
      'death-boat', 'water-strider', 'nameless', 'bridge-keeper', 'harvestman', 'death-candle', 'mole-cricket', 'forefather', 'giant-mole', 'coffin', 'two-headed-snake', 'candle-snuffer',
      'gatekeeper', 'hourglass', 'shade', 'indrik', 'nyja', 'woolly-rhino', 'bumblebee', 'stampede', 'cockroach', 'house-serpent', 'greed', 'pill-bug',
      'snake-maiden', 'dead-water', 'stick-insect', 'simargl', 'blood-feud', 'ghost-smith', 'shackles', 'steward', 'turon', 'veles', 'mammoth', 'pseudoscorpion',
      'silence', 'sledge', 'snow-flea', 'oblivion', 'ice-block', 'mayfly', 'longing', 'dread', 'rat-king', 'black-flame', 'koschei-egg', 'bayun',
      'ice-princess', 'marzanna', 'koschei',
      // Drzewo Świata (351–425), as the author chose them on 24.11.2026 (1240),
      // and its three World Bosses (1241).
      'horseshoe-crab', 'starfish', 'electric-ray', 'shark', 'pufferfish', 'swordfish', 'sea-cucumber', 'anglerfish', 'lions-mane', 'walrus', 'haemorrhage', 'whispered-charm',
      'acorn', 'acorn-weevil', 'oak-gall', 'ninth-wave', 'octopus', 'processionary', 'tarsier', 'scorpionfly', 'beefsteak-fungus', 'water-shrew', 'snakefly', 'log-hive',
      'waxworm', 'intoxication', 'jewel-beetle', 'gecko', 'glare', 'capricorn-beetle', 'olm', 'honey-fungus', 'pangolin', 'heartwood', 'sloth', 'aphid',
      'hesitation', 'hailstone', 'flying-carpet', 'thunder-arrow', 'bush-cricket', 'chameleon', 'oak-leaf', 'sleepwalker', 'glowworm', 'moon-halo', 'shield-bug', 'ladybird',
      'comet', 'ball-lightning', 'pride',
      'wb-whale-fish', 'wb-svarozhich', 'wb-miesiac',
      // Prawia (426–500) and its three World Bosses, as the author chose
      // them (1477–1478).
      'polkan', 'scales-of-truth', 'vyraj-herald', 'tsar-maiden', 'water-of-life', 'soulwing', 'ferryman', 'golden-fish', 'milky-way', 'lel-and-polel', 'lada', 'blossom-dragon',
      'dazhbog', 'sun-dogs', 'eye-of-day', 'devana', 'goldmane', 'jarovit', 'stribog', 'sunbeam', 'prism', 'stained-glass', 'mirage', 'sun-chariot',
      'jutrobog', 'aurora', 'celestial-sphere', 'star-swarm', 'jutrzenka', 'bastion', 'radegast', 'looking-glass', 'rainbow', 'svetovit', 'ilya', 'brocken-spectre',
      'stargazer', 'perun-retainer', 'dodola', 'storm-drum', 'storm-giant', 'prove', 'kupala', 'bronze-sentinel', 'samosek', 'living-gold', 'perun-bannerman', 'rugievit',
      'vila', 'svyatogor', 'triglav',
      'wb-jarilo', 'wb-belobog', 'wb-perun',
    ],
  },
  // <class>-<look>, 96×128 (3:4), filled in as the portraits are approved,
  // and the class evolutions' <evolution>-<look> in the same frame.
  // `faces`: where the face is across, when not in the middle (a head turned
  // in three quarters), as tools/normalize-portraits.py prints it, or for a
  // figure with a bow or a staff at its head, the middle of the face's skin.
  // Busts centre on the face; the whole figure stays centred. `perches`: the
  // top of the shoulder behind the head (left of the face), where a pet of
  // the Sklep Systemu perches (the raven) or floats beside it (the wisp;
  // cosmetics.js), picked by eye on each portrait; the barbarian's (45, 30)
  // is the place in the film the author approved (541). `toned`: the
  // classes' portraits with a file for every skin tone (the class cards fetch
  // them ahead); `tonedEvolutions`: the evolutions' with theirs, recoloured
  // through masks made by hand (tools/portrait-tones.py).
  portraits: {
    width: 96,
    height: 128,
    ids: [
      'warrior-female', 'warrior-male', 'archer-female', 'archer-male', 'mage-female', 'mage-male', 'cleric-female', 'cleric-male', 'shadow-female', 'shadow-male',
      // The evolutions that took the earlier, well-equipped portraits.
      'guardian-female', 'guardian-male', 'sniper-female', 'sniper-male', 'ice-lord-female', 'ice-lord-male', 'priest-female', 'priest-male', 'assassin-female', 'assassin-male',
      // The evolutions drawn anew (Retro Diffusion), as the author picked them.
      'barbarian-female', 'barbarian-male', 'gladiator-female', 'gladiator-male', 'storm-archer-female', 'storm-archer-male', 'hunter-female', 'hunter-male',
      'elementalist-female', 'elementalist-male', 'arcanist-female', 'arcanist-male', 'healer-female', 'healer-male', 'inquisitor-female', 'inquisitor-male',
      'poisoner-female', 'poisoner-male', 'night-dancer-female', 'night-dancer-male',
      // The second forms at class level 100 (DECISIONS.md, „Druga ewolucja klas”).
      'berserker-female', 'berserker-male', 'arena-champion-female', 'arena-champion-male', 'bastion-female', 'bastion-male', 'marksman-female',
      'marksman-male', 'thunder-lord-female', 'thunder-lord-male', 'master-hunter-female', 'master-hunter-male', 'archmage-female', 'archmage-male',
      'winter-lord-female', 'winter-lord-male', 'druid-female', 'druid-male', 'miracle-worker-female', 'miracle-worker-male',
      'grand-inquisitor-female', 'grand-inquisitor-male', 'high-priest-female', 'high-priest-male', 'kingslayer-female', 'kingslayer-male',
      'necromancer-female', 'necromancer-male', 'phantom-female', 'phantom-male',
      // The third forms at class level 200 (DECISIONS.md, „Trzecia ewolucja
      // klas”), as the author accepted them (811, the Prorok 811.12 v3).
      'horde-slayer-female', 'horde-slayer-male', 'arena-legend-female', 'arena-legend-male', 'colossus-female', 'colossus-male',
      'bow-master-female', 'bow-master-male', 'perun-chosen-female', 'perun-chosen-male', 'wild-lord-female', 'wild-lord-male',
      'elemental-avatar-female', 'elemental-avatar-male', 'frost-monarch-female', 'frost-monarch-male', 'archdruid-female', 'archdruid-male',
      'saint-female', 'saint-male', 'demon-slayer-female', 'demon-slayer-male', 'prophet-female', 'prophet-male', 'godslayer-female', 'godslayer-male',
      'lich-female', 'lich-male', 'shadow-lord-female', 'shadow-lord-male',
      // The fourth forms at class level 300, shown only where FOURTH_EVOLUTION is on.
      'ravager-female', 'ravager-male', 'immortal-female', 'immortal-male', 'titan-female', 'titan-male',
      'celestial-archer-female', 'celestial-archer-male', 'thunderer-female', 'thunderer-male', 'beast-lord-female', 'beast-lord-male',
      'primordial-female', 'primordial-male', 'frost-god-female', 'frost-god-male', 'elder-druid-female', 'elder-druid-male',
      'archangel-female', 'archangel-male', 'heaven-avenger-female', 'heaven-avenger-male', 'seer-female', 'seer-male',
      'soul-reaper-female', 'soul-reaper-male', 'navia-king-female', 'navia-king-male', 'dark-prince-female', 'dark-prince-male',
      // The fifth forms at class level 400, as the author accepted them
      // (1251–1258), shown only where FIFTH_EVOLUTION is on.
      'unstoppable-female', 'unstoppable-male', 'gods-champion-female', 'gods-champion-male', 'world-shield-female', 'world-shield-male',
      'star-lord-female', 'star-lord-male', 'perun-son-female', 'perun-son-male', 'hunt-god-female', 'hunt-god-male',
      'demiurge-female', 'demiurge-male', 'winter-incarnate-female', 'winter-incarnate-male', 'wilds-father-female', 'wilds-father-male',
      'seraph-female', 'seraph-male', 'heaven-sword-female', 'heaven-sword-male', 'all-seeing-female', 'all-seeing-male',
      'soul-lord-female', 'soul-lord-male', 'navia-emperor-female', 'navia-emperor-male', 'dark-king-female', 'dark-king-male',
      // The outfits of the Sklep Systemu (skórki, 763 A), <look>-<appearance>.
      'skin-night-raven-female', 'skin-night-raven-male', 'skin-forest-lord-female', 'skin-forest-lord-male',
      'skin-perun-female', 'skin-perun-male',
      'skin-dawn-female', 'skin-dawn-male', 'skin-eclipse-female', 'skin-eclipse-male',
      // The winter outfits of Szczodre Gody, sold in December (1044).
      'skin-winter-warrior-female', 'skin-winter-warrior-male', 'skin-winter-archer-female', 'skin-winter-archer-male',
      'skin-winter-mage-female', 'skin-winter-mage-male', 'skin-winter-cleric-female', 'skin-winter-cleric-male',
      'skin-winter-shadow-female', 'skin-winter-shadow-male',
      // The outfit of New Year's Eve, one for every class (newyear.js).
      'skin-newyear-female', 'skin-newyear-male',
      // The months' outfits of the subscription, for every class too
      // (data/insight.json).
      'skin-narrator-female', 'skin-narrator-male', 'skin-system-female', 'skin-system-male',
      // The old gods of the Slavs, an outfit for each class.
      'skin-gods-warrior-female', 'skin-gods-warrior-male', 'skin-gods-archer-female', 'skin-gods-archer-male',
      'skin-gods-mage-female', 'skin-gods-mage-male', 'skin-gods-cleric-female', 'skin-gods-cleric-male',
      'skin-gods-shadow-female', 'skin-gods-shadow-male',
      // Five more outfits of the Sklep Systemu, one for each class.
      'skin-paladin-female', 'skin-paladin-male', 'skin-dragon-scale-female', 'skin-dragon-scale-male',
      'skin-steppe-female', 'skin-steppe-male', 'skin-deep-female', 'skin-deep-male',
      'skin-fox-female', 'skin-fox-male',
      // [Epickie skórki]
      // The outfits that live by themselves (epic-fx.js).
      'skin-mountain-spirit-female', 'skin-mountain-spirit-male', 'skin-wrath-of-heavens-female', 'skin-wrath-of-heavens-male', 'skin-moth-female', 'skin-moth-male',
      'skin-bird-of-vyraj-female', 'skin-bird-of-vyraj-male', 'skin-living-glass-female', 'skin-living-glass-male', 'skin-last-cut-female', 'skin-last-cut-male',
      // [/Epickie skórki]
    ],
    faces: {
      'archer-female': 49, 'archer-male': 52, 'cleric-male': 49, 'shadow-male': 51, 'warrior-male': 50,
      'guardian-female': 50, 'sniper-female': 43, 'sniper-male': 47, 'ice-lord-female': 50, 'priest-female': 50, 'priest-male': 50, 'assassin-female': 54, 'assassin-male': 52,
      'barbarian-female': 55, 'barbarian-male': 57, 'gladiator-female': 51, 'gladiator-male': 51, 'storm-archer-female': 46, 'storm-archer-male': 52, 'hunter-female': 51, 'hunter-male': 51,
      'elementalist-female': 53, 'arcanist-female': 47, 'arcanist-male': 52, 'healer-female': 46, 'healer-male': 45, 'inquisitor-female': 44, 'poisoner-female': 52, 'poisoner-male': 49,
      'night-dancer-female': 50, 'night-dancer-male': 47,
      'berserker-female': 51, 'berserker-male': 50, 'arena-champion-female': 51, 'arena-champion-male': 52, 'bastion-female': 49, 'bastion-male': 46,
      'marksman-female': 47, 'thunder-lord-female': 50, 'thunder-lord-male': 51, 'master-hunter-female': 52, 'master-hunter-male': 49,
      'archmage-female': 49, 'archmage-male': 51, 'winter-lord-female': 51, 'winter-lord-male': 49, 'druid-female': 50, 'druid-male': 49,
      'miracle-worker-female': 47, 'miracle-worker-male': 43, 'grand-inquisitor-female': 50, 'high-priest-female': 50, 'kingslayer-female': 55,
      'kingslayer-male': 54, 'necromancer-female': 44, 'necromancer-male': 49, 'phantom-male': 45,
      'horde-slayer-male': 50, 'arena-legend-female': 50, 'arena-legend-male': 50, 'colossus-female': 49, 'bow-master-male': 50,
      'perun-chosen-female': 50, 'perun-chosen-male': 51, 'wild-lord-female': 50, 'wild-lord-male': 50, 'elemental-avatar-female': 54,
      'elemental-avatar-male': 52, 'frost-monarch-female': 51, 'frost-monarch-male': 50, 'archdruid-female': 53, 'archdruid-male': 49,
      'saint-female': 47, 'saint-male': 51, 'demon-slayer-female': 51, 'demon-slayer-male': 52, 'prophet-female': 49, 'prophet-male': 49, 'godslayer-female': 50,
      'godslayer-male': 52, 'lich-female': 52, 'lich-male': 50, 'shadow-lord-female': 50, 'shadow-lord-male': 50,
      'skin-night-raven-female': 50, 'skin-night-raven-male': 51, 'skin-forest-lord-female': 51, 'skin-forest-lord-male': 52,
      'skin-perun-female': 49, 'skin-perun-male': 49,
      'skin-dawn-female': 48, 'skin-dawn-male': 52, 'skin-eclipse-female': 50, 'skin-eclipse-male': 50,
      'skin-winter-warrior-male': 49, 'skin-winter-warrior-female': 50, 'skin-winter-archer-male': 49, 'skin-winter-archer-female': 49, 'skin-winter-mage-male': 51,
      'skin-winter-mage-female': 51, 'skin-winter-cleric-male': 49, 'skin-winter-cleric-female': 48, 'skin-winter-shadow-male': 49, 'skin-winter-shadow-female': 48, 'skin-newyear-male': 48, 'skin-newyear-female': 48,
      'skin-narrator-male': 50, 'skin-narrator-female': 49, 'skin-system-male': 48, 'skin-system-female': 47,
      'skin-gods-warrior-female': 51, 'skin-gods-warrior-male': 54, 'skin-gods-archer-female': 50, 'skin-gods-archer-male': 50, 'skin-gods-mage-female': 49,
      'skin-gods-mage-male': 43, 'skin-gods-cleric-female': 46, 'skin-gods-cleric-male': 48, 'skin-gods-shadow-female': 50, 'skin-gods-shadow-male': 50,
      'skin-paladin-male': 52, 'skin-paladin-female': 52, 'skin-dragon-scale-male': 50, 'skin-dragon-scale-female': 49, 'skin-steppe-male': 51,
      'skin-steppe-female': 49, 'skin-deep-male': 50, 'skin-deep-female': 50, 'skin-fox-male': 48, 'skin-fox-female': 61,
      // The fourth forms (the face's middle, measured on the skin of the head).
      'ravager-female': 49, 'ravager-male': 50, 'immortal-female': 49, 'immortal-male': 50, 'titan-female': 52,
      'titan-male': 51, 'celestial-archer-female': 48, 'celestial-archer-male': 51, 'thunderer-female': 50, 'thunderer-male': 49,
      'beast-lord-female': 49, 'beast-lord-male': 50, 'primordial-female': 53, 'primordial-male': 52, 'frost-god-female': 50,
      'frost-god-male': 50, 'elder-druid-female': 50, 'elder-druid-male': 50, 'archangel-female': 46, 'archangel-male': 47,
      'heaven-avenger-female': 49, 'heaven-avenger-male': 50, 'seer-female': 50, 'seer-male': 52, 'soul-reaper-female': 46,
      'soul-reaper-male': 52, 'navia-king-female': 51, 'navia-king-male': 51, 'dark-prince-female': 49, 'dark-prince-male': 49,
      // The fifth forms, measured as the fourth; the Pan and Pani Dusz, whose
      // faces are under a mask, on the mask.
      'unstoppable-female': 51, 'unstoppable-male': 52, 'gods-champion-female': 49, 'gods-champion-male': 52, 'world-shield-female': 51,
      'world-shield-male': 51, 'star-lord-female': 50, 'star-lord-male': 48, 'perun-son-female': 48, 'perun-son-male': 50,
      'hunt-god-female': 51, 'hunt-god-male': 51, 'demiurge-female': 48, 'demiurge-male': 49, 'winter-incarnate-female': 50,
      'winter-incarnate-male': 51, 'wilds-father-female': 50, 'wilds-father-male': 51, 'seraph-female': 49, 'seraph-male': 49,
      'heaven-sword-female': 50, 'heaven-sword-male': 52, 'all-seeing-female': 48, 'all-seeing-male': 49, 'soul-lord-female': 48,
      'soul-lord-male': 48, 'navia-emperor-female': 50, 'navia-emperor-male': 51, 'dark-king-female': 50, 'dark-king-male': 49,
      // [Epickie skórki]
      'skin-mountain-spirit-female': 51, 'skin-mountain-spirit-male': 60, 'skin-wrath-of-heavens-female': 54, 'skin-wrath-of-heavens-male': 52, 'skin-moth-female': 48, 'skin-moth-male': 48,
      'skin-bird-of-vyraj-female': 49, 'skin-bird-of-vyraj-male': 50, 'skin-living-glass-female': 50, 'skin-living-glass-male': 52,
      'skin-last-cut-female': 46, 'skin-last-cut-male': 48,
      // [/Epickie skórki]
    },
    // `faceCentres`: the face's middle both ways, [x, y], where a round icon
    // centres the head and shoulders (the Labirynt's fighters; art.js,
    // portraitFace), measured on the face's skin, what differs between two
    // skin tones of a look: x the middle of its first rows, y about the
    // nose; under a mask or a closed helmet, the head's top and 16 rows;
    // night-dancer-female's by eye, below the dagger held above her head.
    faceCentres: {
      // [Epickie skórki]
      'skin-mountain-spirit-female': [51, 27], 'skin-mountain-spirit-male': [60, 32], 'skin-wrath-of-heavens-female': [54, 31], 'skin-wrath-of-heavens-male': [52, 29],
      'skin-moth-female': [48, 26], 'skin-moth-male': [48, 26],
      'skin-bird-of-vyraj-female': [49, 29], 'skin-bird-of-vyraj-male': [50, 26], 'skin-living-glass-female': [50, 28], 'skin-living-glass-male': [52, 29],
      'skin-last-cut-female': [46, 28], 'skin-last-cut-male': [48, 26],
      // [/Epickie skórki]
      'warrior-female': [51, 22], 'warrior-male': [51, 25], 'archer-female': [52, 22], 'archer-male': [54, 27], 'mage-female': [52, 20],
      'mage-male': [50, 26], 'cleric-female': [50, 22], 'cleric-male': [51, 26], 'shadow-female': [50, 20], 'shadow-male': [53, 18],
      'guardian-female': [51, 28], 'guardian-male': [49, 30], 'sniper-female': [45, 21], 'sniper-male': [47, 24], 'ice-lord-female': [49, 25],
      'ice-lord-male': [46, 29], 'priest-female': [51, 22], 'priest-male': [50, 23], 'assassin-female': [54, 22], 'assassin-male': [53, 20],
      'barbarian-female': [56, 24], 'barbarian-male': [57, 22], 'gladiator-female': [52, 32], 'gladiator-male': [52, 38],
      'storm-archer-female': [46, 24], 'storm-archer-male': [52, 22], 'hunter-female': [49, 23], 'hunter-male': [51, 31],
      'elementalist-female': [54, 18], 'elementalist-male': [50, 26], 'arcanist-female': [49, 20], 'arcanist-male': [53, 23],
      'healer-female': [46, 25], 'healer-male': [44, 24], 'inquisitor-female': [44, 20], 'inquisitor-male': [48, 20], 'poisoner-female': [53, 19],
      'poisoner-male': [51, 20], 'night-dancer-female': [50, 29], 'night-dancer-male': [50, 19], 'berserker-female': [51, 21],
      'berserker-male': [50, 26], 'arena-champion-female': [51, 30], 'arena-champion-male': [50, 20], 'bastion-female': [48, 26],
      'bastion-male': [46, 26], 'marksman-female': [47, 21], 'marksman-male': [48, 14], 'thunder-lord-female': [51, 24],
      'thunder-lord-male': [52, 23], 'master-hunter-female': [52, 31], 'master-hunter-male': [50, 23], 'archmage-female': [49, 26],
      'archmage-male': [52, 22], 'winter-lord-female': [52, 34], 'winter-lord-male': [49, 19], 'druid-female': [51, 30], 'druid-male': [48, 24],
      'miracle-worker-female': [48, 24], 'miracle-worker-male': [43, 27], 'grand-inquisitor-female': [51, 18], 'grand-inquisitor-male': [48, 24],
      'high-priest-female': [51, 28], 'high-priest-male': [49, 26], 'kingslayer-female': [56, 27], 'kingslayer-male': [54, 19],
      'necromancer-female': [45, 32], 'necromancer-male': [50, 24], 'phantom-female': [49, 28], 'phantom-male': [46, 38],
      'horde-slayer-female': [49, 32], 'horde-slayer-male': [50, 22], 'arena-legend-female': [50, 32], 'arena-legend-male': [50, 32],
      'colossus-female': [50, 27], 'colossus-male': [48, 27], 'bow-master-female': [50, 28], 'bow-master-male': [52, 25],
      'perun-chosen-female': [51, 26], 'perun-chosen-male': [51, 23], 'wild-lord-female': [52, 30], 'wild-lord-male': [50, 27],
      'elemental-avatar-female': [54, 26], 'elemental-avatar-male': [52, 20], 'frost-monarch-female': [52, 30], 'frost-monarch-male': [51, 26],
      'archdruid-female': [54, 36], 'archdruid-male': [50, 36], 'saint-female': [48, 30], 'saint-male': [52, 26], 'demon-slayer-female': [52, 19],
      'demon-slayer-male': [53, 19], 'prophet-female': [49, 20], 'prophet-male': [50, 22], 'godslayer-female': [50, 20], 'godslayer-male': [52, 22],
      'lich-female': [52, 32], 'lich-male': [51, 29], 'shadow-lord-female': [51, 23], 'shadow-lord-male': [50, 22], 'ravager-female': [51, 31],
      'ravager-male': [50, 21], 'immortal-female': [50, 28], 'immortal-male': [51, 27], 'titan-female': [52, 29], 'titan-male': [52, 26],
      'celestial-archer-female': [49, 24], 'celestial-archer-male': [52, 26], 'thunderer-female': [51, 30], 'thunderer-male': [50, 30],
      'beast-lord-female': [50, 32], 'beast-lord-male': [50, 34], 'primordial-female': [53, 26], 'primordial-male': [52, 24],
      'frost-god-female': [50, 34], 'frost-god-male': [50, 28], 'elder-druid-female': [51, 36], 'elder-druid-male': [51, 36],
      'archangel-female': [47, 32], 'archangel-male': [48, 28], 'heaven-avenger-female': [50, 28], 'heaven-avenger-male': [51, 24],
      'seer-female': [51, 28], 'seer-male': [52, 22], 'soul-reaper-female': [46, 19], 'soul-reaper-male': [52, 23], 'navia-king-female': [52, 34],
      'navia-king-male': [52, 30], 'dark-prince-female': [50, 26], 'dark-prince-male': [50, 22], 'unstoppable-female': [52, 35],
      'unstoppable-male': [52, 32], 'gods-champion-female': [50, 36], 'gods-champion-male': [52, 32], 'world-shield-female': [51, 34],
      'world-shield-male': [52, 28], 'star-lord-female': [50, 30], 'star-lord-male': [48, 29], 'perun-son-female': [48, 32],
      'perun-son-male': [50, 28], 'hunt-god-female': [52, 32], 'hunt-god-male': [51, 26], 'demiurge-female': [48, 38], 'demiurge-male': [50, 34],
      'winter-incarnate-female': [50, 28], 'winter-incarnate-male': [52, 26], 'wilds-father-female': [51, 36], 'wilds-father-male': [51, 30],
      'seraph-female': [49, 34], 'seraph-male': [50, 34], 'heaven-sword-female': [51, 26], 'heaven-sword-male': [52, 26],
      'all-seeing-female': [49, 36], 'all-seeing-male': [50, 35], 'soul-lord-female': [48, 28], 'soul-lord-male': [48, 30],
      'navia-emperor-female': [50, 27], 'navia-emperor-male': [51, 33], 'dark-king-female': [50, 34], 'dark-king-male': [50, 28],
      'skin-night-raven-female': [51, 30], 'skin-night-raven-male': [52, 26], 'skin-forest-lord-female': [50, 30], 'skin-forest-lord-male': [50, 30],
      'skin-perun-female': [51, 32], 'skin-perun-male': [50, 32], 'skin-dawn-female': [49, 30], 'skin-dawn-male': [53, 26],
      'skin-eclipse-female': [52, 27], 'skin-eclipse-male': [52, 23], 'skin-winter-warrior-female': [50, 28], 'skin-winter-warrior-male': [50, 26],
      'skin-winter-archer-female': [50, 22], 'skin-winter-archer-male': [50, 22], 'skin-winter-mage-female': [52, 27],
      'skin-winter-mage-male': [52, 27], 'skin-winter-cleric-female': [50, 29], 'skin-winter-cleric-male': [50, 26],
      'skin-winter-shadow-female': [50, 20], 'skin-winter-shadow-male': [50, 21], 'skin-newyear-female': [47, 32], 'skin-newyear-male': [48, 26],
      'skin-narrator-female': [49, 22], 'skin-narrator-male': [50, 19], 'skin-system-female': [47, 24], 'skin-system-male': [48, 21],
      'skin-gods-warrior-female': [51, 29], 'skin-gods-warrior-male': [54, 26], 'skin-gods-archer-female': [50, 24], 'skin-gods-archer-male': [50, 24],
      'skin-gods-mage-female': [49, 26], 'skin-gods-mage-male': [43, 25], 'skin-gods-cleric-female': [46, 31],
      'skin-gods-cleric-male': [48, 29], 'skin-gods-shadow-female': [50, 28], 'skin-gods-shadow-male': [50, 28],
      'skin-paladin-female': [51, 22], 'skin-paladin-male': [52, 22], 'skin-dragon-scale-female': [49, 30], 'skin-dragon-scale-male': [50, 30],
      'skin-steppe-female': [49, 28], 'skin-steppe-male': [52, 29], 'skin-deep-female': [50, 29], 'skin-deep-male': [51, 26],
      'skin-fox-female': [61, 45], 'skin-fox-male': [49, 26],
    },
    perches: {
      // [Epickie skórki]
      'skin-mountain-spirit-female': [36, 34], 'skin-mountain-spirit-male': [42, 36], 'skin-wrath-of-heavens-female': [38, 34], 'skin-wrath-of-heavens-male': [36, 32],
      'skin-moth-female': [34, 34], 'skin-moth-male': [34, 33],
      'skin-bird-of-vyraj-female': [37, 32], 'skin-bird-of-vyraj-male': [35, 32], 'skin-living-glass-female': [38, 37], 'skin-living-glass-male': [34, 35],
      'skin-last-cut-female': [36, 36], 'skin-last-cut-male': [34, 35],
      // [/Epickie skórki]
      'warrior-female': [32, 38], 'warrior-male': [34, 40], 'archer-female': [34, 41], 'archer-male': [35, 36], 'mage-female': [34, 41],
      'mage-male': [33, 44], 'cleric-female': [32, 40], 'cleric-male': [34, 41], 'shadow-female': [33, 39], 'shadow-male': [35, 36],
      'guardian-female': [32, 35], 'guardian-male': [34, 36], 'sniper-female': [31, 37], 'sniper-male': [34, 34], 'ice-lord-female': [33, 33],
      'ice-lord-male': [33, 29], 'priest-female': [33, 35], 'priest-male': [33, 37], 'assassin-female': [35, 31], 'assassin-male': [34, 30],
      'barbarian-female': [44, 30], 'barbarian-male': [45, 30], 'gladiator-female': [33, 35], 'gladiator-male': [32, 34], 'storm-archer-female': [34, 38],
      'storm-archer-male': [35, 31], 'hunter-female': [35, 31], 'hunter-male': [37, 33], 'elementalist-female': [35, 34], 'elementalist-male': [34, 32],
      'arcanist-female': [33, 30], 'arcanist-male': [34, 37], 'healer-female': [32, 36], 'healer-male': [31, 34], 'inquisitor-female': [32, 31],
      'inquisitor-male': [32, 31], 'poisoner-female': [34, 31], 'poisoner-male': [33, 30], 'night-dancer-female': [35, 37], 'night-dancer-male': [33, 32],
      'berserker-female': [31, 33], 'berserker-male': [31, 33], 'arena-champion-female': [33, 39], 'arena-champion-male': [35, 37],
      'bastion-female': [31, 31], 'bastion-male': [31, 31], 'marksman-female': [33, 29], 'marksman-male': [33, 28], 'thunder-lord-female': [37, 34],
      'thunder-lord-male': [34, 29], 'master-hunter-female': [34, 30], 'master-hunter-male': [34, 29], 'archmage-female': [33, 31],
      'archmage-male': [33, 31], 'winter-lord-female': [34, 36], 'winter-lord-male': [32, 29], 'druid-female': [34, 35], 'druid-male': [36, 36],
      'miracle-worker-female': [33, 35], 'miracle-worker-male': [31, 34], 'grand-inquisitor-female': [34, 30], 'grand-inquisitor-male': [33, 29],
      'high-priest-female': [34, 35], 'high-priest-male': [32, 35], 'kingslayer-female': [37, 33], 'kingslayer-male': [34, 30],
      'necromancer-female': [30, 38], 'necromancer-male': [37, 32], 'phantom-female': [36, 35], 'phantom-male': [39, 42],
      'horde-slayer-female': [33, 30], 'horde-slayer-male': [35, 27], 'arena-legend-female': [36, 30], 'arena-legend-male': [37, 30],
      'colossus-female': [34, 32], 'colossus-male': [33, 29], 'bow-master-female': [35, 32], 'bow-master-male': [37, 31],
      'perun-chosen-female': [38, 30], 'perun-chosen-male': [36, 30], 'wild-lord-female': [36, 30], 'wild-lord-male': [35, 30],
      'elemental-avatar-female': [40, 32], 'elemental-avatar-male': [39, 30], 'frost-monarch-female': [36, 32], 'frost-monarch-male': [35, 29],
      'archdruid-female': [40, 41], 'archdruid-male': [35, 35], 'saint-female': [37, 34], 'saint-male': [38, 31], 'demon-slayer-female': [38, 21],
      'demon-slayer-male': [37, 25], 'prophet-female': [40, 35], 'prophet-male': [40, 35], 'godslayer-female': [35, 37], 'godslayer-male': [37, 37], 'lich-female': [40, 30],
      'lich-male': [38, 32], 'shadow-lord-female': [38, 34], 'shadow-lord-male': [38, 31],
      'skin-night-raven-female': [33, 40], 'skin-night-raven-male': [33, 38], 'skin-forest-lord-female': [37, 41], 'skin-forest-lord-male': [38, 40],
      'skin-perun-female': [32, 38], 'skin-perun-male': [34, 40],
      'skin-dawn-female': [36, 40], 'skin-dawn-male': [36, 38], 'skin-eclipse-female': [38, 36], 'skin-eclipse-male': [38, 34],
      'skin-winter-warrior-male': [34, 31], 'skin-winter-warrior-female': [35, 31], 'skin-winter-archer-male': [35, 34], 'skin-winter-archer-female': [35, 34],
      'skin-winter-mage-male': [37, 39], 'skin-winter-mage-female': [37, 40], 'skin-winter-cleric-male': [37, 37], 'skin-winter-cleric-female': [36, 38],
      'skin-winter-shadow-male': [35, 29], 'skin-winter-shadow-female': [34, 29], 'skin-newyear-male': [36, 34], 'skin-newyear-female': [36, 41],
      'skin-narrator-male': [36, 30], 'skin-narrator-female': [36, 33], 'skin-system-male': [37, 27], 'skin-system-female': [35, 32],
      'skin-gods-warrior-female': [37, 36], 'skin-gods-warrior-male': [36, 34], 'skin-gods-archer-female': [37, 34], 'skin-gods-archer-male': [38, 36],
      'skin-gods-mage-female': [36, 38], 'skin-gods-mage-male': [28, 36], 'skin-gods-cleric-female': [33, 43],
      'skin-gods-cleric-male': [36, 42], 'skin-gods-shadow-female': [38, 38], 'skin-gods-shadow-male': [34, 38],
      'skin-paladin-male': [36, 34], 'skin-paladin-female': [36, 35], 'skin-dragon-scale-male': [34, 42], 'skin-dragon-scale-female': [34, 42],
      'skin-steppe-male': [35, 40], 'skin-steppe-female': [36, 41], 'skin-deep-male': [37, 38], 'skin-deep-female': [36, 40],
      'skin-fox-male': [34, 36], 'skin-fox-female': [44, 54],
      // The fourth forms (the shoulder left of the face, as on the others).
      'ravager-female': [34, 26], 'ravager-male': [35, 26], 'immortal-female': [34, 33], 'immortal-male': [35, 39], 'titan-female': [37, 26],
      'titan-male': [36, 26], 'celestial-archer-female': [33, 48], 'celestial-archer-male': [36, 26], 'thunderer-female': [35, 33], 'thunderer-male': [34, 26],
      'beast-lord-female': [34, 39], 'beast-lord-male': [35, 30], 'primordial-female': [38, 26], 'primordial-male': [37, 26], 'frost-god-female': [35, 35],
      'frost-god-male': [35, 26], 'elder-druid-female': [35, 26], 'elder-druid-male': [35, 26], 'archangel-female': [31, 26], 'archangel-male': [32, 26],
      'heaven-avenger-female': [34, 26], 'heaven-avenger-male': [35, 26], 'seer-female': [35, 43], 'seer-male': [37, 28], 'soul-reaper-female': [37, 37],
      'soul-reaper-male': [37, 26], 'navia-king-female': [36, 26], 'navia-king-male': [36, 29], 'dark-prince-female': [34, 26], 'dark-prince-male': [34, 26],
      // The fifth forms, as the fourth; the Demiurg (woman) on her hair at
      // the shoulder, below the world of fire on her ring.
      'unstoppable-female': [36, 26], 'unstoppable-male': [37, 26], 'gods-champion-female': [34, 26], 'gods-champion-male': [37, 26],
      'world-shield-female': [36, 26], 'world-shield-male': [36, 26], 'star-lord-female': [35, 26], 'star-lord-male': [33, 26],
      'perun-son-female': [33, 26], 'perun-son-male': [35, 26], 'hunt-god-female': [36, 26], 'hunt-god-male': [36, 26],
      'demiurge-female': [31, 42], 'demiurge-male': [34, 26], 'winter-incarnate-female': [35, 32], 'winter-incarnate-male': [36, 30],
      'wilds-father-female': [35, 26], 'wilds-father-male': [36, 26], 'seraph-female': [34, 28], 'seraph-male': [34, 26],
      'heaven-sword-female': [35, 30], 'heaven-sword-male': [37, 26], 'all-seeing-female': [33, 26], 'all-seeing-male': [34, 26],
      'soul-lord-female': [33, 26], 'soul-lord-male': [33, 26], 'navia-emperor-female': [35, 26], 'navia-emperor-male': [36, 26],
      'dark-king-female': [35, 26], 'dark-king-male': [34, 33],
    },
    // `petSpots`: a pet's own place on a portrait where its usual one would
    // cover what the figure holds at the shoulder (a falcon, a staff's head,
    // a bow, arrows in a quiver): the top left corner of its frame in the
    // portrait's pixels, picked by eye (the author on the Łowca: "2 chowańce
    // są źle ustawione przy Łowcy"). The wisp floats there, mostly behind the
    // head; the raven perches beside the Łowca's head, not on its hair.
    petSpots: {
      raven: RAVEN_SPOTS,
      wisp: WISP_SPOTS,
      'ember-wisp': WISP_SPOTS,
      rusalka: WISP_SPOTS,
    },
    toned: ['warrior-female', 'warrior-male', 'archer-female', 'archer-male', 'mage-female', 'mage-male', 'cleric-female', 'cleric-male', 'shadow-female', 'shadow-male'],
    tonedEvolutions: [
      'guardian-female', 'guardian-male', 'sniper-female', 'sniper-male', 'ice-lord-female', 'ice-lord-male', 'priest-female', 'priest-male', 'assassin-female', 'assassin-male',
      'barbarian-female', 'barbarian-male', 'gladiator-female', 'gladiator-male', 'storm-archer-female', 'storm-archer-male', 'hunter-female', 'hunter-male',
      'elementalist-female', 'elementalist-male', 'arcanist-female', 'arcanist-male', 'healer-female', 'healer-male', 'inquisitor-female', 'inquisitor-male',
      'poisoner-female', 'poisoner-male', 'night-dancer-female', 'night-dancer-male',
      'berserker-female', 'berserker-male', 'arena-champion-female', 'arena-champion-male', 'bastion-female', 'bastion-male', 'marksman-female',
      'marksman-male', 'thunder-lord-female', 'thunder-lord-male', 'master-hunter-female', 'master-hunter-male', 'archmage-female', 'archmage-male',
      'winter-lord-female', 'winter-lord-male', 'druid-female', 'druid-male', 'miracle-worker-female', 'miracle-worker-male',
      'grand-inquisitor-female', 'grand-inquisitor-male', 'high-priest-female', 'high-priest-male', 'kingslayer-female', 'kingslayer-male',
      'necromancer-female', 'necromancer-male', 'phantom-female', 'phantom-male',
      'horde-slayer-female', 'horde-slayer-male', 'arena-legend-female', 'arena-legend-male', 'colossus-female', 'colossus-male',
      'bow-master-female', 'bow-master-male', 'perun-chosen-female', 'perun-chosen-male', 'wild-lord-female', 'wild-lord-male',
      'elemental-avatar-female', 'elemental-avatar-male', 'frost-monarch-female', 'frost-monarch-male', 'archdruid-female', 'archdruid-male',
      'saint-female', 'saint-male', 'demon-slayer-female', 'demon-slayer-male', 'prophet-female', 'prophet-male', 'godslayer-female', 'godslayer-male',
      'lich-female', 'lich-male', 'shadow-lord-female', 'shadow-lord-male',
      // The fourth forms at class level 300, shown only where FOURTH_EVOLUTION is on.
      'ravager-female', 'ravager-male', 'immortal-female', 'immortal-male', 'titan-female', 'titan-male',
      'celestial-archer-female', 'celestial-archer-male', 'thunderer-female', 'thunderer-male', 'beast-lord-female', 'beast-lord-male',
      'primordial-female', 'primordial-male', 'frost-god-female', 'frost-god-male', 'elder-druid-female', 'elder-druid-male',
      'archangel-female', 'archangel-male', 'heaven-avenger-female', 'heaven-avenger-male', 'seer-female', 'seer-male',
      'soul-reaper-female', 'soul-reaper-male', 'navia-king-female', 'navia-king-male', 'dark-prince-female', 'dark-prince-male',
      // The fifth forms at class level 400, shown only where FIFTH_EVOLUTION is on.
      'unstoppable-female', 'unstoppable-male', 'gods-champion-female', 'gods-champion-male', 'world-shield-female', 'world-shield-male',
      'star-lord-female', 'star-lord-male', 'perun-son-female', 'perun-son-male', 'hunt-god-female', 'hunt-god-male',
      'demiurge-female', 'demiurge-male', 'winter-incarnate-female', 'winter-incarnate-male', 'wilds-father-female', 'wilds-father-male',
      'seraph-female', 'seraph-male', 'heaven-sword-female', 'heaven-sword-male', 'all-seeing-female', 'all-seeing-male',
      'soul-lord-female', 'soul-lord-male', 'navia-emperor-female', 'navia-emperor-male', 'dark-king-female', 'dark-king-male',
      'skin-night-raven-female', 'skin-night-raven-male', 'skin-forest-lord-female', 'skin-forest-lord-male',
      'skin-perun-female', 'skin-perun-male',
      'skin-dawn-female', 'skin-dawn-male', 'skin-eclipse-female', 'skin-eclipse-male',
      // The winter outfits of Szczodre Gody, sold in December (1044).
      'skin-winter-warrior-female', 'skin-winter-warrior-male', 'skin-winter-archer-female', 'skin-winter-archer-male',
      'skin-winter-mage-female', 'skin-winter-mage-male', 'skin-winter-cleric-female', 'skin-winter-cleric-male',
      'skin-winter-shadow-female', 'skin-winter-shadow-male',
      // The outfit of New Year's Eve, one for every class (newyear.js).
      'skin-newyear-female', 'skin-newyear-male',
      // The months' outfits of the subscription, for every class too
      // (data/insight.json).
      'skin-narrator-female', 'skin-narrator-male', 'skin-system-female', 'skin-system-male',
      // The old gods of the Slavs, an outfit for each class.
      'skin-gods-warrior-female', 'skin-gods-warrior-male', 'skin-gods-archer-female', 'skin-gods-archer-male',
      'skin-gods-mage-female', 'skin-gods-mage-male', 'skin-gods-cleric-female', 'skin-gods-cleric-male',
      'skin-gods-shadow-female', 'skin-gods-shadow-male',
      // Five more outfits of the Sklep Systemu, one for each class.
      'skin-paladin-female', 'skin-paladin-male', 'skin-dragon-scale-female', 'skin-dragon-scale-male',
      'skin-steppe-female', 'skin-steppe-male', 'skin-deep-female', 'skin-deep-male',
      'skin-fox-female', 'skin-fox-male',
      // [Epickie skórki]
      // The outfits that live by themselves (epic-fx.js).
      'skin-mountain-spirit-female', 'skin-mountain-spirit-male', 'skin-wrath-of-heavens-female', 'skin-wrath-of-heavens-male', 'skin-moth-female', 'skin-moth-male',
      'skin-bird-of-vyraj-female', 'skin-bird-of-vyraj-male', 'skin-living-glass-female', 'skin-living-glass-male', 'skin-last-cut-female', 'skin-last-cut-male',
      // [/Epickie skórki]
    ],
  },
  items: {
    size: 32,
    ids: [
      'sword', 'axe', 'dagger', 'bow', 'staff', 'aspergillum', 'shield', 'quiver', 'misericorde', 'focus', 'hood', 'helmet', 'tunic', 'chainmail', 'robe', 'cowl', 'surplice', 'gloves', 'boots', 'amulet', 'ring', 'talisman', 'holed-stone',
      // The second bases of the categories, from class level 10.
      'broadsword', 'war-axe', 'hunting-knife', 'recurve-bow', 'rune-staff', 'censer', 'pavise', 'bow-case', 'dirk', 'tome', 'fur-cap', 'peaked-helmet', 'biretta',
      'gambeson', 'brigandine', 'cloak', 'chasuble', 'bracers', 'pointed-shoes', 'reliquary', 'signet-ring',
      // The third bases, from class level 25.
      'saber', 'bearded-axe', 'kindjal', 'longbow', 'posokh', 'rosary', 'kalkan', 'war-quiver', 'parrying-dagger', 'quartz-crystal', 'hat', 'kettle-hat',
      'monk-hood', 'caftan', 'cuirass', 'rune-cloak', 'dalmatic', 'vambraces', 'laced-shoes', 'pendant', 'band-ring', 'fang-charm',
      // The fourth bases, from class level 50.
      'estoc', 'berdiche', 'yataghan', 'horn-bow', 'star-staff', 'crozier', 'heraldic-shield', 'falcon-quiver', 'poniard', 'grimoire', 'mask', 'visored-helmet',
      'mitre', 'buff-coat', 'scale-armor', 'star-robe', 'cope', 'gauntlets', 'greaves', 'medallion', 'family-ring', 'amber-charm',
      // The fifth bases, from class level 75 (the author's 582).
      'karabela', 'halberd', 'kris', 'tatar-bow', 'scepter', 'monstrance', 'hussar-shield', 'hunting-quiver', 'stiletto', 'crystal-ball', 'turban', 'hussar-helmet',
      'zupan', 'hussar-armor', 'delia', 'crown-of-faith', 'alb', 'knight-gloves', 'riding-boots', 'necklace', 'crown-ring', 'aurochs-horn',
      // The sixth bases, from class level 100 (665, the author's picks 669).
      'flamberge', 'double-axe', 'cinquedea', 'scythian-bow', 'caduceus', 'processional-cross', 'jousting-shield', 'parade-quiver', 'swordbreaker', 'astrolabe',
      'diadem', 'great-helm', 'kontusz', 'gothic-armor', 'ferezja', 'halo', 'cassock', 'falconry-gloves', 'sabatons', 'cameo', 'eternity-ring', 'lunula',
      // The seventh bases, from class level 125 (814, the author's picks 813).
      'coronation-sword', 'nadziak', 'baselard', 'persian-bow', 'archmage-staff', 'pacifical', 'royal-shield', 'crown-quiver', 'rondel', 'hourglass',
      'magnate-cap', 'armet', 'czamara', 'maximilian-armor', 'szuba', 'prophet-crown', 'pallium', 'hetman-gloves', 'safian-boots', 'pectoral', 'ancestors-ring', 'grzywna',
      // The eighth bases, from class level 150 (949, the author's picks 950).
      'self-swinging-sword', 'executioner-axe', 'khanjar', 'devana-bow', 'merlin-staff', 'holy-grail', 'aegis', 'bottomless-quiver', 'nocnitsa-blade', 'twardowski-mirror',
      'cap-of-invisibility', 'svetovid-helm', 'bekesha', 'zawisza-armor', 'mokosh-robe', 'papal-tiara', 'rationale', 'svarog-gauntlets', 'seven-league-boots', 'ryngraf', 'solomon-ring', 'alatyr',
      // The ninth bases, from class level 175 (1018, the author's picks 1024).
      'szczerbiec', 'perun-axe', 'koschei-dagger', 'dazhbog-bow', 'triglav-staff', 'maurice-spear', 'achilles-shield', 'stribog-quiver', 'wawel-dragon-tooth', 'sendivogius-book', 'borowy-hood',
      'krakus-helmet', 'piast-sukmana', 'chrobry-armor', 'zhiva-cloak', 'lada-wreath', 'adalbert-stole', 'dratewka-gloves', 'waligora-boots', 'jurata-necklace', 'kinga-ring', 'golden-horn',
      // The tenth bases, from class level 200 (1086, the author's picks).
      'grunwald-sword', 'svarozhich-axe', 'marzanna-dagger', 'jutrzenka-bow', 'veles-staff', 'stanislaus-crosier', 'lech-shield', 'zorza-quiver', 'basilisk-fang', 'copernicus-sphere', 'strzygon-hood',
      'mieszko-helmet', 'sobieski-zupan', 'jagiello-armor', 'wanda-robe', 'jadwiga-crown', 'casimir-cope', 'lokietek-gloves', 'walgierz-boots', 'rzepicha-necklace', 'bona-ring', 'golden-duck',
      // The eleventh bases, from class level 225 (1239, the author's picks).
      'rugievit-sword', 'janosik-ciupaga', 'zmora-dagger', 'lel-bow', 'radegast-staff', 'lysiec-cross', 'jarovit-shield', 'zar-ptak-quiver', 'griffin-talon', 'jagiellonian-globe', 'werewolf-hood',
      'sleeping-knight-helmet', 'kosciuszko-sukmana', 'czarniecki-armor', 'rusalka-robe', 'przemysl-crown', 'hyacinth-cloak', 'wyrwidab-gloves', 'lajkonik-boots', 'syrenka-necklace', 'barbara-ring', 'golden-apple',
      // The twelfth bases, from class level 250 (1239, the author's picks).
      'arkona-sword', 'siemowit-axe', 'chernobog-dagger', 'khors-bow', 'rod-staff', 'sigismund-bell', 'belobog-shield', 'vyraj-quiver', 'boruta-claw', 'rozhanitsy-spindle', 'volkhv-hood',
      'wrymouth-helmet', 'wernyhora-kaftan', 'bathory-armor', 'vila-robe', 'piast-crown', 'saint-florian-chasuble', 'kmicic-gloves', 'pozvizd-boots', 'dzidzilela-necklace', 'snake-king-ring', 'thunderstone',
      // The thirteenth bases, from class level 500 (1476, the author's picks).
      'wolodyjowski-sabre', 'volot-axe', 'madej-dagger', 'polel-bow', 'jarilo-staff', 'kalisz-chalice', 'vineta-shield', 'lisowczyk-quiver', 'jungingen-misericorde', 'kadlubek-chronicle', 'liczyrzepa-hood',
      'varna-helmet', 'sabala-serdak', 'chodkiewicz-armor', 'white-lady-robe', 'otto-diadem', 'kordecki-habit', 'podbipieta-gloves', 'ondraszek-boots', 'switezianka-necklace', 'halszka-ring', 'water-of-life',
    ],
  },
  // The universal materials, one picture for each rarity (#295), the parts
  // the Stół rozbiórki makes and the treasure chest, 32×32. The pictures of
  // [Trofea]
  // the creatures' own materials of before 13.12.2026 stay in
  // art/materials/ off this list: since #343 they are the creatures'
  // trophies (trophySprite, data/trophies.json), and art/prompts.json draws
  // new material icons in the style of one of them (rat-tail.png).
  // [Trofea: else]
  // // the creatures' own materials of before 13.12.2026 stay in
  // // art/materials/ off this list, and art/prompts.json draws new material
  // // icons in the style of one of them (rat-tail.png).
  // [/Trofea]
  materials: {
    size: 32,
    ids: [
      'material-common', 'material-rare', 'material-unique', 'material-epic', 'material-legendary', 'material-mythic', 'material-divine',
      'scraps', 'straps', 'fittings', 'shards', 'amber', 'bloodstone', 'star-shard', 'chest',
    ],
  },
  // The skills of the classes (data/skills.json), 48×48.
  skills: {
    size: 48,
    ids: [
      'power-strike', 'wide-sweep', 'unyielding', 'aimed-shot', 'arrow-rain', 'pinning-shot', 'fireball', 'frost-gust', 'mana-shield', 'prayer-of-health', 'exorcism', 'blessing', 'backstab', 'poisoned-blade', 'shadow-dance',
      // The class evolutions' skills. Eleven icons of this list were drawn
      // anew on 22.12.2026 (DECISIONS.md, „Ikony umiejętności”).
      'crushing-blow', 'blood-frenzy', 'millstone', 'riposte', 'indomitable', 'challenge', 'piercing-shot', 'ambush-shot', 'arrow-storm', 'storm-cloud',
      'barbed-arrow', 'falcon', 'fire-burst', 'elemental-ray', 'blizzard', 'ice-lance', 'mana-mirror', 'elemental-summon', 'renewal', 'miracle',
      'judgement', 'verdict', 'great-blessing', 'psalm', 'execution', 'death-mark', 'black-venom', 'toxic-slime', 'blade-dance', 'shadow-whirl',
      // The second forms' skills at class level 100 (22.12.2026), a form a
      // line. One taken off this list, its file with it, shows the skill it
      // grew from again (artChain).
      'shattering-blow', 'berserker-roar',
      'steel-whirl', 'duel',
      'unbending', 'shield-wall',
      'heart-shot', 'target-lock',
      'sky-thunder', 'thunder-orb',
      'harpoon', 'wolf-call',
      'meteor-shower', 'elemental-harmony',
      'ice-star', 'ice-armor',
      'ent-summon', 'bear-summon',
      'great-renewal', 'life-aura',
      'final-verdict', 'pyre',
      'choir', 'divine-shield',
      'beheading', 'vanish',
      'raise-dead', 'curse-of-decay',
      'blade-storm', 'shadow-double',
      // The third forms' skills at class level 200, as the author accepted
      // them (823).
      'smashing-blow', 'slaughter', 'steel-hurricane', 'cheers', 'unbroken', 'earthquake', 'master-shot', 'steady-hand', 'perun-wrath', 'thunder-sign',
      'pack-leader', 'eagle-talon', 'cataclysm', 'elemental-shield', 'ice-storm', 'ice-tomb', 'oak-awakening', 'bison-call', 'miraculous-healing', 'holy-light',
      'last-judgment', 'holy-seal', 'hymn', 'vision', 'final-blow', 'blood-mark', 'army-of-dead', 'death-touch', 'shadow-storm', 'eclipse',
      // The fourth forms' skills at class level 300, as the author chose them
      // (1100), the Pradawne stado's own since 22.12.2026.
      'carnage', 'breach', 'glory-hurricane', 'champion-challenge', 'mountain-wrath', 'titan-shield', 'heaven-arrow', 'star-rain', 'perun-storm', 'ball-lightning',
      'pack-chief', 'bear-call', 'primal-chaos', 'elemental', 'ice-eternity', 'ice-heart', 'oak-of-ages', 'ancient-herd', 'divine-healing', 'wings-of-light',
      'day-of-wrath', 'pillar-of-light', 'clairvoyance', 'fate-reversal', 'soul-harvest', 'scythe-dance', 'navia-legion', 'navia-mist', 'eternal-night', 'shadow-strike',
      // The fifth forms' skills at class level 400, as the author accepted
      // them (1265).
      'devastation', 'last-frenzy', 'gods-hurricane', 'triumph', 'earth-wrath', 'stronghold', 'comet', 'constellation', 'perun-arrows', 'storm-eye',
      'white-pack', 'aurochs-call', 'world-genesis', 'sunbirth', 'great-frost', 'winter-cloak', 'eternal-grove', 'eternal-herd', 'six-wings', 'breath-of-life',
      'fiery-sword', 'heavenly-host', 'destiny', 'book-of-fate', 'last-harvest', 'soul-lament', 'eternal-legion', 'pestilence', 'thousand-shadows', 'starless-night',
    ],
  },
  // The character walking in place on the Walka scene, <class>-<look> or an
  // evolution's <evolution>-<look>: eight frames of 128×128 in a row, facing
  // right, drawn from the portraits and animated by PixelLab (DECISIONS.md,
  // "Chody od zera"). A skin tone other than the one drawn has its own
  // recoloured file, as a portrait does (tools/walk-tones.py).
  walkers: {
    width: 1024,
    height: 128,
    ids: [
      'warrior-female', 'warrior-male', 'archer-female', 'archer-male', 'mage-female', 'mage-male', 'cleric-female', 'cleric-male', 'shadow-female', 'shadow-male',
      'guardian-female', 'guardian-male', 'sniper-female', 'sniper-male', 'ice-lord-female', 'ice-lord-male', 'priest-female', 'priest-male', 'assassin-female', 'assassin-male',
      'barbarian-female', 'barbarian-male', 'gladiator-female', 'gladiator-male', 'storm-archer-female', 'storm-archer-male', 'hunter-female', 'hunter-male',
      'elementalist-female', 'elementalist-male', 'arcanist-female', 'arcanist-male', 'healer-female', 'healer-male', 'inquisitor-female', 'inquisitor-male',
      'poisoner-female', 'poisoner-male', 'night-dancer-female', 'night-dancer-male',
      // The second forms at class level 100.
      'berserker-female', 'berserker-male', 'arena-champion-female', 'arena-champion-male', 'bastion-female', 'bastion-male', 'marksman-female',
      'marksman-male', 'thunder-lord-female', 'thunder-lord-male', 'master-hunter-female', 'master-hunter-male', 'archmage-female', 'archmage-male',
      'winter-lord-female', 'winter-lord-male', 'druid-female', 'druid-male', 'miracle-worker-female', 'miracle-worker-male',
      'grand-inquisitor-female', 'grand-inquisitor-male', 'high-priest-female', 'high-priest-male', 'kingslayer-female', 'kingslayer-male',
      'necromancer-female', 'necromancer-male', 'phantom-female', 'phantom-male',
      // The third forms at class level 200, as the author accepted them (822,
      // the riders drawn anew one by one; the large ones in walk.rider.large).
      'horde-slayer-female', 'horde-slayer-male', 'arena-legend-female', 'arena-legend-male', 'colossus-female', 'colossus-male',
      'bow-master-female', 'bow-master-male', 'perun-chosen-female', 'perun-chosen-male', 'wild-lord-female', 'wild-lord-male',
      'elemental-avatar-female', 'elemental-avatar-male', 'frost-monarch-female', 'frost-monarch-male', 'archdruid-female', 'archdruid-male',
      'saint-female', 'saint-male', 'demon-slayer-female', 'demon-slayer-male', 'prophet-female', 'prophet-male', 'godslayer-female', 'godslayer-male',
      'lich-female', 'lich-male', 'shadow-lord-female', 'shadow-lord-male',
      // The fourth forms at class level 300 (Lodowa Bogini and Niebiańska Łuczniczka with
      // their fixes 1108 and 1109, accepted 19.11.2026), shown only where FOURTH_EVOLUTION is on.
      'ravager-female', 'ravager-male', 'immortal-female', 'immortal-male', 'titan-female', 'titan-male',
      'celestial-archer-female', 'celestial-archer-male', 'thunderer-female', 'thunderer-male', 'beast-lord-female', 'beast-lord-male', 'primordial-female',
      'primordial-male', 'frost-god-female', 'frost-god-male', 'elder-druid-female', 'elder-druid-male', 'archangel-female', 'archangel-male',
      'heaven-avenger-female', 'heaven-avenger-male', 'seer-female', 'seer-male', 'soul-reaper-female', 'soul-reaper-male',
      'navia-king-female', 'navia-king-male', 'dark-prince-female', 'dark-prince-male',
      // The fifth forms at class level 400, as the author accepted them (1257,
      // 1259, 1261, 1263), shown only where FIFTH_EVOLUTION is on.
      'unstoppable-female', 'unstoppable-male', 'gods-champion-female', 'gods-champion-male', 'world-shield-female', 'world-shield-male',
      'star-lord-female', 'star-lord-male', 'perun-son-female', 'perun-son-male', 'hunt-god-female', 'hunt-god-male',
      'demiurge-female', 'demiurge-male', 'winter-incarnate-female', 'winter-incarnate-male', 'wilds-father-female', 'wilds-father-male',
      'seraph-female', 'seraph-male', 'heaven-sword-female', 'heaven-sword-male', 'all-seeing-female', 'all-seeing-male',
      'soul-lord-female', 'soul-lord-male', 'navia-emperor-female', 'navia-emperor-male', 'dark-king-female', 'dark-king-male',
      'skin-night-raven-female', 'skin-night-raven-male', 'skin-forest-lord-female', 'skin-forest-lord-male',
      'skin-perun-female', 'skin-perun-male',
      'skin-dawn-female', 'skin-dawn-male', 'skin-eclipse-female', 'skin-eclipse-male',
      // The winter outfits of Szczodre Gody, sold in December (1044).
      'skin-winter-warrior-female', 'skin-winter-warrior-male', 'skin-winter-archer-female', 'skin-winter-archer-male',
      'skin-winter-mage-female', 'skin-winter-mage-male', 'skin-winter-cleric-female', 'skin-winter-cleric-male',
      'skin-winter-shadow-female', 'skin-winter-shadow-male',
      // The outfit of New Year's Eve, one for every class (newyear.js).
      'skin-newyear-female', 'skin-newyear-male',
      // The months' outfits of the subscription, for every class too
      // (data/insight.json).
      'skin-narrator-female', 'skin-narrator-male', 'skin-system-female', 'skin-system-male',
      // The old gods of the Slavs, an outfit for each class.
      'skin-gods-warrior-female', 'skin-gods-warrior-male', 'skin-gods-archer-female', 'skin-gods-archer-male',
      'skin-gods-mage-female', 'skin-gods-mage-male', 'skin-gods-cleric-female', 'skin-gods-cleric-male',
      'skin-gods-shadow-female', 'skin-gods-shadow-male',
      // Five more outfits of the Sklep Systemu, one for each class, walking
      // as the author accepted them (1618–1627, 1643, 1645).
      'skin-paladin-female', 'skin-paladin-male', 'skin-dragon-scale-female', 'skin-dragon-scale-male',
      'skin-steppe-female', 'skin-steppe-male', 'skin-deep-female', 'skin-deep-male',
      'skin-fox-female', 'skin-fox-male',
      // [Epickie skórki]
      // The epic skins.
      'skin-mountain-spirit-female', 'skin-mountain-spirit-male', 'skin-wrath-of-heavens-female', 'skin-wrath-of-heavens-male', 'skin-moth-female', 'skin-moth-male',
      'skin-bird-of-vyraj-female', 'skin-bird-of-vyraj-male', 'skin-living-glass-female', 'skin-living-glass-male', 'skin-last-cut-female', 'skin-last-cut-male',
      // [/Epickie skórki]
    ],
  },
  // The ethereal narrator of the introduction, reading its scroll (narrator.js).
  narrator: {
    width: 96,
    height: 128,
    ids: ['narrator'],
  },
  // The inner regions' scenes in their circles on the Walka screen, 128×128
  // (area-art.js keeps a vector scene for a place without one).
  areas: {
    size: 128,
    ids: [
      'windfalls-edge', 'fox-ravines', 'raven-hollows', 'viper-heaps', 'boar-thicket', 'mossy-boulders', 'spider-gully', 'lynx-ridge', 'wolf-circles', 'glade-heart',
      'reed-beds', 'beaver-dams', 'drowned-forest', 'willow-isles', 'old-riverbed', 'crane-meadows', 'leech-pools', 'sundew-field', 'smoldering-peat',
      'old-diggings',
      'black-alder-carr', 'black-tarn', 'sunken-shrine', 'quaking-bog', 'rokita-deep',
      'heather-dunes', 'resin-pinewood', 'drifting-sands', 'tar-pits', 'burnt-forest',
      'spruce-dusk', 'fern-thicket', 'forgotten-track', 'mossy-dell', 'wild-den', 'creaking-pines', 'rotting-logs', 'devils-crossroads',
      'plague-graves', 'eclipsed-glade',
      'grey-scree', 'windy-ridge', 'devils-stones', 'vulture-crags', 'stone-throne',
      'fir-slope', 'witches-path', 'misty-ravine', 'witch-glade', 'cursed-manor',
      'stone-rampart', 'witch-kitchen', 'dance-circle', 'stone-altars', 'baba-yaga-hut',
      'misty-shore', 'viburnum-bridge', 'forefathers-isle', 'crossing-of-the-dead', 'gate-of-nav',
      'eternal-pastures', 'golden-ravines', 'serpent-springs', 'veles-oakwood', 'veles-court',
      'frozen-caves', 'road-of-the-dead', 'black-lake', 'chernobog-stronghold', 'koschei-castle',
      'rocky-cape', 'shipwreck-bay', 'sea-caves', 'white-stone', 'green-oak',
      'bark-cliffs', 'fungus-terraces', 'honey-hives', 'amber-cascades', 'bottomless-hollow',
      'great-fork', 'cloud-bridges', 'sea-of-leaves', 'moon-cradle', 'highest-bough',
      'vyraj-gates', 'golden-orchards', 'milk-river', 'flower-hills', 'sun-grove',
      'bright-clouds', 'rainbow-stairs', 'eternal-dawn', 'star-hearths', 'white-city',
      'above-the-clouds', 'hailstorm', 'split-oaks', 'svarog-smithy', 'perun-peak',
    ],
  },
  // The lands' wide scenes, dim behind the text of their cards, 192×96.
  lands: {
    width: 192,
    height: 96,
    ids: ['windfalls', 'stone-glade', 'backwaters', 'peat-bogs', 'black-bog', 'pine-dunes', 'silent-wilds', 'new-moon-depths', 'scree-slopes', 'fir-forest', 'bald-mountain', 'navia-marshes', 'veles-meadows', 'sunless-land', 'isle-of-buyan', 'great-trunk', 'sky-boughs', 'vyraj', 'belobog-heaven', 'world-summit'],
  },
  // The camp's buildings, <building>-<look> for the looks of levels 1–3, 4–7
  // and 8–10 (8–19 for the resource buildings, whose fourth look is the
  // Warownia's level 20), 128×96 (camp-art.js keeps a vector drawing for a look without
  // one).
  // The camp board's ground, without paths (camp-art.js draws them): the
  // glade at the camp's levels 1–3, 4–7 and 8–10, its fence and palisade
  // growing, all of them at the picture's edges.
  board: {
    width: 320,
    height: 480,
    ids: ['camp-1', 'camp-2', 'camp-3'],
  },
  // The same glades on the taller board the camp has with the Osada: a band
  // of 83 rows more in their middle, below the Magazyn's row.
  'board-tall': {
    width: 320,
    height: 563,
    ids: ['camp-1', 'camp-2', 'camp-3'],
  },
  // The Warownia's board (606 A): the taller board in its third look with
  // stone walls in place of the palisade and two bands more below the
  // Osada's, for the Warownia's buildings (tools/fortress-board-walls.py).
  'board-fortress': {
    width: 320,
    height: 729,
    ids: ['fortress'],
  },
  // The same boards under snow, for the winter camp of Szczodre Gody (all
  // of December; 1044.3): the glade's snow of 1048 A, painted by PixelLab
  // into each board. A board without its winter picture keeps its own.
  'board-winter': {
    width: 320,
    height: 480,
    ids: ['camp-1', 'camp-2', 'camp-3'],
  },
  'board-tall-winter': {
    width: 320,
    height: 563,
    ids: ['camp-1', 'camp-2', 'camp-3'],
  },
  'board-fortress-winter': {
    width: 320,
    height: 729,
    ids: ['fortress'],
  },
  // The taller board and the Warownia's with one strip of 96 rows more, below the
  // Osada's, for the Chata (camp-art.js, HOME_BAND), and both of them under snow
  // (tools/old-camp-art.py).
  'board-home': {
    width: 320,
    height: 659,
    ids: ['camp-1', 'camp-2', 'camp-3'],
  },
  'board-home-winter': {
    width: 320,
    height: 659,
    ids: ['camp-1', 'camp-2', 'camp-3'],
  },
  'board-fortress-home': {
    width: 320,
    height: 825,
    ids: ['fortress'],
  },
  'board-fortress-home-winter': {
    width: 320,
    height: 825,
    ids: ['fortress'],
  },
  // The same boards in the look of the camp of the future, the whole camp's
  // look sold in the Sklep Systemu (#292, cosmetics camp-style-future; the
  // author, 1726: „Obóz przyszłości jest okey”): the author's picture of the
  // camp of the future emptied of its buildings by PixelLab, its steel walls
  // at the camp's top level; at the lower levels PixelLab redrew only what
  // lies around its floor, a low railing and then the open glade. With the
  // Osada and in the Warownia the band below the Magazyn and the Kopalnia
  // repeats, as the board grows taller (TALL_BAND, FORTRESS_BANDS in
  // camp-art.js), its glowing branch running to the rows below. Its
  // buildings stand on it from camp-future. A board without its picture
  // keeps the camp's own.
  'board-future': {
    width: 320,
    height: 480,
    ids: ['camp-1', 'camp-2', 'camp-3'],
  },
  'board-tall-future': {
    width: 320,
    height: 563,
    ids: ['camp-1', 'camp-2', 'camp-3'],
  },
  'board-fortress-future': {
    width: 320,
    height: 729,
    ids: ['fortress'],
  },
  // The two taller ones with the strip for the Chata, as board-home and
  // board-fortress-home have it.
  'board-home-future': {
    width: 320,
    height: 659,
    ids: ['camp-1', 'camp-2', 'camp-3'],
  },
  'board-fortress-home-future': {
    width: 320,
    height: 825,
    ids: ['fortress'],
  },
  // Each building cut to its outline, at most 128 × 96, and the Kamień
  // węgielny Warowni on the board with the Osada. The Warownia's buildings
  // after them (578, 585, 588); the Plac treningowy's looks 2 and 3 were
  // completed past their 128 × 96 frame by PixelLab (608 A, 609 A), so a
  // picture may be up to 160 × 128. The Chata has one for each of its levels
  // (tools/old-camp-art.py). Last, the Zbieracz Systemu's icon by the Skrzynia
  // Konta, 32 × 32 (data/camp.json, collector.art).
  camp: {
    width: 160,
    height: 128,
    fit: true,
    ids: [
      'sawmill-1', 'sawmill-2', 'sawmill-3', 'sawmill-4', 'quarry-1', 'quarry-2', 'quarry-3', 'quarry-4', 'mine-1', 'mine-2', 'mine-3', 'mine-4',
      'midas-lake-1', 'midas-lake-2', 'midas-lake-3', 'midas-lake-4', 'campfire-1', 'campfire-2', 'campfire-3', 'loot-shed-1', 'loot-shed-2', 'loot-shed-3',
      'scrap-bench-1', 'scrap-bench-2', 'scrap-bench-3', 'anvil-1', 'anvil-2', 'anvil-3', 'craft-table-1', 'craft-table-2', 'craft-table-3',
      'quarters-1', 'quarters-2', 'quarters-3', 'cornerstone-1',
      'training-yard-1', 'training-yard-2', 'training-yard-3', 'armory-1', 'armory-2', 'trophy-hall-1', 'trophy-hall-2', 'trophy-hall-3',
      'watchtower-1', 'watchtower-2', 'watchtower-3', 'system-altar-1', 'system-altar-2', 'system-altar-3',
      'greenhouse-1', 'greenhouse-2', 'greenhouse-3', 'shrine-1', 'shrine-2', 'shrine-3',
      'house-1', 'house-2', 'house-3', 'house-4', 'house-5',
      'house-1-thatch', 'house-2-thatch', 'house-3-thatch', 'house-4-thatch', 'house-5-thatch', 'house-1-red', 'house-2-red', 'house-3-red', 'house-4-red', 'house-5-red',
      'house-1-white', 'house-2-white', 'house-3-white', 'house-4-white', 'house-5-white', 'house-1-carved', 'house-2-carved', 'house-3-carved', 'house-4-carved', 'house-5-carved',
      'collector-spirit',
    ],
  },
  // The camp's buildings in the look of the camp of the future (#292), as in
  // `camp`: each building of the author's picture drawn alone by PixelLab,
  // with its smaller and its grander looks. The Chata at each of its levels, in every look
  // it has from outside, stands on its old boards alone („Stary obóz przyszłości”).
  'camp-future': {
    width: 160,
    height: 128,
    fit: true,
    ids: [
      'sawmill-1', 'sawmill-2', 'sawmill-3', 'sawmill-4', 'quarry-1', 'quarry-2', 'quarry-3', 'quarry-4', 'mine-1', 'mine-2', 'mine-3', 'mine-4',
      'midas-lake-1', 'midas-lake-2', 'midas-lake-3', 'midas-lake-4', 'campfire-1', 'campfire-2', 'campfire-3', 'loot-shed-1', 'loot-shed-2', 'loot-shed-3',
      'scrap-bench-1', 'scrap-bench-2', 'scrap-bench-3', 'anvil-1', 'anvil-2', 'anvil-3', 'craft-table-1', 'craft-table-2', 'craft-table-3',
      'quarters-1', 'quarters-2', 'quarters-3', 'cornerstone-1',
      'training-yard-1', 'training-yard-2', 'training-yard-3', 'armory-1', 'armory-2', 'trophy-hall-1', 'trophy-hall-2', 'trophy-hall-3',
      'watchtower-1', 'watchtower-2', 'watchtower-3', 'system-altar-1', 'system-altar-2', 'system-altar-3',
      'greenhouse-1', 'greenhouse-2', 'greenhouse-3', 'shrine-1', 'shrine-2', 'shrine-3',
      'house-1', 'house-2', 'house-3', 'house-4', 'house-5',
      'house-1-thatch', 'house-2-thatch', 'house-3-thatch', 'house-4-thatch', 'house-5-thatch', 'house-1-red', 'house-2-red', 'house-3-red', 'house-4-red', 'house-5-red',
      'house-1-white', 'house-2-white', 'house-3-white', 'house-4-white', 'house-5-white', 'house-1-carved', 'house-2-carved', 'house-3-carved', 'house-4-carved', 'house-5-carved',
    ],
  },
  // The herbs as they grow on the beds of the Szklarnia (greenhouse.js), 32×32, their
  // stems at the lower edge, and what comes up first of any of them.
  beds: {
    size: 32,
    ids: [
      'sprout', 'seedling',
      'comfrey', 'mugwort', 'nettle', 'plantain', 'st-johns-wort', 'calamus', 'arnica', 'wormwood', 'valerian', 'cranberry', 'aconite', 'mistletoe', 'fern-blossom',
      'adders-tongue', 'mandrake', 'henbane', 'springwort', 'golden-root',
    ],
  },
  // The herbs of Zielarstwo, 32×32, filled in as they are approved.
  herbs: {
    size: 32,
    ids: [
      'comfrey', 'mugwort', 'nettle', 'plantain', 'st-johns-wort', 'calamus', 'arnica', 'wormwood', 'valerian', 'cranberry', 'aconite', 'mistletoe', 'fern-blossom',
      // From the 100th level of Zielarstwo (952.1), the author's picks 955.
      'adders-tongue', 'mandrake', 'henbane', 'springwort', 'golden-root',
    ],
  },
  // The potions of Alchemia, 32×32, filled in as they are approved, Jagna's
  // six rare recipes (121 A) with the author's picks among the drafts (670).
  potions: {
    size: 32,
    ids: [
      'lesser-healing', 'lesser-mana', 'lesser-speed', 'healing', 'mana', 'antidote', 'speed', 'stoneskin-brew', 'strength-brew', 'focus-draught',
      'greater-healing', 'greater-mana', 'greater-speed', 'aconite-oil', 'mistletoe-elixir', 'fern-brew',
      'owl-draught', 'bearskin-brew', 'wolf-strength-brew', 'burn-brew', 'evil-eye-brew', 'jagna-balm',
      // From the 100th level of Alchemia (952.2), the author's picks 954.
      'mana-elixir', 'great-healing-balm', 'bison-hide-brew', 'aurochs-strength-brew', 'falcon-eye-draught', 'halny-wind-draught', 'henbane-oil', 'springwort-elixir', 'living-water',
    ],
  },
  // The camp's resources (data/resources.json), 32×32, shown at the size of
  // the line icons they replace.
  resources: {
    size: 32,
    ids: ['wood', 'stone', 'iron-ore'],
  },
  // The coin of gold and the hourglass of Punkty Czasu where their line icons
  // stood, and the Encyclopedia's corner of the top bar, 32×32. Punkty
  // Systemu keep their line icon (the author: "tylko Punkty Systemu będą w
  // takiej wyróżniającej formie jak do tej pory"). The Kowadło's two
  // scrolls, the Zwój ochronny and the Zwój utrwalenia (598 C). The Kulka
  // Systemu over the Walka scene (data/orbs.json, orbs.js). The Znak Gildii
  // (1202 A), the badges of the Bohaterowie tygodnia (1198 A) and the banner
  // over a land (1200 A), drawn in PixelLab, the author's picks.
  icons: {
    size: 32,
    // The Róg zbiórki and the Bestia's "Cios" and "Podcięcie" (1199 A,
    // 1203), drawn in PixelLab, the author's choice. The help of Pomoc przy
    // budowach i pracy (1196 A and B). The Rdzeń's slot in the equipment
    // (1646, version 2, the author's pick). The chest in a niche of the
    // Brama Wypraw (guild-gate.js). The Odłamki Szczeliny and the Honor of
    // Najazdy (invasions.js). The seal of the harsh wanted poster (wanted.js).
    // The Chata on „Odwiedź” (houseArt).
    ids: ['gold', 'time-points', 'encyclopedia', 'ward-scroll', 'steady-scroll', 'oblivion-scroll', 'fir-branch', 'system-orb', 'rally-horn', 'keeper-bowl', 'beast-strike', 'beast-undercut', 'guild-mark', 'hero-pillar', 'hero-slayer', 'hero-benefactor', 'land-banner', 'guild-help', 'core-slot', 'gate-chest', 'gate-nemesis-chest', 'rift-shard', 'rift-honor', 'poster-seal', 'house', 'lucky-horseshoe'],
  },
  // The menu's tabs: the bottom bar, the Postać's own tabs and the
  // computer's menu (1648 D, "Złoto", drawn in PixelLab, the author's pick;
  // art/prompts.json, ui, zloto-*). The Rdzeń's tab has the Rdzeń of the
  // equipment instead (icons, core-slot), as the author asked.
  nav: {
    size: 32,
    ids: ['character', 'combat', 'professions', 'settlement', 'community', 'camp', 'back', 'stats', 'skills', 'evolution'],
  },
  // The professions' icons (the Osiągnięcia's and the guild's help, which
  // once stood on the Profesje tab before its squares, #375), 48×48.
  professions: {
    size: 48,
    ids: ['herbalism', 'alchemy', 'crafting', 'mining', 'jewelcrafting', 'fishing', 'farming', 'cooking'],
  },
  // The classes' icons (#468; the author, 18.12.2026: „wygeneruj ikony
  // zamiast tych placeholderów w PixelLab”), 48×48 as the professions',
  // drawn in PixelLab in their style: the class tiles of the Rzemiosło.
  classes: {
    size: 48,
    ids: ['warrior', 'archer', 'mage', 'cleric', 'shadow', 'every'],
  },
  // The kinds of the reports on the Dziennik's pockets (screens/journal.js),
  // 48×48, drawn in PixelLab in the professions' style.
  journal: {
    size: 48,
    ids: ['all', 'hunts', 'portals', 'towers', 'labyrinth', 'work'],
  },
  // The parts of the Sklep Systemu by the kind of their goods (screens/shop.js), 48×48,
  // drawn in PixelLab in the professions' style.
  shop: {
    size: 48,
    ids: ['frame', 'background', 'aura', 'trail', 'mountSkin', 'pet', 'outfit', 'campStyle', 'space'],
  },
  // The sizes of Artefakty on the pockets of the Skrytka (screens/core.js), 48×48, drawn in
  // PixelLab in the professions' style: three, two or one crystal, as many as the sockets.
  'core-sizes': {
    size: 48,
    ids: ['all', 'large', 'medium', 'small'],
  },
  // The gems and ores of Górnictwo (data/professions.json, minerals), 32×32,
  // drawn in PixelLab (545).
  minerals: {
    size: 32,
    ids: ['quartz', 'agate', 'amethyst', 'emerald', 'sapphire', 'ruby', 'diamond', 'perun-ore', 'vyraj-ore', 'silver-ore', 'gold-ore', 'star-ore'],
  },
  // The keys to the gates of the Skraj Wszechświata (data/edge.json, keys), 32×32, drawn
  // in PixelLab, and the plain one of their pocket.
  keys: {
    size: 32,
    ids: ['herbalism', 'alchemy', 'crafting', 'mining', 'jewelcrafting', 'fishing', 'farming', 'cooking', 'cultivation', 'pocket'],
  },
  // The fish of Rybołówstwo (data/professions.json, fish), 32×32, drawn in
  // PixelLab (1001, 1057).
  fish: {
    size: 32,
    ids: ['roach', 'perch', 'crucian', 'bream', 'tench', 'carp', 'eel', 'pike', 'zander', 'trout', 'catfish', 'sturgeon', 'salmon', 'golden-carp', 'water-catfish', 'silverfish', 'drowned-pike', 'golden-fish'],
  },
  // The crops of Rolnictwo (data/professions.json, crops), 32×32, drawn in
  // PixelLab (1002, 1058).
  crops: {
    size: 32,
    ids: ['turnip', 'peas', 'millet', 'oats', 'cabbage', 'onion', 'carrot', 'rye', 'broad-bean', 'beet', 'wheat', 'buckwheat', 'pumpkin', 'poppy', 'garlic', 'giant-turnip', 'golden-ear', 'mokosh-grain'],
  },
  // The dishes of Gotowanie (data/professions.json, dishes), 32×32, drawn in
  // PixelLab (1003, 1059).
  dishes: {
    size: 32,
    ids: [
      'baked-turnip', 'pea-soup', 'fried-roach', 'millet-crucian', 'oat-kissel', 'fish-cabbage', 'fried-carp', 'zurek', 'eel-beans', 'borscht',
      'pike-pierogi', 'buckwheat-zander', 'campfire-trout', 'pumpkin-soup', 'fisherman-feast', 'kutia', 'garlic-salmon', 'golden-carp-herbs', 'switez-soup', 'mokosh-feast',
    ],
  },
  // The places where professions work, dim behind their cards, the
  // Ewolucja tab's spring behind its heading, and the Osada's rooms behind
  // their residents' cards (the Salon Gier's), 192×96.
  places: {
    width: 192,
    height: 96,
    ids: ['system-grove', 'system-workshop', 'system-workbench', 'system-mine', 'system-lapidary', 'system-pond', 'system-field', 'system-kitchen', 'system-spring', 'tower-solo', 'tower-party', 'guild-keep', 'casino-hall', 'trial-hall', 'wanted-board', 'portal-gold', 'portal-wood', 'portal-stone', 'portal-ore', 'portal-materials', 'portal-parts', 'arena'],
  },
  // The Komora Czasu's chamber in the Pustelnik's hut (#548, 3021), and
  // the middle of each of its three niches, where the slots stand; the
  // hourglass on its side in which an item's „Jakość” is drawn anew
  // (hermit-glass.js, which knows its bulbs).
  hermit: {
    width: 168,
    height: 96,
    ids: ['chamber-room', 'quality-room'],
    niches: [
      [44.5, 60],
      [81.5, 60],
      [117.5, 60],
    ],
  },
  // The Szczelina of Najazdy (invasions.js): a crack between two worlds over
  // three travellers with a lantern, 168×96.
  invasions: {
    width: 168,
    height: 96,
    ids: ['rift'],
  },
  // The Brama Wypraw's week of bosses (guild-gate.js, 22.12.2026): the gate
  // in the light of its torches (`scene`) and at dusk, the torches out
  // (`dusk`, made of it), 168×112. Where the bosses stand: each niche's middle, its floor, how
  // wide and how tall it is inside, and the gateway's, in the scene's
  // pixels.
  gate: {
    width: 168,
    height: 112,
    ids: ['scene', 'dusk'],
    niches: [
      [18.5, 37, 20, 27],
      [44, 37, 20, 27],
      [70.5, 37, 21, 27],
      [97.5, 37, 21, 27],
      [124, 37, 20, 27],
      [148.5, 37, 19, 27],
    ],
    gateway: [84, 100, 48, 45],
  },
  // The same week in the Leże Bestii (GUILD_DEN): its own scene of grey
  // stone, with the Skrzynia Bestii beside the arch (`chest`).
  den: {
    width: 168,
    height: 112,
    ids: ['scene', 'dusk'],
    niches: [
      [16.5, 37, 20, 27],
      [43, 37, 20, 27],
      [71, 37, 21, 27],
      [100, 37, 21, 27],
      [128, 37, 20, 27],
      [154.5, 37, 20, 27],
    ],
    gateway: [85, 101, 48, 45],
    chest: [150.5, 100, 20, 18],
  },
  // The land of a week's Mapa za Bramą seen from above (guild-map.js), under
  // its roads and places.
  maps: {
    width: 256,
    height: 176,
    ids: ['windfalls', 'stone-glade', 'backwaters', 'peat-bogs', 'black-bog', 'pine-dunes', 'silent-wilds', 'new-moon-depths', 'scree-slopes', 'fir-forest', 'bald-mountain', 'navia-marshes', 'veles-meadows', 'sunless-land', 'isle-of-buyan', 'great-trunk', 'sky-boughs', 'vyraj', 'belobog-heaven', 'world-summit'],
  },
  // Its twelve places, each in a circle on that land.
  'map-places': {
    size: 128,
    ids: ['bridge', 'watchtower', 'chapel', 'smithy', 'mill', 'camp', 'ford', 'circle', 'cave', 'manor', 'lodge', 'graves'],
  },
  // The square scenes of a screen's doors (the Walka's five parts,
  // combat-modes.js; the author: „Kwadraty przenoszące do danego modułu,
  // do tych kwadratów tła odpowiednie z PixelLab i pod nimi podpisy”,
  // 15.12.2026; the Salon Gier's games and the Karty's pages, casino.js,
  // cards.js, #354; the Społeczność's five parts, screens/community.js,
  // #372; the Profesje's eight and the Awatar's, screens/professions.js,
  // #375; the Arena's four parts, pvp-arena.js, #386), 126×126, and the wide
  // one of the Skraj Wszechświata under the Walka's (3751).
  squares: {
    width: 126,
    height: 126,
    wide: { width: 384, height: 128, ids: ['combat-edge'] },
    ids: [
      'combat-explore',
      'combat-portals',
      'combat-towers',
      'combat-world-boss',
      'combat-cultivation',
      'combat-invasions',
      'combat-edge',
      'family-beast',
      'family-bird',
      'family-insect',
      'family-snake',
      'family-spider',
      'family-spirit',
      'family-stone',
      'achievements-combat',
      'achievements-lands',
      'achievements-character',
      'achievements-home',
      'achievements-professions',
      'achievements-goods',
      'achievements-cards',
      'achievements-arena',
      'achievements-guild',
      'achievements-towers',
      'achievements-social',
      'achievements-events',
      'casino-lottery',
      'casino-wheel',
      'casino-cards',
      'casino-bandit',
      'cards-play',
      'cards-packs',
      'cards-deck',
      'community-friends',
      'community-ranking',
      'community-guilds',
      'community-party',
      'community-fame',
      'ranking-characters',
      'ranking-towers',
      'ranking-guilds',
      'ranking-houses',
      'professions-herbalism',
      'professions-alchemy',
      'professions-crafting',
      'professions-mining',
      'professions-jewelcrafting',
      'professions-fishing',
      'professions-farming',
      'professions-cooking',
      'professions-avatar',
      'arena-fights',
      'arena-teams',
      'arena-cards',
      'arena-table',
      // [Bractwa]
      // The Świat's two squares (#366, 1797; PixelLab, 2466 A and 2467 B):
      // the Osada and the Teren Bractw.
      'world-settlement',
      'world-brotherhoods',
      // [/Bractwa]
      // The Pustelnik's hut (#548, hermit.js): its two spaces and the four
      // squares behind them.
      // The Tablica zleceń's two (settlement.js).
      'board-orders',
      'board-wanted',
      // The parts of the Karczma, the Chata zielarki and the Garbarnia
      // (part-row.js).
      'tavern-mug',
      'tavern-companions',
      'tavern-food',
      'herbalist-buy',
      'herbalist-sell',
      'tannery-buy',
      'tannery-sell',
      'tannery-stitch',
      // The guild's Sala Narad's (guild-hall.js), its Gildia's the Społeczność's.
      'guild-members',
      'guild-forum',
      'guild-chronicle',
      'guild-stall',
      // The parts of the Rzemiosło and of the Jubilerstwo (workshop-tiles.js).
      'workshop-scrolls',
      'workshop-parts',
      'workshop-storage',
      'lapidary-setting',
      'lapidary-transmute',
      // And the guild's Tablica's (guild-notice-board.js).
      'guild-trials',
      // The two Wieże (tower-board.js).
      'towers-solo',
      'towers-party',
      // And the two parts' of the Dziennik and of "Co nowego?" (screens/journal.js, news.js).
      'journal-reports',
      'journal-system',
      'news-big',
      'news-all',
      'stable-horse',
      // The two on top of the Sklep Systemu (screens/shop.js).
      'shop-limited',
      'shop-lowered',
      'market-exchange',
      'market-chest',
      'tent-siege',
      'tent-lands',
      'tent-conquest',
      'guild-requests',
      'hermit-growth',
      'hermit-time',
      'hermit-scroll',
      'hermit-evolution',
      'hermit-time-points',
      'hermit-chamber',
      'hermit-quality',
      'hermit-level',
      // The Targowisko's four (market-pages.js; PixelLab, `targ-*`; the author
      // chose them on 22.12.2026).
      'market-buy',
      'market-sell',
      'market-mine',
      'market-merchants',
    ],
  },
  // The fights' boards under the formation of a fight's playback (arena.js;
  // 790 B, the Arena's sand), 192×160, a place's fightBoard in
  // data/settlement.json and a land's in data/regions.json.
  boards: {
    width: 192,
    height: 160,
    ids: ['arena-board', 'board-windfalls', 'board-stone-glade', 'board-backwaters', 'board-peat-bogs', 'board-black-bog', 'board-pine-dunes', 'board-silent-wilds', 'board-new-moon-depths', 'board-scree-slopes', 'board-fir-forest', 'board-bald-mountain', 'board-navia-marshes', 'board-veles-meadows', 'board-sunless-land', 'board-isle-of-buyan', 'board-great-trunk', 'board-sky-boughs', 'board-vyraj', 'board-belobog-heaven', 'board-world-summit'],
  },
  // The buildings of the Siedziba Gildii (data/guilds.json, seat), by the
  // building's id, 128×96 on a transparent ground: the first look the
  // author picked for each (623), drawn in PixelLab, for all their levels
  // until more looks come.
  guild: {
    width: 128,
    height: 96,
    ids: ['guild-banner', 'guild-treasury', 'guild-forge', 'scouts-house', 'guild-shrine'],
  },
  // The Gildia as a board (1348 A; data/guilds.json, board; GUILD_BOARD):
  // its court, a gród on a rocky hill, 320×512 (1368), and its places,
  // 128×96 on a transparent ground (1355–1361, the Namiot Wojenny without
  // its wall, 1369), drawn in PixelLab, the author's picks; no picture is
  // bigger than the court (`fit`). The Kącina keeps its picture of the
  // Siedziba (`guild`).
  'guild-board': {
    width: 320,
    height: 512,
    fit: true,
    ids: ['guild-court', 'guild-hall', 'guild-laboratory', 'guild-notice', 'guild-market', 'guild-den', 'guild-war-tent', 'guild-gate', 'guild-keeper'],
  },
  // The gods of the Kącina (data/guilds.json, shrine.gods; 1201 A), busts
  // as the residents', drawn in PixelLab.
  'guild/gods': {
    width: 96,
    height: 128,
    ids: ['perun', 'weles', 'swarog', 'mokosz'],
  },
  // The technologies of the Laboratorium Gildii (data/guilds.json,
  // laboratory.technologies, by their `art`; 1387.2; GUILD_BOARD), 48×48,
  // drawn in PixelLab in the professions' look, shown at twice their size
  // where the Siedziba's buildings show their pictures.
  laboratory: {
    size: 48,
    ids: ['tactics', 'commerce', 'smithing', 'tracking', 'mechanics', 'economy', 'training', 'recruitment'],
  },
  // Podbój's map of the Ziemie Niczyje (data/guilds.json, conquest; 1423 A),
  // 320×512 with its nine territories drawn in, from PixelLab, the author's
  // pick; shown only where CONQUEST is on.
  conquest: {
    width: 320,
    height: 512,
    ids: ['no-mans-land'],
  },
  // The events at the end of an exploration (data/events.json): the people
  // met, 96×128, and the scenes behind them, 192×96, filled in as they are
  // approved.
  events: {
    width: 96,
    height: 128,
    ids: [
      'wounded-woman', 'fern-flower', 'blue-mushroom', 'wandering-beggar', 'wayside-shrine', 'stuck-merchant', 'leshy', 'lost-child', 'forest-wedding', 'treasure-hunter', 'bog-herbalist', 'star-iron', 'ferryman', 'fireside-dice', 'refugees', 'old-soldier',
      // The events of 951 (14.11.2026), the author's picks 957.
      'bounty-hunters', 'robber-knight', 'skarbnik', 'snake-king', 'ghost-caravan', 'white-stag', 'forefathers-eve', 'boruta',
      // [Bractwa]
      // The brotherhoods' events (3380).
      'herbalists-bees', 'herbalists-mistletoe', 'herbalists-dew', 'herbalists-ring', 'herbalists-seedling', 'herbalists-oak',
      'smiths-horseshoe', 'smiths-ore', 'smiths-apprentice', 'smiths-anvil', 'smiths-forgery', 'smiths-mountain-forge',
      'hunters-snares', 'hunters-hound', 'hunters-calving', 'hunters-wolf', 'hunters-horn', 'hunters-track',
      'merchants-amber', 'merchants-weight', 'merchants-caravan', 'merchants-bill', 'merchants-salt', 'merchants-first-caravan',
      // [/Bractwa]
    ],
  },
  'event-scenes': {
    width: 192,
    height: 96,
    ids: [
      'forest-ambush', 'fern-glade',
      // [Bractwa]
      // Where the brotherhoods' events happen that name a place of their own
      // (drawn in PixelLab, 23.12.2026).
      'village-market', 'crossroads', 'forest-road', 'under-bridge',
      // [/Bractwa]
    ],
  },
  // The figures the evolutions' skills summon in fights, by the skill's id
  // (Przywołanie żywiołaka, Trujący Szlam, Przywołanie enta, Przebudzenie
  // dębu: 893 B and C, 13.11.2026): square, cut close around the figure,
  // shown in a card of its own before the summoner.
  summons: {
    size: 48,
    fit: true,
    // The Stwórca Żywiołów's Żywiołak (1140; drawn in PixelLab, 19.11.2026)
    // and the Miecz Niebios's Świetlisty rycerz of the Zastęp niebios (1264,
    // version 2; drawn in PixelLab, 26.11.2026), and the Cesarz Nawii's
    // Upiorny rycerz of the Wieczny legion (2276 B1; PixelLab, 18.12.2026).
    // The Arkanista's Żywiołak strikes with one of three elements and has a
    // picture for each (the author, 27.12.2026): of fire, its first one, of
    // ice and of lightning, the last two by the element after its skill.
    ids: ['elemental-summon', 'elemental-summon-frost', 'elemental-summon-lightning', 'toxic-slime', 'ent-summon', 'oak-awakening', 'elemental', 'heavenly-host', 'white-pack', 'eternal-grove', 'eternal-legion'],
  },
  // The Osada (data/settlement.json): its places on the board, by the
  // place's id, each cut to its outline, the Targowisko in the middle the
  // largest, and the torch that stands in a few places on it, burning and
  // put out; the residents' busts, 96×128; and the board's ground, twice
  // as tall as the camp's, which scrolls with the page. The Salon Gier
  // (`casino`, 528 H) and its host Szczęsny (`gamehost`, 529 C) are drawn
  // in PixelLab.
  settlement: {
    width: 192,
    height: 144,
    fit: true,
    ids: ['board', 'enchanter', 'hermitage', 'tavern', 'market', 'herbalist', 'forge', 'tannery', 'stable', 'casino', 'trial-hall', 'arena', 'oak', 'torch', 'torch-off'],
  },
  // The notes on the Tablica zleceń (order-notes.js): who asks, the four
  // masters' busts by their Bractwo (96×128), its wax seal (40×40) and the
  // acorn of the oak (32×32). In a folder of their own, so that the iPhone
  // app has them whatever other pictures it goes without
  // (tools/ios-client.mjs). The planks under the notes are among the Osada's
  // pictures (board-planks, styles.css).
  orders: {
    width: 96,
    height: 128,
    fit: true,
    ids: ['acorn', ...Object.keys(ORDER_FOLK).map((id) => `folk-${id}`), ...['herbalists', 'hunters', 'merchants', 'smiths'].flatMap((id) => [`master-${id}`, `seal-${id}`])],
    folk: ORDER_FOLK,
  },
  // The notes of the guild's Tablica (guild-trial-notes.js; NOTICE_TILES), drawn
  // in PixelLab: the trials' pictures the game did not have yet, and a threshold's
  // chest once it is opened (closed it is icons/gate-chest). The gods' wax seals
  // are in the same folder (godSeal, below).
  'guild-notice': {
    size: 32,
    ids: ['trial-arena', 'trial-anvil', 'trial-order', 'chest-open'],
  },
  // The Salon Gier's games on the screen (data/settlement.json, casino.show;
  // PixelLab, 550.1 C, 550.2 B): the Koło Fortuny and the Loteria's drum,
  // 128×128, and the ticket and the pointer over the wheel, 64×64.
  salon: {
    size: 128,
    ids: ['fortune-wheel', 'lottery-drum'],
  },
  'salon-small': {
    size: 64,
    ids: ['lottery-ticket', 'wheel-pointer'],
  },
  // The Jednoręki bandyta's machine (casino.show.bandit, #350; PixelLab):
  // its crest, its lever and its coin tray, each cut to its picture, at
  // most 160×160.
  bandit: {
    width: 160,
    height: 160,
    fit: true,
    ids: ['bandit-crest', 'bandit-lever', 'bandit-tray'],
  },
  residents: {
    width: 96,
    height: 128,
    // [Bractwa]
    // With the masters of the Bractwa (#366, 1790 B): Wiesna (1805, version
    // 2), Twardosz (1844, version 1), Jarogniew (1807, version 1) and
    // Sobiesława (1808, version 1), as the author accepted them.
    ids: ['headman', 'enchantress', 'hermit', 'innkeeper', 'herbalist', 'merchant', 'smith', 'tanner', 'groom', 'gamehost', 'builder-spirit', 'wiesna', 'twardosz', 'jarogniew', 'sobieslawa'],
    // [Bractwa: else]
    // ids: ['headman', 'enchantress', 'hermit', 'innkeeper', 'herbalist', 'merchant', 'smith', 'tanner', 'groom', 'gamehost', 'builder-spirit'],
    // [/Bractwa]
  },
  // The companions hired in the Karczma: a bust for each class and look,
  // other faces than the players' portraits (question 107 B), cut off the
  // plain background they were drawn on (tools/cut-bust.py), and for each
  // form they evolve into (COMPANION_FORMS).
  companions: {
    width: 96,
    height: 128,
    ids: ['warrior-female', 'warrior-male', 'archer-female', 'archer-male', 'mage-female', 'mage-male', 'cleric-female', 'cleric-male', 'shadow-female', 'shadow-male', ...COMPANION_FORMS],
    // `faceCentres`: the face's middle, [x, y], halfway between the eyes and
    // the mouth, read off each bust, where its round icon centres it
    // (companionFace); archer-female's a little right of her face, which
    // keeps the arrows the bust's edge cuts off outside the circle.
    faceCentres: {
      'warrior-female': [57, 51], 'warrior-male': [42, 44], 'archer-female': [45, 45], 'archer-male': [59, 51], 'mage-female': [58, 54],
      'mage-male': [68, 51], 'cleric-female': [57, 43], 'cleric-male': [56, 52], 'shadow-female': [58, 55], 'shadow-male': [57, 53],
      'archer-female-beast-lord': [53, 57], 'archer-female-bow-master': [58, 53], 'archer-female-celestial-archer': [59, 52], 'archer-female-hunt-god': [53, 52],
      'archer-female-hunter': [51, 51], 'archer-female-marksman': [52, 52], 'archer-female-master-hunter': [51, 55], 'archer-female-perun-chosen': [55, 51],
      'archer-female-perun-son': [52, 52], 'archer-female-sniper': [56, 54], 'archer-female-star-lord': [48, 54], 'archer-female-storm-archer': [51, 52],
      'archer-female-thunder-lord': [59, 57], 'archer-female-thunderer': [52, 55], 'archer-female-wild-lord': [54, 57], 'archer-male-beast-lord': [52, 57],
      'archer-male-bow-master': [56, 55], 'archer-male-celestial-archer': [56, 55], 'archer-male-hunt-god': [54, 58], 'archer-male-hunter': [47, 56],
      'archer-male-marksman': [57, 53], 'archer-male-master-hunter': [57, 54], 'archer-male-perun-chosen': [57, 53], 'archer-male-perun-son': [56, 54],
      'archer-male-sniper': [59, 56], 'archer-male-star-lord': [56, 54], 'archer-male-storm-archer': [56, 54], 'archer-male-thunder-lord': [57, 53],
      'archer-male-thunderer': [57, 56], 'archer-male-wild-lord': [57, 56], 'cleric-female-all-seeing': [53, 55], 'cleric-female-archangel': [52, 53],
      'cleric-female-demon-slayer': [54, 52], 'cleric-female-grand-inquisitor': [54, 57], 'cleric-female-healer': [54, 57], 'cleric-female-heaven-avenger': [54, 57],
      'cleric-female-heaven-sword': [56, 56], 'cleric-female-high-priest': [52, 63], 'cleric-female-inquisitor': [54, 56], 'cleric-female-miracle-worker': [52, 55],
      'cleric-female-priest': [55, 50], 'cleric-female-prophet': [56, 54], 'cleric-female-saint': [55, 52], 'cleric-female-seer': [52, 56],
      'cleric-female-seraph': [57, 53], 'cleric-male-all-seeing': [56, 57], 'cleric-male-archangel': [55, 56], 'cleric-male-demon-slayer': [57, 55],
      'cleric-male-grand-inquisitor': [56, 56], 'cleric-male-healer': [56, 56], 'cleric-male-heaven-avenger': [54, 56], 'cleric-male-heaven-sword': [57, 56],
      'cleric-male-high-priest': [56, 63], 'cleric-male-inquisitor': [57, 58], 'cleric-male-miracle-worker': [56, 58], 'cleric-male-priest': [54, 56],
      'cleric-male-prophet': [58, 57], 'cleric-male-saint': [56, 60], 'cleric-male-seer': [55, 63], 'cleric-male-seraph': [55, 58],
      'mage-female-arcanist': [57, 56], 'mage-female-archdruid': [55, 59], 'mage-female-archmage': [57, 53], 'mage-female-demiurge': [54, 56],
      'mage-female-druid': [56, 56], 'mage-female-elder-druid': [53, 59], 'mage-female-elemental-avatar': [57, 54], 'mage-female-elementalist': [57, 56],
      'mage-female-frost-god': [55, 60], 'mage-female-frost-monarch': [55, 56], 'mage-female-ice-lord': [56, 56], 'mage-female-primordial': [54, 56],
      'mage-female-wilds-father': [53, 61], 'mage-female-winter-incarnate': [57, 58], 'mage-female-winter-lord': [57, 60], 'mage-male-arcanist': [56, 57],
      'mage-male-archdruid': [55, 63], 'mage-male-archmage': [58, 58], 'mage-male-demiurge': [56, 58], 'mage-male-druid': [57, 60],
      'mage-male-elder-druid': [55, 62], 'mage-male-elemental-avatar': [61, 52], 'mage-male-elementalist': [61, 54], 'mage-male-frost-god': [59, 62],
      'mage-male-frost-monarch': [61, 56], 'mage-male-ice-lord': [60, 56], 'mage-male-primordial': [57, 55], 'mage-male-wilds-father': [59, 59],
      'mage-male-winter-incarnate': [57, 60], 'mage-male-winter-lord': [59, 58], 'shadow-female-assassin': [46, 62], 'shadow-female-dark-king': [52, 60],
      'shadow-female-dark-prince': [54, 62], 'shadow-female-godslayer': [56, 55], 'shadow-female-kingslayer': [56, 59], 'shadow-female-lich': [52, 58],
      'shadow-female-navia-emperor': [52, 58], 'shadow-female-navia-king': [54, 60], 'shadow-female-necromancer': [52, 57], 'shadow-female-night-dancer': [52, 59],
      'shadow-female-phantom': [44, 55], 'shadow-female-poisoner': [56, 53], 'shadow-female-shadow-lord': [51, 53], 'shadow-female-soul-lord': [57, 55],
      'shadow-female-soul-reaper': [56, 55], 'shadow-male-assassin': [51, 56], 'shadow-male-dark-king': [54, 57], 'shadow-male-dark-prince': [56, 55],
      'shadow-male-godslayer': [56, 56], 'shadow-male-kingslayer': [57, 57], 'shadow-male-lich': [55, 57], 'shadow-male-navia-emperor': [54, 55],
      'shadow-male-navia-king': [55, 57], 'shadow-male-necromancer': [56, 57], 'shadow-male-night-dancer': [56, 57], 'shadow-male-phantom': [52, 56],
      'shadow-male-poisoner': [54, 56], 'shadow-male-shadow-lord': [54, 54], 'shadow-male-soul-lord': [57, 57], 'shadow-male-soul-reaper': [57, 57],
      'warrior-female-arena-champion': [55, 63], 'warrior-female-arena-legend': [57, 62], 'warrior-female-barbarian': [57, 57], 'warrior-female-bastion': [54, 57],
      'warrior-female-berserker': [56, 59], 'warrior-female-colossus': [51, 57], 'warrior-female-gladiator': [54, 63], 'warrior-female-gods-champion': [55, 60],
      'warrior-female-guardian': [56, 57], 'warrior-female-horde-slayer': [55, 57], 'warrior-female-immortal': [51, 57], 'warrior-female-ravager': [57, 56],
      'warrior-female-titan': [55, 55], 'warrior-female-unstoppable': [55, 57], 'warrior-female-world-shield': [57, 56], 'warrior-male-arena-champion': [55, 63],
      'warrior-male-arena-legend': [54, 63], 'warrior-male-barbarian': [54, 59], 'warrior-male-bastion': [57, 59], 'warrior-male-berserker': [55, 61],
      'warrior-male-colossus': [52, 54], 'warrior-male-gladiator': [58, 61], 'warrior-male-gods-champion': [57, 54], 'warrior-male-guardian': [57, 56],
      'warrior-male-horde-slayer': [56, 54], 'warrior-male-immortal': [56, 53], 'warrior-male-ravager': [58, 53], 'warrior-male-titan': [57, 53],
      'warrior-male-unstoppable': [57, 56], 'warrior-male-world-shield': [58, 53],
    },
  },
  // The companions' whole figures for fights (the author: "Do popiersi
  // towarzyszy trzeba też wygenerować portrety do walki"), in the class
  // portraits' frame and size (tools/normalize-portraits.py), as the author
  // picked them; `faces` as the class portraits'. A companion without one
  // would show its bust. Drawn anew in PixelLab in the class portraits'
  // style (the author, 1.12.2026: „Wszystkie portrety trzeba odnowić
  // najlepiej w PixelLab na wzór portretów gracza”), moved to stand on the
  // portraits' line without scaling, their `faces` read off the skin of the
  // head's rows. With the forms' figures (COMPANION_FORMS), their `faces`
  // read off the figure enlarged.
  'companion-portraits': {
    width: 96,
    height: 128,
    ids: ['warrior-female', 'warrior-male', 'archer-female', 'archer-male', 'mage-female', 'mage-male', 'cleric-female', 'cleric-male', 'shadow-female', 'shadow-male', ...COMPANION_FORMS],
    faces: {
      'warrior-female': 53, 'warrior-male': 53, 'archer-female': 51, 'archer-male': 51, 'mage-female': 47, 'mage-male': 51, 'cleric-female': 52, 'cleric-male': 49, 'shadow-female': 51, 'shadow-male': 52,
      'archer-female-beast-lord': 45, 'archer-female-bow-master': 46, 'archer-female-celestial-archer': 48, 'archer-female-hunt-god': 45, 'archer-female-hunter': 44, 'archer-female-marksman': 49,
      'archer-female-master-hunter': 43, 'archer-female-perun-chosen': 47, 'archer-female-perun-son': 46, 'archer-female-sniper': 45, 'archer-female-star-lord': 49, 'archer-female-storm-archer': 49,
      'archer-female-thunder-lord': 46, 'archer-female-thunderer': 47, 'archer-female-wild-lord': 45, 'archer-male-beast-lord': 46, 'archer-male-bow-master': 48, 'archer-male-celestial-archer': 49,
      'archer-male-hunt-god': 45, 'archer-male-hunter': 45, 'archer-male-marksman': 47, 'archer-male-master-hunter': 45, 'archer-male-perun-chosen': 46, 'archer-male-perun-son': 47,
      'archer-male-sniper': 44, 'archer-male-star-lord': 47, 'archer-male-storm-archer': 48, 'archer-male-thunder-lord': 48, 'archer-male-thunderer': 46, 'archer-male-wild-lord': 45,
      'cleric-female-all-seeing': 44, 'cleric-female-archangel': 46, 'cleric-female-demon-slayer': 44, 'cleric-female-grand-inquisitor': 45, 'cleric-female-healer': 46, 'cleric-female-heaven-avenger': 48,
      'cleric-female-heaven-sword': 44, 'cleric-female-high-priest': 51, 'cleric-female-inquisitor': 44, 'cleric-female-miracle-worker': 48, 'cleric-female-priest': 47, 'cleric-female-prophet': 54,
      'cleric-female-saint': 48, 'cleric-female-seer': 46, 'cleric-female-seraph': 46, 'cleric-male-all-seeing': 47, 'cleric-male-archangel': 47, 'cleric-male-demon-slayer': 49,
      'cleric-male-grand-inquisitor': 46, 'cleric-male-healer': 48, 'cleric-male-heaven-avenger': 48, 'cleric-male-heaven-sword': 47, 'cleric-male-high-priest': 52, 'cleric-male-inquisitor': 49,
      'cleric-male-miracle-worker': 46, 'cleric-male-priest': 48, 'cleric-male-prophet': 50, 'cleric-male-saint': 50, 'cleric-male-seer': 50, 'cleric-male-seraph': 50,
      'mage-female-arcanist': 48, 'mage-female-archdruid': 50, 'mage-female-archmage': 50, 'mage-female-demiurge': 48, 'mage-female-druid': 52, 'mage-female-elder-druid': 52,
      'mage-female-elemental-avatar': 48, 'mage-female-elementalist': 52, 'mage-female-frost-god': 50, 'mage-female-frost-monarch': 50, 'mage-female-ice-lord': 52, 'mage-female-primordial': 54,
      'mage-female-wilds-father': 48, 'mage-female-winter-incarnate': 52, 'mage-female-winter-lord': 52, 'mage-male-arcanist': 44, 'mage-male-archdruid': 50, 'mage-male-archmage': 52,
      'mage-male-demiurge': 48, 'mage-male-druid': 50, 'mage-male-elder-druid': 50, 'mage-male-elemental-avatar': 50, 'mage-male-elementalist': 52, 'mage-male-frost-god': 52,
      'mage-male-frost-monarch': 52, 'mage-male-ice-lord': 48, 'mage-male-primordial': 52, 'mage-male-wilds-father': 50, 'mage-male-winter-incarnate': 52, 'mage-male-winter-lord': 56,
      'shadow-female-assassin': 46, 'shadow-female-dark-king': 48, 'shadow-female-dark-prince': 48, 'shadow-female-godslayer': 50, 'shadow-female-kingslayer': 52, 'shadow-female-lich': 50,
      'shadow-female-navia-emperor': 48, 'shadow-female-navia-king': 48, 'shadow-female-necromancer': 52, 'shadow-female-night-dancer': 44, 'shadow-female-phantom': 50, 'shadow-female-poisoner': 52,
      'shadow-female-shadow-lord': 44, 'shadow-female-soul-lord': 46, 'shadow-female-soul-reaper': 50, 'shadow-male-assassin': 50, 'shadow-male-dark-king': 50, 'shadow-male-dark-prince': 50,
      'shadow-male-godslayer': 50, 'shadow-male-kingslayer': 52, 'shadow-male-lich': 52, 'shadow-male-navia-emperor': 50, 'shadow-male-navia-king': 52, 'shadow-male-necromancer': 52,
      'shadow-male-night-dancer': 44, 'shadow-male-phantom': 50, 'shadow-male-poisoner': 50, 'shadow-male-shadow-lord': 50, 'shadow-male-soul-lord': 50, 'shadow-male-soul-reaper': 52,
      'warrior-female-arena-champion': 48, 'warrior-female-arena-legend': 50, 'warrior-female-barbarian': 48, 'warrior-female-bastion': 48, 'warrior-female-berserker': 48, 'warrior-female-colossus': 50,
      'warrior-female-gladiator': 48, 'warrior-female-gods-champion': 50, 'warrior-female-guardian': 48, 'warrior-female-horde-slayer': 48, 'warrior-female-immortal': 50, 'warrior-female-ravager': 50,
      'warrior-female-titan': 48, 'warrior-female-unstoppable': 50, 'warrior-female-world-shield': 50, 'warrior-male-arena-champion': 52, 'warrior-male-arena-legend': 52, 'warrior-male-barbarian': 52,
      'warrior-male-bastion': 50, 'warrior-male-berserker': 50, 'warrior-male-colossus': 52, 'warrior-male-gladiator': 52, 'warrior-male-gods-champion': 52, 'warrior-male-guardian': 50,
      'warrior-male-horde-slayer': 50, 'warrior-male-immortal': 52, 'warrior-male-ravager': 52, 'warrior-male-titan': 50, 'warrior-male-unstoppable': 52, 'warrior-male-world-shield': 52,
    },
    // `faceCentres`: the face's middle both ways, [x, y], where a small round
    // icon centres it (companionSmallFace): the middle of its skin, or read
    // off the figure enlarged where a fur, a beard or a helmet hides most of it.
    faceCentres: {
      'warrior-female': [54, 27], 'warrior-male': [53, 19], 'archer-female': [51, 26], 'archer-male': [51, 24], 'mage-female': [49, 27],
      'mage-male': [51, 32], 'cleric-female': [55, 26], 'cleric-male': [54, 22], 'shadow-female': [51, 28], 'shadow-male': [53, 26],
      'archer-female-beast-lord': [52, 32], 'archer-female-bow-master': [50, 23], 'archer-female-celestial-archer': [50, 24], 'archer-female-hunt-god': [51, 29],
      'archer-female-hunter': [52, 26], 'archer-female-marksman': [50, 23], 'archer-female-master-hunter': [50, 26], 'archer-female-perun-chosen': [50, 23],
      'archer-female-perun-son': [50, 27], 'archer-female-sniper': [49, 23], 'archer-female-star-lord': [50, 27], 'archer-female-storm-archer': [47, 17],
      'archer-female-thunder-lord': [50, 23], 'archer-female-thunderer': [49, 33], 'archer-female-wild-lord': [51, 27], 'archer-male-beast-lord': [51, 31],
      'archer-male-bow-master': [51, 25], 'archer-male-celestial-archer': [48, 26], 'archer-male-hunt-god': [53, 26], 'archer-male-hunter': [52, 29],
      'archer-male-marksman': [51, 22], 'archer-male-master-hunter': [47, 26], 'archer-male-perun-chosen': [49, 25], 'archer-male-perun-son': [50, 29],
      'archer-male-sniper': [50, 22], 'archer-male-star-lord': [53, 28], 'archer-male-storm-archer': [50, 22], 'archer-male-thunder-lord': [53, 25],
      'archer-male-thunderer': [51, 29], 'archer-male-wild-lord': [52, 26], 'cleric-female-all-seeing': [48, 37], 'cleric-female-archangel': [48, 30],
      'cleric-female-demon-slayer': [50, 26], 'cleric-female-grand-inquisitor': [50, 24], 'cleric-female-healer': [49, 27], 'cleric-female-heaven-avenger': [50, 36],
      'cleric-female-heaven-sword': [48, 28], 'cleric-female-high-priest': [53, 34], 'cleric-female-inquisitor': [49, 23], 'cleric-female-miracle-worker': [49, 31],
      'cleric-female-priest': [50, 27], 'cleric-female-prophet': [51, 36], 'cleric-female-saint': [51, 31], 'cleric-female-seer': [51, 37],
      'cleric-female-seraph': [51, 39], 'cleric-male-all-seeing': [50, 35], 'cleric-male-archangel': [49, 28], 'cleric-male-demon-slayer': [51, 20],
      'cleric-male-grand-inquisitor': [52, 24], 'cleric-male-healer': [52, 20], 'cleric-male-heaven-avenger': [51, 27], 'cleric-male-heaven-sword': [50, 26],
      'cleric-male-high-priest': [51, 29], 'cleric-male-inquisitor': [52, 22], 'cleric-male-miracle-worker': [50, 26], 'cleric-male-priest': [50, 24],
      'cleric-male-prophet': [51, 29], 'cleric-male-saint': [51, 27], 'cleric-male-seer': [48, 34], 'cleric-male-seraph': [48, 36],
      'mage-female-arcanist': [48, 26], 'mage-female-archdruid': [52, 39], 'mage-female-archmage': [49, 28], 'mage-female-demiurge': [49, 33],
      'mage-female-druid': [51, 33], 'mage-female-elder-druid': [50, 35], 'mage-female-elemental-avatar': [48, 29], 'mage-female-elementalist': [49, 30],
      'mage-female-frost-god': [49, 33], 'mage-female-frost-monarch': [50, 34], 'mage-female-ice-lord': [49, 29], 'mage-female-primordial': [50, 27],
      'mage-female-wilds-father': [50, 41], 'mage-female-winter-incarnate': [50, 31], 'mage-female-winter-lord': [50, 29], 'mage-male-arcanist': [47, 25],
      'mage-male-archdruid': [51, 37], 'mage-male-archmage': [50, 23], 'mage-male-demiurge': [49, 30], 'mage-male-druid': [52, 31],
      'mage-male-elder-druid': [50, 36], 'mage-male-elemental-avatar': [49, 29], 'mage-male-elementalist': [49, 26], 'mage-male-frost-god': [49, 35],
      'mage-male-frost-monarch': [50, 29], 'mage-male-ice-lord': [48, 27], 'mage-male-primordial': [50, 25], 'mage-male-wilds-father': [51, 36],
      'mage-male-winter-incarnate': [51, 30], 'mage-male-winter-lord': [50, 28], 'shadow-female-assassin': [50, 26], 'shadow-female-dark-king': [49, 32],
      'shadow-female-dark-prince': [47, 31], 'shadow-female-godslayer': [49, 30], 'shadow-female-kingslayer': [58, 36], 'shadow-female-lich': [49, 31],
      'shadow-female-navia-emperor': [52, 34], 'shadow-female-navia-king': [51, 37], 'shadow-female-necromancer': [49, 30], 'shadow-female-night-dancer': [48, 28],
      'shadow-female-phantom': [51, 24], 'shadow-female-poisoner': [51, 23], 'shadow-female-shadow-lord': [50, 25], 'shadow-female-soul-lord': [49, 32],
      'shadow-female-soul-reaper': [50, 33], 'shadow-male-assassin': [50, 24], 'shadow-male-dark-king': [50, 29], 'shadow-male-dark-prince': [51, 28],
      'shadow-male-godslayer': [52, 31], 'shadow-male-kingslayer': [54, 27], 'shadow-male-lich': [50, 30], 'shadow-male-navia-emperor': [50, 33],
      'shadow-male-navia-king': [50, 36], 'shadow-male-necromancer': [51, 25], 'shadow-male-night-dancer': [51, 28], 'shadow-male-phantom': [51, 25],
      'shadow-male-poisoner': [51, 23], 'shadow-male-shadow-lord': [50, 24], 'shadow-male-soul-lord': [49, 32], 'shadow-male-soul-reaper': [50, 25],
      'warrior-female-arena-champion': [55, 37], 'warrior-female-arena-legend': [54, 38], 'warrior-female-barbarian': [51, 29], 'warrior-female-bastion': [49, 28],
      'warrior-female-berserker': [49, 35], 'warrior-female-colossus': [48, 23], 'warrior-female-gladiator': [54, 36], 'warrior-female-gods-champion': [52, 33],
      'warrior-female-guardian': [53, 31], 'warrior-female-horde-slayer': [55, 24], 'warrior-female-immortal': [52, 30], 'warrior-female-ravager': [53, 31],
      'warrior-female-titan': [53, 30], 'warrior-female-unstoppable': [57, 35], 'warrior-female-world-shield': [52, 31], 'warrior-male-arena-champion': [52, 31],
      'warrior-male-arena-legend': [50, 31], 'warrior-male-barbarian': [56, 22], 'warrior-male-bastion': [50, 24], 'warrior-male-berserker': [48, 27],
      'warrior-male-colossus': [50, 24], 'warrior-male-gladiator': [54, 31], 'warrior-male-gods-champion': [52, 29], 'warrior-male-guardian': [49, 24],
      'warrior-male-horde-slayer': [54, 25], 'warrior-male-immortal': [52, 26], 'warrior-male-ravager': [52, 28], 'warrior-male-titan': [51, 28],
      'warrior-male-unstoppable': [51, 34], 'warrior-male-world-shield': [49, 29],
    },
  },
  // The companions walking beside the character on the Walka scene (640 A,
  // 648), <class>-<look>: eight frames of 128×128 in a row, as the
  // character's walks, from their walk starts (art/walks.json,
  // companion-<class>-<look>) animated by PixelLab, as the author picked
  // them, and their forms' walks (COMPANION_FORMS). A companion's look is
  // fixed, so there are no skin tones.
  'companion-walkers': {
    width: 1024,
    height: 128,
    ids: ['warrior-female', 'warrior-male', 'archer-female', 'archer-male', 'mage-female', 'mage-male', 'cleric-female', 'cleric-male', 'shadow-female', 'shadow-male', ...COMPANION_FORMS],
  },
  // The companions riding their own horse on the Walka scene (1559–1569),
  // <class>-<look>: on the riders' larger canvas (walk.rider.large), the
  // seat in its place, drawn by PixelLab from their portraits as the author
  // picked them, and their forms' riders (COMPANION_FORMS), baked to the
  // riders' size (tools/rider-bake.py). A companion's look is fixed, so
  // there are no skin tones.
  'companion-riders': {
    width: 96,
    height: 104,
    ids: ['warrior-female', 'warrior-male', 'archer-female', 'archer-male', 'mage-female', 'mage-male', 'cleric-female', 'cleric-male', 'shadow-female', 'shadow-male', ...COMPANION_FORMS],
  },
  // [Bractwa]
  // The Łowisko of the Teren Bractw (#366, 2243), 128×96 on a transparent
  // ground in the camp's buildings' style (PixelLab, as the author accepted
  // it).
  brotherhoods: {
    width: 128,
    height: 96,
    ids: ['hunting-ground'],
  },
  // The masters' tales drawn (#504): each brotherhood's wax seal
  // (seal-<brotherhood>, 40×40) and the chapters' illustrations
  // (chapter-<master>-<chapter>, 160×96); without its picture a seal is a
  // disc in its brotherhood's colour and a chapter has no illustration.
  'brotherhoods-tale': {
    width: 160,
    height: 160,
    fit: true,
    ids: [
      'seal-herbalists', 'seal-smiths', 'seal-hunters', 'seal-merchants',
      'chapter-wiesna-mint', 'chapter-wiesna-sickle', 'chapter-wiesna-goats', 'chapter-wiesna-kupala', 'chapter-wiesna-zorka',
      'chapter-wiesna-rue', 'chapter-wiesna-herbarium', 'chapter-twardosz-tongs', 'chapter-twardosz-beard', 'chapter-twardosz-scar',
      'chapter-twardosz-lump', 'chapter-twardosz-knife', 'chapter-twardosz-hammer', 'chapter-twardosz-mark', 'chapter-jarogniew-quiet', 'chapter-jarogniew-lynx', 'chapter-jarogniew-aurochs',
      'chapter-jarogniew-tracks', 'chapter-jarogniew-night', 'chapter-jarogniew-claw', 'chapter-jarogniew-horn',
      'chapter-sobieslawa-goods', 'chapter-sobieslawa-amber', 'chapter-sobieslawa-fog', 'chapter-sobieslawa-candle', 'chapter-sobieslawa-supper',
      'chapter-sobieslawa-seal', 'chapter-sobieslawa-partner',
    ],
  },
  // The Teren Bractw as four huts cut open (3246, 3282; huts-draw.js): the
  // rooms by their levels (room-<room>-<level>, 136×80), the roofs by the
  // hut's growth (roof-<hut>-<stage>, 144×72), the people as they stand
  // there (folk-<person>) and their heads on the pillows (head-<person>), the
  // brotherhoods' seals (oak below), whom a room works for
  // (sign-<aim>) and the house's stores (store-<store>, both 32×32), the
  // wagon and Dzierżka's mare, the oak with its roots in the cut earth, the
  // earth, and the ground's bands, which huts-ground.js joins.
  'brotherhoods-huts': {
    width: 762,
    height: 512,
    fit: true,
    ids: [
      'earth', 'feast-dziady', 'feast-green-feast', 'feast-gromnice', 'feast-harvest', 'feast-jare-gody', 'feast-kupala-night', 'feast-perun-day',
      'feast-szczodre-gody', 'feast-table', 'folk-boy', 'folk-dobrochna', 'folk-dzierzka', 'folk-gniewko', 'folk-goworek', 'folk-jarogniew', 'folk-mikora',
      'folk-mszczuj', 'folk-nawojka', 'folk-pakoslawa', 'folk-pedlar', 'folk-przeclaw', 'folk-sobieslawa', 'folk-stronislawa', 'folk-twardosz', 'folk-wiesna',
      'folk-wojslaw', 'folk-zegota', 'ground-wide-plain', 'ground-wide-plain-snow', 'ground-wide-top', 'ground-wide-top-snow', 'guest-goat', 'guest-mouse',
      'head-dobrochna', 'head-dzierzka', 'head-gniewko', 'head-goworek', 'head-mikora', 'head-mszczuj', 'head-nawojka', 'head-pakoslawa', 'head-przeclaw',
      'head-stronislawa', 'head-wojslaw', 'head-zegota', 'mare', 'oak', 'oak-roots',
      'roof-herbalists-1', 'roof-herbalists-1-snow', 'roof-herbalists-2', 'roof-herbalists-2-snow', 'roof-herbalists-3', 'roof-herbalists-3-snow',
      'roof-hunters-1', 'roof-hunters-1-snow', 'roof-hunters-2', 'roof-hunters-2-snow', 'roof-hunters-3', 'roof-hunters-3-snow', 'roof-merchants-1',
      'roof-merchants-1-snow', 'roof-merchants-2', 'roof-merchants-2-snow', 'roof-merchants-3', 'roof-merchants-3-snow', 'roof-smiths-1', 'roof-smiths-1-snow',
      'roof-smiths-2', 'roof-smiths-2-snow', 'roof-smiths-3', 'roof-smiths-3-snow', 'room-brewery-1', 'room-brewery-2', 'room-brewery-3',
      'room-counting-room-1', 'room-counting-room-2', 'room-counting-room-3', 'room-drying-loft-1', 'room-drying-loft-2', 'room-drying-loft-3', 'room-forge-1',
      'room-forge-2', 'room-forge-3', 'room-gallery-1', 'room-gallery-2', 'room-gallery-3', 'room-granary-1', 'room-granary-2', 'room-granary-3',
      'room-herb-room-1', 'room-herb-room-2', 'room-herb-room-3', 'room-herbalists-beds-1', 'room-herbalists-beds-2', 'room-herbalists-beds-3',
      'room-hunters-beds-1', 'room-hunters-beds-2', 'room-hunters-beds-3', 'room-hunters-store-1', 'room-hunters-store-2', 'room-hunters-store-3',
      'room-kitchen-1', 'room-kitchen-2', 'room-kitchen-3', 'room-merchants-beds-1', 'room-merchants-beds-2', 'room-merchants-beds-3', 'room-smiths-beds-1',
      'room-smiths-beds-2', 'room-smiths-beds-3', 'room-smokehouse-1', 'room-smokehouse-2', 'room-smokehouse-3', 'room-still-room-1', 'room-still-room-2',
      'room-still-room-3', 'room-workshop-1', 'room-workshop-2', 'room-workshop-3',
      'sign-house', 'sign-wagon', 'sign-you', 'signpost', 'store-food', 'store-medicine', 'store-tools', 'time-glade', 'wagon', 'way-big-kitchen',
      'way-deep-mine', 'way-far-trails', 'way-good-steel', 'way-great-garden', 'way-great-market', 'way-infirmary', 'way-tavern', 'well',
    ],
  },
  // [/Bractwa]
  'settlement-board': {
    width: 384,
    height: 768,
    ids: ['settlement', 'settlement-winter'],
  },
  // The Osada under snow for Szczodre Gody (all of December, as the winter
  // camp, 1063 v2): the ground ("settlement-winter" among the boards above)
  // and the places with snow on their roofs, their sand trodden snow. A
  // place without its winter picture keeps its own.
  'settlement-winter': {
    width: 192,
    height: 144,
    fit: true,
    ids: ['arena', 'board', 'casino', 'enchanter', 'forge', 'herbalist', 'hermitage', 'market', 'oak', 'stable', 'tannery', 'tavern', 'trial-hall'],
  },
  // The oak of the Bractwa, in the Osada or on the glade (oak.js, huts-oak.js):
  // the tree at dusk its window shows (168×168), its acorn and the
  // privileges as they hang on it (perk-<id>, both 32×32; Gruba zwierzyna has
  // Pewne trofeum's picture), and the brotherhoods' seals (seal-<brotherhood>,
  // 40×40). As it stands on the Osada's board it is among the places.
  oak: {
    width: 168,
    height: 168,
    fit: true,
    ids: [
      'oak-acorn', 'oak-dusk', 'perk-big-game', 'perk-chosen-order', 'perk-double-scrap', 'perk-elite-mark', 'perk-elite-parts', 'perk-favourite-herb',
      'perk-fourth-order', 'perk-fourth-try', 'perk-full-bags', 'perk-generous-client', 'perk-gold-back', 'perk-hearty-meal', 'perk-legendary-goods',
      'perk-more-beds', 'perk-order-parts', 'perk-own-posters', 'perk-quick-scrap', 'perk-relist', 'perk-saved-loot', 'perk-second-copy', 'perk-second-herb',
      'perk-second-trail', 'perk-second-weekly', 'perk-shortcut', 'perk-sixth-hunt', 'perk-smaller-orders', 'perk-sure-trophy', 'perk-thrifty-smith',
      'perk-two-blessings', 'perk-two-meals', 'perk-weekly-gem', 'seal-herbalists', 'seal-hunters', 'seal-merchants', 'seal-smiths',
    ],
  },
  // The Stajnia's mounts (data/settlement.json, stable.mounts and
  // stable.kinds, by id), saddled and seen from the side, cut to their
  // outline, on their tiles and cards in the Stajnia, and the look a mount can
  // wear from the Sklep Systemu
  // ("sabertooth", the Tygrys szablozębny, a frame of its walk with its long
  // tail; "reindeer", the Renifer; "bison", the Żubr; "stag", the Jeleń; "dragon", the Smok; "turon" and "bies", the
  // Turoń and the Bies), or from the Najazdy ("rift", the Rumak ze Szczeliny)
  // or the great chests of the Mapa za Bramą ("bear", the Niedźwiedź
  // Przewodnik).
  // Their trot for the Walka scene is a sheet of its own
  // (data/animations.json, walk.mounts).
  mounts: {
    width: 176,
    height: 160,
    fit: true,
    ids: ['pony', 'horse', 'steed', 'war', 'all', 'pack', 'sabertooth', 'reindeer', 'bison', 'stag', 'dragon', 'turon', 'bies', 'rift', 'bear'],
  },
  // The Sklep Systemu's frames of the portrait, 180×240 with a window in the
  // middle, and its backgrounds behind the figure, 96×128
  // (data/cosmetics.json, by their art). A mount's look has its picture
  // among the mounts.
  // The decorations of the winter camp from the calendar of Szczodre Gody
  // (data/winter.json, 1044.3a B and 1044.3b D), 76×76, drawn in PixelLab.
  winter: {
    size: 76,
    ids: ['podlaznniczka', 'snopek', 'sanie'],
  },
  // The camp's decorations sold for Punkty Systemu (#292; data/winter.json,
  // decorations with a price), 76×76, drawn in PixelLab, each alone.
  'camp-decor': {
    size: 76,
    ids: ['decor-lantern', 'decor-well', 'decor-flowerbed', 'decor-scarecrow', 'decor-beehive', 'decor-system-crystal', 'decor-idol'],
  },
  // Every decoration of the camp again in the look of the camp of the
  // future (#292; the author, 1727: „wszystkie ozdoby od tej pory beda
  // musial miec dwa warianty, lub wiecej jesli dojda nowe layouty”), by the
  // name of its picture, 76×76, drawn in PixelLab, each alone.
  'camp-decor-future': {
    size: 76,
    ids: [
      'podlaznniczka',
      'snopek',
      'sanie',
      'decor-lantern',
      'decor-well',
      'decor-flowerbed',
      'decor-scarecrow',
      'decor-beehive',
      'decor-system-crystal',
      'decor-idol',
    ],
  },
  // Andrzejki's eight omens, wax figurines, and the candle of its
  // achievement (andrzejki.js, 1082 C), 32×32, drawn in PixelLab.
  omens: {
    size: 32,
    ids: ['dragon', 'purse', 'key', 'raven', 'star', 'leaf', 'heart', 'crown', 'candle'],
  },
  // Andrzejki's two evenings, the wax and the three cups (1082 C: the wax's
  // version 2, the cups' version 3 with all three covered, 1093.3), and the
  // cups once one is chosen, without it (cups-open-1 to 3), 128×96, drawn in
  // PixelLab.
  andrzejki: {
    width: 128,
    height: 96,
    ids: ['wax', 'cups', 'cups-open-1', 'cups-open-2', 'cups-open-3'],
  },
  cosmetics: {
    width: 180,
    height: 240,
    fit: true,
    ids: ['frame-chram', 'bg-grove', 'frame-gold', 'frame-system', 'frame-forest', 'bg-spring', 'bg-tower', 'bg-camp', 'frame-szron', 'bg-szczodre', 'bg-andrzejki', 'frame-guild-banner', 'frame-dragon', 'frame-stars', 'bg-aurora', 'bg-throne', 'bg-newyear', 'bg-expedition', 'frame-newyear', 'bg-izba', 'frame-rift', 'frame-rift-light', 'frame-gate', 'bg-heart', 'frame-carved-beam'],
  },
  // What the Aura Szczeliny (Najazdy) moves about the figure: its shards,
  // four of them a row each in six pictures of a turn (12 × 16), from
  // PixelLab (art/prompts.json, aura-rift-shards).
  auras: {
    width: 72,
    height: 64,
    ids: ['rift-shards'],
  },
  // The character riding, <class>-<look> or an evolution's
  // <evolution>-<look>: one picture sitting in a saddle that is not drawn
  // (tools/ride-skeleton.py), put on the mount's trot in the Walka scene. A
  // skin tone other than the one drawn has its own file, as a walk does.
  riders: {
    width: 64,
    height: 96,
    ids: [
      'warrior-female', 'warrior-male', 'archer-female', 'archer-male', 'mage-female', 'mage-male', 'cleric-female', 'cleric-male', 'shadow-female', 'shadow-male',
      'guardian-female', 'guardian-male', 'sniper-female', 'sniper-male', 'ice-lord-female', 'ice-lord-male', 'priest-female', 'priest-male', 'assassin-female', 'assassin-male',
      'barbarian-female', 'barbarian-male', 'gladiator-female', 'gladiator-male', 'storm-archer-female', 'storm-archer-male', 'hunter-female', 'hunter-male',
      'elementalist-female', 'elementalist-male', 'arcanist-female', 'arcanist-male', 'healer-female', 'healer-male', 'inquisitor-female', 'inquisitor-male',
      'poisoner-female', 'poisoner-male', 'night-dancer-female', 'night-dancer-male',
      // The second forms at class level 100.
      'berserker-female', 'berserker-male', 'arena-champion-female', 'arena-champion-male', 'bastion-female', 'bastion-male', 'marksman-female',
      'marksman-male', 'thunder-lord-female', 'thunder-lord-male', 'master-hunter-female', 'master-hunter-male', 'archmage-female', 'archmage-male',
      'winter-lord-female', 'winter-lord-male', 'druid-female', 'druid-male', 'miracle-worker-female', 'miracle-worker-male',
      'grand-inquisitor-female', 'grand-inquisitor-male', 'high-priest-female', 'high-priest-male', 'kingslayer-female', 'kingslayer-male',
      'necromancer-female', 'necromancer-male', 'phantom-female', 'phantom-male',
      // The third forms at class level 200, as the author accepted them (822,
      // the riders drawn anew one by one; the large ones in walk.rider.large).
      'horde-slayer-female', 'horde-slayer-male', 'arena-legend-female', 'arena-legend-male', 'colossus-female', 'colossus-male',
      'bow-master-female', 'bow-master-male', 'perun-chosen-female', 'perun-chosen-male', 'wild-lord-female', 'wild-lord-male',
      'elemental-avatar-female', 'elemental-avatar-male', 'frost-monarch-female', 'frost-monarch-male', 'archdruid-female', 'archdruid-male',
      'saint-female', 'saint-male', 'demon-slayer-female', 'demon-slayer-male', 'prophet-female', 'prophet-male', 'godslayer-female', 'godslayer-male',
      'lich-female', 'lich-male', 'shadow-lord-female', 'shadow-lord-male',
      // The fourth forms at class level 300, shown only where FOURTH_EVOLUTION is on.
      'ravager-female', 'ravager-male', 'immortal-female', 'immortal-male', 'titan-female', 'titan-male',
      'celestial-archer-female', 'celestial-archer-male', 'thunderer-female', 'thunderer-male', 'beast-lord-female', 'beast-lord-male',
      'primordial-female', 'primordial-male', 'frost-god-female', 'frost-god-male', 'elder-druid-female', 'elder-druid-male',
      'archangel-female', 'archangel-male', 'heaven-avenger-female', 'heaven-avenger-male', 'seer-female', 'seer-male',
      'soul-reaper-female', 'soul-reaper-male', 'navia-king-female', 'navia-king-male', 'dark-prince-female', 'dark-prince-male',
      // The fifth forms at class level 400, as the author accepted them (1255,
      // 1260, 1262; all in the large box), shown only where FIFTH_EVOLUTION is on.
      'unstoppable-female', 'unstoppable-male', 'gods-champion-female', 'gods-champion-male', 'world-shield-female', 'world-shield-male',
      'star-lord-female', 'star-lord-male', 'perun-son-female', 'perun-son-male', 'hunt-god-female', 'hunt-god-male',
      'demiurge-female', 'demiurge-male', 'winter-incarnate-female', 'winter-incarnate-male', 'wilds-father-female', 'wilds-father-male',
      'seraph-female', 'seraph-male', 'heaven-sword-female', 'heaven-sword-male', 'all-seeing-female', 'all-seeing-male',
      'soul-lord-female', 'soul-lord-male', 'navia-emperor-female', 'navia-emperor-male', 'dark-king-female', 'dark-king-male',
      'skin-night-raven-female', 'skin-night-raven-male', 'skin-forest-lord-female', 'skin-forest-lord-male',
      'skin-perun-female', 'skin-perun-male',
      'skin-dawn-female', 'skin-dawn-male', 'skin-eclipse-female', 'skin-eclipse-male',
      // The winter outfits of Szczodre Gody, sold in December (1044).
      'skin-winter-warrior-female', 'skin-winter-warrior-male', 'skin-winter-archer-female', 'skin-winter-archer-male',
      'skin-winter-mage-female', 'skin-winter-mage-male', 'skin-winter-cleric-female', 'skin-winter-cleric-male',
      'skin-winter-shadow-female', 'skin-winter-shadow-male',
      // The outfit of New Year's Eve, one for every class (newyear.js).
      'skin-newyear-female', 'skin-newyear-male',
      // The months' outfits of the subscription, for every class too
      // (data/insight.json).
      'skin-narrator-female', 'skin-narrator-male', 'skin-system-female', 'skin-system-male',
      // The old gods of the Slavs, an outfit for each class.
      'skin-gods-warrior-female', 'skin-gods-warrior-male', 'skin-gods-archer-female', 'skin-gods-archer-male',
      'skin-gods-mage-female', 'skin-gods-mage-male', 'skin-gods-cleric-female', 'skin-gods-cleric-male',
      'skin-gods-shadow-female', 'skin-gods-shadow-male',
      // Five more outfits of the Sklep Systemu, one for each class.
      'skin-paladin-female', 'skin-paladin-male', 'skin-dragon-scale-female', 'skin-dragon-scale-male',
      'skin-steppe-female', 'skin-steppe-male', 'skin-deep-female', 'skin-deep-male',
      'skin-fox-female', 'skin-fox-male',
      // [Epickie skórki]
      // The epic skins, on the large canvas.
      'skin-mountain-spirit-female', 'skin-mountain-spirit-male', 'skin-wrath-of-heavens-female', 'skin-wrath-of-heavens-male', 'skin-moth-female', 'skin-moth-male',
      'skin-bird-of-vyraj-female', 'skin-bird-of-vyraj-male', 'skin-living-glass-female', 'skin-living-glass-male', 'skin-last-cut-female', 'skin-last-cut-male',
      // [/Epickie skórki]
    ],
  },
  // [Epickie skórki]
  // What lives in the pictures of the epic skins, and which way it runs
  // (epic-fx.js; tools/epic-maps.py), pixel for pixel over each of them.
  'epic/portraits': { width: 96, height: 128, ids: ['skin-mountain-spirit-female', 'skin-mountain-spirit-male', 'skin-wrath-of-heavens-female', 'skin-wrath-of-heavens-male', 'skin-moth-female', 'skin-moth-male', 'skin-bird-of-vyraj-female', 'skin-bird-of-vyraj-male', 'skin-living-glass-female', 'skin-living-glass-male', 'skin-last-cut-female', 'skin-last-cut-male'] },
  'epic/walkers': { width: 1024, height: 128, ids: ['skin-mountain-spirit-female', 'skin-mountain-spirit-male', 'skin-wrath-of-heavens-female', 'skin-wrath-of-heavens-male', 'skin-moth-female', 'skin-moth-male', 'skin-bird-of-vyraj-female', 'skin-bird-of-vyraj-male', 'skin-living-glass-female', 'skin-living-glass-male', 'skin-last-cut-female', 'skin-last-cut-male'] },
  'epic/riders': { width: 96, height: 104, ids: ['skin-mountain-spirit-female', 'skin-mountain-spirit-male', 'skin-wrath-of-heavens-female', 'skin-wrath-of-heavens-male', 'skin-moth-female', 'skin-moth-male', 'skin-bird-of-vyraj-female', 'skin-bird-of-vyraj-male', 'skin-living-glass-female', 'skin-living-glass-male', 'skin-last-cut-female', 'skin-last-cut-male'] },
  // [/Epickie skórki]
};

const available = Object.fromEntries(Object.entries(SPRITES).map(([kind, { ids }]) => [kind, new Set(ids)]));

function sprite(kind, id, className) {
  if (!available[kind].has(id)) return null;
  const { size } = SPRITES[kind];
  return h('img', {
    src: `/art/${kind}/${id}.png`,
    alt: '',
    width: size,
    height: size,
    class: `sprite ${className}`,
    decoding: 'async',
    draggable: 'false',
  });
}

// The ids a second or third form's skill stands in with until it has its
// own art (the server's evolutionArt): the skill itself first, then the
// skill it grew from, or the earlier form's skill in its place, and so on
// back to the first evolution's (a third form's through its second form's).
// Any other skill: itself. The one a trait raises (Żniwo, Władca Nawii:
// combat.js RISEN) sounds like the Wskrzeszenie.
const RAISED = { risen: ['raise-dead'] };
export const artChain = (skillId) => [skillId, ...(state.content?.evolutionArt?.skills?.[skillId] ?? RAISED[skillId] ?? [])];

// The first of `ids` with a sprite of `kind`.
const firstSprite = (kind, ids, className) => {
  for (const id of ids) {
    const art = sprite(kind, id, className);
    if (art) return art;
  }
  return null;
};

// A World Boss's picture (by its id; publicContent's worldBossArt): its own
// once on the list of the creatures' sprites, else the creature's in its
// place.
export function worldBossSprite(bossId) {
  const known = state.content?.worldBossArt?.[bossId];
  if (!known) return null;
  return sprite('monsters', known.art, 'sprite--monster') ?? sprite('monsters', known.sprite, 'sprite--monster');
}
// A creature's sprite, also a World Boss's in a fight's playback.
export const monsterSprite = (monsterId) => sprite('monsters', monsterId, 'sprite--monster') ?? worldBossSprite(monsterId);
// Whether a summoning skill's figure is drawn in an element besides its own
// picture (the Arkanista's Żywiołak: of fire, and in frost and in lightning).
export const summonTurns = (skillId, element) => available.summons.has(`${artChain(skillId)[0]}-${element}`);
// The figure a summoning skill puts in fights: its own, else the creature
// it calls (`figure`: a wolf, a bear, a skeleton, the white wolf as the
// Basior, the bison as the Tur, as the creatures are drawn), else that of
// the skill it stands in with (a later form's summon without its own); in
// `element`, where it is drawn in that (summonTurns).
export function summonSprite(skillId, figure, element = null) {
  const [own, ...stand] = artChain(skillId);
  return sprite('summons', `${own}-${element}`, 'sprite--summon') ?? sprite('summons', own, 'sprite--summon') ?? (figure ? sprite('monsters', figure, 'sprite--summon') : null) ?? firstSprite('summons', stand, 'sprite--summon');
}
export const itemSprite = (item) => sprite('items', item.base, 'sprite--item');
// A material, a part ("scraps") or the chest ("chest").
// A material's picture: the universal material's by its rarity (#295),
// named by its stack ("material:rare") or by its id and rarity, a part's or
// the chest's by its id.
export function materialSprite(id, rarity = null) {
  const at = id.lastIndexOf(':');
  const [materialId, rarityId] = at > 0 ? [id.slice(0, at), id.slice(at + 1)] : [id, rarity];
  return sprite('materials', materialId === 'material' && rarityId ? `material-${rarityId}` : materialId, 'sprite--item');
}
// [Trofea]
// A creature's trophy (#343): the picture its own material had before the
// universal materials (#295), in art/materials/ by the trophy's id;
// tools/validate-data.mjs checks each trophy of data/trophies.json has it,
// 32×32.
export const trophySprite = (id) =>
  h('img', { src: `/art/materials/${id}.png`, alt: '', width: 32, height: 32, class: 'sprite sprite--item', decoding: 'async', draggable: 'false' });
// [/Trofea]
// An Andrzejki omen's wax figurine, or the candle (andrzejki.js).
export const omenSprite = (id) => sprite('omens', id, 'sprite--item');
// A skill's icon, a second or third form's skill's stand-in until it has
// its own.
export const skillSprite = (id) => firstSprite('skills', artChain(id), 'sprite--skill');
export const areaSprite = (areaId) => sprite('areas', areaId, 'area-art');
// The picture of a place as a CSS url, for a card's background; null when
// the place has none.
export const areaArtUrl = (areaId) => (available.areas.has(areaId) ? `url("/art/areas/${areaId}.png")` : null);
// The land of a week's Mapa za Bramą (guild-map.js), Czarne Bagno's while
// a land has none of its own.
export const mapArt = (landId) => `/art/maps/${available.maps.has(landId) ? landId : 'black-bog'}.png`;
// A place of that map by its kind (`map.kinds`, data/guilds.json), as a CSS url.
export const mapPlaceArt = (kind) => `url("/art/map-places/${kind}.png")`;
// The address of a land's background, or null while it has none.
export const landArt = (regionId) => (available.lands.has(regionId) ? `/art/lands/${regionId}.png` : null);
// The address of the camp board's ground and of a camp building's picture at
// a look (1–3), or null while it has none.
// `winter`: the board under snow of the winter camp, where it has one.
// `style`: the look of the whole camp the character wears (#292, e.g.
// future), whose own board and buildings stand in place of the camp's,
// snow or not, where it has them. `tall`: the board's shape (camp-art.js).
// `outside`: the look the Chata has from outside (data/house.json), whose
// picture stands in place of the plain one of its level.
const BOARD_SHAPES = { home: 'board-home', fortress: 'board-fortress', 'fortress-home': 'board-fortress-home' };
export const boardGround = (tier, tall = false, winter = false, style = null) => {
  const kind = tall ? (BOARD_SHAPES[tall] ?? 'board-tall') : 'board';
  // The Warownia stands only on a camp at its top level, on the walls' board.
  const id = kind.startsWith('board-fortress') ? 'fortress' : `camp-${tier}`;
  if (style && available[`${kind}-${style}`]?.has(id)) return `/art/${kind}-${style}/${id}.png`;
  if (winter && available[`${kind}-winter`].has(id)) return `/art/${kind}-winter/${id}.png`;
  return available[kind].has(id) ? `/art/${kind}/${id}.png` : null;
};
export const campArt = (buildingId, tier, style = null, outside = null) => {
  for (const kind of [`camp-${style}`, 'camp']) {
    const name = [`${buildingId}-${tier}-${outside}`, `${buildingId}-${tier}`].find((one) => available[kind]?.has(one));
    if (name) return `/art/${kind}/${name}.png`;
  }
  return null;
};
// A decoration of the camp by its picture (data/winter.json, decorations,
// art): one of the winter camp's or one sold for Punkty Systemu (#292), or
// null without it. `style`: the look of the whole camp worn (#292), whose
// own picture of the decoration stands in its place where it has one.
export const decorationArt = (art, style = null) =>
  style && available[`camp-decor-${style}`]?.has(art)
    ? `/art/camp-decor-${style}/${art}.png`
    : available.winter.has(art)
      ? `/art/winter/${art}.png`
      : available['camp-decor'].has(art)
        ? `/art/camp-decor/${art}.png`
        : null;
// The Zbieracz Systemu's icon on the camp board, 32×32 (data/camp.json,
// collector.art), or null while it has none.
export const campIcon = (id) =>
  available.camp.has(id) ? h('img', { src: `/art/camp/${id}.png`, alt: '', width: 32, height: 32, class: 'sprite camp-icon', decoding: 'async', draggable: 'false' }) : null;
// A herb of Zielarstwo, a potion of Alchemia, a profession's square on the
// Profesje tab, and the address of the background of a place where a
// profession works.
export const herbSprite = (id) => sprite('herbs', id, 'sprite--item');
export const potionSprite = (id) => sprite('potions', id, 'sprite--item');
// A gem or an ore of Górnictwo.
export const mineralSprite = (id) => sprite('minerals', id, 'sprite--item');
// A key to a gate of the Skraj Wszechświata.
export const keySprite = (id) => sprite('keys', id, 'sprite--item');
// A fish of Rybołówstwo.
export const fishSprite = (id) => sprite('fish', id, 'sprite--item');
// A crop of Rolnictwo.
export const cropSprite = (id) => sprite('crops', id, 'sprite--item');
// A dish of Gotowanie.
export const dishSprite = (id) => sprite('dishes', id, 'sprite--item');
// A good of the Spiżarnia: a fish, a crop or a dish (their ids differ).
export const pantrySprite = (id) => fishSprite(id) ?? cropSprite(id) ?? dishSprite(id);
// The Systemowe Pole's pictures (1005 B, accepted on 16.11.2026): the
// meadow under the board, 192×160, a plot's tilled ground and the plants'
// four stages of growth, common to all crops, 48×48.
export const farmArt = {
  board: '/art/farm/field-board.png',
  plot: '/art/farm/plot.png',
  stage: (stage) => `/art/farm/stage-${stage}.png`,
};
export const professionSprite = (id) => sprite('professions', id, 'sprite--profession');
export const classSprite = (id) => sprite('classes', id, 'sprite--class');
// Gold or a resource where a line icon stood: the resource's sprite, never
// under 24 px, where its detail still reads (at 14 px in the camp's bubbles
// the author took it for the old icon), or its line icon at `size` while it
// has none.
const RESOURCE_SPRITE_MIN = 24;
export function resourceArt(id, size) {
  const art = id === 'gold' ? sprite('icons', 'gold', 'sprite--resource') : sprite('resources', id, 'sprite--resource');
  if (!art) return icon(RESOURCE_ICONS[id] ?? 'unknown', { size });
  art.width = Math.max(size, RESOURCE_SPRITE_MIN);
  art.height = Math.max(size, RESOURCE_SPRITE_MIN);
  return art;
}
// The coin of gold and the hourglass of Punkty Czasu at just `size`, by a
// number in a line of text, or their line icons while they have no sprite.
export function iconArt(id, size, fallback) {
  const art = sprite('icons', id, 'sprite--resource');
  if (!art) return icon(fallback, { size });
  art.width = size;
  art.height = size;
  return art;
}
export const goldArt = (size) => iconArt('gold', size, 'coin');
export const journalArt = (kind) => sprite('journal', kind, 'journal-art');
export const shopArt = (kind) => sprite('shop', kind, 'shop-part-art');
export const coreSizeArt = (size) => sprite('core-sizes', size, 'core-size-art');
export const timePointsArt = (size) => iconArt('time-points', size, 'hourglass');
// The Odłamki Szczeliny and the Honor of Najazdy (invasions.js).
export const riftShardArt = (size) => iconArt('rift-shard', size, 'star');
export const honorArt = (size) => iconArt('rift-honor', size, 'trophy');
export const encyclopediaArt = (size) => iconArt('encyclopedia', size, 'book');
// A scroll by its id: the Kowadło's (ward-scroll, steady-scroll) and the
// Zwój Niepamięci (oblivion-scroll, 989).
export const scrollArt = (id, size) => iconArt(id, size, 'scroll');
// [Chata]
// The Chata on „Odwiedź” (screens/house.js), its pixels all of one size.
export const houseArt = (size) => sharp(iconArt('house', size, 'house'));
// [/Chata]
// The fir branch of Szczodre Gody's winter quest (1044.7 D).
export const firBranchArt = (size) => iconArt('fir-branch', size, 'leaf');
// The Rdzeń in its slot of the equipment (1646): drawn as an item is, so
// it takes an item's size in a slot, or its line icon while it has none.
export const coreSlotArt = () => sprite('icons', 'core-slot', 'sprite--item') ?? icon('core', { size: 24 });

// The picture of a menu tab (layout.js), by the tab's id, or null.
const NAV_ART = { postac: 'character', walka: 'combat', profesje: 'professions', osada: 'settlement', spolecznosc: 'community', oboz: 'camp', back: 'back', stats: 'stats', skills: 'skills', evolution: 'evolution' };
export const navArt = (tabId) => (tabId === 'core' ? sprite('icons', 'core-slot', 'nav-art') : NAV_ART[tabId] ? sprite('nav', NAV_ART[tabId], 'nav-art') : null);
// The picture of a topic of the FAQ (data/faq.json `art`): a menu tab's or
// one of the game's icons.
export const faqTopicArt = (id) => navArt(id) ?? iconArt(id, 32, 'help');
// The Kulka Systemu (data/orbs.json `art`) at `scale` times its 32 px, a
// whole number, so its pixels stay sharp; null while it has no picture.
export function orbArt(id, scale) {
  const art = sprite('icons', id, 'sprite--orb');
  if (!art) return null;
  art.width = SPRITES.icons.size * scale;
  art.height = SPRITES.icons.size * scale;
  return art;
}
// The Róg zbiórki (1199 A) and the attacks "Cios" and "Podcięcie" (1203) on
// the Bestia's and the strażnik's cards.
export const rallyHornArt = (size) => iconArt('rally-horn', size, 'bell');
export const beastStrikeArt = (size) => iconArt('beast-strike', size, 'sword');
export const beastUndercutArt = (size) => iconArt('beast-undercut', size, 'dagger');
// The Znak Gildii of the Kram (1202 A), a hero's badge of the week (1198 A:
// pillar, slayer, benefactor) and the banner over a land (1200 A).
export const guildMarkArt = (size) => iconArt('guild-mark', size, 'coin');
export const heroArt = (kind, size) => iconArt(`hero-${kind}`, size, 'star');
export const landBannerArt = (size) => iconArt('land-banner', size, 'banner');
// The help of Pomoc przy budowach i pracy (1196 A and B), 32×32.
export const guildHelpArt = (size = 32) => iconArt('guild-help', size, 'hands');
export const placeArt = (placeId) => (available.places.has(placeId) ? `/art/places/${placeId}.png` : null);
// A square door's scene (squares above), or null while it has none.
export const squareArt = (id) => (available.squares.has(id) ? `/art/squares/${id}.png` : null);
// The Pustelnik's pictures (hermit above), or null while it has none.
export const invasionArt = (id) => (available.invasions.has(id) ? `/art/invasions/${id}.png` : null);
export const hermitArt = (id) => (available.hermit.has(id) ? `/art/hermit/${id}.png` : null);
// The Brama Wypraw's scene, in the light of its torches or at dusk, and the
// chest that waits in a niche (guild-gate.js); the Leże Bestii's (`den`,
// GUILD_DEN), of the same places, has its own.
export const gateArt = (id, den = false) => `/art/${den ? 'den' : 'gate'}/${id}.png`;
// The chests of the Gildia large (gate-chest-fx.js): the ordinary one, the
// Nemezis's and the golden one of the Skrzynia Sławy from its fifth tier, each shut (<id>-closed), breaking with light (<id>-crack) and open
// (<id>-open), on one canvas so that they lie on each other: its size,
// the row its lid opens over and the middle row of the gold inside.
export const GATE_CHESTS = {
  day: { id: 'chest', width: 104, height: 116, seam: 67, mouth: 60 },
  week: { id: 'nemesis', width: 128, height: 150, seam: 92, mouth: 84 },
  fame: { id: 'fame', width: 104, height: 116, seam: 61, mouth: 54 },
};
export const gateChestSprite = (weekly = false) => iconArt(weekly ? 'gate-nemesis-chest' : 'gate-chest', 32, 'gift');
// The pictures of the Labirynt Systemu and the Rdzeń (art/labyrinth/, 850–866,
// accepted in 868 and 869): its rooms (room-<type>), its Artefakty
// (artifact-<element>), the Odłamki (shards) and the Rdzeń itself (core). A
// picture this page has shown once shows at once; the first time it shows
// once its file has loaded, and while it cannot load the placeholder
// `fallback` stands in its place.
const labyrinthLoaded = new Set();
const labyrinthMissing = new Set();
export function labyrinthArt(name, size, fallback) {
  const box = h('span', { class: 'labyrinth-art' });
  box.style.width = `${size}px`;
  box.style.height = `${size}px`;
  const image = () => h('img', { src: `/art/labyrinth/${name}.png`, alt: '', width: size, height: size, class: 'sprite labyrinth-art-image', decoding: 'async', draggable: 'false' });
  if (labyrinthLoaded.has(name)) return append(box, [image()]);
  if (labyrinthMissing.has(name)) return append(box, [fallback]);
  const first = image();
  first.hidden = true;
  first.addEventListener('load', () => {
    labyrinthLoaded.add(name);
    first.hidden = false;
    fallback?.remove();
  });
  first.addEventListener('error', () => {
    labyrinthMissing.add(name);
    first.remove();
  });
  return append(box, [fallback, first]);
}
// A room's placeholder: its line icon in its colour (styles.css).
const ROOM_ICONS = { fight: 'swords', elite: 'star', treasure: 'coffer', spring: 'spirit', altar: 'skills', merchant: 'pouch', guardian: 'keep' };
export const roomPlaceholder = (type) => h('span', { class: `room-placeholder room-placeholder--${type}` }, icon(ROOM_ICONS[type] ?? 'unknown', { size: 20 }));
// A fight's board under its formation (arena.js), or null while it has none.
export const boardArt = (boardId) => (available.boards.has(boardId) ? `/art/boards/${boardId}.png` : null);
// A building of the Siedziba Gildii at its own size, or null while it has
// no picture.
export function guildSeatSprite(buildingId) {
  if (!available.guild.has(buildingId)) return null;
  const { width, height } = SPRITES.guild;
  return h('img', { src: `/art/guild/${buildingId}.png`, alt: '', width, height, class: 'sprite sprite--seat', decoding: 'async', draggable: 'false' });
}
// The address of the Gildia board's court or of a place's picture (1348 A),
// a place's from the board's pictures or, as the Kącina's, from the
// Siedziba's; null while there is none.
export const guildBoardArt = (id) => (available['guild-board'].has(id) ? `/art/guild-board/${id}.png` : available.guild.has(id) ? `/art/guild/${id}.png` : null);
// A technology of the Laboratorium Gildii (1387.2) by its icon's id, or
// null while it has none.
export const technologySprite = (id) => sprite('laboratory', id, 'sprite--technology');
// The address of Podbój's map (1423 A), or null while there is none.
export const conquestArt = (id) => (available.conquest.has(id) ? `/art/conquest/${id}.png` : null);
// A piece of a larger picture about its point `at`, 48 of its pixels each way, as
// the smallest pictures are drawn: by a line of the Kronika (guild-chronicle.js) a
// place of Podbój off its map, one of the Mapa za Bramą, and a god's face.
const PIECE = 48;
const pieceOf = (src, [x, y]) =>
  h('img', { src, alt: '', width: PIECE, height: PIECE, class: 'sprite sprite--piece', style: { objectPosition: `${PIECE / 2 - x}px ${PIECE / 2 - y}px` }, decoding: 'async', draggable: 'false' });
export const conquestPiece = (id, at) => (conquestArt(id) ? pieceOf(conquestArt(id), at) : null);
export const mapPlacePiece = (kind) => pieceOf(`/art/map-places/${kind}.png`, [64, 64]);
export const godFace = (godId) => (available['guild/gods'].has(godId) ? pieceOf(`/art/guild/gods/${godId}.png`, [48, 44]) : null);
// The figure of an event and the address of its scene, or null while there
// is none. A scene is a picture of its own, or a land's, or a place's, whose
// square picture shows its middle (.event-scene).
export const eventFigure = (id) =>
  available.events.has(id) ? h('img', { src: `/art/events/${id}.png`, alt: '', width: 96, height: 128, class: 'sprite event-figure', decoding: 'async', draggable: 'false' }) : null;
export const eventScene = (id) => {
  const kind = ['event-scenes', 'lands', 'areas'].find((each) => available[each].has(id));
  return kind ? `/art/${kind}/${id}.png` : null;
};
// The ids a companion's look is drawn under, best first (#371): its form's
// (`form`, the id of the form it has, <class>-<look>-<form>), for a form
// without its own art yet the forms it grew out of, the nearest first (the
// server's evolutionArt), then its own from before its first evolution.
export function companionLookIds(classId, appearance, form = null) {
  const ids = [];
  for (let id = form, n = 0; id && n < 5; id = state.content?.evolutionArt?.forms?.[id], n += 1) ids.push(`${classId}-${appearance}-${id}`);
  ids.push(`${classId}-${appearance}`);
  return ids;
}
// The first of a companion's look's ids that has art of `kind`, or null.
const companionLook = (kind, classId, appearance, form) => companionLookIds(classId, appearance, form).find((id) => available[kind].has(id)) ?? null;

// A companion as the figure of its errand (817.7): its whole figure for
// fights, standing in the scene like an event's person; in its form's look
// (`form`, companionLookIds), as all the companion functions below.
export function companionFigure(classId, appearance, form = null) {
  const id = companionLook('companion-portraits', classId, appearance, form);
  return id
    ? sharp(h('img', { src: `/art/companion-portraits/${id}.png`, alt: '', width: 96, height: 128, class: 'sprite event-figure', decoding: 'async', draggable: 'false' }))
    : null;
}
// The Osada's place on its board, a resident's bust and the board's ground,
// or null while there is none.
// `winter`: in December, the place with snow on its roof, where it has one.
export const settlementPlaceArt = (placeId, winter = false) => {
  const src = winter && available['settlement-winter'].has(placeId) ? `/art/settlement-winter/${placeId}.png` : available.settlement.has(placeId) ? `/art/settlement/${placeId}.png` : null;
  return src ? h('img', { src, alt: '', class: 'sprite settlement-place-art', decoding: 'async', draggable: 'false' }) : null;
};
// A picture of the brotherhoods' oak: its file, or null while it is not there,
// and the picture on the page, its pixels even at whatever size it stands
// (sharp.js).
export const oakArt = (id) => (available.oak.has(id) ? `/art/oak/${id}.png` : null);
export const oakSprite = (id, size = null, className = '') => (oakArt(id) ? sharp(h('img', { src: oakArt(id), alt: '', ...(size && { width: size, height: size }), class: `sprite ${className}`.trim(), draggable: 'false' })) : null);
// [Bractwa]
// The picture of a place of the Teren Bractw outside its huts (the Łowisko),
// or null while it has none.
export const brotherhoodPlaceArt = (placeId) =>
  available.brotherhoods.has(placeId) ? h('img', { src: `/art/brotherhoods/${placeId}.png`, alt: '', class: 'sprite settlement-place-art', decoding: 'async', draggable: 'false' }) : null;
// A picture of the masters' tales (#504): a seal or a chapter's
// illustration, at its own size, or null while it is not there.
export function taleArt(id) {
  if (!available['brotherhoods-tale'].has(id)) return null;
  const [width, height] = id.startsWith('chapter-') ? [160, 96] : [40, 40];
  return h('img', { src: `/art/brotherhoods-tale/${id}.png`, alt: '', width, height, class: 'sprite tale-art', decoding: 'async', draggable: 'false' });
}

// The file of a creature's drawing, for a canvas, or null while it is not
// there.
export const monsterFile = (id) => (available.monsters.has(id) ? `/art/monsters/${id}.png` : null);
// The file of a drawing of the Teren Bractw's open huts, for their canvas
// (huts-draw.js), or null while it is not there.
export const hutsArt = (id) => (available['brotherhoods-huts'].has(id) ? `/art/brotherhoods-huts/${id}.png` : oakArt(id));
// The same on the page, its pixels even at whatever size it stands (sharp.js).
export const hutsSprite = (id, size = null, className = '') => (hutsArt(id) ? sharp(h('img', { src: hutsArt(id), alt: '', ...(size && { width: size, height: size }), class: `sprite ${className}`.trim(), draggable: 'false' })) : null);
// [/Bractwa]
// A torch of the Osada's board, burning or, by day, put out.
export const settlementTorchArt = (lit = true) => {
  const id = lit ? 'torch' : 'torch-off';
  return available.settlement.has(id) ? h('img', { src: `/art/settlement/${id}.png`, alt: '', class: 'sprite settlement-torch-art', decoding: 'async', draggable: 'false' }) : null;
};
// A picture of the Salon Gier's games, by its name, or null while there is none.
export const salonArt = (id) =>
  available.salon.has(id)
    ? `/art/salon/${id}.png`
    : available['salon-small'].has(id)
      ? `/art/salon-small/${id}.png`
      : available.bandit.has(id)
        ? `/art/bandit/${id}.png`
        : null;
// A god of the Kącina (1201 A) as a bust, or null while it has none.
export const godBust = (godId) =>
  available['guild/gods'].has(godId)
    ? sharp(h('img', { src: `/art/guild/gods/${godId}.png`, alt: '', width: 96, height: 128, class: 'sprite god-bust', decoding: 'async', draggable: 'false' }))
    : null;
export const noticeSprite = (id) => sprite('guild-notice', id, 'sprite--item');
// The wax seal of a god of the Kącina, on the trials of its domain, or null.
export const godSeal = (godId) =>
  available['guild/gods'].has(godId)
    ? sharp(h('img', { src: `/art/guild-notice/seal-${godId}.png`, alt: '', width: 40, height: 40, class: 'sprite', vars: { '--w': 40, '--h': 40 }, decoding: 'async', draggable: 'false' }))
    : null;
// A picture on the Tablica's notes (`orders` above), or null while there is
// none. Its own size goes with it (`--w`, `--h`), and the note says how many
// times larger it stands (`--pixel`, styles.css), always a whole number.
export function orderSprite(id) {
  if (!available.orders.has(id)) return null;
  const [kind, name] = id.split('-');
  const [width, height] = { folk: ORDER_FOLK[name], master: [96, 128], seal: [40, 40] }[kind] ?? [32, 32];
  return sharp(h('img', { src: `/art/orders/${id}.png`, alt: '', width, height, class: 'sprite', vars: { '--w': width, '--h': height }, decoding: 'async', draggable: 'false' }));
}
export const residentBust = (residentId) =>
  available.residents.has(residentId)
    ? sharp(h('img', { src: `/art/residents/${residentId}.png`, alt: '', width: 96, height: 128, class: 'sprite resident-bust', decoding: 'async', draggable: 'false' }))
    : null;
// A companion's bust, by its class, look and form, or null while it has none.
export function companionBust(classId, appearance, form = null) {
  const id = companionLook('companions', classId, appearance, form);
  return id
    ? sharp(h('img', { src: `/art/companions/${id}.png`, alt: '', width: 96, height: 128, class: 'sprite companion-bust', decoding: 'async', draggable: 'false' }))
    : null;
}
// A companion's whole figure for fights, as a bust centred on its face like
// a class portrait in the arena, or null while it has none.
export function companionPortrait(classId, appearance, form = null) {
  const id = companionLook('companion-portraits', classId, appearance, form);
  if (!id) return null;
  const { width, height, faces } = SPRITES['companion-portraits'];
  const off = (faces[id] ?? width / 2) - width / 2;
  return sharp(
    h('img', {
      src: `/art/companion-portraits/${id}.png`,
      alt: '',
      width,
      height,
      class: 'sprite sprite--portrait sprite--bust',
      style: off ? { objectPosition: `calc(50% - ${off}px) 0` } : undefined,
      decoding: 'async',
      draggable: 'false',
    }),
  );
}
// `winter`: in December, the ground under snow, where it has one.
export const settlementGround = (winter = false) =>
  winter && available['settlement-board'].has('settlement-winter')
    ? '/art/settlement-board/settlement-winter.png'
    : available['settlement-board'].has('settlement')
      ? '/art/settlement-board/settlement.png'
      : null;

// A skin tone other than the one drawn has its own recoloured file
// (data/skins.json, tools/portrait-tones.py).
function toneFile(id, skin) {
  const tone = state.content?.skins?.tones.find((candidate) => candidate.id === skin);
  return tone && !tone.drawn ? `${id}-${tone.id}` : id;
}

const toned = new Set([...SPRITES.portraits.toned, ...SPRITES.portraits.tonedEvolutions]);

// The art of an outfit of the Sklep Systemu (skórka, 763 A) by the
// cosmetic's id: its `look`, the prefix of its pictures, or null.
const outfitLook = (id) => (id ? (state.content?.cosmetics?.items.find((item) => item.id === id && item.kind === 'outfit')?.look ?? null) : null);

// [Epickie skórki]
// What an outfit that lives by itself (`living` in data/cosmetics.json) lives
// by in its pictures of `kind`: which effects it has, and the map of the
// picture; null for any other look, and where it has none yet (epic-fx.js).
export function livingMap(kind, appearance, outfit) {
  const item = outfit && state.content?.cosmetics?.items.find((one) => one.id === outfit && one.living);
  const id = item && `${item.look}-${appearance}`;
  return id && available[`epic/${kind}`].has(id) ? { living: item.living, map: `/art/epic/${kind}/${id}.png` } : null;
}
// [/Epickie skórki]

// The evolution a character's look is drawn as, for the look functions
// below: the look of evolution it wears from the Sklep Systemu's Skórki
// (`form`: an earlier form's id, or its class's id for its look from before
// the first evolution), else its own evolution's; null for its class's look.
// Older records without `form` show their evolution's.
export function formShown({ classId, evolution = null, form = null }) {
  const shown = form ?? evolution ?? null;
  return shown === classId ? null : shown;
}

// The ids a look is drawn under, best first: the outfit's worn (`outfit`,
// the cosmetic's id), the evolution's, then for a second or third form
// without its own art yet the forms it grew out of, the nearest first (the
// server's evolutionArt), then the class's.
export function lookIds(classId, appearance, evolution, outfit = null) {
  const look = outfitLook(outfit);
  const ids = look ? [`${look}-${appearance}`] : [];
  for (let id = evolution, n = 0; id && n < 4; id = state.content?.evolutionArt?.forms?.[id], n += 1) ids.push(`${id}-${appearance}`);
  ids.push(`${classId}-${appearance}`);
  return ids;
}
// The first of a look's ids that has art of `kind`, or null.
const lookId = (kind, classId, appearance, evolution, outfit) => lookIds(classId, appearance, evolution, outfit).find((id) => available[kind].has(id)) ?? null;

// A class's figure for a look, or its evolution's once it has one. `bust`
// shows the head and shoulders at the image's own size, cut by the box it
// sits in (the arena, the class cards).
export function portraitSprite(classId, appearance, { bust = false, skin, evolution, outfit } = {}) {
  const id = lookId('portraits', classId, appearance, evolution, outfit);
  if (!id) return null;
  const file = toned.has(id) ? toneFile(id, skin) : id;
  const { width, height, faces } = SPRITES.portraits;
  const off = bust ? (faces[id] ?? width / 2) - width / 2 : 0;
  // A skórka's portrait is the whole figure in a wide cloak: its bust fades
  // out at the sides instead of ending in a hard cut (styles.css).
  const look = outfitLook(outfit);
  const whole = bust && look && id.startsWith(`${look}-`);
  const image = h('img', {
    src: `/art/portraits/${file}.png`,
    alt: '',
    width,
    height,
    class: `sprite sprite--portrait${bust ? ' sprite--bust' : ''}${whole ? ' sprite--outfit' : ''}`,
    style: off ? { objectPosition: `calc(50% - ${off}px) 0` } : undefined,
    decoding: 'async',
    draggable: 'false',
  });
  // [Epickie skórki]
  if (whole && livingMap('portraits', appearance, outfit)) return evenBust(image, off);
  // [/Epickie skórki]
  return sharp(image);
}

// A face in a small round icon (the Labirynt's fighters): the picture
// scaled down until `span` of its pixels fill the circle, moved so that the
// face's middle ([x, y], `faceCentres`) is in the circle's middle both ways,
// so that the head and shoulders show whole. The icon's box is the circle,
// with position: relative and its overflow hidden (styles.css,
// .sprite--face); the sizes are its shares, so a ring of any size fits.
function faceImage(src, { width, height }, [x, y], span) {
  const share = (value) => `${((value / span) * 100).toFixed(3)}%`;
  return sharp(
    h('img', {
      src,
      alt: '',
      width,
      height,
      class: 'sprite sprite--face',
      style: { width: share(width), height: share(height), left: `calc(50% - ${share(x)})`, top: `calc(50% - ${share(y)})` },
      decoding: 'async',
      draggable: 'false',
    }),
    { face: [x / width, y / height] },
  );
}
// The character's face in a round icon (faceImage): its look's portrait in
// its skin tone, `span` of the portrait's pixels across the circle (52: the
// head and shoulders), or null for a look without one. A look not measured
// yet takes its `faces` x and the row where a figure's face usually is.
export function portraitFace(classId, appearance, { skin, evolution, outfit, span = 52 } = {}) {
  const id = lookId('portraits', classId, appearance, evolution, outfit);
  if (!id) return null;
  const file = toned.has(id) ? toneFile(id, skin) : id;
  const { width, faces, faceCentres } = SPRITES.portraits;
  return faceImage(`/art/portraits/${file}.png`, SPRITES.portraits, faceCentres[id] ?? [faces[id] ?? width / 2, 22], span);
}
// A companion's face in a round icon: its own bust, 90 of the bust's pixels
// across, which keeps the bust's cut edges outside the circle, or null
// while it has none.
export function companionFace(classId, appearance, form = null) {
  const id = companionLook('companions', classId, appearance, form);
  if (!id) return null;
  const { width, height, faceCentres } = SPRITES.companions;
  return faceImage(`/art/companions/${id}.png`, SPRITES.companions, faceCentres[id] ?? [width / 2, height * 0.4], 90);
}

// A companion's face in a small round icon among the characters' (a five on
// the guild's map): cut out of its whole figure as theirs out of their
// portraits. The bust's face is so large that on a computer a circle of 28 px
// holds only its nose.
export function companionSmallFace(classId, appearance, form = null) {
  const id = companionLook('companion-portraits', classId, appearance, form);
  if (!id) return null;
  const { width, faceCentres } = SPRITES['companion-portraits'];
  return faceImage(`/art/companion-portraits/${id}.png`, SPRITES['companion-portraits'], faceCentres[id] ?? [width / 2, 27], 52);
}

// Where a pet perches on the portrait of a look (SPRITES.portraits.perches),
// in the portrait's pixels: on the portrait shown, its evolution's or its
// class's, or, for a look without one, about where most shoulders are.
export function portraitPerch(classId, appearance, evolution, outfit) {
  return SPRITES.portraits.perches[lookId('portraits', classId, appearance, evolution, outfit)] ?? [34, 34];
}

// A pet's own place on the portrait of a look (SPRITES.portraits.petSpots):
// the top left corner of its frame in the portrait's pixels, or null where
// the pet keeps its usual place.
export function portraitPetSpot(petId, classId, appearance, evolution, outfit) {
  return SPRITES.portraits.petSpots[petId]?.[lookId('portraits', classId, appearance, evolution, outfit)] ?? null;
}

// The sheet of the character walking in its look and skin tone, or its
// evolution's once it has one, as a path from the site's root like the
// scenes' sheets (data/animations.json), or null for a look without one.
export function walkerSheet(classId, appearance, skin, evolution, outfit) {
  const id = lookId('walkers', classId, appearance, evolution, outfit);
  return id ? `art/walkers/${toneFile(id, skin)}.png` : null;
}

// The id of that sheet without the skin tone, as walk.walker.drawn has it, or
// null for a look without one.
export const walkerLook = (classId, appearance, evolution, outfit) => lookId('walkers', classId, appearance, evolution, outfit);

// The id of a companion from the Kwatery walking, by its class, look and form
// (in walk.walker.drawn under companion-<id>), and its sheet as a path like
// walkerSheet's, or null for a look without one.
export const companionWalkerId = (classId, appearance, form = null) => companionLook('companion-walkers', classId, appearance, form);
export function companionWalkerSheet(classId, appearance, form = null) {
  const id = companionWalkerId(classId, appearance, form);
  return id ? `art/companion-walkers/${id}.png` : null;
}

// The id of the picture of a companion from the Kwatery riding its horse, by
// its class, look and form (art/companion-riders/<id>.png, its scale under
// companion-<id> in walk.rider.scales), or null for a look without one.
export const companionRiderId = (classId, appearance, form = null) => companionLook('companion-riders', classId, appearance, form);

// A herb as it grows on the beds of the Szklarnia (greenhouse.js), or its picture from
// the bag while it has none of its own.
export const bedPlant = (herb) => (available.beds.has(herb) ? `/art/beds/${herb}.png` : `/art/herbs/${herb}.png`);

// The address of a frame's or a background's picture (the Sklep Systemu),
// or null while it has none. A frame's ends with its size: a browser may show
// the picture it keeps for a day after a new one is out, and with the frames of
// 0.8.114 it laid the guild's banner on the older, thicker frame by the new
// one's measures (a player, 31.12.2026).
export const cosmeticArt = (art) => (available.cosmetics.has(art) ? `/art/cosmetics/${art}.png${art.startsWith('frame-') ? '?180x240' : ''}` : null);
// A sheet of the Aura Szczeliny (cosmetics.js riftRing).
export const auraArt = (id) => (available.auras.has(id) ? `/art/auras/${id}.png` : null);

// A mount of the Stajnia on its card, or null while it has no picture.
export const mountArt = (id) =>
  available.mounts.has(id) ? h('img', { src: `/art/mounts/${id}.png`, alt: '', class: 'sprite mount-art', decoding: 'async', draggable: 'false' }) : null;

// The rider's look id (<class>-<look>, an evolution's or an outfit's), or
// null for a look without one.
export const riderLook = (classId, appearance, evolution, outfit) => lookId('riders', classId, appearance, evolution, outfit);

// The character riding, in its look and skin tone (or its evolution's), as a
// path from the site's root, or null for a look without one.
export function riderFile(classId, appearance, skin, evolution, outfit) {
  const id = riderLook(classId, appearance, evolution, outfit);
  return id ? `art/riders/${toneFile(id, skin)}.png` : null;
}

// The narrator's hooded face, for the quests in the top bar (quests.js).
export function narratorFace() {
  return h('img', {
    src: '/art/narrator/narrator.png',
    alt: '',
    width: SPRITES.narrator.width,
    height: SPRITES.narrator.height,
    class: 'sprite narrator-face',
    decoding: 'async',
    draggable: 'false',
  });
}

export function narratorSprite() {
  const { width, height } = SPRITES.narrator;
  return h('img', {
    src: '/art/narrator/narrator.png',
    alt: '',
    width,
    height,
    class: 'sprite sprite--narrator',
    decoding: 'async',
    draggable: 'false',
  });
}

// Fetches the classes' portraits ahead, so the class cards show them at once.
export function preloadPortraits() {
  for (const id of SPRITES.portraits.toned) {
    const image = new Image();
    image.decoding = 'async';
    image.src = `/art/portraits/${id}.png`;
  }
}
