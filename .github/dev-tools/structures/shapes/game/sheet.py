# python3 sheet.py <tag> : one sheet per place with its views side by side (2 columns), ss/out/<tag>_<place>_sheet.png
import sys,glob,os,re
from PIL import Image
tag=sys.argv[1]; D='/tmp/claude-0/s/543019230490/scratchpad/ss/out/'
by={}
for f in sorted(glob.glob(D+tag+'_*_[0-9].png')):
    m=re.match(r'.*/%s_(.*)_(\d)\.png'%re.escape(tag),f); by.setdefault(m.group(1),[]).append(f)
for name,fs in by.items():
    fs=fs[:6]; n=len(fs); cols=3 if n>4 else 2; rows=(n+cols-1)//cols; W,H=(448,252) if n>4 else (640,360)
    S=Image.new('RGB',(W*cols,H*rows),(0,0,0))
    for i,f in enumerate(fs):
        im=Image.open(f).convert('RGB').resize((W,H)); S.paste(im,((i%cols)*W,(i//cols)*H))
    S.save(D+'%s_%s_sheet.png'%(tag,name))
print(len(by),'sheets')
