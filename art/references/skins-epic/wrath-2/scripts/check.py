# check.py: the two new walks measured with even_check.py, beside the accepted Zmierzchnica
import sys
sys.path[:0]=['/tmp/claude-0/s/948221237035/scratchpad/skins/even']
import even_check as e
W='/tmp/claude-0/s/948221237035/scratchpad/skins/gniew-nowy/'
lum=e.lum; sk=lambda c:c[0]>c[2]+34 and c[0]>c[1]+18 and c[1]>c[2]-4
light=lambda c:sk(c) and lum(c)>108; dark=lambda c:sk(c) and lum(c)<=128 and lum(c)>46
cloud=lambda c:lum(c)>88 and 4<c[2]-c[1]<46 and abs(c[0]-c[1])<14; gold=lambda c:c[0]>210 and c[1]>150 and c[0]-c[2]>60 or min(c[:3])>225 and c[0]>c[2]+4
def hand(F,test,boxes):
    out=[]
    for k,f in enumerate(F):
        b=boxes[k]
        if not b: out.append(None); continue
        q=e.middle([f],test,b)[0]; out.append(q)
    return out
E=e.frames(W+'A-chod-gra.png')
N=[(38,68,58,92),(42,68,62,92),(54,68,76,92),(66,64,88,86),(72,60,96,84),(66,64,88,86),(54,68,76,92),(42,68,62,92)]; R=[(74,60,96,86),(70,60,92,88),None,None,None,None,None,(70,60,92,88)]
L={}
for d in 'AB':
    F=e.frames(W+f'{d}-chod-gra.png')
    L['Gniew '+d]=dict(f=W+f'{d}-chod-gra.png',head=(60,14,80,38),chest=range(54,58),shoulder=(cloud,(34,38,64,50)),cloak=('bolt on the cloak' if d=='A' else 'cloud of the train',gold if d=='A' else cloud,(20,84,46,102) if d=='A' else (2,102,40,122)),near=hand(F,light,N),far=hand(F,dark,R),hair=(lambda c:lum(c)>70 and abs(c[0]-c[2])<30,(4,20,40,46)))
L['Zmierzchnica (accepted)']=e.LOOKS['Zmierzchnica (accepted)']
if __name__=='__main__':
    A={}
    for n,q in L.items():
        A[n]=e.measure(n,q); print('\n'+n)
        for t,(v,note,bad) in A[n].items(): print(f'  {t:22} {" ".join(f"{q:>6}" if q is not None else "     -" for q in v)}   {"" if bad is None else f"uneven {bad:4.1f}"}   {note}')
    print('\nunevenness'.ljust(26)+''.join(n.rjust(26) for n in A))
    for t in dict.fromkeys([t for r in A.values() for t in r]):
        r=[A[n].get(t,(0,0,None))[2] for n in A]
        if any(q is not None for q in r): print(f'  {t:22}'+''.join(('-' if q is None else f'{q:.1f}').rjust(26) for q in r))
