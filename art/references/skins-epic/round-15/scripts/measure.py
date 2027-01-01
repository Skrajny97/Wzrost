# measure.py: the walk in numbers: the heel and the toe of the standing foot on the road's pace, both fists, the near shoulder, the trunk, the coat's fire and the hair
import walk as w
from first import *
ROAD=94/8; O=[{} for _ in range(8)]; [w.frame_(k,O[k]) for k in range(8)]
mid=lambda S:(round(sum(x for x,_ in S)/len(S),1),round(sum(y for _,y in S)/len(S),1)) if S else None
box=lambda S:(min(x for x,_ in S),min(y for _,y in S),max(x for x,_ in S),max(y for _,y in S))
def sole(S):
    X=sorted({x for x,y in S if y>=121}); r=[]
    for x in X:
        if r and x-r[-1][1]<=2: r[-1][1]=x
        else: r.append([x,x])
    return max(r,key=lambda q:q[1]-q[0])
H=[sole(O[k]['legs']) for k in range(8)]; print('sole',H)
for n,i in (('near',(0,1,2,3)),('far',(4,5,6,7))): h=[H[k] for k in i]; print(n,'heel steps',[a[0]-b[0] for a,b in zip(h,h[1:])],'toe steps',[a[1]-b[1] for a,b in zip(h,h[1:])],'road',ROAD)
for n in ('near arm','far arm'):
    F=[mid([v for v,c in O[k][n].items() if w.A.isskin(c) and v[1]>67]) for k in range(8)]; print(n,'fist',F)
print('near shoulder, left edge at row 48+bob',[min(x for x,y in O[k]['near arm'] if y==48+w.RISE[k]) for k in range(8)])
print('coat left, low edge',[(box(O[k]['coat'])[0],box(O[k]['coat'])[3]) for k in range(8)]); print('hair left, low edge',[(box(O[k]['hair'])[0],box(O[k]['hair'])[3]) for k in range(8)])
print('skin colours off the skin',{n:sum(1 for k in range(8) for c in O[k][n].values() if H6(c) in set(SKIN.values())) for n in ('hair','legs','coat','ends')})
