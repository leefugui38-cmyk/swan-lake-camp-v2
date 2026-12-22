"""Blender 5.3. Run only with --background --factory-startup."""
import bpy,math,random,json,csv,os,sys
from math import sin,cos,sqrt,atan2,pi,exp
from pathlib import Path
from mathutils import Vector as V
import numpy as np
assert bpy.app.background, "This builder runs in an isolated background process"
base=Path(__file__).resolve().parent;out=base.parent
bpy.ops.wm.read_factory_settings(use_empty=True)
D=bpy.data; C=bpy.context; S=C.scene; S.name='天鹅湖 · 西岸与环湖公路 | V1.2'
C.preferences.filepaths.save_version=0
S.render.fps=24;S.frame_start=1;S.frame_end=5760;S.frame_set(1);S.sync_mode='FRAME_DROP'
S.unit_settings.system='METRIC'; S.unit_settings.scale_length=1
S.render.engine='BLENDER_EEVEE';S.eevee.use_raytracing=True;S.eevee.taa_render_samples=32;S.eevee.taa_samples=12;S.cycles.transparent_max_bounces=96;S.view_settings.view_transform='AgX'
S.render.resolution_x=1600;S.render.resolution_y=900;S.render.resolution_percentage=100
random.seed(1217);R=random.uniform;pick=random.choice
materials={}; collections={};meshes={};meta={'rect':[6,9,66,59],'blocks':[],'trees':[],'deck':[9.65,18.5,17.5,47.5,2.56],'rocks':[]}
def group(name):
 global active
 active=name
 if name not in collections:
  co=D.collections.new(name);S.collection.children.link(co);collections[name]=co
 return collections[name]
def add(name,data):
 o=D.objects.new(name,data);collections[active].objects.link(o);return o
def rgb(h):return [((int(h[i:i+2],16)/255+.055)/1.055)**2.4 for i in (0,2,4)]
def mat(name,h,rough=.78,metal=0,tex=None,cut=False):
 m=D.materials.new(name);m.use_nodes=True;m.diffuse_color=(*rgb(h),1);t=m.node_tree
 bs=next(n for n in t.nodes if n.type=='BSDF_PRINCIPLED');bs.inputs['Base Color'].default_value=m.diffuse_color;bs.inputs['Roughness'].default_value=rough;bs.inputs['Metallic'].default_value=metal
 if tex:
  n=t.nodes.new('ShaderNodeTexImage');n.location=(-570,350);n.image=D.images.load(str(base/'maps'/tex),check_existing=True);t.links.new(n.outputs[0],bs.inputs['Base Color'])
  if cut:
   gate=t.nodes.new('ShaderNodeMath');gate.operation='GREATER_THAN';gate.inputs[1].default_value=.43;gate.location=(-290,-150)
   t.links.new(n.outputs[1],gate.inputs[0]);t.links.new(gate.outputs[0],bs.inputs['Alpha'])
 materials[name]=m;return m
for name,h in dict(Stucco='ece9dc',Trim='f8f7ed',Soffit='c1c0ac',Deck='b1a593',Plank='ab9880',Seam='5d5647',Dark='282b29',Curtain='aca99d',Shade='53564e',Cedar='714931',Wood='ba804a',Leather='92582b',Ridge='66675f',Curb='a5a59b',Stripe='e4dcc3',Wet='64533a',Hedge='365129',Bark='524433',Twig='847257',Seed='d1b573',Straw='b89b59',Reed='848038',Moss='7b803b',Clay='ab926a',Canvas='efe8d3',Canvas2='dbd1b4',Rope='d8bd87',Orange='bc6028',Olive='50603e',Green='52662e',Bolt='b5b2a4',Gold='dcaf6a',Stain='8b8266',Stem='6b6932',Glow='fff1b5',Mint='88a052').items():mat(name,h)
for name,c,r,m in [('Glass','283d41',.17,.4),('Alu','252b2b',.29,.57),('Steel','a3a6a1',.41,.51),('Lake','416368',.16,.33)]:mat(name,c,r,m)
for n,c,file,cut in [('Turf','749337','grass.jpg',0),('Sand','e4d6c0','bunker-sand-v2.jpg',0),('Asphalt','6d6d72','asphalt-grain.jpg',0),('Stone','918679','bank-limestone.jpg',0),('CrownA','4b6439','shore-camphor.png',1),('CrownB','526834','shore-broadleaf.png',1),('Thicket','49622d','shore-thicket.png',1),('Sedge','998354','reeds-scan.png',1),('Leaves','6a8230','leaves.png',1)]:mat(n,c,.94,0,file,cut)
class Batch:
 def __init__(self):self.v=[];self.f=[];self.uv=[]
 def push(self,pts,faces,uv=None):
  i=len(self.v);self.v.extend(pts);self.f.extend(tuple(i+j for j in f)for f in faces)
  if uv:self.uv.extend(uv)
