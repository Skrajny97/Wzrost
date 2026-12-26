# smparts.py: the System's man taken apart: every part one drawing (PixelLab, sm-b1), what lies under arm and shoulder from the accepted trunk of Ptak in his graphite; in the coordinates of the start drawing
import os
from sysdye import *
b=load('sm-b1.png').load(); r_=load('sm-bare.png').load()
light=lambda c:c[1]>c[0]+34 and lum(c)>62
HEADF='sm-head.png' if os.path.exists('sm-head.png') else 'in/skin2-system-male-head.png'
def cut(P,p=b,no=()): return {v:p[v] for v in (poly(P) if not isinstance(P,set) else P) if p[v][3] and v not in no}
CRUMB={(30,31),(31,31),(31,32),(32,32)}|{(x,y) for x in range(20,29) for y in range(47,57) if x<28 and y<53 or x<25}
def wing():
    W=cut([(20,13),(57,13),(60,13),(60,31),(58,36),(56,40),(54,48),(51,52),(49.4,58),(47,62),(44,66),(43.6,71),(38,80),(34,87),(26,87),(26,58),(20,58)])
    W={v:c for v,c in W.items() if v not in CRUMB and (light(c) or v[0]>=50 and v[1]<50 and c[1]>c[0]+20 or v[0]>=52 and v[1]<38)}
    for y in range(36,52):                        # its root goes on under the shoulder
        X=[x for x,yy in W if yy==y]
        for x in range(max(X)+1,60): W[x,y]=H('2e6f70' if y<44 else '225659')
    return W
def cape():
    S=cut([(49,62),(52,60),(56,64),(56,84),(60,88),(64,90),(66,96),(60,101),(52,105),(46,108),(38,108),(34,116),(20,116),(20,97),(30,90),(44,72)])
    S={v:c for v,c in S.items() if not light(c) or v[1]>=88}
    S={v:c for v,c in S.items() if not (v[0]>=50 and v[1]>103) and not (v[0]>=58 and v[1]>98)}
    for v in poly([(50,46),(62,46),(66,70),(67,97),(60,99.6),(52,99),(50,90),(50,66)]): S.setdefault(v,H('0d1f26'))
    for y in range(64,99):                        # one soft fold where the body hid it
        x=round(60-(y-64)*.16)
        for i,c in enumerate(('11272f','1b323a','11272f')): S[x+i,y]=H(c)
    HEM={46:104,47:105,48:103,49:102,50:103,51:105,52:106,53:104,54:102,55:103,56:104,57:102,58:100,59:101,60:103,61:102,62:99,63:98,64:100,65:98,66:96}      # torn there too
    for x,low in HEM.items():
        for y in range(90,112):
            if y>low: S.pop((x,y),None)
            elif (x,y) not in S or lum(S[x,y])<10: S[x,y]=H('0d1f26')
        S[x,low]=K
    return S
def trunk():
    T={}; back={y:56 if y<52 else 57 for y in range(40,70)}
    for y in range(38,70):
        for x in range(back.get(y,57),80):
            vis=b[x,y][3] and (x>=70 if y<50 else x>=62 if y<58 else x>=61 if y<64 else x>=60)
            c=b[x,y] if vis else r_[x,y] if y>=50 else H('121a20')
            if c[3] and not (x>78 and y>55): T[x,y]=c
    for y in range(40,70): T[back[y],y]=K
    return {v:c for v,c in T.items() if not (v[0]>76 and v[1]>=56 and lum(c)<6 and b[v][3]==0)}
def hip():
    S=cut([(56,69),(72.4,69),(72.4,76),(70.6,81),(68,85.4),(64,88.4),(57,88.4),(55.6,86)]); out={}
    P=poly([(56,69),(72,69),(72,76),(70,81),(67,86),(63,88.6),(57,88.4),(55.4,85),(55,76)])
    for x,y in P:
        c=b[x,y]; arm=x<=63 and y<=83
        if arm or not c[3]:
            t=(x-55)/9; c=H('1b252c' if t<.35 else '202931' if t<.7 else '273038')
            if y>=86: c=H('2ea9a5' if x>57 else '225659')
        out[x,y]=c
    for x in range(56,60): out[x,87]=H('40c0b7')
    out[55,85]=out[56,86]=H('2ea9a5')
    for y in range(69,85): out[55 if y>74 else 56,y]=K
    return out
def farhip():
    """the far plate: the near one once more, eight pixels on and in the shade"""
    return {(x+8,y-1):(c if lum(c)<9 else (int(c[0]*.6),int(c[1]*.6+3),int(c[2]*.6+4),255)) for (x,y),c in hip().items() if x+8>=70 and x+8<=79}
import json
def steelhand(dx,dy,s=1.0):
    """a closed gauntlet: the hand of an accepted walk in shades of steel, so that it stays whole when the arm turns"""
    A=json.load(open('bird-her-hand.json')); out={}
    for x,y,h in A:
        c=H(h)
        if y<73 or x>53: continue
        l=lum(c); out[x+dx,y+dy]=K if l<20 else H('5d6f78' if l>185 else '4a5660' if l>160 else '374850' if l>130 else '273038' if l>95 else '1b252c')
    return out
def arm():
    S=cut([(49.4,57),(51,53),(52,49),(62,49),(61.6,58),(60,63),(60,75),(64,76),(64,83),(55,83),(54.6,76),(52,73),(51.4,64),(49.6,62)])
    S={v:c for v,c in S.items() if not (light(c) and v[0]<=53 and v[1]<57 and v!=(53,51)) and not (v[0]<=51 and v[1]>=63) and not (v[0]<=52 and v[1]>=68) and not (v[0]<=53 and v[1]>=72) and not (v[0]<=54 and v[1]>=74)}
    S={v:c for v,c in S.items() if v[1]<=75 and not (v[1]>=74 and v[0]>60)}; S.update(steelhand(8,2)); S.update({(55,74):H('40c0b7'),(56,74):H('77f8df'),(57,74):H('77f8df'),(58,74):H('52d6ce'),(59,74):H('2ea9a5')})
    for y in range(38,52):                        # the upper arm goes on under the shoulder plate
        for x,c in zip(range(53,62),('050506','1b252c','273038','2f3942','374850','2f3942','273038','1b252c','050506')): S.setdefault((x,y),H(c))
    return S
def shoulder():
    S=cut([(56,40),(57.4,38.4),(57.4,35),(63,34.6),(67,37),(70,40),(70,50),(60.4,51),(58,49.6),(54.6,49),(54,45)])
    return {v:c for v,c in S.items() if not (v[0]<=56 and v[1]<41)}
def collar(): return cut([(69,38),(80,38.6),(80,44.6),(69.6,44.6)])
def head(f=None):
    q=load(f or HEADF).load(); P=poly([(59.6,13),(83,13),(83,39.6),(70,40),(67,37),(62,35),(59.6,33)]); return {v:q[v] for v in P if q[v][3]}
def parts(f=None): return dict(wing=wing(),cape=cape(),trunk=trunk(),hip=hip(),farhip=farhip(),arm=arm(),shoulder=shoulder(),collar=collar(),head=head(f))
if __name__=='__main__':
    from row import row
    L=parts(); I=[]
    for n,S_ in L.items():
        im=Image.new('RGBA',(128,128),CL); p=im.load()
        for v,c in S_.items(): p[v]=c
        I.append(im); print(n,len(S_),end='; ')
    print(row(I,(18,11,84,118),'b.png',5,5))
