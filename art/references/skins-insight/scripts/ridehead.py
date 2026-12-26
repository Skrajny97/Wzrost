# ridehead.py: the masks for the riders' heads: head, hair at the roots and one pixel round them; what lies behind (wing, streaming hair further back) stays
from ride import *
def poly96(P): return {v for v in poly(P) if v[0]<96 and v[1]<104}
LIM={'sm':[(31,18),(56,18),(57,45),(44,45.6),(36,41),(31,38)],'sw':[(36,18),(56,18),(57,42),(46,42.6),(40,40),(36,36)],'nm':[(27,20),(56,20),(57,43),(46,44),(38,43),(27,41)],'nw':[(24,20),(56,20),(57,41),(47,42.6),(41,40.6),(24,34)]}
EYE={'nm':{(48,33):'c5dcd6',(49,33):'2d9d93',(47,32):'2f1e15',(48,32):'2f1e15',(49,32):'2f1e15',(50,32):'2f1e15',(50,33):'8a5744'},'nw':{(48,32):'2f1e15',(49,32):'2f1e15',(50,32):'2f1e15',(48,33):'dff5ec',(49,33):'5fd0c4',(50,33):'2d9d93',(51,33):'dda587'}}
def pattern(k):
    C,T,F=body(k); C=outline(C,T); im=img(C); H_={v for v,t in T.items() if t=='head'}; G={(x+a,y+b) for x,y in H_ for a in (-1,0,1) for b in (-1,0,1)}
    p=im.load()
    for v,c in EYE.get(k,{}).items(): p[v]=H(c)
    M={v for v in G if v in poly96(LIM[k]) and not (T.get(v) in ('shoulder','trunk','cloak','throat') )}
    return im,M,T
if __name__=='__main__':
    from grid import grid
    I=[]
    for k in FIG: im,M,T=pattern(k); save(im,M,f'insight-head-{k}'); I+=[im,show(f'insight-head-{k}')]; print(k,len(M))
    print(grid(I[:4],(26,16,60,48),'a.png',14)); print(grid(I[4:],(22,18,58,48),'b.png',14))
