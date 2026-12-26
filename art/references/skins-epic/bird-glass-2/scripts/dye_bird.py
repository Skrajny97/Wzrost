# dye_bird.py: the new bird man in the portrait's own colours: feathers, emerald plates, gold and skin each on the portrait's own steps, by their lightness; shapes, outlines and the drawing itself stay
import colorsys
from lib import *
FE=('041a1a','072a33','0b342a','0b433c','0d4f48','175c4b','176b57','1a7b61','1c8c6c','20996a','2ba66b','4bb36c','74c178','82ca71','9fd982')
PL=('072a33','0b342a','0b433c','123a38','0d4f48','175c4b','176b57','1a7b61','1c8c6c','20996a','399c51','5ba252','6fb866','9cc07a','c4cb97','edf6b0')
EM=('082219','0b342a','0b433c','0d4f48','175c4b','176b57','1a7b61','1c8c6c','20996a','2ba66b')
GO=('150803','2b1804','563f1c','715327','936934','a08250','c9a462','e5be6f','edce79','f5e48b','fdf5b4')
SK=('3a1f16','6d4939','97653f','b47a5c','cb8e71','eab087','f0bd97')
def table(L): return sorted((lum(H(h)),H(h)) for h in L)
def near(T,l): return min(T,key=lambda t:abs(t[0]-l))[1]
TF,TP,TE,TG,TS=map(table,(FE,PL,EM,GO,SK))
def hue(c): h,s,v=colorsys.rgb_to_hsv(*[q/255 for q in c[:3]]); return h*360,s,v
def dye(im,cloak,plume,mantle,face,hands):
    """each argument a set of pixels; the rest is armour"""
    p=im.load(); o=im.copy(); q=o.load()
    for y in range(128):
        for x in range(128):
            c=p[x,y]; v=(x,y)
            if not c[3]: continue
            h,s,b=hue(c); l=lum(c)
            if b<.13: continue
            if v in face: continue                # the mask and its eye stay as they are drawn
            if v in hands and h<34 and s>.2 and l>34: q[v]=near(TS,l); continue
            if v in cloak:
                if 60<=h<=205 and s>.2 and not(c[2]>c[1]+6): q[v]=near(TF,l*(1.0 if l>60 else .95))
                continue
            if v in plume:
                if 75<=h<=205: q[v]=near(TP,l)
                elif 34<=h<75 and l>60: q[v]=near(TG,l)
                continue
            if v in mantle and (h<100 and l>120): q[v]=near(TG,l*.93); continue
            if 100<=h<=205 and s>.3: q[v]=near(TE,l*1.06)
            elif 28<=h<75 and s>.22: q[v]=near(TG,l*1.04)
            elif h<28 and s>.3 and l>40: q[v]=near(TG,l*1.02)
    return o
