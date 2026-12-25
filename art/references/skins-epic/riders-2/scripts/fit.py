# fit.py <rider> …: a draft at the game's size: the body scaled about the saddle by whole rows and columns with the game's own tool, the head (hair, beard, braid) exactly as PixelLab drew it, set on the scaled neck
import json,sys
from collections import deque
from PIL import Image
import bakefn as B
N8=[(a,b) for a in (-1,0,1) for b in (-1,0,1) if a or b]; N4=((1,0),(-1,0),(0,1),(0,-1)); CL=(0,0,0,0); lum=lambda c:.3*c[0]+.59*c[1]+.11*c[2]; H=lambda h:(*(int(h[i:i+2],16) for i in (0,2,4)),255)
OX,OY,SIZE,SX,SY=40,30,160,0,0
def rows(t): return {int(r.split(':')[0]):[tuple(map(int,q.split('-'))) for q in r.split(':')[1].split(',')] for r in t.split()}
HEAD={
 'd-male-3':rows('13:32-39 14:31-41 15:30-42 16:30-43 17:29-43 18:28-43 19:27-43 20:26-43 21:26-43 22:26-43 23:26-43 24:29-43 25:30-43 26:31-43 27:32-43 28:33-43 29:34-44 30:35-44 31:36-45 32:36-45 33:37-45 34:37-45 35:37-45 36:38-45 37:39-45 38:41-44 39:41-44 40:41-43'),
 'd-male-1':rows('13:33-41 14:32-43 15:31-44 16:30-45 17:30-45 18:30-45 19:30-45 20:29-45 21:29-45 22:29-45 23:30-45 24:30-45 25:31-45 26:33-45 27:33-45 28:34-45 29:36-45 30:37-46 31:38-46 32:38-47 33:39-47 34:39-47 35:40-47 36:40-47 37:42-47 38:43-47 39:44-46 40:45-46 41:45-45'),
 'd-female-3':rows('14:37-42 15:35-44 16:34-45 17:33-46 18:33-46 19:33-47 20:33-47 21:33-47 22:33-47 23:33-47 24:34-46 25:35-46 26:36-45 27:37-45 28:38-45 29:39-44 30:40-43 31:40-43 32:40-45 33:40-45 34:41-45 35:41-45 36:42-46 37:42-47 38:43-47 39:43-47 40:43-47 41:44-47 42:44-46 43:44-46 44:44-46'),
 'd-female-1':rows('16:37-42 17:35-44 18:34-45 19:33-46 20:33-46 21:33-47 22:33-47 23:33-47 24:33-47 25:33-47 26:33-46 27:34-46 28:35-45 29:35-45 30:36-45 31:37-44 32:38-42 33:39-43 34:40-44 35:40-45 36:41-45 37:42-46 38:42-46 39:43-46 40:43-47 41:44-47 42:45-47 43:45-47 44:45-46 45:45-46'),
}
# draft: seat on the draft, scale of the body, neck on the draft, how far the head moves on it, first draft row of the forearm that stays in front of beard and braid
FIT={'d-male-3':dict(seat=(44,64),s=.83,neck=(35,30),nudge=(0,1),front=43),'d-male-1':dict(seat=(43,64),s=.82,neck=(37,30),nudge=(0,1),front=44),'d-female-3':dict(seat=(39,65),s=.83,neck=(39,30),nudge=(0,0),front=43),'d-female-1':dict(seat=(39,66),s=.85,neck=(37,31),nudge=(0,0),front=44)}
from heads import poly as poly128
POLY={
 'h-male-3':[(15,16),(30,15),(30.9,0),(49,0),(49,20),(50,27),(48,33),(44,34),(40,33),(38,31),(35.6,29.4),(34,28),(27,28),(24,26),(15,25)],
 'h-male-1':[(16,29),(26,28),(29,25),(28.9,15),(29.9,10),(47,4),(49,4),(49,21),(48.2,25),(48.2,30),(49,33),(47,36),(46.6,40),(41,41),(37,40),(34,37.6),(32.6,35),(26,35),(20,34),(16,33)],
 'h-male-4':[(29.9,0),(50.2,0),(50.2,13),(49,17),(48.6,24),(50,27),(48,33),(40,33.4),(37.6,31),(35,29),(32,28),(30,24),(30,17)],
 'h-female-1':[(25,33),(28,27),(29.9,12),(47,6),(48.4,6),(48.4,22),(47.2,26),(47,31),(47,36),(45.6,41),(40,41),(40.2,47),(38,46),(35,41),(32,37),(29,36.4),(25,36)],
 'h-female-4':[(26.6,31),(29,26),(29.9,13),(30,12.6),(44,6.6),(46.2,6.6),(46.2,27),(45.4,30),(45.4,34),(44,37.6),(41,38),(38.4,36),(36,34),(33,33),(29,31.4)],
}
FIT.update({'h-male-3':dict(seat=(39,66),s=.77,neck=(44,35),nudge=(0,0),front=48),'h-male-1':dict(seat=(38,70),s=.80,neck=(43,41),nudge=(0,0),front=53),'h-male-4':dict(seat=(39,66),s=.77,neck=(43,34),nudge=(0,0),front=48),
 'h-female-1':dict(seat=(43,70),s=.80,neck=(43,41),nudge=(0,0),front=53),'h-female-4':dict(seat=(42,67),s=.86,neck=(42,38),nudge=(0,0),front=50)})
