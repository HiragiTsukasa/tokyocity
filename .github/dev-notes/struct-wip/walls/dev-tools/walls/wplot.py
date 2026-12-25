# picture of the walls of a place: top view and sections.   node wexport.mjs x z size | wplot.py scale out.png
import sys; sys.path.insert(0,__file__.rsplit('/',1)[0]); from where import ST,WD,HERE
import sys; sys.path.insert(0,HERE); from view import *
D=json.load(sys.stdin); k=float(sys.argv[1]); out=sys.argv[2]; x,z,size=D['x'],D['z'],D['size']; x0=x-size/2; z0=z-size/2; hd,H,h,rgb=shade(x0,z0,size,k); n=rgb.shape[0]; im=Image.new('RGB',(n+560,max(n,6*150)),(255,255,255)); base=Image.fromarray(np.clip(rgb,0,255).astype(np.uint8)); ov=Image.new('RGBA',base.size,(0,0,0,0)); d=ImageDraw.Draw(ov); P=lambda p:[((p[i]-x0)*k,(p[i+1]-z0)*k) for i in range(0,len(p),2)]
for l in mapof(x0,z0,size):
    o=json.loads(l); g=o['g']; q=g[0]
    if max(q[0::2])<x0 or min(q[0::2])>x0+size or max(q[1::2])<z0 or min(q[1::2])>z0+size: continue
    if o['t']=='b':
        for r in g:
            if len(r)>=6: d.polygon(P(r),fill=(80,120,200,70),outline=(80,120,220,150))
    elif o['t']=='w' and not o.get('u'):
        for r in g: d.line(P(r),fill=(240,210,60,170) if o['h'] not in('footway','path','steps','cycleway') else (120,220,90,170) if o['h']!='steps' else (255,90,255,220),width=2)
    elif o['t']=='r':
        for r in g: d.line(P(r),fill=(0,0,0,220),width=2)
COL=[(255,140,0),(255,40,40),(255,90,200),(160,80,255),(150,150,255),(255,255,255),(0,200,60),(0,220,220),(0,160,220),(0,255,160),(200,200,60),(170,170,170),(230,230,120),(120,160,80),(40,120,255),(255,0,255)]; MC=[None,(40,120,255),(0,0,0),(60,60,60),(255,0,255),(120,120,160),(120,160,80)]
for l in D['lines']:
    c=MC[l['mark']] if l['mark'] else COL[l['kind']]; q=P(l['p']); d.line(q,fill=c+(255,),width=3 if l['H']>=2 else 2)
    m=len(q)//2; (ax,ay),(bx,by)=q[m-1],q[m]; L=math.hypot(bx-ax,by-ay) or 1; mx=(ax+bx)/2; my=(ay+by)/2; d.line([(mx,my),(mx+(by-ay)/L*7,my-(bx-ax)/L*7)],fill=c+(255,),width=1)
for o in D['open']: a,b=(o[0]-x0)*k,(o[1]-z0)*k; w=max(3,o[3]*k/2); d.ellipse([a-w,b-w,a+w,b+w],outline=(255,255,0,255),width=2)
try: fo=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',11)
except Exception: fo=ImageFont.load_default()
for j,s in enumerate(D['sec']): a,b=(s['x']-x0)*k,(s['z']-z0)*k; d.line([(a-s['nx']*14*k,b-s['nz']*14*k),(a+s['nx']*14*k,b+s['nz']*14*k)],fill=(255,255,255,200),width=1); d.text((a+4,b+4),str(j+1),fill=(255,255,255,255),font=fo)
im.paste(Image.alpha_composite(base.convert('RGBA'),ov).convert('RGB'),(0,0)); d=ImageDraw.Draw(im)
for j,s in enumerate(D['sec']):
    ox=n+30; oy=j*150+8; W_=500; HH=122; v=[a for a in s['grid']+s['ground']+s['raster'] if a is not None and a==a]; lo=min(v)-0.3; hi=max(v)+0.3; sc=min(HH/(hi-lo),W_/28); X=lambda q:ox+(q+14)*W_/28; Y=lambda q:oy+HH-(q-lo)*sc
    d.rectangle([ox,oy,ox+W_,oy+HH],outline=(200,200,200)); L=s['look']; d.text((ox+2,oy+HH+2),f"{j+1}  foot {s['foot']:.1f} head {s['head']:.1f} (+{s['head']-s['foot']:.1f} m) run {s['run']:.2f}  {D['kinds'][s['kind']]}{' ['+D['marks'][s['mark']]+']' if s['mark'] else ''} | {D['mat'][L['material']]}, {D['top'][L['onTop']]}{' *' if L['given'] else ''}",fill=(0,0,0),font=fo)
    d.line([(X(a),Y(b)) for a,b in zip(s['d'],s['raster'])],fill=(150,150,150),width=1); d.line([(X(a),Y(b)) for a,b in zip(s['d'],s['ground'])],fill=(220,0,0),width=2)
    for a,b in zip(s['d'],s['grid']):
        if b is not None: d.ellipse([X(a)-1.5,Y(b)-1.5,X(a)+1.5,Y(b)+1.5],fill=(0,0,0))
im.save(out); K={}
for l in D['lines']: K[l['kind']]=K.get(l['kind'],0)+l['L']
print(out,im.size,'walls m',{D['kinds'][a]:round(b) for a,b in sorted(K.items(),key=lambda q:-q[1])},'openings',len(D['open']))
