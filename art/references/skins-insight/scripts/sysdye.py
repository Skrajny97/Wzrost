# sysdye.py: Ptak's emerald and gold into the System's graphite and turquoise light, step by step of the accepted portrait
import colorsys
from lib import *
GR=[(0,'010506'),(.10,'050608'),(.20,'101e25'),(.32,'202931'),(.44,'273038'),(.56,'2f3942'),(.66,'374850'),(.76,'4a5660'),(.86,'5d6f78'),(.94,'7f8a92'),(1,'879fa6')]
TQ=[(0,'11363a'),(.2,'225659'),(.35,'2e6f70'),(.5,'2ea9a5'),(.65,'40c0b7'),(.78,'52d6ce'),(.9,'77f8df'),(1,'ecfffe')]
STEPS=[H(c) for _,c in GR]; TSTEPS=[H(c) for _,c in TQ]+[H(x) for x in ('338281','37948f','90f5e4','a3fbf4')]
def snap(c,S): return min(S,key=lambda s:sum((s[i]-c[i])**2 for i in range(3)))
def hue(c): h,l,s=colorsys.rgb_to_hls(*[v/255 for v in c[:3]]); return h*360,s,l
gold=lambda c:c[0]>c[2]+34 and c[0]>c[1]+4 and 18<hue(c)[0]<62 and hue(c)[1]>.28 and lum(c)>44
skin=lambda c:c[0]>c[2]+26 and c[0]>c[1]+16 and hue(c)[0]<24 and lum(c)>50
def dye(c,up=1.25):
    if lum(c)<13: return c
    if skin(c): return c
    if gold(c): return snap(ramp(TQ,lum(c)/215),TSTEPS)
    return snap(ramp(GR,min(1,lum(c)/150*up)),STEPS)