def batch(m):return meshes.setdefault((active,m),Batch())
def flush():
 for (c,m),b in list(meshes.items()):
  if not b.v:continue
  group(c)
  me=D.meshes.new(m);me.from_pydata(b.v,[],b.f);me.update();me.materials.append(materials[m])
  ob=add(c[:2]+'_'+m,me)
  if b.uv:
   assert len(b.uv)==len(b.v),(c,m,len(b.uv),len(b.v))
   layer=me.uv_layers.new(name='UVMap')
   ix=np.empty(len(me.loops),np.int32);me.loops.foreach_get('vertex_index',ix);layer.data.foreach_set('uv',np.array(b.uv,np.float32)[ix].ravel())
  if m=='Stone':me.polygons.foreach_set('use_smooth',np.ones(len(me.polygons),dtype=bool))
 meshes.clear()
def quad(m,a,b,c,d,uv=None):batch(m).push([a,b,c,d],[(0,1,2,3)],uv)
def box(m,x,y,z,w,l,h,ang=0):
 a=cos(ang);b=sin(ang)
 batch(m).push([(x+a*i*w/2-b*j*l/2,y+b*i*w/2+a*j*l/2,z+k*h/2) for k in [-1,1]for i,j in [(-1,-1),(1,-1),(1,1),(-1,1)]],[(0,3,2,1),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)])
def rod(m,a,b,r,r2=None,k=7):
 a=V(a);b=V(b);n=(b-a).normalized();u=n.orthogonal().normalized();v=n.cross(u)
 pts=[p+rr*(u*cos(j*2*pi/k)+v*sin(j*2*pi/k))for p,rr in [(a,r),(b,r if r2 is None else r2)] for j in range(k)]
 fs=[(j,(j+1)%k,(j+1)%k+k,j+k)for j in range(k)]+[tuple(reversed(range(k))),tuple(range(k,2*k))]
 batch(m).push(pts,fs)
def card(m,x,y,z,w,h,ang,dx=0,dy=0):
 a=cos(ang)*w*.5;b=sin(ang)*w*.5
 quad(m,(x-a,y-b,z),(x+a,y+b,z),(x+a+dx,y+b+dy,z+h),(x-a+dx,y-b+dy,z+h),[(0,0),(1,0),(1,1),(0,1)])
def block(x1,y1,x2,y2):meta['blocks'].append([x1,y1,x2,y2])
def lerp(a,b,w):return a+(b-a)*w
def smooth(a,b,x):
 t=np.clip((x-a)/(b-a),0,1);return t*t*(3-2*t)
def interp(grid,x,y):
 x=np.clip(x,0,grid.shape[1]-1.00001);y=np.clip(y,0,grid.shape[0]-1.00001);i=x.astype(int);j=y.astype(int)
 return lerp(lerp(grid[j,i],grid[j,i+1],x-i),lerp(grid[j+1,i],grid[j+1,i+1],x-i),y-j)
site=json.loads((base/'park.json').read_text())
patch,sand=np.fromfile(base/'bunkers-v2.bin','<i2').reshape(2,217,205)*.01
relief=np.fromfile(base/'relief-v2.bin','<i2').reshape(191,205)*.01
lake=np.array(site['lake']);meta['lake']=lake.tolist()
def coast(y):
 a=lake[(lake[:,0]<85)&(lake[:,1]>-32)&(lake[:,1]<82)];a=a[a[:,1].argsort()]
 return np.interp(y,a[:,1],a[:,0])+.13*np.sin(y*1.47)+.09*np.cos(y*2.43)
def road(y):
 return 20.85+.026*(y-18)+.0055*np.maximum(y-18,0)**2+.32*np.sin((y-15)*.18)+.004*np.maximum(18-y,0)**2
def gauss(x,y,a,b,w,h):return np.exp(-((x-a)/w)**2-((y-b)/h)**2)
def land(x,y):
 gx=(x-17)*4;gy=(y-11)*4
 w=smooth(0,10,np.minimum(np.minimum(gx,204-gx),np.minimum(gy,216-gy)))
 elev=lerp(interp(relief,(x+130)/3,(y+274)/3),interp(patch,gx,gy),w)
 sdf=interp(sand,gx,gy)*w-(1-w)*5
 # Preserve the photo-derived bunker lips and the video-fused meadow instead of adding arbitrary mounds.
 # Ground to road ties are confined to the graded shoulder in grade.py.
 # Bench for the open arcade. Preserve a crowned bank beyond the north wall.
 pad=np.maximum(abs(x-13.55)-5.3,abs(y-32.5)-15.4)
 elev=lerp(2.155+.034*np.sin(.25*y),elev,smooth(0,4,pad))
 elev+=.62*gauss(x,y,14,52,6,3.1)+.49*gauss(x,y,9,12,6,5)
 # Threshold landing. grade.py applies the unified road profile below.
 elev=lerp(2.10,elev,smooth(0,1.2,np.maximum(abs(y-32.5)-1,abs(x-19.2)-.95)))
 bank=coast(y)-x
 ratio=smooth(-18,-2,y)*(1-smooth(66,78,y))*(1-smooth(77,92,x))
 shore=np.where(bank>0,.23*np.minimum(bank,1.4)+.072*np.maximum(bank-1.4,0),np.maximum(-1.8,bank*.46))
 elev=lerp(elev,shore,ratio*(1-smooth(1.35,4.8,bank)))
 return elev,sdf,bank
