"""Blender botanical modules for Swan Lake. Metres, Z up. The browser consumes
the same twig meshes, branch sockets and transforms as the native scene."""
import bpy,math,random,numpy as np,json,os
from math import sin,cos,pi,sqrt
from mathutils import Vector as V, Matrix as M
from pathlib import Path
src=Path(__file__).resolve().parent
D=bpy.data;s=bpy.context.scene
rng=random.Random(827322)
rand=rng.uniform
def rgb(h):return np.array([(int(h[i:i+2],16)/255)**2.2 for i in (0,2,4)],dtype='f')
def rad(a,r,z):return V((r*cos(a),r*sin(a),z))
Z=V((0,0,1))
def rot(yaw,tilt,roll):return M.Rotation(yaw,3,'Z')@M.Rotation(-tilt,3,'Y')@M.Rotation(roll,3,'X')
class Mesh:
 def __init__(self):
  self.p=[];self.c=[];self.f=[];self.uv=[];self.lite=[];self.count=0
 def v(self,p,c,u,v):
  self.p.append(tuple(p));self.c.append(c);self.uv.append((u,v))
 def stem(self,pts,r,c,seg=5,coarse=False):
  base=len(self.p);sides=[rand(.78,1.17) for _ in range(seg)]
  axis=(pts[-1]-pts[0]).normalized()
  e=axis.orthogonal().normalized();length=0
  for i,(p,w) in enumerate(zip(pts,r)):
   tangent=(pts[min(len(pts)-1,i+1)]-pts[max(0,i-1)]).normalized()
   e=(e-e.dot(tangent)*tangent).normalized();q=tangent.cross(e)
   if i:length+=(p-pts[i-1]).length
   for j in range(seg):
    a=2*pi*j/seg
    self.v(p+(e*cos(a)+q*sin(a))*w*(.86+.14*sides[j]),c*(sides[j]*(.91+.12*i/len(pts))),j/seg,-1.-length)
    if i:
     l=base+i*seg+j;m=l+1 if j!=seg-1 else l+1-seg
     pair=[(l-seg,m-seg,m),(l-seg,m,l)]
     self.f+=pair
     if coarse:self.lite+=pair
 def leaf(self,p,dir,side,co):
  self.count+=1
  base=len(self.p);side=side-dir*side.dot(dir)/dir.length_squared
  n=dir.cross(side).normalized()
  if n.z<0:n=-n
  bend=(Z*rand(-.07,.27)+n*rand(-.17,.20))*dir.length
  self.v(p,co*.64,.5,0.)
  for k,t in enumerate((.24,.56,.815)):
   mid=p+dir*t+bend*(t*(1.-t)*3.75)
   half=side*[.75,1.,.64][k]+n*(side.length*.24*(t-.52))
   for j,c in [(-1,.87),(0,1.09),(1,.98)]:
    self.v(mid+half*j-n*(abs(j)*side.length*.26),co*(c*(.83+t*.29)),.5+.5*j,t)
   if k:
    for j in range(2):
     l=base+1+k*3+j
     self.f.extend([(l-3,l,l+1),(l-3,l+1,l-2)])
   else:self.f.extend([(base,base+1,base+2),(base,base+2,base+3)])
  self.v(p+dir,co*1.16,.5,1.)
  self.f.extend([(base+7,base+10,base+8),(base+8,base+10,base+9)])
 def build(self,name,mat):
  me=D.meshes.new(name);npmesh(me,np.array(self.p,'f'),np.array(self.f,'i'),np.array(self.c,'f'),np.array(self.uv,'f'))
  me.materials.append(mat)
  me['叶片数']=self.count
  return me
 def encode(self,me):
  def arr(a,scale):return np.rint(np.array(a)*scale).astype('i').ravel().tolist()
  normals=np.empty(3*len(self.p),'f');me.vertices.foreach_get('normal',normals)
  return dict(p=arr(self.p,4000),uv=arr(self.uv,512),c=arr(np.sqrt(self.c),255),n=arr(normals,127),f=arr(self.f,1),lite=arr(self.lite,1))
