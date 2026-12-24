# finish.py <class slug> <a|b>: a chosen drawing finished by hand (skin of the game, eyes, closed edges) into ocena2/: the game's size and ×6
import sys,glob,math
from PIL import Image
S='/tmp/claude-0/s/948221237035/scratchpad/'; D=S+'invasions/art/drafts/'; O=S+'skins/ocena2/'
hx=lambda c:(int(c[:2],16),int(c[2:4],16),int(c[4:],16),255)
# the light skin of the game's own portraits, from its lights to its folds
SKIN=['eab087','cb8e71','b27460','97653f','6d4939']
def skin(p,boxes,ramp):
    """The drawing's skin colours (light to dark) become the game's, inside the boxes only."""
    m={hx(a):hx(b) for a,b in ramp.items()}
    for x0,y0,x1,y1 in boxes:
        for y in range(y0,y1+1):
            for x in range(x0,x1+1):
                if p[x,y] in m: p[x,y]=m[p[x,y]]
def put(p,rows):
    """rows: {y: (x0, 'colour colour . colour')}, a dot leaves the pixel, a dash clears it"""
    for y,(x0,line) in rows.items():
        for k,c in enumerate(line.split()):
            if c=='.': continue
            p[x0+k,y]=(0,0,0,0) if c=='-' else hx(c)
def edge(p,side,line,ink='03121e'):
    """The figure ends at a curve given by points (y, x) and is outlined there; what lies beyond goes."""
    ys=[a for a,_ in line]
    for y in range(ys[0],ys[-1]+1):
        k=max(i for i in range(len(line)) if line[i][0]<=y); (ya,xa),(yb,xb)=line[k],line[min(k+1,len(line)-1)]
        x=round(xa+(xb-xa)*(y-ya)/(yb-ya)) if yb>ya else xa
        for xx in (range(x+1,96) if side=='right' else range(0,x)): p[xx,y]=(0,0,0,0)
        if p[x,y][3]: p[x,y]=hx(ink)
def draft(part): return Image.open(glob.glob(f'{D}*{part}.png')[0]).convert('RGBA')
def crumbs(im):
    """Lone opaque pixels that touch nothing go; what is meant to be loose (sparks, dust, drops) is named in LOOSE."""
    p=im.load(); W,H=im.size; out=[]
    for y in range(1,H-1):
        for x in range(1,W-1):
            if p[x,y][3] and not any(p[x+a,y+b][3] for a in (-1,0,1) for b in (-1,0,1) if a or b): out.append((x,y))
    for q in out: p[q]=(0,0,0,0)
    return len(out)
def give(name,im):
    if name.startswith('cien'): print('crumbs',crumbs(im))
    b=im.getbbox(); d=round((96-b[2]-b[0])/2)
    if abs(d)>1: m=Image.new('RGBA',im.size,(0,0,0,0)); m.paste(im,(d,0)); im=m
    x0,y0,x1,y1=im.getchannel('A').getbbox()
    if x0<1 or y0<1 or x1>95 or y1>127: print('NOT GIVEN, it touches the edge:',name,(x0,y0,x1,y1)); return
    im.save(f'{O}{name}-gra.png'); g=Image.new('RGBA',im.size,(26,33,20,255)); g.alpha_composite(im); g.convert('RGB').resize((576,768),0).save(f'{O}{name}-x6.png',optimize=True); print(name,im.getbbox())
