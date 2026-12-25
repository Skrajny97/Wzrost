# start_fix4.py <who>: round four's start frames mended by hand before they are animated
import glob,sys
sys.path[:0]=['/tmp/claude-0/s/948221237035/scratchpad/skins/art2','/tmp/claude-0/s/948221237035/scratchpad/skins/art3']
from PIL import Image
from finish import hx, put, skin, recolour
D=lambda s:Image.open(sorted(glob.glob(f'drafts/{s}.png'))[-1]).convert('RGBA')
K='1d0f1e'
SKULL=['.LLLLL.','LLLLLLL','LLLLLLL','L##L##L','L##L##L','.LL#LL.','.L#L#L.','..L.L..']
RING={94:[(40,44)],95:[(39,40),(44,45)],96:[(38,39),(45,46)],97:[(38,38),(46,46)],98:[(37,37),(46,47)],99:[(37,37),(47,47)],100:[(36,36),(47,47)],101:[(36,36),(47,47)],102:[(36,36),(47,47)],103:[(36,36),(47,47)],104:[(36,36),(46,47)],105:[(36,36),(46,46)],106:[(36,36),(45,46)],107:[(36,37),(45,45)],108:[(37,37),(44,45)],109:[(37,38),(43,44)],110:[(38,43)]}
def emblem(p,cx,cy):
    """The skull in its golden ring on the lower part of the cloak, always the same drawing."""
    ox,oy=cx-42,cy-102
    def dot(x,y,c):
        if 0<=x<128 and 0<=y<128 and p[x,y][3]: p[x,y]=hx(c)
    for y,runs in RING.items():
        lo,hi=runs[0][0],runs[-1][1]
        for x in range(lo,hi+1): dot(x+ox,y+oy,'3a2f5c' if (x*3+y)%5 else '342a52')
        for a,b in runs:
            for x in range(a,b+1): dot(x+ox,y+oy,'efc975' if y<98 else 'd3af6b' if y<106 else 'b08a48')
    for j,row in enumerate(SKULL):
        for i,c in enumerate(row):
            if c!='.': dot(39+i+ox,98+j+oy,('fff3b0' if j<2 and i<4 else 'fde987' if j<5 else 'e9c35b') if c=='L' else '2a1226')
