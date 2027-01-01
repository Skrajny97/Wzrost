// MAKIETA: the made-up day behind wheel-mock.js (?makieta=kolo), nothing of it from the server:
// a pool of the Koło Fortuny as the proposal (tools/proposals/wheel.mjs) draws it for a
// character of level 150, from the best prize to the weakest, and its horseshoes. The words are
// the mock-up's, in Polish alone.

/** The prizes: an `item` as its card has it, or a good with what its window says (`facts`). */
export const POOL = [
  {"kind": "item", "tier": "great", "item": {"name": "Wilcze Buty Waligóry Niedźwiedzia", "base": "waligora-boots", "family": "boots", "slot": "feet", "slotName": "Buty", "level": 150, "tier": "Ranga IX", "upgrade": 0, "rarity": "legendary", "rarityName": "legendarny", "color": "#e0a03c", "properties": ["Pancerz: +619", "Odporność na magię: +619", "Siła: +122", "Witalność: +122", "Percepcja: +122", "Odporność na magię: +244"], "roll": 0.63, "lines": [{"id": "armor", "label": "Pancerz", "value": 619, "text": "+619"}, {"id": "resist.magic", "label": "Odporność na magię", "value": 863, "text": "+863"}, {"id": "strength", "label": "Siła", "value": 122, "text": "+122"}, {"id": "vitality", "label": "Witalność", "value": 122, "text": "+122"}, {"id": "perception", "label": "Percepcja", "value": 122, "text": "+122"}], "classIds": null, "classNames": null, "classLevel": 175, "wearLevel": 119, "price": 3600, "bound": true, "enchant": {"reforge": true, "imbue": true, "stars": false}}},
  {"kind": "item", "tier": "good", "item": {"name": "Żmijowy Złoty róg Basiora", "base": "golden-horn", "family": "talisman", "slot": "talisman", "slotName": "Talizman", "level": 150, "tier": "Ranga IX", "upgrade": 0, "rarity": "epic", "rarityName": "epicki", "color": "#a87fd6", "properties": ["Witalność: +230", "Siła: +112", "Wola: +112", "Odporność na magię: +224"], "roll": 0.51, "lines": [{"id": "vitality", "label": "Witalność", "value": 230, "text": "+230"}, {"id": "strength", "label": "Siła", "value": 112, "text": "+112"}, {"id": "will", "label": "Wola", "value": 112, "text": "+112"}, {"id": "resist.magic", "label": "Odporność na magię", "value": 224, "text": "+224"}], "classIds": null, "classNames": null, "classLevel": 175, "wearLevel": 119, "price": 1800, "bound": true, "enchant": {"reforge": true, "imbue": false, "stars": false}}},
  {"kind": "dish", "tier": "fair", "count": 3, "key": "lucky-kolacz", "name": "Kołacz Szczęściarza", "cake": true, "facts": ["Okrągły jak Koło Fortuny, a w środku zapieczono złotą monetę. Kto na nią trafi, temu sprzyja szczęście.", "Posiłek: +12 pkt proc. szansy na rzadszy przedmiot, +30% szansy na skrzynię wśród znalezisk przez 4 godziny wypraw."]},
  {"kind": "shards", "tier": "fair", "count": 12, "name": "Odłamki Rdzenia", "facts": ["Za Odłamki Rdzenia ulepszysz swoje Artefakty."]},
  {"kind": "time", "tier": "fair", "count": 30, "name": "Punkty Czasu", "facts": ["Każdy Punkt Czasu skraca o minutę wyprawę, pracę, budowę albo czekanie w Komorze Czasu."]},
  {"kind": "time", "tier": "weak", "count": 15, "name": "Punkty Czasu", "facts": ["Każdy Punkt Czasu skraca o minutę wyprawę, pracę, budowę albo czekanie w Komorze Czasu."]},
  {"kind": "time", "tier": "weak", "count": 10, "name": "Punkty Czasu", "facts": ["Każdy Punkt Czasu skraca o minutę wyprawę, pracę, budowę albo czekanie w Komorze Czasu."]},
  {"kind": "time", "tier": "weak", "count": 5, "name": "Punkty Czasu", "facts": ["Każdy Punkt Czasu skraca o minutę wyprawę, pracę, budowę albo czekanie w Komorze Czasu."]},
  {"kind": "shards", "tier": "weak", "count": 3, "name": "Odłamki Rdzenia", "facts": ["Za Odłamki Rdzenia ulepszysz swoje Artefakty."]},
  {"kind": "shards", "tier": "weak", "count": 2, "name": "Odłamki Rdzenia", "facts": ["Za Odłamki Rdzenia ulepszysz swoje Artefakty."]},
  {"kind": "shards", "tier": "weak", "count": 1, "name": "Odłamki Rdzenia", "facts": ["Za Odłamki Rdzenia ulepszysz swoje Artefakty."]},
  {"kind": "potion", "tier": "weak", "count": 1, "key": "halny-wind-draught", "name": "Napar halnego wiatru", "facts": ["Jasnoturkusowy napar z Pokrzywy i Lulka czarnego. Wypity z plecaka przyspiesza ruchy postaci w walkach o 45% na 2 walki. Każdy kolejny dodaje następne 2 walki."]},
  {"kind": "dish", "tier": "weak", "count": 1, "key": "golden-carp-herbs", "name": "Złoty karp w ziołach", "facts": ["Złotołuski karp pieczony z dziurawcem i rzepką olbrzymką.", "Posiłek: +25% złota z wyprawy, +20% szansy na skrzynię wśród znalezisk, +6 pkt proc. szansy na rzadszy przedmiot przez 4 godziny wypraw."]},
  {"kind": "potion", "tier": "weak", "count": 1, "key": "henbane-oil", "name": "Olejek z lulka", "facts": ["Gęsty, mętnozielony olejek z Lulka czarnego i Tojadu na ostrze. Nałożony z plecaka na 2 walki daje każdemu ciosowi postaci 75% szans na silniejsze Zatrucie. Każdy kolejny dodaje następne 2 walki."]},
  {"kind": "dish", "tier": "weak", "count": 1, "key": "kutia", "name": "Kutia", "facts": ["Pszenica z makiem. Potrawa dla żywych i dla duchów przodków.", "Posiłek: +25% XP z wyprawy, +60% szansy na karty i pakiety kart, +6 pkt proc. szansy na rzadszy przedmiot przez 4 godziny wypraw."]},
];
/** The place the great item is for, the one where the character wears its weakest. */
export const WEAKEST = "Buty";
/** The horseshoes: how many there are so far, and for how many one takes a prize. */
export const SHOES = { have: 7, need: 10 };
