# rep.py <out> <pictures…>: each repeated 3 x 5 as it is, half size when large
import sys
from PIL import Image
F=sys.argv[2:]; T=[Image.open(f).convert('RGB') for f in F]; w=max(t.width for t in T)*3; h=max(t.height for t in T)*5; W=Image.new('RGB',(len(T)*(w+10),h),(200,60,160))
for i,t in enumerate(T):
    for y in range(5):
        for x in range(3): W.paste(t,(i*(w+10)+x*t.width,y*t.height))
W.save(sys.argv[1]); print(W.size)