def npmesh(me,p,f,c,uv):
 p=np.ascontiguousarray(p,dtype='f');f=np.ascontiguousarray(f,dtype='i')
 me.vertices.add(len(p));me.vertices.foreach_set('co',p.ravel())
 me.loops.add(f.size);me.loops.foreach_set('vertex_index',f.ravel())
 me.polygons.add(len(f));me.polygons.foreach_set('loop_start',np.arange(0,f.size,3,dtype='i'))
 me.polygons.foreach_set('use_smooth',np.ones(len(f),dtype=bool))
 me.update(calc_edges=True)
 col=me.color_attributes.new(name='叶色',type='BYTE_COLOR',domain='POINT')
 col.data.foreach_set('color',np.column_stack((np.clip(c,0,1),np.ones(len(p),'f'))).astype('f').ravel())
 tex=me.attributes.new('叶脉',type='FLOAT_VECTOR',domain='POINT')
 tex.data.foreach_set('vector',np.column_stack((uv,np.zeros(len(p),'f'))).astype('f').ravel())
# A branchlet grows in local +X. The side shoots rotate around the stem.
def sprig(i):
 b=Mesh();will=i>=6;light=i in [2,3];small=i in [4,5]
 palette=['456529','638232','789338','547530','344e23','91a844'] if not will else ['608538','83a04a','9cae48','65823c']
 if light:palette=['526528','789043','6e8d37','96a343','405f29']
 if small:palette=['5b632e','7d7834','8a8545','616730','626e38']
 tone=rgb('706039')
 span=rand(.66,.76)
 def spine(t):return V((span*t,.046*sin(4.3*t),.12*sin(t*2.8)-(.22 if will else .065)*t*t))
 b.stem([spine(j/5) for j in range(6)],[.008,.0068,.0054,.0041,.0024,.0007],tone,4)
 for j in range(10 if not will else 8):
  t=.06+.085*j;axis=spine(t)
  sign=(-1 if j%2 else 1)
  vec=V((rand(.12,.26),sign*rand(.13,.35)*(1-.54*t),rand(-.12,.22)))*(.94 if small else 1.)
  if j%4==1:vec.z+=.12
  if will:vec.z-=.20
  def shoot(r):return axis+vec*r+rad(.7,.024,.062)*sin(pi*r)
  b.stem([axis,shoot(.38),shoot(.71),shoot(1.)],[.0038,.0025,.0017,.0005],tone*.8,3)
  co=rgb(rng.choice(palette))
  for k in range(9 if not small else 7):
   r=.12+.107*k;origin=shoot(r);a=math.atan2(vec.y,vec.x)+(-1 if k%2 else 1)*rand(.66,1.64)
   if k==8:a=math.atan2(vec.y,vec.x)
   l=rand(.083,.148)*(1.34 if will else .77 if small else 1.)
   tilt=rand(-.64,.76)-(.87 if will else .11)
   dr=rad(a,l*cos(tilt),l*sin(tilt))
   n=dr.normalized().cross(Z).normalized();side=n*cos(tilt*.72)+dr.normalized().cross(n)*rand(-.91,.92)
   c=co*.48+rgb(rng.choice(palette))*.52
   b.leaf(origin,dr,side.normalized()*(l*rand(.17,.255)*(.34 if will else 1.)),c*rand(.72,1.18))
 return b