for n,P in POLY.items(): HEAD[n]={}
def scaled(im,seat,s):
    """The game's scaling, saddle at (72, 97) of a 160 x 160 canvas."""
    c=Image.new('RGBA',(SIZE,SIZE),CL); c.paste(im,(72-seat[0],97-seat[1])); g=B.grid(c); w=[[1.0]*SIZE for _ in range(SIZE)]; g1,gy=B.scale_lines(g,97,s,w); t,gx=B.scale_lines(B.transpose(g1),72,s,w); out=Image.new('RGBA',(SIZE,SIZE)); out.putdata([p for r in B.transpose(t) for p in r]); return out,gx,gy
def fit(n):
    F=FIT[n]; im=Image.open(n+'.png').convert('RGBA'); p=im.load(); head={(x,y):p[x,y] for x,y in poly128(POLY[n]) if x<im.width and y<im.height and p[x,y][3]} if n in POLY else {(x,y):p[x,y] for y,R in HEAD[n].items() for a,b in R for x in range(a,b+1) if p[x,y][3]}; body=im.copy(); q=body.load()
    for v in head: q[v]=CL
    seen={v:0 for v in ((x,y) for y in range(im.height) for x in range(im.width)) if q[v][3]}; Q=deque(seen)          # under the head the body goes on for a few pixels
    while Q:
        u=Q.popleft()
        if seen[u]>=4: continue
        for a,b in N4:
            v=(u[0]+a,u[1]+b)
            if v in head and v not in seen: seen[v]=seen[u]+1; q[v]=q[u]; Q.append(v)
    o,gx,gy=scaled(body,F['seat'],F['s']); t=o.load(); sx,sy=F['seat']; k=lambda v:(gx.index(min(gx,key=lambda g:abs((g if g is not None else 999)-(v[0]-sx+72)))),gy.index(min(gy,key=lambda g:abs((g if g is not None else 999)-(v[1]-sy+97)))))
    ax,ay=k(F['neck']); dx,dy=ax-F['neck'][0]+F['nudge'][0],ay-F['neck'][1]+F['nudge'][1]; fy=k((0,F['front']))[1]; arm={(x,y):t[x,y] for y in range(fy,SIZE) for x in range(SIZE) if t[x,y][3]}
    for (x,y),c in head.items(): t[x+dx,y+dy]=c
    for v,c in arm.items(): t[v]=c
    out=o.crop((30,30,126,134)); eye=None
    return out
if __name__=='__main__':
    N=sys.argv[1:]; z=8; bg=(40,48,34,255); W=Image.new('RGB',(len(N)*(96*z+6),104*z),(90,90,90))
    for i,n in enumerate(N):
        o=fit(n); o.save(f'f-{n}.png'); b=o.getchannel('A').getbbox(); print(n,'box',b,'sole row',b[3]-1); g=Image.new('RGBA',o.size,bg); g.alpha_composite(o); W.paste(g.convert('RGB').resize((96*z,104*z),0),(i*(96*z+6),0))
    W.save('v1.png'); print(W.size)
