"""Original procedural park vegetation. Shared meshes with local coordinates in metres."""
plant_rng=random.Random(32973)
uplant=plant_rng.uniform
def colormaterial(key):
 ma=mat(key,'ffffff',.87)
 nd=ma.node_tree;shader=next(n for n in nd.nodes if n.type=='BSDF_PRINCIPLED')
 c=nd.nodes.new("ShaderNodeVertexColor");c.layer_name='Tint';c.location=(-470,390)
 nd.links.new(c.outputs[0],shader.inputs['Base Color'])
 shader.inputs['Specular IOR Level'].default_value=.18
 return ma
for k in ['BranchWood','LeafDetail','ReedBlade','Plume','GrassTip']:colormaterial(k)
class Grow:
 def __init__(self):self.p=[];self.f=[];self.c=[];self.leaves=0
 def vert(self,p,co,w=1):
  self.p.append(tuple(p));self.c.append((*[min(1,v*w) for v in co],1.))
 def skin(self,name,material,smooth=False):
  if not self.p:return None
  me=D.meshes.new(name);me.from_pydata(self.p,[],self.f);me.update()
  me.materials.append(materials[material])
  c=me.color_attributes.new(name='Tint',type='BYTE_COLOR',domain='POINT')
  c.data.foreach_set('color',np.asarray(self.c,dtype='f').ravel())
  me.color_attributes.active_color=c
  if smooth:me.polygons.foreach_set('use_smooth',np.ones(len(self.f),dtype=bool))
  me['单片数量']=self.leaves
  return me
 def stem(self,points,widths,co,count=4):
  # Tapered trunk and projecting root flares, longitudinal bark strips.
  i=len(self.p);shades=[uplant(.51,1.19) for _ in range(count)]
  w=(points[-1]-points[0]).normalized();u=w.orthogonal().normalized();v=w.cross(u)
  for k,(p,r) in enumerate(zip(points,widths)):
   for j in range(count):
    a=2*pi*j/count
    self.vert(p+r*(u*cos(a)+v*sin(a)),co,shades[j]*(1 if k else .7))
    if k:
     q=i+k*count+j;qn=i+k*count+(j+1)%count
     self.f.append((q-count,qn-count,qn,q))
 def leaf(self,p,d,width,co,tilt=0):
  i=len(self.p);self.leaves+=1
  u=V((-d.y,d.x,0)).normalized();v=d.normalized().cross(u)
  side=width*(u*cos(tilt)+v*sin(tilt));mid=p+d*.44
  for a,b in [(p,.52),(mid-side,.86),(mid+v*width*.24,1.08),(mid+side,.76),(p+d+v*width*.082,1.29)]:
   self.vert(a,co,b)
  self.f.extend([(i,i+1,i+2),(i,i+2,i+3),(i+2,i+1,i+4),(i+2,i+4,i+3)])
 def ribbon(self,p,a,r,h,loss,width,co,num=5):
  self.leaves+=1;start=len(self.p);twist=uplant(-1.05,1.05)
  for j in range(num+1):
   t=j/num
   q=p+V((cos(a)*r*t*(.57+.43*t),sin(a)*r*t*(.57+.43*t),t*(h-loss*t*t)))
   side=V((-sin(a+t*twist),cos(a+t*twist),twist*t))*(width*(1-.94*t*t)*(.63+.39*sin(t*3.14)))
   self.vert(q-side,co,.46+.94*t);self.vert(q+side,co,.31+.68*t)
   if j:
    i=start+2*j;self.f.append((i-2,i-1,i+1,i))
Rad=lambda a,r,h:V((r*cos(a),r*sin(a),h))
pltypes=['阔冠','高冠','疏叶','冬枝','垂枝']
species={}
meta['treeForms']=[];meta['reedClumps']=[]
def plantmesh(geo,p,scale,angle):
 if not geo:return
 o=add(geo.name,geo);o.location=p;o.rotation_euler.z=angle;o.scale=scale