def grow(style,variant):
 wood=Mesh();sockets=[]
 lean=rad(rand(0,6.28),rand(.13,.42),0);sparse=style==2;bare=style==3;will=style==4
 # IMG 9823: short clear stem with rising forks. IMG 9807: spreading camphor canopy.
 fork=[1.54,1.8,.99,.92,1.38][style]*rand(.9,1.06)
 r0=[.156,.14,.112,.118,.145][style]
 col=rgb(['726451','766850','725e48','6b5d4e','655239'][style])
 phase=rand(0,6.28)
 def axis(t):return lean*t*.34+rad(phase+2.1*t,.046*sin(t*3.1),t*fork)
 column=[V((0,0,-.24)),V((0,0,.045))]+[axis(t) for t in (.16,.35,.56,.78,1.)]
 wood.stem(column+[axis(1.)+V((0,0,.11))],[r0*q for q in (1.52,1.36,1.09,1,.96,.92,.84,.32)],col,14,True)
 for j in range(8):
  a=j*2.399+phase+.23*sin(7.4*j+phase)
  pull=.56+.29*cos(j*1.72+phase)
  wood.stem([axis(.21),rad(a,r0*.92,.087*pull),rad(a+.095,r0*1.46,.029*pull),rad(a+.21,r0*rand(2.9,4.7)*(.59+.37*pull),-.106)],[r0*q for q in (.48,.58,.33,.042)],col*.81,6)
 count=[8,7,6,6,8][style]
 width=[1.8,1.45,1.56,1.67,2.01][style]*rand(.91,1.14)
 for j in range(count):
  a=j*2.399+phase+rand(-.27,.27)
  # Multiple co-dominant leaders rather than a cone of radial spokes.
  t=j/(count-1);p=axis(.79+.205*t)
  ht=([3.56,3.47,4.04,4.48,3.32][style]*((.36+.64*t**.84) if not sparse else (.52+.48*t)))*rand(.88,1.12)
  reach=width*(1.-.89*t**2)*rand(.75,1.16)
  v=rad(a,reach,ht)+lean*(.3+t)
  def primary(l):return p+v*l+rad(a+1.57,.13*sin(l*4.5),-.31*sin(l*3.14))+rad(a,-.13*sin(pi*l),.22*sin(l*5.5))
  inc=[primary(l/7) for l in range(8)]
  thick=r0*(.38+.31*t)
  inc[0]=inc[0]-Z*.045
  wood.stem(inc,[thick*q for q in [1,.94,.76,.63,.49,.38,.22,.089]],col,8,True)
  armCount=6 if not will else 7
  for k in range(armCount):
   f=.27+.68*k/(armCount-1)
   u=primary(f);az=a+(-1 if k%2 else 1)*rand(.57,1.69)
   h=rand(.26,.74)+(.36 if sparse or bare else 0.)
   to=rad(az,rand(.39,.94)*(1.-.38*t),h)
   if will:to.z-=.31
   def arm(l):return u+to*l+rad(az-1.87,.09*sin(4.85*l),-.111*sin(l*3.2))
   wood.stem([u,arm(.24),arm(.53),arm(.74),arm(1.)],[.033,.028,.021,.013,.0053],col,5,k%2==0)
   for q in range(4 if not sparse else 3):
    p0=arm(.31+.219*q);yaw=az+(1 if q%2 else -1)*rand(.42,1.44)
    tilt=rand(-.39,.78)+.38*t+(.26 if sparse else 0)
    if will:tilt-=.66
    q0=rad(yaw,rand(.16,.36),rand(.04,.34)+(.12 if sparse else 0))
    p1=p0+q0
    wood.stem([p0,p0+q0*.52+rad(yaw+.96,.053,-.02),p1],[.013,.008,.004],col,4)
    if bare or (sparse and rand(0,1)<.29):
     for r in range(4):
      m=p0.lerp(p1,.44+.16*r)
      d=rad(yaw+r*2.38,rand(.1,.25),rand(.09,.46))
      wood.stem([m,m+d*.44+rad(yaw,.04,.041),m+d],[.006,.003,.0006],col*.8,3)
     continue
    ty=rng.choice([6,7] if will else [4,5] if sparse else [0,1,2,3])
    if will:tilt=rand(-1.36,-.53)
    # Matrix is the shared socket transform, including gravity and variance.
    mat=rot(yaw,tilt,rand(-.72,.72)) * rand(.77,1.22)
    exposure=.49+.52*min(1.,(p1.z-1.4)/3.68)+.083*sin(4.2*a)
    sockets.append((p1,mat,ty,exposure*rand(.81,1.18)))
 return wood,sockets
