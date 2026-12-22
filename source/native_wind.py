"""Run with the pristine 晨昏光影 .blend file as input, using background Blender 5.3."""
import bpy,math,sys,os
from mathutils import Vector
from pathlib import Path
assert bpy.app.background
D=bpy.data;s=bpy.context.scene
P=Path(__file__).resolve().parent.parent
assert Path(D.filepath).stem=='天鹅湖_V1.2_晨昏光影'
bpy.context.preferences.filepaths.save_version=0
world=s.world.node_tree
def labelled(name):
 return next(n for n in world.nodes if n.label==name)
# Disconnect the old environment cloud sampler completely, retain the traced ridge & sun.
world.links.new(labelled('天空散射').outputs[0],labelled('同一条山水分界').inputs[1])
for name in ['整圈云层','散射光','透光率','湖岸 · 云层光学厚度']:
 world.nodes.remove(labelled(name))
# Sun-lit, physically participating media. Both cameras and lake bounce rays sample them.
def material(high):
 mat=D.materials.new('高云 · 柔光薄云' if high else '低云 · 凝结水滴')
 mat.use_nodes=True;t=mat.node_tree;t.nodes.clear()
 def val(inp,v):
  if isinstance(v,bpy.types.NodeSocket):t.links.new(v,inp)
  else:inp.default_value=v
 def node(tp,label,x,y):
  n=t.nodes.new('ShaderNode'+tp);n.location=(x,y);n.label=label;return n
 def mathnode(op,a,b,x,y,name='',clamp=False):
  q=node('Math',name,x,y);q.operation=op;q.use_clamp=clamp
  val(q.inputs[0],a);val(q.inputs[1],b);return q.outputs[0]
 def ramp(v,a,b,x,y):
  q=node('MapRange','透视衰减',x,y);q.interpolation_type='SMOOTHSTEP';q.clamp=True
  for i,inp in enumerate([v,a,b,0.,1.]):val(q.inputs[i],inp)
  return q.outputs[0]
 volume=node('VolumeInfo','OpenVDB 密度',-1150,550)
 geo=node('NewGeometry','空间位置',-1660,-95)
 # Fade before the farthest tile. Limits the haze at the skyline.
 dist=node('VectorMath','至湖心',-1400,125);dist.operation='DISTANCE'
 val(dist.inputs[0],geo.outputs['Position']);val(dist.inputs[1],(166,-16,0))
 fall=ramp(dist.outputs['Value'],8300 if high else 6200,3700 if high else 2800,-1200,110)
 cloud=mathnode('MULTIPLY',volume.outputs['Density'],fall,-918,445,'远云淡化')
 front=node('VectorMath','观察方向',-1410,-211);front.operation='SCALE'
 val(front.inputs[0],geo.outputs['Incoming']);front.inputs['Scale'].default_value=-1.
 # Duplicate the actual world mountain mask, with the view/light ray as the new input.
 mapping={}
 def clone(sock):
  src=sock.node
  if src.type=='TEX_COORD':return front.outputs[0]
  if src not in mapping:
   d=t.nodes.new(src.bl_idname);mapping[src]=d;d.label=src.label;d.location=(src.location[0]*.72-140,src.location[1]*.7-1070)
   for prop in ['operation','use_clamp','image','extension','interpolation']:
    if hasattr(src,prop):setattr(d,prop,getattr(src,prop))
   if src.type=='VALTORGB':
    dr=d.color_ramp;sr=src.color_ramp;dr.interpolation=sr.interpolation
    for q,e in enumerate(sr.elements):
     p=dr.elements[q] if q<2 else dr.elements.new(e.position);p.position=e.position;p.color=e.color
   for j,i in enumerate(src.inputs):
    if i.is_linked:val(d.inputs[j],clone(i.links[0].from_socket))
    elif hasattr(i,'default_value'):d.inputs[j].default_value=i.default_value
  return mapping[src].outputs[list(src.outputs).index(sock)]
 visible=mathnode('SUBTRACT',1.,clone(labelled('山体边缘过渡').outputs[0]),-420,-325,'峰后云',True)
 cloud=mathnode('MULTIPLY',cloud,visible,-215,380)
 coords=node('TexCoord','云内坐标',-1190,-218)
 noise=node('TexNoise','卷边与水汽',-940,-76);val(noise.inputs[0],coords.outputs['Object'])
 noise.inputs['Scale'].default_value=.035 if not high else .014
 noise.inputs['Detail'].default_value=3.5
 noise.noise_dimensions='4D'
 for ix in range(121):
  noise.inputs['W'].default_value=.039*ix
  noise.inputs['W'].keyframe_insert(data_path='default_value',frame=ix*48+1)
 carve=ramp(noise.outputs['Fac'],.25,.70,-658,105)
 carve=mathnode('MULTIPLY',carve,1.88,-455,121)
 cloud=mathnode('MULTIPLY',cloud,carve,-5,485,'云缘细节')
 rho=mathnode('MULTIPLY',cloud,.0014 if high else .015,200,365,'消光系数')
 # Shadow transport was integrated from east, sky and west in wind_bake.py.
 sc=node('VolumeAbsorption','光学厚度',450,682)
 val(sc.inputs['Density'],rho);val(sc.inputs['Color'],(.015,.016,.016,1))
 emit=node('Emission','体积散射亮度',1375,282)
 val(emit.inputs[1],rho)
 access=node('VectorMath','日光方向权重',120,-165);access.operation='DOT_PRODUCT'
 val(access.inputs[0],volume.outputs['Color'])
 # The sunward surface is luminous, while the wet thick base absorbs the light.
 dep=mathnode('MULTIPLY',volume.outputs['Density'],.25,54,-382)
 shear=mathnode('SUBTRACT',access.outputs['Value'],dep,273,-282,'厚云自遮光')
 fac=ramp(shear,.087,.875,460,-161)
 sunward=node('VectorMath','逆光方向',-182,-570);sunward.operation='DOT_PRODUCT'
 val(sunward.inputs[0],front.outputs[0])
 diff=ramp(sunward.outputs['Value'],.64,.997,125,-614)
 center=mathnode('MULTIPLY',diff,volume.outputs['Density'],297,-725)
 veil=mathnode('MULTIPLY',center,.64,461,-725)
 shadeRatio=mathnode('SUBTRACT',1.,veil,640,-715)
 fac=mathnode('MULTIPLY',fac,shadeRatio,427,-120,'逆光暗部')
 # Vector math here avoids the legacy MixRGB crash in Cycles volume optimization.
 shade=node('VectorMath','受光与背光色差',550,-178);shade.operation='SCALE';val(shade.inputs['Scale'],fac)
 grey=node('VectorMath','云底颜色',795,-145);grey.operation='ADD';val(grey.inputs[0],shade.outputs[0])
 gold=node('VectorMath','薄边透光',818,-414);gold.operation='SCALE'
 forward=mathnode('MULTIPLY',diff,fac,510,-436)
 sparkle=mathnode('MULTIPLY',forward,shadeRatio,602,-512,'朝阳透光')
 val(gold.inputs['Scale'],sparkle)
 result=node('VectorMath','薄边和云隙金光',1055,-169);result.operation='ADD'
 val(result.inputs[0],grey.outputs[0]);val(result.inputs[1],gold.outputs[0]);val(emit.inputs[0],result.outputs[0])
 def smooth(a,b,v):
  q=max(0,min(1,(v-a)/(b-a)));return q*q*(3-2*q)
 def key(pin,colour,f):
  pin.default_value=colour;pin.keyframe_insert(data_path='default_value',frame=f)
 def blend(x,y,w):
  return tuple(a+(b-a)*w for a,b in zip(x,y))
 for i in range(289):
  f=1+20*i;a=(i/12-6)*math.pi/12
  el=math.sin(a)*.906;north=-math.sin(a)*.423;east=math.cos(a)
  day=smooth(-.172,.28,el)
  golden=smooth(-.09,.048,el)*(1-smooth(.075,.36,el))
  red=smooth(-.15,-.042,el)*(1-smooth(-.03,.102,el))
  evening=smooth(-.23,.23,-east)
  up=.28+.57*smooth(.04,.79,el)
  key(access.inputs[1],((1-up)*max(0,east),up,(1-up)*max(0,-east)),f)
  key(sunward.inputs[1],(east,north,el),f)
  base=blend((.004,.009,.02),(.143,.206,.274),day)
  base=blend(base,(.196,.127,.148),golden*.46+red*.51)
  cap=blend((.02,.041,.084),(1.23,1.19,1.12),day)
  cap=blend(cap,(1.62,.81,.197),golden*(.62+.38*evening))
  cap=blend(cap,(.974,.192,.047),red*.85)
  key(grey.inputs[1],base,f);key(shade.inputs[0],tuple(c-b for c,b in zip(cap,base)),f)
  key(gold.inputs[0],(golden*2.03+red*.74+.52*day,golden*1.20+.12*red+.418*day,.24*golden+.28*day),f)
 add=node('AddShader','云内光照',752,470)
 val(add.inputs[0],sc.outputs[0]);val(add.inputs[1],emit.outputs[0])
 out=node('OutputMaterial','参与介质',964,471);val(out.inputs['Volume'],add.outputs[0])
 return mat
