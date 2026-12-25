# cloaks.py: the cloaks of the two men, each ONE drawing (from the accepted start frame) that swings evenly behind the body: nearest when the legs pass, furthest when they are apart, equal steps between
import math,sys
from PIL import Image
from bodies import rgb,HX,lum,sat,poly,N4,N8,CL,parts,W
AWAY=[1,.5,0,.5]*2                              # how far back it hangs in the eight frames
def lay(dst,src,k,reach,top,length,power=1.15,dy=0,sink=.075):
    """A drawing hung at `top` that swings back like a pendulum: every row slides back by the same smooth curve and the lower end rises a little, as it does on a circle."""
    c=1-sink*AWAY[k]**1.5; rows={}
    for (x,y),col in src.items(): rows.setdefault(y,[]).append((x,col))
    lo,hi=min(rows),max(rows)
    for Y in range(lo,hi+1):
        y=round(top+(Y-top)/c)
        if y not in rows or Y>top+(hi-top)*c+.01: continue
        t=max(0,(Y-top)/length)
        for x,col in rows[y]:
            X=x-round(reach*AWAY[k]*t**power)
            if 0<=X<128 and 0<=Y+dy<128: dst[X,Y+dy]=col
    return dst
def edge(px,col):
    """The dark line round the cloak."""
    out=dict(px)
    for (x,y),c in px.items():
        for a,b in N4:
            v=(x+a,y+b)
            if v not in px: out.setdefault(v,rgb(col))
    return out
def bird_parts():
    p=Image.open('cloak-bird-raw.png').load(); plume={}
    for v in poly([(24,47.4),(51,47.4),(52,60),(51.4,84),(50.4,100),(48,110),(44,119),(28,119)]):
        c=p[v]
        if c[3] and lum(c)>22 and not (v[0]>=50 and HX(c) in ('0a2f33','092627','0b342a')): plume[v]=c
    # the violet blot of the second plume is not part of the first one
    for v in [v for v in plume if v[0]>=50 and v[1]>92]: plume.pop(v)
    return plume
PLUME=bird_parts()
def lining(shape,cols,step=5):
    """The inner side of the cloak: a dark field with a few long folds."""
    out={}
    for x,y in poly(shape):
        f=(x*1.0-(y-46)*.18)%step; out[x,y]=rgb(cols[1] if f<1.1 and y>58 else cols[2] if f>step-.9 and y>74 else cols[0])
    return out
BLINE=lining([(50.4,43.4),(57,43.4),(62,56),(66,70),(67,86),(63.4,95),(57,101),(51,106.4),(46.4,101),(46.6,80),(47,60),(48,50)],('0a2f33','0f4a42','092627'))
EYE=[(1.32,'c8c479'),(1.0,'726ebc'),(.74,'6869c9'),(.5,'2f287a')]
def eye(px,cx,cy,ang,A=3.7,B=4.7):
    ca,sa=math.cos(ang),math.sin(ang)
    for y in range(int(cy-9),int(cy+10)):
        for x in range(int(cx-9),int(cx+10)):
            if (x,y) not in px: continue
            dx,dy=x+.5-cx,y+.5-cy; u=dx*ca-dy*sa; w=dx*sa+dy*ca; r=math.hypot(u/A,w/B); t=next((h for q,h in reversed(EYE) if r<=q),None)
            if t: px[x,y]=rgb(t)
            elif r<1.75 and (px[x,y][2]>px[x,y][1]+4 or HX(px[x,y]) in ('c8c479','d0b67a','acae6a','c8b7a3','706ba4','726ebc','a8c78f')): px[x,y]=rgb('68ba65')
def bird(k,dy=0,reach=17):
    """(plume in front of the far leg, lining behind everything)"""
    back=lay({},BLINE,k,reach*.6,46,60,1.1,dy); front=lay({},PLUME,k,reach,46,70,1.15,dy); c=1-.075*AWAY[k]**1.5; ey=46+(105.6-46)*c; t=(ey-46)/70; cx=39.5-reach*AWAY[k]*t**1.15; eye(front,cx,ey+dy,math.atan2(cx-48.5,ey-46))
    return edge(front,'020c06'),edge(back,'020c06')
def glass_parts():
    p=Image.open('cloak-glass-raw.png').load(); S={}
    for v in poly([(20,40),(50,40),(51,60),(51.4,82),(48,95),(46,103),(46,118),(20,118)]):
        c=p[v]
        if c[3]: S[v]=c
    return S
SHARDS=glass_parts()
GLINE=lining([(50.4,40.6),(57,41),(61,60),(62,84),(60,100),(54,107),(47,109),(44,104),(46,80)],('1a2863','0a0f3a','192559'),4.4)
def glass(k,dy=0,reach=11):
    back=lay({},GLINE,k,reach*.6,42,64,1.1,dy); front=lay({},SHARDS,k,reach,42,72,1.15,dy); f=dict(front)
    for (x,y),c in list(front.items()):
        for a,b in N4:
            v=(x+a,y+b)
            if v not in front and lum(c)>24: f.setdefault(v,rgb('050112'))
    return f,edge(back,'07000c')
if __name__=='__main__':
    z=5; w,h=70,84; O=Image.new('RGB',(8*(w*z+4),2*(h*z+4)),(90,90,90))
    for j,f in enumerate((bird,glass)):
        for k in range(8):
            im=Image.new('RGBA',(128,128),(26,33,20,255)); q=im.load()
            F,B=f(k)
            for v,c in {**B,**F}.items(): q[v]=c
            O.paste(im.convert('RGB').crop((8,40,8+w,40+h)).resize((w*z,h*z),0),(k*(w*z+4),j*(h*z+4)))
    O=O.crop((0,0,4*(w*z+4),O.height)); O.save('v2.png'); print(O.size)
