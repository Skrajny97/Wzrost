# base8b.py: the second masks of round eight: a falcon mask seen from the front, the stained glass robe and sleeves, the broken porcelain head with its shards
import base8 as b
from base8 import *
def join(im,draft,mask):
    """What was drawn inside the mask goes onto the base, nothing else."""
    d=draft.load(); p=im.load(); m=Image.open(O+mask+'-mask.png').convert('L').load()
    for y in range(128):
        for x in range(96):
            if m[x,y]>127: p[x,y]=d[x,y] if d[x,y][3]>127 else (0,0,0,0)
    return im
def glass2(): return join(b.glass(),g('epic8-glass-mask',2),'epic-glass8')
def porcelain2(): return join(b.porcelain(),g('epic8-porc-armour',2),'epic-porc8-armour')
if __name__=='__main__':
    V=[save(wyraj(),poly([(42,15),(58.6,15),(60,20),(60,29),(57,34),(53,37.4),(47,37),(43,34),(40.6,27),(41,19)]),'epic-wyraj8b')]
    a=glass2(); p=a.load(); blue=lambda c:c[2]>c[0]+20
    M=poly([(42,63),(52,63),(54,69),(62,69),(66,69),(69,80),(72,90),(74.6,103),(70,108),(60,109),(56,103),(50,103),(45,100),(43,109),(33,107),(34,96),(36,82),(38,72)])|poly([(59,43),(74,46),(75.4,56),(70,66),(62,65),(60,58)])|poly([(41,42),(41,56),(38,59),(28,59),(27,50),(33,47),(33,43)])
    M={v for v in M if p[v][3] and not blue(p[v]) and not (p[v][0]>p[v][2]+40 and 90<lum(p[v])<200 and 51<=v[0]<=62 and v[1]<70 and sat(p[v])<110)}; V.append(save(a,M,'epic-glass8b'))
    c=porcelain2(); q=c.load(); H=poly([(34,3),(68,3),(68,20),(60,27),(58.4,36),(54,39.4),(46,39.2),(42.6,35),(41.6,27),(34,19)])
    for v in H:
        if v[1]<25: q[v]=(0,0,0,0)
    V.append(save(c,H,'epic-porc8b'))
    W=Image.new('RGB',(len(V)*(96*6+6),128*6),(90,90,90))
    for k,v in enumerate(V): W.paste(v.resize((576,768),0),(k*582,0))
    W.save('v-m.png'); print(W.size)
