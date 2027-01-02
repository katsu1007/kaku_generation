import json,math,sys
import numpy as np
from PIL import Image,ImageDraw
from collections import deque
S='/tmp/claude-0/s/071753046275/scratchpad'
d=json.load(open(sys.argv[1]));segs=d['segs'];faces=[f for f in d['faces'] if f['poly'] and len(f['poly'])>=3]
C=0.02; CAP=float(sys.argv[2]) if len(sys.argv)>2 else 0.8
xs=[s[0] for s in segs]+[s[2] for s in segs]; ys=[s[1] for s in segs]+[s[3] for s in segs]
X0,Y0,X1,Y1=min(xs)-.5,min(ys)-.5,max(xs)+.5,max(ys)+.5
W,H=int((X1-X0)/C)+1,int((Y1-Y0)/C)+1
cx=lambda x:(x-X0)/C; cy=lambda y:(Y1-y)/C
K=d['kinds'];gk=K['gk'];sg=K['sg']
import re
MODE=sys.argv[3] if len(sys.argv)>3 else 'a'
def isw(i):
  k=gk[sg[i]];m=re.match(r'PDF_C(\d+)_W(\d+)(_DASH)?',k)
  s=segs[i];L=math.hypot(s[2]-s[0],s[3]-s[1])
  if m and m.group(1)=='7' and int(m.group(2))>=3 and not m.group(3) and '家具' not in k: return True
  if k=='PDF_FILL||': return True
  if MODE=='b' and L>=1.2 and 'DASH' not in k and '寸法' not in k and 'ハッチ' not in k: return True
  return False
wall=np.array([isw(i) for i in range(len(segs))])
print('wall segs',wall.sum(),'of',len(segs))
bar=Image.new('L',(W,H),0);dr=ImageDraw.Draw(bar)
for i,s in enumerate(segs):
  if wall[i]: dr.line([(cx(s[0]),cy(s[1])),(cx(s[2]),cy(s[3]))],fill=255,width=2)
OP=[(o['a'],o['b']) for v in (d.get('open') or {}).values() for o in v]
for p,q in OP: dr.line([(cx(p[0]),cy(p[1])),(cx(q[0]),cy(q[1]))],fill=255,width=3)
ink=Image.new('L',(W,H),0);di=ImageDraw.Draw(ink)
for i,s_ in enumerate(segs):
  if 'DASH' in gk[sg[i]] or '寸法' in gk[sg[i]] or '通り芯' in gk[sg[i]]: continue
  di.line([(cx(s_[0]),cy(s_[1])),(cx(s_[2]),cy(s_[3]))],fill=1,width=1)
from scipy import ndimage as ndi
INK=ndi.uniform_filter(np.array(ink).astype(float),size=int(0.12/C))
DENSE=INK>float(sys.argv[5] if len(sys.argv)>5 else 0.35)
barA=(np.array(bar)>0)|DENSE
# face rasters
fid=np.full((H,W),-1,np.int32)
for k,f in enumerate(faces):
  im=Image.new('L',(W,H),0);ImageDraw.Draw(im).polygon([(cx(p[0]),cy(p[1])) for p in f['poly']],fill=1)
  if f['area']>=float(sys.argv[6] if len(sys.argv)>6 else 0.6) or f.get('name'): fid[np.array(im)>0]=k
capN=int(CAP/C)
from scipy import ndimage as ndi
R0=float(sys.argv[4]) if len(sys.argv)>4 else 0.4
r=int(R0/C)
yy,xx=np.ogrid[-r:r+1,-r:r+1];disk=(xx*xx+yy*yy)<=r*r
barD=ndi.binary_dilation(barA,structure=disk)
res={}
for k,f in enumerate(faces):
  own=(fid==k)
  if own.sum()<10: continue
  other=(fid>=0)&(fid!=k)
  free=~barD&~other
  seed=own&free
  if seed.sum()==0: continue
  # geodesic distance from face within free, capped
  dist=ndi.distance_transform_edt(~own)*C
  lab,n=ndi.label(free|own)
  R=np.zeros_like(own)
  ids=np.unique(lab[seed]); ids=ids[ids>0]
  comp=np.isin(lab,ids)
  # reach only within cap; if comp extends beyond cap -> leaks
  near=dist<=CAP
  R=comp&near
  leak=(comp&~near).any()
  allow=~barA&~other&(dist<=CAP+R0)
  G=ndi.binary_dilation(R,iterations=r+2,mask=allow)|R
  add=G&~own
  lab2,n2=ndi.label(add);acc=np.zeros_like(own)
  for j in range(1,n2+1):
    m=lab2==j;ar=m.sum()*C*C
    if ar<0.05: continue
    # component must not reach cap boundary
    if (dist[m]>CAP-0.05).any(): continue
    acc|=m
  if acc.sum(): res[f['no']]=(acc,acc.sum()*C*C)
for no,(a,ar) in sorted(res.items(),key=lambda t:-t[1][1]): print('face',no,'+',round(ar,2),'㎡')
np.save(S+'/acc.npy',np.array([0]))
# draw
import base64,io
img=Image.open(io.BytesIO(base64.b64decode(d['src'].split(',')[1]))).convert('RGBA')
a,b,c,dd,e,f0=d['img']['m']
ov=Image.new('RGBA',img.size,(0,0,0,0));D=ImageDraw.Draw(ov)
topx=lambda X,Y:((X-e)/a,(-Y-f0)/dd)
for f in faces:
  P=[topx(*p) for p in f['poly']];D.line(P+[P[0]],fill=(30,110,230,255),width=3)
for no,(acc,ar) in res.items():
  ys_,xs_=np.nonzero(acc)
  for y,x in zip(ys_[::1],xs_[::1]):
    X=X0+x*C;Y=Y1-y*C;p=topx(X,Y);q=topx(X+C,Y-C);D.rectangle([p,q],fill=(230,30,120,140))
D2=np.zeros((H,W,4),np.uint8);D2[DENSE]=(0,160,255,110)
img.alpha_composite(Image.fromarray(D2).resize(img.size)) if False else None
for i,s in enumerate(segs):
  if wall[i]: D.line([topx(s[0],s[1]),topx(s[2],s[3])],fill=(0,170,0,200),width=2)
Image.alpha_composite(img,ov).convert('RGB').crop((0,200,2500,2000)).save(S+'/proto.png')