group=D.collections.new('26 风动云 · 桂林积云与高云');s.collection.children.link(group)
ctrl=D.objects.new('风场 · 自动或手动',None);group.objects.link(ctrl)
ctrl.location=(166,-16,0);ctrl.empty_display_size=1.5;ctrl.empty_display_type='ARROWS'
for key,default,maxv in [('手动风',False,1),('来向角度',270.,360),('风速',6.,18)]:
 ctrl[key]=default
 if key!='手动风':ctrl.id_properties_ui(key).update(min=0.,max=maxv,description='正北为 0°，顺时针，西风为 270°' if key=='来向角度' else '米 / 秒')
ctrl['说明']='自动风向随太阳时改变。启用手动风后可改变来向、风速。零风时两层云静止。'
def drive(target,axis,factor):
 fc=target.driver_add('location',axis);drv=fc.driver;drv.type='SCRIPTED'
 for key,sym in [('手动风','manual'),('来向角度','angle'),('风速','speed'),('漂移'+str(axis),'travel')]:
  v=drv.variables.new();v.type='SINGLE_PROP';v.name=sym;v.targets[0].id=ctrl;v.targets[0].data_path='["'+key+'"]'
 trig=['sin','cos'][axis]
 drv.expression=f'{factor}*(travel if not manual else -speed*{trig}(angle*0.01745329251994)*(frame-3841)/24)'
