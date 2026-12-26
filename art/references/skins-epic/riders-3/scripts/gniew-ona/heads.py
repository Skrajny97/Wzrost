# heads.py: the masked head pass of her rider: crown, face, neck and locks of the walk at 0.84 as a pattern on the body that /resize made; and the cloak's bolt
import sys
sys.path[:0]=['/tmp/claude-0/s/948221237035/scratchpad/skins/ride6']
from headlib import *
W1=S+'wrath2/w-W-1.png'; BODY=sys.argv[1] if len(sys.argv)>1 else 'p-wf.png'
HEADP=[(56,0),(82,0),(82,25),(75.6,27),(76.4,33),(75.4,41),(73.4,44),(74,49),(68.6,49.6),(67.4,53),(66,58.6),(63.4,58.6),(62.4,52),(64.4,47),(63,41),(60.4,35),(59.4,27),(56,24)]
A_,B_,SC=(70.4,47),(46.2,44.6),.84
def body(): return hard(BODY)
def head():
    from mend_lib import poly as poly128
    im=body(); p=im.load(); w=hard(W1).load(); src={v:w[v] for v in poly128(HEADP) if w[v][3]}; new=scaled(src,SC,A_,B_,like=lambda c:1.35 if lum(c)>215 or c[0]>c[2]+90 and lum(c)>170 else 1.15 if lum(c)<10 else 1)
    old=poly96([(33,8),(54,8),(54,29),(51,30),(50,38),(47.4,44),(44,45),(41,39),(39,33),(37,29),(33,27)]); collar=poly96([(22,33),(38,33.4),(41,37.6),(43.4,42),(44,46),(44,50),(22,50)])|poly96([(48.6,37),(54,37),(54,48),(50,48)])
    keep={v for v in collar if p[v][3] and v not in new and not (p[v][0]>120 and p[v][0]>p[v][2]+25)}
    for v in old:
        if v not in keep: p[v]=CL
    for v,c in new.items():
        if 0<=v[0]<96 and 0<=v[1]<104: p[v]=c
    for v,h in {(47,36):'c83a46',(48,36):'c83a46',(47,37):'a81e2a',(44,30):'7a5140',(45,30):'7a5140',(46,30):'7a5140',(43,33):'fbd75a',(43,34):'fff0a8',(42,35):'fbd75a',(42,36):'fbd75a',(43,35):'eab087'}.items(): p[v]=H(h)      # brow, lips and vein in clear pixels, as a pattern
    for x in range(33,43):                        # hair behind the band where the greater head leaves a gap
        for y in range(26,38):
            if not p[x,y][3] and p[x-1,y][3]: p[x,y]=p[x-1,y]
    M=grow(old|{v for v in new if v[1]<46},1)-keep; return im,{v for v in M if v[1]<48}
def bolt():
    im,_=head(); p=im.load(); s=hard('full-wf-1.png').load(); gold=lambda c:c[0]>205 and c[1]>150 and c[0]>c[2]+30 or min(c[:3])>225
    Z=poly96([(27.4,50),(31.4,50),(31.4,62),(29,70),(28,78),(22,78),(22,66),(25.4,57)])
    for v in Z:
        c=p[v]
        if c[3] and (c[0]>c[2]+4 or min(c[:3])>150): p[v]=H('3e3264') if (v[0]*2+v[1]//3)%5 else H('292045')
    for y in range(55,96):
        X=[x for x in range(28,56) if s[x,y][3] and gold(s[x,y])]
        if X:
            for x in (min(X),max(X)):
                v=(round((x+.5)*SCALE-7.5),round(y*SCALE+8))
                if v in Z: p[v]=H('fff7cf') if x==min(X) else H('f5c451')
    return im,{v for v in Z if p[v][3]}
if __name__=='__main__':
    T=[]
    for n,f in (('head',head),('bolt',bolt)): im,M=f(); store(im,M,f'epic-wf-{n}',f'mk-{n}.png'); T+=[f'epic-wf-{n}.png',f'mk-{n}.png']
    print(grid(T,(2,6,58,82),11,'v1.png',4))
