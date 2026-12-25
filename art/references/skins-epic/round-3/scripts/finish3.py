# finish3.py <name_a|name_b> …: the third round's chosen drawings finished by hand (the game's skin, eyes, small repairs) into ocena3/
import sys,math
sys.path.insert(0,'/tmp/claude-0/s/948221237035/scratchpad/skins/art2')
import finish as f
from finish import hx, skin, put, named, shifted, recolour
from PIL import Image
f.O=f.S+'skins/ocena3/'
def warrior_woman(k,ramp,rows):
    im=named('epic3-warrior-woman',k); p=im.load()
    skin(p,[(45,15,58,34)],ramp); put(p,rows); return im
def wojowniczka_a(): return warrior_woman(0,{'f1b79a':'eab087','ab6d55':'b27460','713e33':'97653f','7a5943':'97653f','614634':'6d4939','523a2d':'5a3a28'},
    {25:(47,'8fe4ff 2f7fd0 . . 2f7fd0 8fe4ff f2fbfc'),26:(47,'d8f6ff'),29:(49,'a04c48 a04c48 b86a58')})
def wojowniczka_b(): return warrior_woman(2,{'f1b79a':'eab087','ce9a80':'cb8e71','ae765d':'b27460','84614a':'97653f','6a4e3a':'6d4939'},
    {22:(46,'8fe4ff . . . . 2f7fd0 a8f0ff'),23:(46,'d8f6ff 6d8fa8'),27:(48,'a04c48 a04c48 b86a58')})
import mage_patterns as mp
FIRE={'eed67d':'f9dc62','eedd8d':'ffe27a','ccaf6e':'dca936','dfbd66':'e8b840','bba374':'c89a34','6e5c2f':'7a5a2a','856d44':'8a6526','a8823b':'c08a34','e7d498':'ffe48e','bcaf89':'c8a860','816235':'8a6526'}
def magini_a():
    im=named('epic3-mage-woman',3); p=im.load()
    skin(p,[(49,24,57,45)],{'dba78d':'eab087','b9836b':'cb8e71','9a6952':'b27460','edc4b5':'eab087','4f2a15':'5a3a28'})
    skin(p,[(20,46,31,56),(74,46,87,56)],{'dba78d':'eab087','edc4b5':'eab087','b9836b':'cb8e71','9a6952':'b27460','4f2a15':'97653f','331a0d':'6d4939'})
    recolour(im,FIRE); p=im.load()
    # the lightning of the accepted man: in the folds of the cloud and standing on her palm
    for a,b,seed in (((24,64),(12,104),5),((17,86),(27,98),8),((79,82),(88,107),11),((84,95),(77,108),21)): mp.bolt(p,a,b,seed,tones=(5,2),jag=.12)
    for a,b,seed,wide in (((80,50),(82,37),31,True),((81,45),(88,40),33,False),((81,43),(76,38),35,False)): mp.bolt(p,a,b,seed,wide=wide,tones=(6,3) if wide else (5,2))
    recolour(im,{'d7c481':'f0b838','f7e487':'ffdc62'}); p=im.load()
    put(p,{25:(53,'eab087 eab087'),26:(54,'cb8e71 eab087 cb8e71'),27:(49,'cb8e71 97653f 97653f 97653f eab087 eab087 97653f 97653f'),28:(49,'cb8e71 eab087 3a2414 3a2414 eab087 cb8e71 3a2414 3a2414'),
           29:(49,'cb8e71 eab087 ffdc62 ffffff eab087 cb8e71 ffffff ffdc62'),30:(49,'f0b030 ffe48e eab087 eab087 eab087 cb8e71 eab087 cb8e71'),31:(49,'ffdc62 ffffff eab087 eab087 eab087 cb8e71 b27460 cb8e71'),
           32:(49,'cb8e71 ffe48e eab087 eab087 eab087 eab087 cb8e71 cb8e71'),33:(49,'6d4939 f0b030 ffe9a0 eab087 a04c48 a04c48 b86a58 .'),34:(51,'cb8e71 eab087 eab087 eab087 cb8e71 .'),35:(50,'cb8e71 6d4939 97653f cb8e71 cb8e71 .')})
    return im