def shadow():
    im=D('skin-epic-shadow-male-*-1'); p=im.load()
    skin(p,[(66,31,76,39)],{'eebb91':'eab087','c9a785':'cb8e71','9c674b':'b27460'})
    put(p,{23:(71,'. d4ba94 e9d8ad c2ad80'),24:(70,'aa9066 d4ba94 fbf1d5 fbf1d5 e9d8ad c2ad80'),25:(69,'aa9066 d4ba94 fbf1d5 fbf1d5 fbf1d5 fbf1d5 e9d8ad c2ad80'),
           26:(69,f'aa9066 4a3527 {K} {K} {K} d4ba94 e9d8ad c2ad80'),27:(68,f'70624b {K} {K} {K} {K} {K} 7a6040 e9d8ad c2ad80'),28:(68,f'aa9066 {K} 9a540c ffae1e fff6cc {K} 7a6040 fbf1d5 aa9066'),
           29:(68,f'aa9066 {K} {K} e08414 ffae1e {K} d4ba94 e9d8ad 8e7454'),30:(68,'c2ad80 d4ba94 4a3527 4a3527 4a3527 d4ba94 e9d8ad 30241b c2ad80'),
           31:(67,'8e7454 aa9066 d4ba94 d4ba94 e9d8ad fbf1d5 fbf1d5 e9d8ad 30241b c2ad80'),32:(67,'6d4939 cb8e71 4a3527 4a3527 aa9066 e9d8ad e9d8ad d4ba94 c2ad80 8e7454'),
           33:(67,'b27460 cb8e71 eab087 cb8e71 97653f 4a3527 d4ba94 4a3527 aa9066 4a3527'),34:(67,'b27460 eab087 eab087 eab087 eab087 cb8e71 97653f 6d4939 191819'),
           35:(68,'cb8e71 eab087 eab087 eab087 a04c48 a04c48 b86a58 120f1a'),36:(69,'cb8e71 eab087 eab087 eab087 eab087 cb8e71 110a1b'),37:(70,'cb8e71 eab087 eab087 eab087 b27460 07050d'),38:(71,'97653f b27460 b27460 0d0200')})
    emblem(p,42,102)
    # the near hand: a dark glove closed into a fist; the far one dark too; one round clasp
    for y in range(74,88):
        for x in range(57,68):
            c=p[x,y]
            if c[3] and (y>82 or c[0]>c[2]+20): p[x,y]=hx('07050d' if x in (57,67) else '2c2149' if (x+y//4)%4==0 else '1a1430')
    put(p,{75:(59,'07050d 07050d 07050d 07050d 07050d 07050d 07050d'),76:(58,'07050d 2c2149 3d335e 483c5b 443c63 3d335e 2c2149 07050d'),77:(58,'07050d 3d335e 5a4f7e 6a5f92 5a4f7e 443c63 2c2149 07050d'),
           78:(58,'07050d 3d335e 5a4f7e 5a4f7e 443c63 3d335e 2c2149 07050d'),79:(58,'07050d 2c2149 191228 443c63 191228 3d335e 191228 07050d'),80:(58,'07050d 2c2149 191228 443c63 191228 3d335e 191228 07050d'),
           81:(59,'07050d 191228 2c2149 191228 2c2149 07050d'),82:(60,'07050d 07050d 07050d 07050d')})
    for y in range(68,82):
        for x in range(74,79):
            c=p[x,y]
            if c[3] and c[0]>c[2]+20: p[x,y]=hx('2c2149')
    for y in range(47,54):
        for x in range(73,80):
            c=p[x,y]
            if c[3] and c[0]>120 and x>73: p[x,y]=hx('07050d')
    put(p,{49:(75,'d3af6b 9a7434'),50:(74,'d3af6b ffe68a d3af6b 7c5a29'),51:(74,'9a7434 d3af6b 9a7434 5f4729'),52:(75,'7c5a29 5f4729')})
    return im
GOLD={'d4ad5c':'dca936','f3d973':'f9dc62','faef9b':'ffe98e','fcf4c2':'fefcd1','e8c25f':'f0b838','be914e':'c89a34'}
def mage_woman():
    im=D('skin-epic-mage-female-2-*-0'); p=im.load()
    skin(p,[(57,70,82,84),(64,24,77,44)],{'c38d68':'cb8e71','d3a383':'eab087','a57658':'b27460','8c644e':'97653f'})
    recolour(im,GOLD); p=im.load()
    put(p,{24:(67,'97653f cb8e71 cb8e71 cb8e71 cb8e71 cb8e71 cb8e71 97653f'),25:(67,'9397a1 eab087 eab087 eab087 eab087 eab087 eab087 b27460'),26:(67,'9397a1 eab087 cb8e71 7e7a84 6a6670 6a6670 eab087 97653f'),
           27:(67,'cb8e71 eab087 cb8e71 2a1a16 2a1a16 4a3028 eab087 070606'),28:(67,'cb8e71 eab087 ffe48e ffffff fff3b0 ffd23c cb8e71 070606'),29:(66,'cb8e71 eab087 ffe48e ffdc62 e8a850 cb8e71 eab087 eab087 070606'),
           30:(66,'cb8e71 eab087 ffdc62 eab087 eab087 eab087 eab087 eab087 eab087 070606'),31:(66,'cb8e71 f0b838 eab087 eab087 eab087 eab087 eab087 eab087 eab087 070606 -'),32:(66,'cb8e71 dca936 eab087 eab087 eab087 eab087 eab087 cb8e71 070606 -'),
           33:(66,'83838e f0b838 eab087 eab087 eab087 eab087 c83a46 d8505a 070606'),34:(66,'707078 dca936 cb8e71 eab087 eab087 eab087 b02c3a b27460 070606'),35:(66,'707078 b27460 cb8e71 eab087 eab087 eab087 eab087 b27460 070606'),
           36:(67,'070606 97653f b27460 cb8e71 cb8e71 cb8e71 070606')})
    man=Image.open('start-mage.png').convert('RGBA').load()          # the thin golden lightning on the chest, as he has it
    for y in range(50,63):
        for x in range(63,74):
            if p[x,y][3] and man[x,y][3] and max(p[x,y][:3])>40: p[x,y]=man[x,y]
        for x in (74,75,76):
            if p[x,y][3] and max(p[x,y][:3])>120: p[x,y]=hx('9397a1' if x<76 else '61606f')
    return im
def warrior_woman():
    im=D('skin-epic-warrior-female-2-*-2'); p=im.load()
    skin(p,[(66,21,79,36)],{'d9a182':'eab087','ce9b80':'cb8e71','705445':'97653f','684e3d':'6d4939'})
    put(p,{22:(74,'97653f cb8e71 cb8e71 9eb3bc'),23:(73,'b27460 eab087 eab087 cb8e71 9eb3bc'),24:(72,'708995 cb8e71 eab087 eab087 eab087 9eb3bc'),25:(71,'5c7688 647c89 708995 708995 cb8e71 eab087 474041'),
           26:(70,'cb8e71 cb8e71 0b0f14 0b0f14 0b0f14 0b0f14 eab087'),27:(70,'cb8e71 eab087 0b0f14 f2fbfc 2f9fe8 0e3a66 eab087'),28:(66,'474041 b27460 97653f 9eb3bc eab087 eab087 cb8e71 b4d8e8 b4d8e8 cb8e71 eab087 cb8e71'),
           29:(67,'b27460 b27460 cb8e71 eab087 eab087 eab087 eab087 eab087 eab087 eab087 eab087'),30:(68,'b27460 b27460 eab087 eab087 eab087 eab087 eab087 eab087 b27460 97653f'),31:(69,'b27460 cb8e71 eab087 eab087 eab087 eab087 eab087 cb8e71'),
           32:(69,'474041 b27460 eab087 eab087 eab087 eab087 c83a46 a81e2a'),33:(70,'6d4939 cb8e71 eab087 eab087 eab087 c85a5e b27460'),34:(71,'6d4939 b27460 cb8e71 cb8e71 cb8e71 97653f')})
    # no water between the legs
    for y in range(88,112):
        for x in range(63,76):
            c=p[x,y]
            if c[3] and c[2]>c[0]+46 and c[2]>120: p[x,y]=(0,0,0,0)
    return im
if __name__=='__main__':
    for w in sys.argv[1:]:
        im=globals()[w.replace('-','_')](); im.save(f'start-{w}.png'); print(w,im.getbbox(),'half',sum(im.getchannel('A').histogram()[1:255]))
