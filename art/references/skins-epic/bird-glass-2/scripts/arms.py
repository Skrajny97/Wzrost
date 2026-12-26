# arms.py: the near arm of each man alone, beside him, as a part of its own for the walk; the old one as the pattern, with a smaller hand
import json
from lib import *
from row import row
DX=42
HAND=['..kMMk...','.kMLLMk..','.kLLLLMk.','kDLLLLLMk','kDLLLLMTk','kDMLMLDTk','.kMLMLDk.','.kDMDMk..','..kk.kk..']
PAL={'k':'2a1610','L':'eab087','M':'cb8e71','D':'97653f','T':'e0a27c'}
def hand(p,x,y):
    for j,r in enumerate(HAND):
        for i,ch in enumerate(r):
            if ch!='.': p[x+i,y+j]=H(PAL[ch])
def arm(src,P,top,fill,hx,hy):
    a=Image.new('RGBA',(128,128),CL); q=a.load(); s=src.load()
    for v in poly(P):
        if s[v][3]: q[v]=s[v]
    for x,y in poly(top):
        if not q[x,y][3] or y<51: q[x,y]=fill(x,y)
    S={(x,y) for y in range(128) for x in range(128) if q[x,y][3]}
    for x,y in S:
        for i,j in N4:
            if (x+i,y+j) not in S: q[x+i,y+j]=K
    hand(q,hx,hy); return a
def beside(body,a,name):
    im=body.copy(); p=im.load(); q=a.load(); M=set()
    for y in range(128):
        for x in range(128):
            if q[x,y][3]: p[x+DX,y]=q[x,y]
    M=poly([(90,38),(112,38),(112,90),(90,90)]); save(im,M,name); return im
if __name__=='__main__':
    from dye_bird import dye
    import birdfin as bf
    b=load('bm-c1.png'); bb=dye(b,bf.CLOAK,bf.PLUME,bf.MANTLE,bf.FACE,bf.SKIN); f=load('bm-fin.png'); q=bb.load(); r=f.load()
    for y in range(0,51):
        for x in range(128): q[x,y]=r[x,y]
    bb.save('bm-bare.png')
    A=arm(f,[(51.4,51),(62.4,51),(62.2,53),(60,57),(61,59),(61,63),(62,70),(63.4,75),(60,77),(57.4,77.6),(57,75),(54,68),(52.4,65),(51.4,62)],[(53.4,42),(60.8,42),(62.6,46),(62.6,51),(52,51),(52,46)],lambda x,y:H('0b433c' if 55<x<59 else '0b342a' if (x+y)%5 else '072a33'),57,76)
    beside(bb,A,'skin2-bird-male-arm')
    g=load('gm-b2.png'); gb=load('gm-c3.png'); gb.save('gm-bare.png'); R=('7a172b','9a142d','571c55','391939')
    B=arm(g,[(50.6,54),(61.6,54),(61.6,59),(62.4,66),(62.6,75),(59.8,77),(57,76.4),(54,71),(52,65),(50.6,63)],[(53,42),(60.6,42),(62.4,46),(62,54),(51.4,54),(51.4,46)],lambda x,y:H('240506') if (x-y//3)%5==0 or y==49 else H('9a142d' if x<56 else '7a172b' if x<59 else '571c55'),58,76)
    beside(gb,B,'skin2-glass-male-arm')
    print(row([show('skin2-bird-male-arm'),load('in/skin2-bird-male-arm.png'),load('in/skin2-glass-male-arm.png')],(44,34,114,94),'v1.png',3,11))
    ST='pixel art in the same style, the same pixel size, the same colours and the same light as the rest of the picture. On the right, beside the walking man, stands his near arm alone, one separate part, hanging relaxed straight down, seen exactly from the side, the elbow bent a little: '
    HD=' At its end a small finely drawn bare hand, narrower than the forearm, light natural skin, hanging relaxed: the back of the hand towards the viewer, the thumb lying in front, the four fingers slightly curled and parted by thin dark lines, a soft shade towards the back, a dark outline; not a fist, not a mitten. Crisp clean pixels, a dark outline all round. Only this one arm; no body, no shoulder feathers, no weapon, no background'
    T1=ST+'the upper arm in a close dark teal sleeve with one short emerald plate over it, its lower rim a thin even golden line; the elbow in dark leather; the forearm in a slim emerald bracer that narrows to the wrist, near-black at the back, a clear light along its middle, a thin even golden rim above, in front and at the wrist.'+HD
    T2=ST+'a close sleeve of stained glass: small ruby and violet panes in thin dark lead on the upper arm with one amber pane, a violet elbow, the forearm a slim bracer of long ruby and violet panes with one bright amber gold pane running down its middle, a thin bronze rim at the wrist, lit from inside.'+HD
    for t in (T1,T2): print(len(t))
    json.dump({f'skin2-{n}-male-arm':{'entry':{'tool':'inpaint','input':f'art/inputs/walks/skin2-{n}-male-arm.png','mask':f'art/inputs/walks/skin2-{n}-male-arm-mask.png','transparent':True,'prompt':t}} for n,t in (('bird',T1),('glass',T2))},open('orders/arm4.json','w'),ensure_ascii=False,indent=1)
    open('orders/arm4.txt','w').write('Art order: the near arms of the new Ptak z Wyraju and Żywy Witraż, the men, as parts of their own [skip ci]'+SIG)
