# guide.py: the accepted oak of the Teren Bractw with the strong colours of the Osada's houses, as PixelLab's reference for the board's oak
import colorsys
from PIL import Image
A='/tmp/claude-0/s/948221237035/scratchpad/invwt/src/client/art/'
im=Image.open(A+'brotherhoods-huts/oak.png').convert('RGBA'); p=im.load(); lum=lambda c:.3*c[0]+.59*c[1]+.11*c[2]
RAMP={'amber':['5a2c06','8a4708','c0690c','e8921a','ffb52e','ffd45c'],'blue':['12306a','1d4c9c','2f74cf','4c9bf0','7cc0ff','b4e0ff'],'olive':['26380a','40590f','5f7f17','83a424','a8c63a','cfe169'],'brick':['4a0c0a','7a1712','ab2719','d24328','ec6a42','ff9a6a'],'bark':['1c0f0c','3a211a','5f3826','875238','b0754e','d8a070']}
RGB={k:[tuple(int(h[i:i+2],16) for i in (0,2,4)) for h in v] for k,v in RAMP.items()}
def kind(x,y,c):
    h,s,v=colorsys.rgb_to_hsv(*(q/255 for q in c[:3])); h*=360
    if y>=112 and 58<=x<=102 and s<.2: return None                                  # the stone and the book
    if y>=100 or s<.16 and not 190<h<250: return 'bark' if lum(c)>22 else None
    if 195<h<250 and s>.12: return 'blue' if x>66 and y<62 and lum(c)>52 else 'bark'
    if 62<h<120 and s>.2: return 'olive'
    if y<60 and x<84 and 20<h<48 and s>.45: return 'amber'
    if y>=44 and x>100 and h<26 and s>.35: return 'brick'
    return 'bark' if lum(c)>22 else None
if __name__=='__main__':
    K={(x,y):kind(x,y,p[x,y]) for y in range(im.height) for x in range(im.width) if p[x,y][3]}; R={}
    for n in RGB:
        L=sorted(lum(p[v]) for v,k in K.items() if k==n); R[n]=(L[int(len(L)*.04)],L[int(len(L)*.98)]) if L else (0,1); print(n,len(L),[round(q) for q in R[n]])
    for v,n in K.items():
        if n: a,b=R[n]; t=max(0,min(1,(lum(p[v])-a)/(b-a))); p[v]=(*RGB[n][min(5,int(t*6))],255)
    im=im.crop(im.getchannel('A').getbbox()); im.save('oak-guide.png'); print(im.size,len(im.getcolors(9999)))
    from board import tone
    z=5; W=Image.new('RGB',(2*(im.width*z+8),im.height*z),(90,90,90))
    for i,(q,bg) in enumerate(((im,(60,140,50,255)),(tone(im,'day',True),(52,72,42,255)))): g=Image.new('RGBA',im.size,bg); g.alpha_composite(q); W.paste(g.convert('RGB').resize((im.width*z,im.height*z),0),(i*(im.width*z+8),0))
    W.save('v1.png')