def eyes_of_feathers(im,least=4,boxes=None):
    """The eyes on the peacock feathers shine: a deep violet heart, white-gold light round it and a turquoise rim, in the shapes that are drawn. Found by their violet; small faint ones stay as they are."""
    p=im.load(); W,H=im.size
    violet=lambda c: c[3] and c[2]>c[1]+38 and c[2]>95 and c[0]>c[1]-6 and c[0]<c[2]
    seen=set()
    for y0 in range(H):
        for x0 in range(W):
            if (x0,y0) in seen or not violet(p[x0,y0]): continue
            group,todo=[],[(x0,y0)]; seen.add((x0,y0))
            while todo:
                x,y=todo.pop(); group.append((x,y))
                for a in (-1,0,1):
                    for b in (-1,0,1):
                        q=(x+a,y+b)
                        if 0<=q[0]<W and 0<=q[1]<H and q not in seen and violet(p[q]): seen.add(q); todo.append(q)
            if len(group)<least: continue
            mix=lambda c,t,k: tuple(round(c[i]+(t[i]-c[i])*k) for i in range(3))+(255,)
            near={(x+a,y+b) for x,y in group for a in range(-3,4) for b in range(-3,4) if abs(a)+abs(b)<5}-set(group)
            for x,y in group:
                c=p[x,y]; p[x,y]=mix(c,(74,48,214) if sum(c[:3])<330 else (150,98,250),.7)
            for x,y in near:
                if not (0<=x<W and 0<=y<H) or not p[x,y][3]: continue
                c=p[x,y]
                if c[0]>150 and c[0]>c[2]+20: p[x,y]=mix(c,(255,226,132),.75)
                elif c[1]>150 and c[1]>c[0]+10: p[x,y]=mix(c,(126,250,206),.55)
                elif c[1]>c[0]+20 and c[2]>120: p[x,y]=mix(c,(96,226,240),.6)
    return im
ARCHER={'d09c71':'eab087','a18151':'cb8e71','906f49':'b27460','765431':'97653f','644827':'6d4939'}
def lucznik_cloak():
    im=draft('938536052-3'); p=im.load()
    skin(p,[(46,18,55,35),(62,67,71,75)],ARCHER)
    put(p,{20:(46,'2a1a10 3d2416 eab087 eab087 3d2416 3d2416 3d2416 .'),21:(46,'2a1210 97653f eab087 cb8e71 2a1210 2a1210 2a1210 97653f'),22:(46,'ffd95e . . b27460 ffd95e 7a3c0a fff0b0 97653f')})
    # the outer feathers of the cloak end inside the picture
    for y in range(86,98):
        row=[p[x,y] for x in range(0,6)]
        for x in range(2,8):
            if x-2<6 and row[x-2][3]: p[x,y]=row[x-2]
    edge(p,'left',[(84,1),(86,0),(94,0),(97,2),(98,3)])
    edge(p,'right',[(73,91),(76,93),(80,94),(84,95),(93,95),(97,94),(99,93),(101,94),(104,95),(109,95),(111,94),(113,93)])
    return eyes_of_feathers(im)
def shifted(im,dx):
    o=Image.new('RGBA',im.size,(0,0,0,0)); o.paste(im,(dx,0)); return o
FAN={'e4aa7a':'eab087','b67f63':'cb8e71','a18151':'cb8e71','866641':'97653f','765431':'97653f'}
def lucznik_a():
    im=draft('452234383-3'); p=im.load()
    # what was left of the bird's head by his shoulder: the fan goes on there, feather by feather, to its middle behind his back
    warm=lambda c: c[0]>c[2]+8
    for y in range(23,37):
        for x in range(35,44):
            c=p[x,y]
            if x>=42 and (warm(c) and sum(c[:3])<240 or x==43 and y<31): continue     # his hair
            if y<25 and x<41 and not warm(c): continue                              # the feather that is there
            a=math.degrees(math.atan2(50-y,51-x)); d=min(abs(a-71),abs(a-48)); 
            p[x,y]=hx('4a9e82' if d<1.6 else '35846a' if d<4 else '1f6260' if d<7 else '051f33')
    for y in range(24,35): p[43,y]=hx('0a0605') if p[43,y][2]>90 or warm(p[43,y]) and sum(p[43,y][:3])>240 else p[43,y]
    for y in (31,32,33): p[42,y]=hx('241911')
    # the old upright bow behind his legs is gone
    for y in range(88,110):
        for x in range(50,58):
            c=p[x,y]
            if c[3] and c[0]>c[2]+4 and sum(c[:3])>50 or (c[3] and 80<sum(c[:3]) and abs(c[0]-c[2])<30 and c[0]>85): p[x,y]=hx('121c35' if y<99 or x>54 else '194448')
    skin(p,[(46,24,56,38),(63,69,70,77),(21,41,30,49)],FAN)
    put(p,{25:(46,'2a1a10 3d2416 . . 3d2416 3d2416 3d2416 .'),26:(46,'2a1210 97653f . cb8e71 2a1210 2a1210 2a1210 .'),27:(46,'ffd95e . . . ffd95e 7a3c0a fff0b0 cb8e71'),31:(47,'8a4a3a 8a4a3a 97543f . . .')})
    # the bow's far end curls like the near one
    im=shifted(im,-4); p=im.load()
    put(p,{64:(90,'. 060101 060101 060101'),65:(91,'ac8b54 ceac72 e8c98b 060101'),66:(91,'866641 a18151 ceac72 ac8b54 060101'),67:(91,'765431 0a0605 0a0605 a18151 060101'),
           68:(91,'150803 0a0605 866641 765431 060101'),69:(92,'765431 765431 0a0605'),70:(92,'0a0605 0a0605')})
    return eyes_of_feathers(im)