def magini_b():
    im=named('epic3-mage-woman',0); crown=named('epic3-mage-woman',2).load(); p=im.load()
    skin(p,[(42,26,54,46)],{'e5af90':'eab087','a7715e':'cb8e71','7c4f3d':'b27460','643c26':'97653f','543627':'5a3a28'})
    skin(p,[(16,47,27,58),(70,52,83,62)],{'e5af90':'eab087','a7715e':'cb8e71','7c4f3d':'b27460','643c26':'97653f','543627':'6d4939'})
    # his tall crown, not a small one
    for y in range(12,27):
        for x in range(38,60):
            c=p[x,y]
            if c[3] and c[0]>c[2]+28 and y<26: p[x,y]=hx('d2d4d8') if y>21 else (0,0,0,0)
    for y in range(4,27):
        for x in range(36,68):
            c=crown[x,y]
            if c[3] and (c[0]>c[2]+55 or min(c[:3])>195 and c[0]>c[2]+4): p[x-3,y+1]=c
    recolour(im,FIRE); p=im.load()
    put(p,{29:(46,'cb8e71 97653f 97653f eab087 eab087 eab087 97653f 97653f'),30:(45,'ffdc62 eab087 3a2414 3a2414 eab087 eab087 cb8e71 3a2414 3a2414'),31:(45,'f0b030 ffe9a0 ffdc62 ffffff eab087 eab087 cb8e71 ffffff ffdc62'),
           32:(45,'ffdc62 ffffff eab087 eab087 eab087 eab087 cb8e71 eab087 cb8e71'),33:(45,'f0b030 ffe48e eab087 eab087 eab087 eab087 b27460 eab087 cb8e71'),34:(45,'. cb8e71 eab087 eab087 eab087 eab087 eab087 cb8e71 6d4939'),
           35:(46,'cb8e71 eab087 eab087 a04c48 a04c48 b86a58 cb8e71 5a3a28'),36:(46,'97653f cb8e71 eab087 eab087 eab087 cb8e71 5a3a28'),37:(46,'ffdc62 97653f cb8e71 cb8e71 cb8e71 5a3a28'),38:(46,'eab087 cb8e71 97653f 97653f 6d4939')})
    return im
GLYPH={'I':['###','.#.','.#.','.#.','###'],'II':['#####','.#.#.','.#.#.','.#.#.','#####'],'III':['#.#.#']*5,'X':['#.#','#.#','.#.','#.#','#.#'],'XI':['#.#.#','#.#.#','.#..#','#.#.#','#.#.#'],'IX':['#.#.#','#.#.#','#..#.','#.#.#','#.#.#'],'XII':['#.#.#.#','#.#.#.#','.#..#.#','#.#.#.#','#.#.#.#']}
def czas_a():
    im=named('epic3-cleric-time',2); face=named('epic3-cleric-time',0).load(); p=im.load(); navy=hx('21263a')
    for y in range(21,35):          # the calmer, clean-shaven face of the first drawing
        for x in range(45,54): p[x,y]=face[x,y+2]
    TIME={'d9a98b':'eab087','bd9279':'cb8e71','966b56':'b27460','947656':'b27460','876e4d':'97653f','7e613f':'97653f','71573c':'97653f','614634':'6d4939','6a4e3a':'6d4939'}
    skin(p,[(45,20,53,35),(15,50,24,60),(63,64,74,74)],TIME)
    put(p,{24:(46,'33343d 4a3527 . . 4a3527 33343d 33343d'),25:(46,'8fe4ff ffffff 97653f . 97653f ffffff 8fe4ff'),26:(46,'cb8e71 a8e8ff . . . a8e8ff cb8e71'),30:(47,'. a05a4c a05a4c b86a58')})
    # the dial: clean roman numerals, and the second hand on the other side of his head (ten past ten)
    for y in range(4,36):
        for x in range(23,81):
            r=math.hypot(x-52,y-32.5)
            if 20.9<r<26.3 and not (x>56 and x<71 and y>24) and p[x,y][3]: p[x,y]=navy
    for g,cx,cy in (('XII',52,8),('I',64,12),('II',72,21),('III',75,32),('XI',41,12),('X',32,21),('IX',28,32)):
        G=GLYPH[g]; x0=cx-len(G[0])//2; y0=cy-2
        for j,row in enumerate(G):
            for i,c in enumerate(row):
                if c=='#': p[x0+i,y0+j]=hx('ffe9a8' if j<2 else 'e6c878' if j<4 else 'c49a4a')
    for x,y,c in ((42,27,'ddfbff'),(41,26,'ffffff'),(40,25,'ffffff'),(39,25,'ddfbff'),(39,24,'ffffff'),(38,24,'ddfbff'),(37,23,'8fe4ff'),(42,26,'5fb8d8'),(41,25,'3b7f9c'),(40,24,'3b7f9c'),(39,23,'2f5f7c'),(41,27,'3b7f9c'),(40,26,'3b7f9c'),(38,25,'2f5f7c')): p[x,y]=hx(c)
    # the sand behind his boots lies in heaps, not in one straight board
    for x in range(18,78):
        heap=round(1.4+1.5*math.sin(x*.55)+.9*math.sin(x*1.3+2))
        for k,y in enumerate((112,111,110,109)):
            c=p[x,y]
            if c[3] and c[0]>c[2]+40 and c[0]<200 and k<3-heap and not (26<x<30): p[x,y]=(0,0,0,0)
    return im
