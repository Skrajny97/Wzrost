# arms_done.py: the near arms as they go into the walks: PixelLab's drawings, in the portrait's colours
from walklib import *
from dye_bird import near,TE,TG,TS,hue
from hand import SR
def pixels(f,dx=42):
    p=load(f).load(); return {(x-dx,y):p[x,y] for y in range(36,92) for x in range(89,114) if p[x,y][3]}
def skin(c,v): h,s,b=hue(c); return v[1]>=75 and (h<32 or h>345) and s>.2 and lum(c)>36
def tone(c): return ramp(SR,(lum(c)-22)/168)
def bird():
    S=pixels('arm-bird1.png'); out={}
    for v,c in S.items():
        h,s,b=hue(c); l=lum(c)
        if l<15: out[v]=K
        elif skin(c,v): out[v]=tone(c)
        elif 100<=h<=205 and s>.3: out[v]=near(TE,l*1.06)
        elif 24<=h<75 and s>.22 and l>45: out[v]=near(TG,l*1.03)
        elif l<34 and v[1]>=74: out[v]=H('2a1610')
        else: out[v]=c
    return Arm(out,(57.2,43.6),(56.4,61),(60.6,76))
def glass():
    S=pixels('arm-glass1.png'); out={}
    for v,c in S.items(): out[v]=tone(c) if skin(c,v) and v[1]>=77 and lum(c)>60 else c
    return Arm(out,(57.0,43.0),(56.4,61),(61.0,76.4))
if __name__=='__main__':
    from row import row
    I=[]
    for A in (bird(),glass()):
        for k in range(5): I.append(draw(move(A.turn(k,(58.6,44.4)),0,0)))
    print(row(I,(28,34,100,96),'v1.png',5,6))
