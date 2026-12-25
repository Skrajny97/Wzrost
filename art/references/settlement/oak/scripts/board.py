# board.py: the Osada's board as styles.css and screens/settlement.js draw it: every house at its own size, its middle at x and y, muted by the same filters
import json,sys
import numpy as np
from PIL import Image
R='/tmp/claude-0/s/948221237035/scratchpad/invwt/'; A=R+'src/client/art/'
D=json.load(open(R+'data/settlement.json'))
def sat(a,s): m=np.array([[.213+.787*s,.715-.715*s,.072-.072*s],[.213-.213*s,.715+.285*s,.072-.072*s],[.213-.213*s,.715-.715*s,.072+.928*s]]); return np.clip(a@m.T,0,255)
def sepia(a,k): k=1-k; m=np.array([[.393+.607*k,.769-.769*k,.189-.189*k],[.349-.349*k,.686+.314*k,.168-.168*k],[.272-.272*k,.534-.534*k,.131+.869*k]]); return np.clip(a@m.T,0,255)
def tone(im,part,house):
    im=im.convert('RGBA'); a=np.asarray(im).astype(float); c,al=a[...,:3],a[...,3:]
    c=np.clip(sat(c,.5)*(.72 if house else .7),0,255)
    if part=='dawn': c=sat(sepia(np.clip(c*1.04,0,255),.18),1.1)
    if part=='dusk': c=sat(sepia(c*.82,.3),1.15)
    if part=='night': c=sat(c*.62,.75)
    return Image.fromarray(np.concatenate([np.round(c),al],-1).astype(np.uint8),'RGBA')
def board(winter=False,part='day',oak=None,at=(51,17),raw=False,torches=True):
    """The whole board, 384 x 768; oak: a picture for the new place."""
    t=(lambda im,h:im.convert('RGBA')) if raw else (lambda im,h:tone(im,part,h)); W=t(Image.open(A+'settlement-board/settlement%s.png'%('-winter' if winter else '')),False).copy(); L=[(p['x'],p['y'],Image.open(A+('settlement-winter/' if winter else 'settlement/')+p['id']+'.png'),p.get('flip')) for p in D['places']]
    if oak is not None: L.append((*at,oak,False))
    if torches:
        T=t(Image.open(A+'settlement/torch.png'),True)
        for q in D['torches']: X,Y=q['x']/100*384-T.width/2,q['y']/100*768-T.height; W.alpha_composite(T,(max(0,round(X)),max(0,round(Y))))
    for x,y,im,flip in L:
        im=t(im,True)
        if flip: im=im.transpose(Image.FLIP_LEFT_RIGHT)
        X,Y=x/100*384-im.width/2,y/100*768-im.height/2; W.alpha_composite(im,(max(0,round(X)),max(0,round(Y))),(max(0,-round(X)),max(0,-round(Y))))
    return W.convert('RGB')
if __name__=='__main__':
    a,b=board(raw=True),board(True,raw=True); c,d=board(),board(True); W=Image.new('RGB',(4*392,768),(90,90,90))
    for i,im in enumerate((a,c,b,d)): W.paste(im,(i*392,0))
    W.save('v1.png'); print(W.size)
    z=3; b0=(80,20,320,260); W=Image.new('RGB',(2*(240*z+8),240*z),(90,90,90))
    for i,im in enumerate((a,b)): W.paste(im.crop(b0).resize((240*z,240*z),0),(i*(240*z+8),0))
    W.save('v2.png')
