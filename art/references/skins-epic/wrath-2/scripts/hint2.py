# hint2.py: better hints for the head: bolts that taper from a three-pixel foot with a white core to a sharp tip, each with two small breaks; a golden eye under its lid; clean skin; a thin vein; a collar dark beneath
from hint import CL,H,seg
lum=lambda c:(3*c[0]+6*c[1]+c[2])/10
# centre of the foot, top row, where it breaks and to which side
BOLT=((62,14,-1),(66,9,1),(70,3,-1),(74,8,1),(77,13,1))
def crown(p,dx=0,dy=0,y0=24):
    for y in range(0,y0+4):
        for x in range(55,84):
            v=(x+dx,y+dy)
            if not(0<=v[0]<128 and 0<=v[1]<128): continue
            c=p[v]
            if c[3] and (y<y0-3 or c[0]>c[2]+22 and y<y0+3 and not (c[0]-c[1]>24)): p[v]=CL
    for x in range(61,79):
        for k,h in ((0,'fff0b0' if x%4==1 else 'f6d56a'),(1,'d9a53a'),(2,'8a6120')): p[x+dx,y0+k+dy]=H(h)
    for x in range(63,77):
        for y in (y0-3,y0-2,y0-1):
            if y>y0-3 or 65<x<75: p[x+dx,y+dy]=H('c9ccda' if y>y0-3 else '8d909f')
    for cx,top,s in BOLT:
        h=y0-top
        for y in range(top,y0):
            t=(y-top)/h; k=0 if t>.62 else s if t>.26 else (s*2 if cx in (62,77) else 0)
            if t>.62: row=((-1,'f0c04a'),(0,'fffdf0'),(1,'f0c04a'))
            elif t>.26: row=((0,'fffdf0'),(1 if s>0 else -1,'f6d56a'))
            else: row=((0,'fff3b8'),)
            for a,c in row: p[cx+k+a+dx,y+dy]=H(c)
SKIN=dict(l='e0a87f',m='c98d66',d='9a6246',k='4a2a1c')
def face(p,dx=0,dy=0):
    """Clean skin where gold ran over the brow and cheek, then the eye and one thin vein."""
    for y in range(27,40):
        for x in range(64,77):
            c=p[x+dx,y+dy]
            if c[3] and c[0]>190 and c[1]>150 and c[2]<150 and c[0]-c[2]>75 and c[0]-c[1]<60: p[x+dx,y+dy]=H(SKIN['l'])
    for (x,y),h in {(69,28):'6d4a38',(70,28):'5a4038',(71,28):'5a4038',(72,28):'5a4038',(73,28):'5a4038',(70,30):'2a1610',(71,30):'2a1610',(72,30):'2a1610',(73,30):'2a1610',(71,31):'ffffff',(72,31):'f0ac20',(73,31):'9a5a14',(70,31):'c98d66',(71,32):'c98d66',(72,32):'c98d66',(73,32):SKIN['l'],(70,29):'c98d66',(71,29):'c98d66',(72,29):'c98d66',(68,32):'f6d56a',(68,33):'fff0b0',(69,34):'f6d56a',(68,35):'fff0b0',(68,36):'f6d56a',(67,37):'f6d56a'}.items(): p[x+dx,y+dy]=H(h)
def collar(p,poly,dx=0,dy=0):
    for x,y in poly([(44+dx,35+dy),(60+dx,33+dy),(66+dx,38+dy),(72+dx,46+dy),(72+dx,50+dy),(44+dx,50+dy)])|poly([(73+dx,36+dy),(82+dx,40+dy),(82+dx,50+dy),(73+dx,48+dy)]):
        c=p[x,y]
        if c[3] and lum(c)>50 and not (c[0]>c[2]+15): t=(y-dy-36)/13; k=max(.36,1-.8*max(0,t-.12)); p[x,y]=(int(c[0]*k*.94),int(c[1]*k*.92),min(255,int(c[2]*k*1.1)),255)
