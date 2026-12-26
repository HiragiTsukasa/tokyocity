# python3 sheet2.py <tag> <place> [cols] : all views of a place of a job of eye.js / look.js on one sheet, ss/out2/<tag>_<place>_sheet.jpg
import glob,re,sys
from PIL import Image
D='/tmp/claude-0/s/543019230490/scratchpad/ss/out2/'
tag,name=sys.argv[1],sys.argv[2]; cols=int(sys.argv[3]) if len(sys.argv)>3 else 3; W,H=(640,360) if cols<3 else (512,288)
fs=sorted(glob.glob(D+'%s_%s_[0-9]*.png'%(tag,name)), key=lambda f:int(re.match(r'.*_(\d+)\.png',f).group(1)))
rows=(len(fs)+cols-1)//cols; S=Image.new('RGB',(W*cols,H*rows),(0,0,0))
for i,f in enumerate(fs): S.paste(Image.open(f).convert('RGB').resize((W,H)),((i%cols)*W,(i//cols)*H))
o=D+'%s_%s_sheet.jpg'%(tag,name); S.save(o,quality=88); print(o,len(fs))