offset=[0.,0.];track=[]
for i in range(1441):
 h=i/60
 a=math.radians(238+43*math.sin((h-8)*math.pi/12)+11*math.sin(h*math.pi/6))
 v=6-2.6*math.cos((h-3)*math.pi/12)
 track.append(offset[:])
 for j,k in enumerate([math.sin(a),math.cos(a)]):offset[j]-=k*v/6
for i,p in enumerate(track):
 if i%5:continue
 for j in range(2):
  key='漂移'+str(j);ctrl[key]=p[j]-track[960][j];ctrl.keyframe_insert(data_path='["'+key+'"]',frame=1+i*4)
for high in [False,True]:
 label='高云' if high else '积云'
 extent=15360 if high else 8192
 cloud=D.volumes.new(label+' · 桂林湖岸')
 cloud.filepath=str(P/'source/clouds'/('altus.vdb' if high else 'cumulus.vdb'))
 cloud.render.step_size=37 if high else 11;cloud.display.density=.037
 mat=material(high);cloud.materials.append(mat)
 hub=D.objects.new(label+' · 风向平移',None);group.objects.link(hub);hub.parent=ctrl
 for axis in range(2):drive(hub,axis,1.39 if high else 1.)
 for j in range(-1,2):
  for i in range(-1,2):
   inst=D.objects.new(label+' · '+str(i)+' / '+str(j),cloud);group.objects.link(inst)
   inst.parent=hub;inst.location=(extent*i,extent*j,0)
   inst.display_type='BOUNDS';inst.visible_diffuse=False;inst.visible_transmission=False;inst.visible_shadow=False
 assert cloud.grids.load()
