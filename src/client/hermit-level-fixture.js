// MAKIETA (?makieta=poziom): the account behind hermit-level.js, made by the engine from the game's
// data (node tools/hand-me-down.mjs --fixture), nothing of it from the server. The people are those
// invented for the guild's mock-ups, no player's.
//
// An item: its numbers now (`main`, `lines`), from which level it is worn (`wear`), and for each
// of the `people` the level it would come to (`to`), what that costs and its numbers so, or `why`
// it is not for them: `chest` (below the Skrzynia Konta's level), `class`, `rank` (from the class
// level `from`), `wears` (they can already).

export const PEOPLE = [
  {
    "id": "witoslawa",
    "name": "Witosława",
    "classId": "archer",
    "appearance": "female",
    "skin": "light",
    "evolution": null,
    "level": 34
  },
  {
    "id": "lubomira",
    "name": "Lubomira",
    "classId": "mage",
    "appearance": "female",
    "skin": "light",
    "evolution": "druid",
    "level": 128
  },
  {
    "id": "ziemowit",
    "name": "Ziemowit",
    "classId": "cleric",
    "appearance": "male",
    "skin": "tan",
    "evolution": null,
    "level": 12
  },
  {
    "id": "own",
    "name": "Stanimir",
    "classId": "warrior",
    "appearance": "male",
    "skin": "tan",
    "evolution": "world-shield",
    "level": 250,
    "own": true
  }
];