def axes(low,high,end0,end1):
 return np.r_[np.arange(end0,low-10,1.65),np.arange(low-10,low,.75)[:-1],np.arange(low,high+.01,.25),np.arange(high+.75,high+10,.75),np.arange(high+10,end1,1.65)]
xs=axes(3,70,-85,348);ys=axes(6,62,-186,167);X,Y=np.meshgrid(xs,ys);Z,SD,SH=land(X,Y)
exec((base/'grade.py').read_text())
def H(x,y):
 i=min(len(xs)-2,max(0,np.searchsorted(xs,x)-1));j=min(len(ys)-2,max(0,np.searchsorted(ys,y)-1))
 a=(x-xs[i])/(xs[i+1]-xs[i]);b=(y-ys[j])/(ys[j+1]-ys[j])
 return float(lerp(lerp(Z[j,i],Z[j,i+1],a),lerp(Z[j+1,i],Z[j+1,i+1],a),b))
def gridmesh():
 group('01 地形 · 照片反推双沙坑与缓坡')
 v=np.column_stack([X.ravel(),Y.ravel(),Z.ravel()]).astype('f')
 w=len(xs);a=np.arange(len(v)).reshape(X.shape)[:-1,:-1].ravel()
 f=np.stack([a,a+1,a+w+1,a+w],axis=1).astype('i')
 me=D.meshes.new('West Ground');me.from_pydata(v.tolist(),[],f.tolist());me.update()
 for name in ['Turf','Sand','Wet']:me.materials.append(materials[name])
 mask=(SD.ravel()[f].mean(1)>0).astype('i')
 mask[(SH.ravel()[f].mean(1)<.41)&(Y.ravel()[a]>-5)&(Y.ravel()[a]<70)&(X.ravel()[a]<76)]=2
 me.polygons.foreach_set('material_index',mask);me.polygons.foreach_set('use_smooth',np.ones(len(f),dtype=bool))
 for name,uv in [('UVMap',v[:,:2]*[.35,.51]),('Survey',np.stack([SD.ravel(),1-SH.ravel()],1))]:
  u=me.uv_layers.new(name=name);u.data.foreach_set('uv',np.asarray(uv[f.ravel()],np.float32).ravel())
 me.uv_layers.active_index=0;me.uv_layers[0].active_render=True
 add('Ground',me)
 # Extract west field and bunker mask at 0.25 m spacing.
 xx,yy=np.meshgrid(np.arange(6,66.01,.25),np.arange(9,59.01,.25));ii,jj=xs.searchsorted(xx),ys.searchsorted(yy);zz,ss=Z[jj,ii],SD[jj,ii]
 (base/'field.bin').write_bytes(np.rint(np.stack([zz,ss])*1000).astype('<i2').tobytes())
 meta['west']=[round(float(coast(y)),4) for y in np.arange(9,59.01,.125)]
gridmesh()
group('02 水面 · 环湖参考水线')
# A single plane is clipped by the terrain, also under the short bridge.
quad('Lake',(51,-163,0),(285,-163,0),(285,98,0),(51,98,0))


exec((base/'loop.py').read_text())
# One long raised white gallery in two bays, separated by an open passage.
group('04 白屋 · 平台和台阶')
box('Seam',13.98,32.5,2.395,9.07,30,.16)
box('Trim',18.45,32.5,2.45,.14,30,.19)
for y in np.arange(17.5,47.5,.25):
 box(pick(['Deck','Deck','Deck','Plank']),13.98,y+.125,2.522,9.02,.247,.076)
for y in np.arange(17.5,47.6,1.5):
 for x in [9.6,14,18.22]:box('Dark',x,y,2.17,.13,.12,.51)
 box('Soffit',18.53,y,2.46,.035,.054,.18)
for j in range(3):
 h=2.56-(j+1)*.115;box('Deck',18.7+j*.35,32.5,(h+2)/2,.36,2.20,h-2)
 box('Soffit',18.88+j*.35,32.5,h-.015,.026,2.21,.03)
# Guardrails with a clear landing at centre, tube sections and lower runners
for a,b in [(17.5,31.4),(33.6,47.5)]:
 block(18.32,a,18.54,b)
 rod('Trim',(18.445,a,3.45),(18.445,b,3.45),.029,k=10)
 for y in np.linspace(a,b,6):
  rod('Trim',(18.46,y,2.35),(18.46,y,5.39),.025,k=8)
  box('Steel',18.455,y,2.57,.11,.11,.024)
 for y in (a,b):rod('Trim',(18.42,y,2.53),(18.42,y,3.46),.022)
for y in [17.5,47.5]:
 block(9.42,y-.06,18.45,y+.06)
 rod('Trim',(9.5,y,3.45),(18.45,y,3.45),.026)
 for x in (9.54,12.45,15.4):rod('Trim',(x,y,2.45),(x,y,5.4),.025)
