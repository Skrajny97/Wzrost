# onhorse.py <out> <mount> <rider.png…>: riders standing on a mount, one picture
import sys
from film import *
def still(files,out,mount='horse',W=150,H=150,z=4,cols=None):
    f=Film(W,H); I=[]
    for n in files: r=n if isinstance(n,Image.Image) else Image.open(n).convert('RGBA'); I.append(next(f.ride(r,mount=mount,still=True)).resize((W*z,H*z),0))
    cols=cols or len(I); R=-(-len(I)//cols); o=Image.new('RGB',(cols*(W*z+6),R*(H*z+6)))
    for i,a in enumerate(I): o.paste(a,((i%cols)*(W*z+6),(i//cols)*(H*z+6)))
    o.save(out); return o.size
if __name__=='__main__': print(still(sys.argv[3:],sys.argv[1],sys.argv[2],z=3 if len(sys.argv)>6 else 4))
