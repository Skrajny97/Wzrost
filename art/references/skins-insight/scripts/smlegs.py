# smlegs.py: the System's legs: the accepted legs of Ptak z Wyraju (him, her) in graphite with turquoise light
import importlib,os,sys
from sysdye import *
B=os.path.abspath('../../../../art/references/skins-epic/bird-glass-2/scripts'); HERE=os.getcwd()
def bird(mod,f='legs'):
    keep=list(sys.path); sys.path[:0]=[B]; os.chdir(B)
    try: m=importlib.import_module(mod); return getattr(m,f)()
    finally: os.chdir(HERE); sys.path[:]=keep
def dyed(L): return [{v:(K if lum(c)<14 else dye(c,1.5)) for v,c in l.items()} for l in L]
if __name__=='__main__':
    from walklib import draw
    from row import row
    a=dyed(bird('birdlegs')); b=dyed(bird('birdwlegs')); print(row([draw(l) for l in a+b],(24,62,96,126),'b.png',8,5))
    for k,l in enumerate(a): ys=max(y for _,y in l); print(k,ys,min(x for x,y in l if y>=ys-1),max(x for x,y in l if y>=ys-1),end=' | ')