block(9.29,17.5,9.65,47.5)
for i,cy in enumerate([24.55,40.45]):
 group(('05' if i==0 else '06')+' 白屋 · '+('南翼' if i==0 else '北翼'))
 # Depth behind the glazing, solid piers, eaves, ventilated upper roof
 block(9.6,cy-5.99,16.71,cy+5.99)
 box('Stucco',10.08,cy,3.98,.27,11.96,2.84)
 box('Shade',14.84,cy,3.94,.15,11.6,2.73)
 box('Stucco',16.45,cy,5.12,.43,11.92,.46)
 box('Soffit',13.21,cy,5.376,7.55,12.38,.16)
 for sy in (-1,1):
  box('Stucco',13.37,cy+sy*5.88,3.98,6.68,.23,2.84)
  for x in [10.2,12.2,14.8,16.4]:box('Trim',x,cy+sy*6.025,3.99,.13,.08,2.85)
  for x in [11.5,14.05]:
   box('Alu',x,cy+sy*6.012,4.05,.47,.045,1.75)
   box('Glass',x,cy+sy*6.052,4.05,.365,.026,1.645)
  for j in range(24):box('Trim',10.68,cy+sy*6.045,3.05+.074*j,.64,.1,.031)
  box('Trim',13.31,cy+sy*6.18,5.91,7.67,.1,.116)
 for y in [-5.76,-2.37,.45,5.76]:
  box('Stucco',15.66,cy+y,3.8,1.97,.26,2.47)
  box('Trim',16.67,cy+y,3.75,.06,.22,2.36)
 for idx,(ya,yb,cnt,bottom) in enumerate([(-5.6,-2.5,3,3.17),(-2.23,.32,2,2.61),(.59,5.6,5,2.61)]):
  if bottom>3:box('Stucco',16.33,cy+(ya+yb)/2,2.89,.62,yb-ya,.665)
  top=4.90;half=(top+bottom)/2;length=yb-ya
  box('Glass',16.501,cy+(ya+yb)/2,half,.036,length,top-bottom)
  for a in np.linspace(ya,yb,cnt+1):box('Alu',16.558,cy+a,half,.115,.066,top-bottom+.055)
  for z in [bottom,top,4.55 if idx==2 else 4.86]:box('Alu',16.56,cy+(ya+yb)/2,z,.125,length+.1,.055)
  if idx==0:box('Trim',16.69,cy+(ya+yb)/2,bottom-.055,.36,length+.25,.1)
  if idx==1 or idx==2:
   for j in (-1,1):
    yy=cy+ya+length/cnt*(1 if idx==1 else 3)+j*.115
    rod('Steel',(16.716,yy,3.39),(16.716,yy,3.98),.012)
    for z in (3.42,3.95):rod('Steel',(16.54,yy,z),(16.716,yy,z),.012)
  if (i+idx)%2==0:
   for y in np.arange(ya+.04,yb-.02,.085):box('Curtain',16.1+.035*sin(y*33),cy+y,half,.05,.073,top-bottom)
 for y in np.linspace(-6,6,7):box('Trim',13.23,cy+y,5.67,7.69,.134,.43)
 for x in [9.63,16.82]:box('Trim',x,cy,5.875,.115,12.34,.14)
 box('Trim',13.255,cy,5.967,7.84,12.5,.093)
 for j in range(23):box('Soffit',13.255,cy+j*.54-5.94,6.021,7.80,.024,.03)
 # Pipe clamps, metal downspouts.
 for yy in [cy-5.64,cy+5.64]:
  rod('Soffit',(16.8,yy,2.55),(16.8,yy,5.43),.043,k=10)
  for z in (2.81,4.91):rod('Steel',(16.8,yy,z),(16.8,yy,z+.027),.051)
group('07 外廊 · 细部')
box('Stucco',10.1,32.5,3.98,.3,4,2.84)
box('Cedar',10.27,32.5,3.65,.10,1.35,2.18)
for y in [31.82,32.5,33.18]:box('Seam',10.341,y,3.65,.048,.05,2.2)
box('Steel',10.37,32.61,3.66,.06,.15,.032)
block(9.6,30.4,10.42,34.6)
box('Soffit',17.55,32.5,5.406,2.60,30.6,.119)
box('Trim',18.889,32.5,5.432,.1,30.69,.181)
for y in np.arange(17.5,47.6,1.5):
 box('Trim',17.6,y,5.32,2.42,.036,.068)
 box('Dark',17.6,y,5.252,.092,.092,.066);box('Glow',17.6,y,5.211,.073,.073,.017)
 rod('Bolt',(18.94,y,5.446),(18.96,y,5.446),.012)
for i in range(11):box('Trim',13.15,30.55+.39*i,5.32,6.24,.14,.26)
for y in [17.56,47.44]:
 box('Trim',13.22,y,5.41,7.68,1.08,.179)
# Landscaped under-window boxes and shrubs.
for cy in [24.55,40.45]:
 for beg,end in [(-5.65,-2.67),(1,3.15)]:
  block(16.6,cy+beg,17.19,cy+end)
  box('Ridge',16.91,cy+(beg+end)*.5,2.67,.57,end-beg,.22)
  for y in np.arange(cy+beg+.16,cy+end,.28):
   for a in [0,1.57,2.48]:card('Thicket',16.94+R(-.12,.12),y,2.71,.88,R(.39,.61),a)
