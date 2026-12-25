# emblem4.py: one drawing of the golden skull in its ring for every frame of the moth's walk, leaning with the wing
import math,collections
from finish import hx
A,B=6.0,8.6                          # half the width and half the height of the ring
SK3={ # hand-drawn at three leans, from the drawing of the start frame; L light, # dark
 0:['.LLLLL.','LLLLLLL','LLLLLLL','L##L##L','L##L##L','.LL#LL.','.L#L#L.','..L.L..'],
 1:['...LLLL.','.LLLLLLL','LLLLLLLL','L##LLLLL','L##L##LL','.LL.##L.','.L#LLL..','..LL#L..','...L....'],
 2:['...LLL..','..LLLLL.','.L#LLLLL','L##LLLLL','LLLL##LL','.L#L##L.','L#LLLL..','.L#L....']}
def fit(p):
    """Centre and lean of the ring that the drawing has now."""
    G=[(x,y) for y in range(80,113) for x in range(9,46) if p[x,y][3] and p[x,y][0]>120 and p[x,y][0]>p[x,y][2]+34 and p[x,y][1]>95]
    best=None
    for deg in range(0,46,3):
        c,s=math.cos(math.radians(deg)),math.sin(math.radians(deg))
        for cx2 in range(36,86):
            for cy2 in range(172,210):
                cx,cy=cx2/2,cy2/2; e=0; n=0
                for x,y in G:
                    dx,dy=x+.5-cx,y+.5-cy; u,v=dx*c+dy*s,-dx*s+dy*c; r=math.hypot(u/(A-.5),v/(B-.5))
                    if r>.72: e+=min(abs(r-1),.5); n+=1
                if n<20: continue
                e=(e+(len(G)-n)*.12)/len(G)
                if best is None or e<best[0]: best=(e,cx,cy,deg)
    return best
def draw(p,cx,cy,deg,lean):
    c,s=math.cos(math.radians(deg)),math.sin(math.radians(deg)); inside=set(); near=set()
    for y in range(76,118):
        for x in range(4,52):
            dx,dy=x+.5-cx,y+.5-cy; u,v=dx*c+dy*s,-dx*s+dy*c; r=math.hypot(u/A,v/B)
            if r<=1: inside.add((x,y))
            elif math.hypot(u/(A+2.2),v/(B+2.2))<=1: near.add((x,y))
    for x,y in near:                  # what is left of the old ring outside the new one
        q=p[x,y]
        if q[3] and q[0]>q[2]+6 and q[0]>70: p[x,y]=hx('342a52')
    for x,y in inside:
        if not p[x,y][3]: continue
        rim=any((x+a,y+b) not in inside for a,b in ((1,0),(-1,0),(0,1),(0,-1))); t=(y+.5-cy)/B
        p[x,y]=hx('efc975' if t<-.42 else 'd3af6b' if t<.42 else 'b08a48') if rim else hx('3a2f5c' if (x*3+y)%5 else '342a52')
    rows=SK3[lean]; w,h=len(rows[0]),len(rows); ox,oy=round(cx-w/2),round(cy-h/2)
    for j,row in enumerate(rows):
        for i,ch in enumerate(row):
            if ch!='.' and p[ox+i,oy+j][3]: p[ox+i,oy+j]=hx('2a1226' if ch=='#' else 'fff3b0' if j<2 and i<w-3 else 'fde987' if j<5 else 'e9c35b')
