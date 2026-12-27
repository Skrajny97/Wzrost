# limbs96.py: leg, forearm and closed hand of accepted riders in the colours of the two skins, at the game's size (96 x 104)
from lib import *
from sysdye import dye,snap,GR,STEPS
from nmlegs import TR,BO
R='../../../../src/client/art/riders/'
def cut(f,P):
    p=Image.open(R+f+'.png').convert('RGBA').load(); return {v:p[v] for v in poly(P) if v[0]<96 and v[1]<104 and p[v][3]}
skin=lambda c:c[0]>c[2]+22 and c[0]>c[1]+14 and lum(c)>44
SOFT={'ecfffe':'77f8df','a3fbf4':'77f8df','90f5e4':'77f8df','77f8df':'52d6ce','52d6ce':'40c0b7'}
def steel(S,up): return {v:(K if lum(c)<13 else H(SOFT.get(HX(dye(c,up)),HX(dye(c,up))))) for v,c in S.items()}
def glove(S):
    out={}
    for v,c in S.items(): l=lum(c); out[v]=K if l<26 else H('5d6f78' if l>182 else '4a5660' if l>150 else '374850' if l>115 else '273038' if l>75 else '1b252c')
    return out
LEG_M=[(43,62),(50,62),(57,64),(63,66),(63,76),(60,78),(60,87),(68,89),(68,94),(50,94),(50,88),(51,74),(43,74.6)]
def system_male():
    f='skin-bird-of-vyraj-male'; leg=steel({v:c for v,c in cut(f,LEG_M).items() if not (v[0]<46 and c[0]>c[2]+30)},1.35); a=cut(f,[(40.6,55),(53,55),(53,62),(41,62)]); h=cut(f,[(53,54.6),(61.4,54.6),(61.4,64.4),(53,64.4)]); return leg,steel(a,1.3),glove(h)
def system_female():
    f='skin-bird-of-vyraj-female'; leg=steel({v:c for v,c in cut(f,[(45,62),(52,62),(58,65),(63,67),(63,76),(60,78),(60,87),(67,89),(67,94),(51,94),(51,74),(45,74.6)]).items() if not (v[0]<47 and c[0]>c[2]+30)},1.2); a=cut(f,[(41,53),(52,53),(52,58.6),(41,58.6)]); h=cut(f,[(51.6,51.6),(59.4,51.6),(59.4,59),(52,59)]); return leg,steel({v:c for v,c in a.items() if not (c[0]>c[1]*1.7 and c[0]>60)},1.2),glove(h)
def cloth(S,violet=False):
    """trousers slate, boots charcoal, as in the walks"""
    out={}
    for v,c in S.items():
        l=lum(c)
        if l<9: out[v]=K
        elif v[1]<78 and (c[2]>c[0]+8): out[v]=ramp(TR,min(1,(l/(140 if violet else 50))**(.68 if violet else 1)))
        else: out[v]=ramp(BO,min(1,(l/(60 if violet else 92))**(.8 if violet else .9)))
    return out
def narrator_male():
    f='skin-wrath-of-heavens-male'; leg=cloth({v:c for v,c in cut(f,[(44,62),(52,62),(58,66),(60.4,69),(60.4,82),(60,87),(67,89),(67,94),(50,94),(50,86),(48.6,82),(48.6,75.6),(44,75.6)]).items() if not (c[2]>c[0]+24 and lum(c)>62) and not (min(c[:3])>110)}); return leg,None,cut('skin-bird-of-vyraj-male',[(53,54.6),(61.4,54.6),(61.4,64.4),(53,64.4)])
def narrator_female():
    f='skin-moth-female'; leg=cloth({v:c for v,c in cut(f,[(40,64),(50,64),(57,66),(61,69),(61,76.6),(60.6,80),(60,87),(66,89),(66,94),(50,94),(50,76.4),(40,76.4)]).items() if not (c[0]>c[2]+40 and lum(c)>70)},True); return leg,None,cut('skin-bird-of-vyraj-female',[(51.6,51.6),(59.4,51.6),(59.4,59),(52,59)])
if __name__=='__main__':
    from grid import grid
    I=[]
    for g in (system_male,system_female,narrator_male,narrator_female):
        im=Image.new('RGBA',(96,104),CL); p=im.load()
        for S in g():
            for v,c in (S or {}).items(): p[v]=c
        I.append(im)
    print(grid(I,(38,48,70,96),'a.png',14))
