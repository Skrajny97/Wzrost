# film_check.py <film> …: how far the road and the land really go from one film picture to the next, measured in the finished film
import subprocess,sys
import numpy as np
from film10 import FF; W,H=1360,1520
def go(a,b,most=60):
    best=None
    for d in range(0,most):
        e=np.abs(a[:,d:]-b[:,:a.shape[1]-d]).mean(); best=min(best,(e,d)) if best else (e,d)
    return best[1]
for f in sys.argv[1:]:
    r=subprocess.run(['nice',FF,'-loglevel','error','-i',f,'-f','rawvideo','-pix_fmt','gray','-'],capture_output=True).stdout; V=np.frombuffer(r,np.uint8).reshape(-1,H,W).astype(np.int16)
    road=[go(V[i][1400:1500],V[i+1][1400:1500]) for i in range(len(V)-1)]; land=[go(V[i][40:200],V[i+1][40:200],30) for i in range(len(V)-1)]
    c=lambda L:{k:L.count(k) for k in sorted(set(L))}
    print(f.split('/')[-1],len(V),'pictures; road steps',c(road[:95]),'walk,',c(road[96:]),'ride; land steps',c(land[:95]),c(land[96:]))