def proto(style):
 # Six metre reference tree with species-specific branch angles and crown density.
 trunk=Grow();leaves=Grow();fills=[];col=rgb('64594a')
 sparse=style in [2,3];bare=style==3
 radius=[2.11,1.54,1.79,1.80,2.28][style]
 baseh=[1.61,2.12,1.35,1.61,1.5][style]
 high=5.47
 lean=Rad(uplant(0,6.283),uplant(.17,.37),0)
 axis=[V((-.055,0,-.21)),V((0,0,.15)),V((.065,-.023,.78)),V((-.025,.05,baseh)),V((.09,.024,3.19)),V((.17,-.18,4.45)),V((.33,.11,high))]
 axis=[v+lean*(v.z/4) for v in axis]
 trunk.stem(axis,[.21,.135,.118,.10,.079,.044,.009],col,13)
 for j in range(7):
  a=j*2.399;trunk.stem([axis[2]*.43,Rad(a,.17,.071),Rad(a,uplant(.28,.56),-.065)],[.064,.061,.015],col,5)
 count=[16,15,11,10,15][style]
 palette=[rgb(c) for c in (['697638','516630','817c3b','5e732e','42582c'] if style!=4 else ['829639','6e883e','96a54a'])]
 for j in range(count):
  t=(j+.18)/count;a=j*2.399+uplant(-.32,.32)
  h=baseh+(5.07-baseh)*t
  start=next(lerp(p,q,(h-p.z)/(q.z-p.z)) for p,q in zip(axis,axis[1:]) if p.z<=h<=q.z)
  reach=radius*(1-t**1.78)*uplant(.81,1.12)
  tip=start+Rad(a,reach,uplant(.84,1.74)*(1-t*.72)+(.72 if sparse and j%2 else 0))
  knee=lerp(start,tip,.53)+Rad(a+.71,.19,-.045)
  trunk.stem([start,knee,tip],[.06-.024*t,.032,.011],col,6)
  for k in range(5):
   b=a+(-1 if k%2 else 1)*uplant(.28,1.26);q=lerp(knee,tip,k/5)
   v=q+Rad(b,uplant(.29,.77),uplant(.24,.83));m=lerp(q,v,.52)+Rad(b-.92,.14,-.044)
   trunk.stem([q,m,v],[.021,.012,.004],col)
   if not bare and (not sparse or k%2==0):
    fills.append((v,b,1.24 if style==0 else 1.06 if style==1 else .68 if sparse else .98))
   for l in range(4):
    g=b+(l-1.5)*.77
    v0=lerp(m,v,.15+.25*l);v1=v0+Rad(g,uplant(.2,.56),uplant(.12,.48))
    if style==4:v1.z-=uplant(.58,1.42)
    trunk.stem([v0,v1],[.008,.0018],col,3)
    if bare or (sparse and uplant(0,1)<.56):
     for w in [-1,1]:
      p=lerp(v0,v1,uplant(.39,.77));trunk.stem([p,p+Rad(g+w*.96,.185,uplant(.18,.43))],[.0034,.0008],col,3)
     continue
    # Opposite pairs along the actual twig. Each folded blade has a midrib and tapered tip.
    for m0 in range(10 if style!=4 else 15):
     p=lerp(v0,v1,(m0+1)/15 if style==4 else (m0+1)/10)
     phi=g+(-1 if m0%2 else 1)*uplant(.56,1.86);length=uplant(.116,.207)
     d=Rad(phi,length,uplant(-.105,.115))
     if style==4:d.z=-uplant(.102,.235)
     leaves.leaf(p,d,length*(.305 if style!=4 else .094),plant_rng.choice(palette),uplant(-1.14,1.14))
 nm=pltypes[style]
 return (trunk.skin('Trunk_'+nm,'BranchWood',True),leaves.skin('Leaves_'+nm,'LeafDetail'),fills)
def individual(x,y,size,style):
 var=style+5 if style in (0,1,2) and (x-y)%4>2.2 else style
 if var not in species:species[var]=proto(style)
 trunk,leaf,fills=species[var]
 z=H(x,y);p=V((x,y,z));a=uplant(0,2*pi);h=size/6;w=h*uplant(.77,1.14)
 scale=(w,w,h)
 plantmesh(trunk,p,scale,a);plantmesh(leaf,p,scale,a)
 meta['treeForms'].append([round(x,3),round(y,3),round(z,3),style,round(size,2)])
 meta['trees'].append([x,y,max(.12,w*.14)])
 # Behind the 3D outer leaves use porous sprays, never whole photographed trees.
 for v,b,r in fills:
  q=p+V((w*(cos(a)*v.x-sin(a)*v.y),w*(sin(a)*v.x+cos(a)*v.y),v.z*h))
  for t in [a+b+.17,a+b+1.85]:
   l=r*w*uplant(.72,1.33)
   card('Leaves',q.x,q.y,q.z-l*.63,l*1.19,l,t,uplant(-.22,.22),uplant(-.22,.22))
def grow_reed(i):
 blades,ears=Grow(),Grow()
 colors=[rgb(v) for v in (['9b9a53','998449','aa9356','b6985e','79783e'] if i!=1 else ['736e31','8b8947','749044','627437','83934f'])]
 for j in range(39):
  a=uplant(0,6.2832);p=Rad(a,uplant(.013,.23),-.066)
  blades.ribbon(p,a,uplant(.12,.59),uplant(.49,1.03),uplant(.16,.47),uplant(.009,.021),plant_rng.choice(colors))
 for j in range(13):
  a=j*2.4;h=uplant(.68,1.28);r=uplant(.085,.28)
  root=Rad(a,uplant(.05,.238),-.074)
  end=root+Rad(a,r,h)+V((.083,-.04,0));knee=lerp(root,end,.56)-Rad(a,.049,.015)
  blades.stem([root,knee,end],[.008,.006,.0026],rgb('af9058'),4)
  for k in range(6):
   v=lerp(root,knee,k/3) if k<3 else lerp(knee,end,(k-3)/3)
   blades.ribbon(v,a+k*2.913,uplant(.22,.46),uplant(.22,.38),uplant(.09,.39),uplant(.011,.023),plant_rng.choice(colors))
  if j%3!=1:
   top=end+Rad(a,.087,uplant(.16,.32))+V((.079,-.032,0))
   ears.stem([end,top],[.005,.001],rgb('dcc397'),3)
   for k in range(27):
    q=k/27;g=a+2.4*k
    d=(top-end)*uplant(.22,.52)*(1-.52*q)+Rad(g,uplant(.027,.068)*(.92-.75*q),.002)
    ears.leaf(lerp(end,top,q),d,uplant(.0027,.0071),rgb(plant_rng.choice(['e7c593','eee1bd','bb9d6c','caaa78'])),uplant(-1.25,1.25))
 return blades.skin('Reed_leaf_'+str(i),'ReedBlade'),ears.skin('Reed_head_'+str(i),'Plume')
reeds=[grow_reed(i) for i in range(3)]
def rush(x,y,h):
 z=H(x,y)
 if z<-.29 or z>1:return
 pair=plant_rng.choice(reeds);a=uplant(-.66,.66);w=uplant(.84,1.18)
 for me in pair:plantmesh(me,(x,y,z),(w,w,h),a)
 meta['reedClumps'].append([round(x,3),round(y,3),round(z,3),round(h,2)])
