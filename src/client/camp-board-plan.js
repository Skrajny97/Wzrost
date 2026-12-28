// Where everything on the camp's new board stands (camp-board.js), in the pixels
// of its drawings. Written by tools/camp-board-art.py from the artist's own plan:
// change it there.

export const CAMP = {
  width: 540,
  // The columns that must be seen, with every place on them.
  narrow: 520,
  // Its rows, and with the Warownia's below the camp's.
  heights: { camp: 940, fortress: 1270 },
  // The ground at each look of the camp's level, the Warownia's last.
  grounds: ['ground-young', 'ground-middle', 'ground-camp', 'ground-fort'],
  // The looks of the house from outside, but the plain one, each in every look of the camp.
  outside: ['thatch', 'red', 'white', 'carved'],
  // The lamps on winter's string: the middle of each and its colour.
  lamps: [[223, 406, 'red'], [232, 408, 'green'], [242, 410, 'blue'], [252, 412, 'yellow'], [261, 414, 'red'], [271, 414, 'green'], [281, 414, 'blue'], [290, 412, 'yellow'], [300, 410, 'red'], [310, 408, 'green'], [319, 406, 'blue']],
  // The camp's own look and each look of the whole camp. `looks`: the boxes of
  // a building [first column, first row, columns, rows, its scaffold], first of
  // its empty place (null: it has none), then of each of its looks; its name lies
  // under the middle. `scaffolds`: the columns and rows of the first, the second
  // and the third, which stands before a building with its middle and its foot.
  // `decorations`: the pictures of each, with their boxes. `fires`: what burns in
  // each look of the campfire, `glows`: what shines in a decoration at night:
  // [column, row, radius, colour]. `string`: what the podłaźniczka hangs on;
  // `lights`: winter's, in its place, behind the fire.
  skins: {
    own: {
      looks: {
        quarry: [[88, 137, 64, 37, 1], [91, 124, 58, 50, 1], [77, 93, 86, 88, 2], [64, 76, 113, 110, 3], [62, 66, 117, 120, 3]],
        'loot-shed': [[238, 131, 64, 37, 1], [242, 117, 56, 51, 1], [232, 89, 76, 86, 2], [225, 65, 91, 115, 2]],
        'craft-table': [[400, 131, 64, 37, 1], [410, 130, 44, 38, 1], [392, 96, 81, 79, 2], [394, 73, 77, 107, 2]],
        'midas-lake': [[80, 291, 64, 37, 1], [90, 285, 44, 43, 1], [74, 281, 77, 54, 2], [54, 261, 116, 79, 2], [51, 261, 121, 84, 2]],
        house: [[236, 301, 64, 37, 1], [236, 278, 64, 60, 1], [228, 262, 81, 83, 2], [216, 235, 104, 115, 2], [202, 235, 144, 115, 3], [202, 225, 139, 125, 3]],
        sawmill: [[406, 291, 64, 37, 1], [417, 289, 54, 39, 1], [407, 265, 78, 70, 2], [382, 260, 113, 80, 2], [382, 239, 116, 101, 3]],
        mine: [[68, 453, 64, 37, 1], [71, 437, 58, 53, 1], [56, 411, 88, 86, 2], [51, 393, 99, 109, 2], [51, 378, 99, 124, 2]],
        campfire: [[238, 445, 64, 37, 1], [244, 444, 53, 38, 1], [227, 428, 87, 61, 2], [223, 409, 95, 85, 2]],
        anvil: [[408, 453, 64, 37, 1], [408, 449, 64, 41, 1], [398, 427, 84, 70, 2], [390, 393, 100, 109, 2]],
        quarters: [[78, 609, 64, 37, 1], [82, 595, 57, 51, 1], [65, 577, 91, 76, 2], [43, 555, 134, 103, 3]],
        'scrap-bench': [[404, 599, 64, 37, 1], [418, 595, 36, 41, 1], [393, 578, 87, 65, 2], [377, 555, 118, 93, 3]],
        chest: [null, [313, 653, 34, 31]],
        collector: [null, [284, 647, 22, 33]],
        cornerstone: [null, [75, 715, 74, 77]],
        'training-yard': [[404, 745, 64, 37, 1], [417, 733, 38, 49, 1], [388, 731, 96, 58, 2], [371, 708, 135, 86, 3]],
        'trophy-hall': [[64, 903, 64, 37, 1], [61, 867, 71, 73, 2], [59, 875, 74, 72, 2], [52, 850, 88, 102, 2]],
        'system-altar': [[238, 897, 64, 37, 1], [253, 881, 34, 53, 1], [239, 873, 62, 68, 1], [221, 843, 98, 103, 2]],
        armory: [[408, 903, 64, 37, 1], [401, 860, 79, 80, 2], [388, 849, 104, 103, 2]],
        greenhouse: [[76, 1051, 64, 37, 1], [74, 1033, 69, 55, 2], [68, 1030, 81, 65, 2], [57, 1019, 103, 81, 2]],
        watchtower: [[307, 1051, 64, 37, 1], [314, 1016, 50, 72, 2], [305, 1011, 69, 84, 2], [303, 983, 72, 117, 2]],
        shrine: [[436, 1061, 64, 37, 1], [451, 1034, 35, 64, 1], [437, 1026, 62, 79, 2], [430, 993, 77, 117, 2]],
      },
      scaffolds: [[55, 52], [89, 87], [140, 112]],
      decorations: {
        podlaznniczka: [['podlaznniczka', 222, 404, 24, 40]],
        'decor-lantern': [['decor-lantern', 227, 531, 26, 44], ['decor-lantern-right', 287, 531, 26, 44]],
        snopek: [['snopek', 174, 468, 25, 39]],
        'decor-well': [['decor-well', 325, 566, 39, 45]],
        'decor-flowerbed': [['decor-flowerbed', 193, 675, 39, 33]],
        'decor-idol': [['decor-idol', 291, 719, 18, 46]],
        'decor-system-crystal': [['decor-system-crystal', 219, 720, 27, 41]],
        'decor-beehive': [['decor-beehive', 198, 805, 32, 38]],
        'decor-scarecrow': [['decor-scarecrow', 303, 802, 38, 41]],
        sanie: [['sanie', 180, 577, 40, 36]],
      },
      fires: [[262, 458, 14, '#ffb45c'], [271, 454, 17, '#ffb45c'], [269, 449, 18, '#ffb45c']],
      glows: { 'decor-lantern': [[245, 555, 8, '#ffc46b'], [294, 555, 8, '#ffc46b']], 'decor-system-crystal': [[231, 734, 13, '#6fe3ff']] },
      string: [210, 390, 123, 81],
      lights: [210, 390, 123, 81],
    },
    future: {
      looks: {
        quarry: [[87, 132, 66, 42, 1], [89, 119, 63, 55, 1], [83, 101, 74, 80, 2], [65, 99, 110, 87, 2], [58, 93, 124, 93, 3]],
        'loot-shed': [[237, 126, 66, 42, 1], [235, 103, 71, 65, 2], [222, 99, 97, 76, 2], [216, 102, 108, 78, 2]],
        'craft-table': [[399, 126, 66, 42, 1], [398, 103, 68, 65, 2], [382, 99, 100, 76, 2], [380, 102, 105, 78, 2]],
        'midas-lake': [[79, 286, 66, 42, 1], [72, 266, 81, 62, 2], [56, 259, 112, 76, 2], [57, 262, 110, 78, 2], [56, 268, 112, 77, 2]],
        house: [[235, 296, 66, 42, 1], [237, 278, 63, 60, 1], [231, 263, 74, 82, 2], [218, 244, 101, 106, 2], [205, 244, 138, 106, 3], [205, 234, 138, 116, 3]],
        sawmill: [[405, 286, 66, 42, 1], [394, 253, 89, 75, 2], [396, 263, 85, 72, 2], [385, 264, 106, 76, 2], [378, 256, 120, 84, 2]],
        mine: [[67, 448, 66, 42, 1], [47, 420, 107, 70, 2], [58, 419, 85, 78, 2], [50, 416, 100, 86, 2], [51, 419, 98, 83, 2]],
        campfire: [[237, 440, 66, 42, 1], [227, 418, 86, 64, 2], [226, 422, 88, 67, 2], [216, 417, 108, 77, 2]],
        anvil: [[407, 448, 66, 42, 1], [386, 430, 108, 60, 2], [385, 417, 110, 80, 2], [385, 414, 110, 88, 2]],
        quarters: [[77, 604, 66, 42, 1], [59, 574, 102, 72, 2], [58, 576, 105, 77, 2], [58, 577, 104, 81, 2]],
        'scrap-bench': [[403, 594, 66, 42, 1], [390, 564, 92, 72, 2], [389, 569, 94, 74, 2], [388, 558, 97, 90, 2]],
        chest: [null, [313, 653, 34, 31]],
        collector: [null, [284, 647, 22, 33]],
        cornerstone: [null, [61, 708, 102, 84]],
        'training-yard': [[403, 740, 66, 42, 1], [382, 701, 108, 81, 2], [382, 699, 109, 90, 2], [381, 713, 110, 81, 2]],
        'trophy-hall': [[63, 898, 66, 42, 1], [47, 861, 99, 79, 2], [43, 869, 106, 78, 2], [45, 866, 102, 86, 2]],
        'system-altar': [[237, 892, 66, 42, 1], [222, 864, 96, 70, 2], [222, 861, 96, 80, 2], [218, 855, 104, 91, 2]],
        armory: [[407, 898, 66, 42, 1], [392, 861, 97, 79, 2], [390, 873, 101, 79, 2]],
        greenhouse: [[75, 1046, 66, 42, 1], [56, 1009, 105, 79, 2], [57, 1017, 103, 78, 2], [54, 1022, 108, 78, 2]],
        watchtower: [[306, 1046, 66, 42, 1], [318, 1006, 42, 82, 2], [299, 1007, 80, 88, 2], [281, 1009, 101, 91, 2]],
        shrine: [[435, 1056, 66, 42, 1], [404, 1020, 96, 78, 2], [407, 1015, 91, 90, 2], [396, 1018, 112, 92, 3]],
      },
      scaffolds: [[54, 52], [89, 87], [141, 112]],
      decorations: {
        podlaznniczka: [['podlaznniczka', 224, 404, 21, 32]],
        'decor-lantern': [['decor-lantern', 228, 530, 24, 45], ['decor-lantern-right', 288, 530, 24, 45]],
        snopek: [['snopek', 173, 467, 26, 40]],
        'decor-well': [['decor-well', 324, 572, 40, 39]],
        'decor-flowerbed': [['decor-flowerbed', 193, 674, 38, 34]],
        'decor-idol': [['decor-idol', 290, 725, 20, 40]],
        'decor-system-crystal': [['decor-system-crystal', 218, 719, 28, 42]],
        'decor-beehive': [['decor-beehive', 197, 809, 34, 34]],
        'decor-scarecrow': [['decor-scarecrow', 303, 804, 38, 39]],
        sanie: [['sanie', 181, 576, 39, 37]],
      },
      fires: [[269, 436, 16, '#6fe3ff'], [269, 440, 16, '#6fe3ff'], [270, 438, 15, '#6fe3ff']],
      glows: { 'decor-lantern': [[246, 542, 4, '#ffd58a'], [292, 542, 4, '#ffd58a']], 'decor-system-crystal': [[232, 732, 13, '#6fe3ff']] },
      string: [210, 390, 123, 81],
      lights: [210, 390, 123, 81],
    },
  },
};