# dark gravel drainage strip and vent cover
for i in range(1700):
 y=R(17.5,47.5);x=R(18.42,18.87)
 if abs(y-32.5)<1.11:continue
 h=H(x,y)+.009;u=R(.014,.06)
 batch(pick(['Shade','Ridge','Dark'])).push([(x-u,y,h),(x,y-u,h),(x+u,y,h),(x,y+u,h),(x,y,h+R(.013,.042))],[(0,1,4),(1,2,4),(2,3,4),(3,0,4)])
flush()


# Mixed tree architecture. Branches and root flares hold several independent leaf sprays.
exec((base/'plants.py').read_text())
group('08 林缘 · 樟树和落叶乔木')
def tree(x,y,size,lush=True,far=False):
 if np.linalg.norm(path[:,:2]-[x,y],axis=1).min()<2.24 or H(x,y)<.05:return
 if 53<x<61.8 and 98.6<y<104.6:y+=6.75
 close=np.linalg.norm(path[:,:2]-[x,y],axis=1).min()
 if not far or close<11.5:
  style=1 if (x+2*y)%7<2.1 else 0
  if not lush:style=2
  if 195<x<230 and y<-136 and not lush:style=3
  if 75<x<135 and 91<y<127:style=2 if y<116 else 1
  if y<7 and x<50:style=2 if x>9 else 1
  if x<20 and y>48:style=0
  individual(x,y,size,style);return
 if 0<x<320 and -158<y<144:meta['trees'].append([x,y,.17])
 z=H(x,y)-.06;root=V((x,y,z));r=R(.016,.025)*size
 top=root+V((R(-.08,.08)*size,R(-.08,.08)*size,size*.48))
 rod('Bark',root,top,r,r*.58,k=5)
 for a in [R(0,1),R(1.35,2.3),R(2.65,3.3)]:card(pick(['CrownA','CrownB']),top.x,top.y,z+.31*size,size*R(.65,1.17),size*.73,a)
for x,y,s,lush in [(16.2,11,8,1),(8.7,15.1,10,1),(12.7,8.4,9,1),(7.47,24,9,1),(7.9,36.4,8,1),(7.7,46.1,10,1),(14.9,54.7,8.9,1),(19.93,49.5,5.3,0),(23.5,56.7,6.2,1),(21.2,14.2,6.3,0),(4,28,9,1),(2,40,11,1),(5,51.4,8.5,1),(14,61.3,7.4,1)]:
 if x==21.2:x=18.45
 tree(x,y,s,lush)
for x,y in [(19.93,49.5),(18.45,14.2)]:
 for j in range(3):
  a=2*pi*j/3;u=x+cos(a)*1.03;v=y+sin(a)*1.03;rod('Wood',(u,v,H(u,v)),(x,y,H(x,y)+2.1),.032)
for j in range(85):
 y=R(9,59);x=R(6,7);z=H(x,y)
 for a in [1.31,2.2,.36]:card('Thicket',x,y,z-.1,R(1.3,2.4),R(.78,1.45),a)
# windbreak beyond white gallery 
for j in range(32):
 y=11+j*1.54;z=H(5.1,y);box('Hedge',5.08,y,z+.89,.12,1.58,2.75)
for j in range(15):
 x=5+j*1.42;y=56.+.29*j;z=H(x,y);box('Hedge',x,y,z+.75,1.55,.07,2.35,.2)
group('09 山脚 · 非步行区的树带和服务建筑')
def distpath0(x,y):return np.linalg.norm(path[:,:2]-[x,y],axis=1).min()
for j in range(46):
 x=R(-28,3);y=R(-26,99);tree(x,y,R(6.2,13),True,True)
for j in range(33):
 y=R(-62,6);x=road(y)-R(4,21);
 if distpath0(x,y)>3:tree(x,y,R(6,11),True,True)
for j in range(21):
 y=R(61,106);x=R(8,49);
 if distpath0(x,y)>3:tree(x,y,R(6,11),True,True)
for j in range(110):
 x=R(80,312);y=R(106,138) if j%3==0 else R(-165,-104)
 if x>155 and j%3!=0:y=R(-176,-155)
 if H(x,y)>.1:tree(x,y,R(4.5,10),True,True)
for j in range(38):tree(R(290,325),R(-116,106),R(4,9),True,True)
for x,y,dx,dy in [(15,-4,7,6)]:
 z=H(x,y);box('Stucco',x,y,z+1.42,dx,dy,3.18);box('Ridge',x,y,z+3.1,dx+1.3,dy+1,.32)
 box('Glass',x,y-dy/2-.01,z+1.57,dx-.9,.16,1.8)
 for u in np.arange(x-dx/2,x+dx/2,1.5):box('Trim',u,y-dy/2-.1,z+1.5,.104,.205,3.1)
