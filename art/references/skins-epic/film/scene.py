# scene.py: the march on the game's own land and path, K film pixels to one of the game
import numpy as np
from PIL import Image
import march as m
from portrait import A
K=3
def strips(land):
    back=Image.open(f'{A}scenes/lands/{land}.png').convert('RGB').resize((768*K,192*K),0); path=Image.open(A+'scenes/path.png').convert('RGBA').resize((192*K,48*K),0)
    wide=Image.new('RGB',(768*K+m.VW*K,192*K)); wide.paste(back,(0,0)); wide.paste(back.crop((0,0,m.VW*K,192*K)),(768*K,0))
    road=Image.new('RGBA',((m.VW+400)*K,48*K))
    for x in range(0,road.width,path.width): road.paste(path,(x,0))
    return wide,road
def lit(a,k):
    if not k: return a
    a=a.astype(np.float32); lum=(a*[.3,.59,.11]).sum(-1,keepdims=True); k=round(k*4)/4
    return np.clip(a*(1+.42*k)+np.array([20,24,50])*k*(.35+lum/170),0,255).astype(np.uint8)
def picture(n,wide,road,layers=None):
    x=(n*4)%(768*K); o=wide.crop((x,0,x+m.VW*K,192*K)).copy(); x=(n*12)%(192*K); r=road.crop((x,0,x+m.VW*K,48*K)); o.paste(r,(0,144*K),r)
    px,k=(layers or m.layer)(n%m.s.N); a=lit(np.array(o),k); big=np.repeat(np.repeat(px,K,0),K,1); solid=big[...,3]>0; a=a.copy(); a[solid]=big[...,:3][solid].astype(np.uint8); return a
if __name__=='__main__':
    import sys
    land,frames=sys.argv[1],list(map(int,sys.argv[2].split(','))); wide,road=strips(land); cols=2
    W=Image.new('RGB',(cols*(m.VW*K+6),((len(frames)+1)//cols)*(192*K+6)),(200,0,200))
    for k,n in enumerate(frames): W.paste(Image.fromarray(picture(n,wide,road)),((k%cols)*(m.VW*K+6),(k//cols)*(192*K+6)))
    W.save('view.png'); print(W.size)
