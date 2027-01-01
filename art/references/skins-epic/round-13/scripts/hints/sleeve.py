# sleeve.py <folder>: the far arm of the god of death alone, beside him, swung forward: the one very wide black sleeve with its white edge, out of it the bandaged forearm and the fist; a hint for a masked drawing
import os,sys; sys.path[:0]=[os.path.join(os.path.dirname(os.path.abspath(__file__)),d) for d in ('..','.')]
from lib import *
C2=dic('c-2.png'); DX=34                           # how far to the right of its true place it is drawn
def build():
    C={v:c for v,c in C2.items() if v[0]<91}; A={}
    S,E,W,F=(64,45),(71.6,61),(84.4,72.4),(87.6,76)
    # forearm with the bandage, seen out of the sleeve, and the fist
    for i in range(0,60):
        t=i/59; x,y=E[0]+(W[0]-E[0])*t,E[1]+(W[1]-E[1])*t; r=4.1-.8*t
        for X in range(int(x-6),int(x+7)):
            for Y in range(int(y-6),int(y+7)):
                if math.hypot(X+.5-x,Y+.5-y)<=r: 
                    q=((X+.5-E[0])*(W[0]-E[0])+(Y+.5-E[1])*(W[1]-E[1]))/math.hypot(W[0]-E[0],W[1]-E[1]); A[X,Y]=H('e5e2db' if int(q)%3 else '8f8b81')
    G=("..kkkkk.",".kbcddck","kbcddddk","kcdddddk","kcddbdbk","kbdcbdbk",".kbabab.","..kkkk..")
    P=dict(k='1d0f0f',a='66433c',b='96655b',c='b67a69',d='d0937d')
    for j,r in enumerate(G):
        for i,c in enumerate(r):
            if c!='.': A[83+i,72+j]=H(P[c])
    for v in list(A):
        for a,b in N4: A.setdefault((v[0]+a,v[1]+b),K)
    # the sleeve: a bell that hangs from the arm
    B=[(60.6,42),(66,41),(71,45.4),(76,53),(80.6,62),(78.6,70),(75.6,77),(73.4,85),(70.6,84),(66,75),(63,66),(60.6,54)]; V=poly(B)
    for x,y in V:
        u=(x-62)-(y-42)*.34; f=(u+ (y-42)*.10)%6.2
        A[x,y]=H('1b1a1c' if f<2.2 else '212123' if f<4.4 else '121215') if not (u>7.5) else H('2c2c30')
    for x,y in V:
        if any((x+a,y+b) not in V for a,b in N4): A[x,y]=K
    L=[(80.6,62),(78.6,70),(75.8,77),(73.6,84.6)]     # the white edge of the wide opening, the dark inside before it
    def atx(y):
        for (x0,y0),(x1,y1) in zip(L,L[1:]):
            if y0<=y<=y1: return x0+(x1-x0)*(y-y0)/(y1-y0)
        return L[0][0] if y<L[0][1] else L[-1][0]
    arm={v:c for v,c in A.items() if v not in V}
    for y in range(62,85):
        x=round(atx(y)); A[x-1,y]=H('dad7cf'); A[x,y]=H('f0ebe5')
        for q in range(x+1,x+1+max(0,round(2.6*math.sin((y-62)/23*math.pi)))):
            if (q,y) not in arm: A[q,y]=H('0e0705')
        q=x+1
        while (q,y) in A and A[q,y]==H('0e0705'): q+=1
        if (q,y) not in A: A[q,y]=K
    for x in (72,73,74): A[x,85]=K
    O=move(A,DX,0)
    M={(x+a,y+b) for x,y in O for a in (-1,0,1) for b in (-1,0,1) if 0<=x+a<128}
    C.update({v:c for v,c in O.items() if 0<=v[0]<128}); return C,M,A
if __name__=='__main__': C,M,A=build(); save(pic(C),M,'sleeve',sys.argv[1])