export const ITEMS = [
  {"id":1,"base":"fang-charm","rarityName":"mityczny","color":"#d64561","name":"Wilczy Kieł Orła","level":242,"upgrade":4,"wear":202,"main":{"label":"Witalność","text":"+208"},"lines":[["Pancerz","+4"],["Witalność","+208"],["Zręczność","+267"],["Percepcja","+267"],["Wytrzymałość","+267"],["Siła","+267"],["Wola","+267"]],"people":{"witoslawa":{"to":34,"gold":39936,"timePoints":208,"main":"+38","lines":["+4","+38","+40","+40","+40","+40","+40"]},"lubomira":{"to":128,"gold":21888,"timePoints":114,"main":"+115","lines":["+4","+115","+143","+143","+143","+143","+143"]},"ziemowit":{"why":"chest"},"own":{"why":"wears"}}},
  {"id":2,"base":"longbow","rarityName":"legendarny","color":"#e0a03c","name":"Orli Długi łuk Rysia","level":238,"upgrade":2,"wear":199,"main":{"label":"Obrażenia","text":"312–512"},"lines":[["Obrażenia","312–512"],["Zręczność","+215"],["Percepcja","+215"],["Siła","+215"],["Witalność","+215"]],"people":{"witoslawa":{"to":34,"gold":19584,"timePoints":204,"main":"60–92","lines":["60–92","+32","+32","+32","+32"]},"lubomira":{"why":"class"},"ziemowit":{"why":"chest"},"own":{"why":"class"}}},
  {"id":3,"base":"bracers","rarityName":"legendarny","color":"#e0a03c","name":"Lisie Karwasze Żmii","level":219,"upgrade":0,"wear":181,"main":{"label":"Pancerz","text":"+381"},"lines":[["Pancerz","+381"],["Odporność na magię","+381"],["Percepcja","+177"],["Zręczność","+177"],["Wytrzymałość","+177"],["Witalność","+177"]],"people":{"witoslawa":{"to":34,"gold":17760,"timePoints":185,"main":"+70","lines":["+70","+70","+29","+29","+29","+29"]},"lubomira":{"to":128,"gold":8736,"timePoints":91,"main":"+228","lines":["+228","+228","+104","+104","+104","+104"]},"ziemowit":{"why":"chest"},"own":{"why":"wears"}}},
  {"id":4,"base":"caduceus","rarityName":"epicki","color":"#a87fd6","name":"Żmijowy Kaduceusz Puszczyka","level":231,"upgrade":0,"wear":192,"main":{"label":"Obrażenia","text":"370–527"},"lines":[["Obrażenia","370–527"],["Intelekt","+171"],["Mądrość","+171"],["Witalność","+171"]],"people":{"witoslawa":{"why":"class"},"lubomira":{"to":128,"gold":4944,"timePoints":103,"main":"233–321","lines":["233–321","+96","+96","+96"]},"ziemowit":{"why":"chest"},"own":{"why":"class"}}},
  {"id":5,"base":"family-ring","rarityName":"mityczny","color":"#d64561","name":"Kuni Pierścień rodowy Kruka","level":246,"upgrade":1,"wear":206,"main":{"label":"Percepcja","text":"+197"},"lines":[["Pancerz","+1"],["Percepcja","+197"],["Mądrość","+232"],["Intelekt","+232"],["Witalność","+232"],["Wola","+232"],["Wytrzymałość","+232"]],"people":{"witoslawa":{"why":"rank","from":50},"lubomira":{"to":128,"gold":22656,"timePoints":118,"main":"+109","lines":["+1","+109","+122","+122","+122","+122","+122"]},"ziemowit":{"why":"chest"},"own":{"why":"wears"}}},
  {"id":6,"base":"necklace","rarityName":"legendarny","color":"#e0a03c","name":"Mglista Kolia Puchacza","level":224,"upgrade":0,"wear":186,"main":{"label":"Wola","text":"+186"},"lines":[["Wola","+186"],["Intelekt","+181"],["Witalność","+181"],["Mądrość","+181"],["Odporność na magię","+362"]],"people":{"witoslawa":{"why":"rank","from":75},"lubomira":{"to":128,"gold":9216,"timePoints":96,"main":"+117","lines":["+117","+104","+104","+104","+209"]},"ziemowit":{"why":"chest"},"own":{"why":"wears"}}},
  {"id":7,"base":"star-robe","rarityName":"epicki","color":"#a87fd6","name":"Puszczykowa Szata gwiezdna Lisa","level":208,"upgrade":0,"wear":171,"main":{"label":"Pancerz","text":"+624"},"lines":[["Pancerz","+624"],["Odporność na magię","+749"],["Intelekt","+154"],["Witalność","+154"],["Wytrzymałość","+154"]],"people":{"witoslawa":{"why":"class"},"lubomira":{"to":128,"gold":3840,"timePoints":80,"main":"+403","lines":["+403","+484","+96","+96","+96"]},"ziemowit":{"why":"chest"},"own":{"why":"class"}}},
  {"id":8,"base":"arkona-sword","rarityName":"legendarny","color":"#e0a03c","name":"Niedźwiedzi Miecz Arkony Basiora","level":250,"upgrade":7,"wear":210,"main":{"label":"Obrażenia","text":"1747–2121"},"lines":[["Obrażenia","1747–2121"],["Siła","+287"],["Witalność","+287"],["Wytrzymałość","+287"],["Percepcja","+287"]],"people":{"witoslawa":{"why":"class"},"lubomira":{"why":"class"},"ziemowit":{"why":"chest"},"own":{"why":"wears"}}},
  {"id":9,"base":"bathory-armor","rarityName":"epicki","color":"#a87fd6","name":"Dzicza Zbroja Batorego Łosia","level":250,"upgrade":5,"wear":210,"main":{"label":"Pancerz","text":"+5586"},"lines":[["Pancerz","+5586"],["Odporność na magię","+4469"],["Witalność","+241"],["Siła","+241"],["Wytrzymałość","+241"]],"people":{"witoslawa":{"why":"class"},"lubomira":{"why":"class"},"ziemowit":{"why":"chest"},"own":{"why":"wears"}}},
  {"id":10,"base":"waligora-boots","rarityName":"legendarny","color":"#e0a03c","name":"Jelenie Buty Waligóry Wilka","level":247,"upgrade":0,"wear":207,"main":{"label":"Pancerz","text":"+823"},"lines":[["Pancerz","+823"],["Odporność na magię","+823"],["Zręczność","+200"],["Witalność","+200"],["Wytrzymałość","+200"],["Siła","+200"]],"people":{"witoslawa":{"why":"rank","from":175},"lubomira":{"why":"rank","from":175},"ziemowit":{"why":"chest"},"own":{"why":"wears"}}},
  {"id":11,"base":"dratewka-gloves","rarityName":"epicki","color":"#a87fd6","name":"Borsucze Rękawice Dratewki Wydry","level":240,"upgrade":0,"wear":200,"main":{"label":"Pancerz","text":"+765"},"lines":[["Pancerz","+765"],["Odporność na magię","+765"],["Siła","+178"],["Zręczność","+178"],["Witalność","+178"]],"people":{"witoslawa":{"why":"rank","from":175},"lubomira":{"why":"rank","from":175},"ziemowit":{"why":"chest"},"own":{"why":"wears"}}},
];