# Fringe floodlights recorded in IMG_9805. 
group('10 草坪 · 双头场灯')
meta['floods']=[]
for x,y,h in [(54.5,57.8,11.8),(51,-12,11),(29,70,12),(91,99,13),(118,97,12),(126,-97,11),(186,76,13),(255,22,14),(206,-147,13),(41,-45,13)]:
 z=H(x,y);rod('Steel',(x,y,z-.12),(x,y,z+h),.113,.065,k=10);box('Steel',x,y,z+h-.04,.09,1.4,.105)
 for off in [-.52,.52]:
  box('Ridge',x,y+off,z+h-.1,.42,.52,.19);box('Glow',x,y+off,z+h-.212,.38,.46,.046)
 meta['floods'].append([x,y,z+h-.32])
 box('Soffit',x-.098,y,z+1.94,.24,.42,.68)
 if H(x,y)>.06:meta['trees'].append([x,y,.16])
flush()
# Western shore: limestone with a darker tidal band and arching leaves.
group('11 水线 · 岸石')
def rock(x,y,s,sy,h):
 z=max(-.15,H(x,y)-.06)
 a=R(-.6,.6);n=9;pts=[];uv=[];faces=[]
 for k,(wide,hh) in enumerate([(.74,-.55),(1,.12),(.82,.82),(.53,1.)]):
  for i in range(n):
   theta=2*pi*i/n;rad=wide*R(.85,1.13)
   u=s*cos(theta)*rad;v=sy*sin(theta)*rad
   zz=z+h*(hh+R(-.12,.13))
   pts.append((x+u*cos(a)-v*sin(a),y+u*sin(a)+v*cos(a),zz))
   if k:faces.append(((k-1)*n+i,(k-1)*n+(i+1)%n,k*n+(i+1)%n,k*n+i))
 faces.append(tuple(range(3*n,4*n)));batch('Stone').push(pts,faces,[(u*.72+z1*.35,v*.79+z1*.69) for u,v,z1 in pts])
 if s>.23 and (9<y<59 or (277<x<294 and -126<y<-110)):meta['rocks'].append([x,y,s*.8,sy*.8])
for c,n,amp in [(10,10,.48),(18,4,.37),(23,6,.5),(34,6,.48),(46,9,.58),(51,7,.57),(58,8,.63)]:
 for i in range(n):
  y=c+R(-1.87,1.91);x=float(coast(y))-R(-.69,.67)
  rock(x,y,R(.17,amp),R(.24,amp*1.6),R(.16,amp))
for i in range(170):
 y=R(8,60);x=float(coast(y))+R(-.38,.28);rock(x,y,R(.042,.12),R(.06,.185),R(.066,.135))
group('12 水线 · 芦苇与穗头')
for c,le in [(9.5,2.4),(14,1.3),(21.5,2),(31.3,2.6),(36,1.2),(45.5,1.15),(49,2.3),(54.8,2.3),(58,1.7)]:
 for i in range(int(le*3.4)):
  y=c+R(-le*.6,le*.6);x=float(coast(y))-R(.01,.88);z=H(x,y)-.047;h=R(.66,1.54)
  rush(x,y,h)
  if i%2==0:rush(x+.18,y+.24,h*.79)
# scatter small fallen leaves in canopy shade, with irregular accumulations along the curb
group('13 落叶和近草')
for j in range(2600):
 if j<1550:
  x,y,r=pick(meta['trees']);x+=R(-3.8,3.8);y+=R(-3.8,3.8)
 else:
  y=R(8,61);x=road(y)+pick([-1,1])*R(1.01,1.49)
 if 9.1<x<18.8 and 17<y<48:continue
 z=H(x,y)+(.072 if abs(abs(x-road(y))-1.31)<.08 else (.035 if abs(x-road(y))<1.26 else .008))
 a=R(0,pi);r=R(.016,.068);u=V((sin(a)*r,cos(a)*r,.007));v=V((cos(a)*r*.39,-sin(a)*r*.39,0));q=V((x,y,z))
 quad(pick(['Wood','Clay','Stain','Moss','Stem']),q+u,q-v,q-u,q+v)
for j in range(1600):
 y=R(8,60)
 x=road(y)+pick([-1,1])*R(1.38,1.67) if j%3 else float(coast(y))-R(.15,1.26)
 z=H(x,y)-.012
 for k in range(3):
  r=R(.023,.079);batch(pick(['Green','Moss','Mint'])).push([(x-.009,y,z),(x+.009,y+.012,z),(x+R(-r,r),y+R(-r,r),z+r)],[(0,1,2)])
flush()


