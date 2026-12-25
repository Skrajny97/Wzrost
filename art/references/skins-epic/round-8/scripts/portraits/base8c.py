# base8c.py: the third masks of round eight: feathers instead of the bald golden brow, leaded panes on the glass chest
from make8 import *
if __name__=='__main__':
    w=wyraj2(); V=[save(w,poly([(43.4,13),(58.6,13),(59,18),(57,21.6),(53,21.4),(50,23.6),(47,21.4),(43.6,21.6),(42.4,17)]),'epic-wyraj8c')]
    c=glass3(); p=c.load(); M=poly([(41,40),(49,39.4),(57,40),(60,43),(59.6,50),(58,56),(56,62),(43,62),(41,54),(39.4,46)]); M={v for v in M if p[v][3] and not (p[v][2]>p[v][0]+10)}
    V.append(save(c,M,'epic-glass8c'))
    W=Image.new('RGB',(len(V)*(96*6+6),128*6),(90,90,90))
    for k,v in enumerate(V): W.paste(v.resize((576,768),0),(k*582,0))
    W.save('v-m.png'); print(W.size)
