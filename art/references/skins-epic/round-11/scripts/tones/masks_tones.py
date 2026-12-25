# masks_tones.py: what is skin on the four portraits, for tools/portrait-masks (s skin with its shading, k kept: brows, lashes, painted lips; l lips drawn in the skin's colours)
import importlib.util,sys
from PIL import Image
sys.dont_write_bytecode=True
spec=importlib.util.spec_from_file_location('pt','tools/portrait-tones.py'); pt=importlib.util.module_from_spec(spec); spec.loader.exec_module(pt)
SK={'eab087','cb8e71','b27460','97653f','6d4939','5a3a28'}
R=lambda x0,x1,y:{(x,y) for x in range(x0,x1+1)}
LOOK={
 'skin-mountain-spirit-male':dict(box=[(55,25,64,36)],s={(62,26),(56,28),(63,28),(59,33),(57,25),(63,25),(58,29),(53,30),(53,31),(52,31),(53,32)},k={(57,29),(62,35),(63,31),(63,32),(64,33)},l=set(),no=set()),
 'skin-wrath-of-heavens-male':dict(box=[(45,23,56,38),(72,43,80,50),(17,45,25,51)],s=R(56,56,23)|{(56,y) for y in range(24,30)}|{(55,30),(47,31),(48,32),(54,32),(46,29),(75,48),(23,48),(23,49)},k=R(49,51,26)|R(54,55,26),l=R(51,53,31),no=set()),
 'skin-mountain-spirit-female':dict(box=[(46,20,57,34)],s={(46,y) for y in range(25,29)}|{(57,27),(55,29),(55,30),(54,32),(54,33)},k=R(51,54,24)|{(47,24),(48,24)}|R(49,51,29),l=set(),no=set()),
 'skin-wrath-of-heavens-female':dict(box=[(49,25,58,44),(76,49,84,55),(21,48,28,54)],s={(57,y) for y in range(27,33)}|{(56,34),(50,34),(53,36)},k=R(50,52,27)|R(55,56,27)|R(51,52,28)|R(55,56,28)|R(53,55,33),l=set(),no=set()),
 'skin-moth-male':dict(box=[(45,25,52,34)],s={(52,27),(48,32)},k={(46,28),(47,28)},l=set(),no=set()),
}
SKW={'fdcca7','f1af8c','df9173','cc7c61','9f5a45','73372a','cb8e71','bb6d56','b27460','97653f'}      # the Zmierzchnica woman's face has the other women's lighter ramp
LOOK['skin-moth-female']=dict(box=[(43,24,53,34)],s=set(),k=R(46,47,29)|R(46,47,30)|{(45,29),(48,29)},l=set(),no=set(),colours=SKW)
LOOK['skin-moth-female-2']=LOOK['skin-moth-female']      # the same portrait for her second rider
LOOK['skin-bird-of-vyraj-male']={'box': [(45, 28, 54, 32), (14, 57, 24, 64), (54, 59, 61, 65)], 's': set(), 'k': set(), 'l': set(), 'no': set(), 'colours': {'b27460', '976a4e', 'c3916e', '6f482f', '97653f', 'e4ab85', 'eab087', 'cb8e71'}}
LOOK['skin-living-glass-male']={'box': [(48, 32, 56, 36), (19, 49, 26, 56), (54, 61, 58, 67), (57, 60, 62, 68)], 's': {(47, 38), (52, 39), (48, 38), (53, 39), (49, 38)}, 'k': set(), 'l': set(), 'no': set(), 'colours': {'5a3a28', '8d4f39', 'b27460', 'c17353', 'ca8462', '6d4939', '97653f', 'aa6344', 'eab087', 'cb8e71', 'd7926c'}, 'apart': 44}
LOOK['skin-bird-of-vyraj-female']={'box': [(44, 31, 53, 38), (46, 38, 53, 41), (15, 55, 23, 65), (63, 69, 68, 74)], 's': set(), 'k': {(48, 33), (48, 34), (49, 33), (47, 33)}, 'l': set(), 'no': set(), 'colours': {'97653f', '6d4939', 'eab087', 'f3c5a0', 'e4b885', 'b27460', '5a3a28', 'cb8e71'}, 'apart': 44}
LOOK['skin-bird-of-vyraj-female-2']={'box': [(44, 31, 53, 38), (46, 38, 53, 41), (15, 55, 23, 65), (63, 69, 68, 74)], 's': set(), 'k': {(48, 33), (48, 34), (49, 33), (47, 33)}, 'l': set(), 'no': set(), 'colours': {'97653f', '6d4939', 'eab087', 'f3c5a0', 'e4b885', 'b27460', '5a3a28', 'cb8e71'}, 'apart': 44}
LOOK['skin-living-glass-female']={'box': [(44, 30, 53, 41), (15, 48, 21, 55), (53, 58, 60, 63)], 's': set(), 'k': {(50, 33), (51, 33), (50, 34), (49, 34), (48, 33), (49, 33)}, 'l': set(), 'no': set(), 'colours': {'97653f', '6d4939', 'eab087', 'f3c5a0', 'e4b885', 'b27460', '5a3a28', 'cb8e71'}, 'apart': 44}
LOOK['skin-living-glass-female-2']={'box': [(44, 30, 53, 41), (15, 48, 21, 55), (53, 58, 60, 63)], 's': set(), 'k': {(50, 33), (51, 33), (50, 34), (49, 34), (48, 33), (49, 33)}, 'l': set(), 'no': set(), 'colours': {'97653f', '6d4939', 'eab087', 'f3c5a0', 'e4b885', 'b27460', '5a3a28', 'cb8e71'}, 'apart': 44}
for n,m in LOOK.items():
    p=Image.open(f'src/client/art/portraits/{n}.png').convert('RGBA').load()
    s={(x,y) for x0,y0,x1,y1 in m['box'] for y in range(y0,y1+1) for x in range(x0,x1+1) if p[x,y][3] and '%02x%02x%02x'%p[x,y][:3] in m.get('colours',SK)}|m['s']; s-=m['k']|m['l']|m['no']
    assert all(p[q][3] for q in s|m['k']|m['l']); apart={q for q in s if q[1]>=m.get('apart',999)}; pt.write_mask(n,{'s':s-apart,'t':apart,'k':m['k'],'l':m['l']},{}); print(n,len(s),'skin',len(m['k']),'kept',len(m['l']),'lips','face centre',pt.face_centre(n))
