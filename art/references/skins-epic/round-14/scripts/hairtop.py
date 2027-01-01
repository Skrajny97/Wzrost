# hairtop.py: the hair of the first frame behind the horn, smaller with its head, added only where the rider has nothing yet
from votes import *
def crown2(im,eye,s=.84,low=7,left=44,dx=-3):
    st=first(); q=st.load(); o=Image.new('RGBA',st.size,CL); r=o.load(); p=im.load(); n=0
    for y in range(9,26):
        for x in range(left,74):
            c=q[x,y]
            if c[3] and max(c[:3])<80: r[x,y]=c
    for (x,y),c in votes(o,(left,9,74,26),s,(75.5,25.5),(eye[0]+.5+dx,eye[1]+.5)).items():
        if y<=eye[1]-low and 0<=x<96 and not p[x,y][3]: p[x,y]=c; n+=1
    return n