def inside(poly,x,y):
    """Is the pixel inside the polygon?"""
    hit=False; n=len(poly)
    for i in range(n):
        (x1,y1),(x2,y2)=poly[i],poly[(i+1)%n]
        if (y1>y)!=(y2>y) and x<(x2-x1)*(y-y1)/(y2-y1)+x1: hit=not hit
    return hit
def lines_glow(im,skip):
    """The engraved red lines of the black armour glow; the crescent, the blades and the cloak keep their own colours."""
    p=im.load(); W,H=im.size
    red=lambda c: c[3] and c[0]>84 and c[0]>c[1]*1.9 and c[0]>c[2]*1.7
    dark=lambda c: c[3] and max(c[:3])<62 and max(c[:3])-min(c[:3])<22
    todo=[]
    for y in range(28,121):
        for x in range(1,W-1):
            if red(p[x,y]) and not any(a<=x<=c and b<=y<=d for a,b,c,d in skip):
                near=sum(1 for a in range(-2,3) for b in range(-2,3) if 0<=x+a<W and 0<=y+b<H and dark(p[x+a,y+b]))
                if near>=9: todo.append((x,y))
    for q in todo:
        c=p[q]; k=1.32 if c[0]<190 else 1.12; p[q]=(min(255,int(c[0]*k)+14),min(110,int(c[1]*1.05)),min(104,int(c[2]*.95)),255)
    return len(todo)
def ksiezyc_c():
    im=named('epic3-shadow-moon',0); p=im.load()
    skin(p,[(45,20,57,33)],{'dcab92':'eab087','b68877':'cb8e71','8c6b61':'b27460','965a41':'97653f','6e3a24':'6d4939','573c3c':'6d4939'})
    put(p,{24:(45,'24242a 3a2424 5a3428 . . 5a3428 3a2424 3a2424'),25:(46,'ff3a34 ffc0b0 cb8e71 eab087 cb8e71 ffc0b0 ff3a34'),26:(46,'d8604e cb8e71 b27460 eab087 eab087 cb8e71 d8604e'),30:(48,'a04c48 a04c48 b86a58')})
    # one great crescent: the two small horns under it go
    left=[(24,41),(28,41),(31,46),(33,48),(35,48),(35,54),(28,53),(24,46)]; right=[(82,41),(78,41),(75,46),(72,48),(71,48),(71,54),(78,53),(82,46)]
    for y in range(40,55):
        for x in range(22,84):
            if (inside(left,x+.5,y+.5) or inside(right,x+.5,y+.5)) and p[x,y][0]>p[x,y][1]*1.7+4: p[x,y]=(0,0,0,0)
    for q in ((55,111),(73,107)): p[q]=(0,0,0,0) if q[1]>110 else hx('6b0910')
    p[63,101]=hx('942f39'); print('lines',lines_glow(im,[(0,0,37,46),(70,0,95,46),(0,70,34,99)])); return im
