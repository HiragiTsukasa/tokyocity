# python3 sheet3.py <tag> <placeA> <placeB> : the views of two places of a job on one sheet (5 views each, one row per place)
import glob,re,sys
from PIL import Image
D='/tmp/claude-0/s/543019230490/scratchpad/ss/out2/'
tag=sys.argv[1]; names=sys.argv[2:]; W,H=384,216; n=5
S=Image.new('RGB',(W*n,H*len(names)),(0,0,0))
for r,name in enumerate(names):
    fs=sorted(glob.glob(D+'%s_%s_[0-9]*.png'%(tag,name)), key=lambda f:int(re.match(r'.*_(\d+)\.png',f).group(1)))[:n]
    for i,f in enumerate(fs): S.paste(Image.open(f).convert('RGB').resize((W,H)),(i*W,r*H))
o=D+'%s_%s_sheet3.jpg'%(tag,'_'.join(names)); S.save(o,quality=88); print(o)
