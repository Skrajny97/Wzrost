# give.py: the parts of a walk for the agents of the riders and of the light, laid out as in reszta-bw/warstwy: <layer>-8.png the layer whole in all eight frames (1024 x 128), part-<name>.png the still drawing (128 x 128), all-8.png the finished sheet
import os
from lib import *
from walker import sheet
D=os.path.join(os.path.dirname(os.path.abspath(__file__)),'warstwy','')
def give(name,F,O,parts):
    """every file is written beside its place and then moved there, so that whoever reads the folder at this moment never misses one"""
    d=D+name+'/'; os.makedirs(d,exist_ok=True); done=set()
    def put(fn,save): save(d+'.new-'+fn); os.replace(d+'.new-'+fn,d+fn); done.add(fn)
    put('all-8.png',lambda p:sheet(F,p)); names=[]
    for o in O:
        for n in o:
            if n not in names: names.append(n)
    for n in names: put(f'{n}-8.png',lambda p:sheet([pic(o.get(n,{})) for o in O],p))
    for n,q in parts.items(): put(f'part-{n.replace("_","-")}.png',lambda p:pic(q).save(p,optimize=True))
    for f in os.listdir(d):
        if f not in done and f.endswith('.png'): os.remove(d+f)
    print(name,len(names),'layers',len(parts),'parts')
