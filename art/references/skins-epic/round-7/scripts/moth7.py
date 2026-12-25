# moth7.py: two women of the Zmierzchnica in the accepted man's mask: under the diadem with loose hair (E), under his hood (F)
from wear7 import *
C=Image.open(S+'ocena5/cma-kobieta-C-gra.png').convert('RGBA'); MAN=Image.open(S+'ocena2/cien-B-gra.png').convert('RGBA'); D=Image.open(S+'ocena5/cma-kobieta-D-gra.png').convert('RGBA')
def put(p,T):
    for x,y,c in T: p[x,y]=rgb(c) if isinstance(c,str) else c
def diadem():
    im=C.copy(); wear(im,0,1); p=im.load()
    put(p,[(45,17,'ab9875'),(46,17,'d4ba94'),(47,17,'ab9875'),(45,18,'ebddc0'),(46,18,'ebddc0'),(43,19,'3f2e1b'),(49,19,'d4ba94'),(50,19,'baa276'),(42,22,'1d0f07'),(42,20,'0a0614'),(42,21,'1d0f07'),(53,24,'97653f'),(43,27,'cb8e71')])
    return im
def poly(P): return {(x,y) for y in range(128) for x in range(96) if inside(P,x+.5,y+.5)}
def hood():
    im=D.copy(); p=im.load(); m=MAN.load(); c=C.load()
    for y in range(43):
        for x in range(96): p[x,y]=m[x,y]
    # her mouth, chin and neck, one row higher than under the diadem, because his mask sits one row higher here
    M=mask_pixels(); face=poly([(43,26.6),(48,25.4),(54.2,23.4),(54.4,29),(52,33),(51.4,36),(45,36),(45,31.6),(43,29)])
    for x,y in face:
        q=c[x,y+1]
        if (x,y) in M or not q[3]: continue
        if q[0]>q[2]+30 or y>=30: p[x,y]=q
    # her smooth locks fall out of the hood, over the fur and down to the chest
    lock=poly([(51,28.4),(56.6,27),(58,33),(59,42),(58.6,47),(53,46.6),(51.4,38)]); left=poly([(39,27),(43.4,27.6),(45.2,31),(45,36.4),(42,34),(39.4,31)])
    for x,y in lock|left:
        q=c[x,y]
        if q[3] and not (q[0]>q[2]+20 and q[0]>90): p[x,y]=q
    return im
if __name__=='__main__':
    diadem().save('moth-E.png'); hood().save('moth-F.png')