DRAWN={'c6a26f':'eab087','d7b473':'eab087','a18151':'cb8e71','ac8b54':'cb8e71','906f49':'b27460','765431':'97653f','644827':'6d4939'}
def lucznik_b():
    im=draft('602453008-0'); p=im.load()
    for y in range(2,15):                      # a crumb of the pattern beside the bow's tip
        for x in range(73 if y<10 else 71,78): p[x,y]=(0,0,0,0)
    skin(p,[(50,41,56,44),(43,44,48,49),(81,43,87,52)],DRAWN)
    # the golden falcon mask: brow, burning eyes and a short beak; below it a man's cheek, mouth and chin
    put(p,{33:(50,'8a6526 b98a3a e8c060 e8c060 ffe9a0 . 8a6526'),
           34:(49,'8a6526 e8c060 ffe9a0 ffe9a0 fff6cf ffe9a0 ffe9a0 e8c060 b98a3a'),
           35:(49,'8a6526 b98a3a b98a3a e8c060 ffe9a0 ffe9a0 fff6cf ffe9a0 e8c060 8a6526'),
           36:(49,'6b4a1c 3a2410 3a2410 3a2410 5a3a14 e8c060 ffe9a0 ffe9a0 5a3a14 3a2410'),
           37:(49,'6b4a1c b98a3a 3a2410 ffc928 fffbe0 3a2410 e8c060 ffe9a0 ffc928 3a2410'),
           38:(49,'6b4a1c b98a3a b98a3a 8a4a10 ffc928 b98a3a e8c060 fff6cf ffe9a0 e8c060 0a0605'),
           39:(49,'97653f 8a6526 b98a3a e8c060 b98a3a 8a6526 b98a3a ffe9a0 fff6cf ffe9a0 e8c060 0a0605'),
           40:(49,'b27460 cb8e71 6b4a1c 6b4a1c 6b4a1c 97653f 6b4a1c b98a3a e8c060 e8c060 b98a3a 0a0605'),
           41:(51,'eab087 eab087 eab087 eab087 cb8e71 6b4a1c b98a3a 8a6526 0a0605'),
           42:(51,'cb8e71 eab087 eab087 8a4a3a 8a4a3a a8604c 0a0605'),
           43:(52,'eab087 eab087 eab087 eab087 cb8e71 0a0605'),
           44:(52,'cb8e71 eab087 cb8e71 .')})
    return eyes_of_feathers(im)
def named(part,k): return Image.open(sorted(glob.glob(f'{D}{part}-2*-{k}.png'))[-1]).convert('RGBA')
OLDMAN={'f2bb9b':'eab087','bf8f73':'cb8e71','8e6b51':'a26e59','7c6251':'97653f','594030':'6d4939'}
def wojownik_a():
    im=named('epic-warrior-man-a',1); p=im.load()
    skin(p,[(52,25,62,37)],OLDMAN)
    # ice blue eyes under the white brows
    put(p,{30:(52,'. 6d4939 a8f0ff 2f7fd0 5a3a28 . . 2f7fd0 a8f0ff .')})
    return im
