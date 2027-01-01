# measure.py: the even step in numbers, read off the layers of the finished walk: the heel of the standing foot on the road's pace, the hands, the trunk, the coat's claws, the fire, the mane
import walk as w, legs as l
from lib import *
from pose import *
ROAD=94/8
def heel(S):
    lo=max(y for _,y in S); X=sorted({x for x,y in S if y>=lo-1}); r=[]
    for x in X:
        if r and x-r[-1][1]<=2: r[-1][1]=x
        else: r.append([x,x])
    return max(r,key=lambda q:q[1]-q[0]),lo
O=[{} for _ in range(8)]; [w.frame(k,out=O[k]) for k in range(8)]
B=[heel(l.boot(k)) for k in range(4)]; h=[b[0][0] for b in B]
print('standing foot, heel at',h,'steps',[a-b for a,b in zip(h,h[1:])],'road',ROAD,'slip',[round(h[0]-ROAD*i-h[i],2) for i in range(4)],'sole row',[b[1] for b in B])
def mid(S): return round(sum(x for x,_ in S)/len(S),1),round(sum(y for _,y in S)/len(S),1)
def box(S): return min(x for x,_ in S),min(y for _,y in S),max(x for x,_ in S),max(y for _,y in S)
fist=[mid([v for v,c in O[k]['near-arm'].items() if w.p.warm(c) and v[1]>68]) for k in range(8)]; print('near fist',fist,'steps',[round(fist[(k+1)%8][0]-fist[k][0],1) for k in range(8)])
print('trunk, top left corner',[box(O[k]['trunk'])[:2] for k in range(8)]); print('mask',[box(O[k]['mask'])[:2] for k in range(8)])
for n in ('coat','fire','mane'): print(n,'left and low edge',[(box(O[k][n])[0],box(O[k][n])[3]) for k in range(8)])
