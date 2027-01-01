# coat.py: the burning coat, PixelLab's last masked drawing (coat-2.png): the white cloth with its glowing claws, and the black fire behind and under it as a layer of its own; the reds on the steps of the portrait
from lib import *
import flames
D2=dic('coat-2.png')
RED=[(0,'050102'),(24,'050102'),(33,'0a0304'),(37,'2b0c11'),(45,'4f141c'),(52,'6a1a25'),(56,'7f1e2a'),(61,'98232f'),(66,'a82636'),(76,'b92b3a'),(90,'c8303f'),(122,'d97d84'),(165,'e9b2b4'),(205,'f2dcdb'),(240,'f6eeec')]      # black fire, as on the portrait: black between its rims, a bright crimson one to the wind, a dark one in the lee
red=lambda c:c[0]>c[1]+12 and c[0]>c[2]+6
bone=lambda c:max(c[:3])-min(c[:3])<34 and lum(c)>78
def dye(c): return H(min(RED,key=lambda q:abs(q[0]-lum(c)))[1]) if red(c) else c
def split():
    F0=flames.fire(); cloth={}; fire={}
    for v,c in D2.items():
        pale=lum(c)>100
        if pale or bone(c) or v not in F0: cloth[v]=dye(c)
        else: fire[v]=dye(c)
    for g in comps(cloth,N4)[1:]:                   # a pale point in the fire is not cloth
        if len(g)<8:
            for v in g: fire[v]=cloth.pop(v)
    for v in ((60,107),(59,107),(60,106),(59,106)): fire.pop(v,None); F0.pop(v,None)
    for v in F0:                                    # the fire goes on under the cloth, so that no gap opens when it sways
        fire.setdefault(v,H('050102'))
    return cloth,fire
CLOTH,FIRE=split()
def cloth(): return dict(CLOTH)
def fire(): return dict(FIRE)