def ksiezyc_d():
    im=named('epic3-shadow-moon',2); p=im.load()
    skin(p,[(45,19,56,30)],{'d3ad9c':'eab087','ad867b':'cb8e71','a75d69':'cb8e71','856055':'b27460','5c3e4b':'6d4939'})
    put(p,{21:(46,'3a2424 3a2424 . . . 3a2424 3a2424 3a2424'),22:(46,'ff3a34 ffc0b0 5a3428 . 5a3428 cb8e71 ffc0b0 ff3a34 b27460'),23:(46,'d8604e cb8e71 cb8e71 . . cb8e71 cb8e71 d8604e'),24:(48,'cb8e71'),27:(48,'. a04c48 a04c48 b86a58')})
    for y in range(33,40):          # a red gap in his hair
        for x in range(31,37):
            c=p[x,y]
            if c[3] and c[0]>c[1]*1.8 and c[0]>110: p[x,y]=hx('7e7d8b')
    p[21,65]=hx('2a0303'); print('lines',lines_glow(im,[(0,0,35,60),(71,0,95,70),(0,60,36,110)])); return im
COAL=['3a1410','6a1e12','a8341a','e0601e','ff9a34','ffd266']
def aniol_a():
    im=named('epic3-cleric-angel2',3); p=im.load(); first=named('epic3-cleric-angel',2).load()
    for y in range(12,35):          # the whole white head of the mace, as in the first drawing
        for x in range(9,28):
            c=first[x,y]
            if c[3] and (c[0]>120 or (sum(c[:3])<60 and x<13)): p[x,y]=c
    SER={'c79375':'eab087','a87a65':'cb8e71','967543':'b27460','7c6251':'97653f','6a4e3a':'6d4939','472208':'5a3a28'}
    skin(p,[(45,19,53,33)],SER); skin(p,[(15,46,25,56),(63,66,71,74)],{'c79375':'eab087','a87a65':'cb8e71','7c6251':'b27460','6a4e3a':'97653f'})
    put(p,{22:(45,'5a3a28 3a2a20 cb8e71 . . 3a2a20 3a2a20 5a3a28'),23:(45,'97653f ffd23c fff8d8 eab087 cb8e71 fff8d8 ffd23c 97653f'),24:(46,'e8a850 cb8e71 . . eab087 e8a850'),25:(46,'cb8e71 eab087'),26:(46,'cb8e71 97653f 97653f cb8e71'),28:(47,'. a04c48 a04c48 b86a58')})
    # the inner feathers under his forearm rise into the dark instead of starting at one straight line
    for x in range(26,39):
        h=[3,5,2,4,6,3,5,2,4,3,5,4,2][x-26]
        for k in range(h):
            y=60-k; c=p[x,y]
            if c[3] and sum(c[:3])<110 or not c[3]: p[x,y]=hx(COAL[2] if k<h*.4 else COAL[1] if k<h*.75 else COAL[0])
    for y in range(54,76):          # dark near the arm, glowing only at their ends
        for x in range(25,39):
            c=p[x,y]
            if c[3] and c[0]>c[2]+40 and c[0]-c[1]>28 and not (c[1]>120 and c[0]<215):
                low=next((k for k in range(1,14) if not p[x,min(127,y+k)][3] or sum(p[x,y+k][:3])<40),14)
                p[x,y]=hx(COAL[max(0,min(4,round((y-56)/5.5+(1.4 if low<4 else 0)-(.6 if (x*3+y)%4==0 else 0))))])
    for q in ((79,78),(77,88),(19,111)): p[q]=(0,0,0,0)
    for x in range(84,90):
        c=p[x,95]
        if c[3] and c[0]-c[2]<60: p[x,95]=hx('ff9a34' if x%2 else 'e0601e')
    for y in range(92,99):
        for x in (30,77,78):
            c=p[x,y]
            if c[3] and c[0]>120 and c[2]>70: p[x,y]=hx('a8341a')
    # the burning feathers: black quills stay visible between the tongues of fire, the very ends are the hottest
    for y in range(76,122):
        for x in list(range(6,23))+list(range(76,96)):
            c=p[x,y]
            if c[3] and c[0]>200 and c[1]>120 and c[2]<110 and p[x,y-1][3] and (x*5+y//9)%7==0 and y<108: p[x,y]=hx('a8341a' if y>92 else '6a1e12')
    for y in range(6,27):           # the halo is brighter, hottest at the break
        for x in range(37,65):
            c=p[x,y]
            if c[3] and c[0]>c[2]+70 and math.hypot(x-50.5,y-19)>10.5: p[x,y]=hx('ffe38a' if c[0]>200 and (x<46 and y<14 or x>54 and y<14) else 'f2c452' if c[0]>200 else '9a6c26')
    for q in ((53,7),(54,8),(58,10),(59,11)): p[q]=hx('fff3c8')
    for y in range(37,52):          # light spills from the crack over his heart
        for x in range(44,55):
            c=p[x,y]
            if c[3] and sum(c[:3])<330 and any(p[x+a,y+b][3] and min(p[x+a,y+b][:3])>225 for a,b in ((1,0),(-1,0),(0,1),(0,-1))): p[x,y]=hx('e8a83c')
    return im
MOONSKIN={'e2a484':'eab087','b9856d':'cb8e71','734f44':'97653f','6f534e':'97653f','91523c':'97653f','954d3d':'97653f','523738':'5a3a28','3e282d':'5a3a28','4a2c2f':'5a3a28'}
def ksiezyc_a():
    im=named('epic3-shadow-moon2',0); p=im.load()
    skin(p,[(45,20,57,32)],MOONSKIN)
    put(p,{24:(45,'2a1c1c 3a2424 3a2424 eab087 eab087 3a2424 3a2424 3a2424'),25:(45,'6d4939 ff3a34 ffc0b0 cb8e71 eab087 cb8e71 ffc0b0 ff3a34 6d4939'),26:(46,'d8604e cb8e71 cb8e71 . . cb8e71 d8604e'),28:(48,'97653f'),30:(48,'a04c48 a04c48 b86a58')})
    # a clasp in the shape of the crescent on the sash
    put(p,{57:(50,'3a060c 3a060c 3a060c 3a060c 3a060c'),58:(49,'3a060c ff7a6a 3a060c . 3a060c ff5a50 3a060c'),59:(48,'3a060c ffb8a8 ff5a50 3a060c . 3a060c ff5a50 e8202c 3a060c'),60:(48,'3a060c ffb8a8 ff5a50 3a060c 3a060c 3a060c ff5a50 e8202c 3a060c'),61:(48,'3a060c ff7a6a ff5a50 ff5a50 ff5a50 e8202c e8202c c4121e 3a060c'),62:(49,'3a060c e8202c e8202c e8202c c4121e c4121e 3a060c'),63:(50,'3a060c 3a060c 3a060c 3a060c 3a060c')})
    for q,c in (((87,112),'ff5a50'),((33,111),'24242b'),((27,23),'ff5a50'),((71,117),'ff5a50')): p[q]=hx(c)
    print('lines',lines_glow(im,[(0,0,29,60),(71,0,95,60),(0,60,36,122),(33,74,67,99),(70,64,95,122),(40,56,64,64)])); return im
def ksiezyc_b():
    im=named('epic3-shadow-moon2',1); p=im.load()
    skin(p,[(45,19,57,31)],MOONSKIN)
    put(p,{23:(45,'2a1c1c 3a2424 3a2424 eab087 eab087 5a3a28 3a2424 3a2424 5a3a28'),24:(45,'5a3a28 ff3a34 ffc0b0 cb8e71 eab087 cb8e71 ffc0b0 ff3a34 6d4939'),25:(46,'d8604e cb8e71 cb8e71 . . cb8e71 d8604e'),29:(48,'a04c48 a04c48 b86a58')})
    for y in range(48,60):          # the pale splinter at the crescent's root becomes its own colour
        for x in range(28,37):
            c=p[x,y]
            if c[3] and c[0]>200 and c[1]>100 and y>50: p[x,y]=hx('e8202c' if (x+y)%3 else 'c4121e')
    for q,c in (((37,105),'ff7a3a'),((37,106),'ff5a34'),((84,100),'ff7a3a')): p[q]=hx(c)
    print('lines',lines_glow(im,[(0,0,35,60),(71,0,95,60),(0,60,30,100),(34,74,67,100),(76,60,95,122),(41,56,54,64),(53,56,66,76)])); return im
from dragon_pattern import flame
def tidy(im,least=4):
    """Little islands of pixels that touch nothing go."""
    p=im.load(); W,H=im.size; seen=set(); gone=0
    for y0 in range(H):
        for x0 in range(W):
            if (x0,y0) in seen or not p[x0,y0][3]: continue
            group,todo=[],[(x0,y0)]; seen.add((x0,y0))
            while todo:
                x,y=todo.pop(); group.append((x,y))
                for a in (-1,0,1):
                    for b in (-1,0,1):
                        q=(x+a,y+b)
                        if 0<=q[0]<W and 0<=q[1]<H and q not in seen and p[q][3]: seen.add(q); todo.append(q)
            if len(group)<least:
                for q in group: p[q]=(0,0,0,0)
                gone+=len(group)
    return gone
DRAGONSKIN={'bc886c':'eab087','c29070':'eab087','a26e59':'cb8e71','9e8972':'cb8e71','aa957b':'cb8e71','826e5f':'b27460','997f64':'b27460','7e5440':'97653f','824e3b':'97653f','6c5b53':'6e5040','614b3d':'6d4939','53372b':'5a3a28'}
def embers(p,boxes,seed,level=.25):
    """Embers burn in the seams between the scales: dark pixels with scale on both sides light up in short runs, hotter in the middle of the box."""
    red=lambda c: c[3] and c[0]>66 and c[0]>c[1]*2 and c[0]>c[2]*1.8 and c[0]<175
    n=0
    for x0,y0,x1,y1 in boxes:
        cx,cy=(x0+x1)/2,(y0+y1)/2; lit=[]
        for y in range(y0,y1+1):
            for x in range(x0,x1+1):
                c=p[x,y]
                if not c[3] or max(c[:3])>66: continue
                if not ((red(p[x,y-1]) and red(p[x,y+1])) or (red(p[x-1,y]) and red(p[x+1,y])) or (red(p[x-1,y-1]) and red(p[x+1,y+1])) or (red(p[x+1,y-1]) and red(p[x-1,y+1]))): continue
                v=math.sin(x*.61+seed)*math.cos(y*.47+seed*2)+.45*math.sin((x+y)*.9+seed*3)-1.1*(abs(x-cx)/(x1-x0)+abs(y-cy)/(y1-y0))+.55
                if v>level: lit.append((x,y,v))
        for x,y,v in lit: p[x,y]=hx('ffd266' if v>level+.75 else 'ff9a34' if v>level+.38 else 'e0561c'); n+=1
        for x,y,v in lit:       # and warm the scales right beside them
            for a,b in ((1,0),(-1,0),(0,1),(0,-1)):
                c=p[x+a,y+b]
                if red(c): p[x+a,y+b]=(min(200,c[0]+44),min(80,c[1]+16),c[2],255)
    return n
def smoczy_a():
    im=named('epic3-archer-dragon3',1); hot=named('epic3-archer-dragon3',3); p=im.load(); q=hot.load()
    shaft=lambda x,y: abs((x-46)*(60-89)-(y-89)*(76-46))/41.7<1.9 and x>44
    leg=[(55,86),(68,84),(70,96),(73,112),(73,122),(56,122),(56,100)]
    for y in range(86,123):         # his right leg comes whole from the hot drawing
        for x in range(54,76):
            c=p[x,y]
            if c[3] and x<71 and (c[0]>c[1]*1.4 or max(c[:3])<62): p[x,y]=(0,0,0,0)
            elif c[3] and x>=71 and y>104 and c[0]>c[1]*1.7: p[x,y]=(0,0,0,0)
    for y in range(128):
        for x in range(96):
            c=q[x,y]
            if not c[3] or shaft(x,y): continue
            head=45<=x<=61 and 15<=y<=36; body=41<=x<=60 and 36<y<=88 and not (x<47 and y<66 and p[x,y][0]>190); low=inside(leg,x+.5,y+.5)
            if (head or body or low) and not (c[0]>200 and c[1]>120 and y>86 and x<50): p[x,y]=c
    back=named('epic3-archer-dragon3',1).load()
    for y in range(44,68):          # the arrow stays in front of him
        for x in range(38,48):
            c=back[x,y]
            if c[3] and (c[0]>190 and c[1]>95 or c[0]>170 and c[1]>140): p[x,y]=c
    for y in range(12,119):         # one thin string of ember light
        k=abs(y-65)/53; p[85,y]=hx('fff3b0' if k<.22 else 'ffd23c' if k<.55 else 'ff9a24' if k<.85 else 'e8701c')
        c=back[86,y]
        if c[3] and c[0]>180: o=back[87,y]; p[86,y]=o if o[3] and max(o[:3])<175 else (0,0,0,0)
    for a in ((27,14),(69,14),(27,50),(32,21),(33,22)): p[a]=hx('2a2422') if a!=(27,50) else (0,0,0,0)
    print('embers',embers(p,[(41,37,60,56),(40,62,60,86),(35,94,44,110),(58,92,70,112),(30,52,37,66)],1.7,.3))
    skin(p,[(47,19,58,34)],{**DRAGONSKIN,'997f64':'cb8e71','865a49':'a8563c','645048':'6e5040','796855':'97745a','463731':'4a342c'})
    put(p,{23:(51,'2a1c1c 2a1c1c 97653f . . 2a1c1c 2a1c1c'),24:(51,'cb8e71 ff8a1e ffe08a cb8e71 cb8e71 ffe08a ff8a1e'),25:(51,'cb8e71 d87a40 . . . d87a40')})
    put(p,{35:(36,'3a1410 3a1410'),36:(36,'ff8a1e ffd266 a8341a'),37:(36,'a8341a ff8a1e')})      # the dragon's eye still burns
    print('crumbs',tidy(im)); return im
def smoczy_b():
    im=named('epic3-archer-dragon3',2); p=im.load(); src=im.copy().load()
    for a,c in (((63,22),'2a2422'),((59,16),'0b0909'),((14,23),None),((15,23),None),((15,24),None),((16,28),None),((16,27),None)): p[a]=hx(c) if c else (0,0,0,0)
    # the string runs from tip to tip in one straight line, behind his body
    for y in range(14,104):
        x=round(9+(y-14)*(60.5-9)/(104-14)); k=abs(y-59)/46
        if y<66 or y>84:
            c=src[x,y]
            if 65<y or not (c[3] and 34<y<66 and x>39): p[x,y]=hx('fff3b0' if k<.25 else 'ffd23c' if k<.6 else 'ff9a24')
            for d in (-1,1):
                e=p[x+d,y]
                if e[3] and e[0]>200 and e[1]>100 and e[2]<120 and e!=p[x,y]: p[x+d,y]=hx('3a0c10') if y>30 and x>18 else (0,0,0,0)
    print('embers',embers(p,[(41,37,61,56),(41,62,62,86),(40,90,50,110),(60,92,70,110),(67,50,74,68)],4.4,.25))
    # a burning arrow in his other hand, its head to the ground
    for k in range(53):
        t=k/52; x,y=65+11*t,50+48*t
        if not (66<=y<=75): p[round(x),round(y)]=hx('d8c4a0' if k%5 else 'b09468'); p[round(x)-1,round(y)]=hx('3a2620')
    for k in range(9):
        for z in (-2,-1,1,2):
            x,y=64+2*k/9+z,47+9*k/9
            if abs(z)<=1+k/5: p[round(x),round(y)]=hx('ff8a1e' if abs(z)==1 else 'd8401a')
    flame(p,(79,119),(75,96),seed=5)
    for y in range(82,106):         # the drawn string beside the new one goes
        x=round(9+(y-14)*(60.5-9)/(104-14))
        for d in (-3,-2,-1,1,2,3):
            c=p[x+d,y]
            if c[3] and c[0]>120 and c[1]>52 and c[0]-c[2]>60 and c[0]-c[1]>40: b=p[x+5,y]; p[x+d,y]=b if b[3] and b[0]<90 else (0,0,0,0)
    skin(p,[(44,17,57,31)],DRAGONSKIN)
    put(p,{22:(46,'2a1c1c 2a1c1c cb8e71 2a1c1c 2a1c1c 2a1c1c'),23:(45,'5a3a28 ffe08a ff8a1e eab087 b27460 ffe08a ff8a1e cb8e71'),24:(46,'d87a40 cb8e71 . . cb8e71 d87a40')})
    put(p,{34:(66,'a8341a ff8a1e a8341a'),35:(66,'ff8a1e ffd266 ff8a1e'),36:(67,'a8341a')})
    print('crumbs',tidy(im)); return im
if __name__=='__main__':
    for n in sys.argv[1:]:
        im=globals()[n](); b=im.getbbox()
        if b[0]<1 or b[2]>95 or b[1]<1 or b[3]>127:       # moved off the edge when there is room on the other side
            m=Image.new('RGBA',im.size,(0,0,0,0)); m.paste(im,((1 if b[0]<1 else -1 if b[2]>95 else 0),(1 if b[1]<1 else -1 if b[3]>127 else 0))); im=m
        f.give(n[:-2]+'-'+n[-1].upper(),im)
