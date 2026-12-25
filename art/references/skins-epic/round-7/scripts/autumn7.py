# autumn7.py: the Lord of Autumn: the base without the branch behind his shoulder, and what PixelLab draws anew on him: his head and the leaves of his cloak
import glob
from inputs7 import *
def base():
    im=Image.open(sorted(glob.glob('drafts/epic7-archer-autumn2-2026*.png'))[1]).convert('RGBA'); p=im.load()
    for y in range(0,29):
        for x in range(63,96):
            c=p[x,y]
            if c[3] and not (y>=21 and c[0]>150 and c[1]>70 and x<70) and not (y>=24 and x<77 and c[0]>140 and c[1]>60 and c[0]-c[2]>90): p[x,y]=(0,0,0,0)
    # what is left of its stem, and lone pixels
    seen=set(); parts=[]
    for y in range(128):
        for x in range(96):
            if p[x,y][3] and (x,y) not in seen:
                st=[(x,y)]; seen.add((x,y)); q=[]
                while st:
                    v=st.pop(); q.append(v)
                    for i in (-1,0,1):
                        for j in (-1,0,1):
                            w=(v[0]+i,v[1]+j)
                            if 0<=w[0]<96 and 0<=w[1]<128 and w not in seen and p[w][3]: seen.add(w); st.append(w)
                parts.append(q)
    parts.sort(key=len,reverse=True); print('parts',[len(q) for q in parts][:12])
    return im,parts
if __name__=='__main__':
    im,parts=base(); p=im.load()
    for v in ((40,18),(41,18),(67,26),(66,25),(67,27)): 
        if p[v][3] and p[v][0]>120 and p[v][2]>90: p[v]=(0,0,0,0)
    im.save('autumn-base.png'); lum=lambda c:.3*c[0]+.59*c[1]+.11*c[2]
    head=poly([(42,6),(62,6),(66,11),(65.6,20),(62,25),(58,27.6),(57,31),(48.6,31),(48,27.6),(44,24),(39.4,20),(39.4,11)])
    V=[save(im,head,'epic-autumn7-head')]
    collarL=poly([(38,20),(41,20),(47.4,27),(49,31),(49,37),(45,40),(41,42),(36,46),(28,49),(28,40),(27,33),(30,26)]); collarR=poly([(66,20),(70,24),(77,27),(81,33),(80,44),(84,58),(85,76),(88,92),(90,108),(84,115),(73,116),(73,100),(73,80),(71.6,60),(69.6,54),(64,45),(59,40),(56,38.6),(55,33),(58,28)]); left=poly([(29.6,57.6),(33.4,57.6),(33.4,68),(31,80),(29.6,84),(29.6,80),(25,96),(24,96),(24,86),(28,72)])
    string={(x,y) for y in range(18,110) for x in range(23,31) if p[x,y][3] and abs(p[x,y][0]-p[x,y][2])<62 and lum(p[x,y])>88 and x<=24+(y-18)*.07+1.2}
    L=(collarL|collarR|left)-string-head
    # a little air beside the cloak, so that the points of the leaves may reach out
    G=set(L)
    for x,y in L:
        for i,j in ((1,0),(2,0),(0,-1),(0,1)):
            v=(x+i,y+j)
            if 0<=v[0]<95 and v[1]<120 and not p[v][3] and x>50: G.add(v)
    G={v for v in G if not (p[v][3] and p[v][0]>p[v][1]*2.4 and p[v][0]<130 and v[0]<72 and v[1]>60 and v[0]>34)}
    V.append(save(im,G,'epic-autumn7-leaves'))
    W=Image.new('RGB',(2*(96*7+6),128*7),(90,90,90))
    for k,g in enumerate(V): W.paste(g.resize((672,896),0),(k*678,0))
    W.save('v-am.png'); print(W.size)
