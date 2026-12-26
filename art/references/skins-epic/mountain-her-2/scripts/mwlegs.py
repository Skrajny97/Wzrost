# mwlegs.py: the mountain woman's near leg in the eight frames: olive trousers, steel knee plate, cream fur cuff, slim greave, brown boot, one dark line round it
import glob
from nearleg import *
from birdlegs import trim,outline,comps
from dye_bird import hue
def seeds(): return sorted({f.split('-')[-2] for f in glob.glob('drafts/skin2-mountain-female-legs-2026*-1.png')})
PICK=('354500883','505305254','505305254','505305254','354500883','354500883','354500883','505305254')      # the best of four walks for every frame, chosen by eye
def clean(L):
    out={}
    for v,c in L.items():
        h,s,b=hue(c); l=lum(c); edge=any((v[0]+a,v[1]+b_) not in L for a,b_ in N4)
        if l<15: out[v]=K; continue
        if (h>285 or h<8) and s>.25:              # pink crumbs of the rest of the figure
            if edge: continue
            out[v]=K if l<40 else H('2b3a28' if v[1]<98 else '3b2a1e'); continue
        out[v]=c
    return out
def one(k,seed): return clean(cut(frames('skin2-mountain-female-legs',seed)[k],pinkish))
OT=('1c281b','2b3a28','2b3a28','34452e','34452e','3d5236','4b5c40','4b5c40','5d694b','697553','5d694b','43543a')
def limb(L,P0,P1,w0,w1,upto):
    """the thigh where the hand lay before it: round along the bone from hip to knee, darker behind"""
    dx,dy=P1[0]-P0[0],P1[1]-P0[1]; n=math.hypot(dx,dy); nx,ny=dy/n,-dx/n; S={}
    for y in range(60,100):
        for x in range(40,96):
            q=(x+.5-P0[0],y+.5-P0[1]); t=(q[0]*dx+q[1]*dy)/n/n; d=q[0]*nx+q[1]*ny; w=w0+(w1-w0)*max(0,min(1,t))
            if -.12<=t<=1.02 and abs(d)<=w: S[x,y]=H(OT[max(0,min(11,int((d/w+1)/2*12)))])
    out={v:c for v,c in L.items() if v[1]>upto}
    for v,c in S.items():
        if v[1]<=upto or v not in out and (v[0]-1,v[1]) in out and (v[0]+1,v[1]) in out: out[v]=c
    return out
def legsm(raw=False):
    out=[]
    for k in range(8):
        L=one(k,PICK[k])
        for v in [v for v,c in L.items() if any((v[0]+a,v[1]+b) not in L for a,b in N4) and lum(c)>=15 and (c[1]>c[0]+4 and v[1]>97 or c[0]>c[1]+22 and v[1]<97)]: L.pop(v)      # greenish or pinkish dust on the very edge
        if k==6: L=limb(L,(60.6,67),(73.0,88.0),6.3,4.9,85)
        L=outline(trim(L)); 
        for v in [v for v in L if v[1]<=69 and lum(L[v])<15 and (v[0],v[1]+1) in L and lum(L[v[0],v[1]+1])>=15]: L[v]=L[v[0],v[1]+1]
        for v,c in list(L.items()):
            if 15<=lum(c)<44 and (c[0]<14 or c[2]>c[1]+2 and c[0]<c[2]-16 and v[1]<98): L[v]=K                       # dark teal crumbs belong to the line
            cream=lambda q:q in L and lum(L[q])>120 and L[q][0]>L[q][2]+6
            if cream(v) and not cream((v[0],v[1]-1)) and any(q in L and L[q][2]>L[q][0]+12 and lum(L[q])>60 for q in ((v[0],v[1]+1),(v[0]-1,v[1]+1),(v[0]+1,v[1]+1),(v[0],v[1]+2))): L[v]=H('f2fbfc')      # the rim of the knee plate is steel, not fur
        cream=lambda q:q in L and lum(L[q])>105 and L[q][0]>L[q][2]+8 and L[q][0]>=L[q][1]-6; left={v for v in L if cream(v)}      # the fur in the tones of his cuffs; crumbs of it on the knee are steel
        while left:
            g=[left.pop()]
            for x,y in g:
                for a,b in N8:
                    u=(x+a,y+b)
                    if u in left: left.remove(u); g.append(u)
            for v in g: L[v]=H('dcebf1') if len(g)<14 else ramp([(0,'88826d'),(.35,'aba18a'),(.62,'c3b9a1'),(.82,'d5cfb8'),(1,'e6e1d0')],max(0,min(1,(lum(L[v])-118)/112)))
        out.append({v:c for v,c in L.items() if v[1]<=122})
    return out
if __name__=='__main__':
    from row import row
    G=legsm()
    for k,l in enumerate(G): ys=max(y for x,y in l if y>100); X=[x for x,y in l if y>=ys-1]; print(k,ys,min(X),max(X),end=' | ')
    print(row([draw(g) for g in G],(26,62,96,126),'v1.png',4,9))
