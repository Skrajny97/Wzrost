import json,os
from PIL import Image, ImageDraw
W='/tmp/claude-0/s/948221237035/scratchpad/invwt/'; O='/tmp/claude-0/s/948221237035/scratchpad/skins/art/'; P=W+'src/client/art/portraits/'
ev=json.load(open(W+'data/evolutions.json'))['evolutions']; cos=[i for i in json.load(open(W+'data/cosmetics.json'))['items'] if i['kind']=='outfit']
for cls in ('warrior','archer','mage','cleric','shadow'):
    ids=[(cls,cls)]+[(e['id'],e['name']) for e in ev if e['classId']==cls]+[(i['look'],i['name']) for i in cos if i.get('classId',cls)==cls]
    ids=[(i,n) for i,n in ids if os.path.exists(f'{P}{i}-male.png')]; z=2; cols=9; w,h=96*z+6,128*z+18; rows=-(-len(ids)//cols); o=Image.new('RGB',(cols*w,rows*h),(58,66,58)); d=ImageDraw.Draw(o)
    for k,(i,n) in enumerate(ids):
        im=Image.open(f'{P}{i}-male.png').convert('RGBA'); im=im.resize((im.width*z,im.height*z),0); x,y=(k%cols)*w,(k//cols)*h; o.paste(im,(x,y+14),im); d.text((x+3,y+1),i,fill=(255,255,255))
    o.save(f'{O}sheet-{cls}.png'); print(cls,len(ids),o.size,[n for _,n in ids])