for c in D.cameras:c.clip_end=max(c.clip_end,25000)
def camera(label,pos,az,el,lens):
 c=D.cameras.new(label);c.clip_end=25000;c.lens=lens
 o=D.objects.new(label,c);s.collection.objects.link(o);o.location=pos
 v=Vector((math.sin(math.radians(az)),math.cos(math.radians(az)),math.tan(math.radians(el))))
 o.rotation_euler=v.to_track_quat('-Z','Y').to_euler();return o
camera('东岸 · 金色云隙',(232,43,2.02),273,12,24)
s.camera=camera('西岸 · 观云',(56.62,28.65,1.73),105,14,25)
camera('芦苇岸 · 积云',(56.62,28.65,1.73),-24,14,25)
camera('湖心 · 蓝天',(144,20,2),68,31,22)
s.view_settings.view_transform='Khronos PBR Neutral'
s.cycles.preview_samples=6;s.cycles.use_preview_denoising=True
s.render.engine='CYCLES';s.cycles.samples=20;s.cycles.use_denoising=True
s.cycles.volume_bounces=0;s.cycles.volume_max_steps=512;s.cycles.volume_step_rate=1.12;s.cycles.volume_preview_step_rate=2.7
s.eevee.use_volume_custom_range=True;s.eevee.volumetric_start=650.;s.eevee.volumetric_end=9300.
s.eevee.volumetric_samples=128;s.eevee.use_volumetric_shadows=True
# More neutral atmospheric horizon with a directional aureole around the sun.
for i in range(145):
 f=1+i*40;angle=(i/6-6)*math.pi/12;e=math.sin(angle)*.906
 def ease(lo,hi,x):
  x=max(0.,min(1.,(x-lo)/(hi-lo)));return x*x*(3-2*x)
 daylight=ease(-.17,.36,e);warm=ease(-.13,.014,e)*(1-ease(.018,.40,e))
 def tint(a,b,c):
  return tuple(a[j]*(1-daylight)+b[j]*daylight+c[j]*warm for j in range(3))+(1,)
 for title,c in [('天顶',tint((.002,.006,.019),(.036,.107,.252),(.015,.01,.02))),('地平线',tint((.008,.02,.062),(.392,.513,.66),(.255,.10,.009)))]:
  out=labelled(title).outputs[0];out.default_value=c;out.keyframe_insert(data_path='default_value',frame=f)
 for title,c in [('霞光',(.285*warm,.114*warm,.045*warm,1)),('日晕',tint((0,0,0),(.64,.49,.31),(1.18,.7,.25)))]:
  shade=next(n for n in world.nodes if n.type=='MIX_RGB' and n.label==title)
  sock=shade.inputs[2];sock.default_value=c;sock.keyframe_insert(data_path='default_value',frame=f)
s['版本']='天鹅湖 · 风动云';s['云层']='两层独立体积云，单位米。低层 768–1600，高层 2230–2790。使用同一条山脊遮罩。'
s.timeline_markers.new('积云与山口',frame=3841);s.frame_set(4187);s.camera=D.objects['东岸 · 金色云隙']
for a in bpy.context.screen.areas:
 if a.type=='VIEW_3D':
  a.spaces.active.clip_end=25000;a.spaces.active.camera=s.camera
bpy.ops.file.pack_all()
print('pack',[(v.name,v.packed_file.size if v.packed_file else 0) for v in D.volumes])
bpy.ops.wm.save_as_mainfile(filepath=str(Path(os.environ.get('WIND_OUT',str(P/'天鹅湖_V1.2_风动云_逆光.blend')))),compress=True)