STONE={'d8ae90':'eab087','b19373':'cb8e71','827b66':'a26e59','725543':'97653f','554335':'6d4939'}
def wojownik_b():
    im=named('epic-warrior-man-stone',2); p=im.load()
    skin(p,[(46,19,58,29)],STONE)
    # golden eyes, their light on the cheeks and a golden crack that runs over one of them
    put(p,{24:(47,'4f3d34 5a3a14 . . . . . . 5a3a14 4f3d34 .'),25:(47,'7a4a10 ffc928 fff8cc 5a3a14 . . 5a3a14 fff8cc ffc928 7a4a10'),26:(48,'f6b85a . . . . . . f6b85a')})
    for x,y,c in ((57,21,'e8b040'),(57,22,'ffd95e'),(56,23,'ffd95e'),(57,26,'ffd95e'),(56,27,'ffe48e'),(57,28,'e8b040'),(58,29,'ffd95e')): p[x,y]=hx(c)
    # the water between the boots breaks into foam
    import random
    r=random.Random(8)
    for x0,x1,top in ((27,38,109),(49,61,107)):
        for x in range(x0,x1+1):
            rise=top+r.choice((0,0,1,2)); low=113-r.choice((0,0,1))
            for y in range(top-3,115):
                c=p[x,y]
                if not c[3] or not c[2]>c[0]-2 or sum(c[:3])<150: continue
                if y<rise: p[x,y]=hx(('5aa8d8','7cc4e8','4a90c8')[(x*5)%3]) if sum(c[:3])>600 or y>top-1 else c
                elif y>low: p[x,y]=(0,0,0,0)
                else: p[x,y]=hx(r.choice(('f4fcff','f4fcff','f4fcff','cdeefa','9cd6f0')))
    return im
STAND={'dea17f':'eab087','b37f64':'cb8e71','906f49':'b27460','765431':'97653f','644827':'6d4939'}
def lucznik2_a():
    """He stands calm: the bow at his side, the arrow of light in the raised hand, the cloak open like the tail."""
    import pose
    im=named('epic-archer-man-stand',2); p=im.load()
    skin(p,[(48,23,55,33),(18,34,26,46),(74,56,80,66)],STAND)
    pose.mask_right(p,47,17)
    put(p,{24:(46,'. 0d0200 eab087 cb8e71'),25:(46,'. 060101 cb8e71 eab087')})
    line=[(11,20),(12,21),(13,22),(13,23),(14,24),(15,25),(15,26),(16,27),(17,28),(17,29),(18,30),(18,31),(19,32),(19,33)]
    pose.ray(p,line)
    im=eyes_of_feathers(im); p=im.load()
    for y in range(12,108):      # one bowstring of one colour
        if p[72,y][3] and p[72,y][0]>170 and p[72,y][1]>150: p[72,y]=hx('f4ead0' if y%17<3 else 'dcc79b')
    return im
