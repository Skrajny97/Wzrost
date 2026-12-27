# book.py: the Narrator's book, drawn by PixelLab on his walking figure (skin2-narrator-male-book 1923951492), its leather in the darker browns of the accepted portrait; it hangs from the belt in two straps
from lib import *
AT=(55,67)                                        # its corner in that drawing
def book(x0,y0):
    p=load('nm-book1.png').load(); m=Image.open('in/skin2-narrator-male-book-mask.png').load(); out={}
    for y in range(66,84):
        for x in range(54,68):
            if not m[x,y] or not p[x,y][3]: continue
            c=p[x,y]; l=lum(c); gold=l>104 or c[1]>c[0]*.78 and l>70
            if not gold and c[0]>c[2]+8: c=ramp([(0,'0a0504'),(.22,'24160f'),(.42,'3c271c'),(.62,'553a28'),(.82,'6a4a33'),(1,'7d5a3e')],min(1,l/98))
            elif l<24: c=H('0a0504')
            out[x0+x-AT[0],y0+y-AT[1]]=c
    return out