# Four-point high-peaked stretch tent, from the west lawn photo sequence
group('14 西岸天幕 · 张拉布、拉绳及营具')
def canopy(cx,cy,scale,hero):
 z=H(cx,cy)+2.95*scale
 pole=(cx,cy,z)
 rod('Steel',(cx,cy,H(cx,cy)-.05),pole,.032*scale)
 if hero:meta['trees'].append([cx,cy,.06])
 for k in range(4):
  def patch(u,v):
   a=pi*(k+u)/2+pi/4;dif=abs(u-.5)*2
   r=v*scale*(1.63+1.23*dif**2.3)
   x=cx+r*cos(a);y=cy+r*sin(a)
   zz=lerp(z,H(x,y)+scale*(.25+1.37*(1-dif**2.5)),v**.75)-.19*scale*sin(pi*v)
   return (x,y,zz)
  n=14
  for j in range(n):
   for i in range(n):
    a,b=i/n,(i+1)/n;l,h=j/n,(j+1)/n
    if j==0:batch('Canvas').push([pole,patch(a,h),patch(b,h)],[(0,1,2)])
    else:quad('Canvas',patch(a,l),patch(a,h),patch(b,h),patch(b,l))
   rod('Canvas2',patch(j/n,1),patch((j+1)/n,1),.016*scale,k=5)
   rod('Canvas2',patch(0,j/n),patch(0,(j+1)/n),.014*scale,k=5)
  a,b,c=patch(0,1);x=cx+(a-cx)*1.18;y=cy+(b-cy)*1.18
  rod('Rope',(a,b,c),(x,y,H(x,y)+.08),.009*scale,k=5)
  rod('Cedar',(x,y,H(x,y)-.07),(x,y,H(x,y)+.16),.024*scale)
  if hero:meta['trees'].append([a,b,.10])
 if hero:
  h=H(cx+.67,cy)
  for j in range(7):box('Wood',cx+.42+j*.083,cy,h+.578,.08,1.08,.034)
  for sx in [.44,.90]:
   for sy in [-.44,.44]:rod('Alu',(cx+sx,cy+sy,H(cx+sx,cy+sy)-.01),(cx+sx,cy+sy,h+.578),.019)
  block(cx+.34,cy-.56,cx+1.02,cy+.56)
  for s in (-1,1):
   x=cx+.61;y=cy+s*1.1;hh=H(x,y)
   for d in [-.285,.285]:
    rod('Wood',(x+d,y-.28,hh-.035),(x+d,y+.28,hh+.51),.023)
    rod('Wood',(x+d,y+.28,hh-.035),(x+d,y-.28,hh+.51),.023)
    rod('Wood',(x+d,y+.2*s,hh+.3),(x+d,y+.34*s,hh+.82),.023)
    box('Wood',x+d,y,hh+.52,.065,.55,.043)
   box('Olive',x,y,hh+.371,.55,.49,.036)
   quad('Olive',(x-.27,y+.228*s,hh+.41),(x+.27,y+.228*s,hh+.41),(x+.27,y+.34*s,hh+.81),(x-.27,y+.34*s,hh+.81))
   block(x-.32,y-.3,x+.32,y+.3)
  for xx,yy in [(.68,-.37),(.53,.21)]:
   rod('Canvas',(cx+xx,cy+yy,h+.598),(cx+xx,cy+yy,h+.693),.044,.052,k=14)
   rod('Cedar',(cx+xx,cy+yy,h+.692),(cx+xx,cy+yy,h+.694),.044,k=14)
  for dz,r,ma in [(.6,.089,'Dark'),(.661,.068,'Glow'),(.84,.094,'Dark')]:
   rod(ma,(cx+.75,cy+.06,h+dz),(cx+.75,cy+.06,h+dz+(.18 if ma=='Glow' else .064)),r,.9*r,k=12)
  for i in [-1,1]:rod('Alu',(cx+.75+i*.076,cy+.06,h+.6),(cx+.75+i*.076,cy+.06,h+.86),.005)
canopy(42.6,18.65,1,True);canopy(49.8,5.3,.88,False);canopy(60,-14,1,False)
flush()
exec((base/'ringdetail.py').read_text())
exec((base/'finish.py').read_text())
exec((base/'distance.py').read_text())
exec((base/'planting.py').read_text())
exec((base/'swans.py').read_text())
S.frame_set(2041)
# Reference photo viewpoints from EXIF.
refs=[(9788,27.69,26.48,121.9),(9789,27.69,27.1,92.4),(9793,28.25,29.87,273.4),(9794,28.25,30.18,327.4),(9796,27.69,32.64,40.1),(9803,33.01,40.34,13.1),(9804,29.93,44.65,6.4),(9805,33.57,52.35,96.7),(9883,22.94,35.1,309.8)]
refs.extend([(9810,78.32,84.37,145.4),(9809,62.94,94.84,125.3),(9869,213.43,-142.87,286),(9853,281.96,-117.93,312.7)])
meta['refs']=refs
meta['sunpath']={'latitude':25,'seconds':240,'start':8.5}
(base/'scene.json').write_text(json.dumps(meta,ensure_ascii=False,default=float))
print('EXPORT',len(S.objects),'triangles',sum(len(o.data.loop_triangles) for o in S.objects if o.type=='MESH'))
bpy.ops.export_scene.gltf(filepath=str(out/'Web'/'WestBank.glb'),export_format='GLB',export_animations=False,export_current_frame=True,export_gpu_instances=True,export_vertex_color='MATERIAL',export_yup=True,export_cameras=False,export_lights=False,export_apply=True,export_image_format='AUTO')
# World lighting with source panorama direction (X east, Y north).
world=S.world=D.worlds.new('湖岸全景');world.use_nodes=True
t=world.node_tree;n=t.nodes.new('ShaderNodeTexEnvironment');n.image=D.images.load(str(base/'maps/north-sky.jpg'))
bg=next(k for k in t.nodes if k.type=='BACKGROUND');bg.inputs[1].default_value=.88
tex=t.nodes.new('ShaderNodeTexCoord');mapping=t.nodes.new('ShaderNodeMapping');mapping.inputs['Rotation'].default_value[2]=-pi/2
t.links.new(tex.outputs['Generated'],mapping.inputs[0]);t.links.new(mapping.outputs[0],n.inputs[0]);t.links.new(n.outputs[0],bg.inputs[0])
group('15 日光与检查视点')
sun=D.lights.new('斜阳','SUN');sun.energy=2.25;sun.color=(1,.88,.71);sun.angle=.13
lt=add('Sun',sun);lt.rotation_euler=V((.85,.45,-.67)).to_track_quat('-Z','Y').to_euler()
def camera(name,xyz,look,lens=23):
 c=D.cameras.new(name);c.lens=lens;c.clip_end=2400;c.display_size=.45
 o=add(name,c);o.location=xyz;o.rotation_euler=(V(look)-V(xyz)).to_track_quat('-Z','Y').to_euler();return o