def organic(label,kind):
 ma=D.materials.new(label)
 ma.use_nodes=True
 t=ma.node_tree;t.nodes.clear()
 def node(typ,x,y,name):
  a=t.nodes.new('ShaderNode'+typ);a.label=name;a.location=(x,y);return a
 def wire(to,fr):
  if isinstance(fr,bpy.types.NodeSocket):t.links.new(fr,to)
  else:to.default_value=fr
 def mathnode(k,x,y,a,b,tag):
  m=node('Math',x,y,tag);m.operation=k;wire(m.inputs[0],a);wire(m.inputs[1],b)
  return m.outputs[0]
 def scale(c,v,x,y,tag):
  a=node('VectorMath',x,y,tag);a.operation='SCALE';wire(a.inputs[0],c);wire(a.inputs['Scale'],v);return a.outputs[0]
 out=node('OutputMaterial',990,150,'着色')
 tint=node('VertexColor',-1380,200,'枝梢固有色');tint.layer_name='叶色';base=tint.outputs['Color']
 coord=node('TexCoord',-1400,-380,'树身坐标')
 if kind=='wood':
  mul=node('VectorMath',-1170,-380,'皮层纹向');mul.operation='MULTIPLY'
  wire(mul.inputs[0],coord.outputs['Object']);mul.inputs[1].default_value=(4.,4.,.53)
  noise=node('TexNoise',-915,-355,'树皮沟纹');wire(noise.inputs['Vector'],mul.outputs[0])
  noise.inputs['Scale'].default_value=6.8;noise.inputs['Detail'].default_value=4.8
  noise.inputs['Distortion'].default_value=.46
  patch=node('TexNoise',-923,517,'苔斑');wire(patch.inputs['Vector'],coord.outputs['Object'])
  patch.inputs['Scale'].default_value=5.;patch.inputs['Detail'].default_value=3.3
  groove=mathnode('POWER',-610,-250,noise.outputs['Fac'],1.56,'皴裂')
  height=mathnode('ADD',-412,-310,groove,patch.outputs['Fac'],'粗糙度')
  c=scale(base,mathnode('ADD',-210,-170,.21,height,'树皮色差'),-17,100,'树干漫反射')
 else:
  att=node('Attribute',-1190,-120,'叶面中线');att.attribute_name='叶脉'
  split=node('SeparateXYZ',-980,-180,'展叶方向');wire(split.inputs[0],att.outputs['Vector'])
  u,v=split.outputs[0],split.outputs[1]
  dif=mathnode('SUBTRACT',-730,-120,u,.5,'叶缘距离')
  dist=mathnode('ABSOLUTE',-534,-102,dif,0.,'中脉距离')
  vein=mathnode('LESS_THAN',-330,-80,dist,.024,'中脉')
  margin=mathnode('MULTIPLY',-120,-74,vein,.21,'中脉亮度')
  height=mathnode('ADD',106,-76,margin,1.15 if kind=='atlas' else 1.18,'蜡质叶面')
  c=scale(base,height,216,230,'叶色')
 if kind=='atlas':
  lit=node('Emission',550,240,'烘焙固有色');wire(lit.inputs['Color'],c)
  wire(out.inputs[0],lit.outputs[0])
 else:
  p=node('BsdfPrincipled',453,335,'树皮' if kind=='wood' else '蜡质表面')
  p.inputs['Roughness'].default_value=.8 if kind=='wood' else .53
  p.inputs['Specular IOR Level'].default_value=.21
  wire(p.inputs['Base Color'],c)
  # Low-order sky bounce fills the leaf underside in a dense crown.
  # The source follows daylight, and turns off below astronomical twilight.
  wire(p.inputs['Emission Color'],c)
  gain=p.inputs['Emission Strength']
  for j in range(49):
   sun=max(0.,sin((j*.5-6)*pi/12)+.11)
   gain.default_value=(.265 if kind=='leaf' else .128)*min(1.,sun*2.88)
   gain.keyframe_insert(data_path='default_value',frame=1+j*120)
  if hasattr(ma.cycles,'emission_sampling'):ma.cycles.emission_sampling='NONE'
  bump=node('Bump',191,-341,'表皮起伏')
  bump.inputs['Strength'].default_value=.54 if kind=='wood' else .23
  bump.inputs['Distance'].default_value=.021 if kind=='wood' else .0007
  wire(bump.inputs['Height'],height);wire(p.inputs['Normal'],bump.outputs['Normal'])
  final=p.outputs[0]
  if kind=='leaf':
   through=node('BsdfTranslucent',495,596,'叶背透日');wire(through.inputs[0],c)
   mix=node('MixShader',805,329,'正面反射 · 背面透光')
   mix.inputs[0].default_value=.27;wire(mix.inputs[1],final);wire(mix.inputs[2],through.outputs[0]);final=mix.outputs[0]
  wire(out.inputs[0],final)
 return ma
