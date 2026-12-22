"""Cycles cloud transport for the lake. Run on a copy of the four-volume file."""
import bpy,os
from pathlib import Path
D=bpy.data;s=bpy.context.scene
src=Path(__file__).resolve().parent
def clouds():
 old=next(v for v in D.volumes if v.name.startswith('积云'))
 low=old.materials[0];vol=D.volumes.new('低云 · 湖面水汽起伏')
 vol.filepath=str(src/'clouds/cumulus-reed.vdb')
 vol.materials.append(low);vol.display.density=.026
 vol.render.step_size=5.4
 assert vol.grids.load()
 old.user_remap(vol);D.volumes.remove(old)
 for deck,mat in enumerate([low,D.materials['高云 · 柔光薄云'],D.materials['晴岚 · 冰晶卷云']]):
  t=mat.node_tree
  def n(l):return next(a for a in t.nodes if a.label==l)
  def node(what,label,x,y):
   o=t.nodes.new('ShaderNode'+what);o.label=label;o.location=x,y;return o
  def op(k,l,x,y,*args):
   b=node('Math',l,x,y);b.operation=k
   for i,v in enumerate(args):
    if isinstance(v,bpy.types.NodeSocket):t.links.new(v,b.inputs[i])
    else:b.inputs[i].default_value=v
   return b.outputs[0]
  def ramp(label,x,y,v,a,b,c,d):
   r=node('MapRange',label,x,y);r.interpolation_type='SMOOTHERSTEP';r.clamp=True
   t.links.new(v,r.inputs[0])
   for i,q in enumerate([a,b,c,d]):r.inputs[i+1].default_value=q
   return r.outputs[0]
  if hasattr(mat,'cycles'):mat.cycles.volume_interpolation='CUBIC'
  density=n('OpenVDB 密度').outputs['Density']
  detail=n('卷边与水汽')
  detail.inputs['Scale'].default_value=[.029,.014,.009][deck]
  detail.inputs['Detail'].default_value=4.6;detail.inputs['Roughness'].default_value=.61
  detail.inputs['Distortion'].default_value=.22
  n('细碎结构').inputs[1].default_value=.38
  n('细碎结构').inputs[2].default_value=.595
  n('细部遮光').inputs[1].default_value=-.86
  n('细部遮光').inputs[2].default_value=.43
  n('天际线雾化 · 米').inputs[1].default_value=[5720.,9830.,17140.][deck]
  n('天际线雾化 · 米').inputs[2].default_value=[3120.,5910.,12850.][deck]
  # Coherent humidity rolls travel more slowly than the small scale turbulence.
  humid=node('TexNoise','风切变 · 局部水汽',-1610,1490);humid.noise_dimensions='4D'
  t.links.new(n('云内坐标').outputs['Object'],humid.inputs['Vector'])
  humid.inputs['Scale'].default_value=[.0045,.0026,.00155][deck]
  humid.inputs['Detail'].default_value=3.2;humid.inputs['Roughness'].default_value=.52
  humid.inputs['Distortion'].default_value=.32
  for frame in [1,5761]:
   humid.inputs['W'].default_value=deck*2.42+frame*.0019
   humid.inputs['W'].keyframe_insert(data_path='default_value',frame=frame)
  offset=op('MULTIPLY_ADD','水汽距平',-1350,1370,humid.outputs['Fac'],1.28,-.64)
  parcel=op('ADD','局部饱和度',-1060,1345,n('瞬时水汽').outputs[0],offset)
  t.links.new(parcel,n('凝结分布').inputs[0])
  n('凝结分布').inputs[2].default_value=[.35,.23,.15][deck]
  airy=ramp('半透明区',650,-1550,density,.03,.62,1.,.055)
  dot=n('逆光方向').outputs[0]
  lobe=ramp('小角度前向散射',460,-1750,dot,.54,.997,.095,1.24)
  rim=op('MULTIPLY','薄壳光通量',885,-1640,airy,lobe)
  falloff=ramp('云内遮光',900,-1910,n('厚薄差异').outputs[0],-.05,.83,.12,.92)
  glow=op('MULTIPLY_ADD','柔光轮廓',1190,-1400,falloff,rim,n('轻薄透射').outputs[0])
  t.links.new(glow,n('薄边透光').inputs['Scale'])
  # Keep distant near-tangent scatter clear of cell boundary artefacts.
  el=node('SeparateXYZ','视线仰角',-490,1790)
  t.links.new(n('观察方向').outputs[0],el.inputs[0])
  haze=ramp('远层入雾',-200,1740,el.outputs['Z'],[.128,.165,.188][deck],[.279,.315,.332][deck],0.,1.)
  ext=n('消光系数').inputs[0]
  tr=op('MULTIPLY','天际散射',120,1550,ext.links[0].from_socket,haze)
  t.links.new(tr,ext)
 for key in ['低云 · 凝结水滴','高云 · 柔光薄云','晴岚 · 冰晶卷云']:
  assert D.materials[key]
clouds()
pref=bpy.context.preferences.addons['cycles'].preferences
if any(t[0]=='METAL' for t in pref.get_device_types(bpy.context)):
 pref.compute_device_type='METAL';pref.refresh_devices()
 for dev in pref.devices:dev.use=dev.type=='METAL'
 if any(dev.use for dev in pref.devices):s.cycles.device='GPU'
s.cycles.volume_max_steps=1200;s.cycles.volume_step_rate=1.02
s.cycles.volume_biased=True;s.cycles.use_denoising=True
if os.getenv('CLOUD_PROOF'):
 s.render.resolution_x=1080;s.render.resolution_y=630;s.cycles.samples=5
 s.render.filepath=os.environ['CLOUD_PROOF']
 bpy.ops.render.render(write_still=True)