S.camera=camera('西岸 · 观天鹅',(57.45,26.8,1.24),(61.8,26.8,.32),38)
camera('西岸 · 草坪望湖',(28.7,34.2,H(28.7,34.2)+1.61),(50,27,1.88))
camera('白屋 · 向北',(25.6,21,3.92),(17.2,35,3.67))
camera('临水 · 向南',(55.5,34.1,H(55.5,34.1)+1.61),(61,21,1.5))
camera('东岸 · 向西观日落',(284,-118,H(284,-118)+1.61),(260,-111,.48),26)
camera('南岸 · 低栏桥',(221,-143.6,2.25),(207,-143,.89))
camera('北岸 · 码头',(86,74,3),(73,88,2))
camera('北岸 · 山脊复核',(32,28,10.3),(74.5,89.6,8.1),44)
camera('南岸 · 北望主峰',(115.25,-86.22,H(115.25,-86.22)+1.61),(143,-14,3.41),26.9)
camera('西岸 · 芦苇穗',(float(coast(29.15))-1.33,29.15,H(float(coast(29.15))-1.33,29.15)+1.31),(float(coast(31.2))+.46,31.2,.82),35)
camera('西岸 · 枝叶',(22.48,51.75,H(22.48,51.75)+1.65),(23.8,56.6,4.46),29)
camera('北岸 · 咖啡亭与道路',(58.5,93.7,2.54),(56.67,101.5,2.35))
camera('环湖 · 鸟瞰',(158,-242,405),(158,-21,0),29)
camera('西岸 · 轴测鸟瞰',(87,-25,69),(34,32,0),38)
refgrp=group('16 实拍机位 · 估计值 | 底图关闭')
for num,x,y,a in refs:
 z=H(x,y)+1.61;theta=math.radians(a)
 cam=camera('IMG_%d'%num,(x,y,z),(x+sin(theta)*10,y+cos(theta)*10,z-.83),27.06)
 im=D.images.load(str(base/'photos'/(str(num)+'.jpg')));im.use_fake_user=True
 cam.data.show_background_images=False;plane=cam.data.background_images.new();plane.image=im;plane.alpha=.48;plane.display_depth='FRONT';plane.frame_method='FIT'
 cam['位置说明']='手机定位，非控制点。方位取自磁罗盘，俯仰和视高为初值。'
refgrp.hide_render=True;refgrp.hide_viewport=True
S['北岸远景']='IMG_9878 主峰，IMG_9879 右侧谷口，IMG_9881 建筑材料。';S['工作区']='X 6–66，Y 9–59，米。外围为环湖公路、南岸石桥与北岸咖啡屋。';S['数据']='20261205/02 现场照片和 V2 估算地形，非测绘成果。'
exec((base/'materials.py').read_text())
exec((base/'daylight.py').read_text())
S.frame_set(2041)
for im in D.images:
 if im.source=='FILE' and im.has_data==False:im.reload()
 if im.source=='FILE':im.pack()
for a in C.screen.areas:
 if a.type=='VIEW_3D':
  sp=a.spaces.active;sp.clip_end=2500;sp.overlay.show_overlays=False;sp.shading.type='MATERIAL';sp.shading.use_scene_world=True;sp.shading.use_scene_lights=True;sp.shading.studiolight_background_blur=0.0;sp.shading.studiolight_background_alpha=1.0
  sp.region_3d.view_location=(30,33,1.8);sp.region_3d.view_distance=43;sp.region_3d.view_rotation=V((-34,16,-20)).to_track_quat('-Z','Y');sp.shading.type='RENDERED';sp.region_3d.view_perspective='CAMERA';sp.region_3d.view_camera_zoom=9
bpy.ops.wm.save_as_mainfile(filepath=str(out/'天鹅湖_V1.2.blend'),compress=True)