def atlas():
 bpy.ops.wm.read_factory_settings(use_empty=True)
 sc=bpy.context.scene
 sc.render.engine='CYCLES';sc.cycles.samples=6;sc.cycles.use_denoising=False
 sc.render.resolution_x=sc.render.resolution_y=1536;sc.render.resolution_percentage=100
 sc.render.film_transparent=True;sc.view_settings.view_transform='Standard';sc.view_settings.look='None'
 sc.render.image_settings.file_format='PNG';sc.render.image_settings.color_mode='RGBA'
 c=D.cameras.new('枝梢图集');c.type='ORTHO';c.ortho_scale=4.96
 cam=D.objects.new(c.name,c);sc.collection.objects.link(cam)
 sc.camera=cam;cam.location=(0,0,9)
 ma=organic('枝簇 · 漫反射','atlas')
 for i in range(8):
  me=sprig(i).build('枝簇 %02d'%i,ma)
  for k in range(2):
   a=D.objects.new(me.name,me);sc.collection.objects.link(a)
   a.rotation_euler.x=[-.76,.81][k]
   l=2*i+k
   a.location=((l%4-1.5)*1.24-.47,(l//4-1.5)*1.24,0)
 sc.render.filepath=str(src/'maps'/'sprigs.png')
 bpy.ops.render.render(write_still=True)
if os.getenv('CANOPY_ATLAS'):atlas()
def grove():
 group=D.collections.new('29 湖岸 · 阔冠与疏枝')
 s.collection.children.link(group)
 nms=['阔冠','高冠','疏枝','冬枝','垂枝']
 palette=organic('湖岸 · 叶脉与透射','leaf');trunk=organic('湖岸 · 纵纹树皮','wood')
 pack=dict(types=[],instances=[],sprigs=[])
 lib=[]
 for i in range(8):
  q=sprig(i);g=q.build('叶簇 · '+str(i),palette)
  pack['sprigs'].append(q.encode(g))
  lib.append([np.asarray(x) for x in [q.p,q.f,q.c,q.uv]]+[q.count])
  D.meshes.remove(g)
 variants=[(0,0),(0,1),(0,2),(0,3),(1,0),(1,1),(2,0),(2,1),(2,2),(3,0),(4,0)]
 models=[];hints=[]
 for idx,(sty,v) in enumerate(variants):
  b,sites=grow(sty,v)
  name=nms[sty]+' · '+str(v+1)
  wood=b.build('木质部 '+name,trunk)
  export=b.encode(wood)
  export['tips']=[]
  points=[];faces=[];colors=[];uvs=[];off=0;total=0;leaf=None
  for point,mat,kind,expo in sites:
   p,f,c,uv,count=lib[kind]
   # Each twig is a rigid local module. Branch positions, orientation and
   # chroma are stored explicitly so no procedural randomness differs at runtime.
   pos=p@np.array(mat).T+np.array(point)
   points.append(pos);faces.append(f+off);colors.append(c*expo);uvs.append(uv)
   off+=len(p);total+=count
   export['tips'].append([kind,round(expo,3)]+[round(float(x),5) for x in list(point)+list(np.array(mat).ravel())])
  if off:
   leaf=D.meshes.new('复叶 '+name)
   npmesh(leaf,np.vstack(points),np.vstack(faces),np.vstack(colors),np.vstack(uvs))
   leaf.materials.append(palette);leaf['叶片数']=total
  pack['types'].append(export)
  pts=np.array(b.p) if not off else np.vstack(points)
  hints.append((float(pts[:,2].max()),float(np.quantile(np.linalg.norm(pts[:,:2],axis=1),.98))))
  models.append((wood,leaf))
  print('TREE',idx,total,hints[-1],flush=True)
 old=[o for o in s.objects if o.type=='MESH' and o.data.materials and o.data.materials[0].name in ['BranchWood','LeafDetail','Leaves']]
 refs=sorted([o for o in old if o.data.materials[0].name=='BranchWood'],key=lambda o:tuple(o.location))
 assert len(refs)==186
 forms=json.loads((src/'scene.json').read_text())['treeForms'];total=0
 for i,o in enumerate(refs):
  x,y,z=o.location
  ox,oy,oz,sty,h=min(forms,key=lambda a:(a[0]-x)**2+(a[1]-y)**2)
  assert abs(ox-x)+abs(oy-y)<.003
  choices=[j for j,(a,v) in enumerate(variants) if a==sty]
  idx=rng.choice(choices)
  if abs(x-23.5)<.08 and abs(y-56.7)<.1:idx=1
  h0,w0=hints[idx]
  # Keep measured root positions and estimated crown heights. Vary crown
  # breadth independently, in particular at the western lawn and northern bend.
  broad=[.41,.302,.372,.36,.446][sty]
  scale=h/h0
  wide=min(scale*1.31,max(scale*.72,h*broad/w0))*rand(.94,1.07)
  wideY=wide*rand(.89,1.11)
  az=o.rotation_euler.z
  pack['instances'].append([idx,*[round(a,5) for a in (x,y,z,wide,wideY,scale,az)]])
  for j,mesh in enumerate(models[idx]):
   if mesh is None:continue
   obj=D.objects.new(('%03d '%(i+1))+mesh.name,mesh);group.objects.link(obj)
   obj.location=o.location.copy();obj.rotation_euler.z=az;obj.scale=(wide,wideY,scale)
   if j:total+=mesh['叶片数']
 # Replace the three intersecting planes per tree in the first windbreak.
 # The original trunk rings recover the original planting positions and height.
 ring=D.objects['09_Bark'].data
 assert len(ring.vertices)%10==0
 forest=len(ring.vertices)//10
 assert forest*3==sum(len(D.objects[k].data.polygons) for k in ['09_CrownA','09_CrownB'])
 for num in range(forest):
  a,b=[sum((ring.vertices[num*10+t+j].co for j in range(5)),V())*.2 for t in (0,5)]
  idx=rng.choice([0,1,2,3,4,5])
  h=(b.z-a.z)/.48;h0,w0=hints[idx]
  wide=h*rand(.358,.47)/w0;wideY=wide*rand(.86,1.11)
  az=rand(0,2*pi);scale=h/h0
  pack['instances'].append([idx,*[round(m,5) for m in (*a,wide,wideY,scale,az)]])
  for j,mesh in enumerate(models[idx]):
   obj=D.objects.new('林带 %03d '%(num+1)+mesh.name,mesh);group.objects.link(obj)
   obj.location=a;obj.rotation_euler.z=az;obj.scale=(wide,wideY,scale)
   if j:total+=mesh['叶片数']
 for k in ['09_Bark','09_CrownA','09_CrownB']:D.objects.remove(D.objects[k],do_unlink=True)
 s['近岸林带']=forest
 print('windbreak',forest)
 for o in old:D.objects.remove(o,do_unlink=True)
 print('GROVE',len(refs),total,flush=True)
 (src/'shore-canopy.json').write_text(json.dumps(pack,separators=(',',':')))
 s['岸树数量']=len(refs);s['岸树叶片']=total
if not os.getenv('CANOPY_ATLAS'):grove()
