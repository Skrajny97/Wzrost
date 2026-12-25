# snow.py: the winter picture's input and mask: snow caps on the four clouds, thin snow on boughs, roots and stone; the trunk and the leaves below stay as they are
import colorsys,math
from collections import deque
from PIL import Image
CL=(0,0,0,0); N4=((1,0),(-1,0),(0,1),(0,-1)); N8=[(a,b) for a in (-1,0,1) for b in (-1,0,1) if a or b]; lum=lambda c:.3*c[0]+.59*c[1]+.11*c[2]; sat=lambda c:max(c[:3])-min(c[:3])
H=lambda h:(*(int(h[i:i+2],16) for i in (0,2,4)),255); OX,OY=8,10; SIZE=(128,128)
def load():
    im=Image.open('summer.png').convert('RGBA'); p=im.load()
    for v,n in (((42,1),(41,1)),((60,41),(60,40))): p[v]=H('2a1206') if v[1]<9 else H('0a1430')
    im.save('summer.png'); return im
def clouds(im):
    """Which pixel belongs to which cloud of leaves: by colour first, then the dark leaves by their neighbours; the wood is what is brown between them."""
    p=im.load(); w,h=im.size; Z={'amber':lambda x,y:x<66 and y<45,'blue':lambda x,y:x>54 and y<47,'olive':lambda x,y:x<43 and 35<y<73,'brick':lambda x,y:x>69 and 35<y<75}; out={}
    for y in range(75):
        for x in range(w):
            c=p[x,y]
            if not c[3]: continue
            hh,s,v=colorsys.rgb_to_hsv(*(q/255 for q in c[:3])); hh*=360
            k='blue' if 190<hh<250 and s>.35 else 'olive' if 60<hh<110 and s>.35 else 'amber' if 22<hh<50 and s>.72 and y<46 else 'brick' if (hh<16 or hh>345) and s>.66 and x>69 else None
            if k and Z[k](x,y): out[x,y]=k
    q=deque(out)
    while q:
        x,y=q.popleft(); k=out[x,y]
        for a,b in N8:
            v=(x+a,y+b)
            if 0<=v[0]<w and 0<=v[1]<75 and v not in out and p[v][3] and lum(p[v])<34 and Z[k](*v): out[v]=k; q.append(v)
    return out
if __name__=='__main__':
    im=load(); C=clouds(im); K={'amber':(255,160,30,255),'blue':(60,130,255,255),'olive':(150,200,40,255),'brick':(230,50,40,255)}; g=Image.new('RGBA',im.size,(52,128,46,255)); g.alpha_composite(im); d=Image.new('RGBA',im.size,(30,30,30,255)); q=d.load()
    for v,k in C.items(): q[v]=K[k]
    for k in K: P=[v for v in C if C[v]==k]; print(k,len(P),min(x for x,y in P),max(x for x,y in P),min(y for x,y in P),max(y for x,y in P))
    z=7; W=Image.new('RGB',(2*(im.width*z+6),im.height*z)); W.paste(g.convert('RGB').resize((im.width*z,im.height*z),0),(0,0)); W.paste(d.convert('RGB').resize((im.width*z,im.height*z),0),(im.width*z+6,0)); W.save('v1.png')
