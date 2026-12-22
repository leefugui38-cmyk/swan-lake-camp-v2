"""Equinox art direction. Local solar hour, X east, Y north, Z up. All motion is baked to ordinary editable keyframes."""
def build_clock():
 from math import radians,cos,sin,sqrt
 def ease(a,b,v):
  u=max(0,min(1,(v-a)/(b-a)))
  return u*u*(3-2*u)
 def tint(a,b,f):return tuple(x+(y-x)*f for x,y in zip(a,b))
 def key(obj,attr,val,f):
  setattr(obj,attr,val);obj.keyframe_insert(data_path=attr,frame=f)
 def socket(s,val,f):
  key(s,'default_value',val,f)
 co=group('24 昼夜 · 太阳与岸灯')
 lat=radians(meta['sunpath']['latitude'])
 S['日照']='地方太阳时 · 昼夜各 12 小时 · 东 +X，北 +Y。每 240 帧一小时。'
 S['行走']='沿环湖公路及其内侧干岸、木台和桥面通行。外缘与水线在网页中碰撞检测。'
 world=S.world.node_tree
 def node(kind,x,y,label):
  n=world.nodes.new('ShaderNode'+kind);n.location=x,y;n.label=label;return n
 link=world.links.new
 bg=next(n for n in world.nodes if n.type=='BACKGROUND')
 start=bg.inputs[0].links[0].from_socket
 sky=node('MixRGB',420,50,'分时天光');sky.blend_type='MULTIPLY';sky.inputs[0].default_value=1;link(start,sky.inputs[1])
 vec=next(n for n in world.nodes if n.type=='TEX_COORD').outputs['Generated']
 dot=node('VectorMath',365,-225,'太阳方向');dot.operation='DOT_PRODUCT';link(vec,dot.inputs[0])
 clamp=node('Math',595,-230,'朝阳半球');clamp.operation='MAXIMUM';clamp.inputs[1].default_value=0;link(dot.outputs['Value'],clamp.inputs[0])
 out=sky.outputs[0]
 layers=[]
 for i,(power,label) in enumerate([(5,'霞光'),(240,'日晕'),(24400,'日轮')]):
  p=node('Math',820,-210-i*181,label);p.operation='POWER';link(clamp.outputs[0],p.inputs[0]);p.inputs[1].default_value=power
  mix=node('MixRGB',1070+i*225,60,label);mix.blend_type='ADD'
  link(p.outputs[0],mix.inputs[0]);link(out,mix.inputs[1]);layers.append(mix.inputs[2]);out=mix.outputs[0]
 link(out,bg.inputs[0]);bg.location=(1760,60);next(n for n in world.nodes if n.type=='OUTPUT_WORLD').location=(1980,60)
 bg.inputs[1].default_value=.93
 # Y rotation followed by X tilt maps local +Z to the direction of incoming sunlight.
 lt.name='日光  /  东升西落';lt.rotation_mode='YXZ';lt.location=(34,32,24)
 sun.name='日光';sun.angle=.040
 moon=D.lights.new('冷色月光','SUN');moon.color=(.31,.54,1);moon.angle=.14
 rim=add('夜空补光',moon);rim.location=(40,32,21);rim.rotation_mode='YXZ'
 lamps=[]
 for i,(x,y,z) in enumerate(meta['floods']+[[43.3,18.7,H(42.6,18.65)+1.31],[56.65,99.16,3.15],[17.96,32.5,4.77],[75,84,3.71]]):
  high=i<len(meta['floods'])
  l=D.lights.new('双头场灯' if high else '岸边灯','SPOT' if high else 'POINT')
  l.use_shadow=False;l.color=(1,.70,.39) if high else (1,.48,.19);l.shadow_soft_size=.8 if high else .39
  if high:l.spot_size=1.76;l.spot_blend=.91
  ob=add('湖岸灯 %02d'%(i+1),l);ob.location=(x,y,z);lamps.append((l,480 if high else (13 if i==len(meta['floods']) else 41)))
 emission=[]
 for name in ['Leaves','LeafDetail','ReedBlade','Plume','GrassTip','Glow','Glass']:
  m=materials[name];b=next(n for n in m.node_tree.nodes if n.type=='BSDF_PRINCIPLED')
  s=b.inputs['Emission Strength']
  if name in ['Glow','Glass']:
   b.inputs['Emission Color'].default_value=(1,.53,.19,1);emission.append((s,0,3.7 if name=='Glow' else .104))
  else:emission.append((s,s.default_value,.007))
 for h,label in [(0,'子夜'),(6,'日出 · 正东'),(8.5,'初始机位'),(12,'正午 · 南'),(18,'日落 · 正西'),(21,'夜色')]:
  S.timeline_markers.new(label,frame=1+round(h*240))
 for i in range(289):
  h=i/12;f=1+i*20;a=(h-6)*pi/12
  xyz=(cos(a),-sin(lat)*sin(a),cos(lat)*sin(a))
  el=xyz[2];day=ease(-.18,.32,el);rise=ease(-.012,.09,el);night=1-ease(-.19,.012,el)
  warm=ease(-.18,.01,el)*(1-ease(.01,.47,el));bright=ease(.023,.57,el)
  color=tint((1,.316,.083),(1,.929,.809),bright**.52)
  key(lt,'rotation_euler',(lat,pi/2-a,0),f)
  key(rim,'rotation_euler',(lat,-pi/2-a,0),f)
  key(sun,'color',color,f);key(sun,'energy',rise*(1.03+1.63*sqrt(max(0.,el))),f)
  key(moon,'energy',night*.143,f)
  socket(dot.inputs[1],xyz,f)
  cold=tint((.012,.032,.082,1),(1,.999,.987,1),day)
  socket(sky.inputs[2],(cold[0]+.115*warm,cold[1],cold[2]+.026*warm,1),f)
  socket(layers[0],(.58*warm,.176*warm,.032*warm,1),f)
  for s,v in zip(layers[1:],(.21+1.1*warm,8.7)):
   socket(s,tuple(v*rise*x for x in color)+(1,),f)
  if i%6==0 or -.24<el<.12:
   on=1-ease(-.114,.035,el)
   for l,w in lamps:key(l,'energy',w*on,f)
  for s,v,l in emission:socket(s,l*(1-ease(-.114,.035,el))+v*day,f)
 # Hidden guides do not affect panoramas or the game export.
 grp=group('25 核查 · 道路与活动界线（默认隐藏）')
 pts=np.array(meta['path']);delta=np.roll(pts,-1,axis=0)-np.roll(pts,1,axis=0)
 normal=np.column_stack([delta[:,1],-delta[:,0]])/np.linalg.norm(delta[:,:2],axis=1)[:,None]
 for u,title in [(0,'道路中线'),(-1.06,'玩家中心 · 公路外限')]:
  coords=np.column_stack([pts[:,:2]+normal*u,pts[:,2]+.045+u*np.array(meta['crossfall'])])
  curve=D.curves.new(title,'CURVE');curve.dimensions='3D';spline=curve.splines.new('POLY');spline.points.add(len(coords)-1);spline.use_cyclic_u=True
  spline.points.foreach_set('co',np.column_stack([coords,np.ones(len(coords))]).astype('f').ravel())
  add(title,curve).show_in_front=True
 grp.hide_render=True;grp.hide_viewport=True
build_clock()