def lucznik2_b():
    """He stands calm: the bow upright at his side, the arrow of light lowered, the cloak wide to the ground."""
    import pose
    im=lucznik_cloak(); p=im.load(); pose.mask_left(p,45,18); body=im.copy()
    pose.arrow(p,(70,50),(63,102))
    for k in range(4):      # the feathers of the arrow
        for d in (-3,-2,2,3):
            y=49+k*2+(abs(d)-2); p[70-(k//2)+d,y]=hx('37a879' if abs(d)==3 else '9cf0cc')
    im.alpha_composite(body.crop((61,65,72,76)),(61,65))
    return im
MAGE={'d6a67d':'eab087','c89572':'cb8e71','ae7d64':'b27460','815b49':'97653f','603f31':'6d4939'}
SPARK={'f0e097':'f9dc62','d7c481':'dca936','b2a36e':'9c7426','91886b':'7a5a2a','ece0b6':'ffeaa2','f3e7a5':'ffe48e','ccc096':'e8c060'}
def recolour(im,m):
    p=im.load(); m={hx(a):hx(b) for a,b in m.items()}
    for y in range(im.height):
        for x in range(im.width):
            if p[x,y] in m: p[x,y]=m[p[x,y]]
def mag_a():
    im=named('epic-mage-man-bolt',0); p=im.load()
    skin(p,[(45,22,56,40),(15,44,26,55),(70,40,84,53)],MAGE)
    recolour(im,SPARK); p=im.load()
    # the light behind his eyes, and its veins over the cheeks and the neck
    put(p,{26:(49,'3a2414 3a2414 3a2414 . . 3a2414 3a2414'),27:(49,'. ffffff fff3b0 . . ffffff fff3b0'),28:(49,'ffdc62 ffe9a0 . . . ffdc62 .'),29:(48,'. ffdc62 . . . . f0b030 .'),30:(48,'. ffe9a0'),31:(47,'. ffdc62'),33:(47,'ffe9a0'),34:(47,'. ffdc62'),35:(47,'. ffe9a0'),36:(47,'ffdc62')})
    return im
DEEP={'d39d80':'eab087','b9876e':'cb8e71','93644f':'97653f','6f4538':'6d4939'}
def mag_b():
    im=named('epic-mage-man-rain',0); foam=named('epic-mage-man-rain',3).load(); p=im.load()
    skin(p,[(44,25,55,39),(16,47,26,57),(76,43,90,53)],DEEP)
    recolour(im,SPARK|{'dbcf9a':'ffe48e','a1995e':'c89a34','837a56':'8a6526','f9f1a9':'ffeaa2'}); p=im.load()
    # the rain breaks into foam about his boots
    for y in range(98,122):
        for x in range(1,96):
            c=foam[x,y]
            if c[3] and c[2]>=c[0]-4 and .3*c[0]+.59*c[1]+.11*c[2]>128 and (y>=110 or x<11 or x>89): p[x-(2 if x>78 else 0),y]=c
    # a sapphire mask with a golden bolt on its brow; his eyes glow ice blue through it
    for y in range(17,20):      # the brow and the hair over it
        for x in range(47,55): p[x,y]=hx(('e9eef5','d3d8df','b4b8c1')[(x*2+y)%3])
    put(p,{20:(45,'. . 101a40 2f4aa0 4f74d0 7fa8f4 7fa8f4 4f74d0 2f4aa0 101a40 .'),
           21:(45,'. 101a40 2f4aa0 4f74d0 7fa8f4 7fa8f4 ffe48e 7fa8f4 4f74d0 2f4aa0 101a40'),
           22:(45,'. 101a40 4f74d0 7fa8f4 7fa8f4 ffe48e fff6cf 4f74d0 7fa8f4 4f74d0 101a40'),
           23:(45,'. 2f4aa0 101a40 101a40 101a40 4f74d0 ffe48e a8c8ff 101a40 101a40 101a40'),
           24:(45,'. 2f4aa0 101a40 8ff4ff ffffff 101a40 f0b030 a8c8ff 101a40 c8fbff 101a40'),
           25:(45,'. 2f4aa0 4f74d0 38c0f0 c8fbff 2f4aa0 7fa8f4 d8e8ff 38c0f0 8ff4ff 101a40'),
           26:(45,'cb8e71 101a40 2f4aa0 4f74d0 4f74d0 2f4aa0 4f74d0 d8e8ff 4f74d0 2f4aa0 101a40'),
           27:(45,'cb8e71 6d4939 101a40 101a40 2f4aa0 2f4aa0 4f74d0 a8c8ff 4f74d0 101a40 0a0605'),
           28:(45,'97653f cb8e71 eab087 101a40 101a40 101a40 2f4aa0 7fa8f4 2f4aa0 101a40 0a0605'),
           29:(45,'6d4939 97653f eab087 eab087 eab087 eab087 101a40 101a40 101a40 cb8e71 0a0605'),
           30:(46,'97653f eab087 eab087 eab087 eab087 eab087 cb8e71 cb8e71 cb8e71 0a0605'),
           31:(46,'97653f eab087 eab087 eab087 eab087 8a4a3a 8a4a3a a8604c 6d4939 .'),
           32:(46,'6d4939 cb8e71 eab087 eab087 eab087 eab087 eab087 cb8e71 0a0605 .')})
    return im
def rod(p,a,b,skip=()):
    """An iron staff is one unbroken rod: its core is found row by row along the line from a to b."""
    ramp=['4a5268','69738e','8f9bb6','b9c4d8']
    lum=lambda c:.3*c[0]+.59*c[1]+.11*c[2]; prev=None
    for y in range(a[1],b[1]+1):
        if any(u<=y<=v for u,v in skip): prev=None; continue
        ex=a[0]+(b[0]-a[0])*(y-a[1])/(b[1]-a[1]); xs=[x for x in range(round(ex)-2,round(ex)+3) if p[x,y][3] and abs(p[x,y][0]-p[x,y][2])<45]
        if not xs: continue
        x=max(xs,key=lambda x:lum(p[x,y])-6*abs(x-ex)); p[x,y]=hx(ramp[3 if y%11==3 else 2 if y%11 in (2,4) else 1])
        if prev is not None and abs(prev-x)==1: p[x,y-1]=hx(ramp[1])
        prev=x
PRIEST={'e29e7a':'eab087','a8724d':'cb8e71','7f5535':'97653f','643c26':'6d4939'}
def glass(im,box):
    """The small coloured lanterns burn: their ruby, green, amber and violet shine as light, not as paint."""
    p=im.load(); x0,y0,x1,y1=box
    for y in range(y0,y1+1):
        for x in range(x0,x1+1):
            c=p[x,y]
            if not c[3]: continue
            r,g,b,_=c
            if r>90 and g<r*.55 and b<r*.6: p[x,y]=(min(255,round(r*1.75)),min(120,round(g*1.35)),min(110,round(b*1.3)),255)
            elif g>70 and r<g*.85 and b<g*.9: p[x,y]=(min(190,round(r*1.2)),min(255,round(g*1.7)),min(150,round(b*1.25)),255)
            elif b>90 and g<b*.7 and r>g*1.15: p[x,y]=(min(230,round(r*1.5)),min(130,round(g*1.3)),min(255,round(b*1.6)),255)
def kleryk_a():
    man=named('epic-cleric-man-lantern',2); m=named('epic-cleric-man-lantern',0).load(); im=Image.new('RGBA',man.size,(0,0,0,0)); q=im.load()
    # the violet mist with its little lights, from another drawing of the same four, lies behind him on the ground
    purple=lambda c: c[3] and c[2]>c[1]+20 and c[0]>c[1]+8
    for y in range(70,122):
        for x in range(96):
            c=m[x,y]; near=any(0<=x+a<96 and 0<=y+b<128 and purple(m[x+a,y+b]) for a in (-1,0,1) for b in (-1,0,1))
            if purple(c) or near and c[3] and (sum(c[:3])>330 or sum(c[:3])<90 and y>76): q[min(95,x+2),y]=c
    im.alpha_composite(man); p=im.load()
    skin(p,[(46,28,57,38),(21,52,33,61),(74,50,87,62)],PRIEST)
    glass(im,(20,8,84,34)); p=im.load()
    rod(p,(21.4,34),(34.8,111),skip=((51,62),))
    # the light behind the bars of the mask
    for y,row in {22:(49,'8a5a1c e8b040 . . . e8b040 8a5a1c'),23:(49,'e8a030 ffe48e . . . ffe48e e8a030'),24:(49,'ffc83c fff8d0 . . . fff8d0 ffc83c'),25:(48,'6b4a1c ffd95e ffffff . . . ffffff ffd95e 6b4a1c'),26:(48,'6b4a1c ffc83c fff8d0 . . . fff8d0 ffc83c 6b4a1c'),27:(49,'c07a20 ffd95e . . . ffd95e c07a20')}.items(): put(p,{y:row})
    return im
WAX={'eb9f6e':'eab087','bd8d4c':'cb8e71','7f5535':'97653f','af5d24':'9c5a42','543627':'6d4939'}
def kleryk_b():
    im=named('epic-cleric-man-candles',0); p=im.load()
    skin(p,[(48,23,54,35),(20,49,25,56),(62,66,69,76)],WAX)
    # the staff is a yoke for the lanterns, with nothing over its bar, and its iron can be seen on a dark ground
    for y in range(13,22):
        for x in range(15,22): p[x,y]=(0,0,0,0)
    for x in range(16,22): p[x,22]=hx('060505')
    iron={'494d58':'9aa6c0','5c636a':'9aa6c0','3d3f43':'78839e','2c2d39':'55607a','292121':'55607a','1f1c22':'3c4560'}
    skin(p,[(9,20,31,34)],iron)
    rod(p,(19.5,25),(29.5,117),skip=((48,57),))
    for (x,a,b) in ((27,23,27),(13,26,33)):
        for y in range(a,b+1): p[x,y]=hx('aab6cc' if y%2 else '55607a')
    for box in ((9,30,31,46),(28,60,40,112),(20,100,28,112),(56,36,90,118)): glass(im,box)
    p=im.load()
    put(p,{25:(46,'6b4a2a 6b4a2a 6b4a2a . . 5a3414 5a3414 5a3414'),26:(46,'8a5a1c ffd24a fff8d0 dccdb1 . 8a5a1c fff8d0 ffd24a 8a5a1c'),27:(46,'. f6cf84 . . . . f6b85a')})
    return im
ROGUE={'d89b78':'eab087','c07e5d':'cb8e71','965a41':'97653f','653b19':'6d4939','5a2812':'6d4939','4d2410':'5a3a28','77331c':'8a4a3a','42231b':'5a3a28','937c58':'937c58'}
def moth_mask(p,x,y,colours):
    """A half mask like a moth's face, turned to the left; (x, y): its left upper corner. K outline, D M L H the shell from dark to light, A O W the eyes."""
    rows=['. K D M M M D K . . .','K D M L H M M M D K .','K K D M H L M D K K K','K A K D H D K K A A K','K W A K H K A W A O K','D K O A K K A O K K D','M D K K H L K K D M K','K D M D H M M M D K .','. K K D H M D K K . .']
    for j,line in enumerate(rows):
        for k,c in enumerate(line.split()):
            if c!='.': p[x+k,y+j]=hx(colours[c])
def blades(im,box,least=175):
    """The blades are made of light: their bone turns white-gold and their edge glows."""
    p=im.load(); x0,y0,x1,y1=box
    lum=lambda c:.3*c[0]+.59*c[1]+.11*c[2]
    core={(x,y) for y in range(y0,y1+1) for x in range(x0,x1+1) if p[x,y][3] and lum(p[x,y])>least and p[x,y][0]>=p[x,y][2]}
    wide={(x+a,y+b) for x,y in core for a in (-1,0,1) for b in (-1,0,1)}-core
    for q in wide:
        if x0<=q[0]<=x1 and y0<=q[1]<=y1 and 0<=q[0]<96:
            c=p[q]
            if c[3] and lum(c)<60 or not c[3]: p[q]=hx('e08a22') if any((q[0]+a,q[1]+b) in core for a,b in ((1,0),(-1,0),(0,1),(0,-1))) else p[q]
    for x,y in core: p[x,y]=hx('fffbe6' if lum(p[x,y])>215 else 'ffe48e')
def cien_a():
    im=named('epic-shadow-man-moth',2); head=named('epic-shadow-man-moth',1); p=im.load(); h=head.load()
    for y in range(3,20):
        for x in range(30,71):
            if y<=15 or 40<=x<=57: p[x,y]=(0,0,0,0)
    for y in range(18,31):
        for x in range(43,57):
            c=p[x,y]
            if c[3] and (c[2]>c[0]+4 or sum(c[:3])<120): p[x,y]=hx('07050d')
    for y in range(5,38):                      # the man's own head, with his hair, on the shoulders with the great wings
        for x in range(28,67):
            c=h[x,y]
            if c[3] and (y<35 or 38<=x<=54): p[x+2,y-2]=c
    skin(p,[(42,18,57,35)],ROGUE)
    moth_mask(p,42,20,{'K':'0b0818','D':'2a1c58','M':'46348e','L':'7a68cc','H':'ead9ac','A':'ffb02e','O':'d0761c','W':'fff6c0'})
    blades(im,(14,74,34,96)); blades(im,(48,70,68,88))
    return im
def cien_b():
    im=named('epic-shadow-man-skull',3); top=named('epic-shadow-man-skull',0); p=im.load(); h=top.load()
    for y in range(0,34):                     # the moth's head goes, the man's in its hood comes with the fur on the shoulders
        for x in range(30,74):
            if y<22 or 40<=x<=58: p[x,y]=(0,0,0,0)
    for y in range(5,47):
        for x in range(28,78):
            c=h[x,y]
            if not c[3]: continue
            fur=c[0]>c[2]+14 and c[0]>90
            if y<=33 or fur or (y<=45 and 40<=x<=58): p[x,y-2]=c
    for y in range(92,123):                   # and he stands in boots
        for x in range(38,72):
            c=p[x,y]
            if c[3] and (c[2]>c[0]+20 or sum(c[:3])<80) and (40<=x<=52 or 59<=x<=70) and y>=94: p[x,y]=hx('130c28') if y<117 else (0,0,0,0)
    for y in range(92,122):
        for x in range(26,73):
            c=h[x,y]
            if c[3] and (28<=x<=47 or 56<=x<=71) and not (c[0]>c[2]+30 and c[0]>90) and not (c[2]>c[0]+22): p[x+2,y]=c
    blades(im,(14,68,34,90)); blades(im,(50,68,70,90)); p=im.load()
    for y in range(18,29):                    # crumbs of dust over the fur
        for x in list(range(64,76))+list(range(26,32)):
            c=p[x,y]
            if c[3] and sum(1 for a in (-1,0,1) for b in (-1,0,1) if (a or b) and p[x+a,y+b][3])<=3 and (y<28 or x>68): p[x,y]=(0,0,0,0)
    skin(p,[(42,25,53,34)],{'dba17c':'eab087','bf8060':'cb8e71','8c6149':'97653f','7d4b32':'8a4a3a'})
    put(p,{20:(48,'2a1608 2a1608 2a1608'),21:(42,'3a2010 fffbe0 ffc83c . . . ffc83c fffbe0 ffc83c'),22:(42,'2a1608 ffb02e 8a4a10 . . . 8a4a10 ffb02e 8a4a10')})
    # the skulls on the wings shine, and the golden rings about them
    lit={'eac77d':'fff2bc','c9a462':'ffd878','c9b187':'ffe49a','e9d8ad':'fff2bc','936934':'5a3010','865b2a':'5a3010','6f482f':'4a260c','a77b3d':'7a4a1a','4a3527':'4a260c'}
    skin(p,[(16,94,23,102),(78,95,82,102)],lit)
    recolour(im,{'b58c51':'d8a748','a77b3d':'c08a34'}); p=im.load()
    for x,y in ((69,27),(70,27),(70,28),(30,28)): p[x,y]=(0,0,0,0)
    for y in range(104,111):
        for x in range(55,63):
            if min(p[x,y][:3])>200: p[x,y]=hx('130c28')
    return im
if __name__=='__main__':
    for n in sys.argv[1:]: give(n[:-2]+'-'+n[-1].upper(),globals()[n]())
