# hems.py: the two storm clouds as they go into the walk: A's new one (PixelLab, version 4) on the cloak, B's inside the picture and with an uneven underside; dark line round both
from PIL import Image
from join import load,CL
from best import specks,K,N4
from mend_lib import poly
from hint2 import lum
from final2 import outline
def A():
    im=load('fin-A.png'); p=im.load(); q=load('c4-4.png').load(); m=Image.open('epic-wrath-a-cloud4-mask.png').load()
    for y in range(128):
        for x in range(128):
            if m[x,y]: p[x,y]=q[x,y]
    for v in poly([(49.6,108),(52.6,108),(52.6,117),(49.6,117)]):
        if p[v][3] and lum(p[v])>60: p[v]=(12,12,29,255)
    for v in poly([(0,110),(8,110),(8,124),(0,124)]): p[v]=CL        # the thin tail ends inside the picture
    outline(im,[[(0,96),(34,96),(40,104),(52,112),(52,126),(0,126)]],112); specks(im,8); im.save('fin-A2.png'); return im
CLOUDB=[(0,102),(34,102),(37.4,105),(40.4,110),(41,117),(33,118.4),(31,122),(0,122)]
def B():
    """(the robe without the cloud, the cloud on its own)"""
    im=load('fin-B.png'); p=im.load(); C={}
    for v in poly(CLOUDB):
        c=p[v]
        if c[3] and not (c[2]>c[0]+24 and lum(c)<100) and v[0]>=9: C[v]=c
    # an uneven underside: a pixel lower here, a pixel higher there
    low={}
    for x,y in C: low[x]=max(low.get(x,0),y)
    for x,y in low.items():
        w=(1 if x in range(12,17) or x in range(22,28) or x in range(34,38) else -1 if x in (18,19,20,30,31) else 0)
        if w==1 and (x,y-1) in C: C[x,y+1]=K; C[x,y]=C[x,y-1] if lum(C[x,y-1])>24 else (58,54,84,255)
        elif w==-1: C.pop((x,y),None); C[x,y-1]=K
    x0=min(x for x,_ in C)
    for v in [v for v in C if v[0]==x0]: C[v]=K
    return C
if __name__=='__main__':
    A(); C=B(); im=Image.new('RGBA',(128,128),CL)
    for v,c in C.items(): im.putpixel(v,c)
    im.save('cloud-B.png')
    from row import row
    print(row(['fin-A2.png','cloud-B.png'],(0,84,60,126),'v1.png',2,14))
