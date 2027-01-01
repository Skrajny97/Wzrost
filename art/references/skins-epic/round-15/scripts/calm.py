# calm.py: no chequered single points on beads, rope, rope ends and bandage: a bone pixel that stands alone against all its bone neighbours takes their middle shade; rows of light and grey stay
N4=((1,0),(-1,0),(0,1),(0,-1))
lum=lambda c:.3*c[0]+.59*c[1]+.11*c[2]; red=lambda c:c[0]-max(c[1],c[2])
rect=lambda a,b,c,d:{(x,y) for y in range(b,d+1) for x in range(a,c+1)}
bone=lambda c:c[3] and lum(c)>58 and red(c)<26
def calm(p,R,far=26,rounds=2):
    n=0
    for _ in range(rounds):
        W={}
        for x,y in R:
            c=p[x,y]
            if not bone(c): continue
            N=[p[x+a,y+b] for a,b in N4 if bone(p[x+a,y+b])]
            if len(N)>=2 and all(abs(lum(u)-lum(c))>far for u in N): W[x,y]=sorted(N,key=lum)[len(N)//2]
        for v,c in W.items(): p[v]=c; n+=1
        if not W: break
    return n
