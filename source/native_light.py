"""Blender 5.3. Build the native lighting variant without overwriting the original."""
import bpy,math,numpy as np,json
from mathutils import Vector
from pathlib import Path
assert bpy.app.background
base=Path(__file__).resolve().parent
s=bpy.context.scene
D=bpy.data
bpy.context.preferences.filepaths.save_version=0
t=s.world.node_tree
nodes=t.nodes
n0=list(nodes)
def node(tp,name,x,y):
 n=nodes.new('ShaderNode'+tp);n.label=name;n.location=(x,y);return n
def val(a,x):
 if isinstance(x,(float,tuple,int)):a.default_value=x
 else:t.links.new(x,a)
def op(oper,a,b,x,y,label='',clamp=False):
 n=node('Math',label,x,y);n.operation=oper;n.use_clamp=clamp
 val(n.inputs[0],a);val(n.inputs[1],b)
 return n.outputs[0]
def mix(w,a,b,x,y,label='',kind='MIX'):
 n=node('MixRGB',label,x,y);n.blend_type=kind
 for i,v in enumerate([w,a,b]):val(n.inputs[i],v)
 return n.outputs[0]
def textable(name,arr,x,y,u,v):
 h,w=arr.shape[:2]
 img=D.images.new(name,width=w,height=h,alpha=True,float_buffer=False,is_data=True)
 img.alpha_mode='CHANNEL_PACKED';img.colorspace_settings.name='Non-Color'
 img.pixels.foreach_set((arr.astype('f')/255.).ravel());img.update();img.pack()
 target=node('TexImage',name,x,y);target.image=img;target.interpolation='Linear';target.extension='REPEAT'
 coord=node('CombineXYZ','纬度与方位',x-190,y);val(coord.inputs[0],u);val(coord.inputs[1],v)
 val(target.inputs[0],coord.outputs[0])
 split=node('SeparateXYZ','分量',x+302,y);val(split.inputs[0],target.outputs[0]);return split.outputs
def keyed(sock,color,f):
 sock.default_value=(*color,1);sock.keyframe_insert(data_path='default_value',frame=f)
def smooth(a,b,x):
 q=min(1,max(0,(x-a)/(b-a)));return q*q*(3-2*q)
def colors(name,x,y):return node('RGB',name,x,y).outputs[0]
# Preserve the source panorama's angular correction. The photograph is visible below the measured crest only.
az=nodes['Math.001'].outputs[0]
z=nodes['Separate XYZ'].outputs[2]
v=node('VectorMath','原片角度',-1980,-960);v.operation='NORMALIZE';val(v.inputs[0],nodes['Vector Math'].outputs[0])
zz=node('SeparateXYZ','仰角',-1775,-960);val(zz.inputs[0],v.outputs[0])
row=op('ARCSINE',zz.outputs[2],0,-1570,-950)
row=op('MULTIPLY',row,4096/math.pi,-1360,-956)
ridge=np.asarray(json.loads((base/'skyline.json').read_text()))
data=np.zeros((1,len(ridge),4),dtype='uint8');data[0,:,0]=np.clip((2048.-ridge+24)*.84,0,255);data[0,:,3]=255
profile=textable('湖岸 · 山脊仰角',data,-2015,-1300,az,.5)
edge=op('SUBTRACT',op('MULTIPLY',profile[0],255/.84,-1490,-1330),24,-1290,-1330)
mask=op('SUBTRACT',edge,row,-1060,-1120,'天际线遮罩')
mask=op('MULTIPLY',mask,.37,-830,-1120,'山体边缘过渡',True)
# Convert the same spherical cloud data as WebGL to two lighting parameters.
cloud=np.fromfile(base/'cloud-field.bin',dtype=np.uint8);w=int(math.sqrt(cloud.size));cloud=cloud.reshape(w//4,w,4)
cloud[:,:,3]=255
elevation=op('MAXIMUM',op('ARCSINE',z,0,-2460,-1860),0,-2250,-1850)
q=op('MULTIPLY',elevation,2*1.16/math.pi,-2050,-1850)
q=op('ADD',q,.5041,-1850,-1850)
q=op('SQRT',q,0,-1650,-1850)
q=op('SUBTRACT',q,.71,-1460,-1850)
q=op('MULTIPLY',q,1/.58,-1260,-1850)
q=op('MINIMUM',q,.9994,-1050,-1850)
opt=textable('湖岸 · 云层光学厚度',cloud,-615,-1920,az,q)
zenith=colors('天顶',-688,-2410);horizon=colors('地平线',-688,-2580)
shade=colors('云底',-160,-2210);white=colors('云边',-160,-2380)
height=op('MULTIPLY',elevation,2.25,-655,-2650,'天光',True)
sky=mix(height,horizon,zenith,-402,-2460,'天空散射')
fraction=op('DIVIDE',opt[1],op('MAXIMUM',.028,opt[0],-124,-1820),70,-1770,'透光率',True)
lit=mix(fraction,shade,white,275,-2150,'散射光')
allsky=mix(opt[0],sky,lit,486,-1920,'整圈云层')
land=nodes['Mix (Legacy).001'].outputs[0]
sceneColor=mix(mask,allsky,land,775,-1255,'同一条山水分界')
for l in ['霞光','日晕','日轮']:
 m=next(n for n in n0 if n.label==l and n.type=='MIX_RGB')
 if l=='霞光':val(m.inputs[1],sceneColor)
 else:
  area=op('SUBTRACT',1.,mask,700,-730 if l=='日晕' else -937)
  k=m.inputs[0].links[0].from_socket
  val(m.inputs[0],op('MULTIPLY',area,k,1050,-730 if l=='日晕' else -937,'山脊遮阳'))
for i in range(145):
 a=(i/6-6)*math.pi/12
 el=math.sin(a)*math.cos(math.radians(25))
 day=smooth(-.173,.295,el);warm=smooth(-.12,.01,el)*(1-smooth(.018,.40,el))
 dusk=1. if math.cos(a)<0 else 0.
 def light(a,b,c):
  return tuple(a[k]*(1-day)+b[k]*day+c[k]*warm for k in range(3))
 f=1+i*40
 keyed(zenith,light((.002,.006,.019),(.043,.139,.32),(.044,.014,.039)),f)
 keyed(horizon,light((.011,.023,.064),(.51,.665,.81),(.36,.106,.034)),f)
 keyed(shade,light((.002,.005,.013),(.135,.215,.31),(.113,.031,.038)),f)
 keyed(white,light((.016,.031,.053),(1.23,1.20,1.12),(.61,.14-.11*dusk,.017)),f)
exec((base/'native_banks.py').read_text())
apply_native_banks()
# Secondary anisotropic wind wave scale on the native material.
t=D.materials['Lake'].node_tree;nodes=t.nodes
bs=next(n for n in nodes if n.type=='BSDF_PRINCIPLED')
orig=bs.inputs['Normal'].links[0].from_socket
orig.node.inputs['Strength'].default_value=.29
uv=node('TexCoord','水面空间',-1420,-500)
scale=node('VectorMath','风纹方向',-1210,-500);scale.operation='MULTIPLY';val(scale.inputs[0],uv.outputs['Object']);val(scale.inputs[1],(.84,1.74,1.))
noise=node('TexNoise','细波',-941,-530);noise.noise_dimensions='4D';val(noise.inputs[0],scale.outputs[0])
noise.inputs['Scale'].default_value=1.62;noise.inputs['Detail'].default_value=3.7
for i in range(241):
 noise.inputs['W'].default_value=.62*math.sin(i*math.pi*2/8)+.15*math.sin(i*math.pi*2/15);noise.inputs['W'].keyframe_insert(data_path='default_value',frame=1+24*i)
bump=node('Bump','水面微法线',-458,-492);val(bump.inputs['Height'],noise.outputs[0])
val(bump.inputs['Normal'],orig);bump.inputs['Distance'].default_value=.018;bump.inputs['Strength'].default_value=.34
val(bs.inputs['Normal'],bump.outputs[0]);bs.inputs['Roughness'].default_value=.099;bs.inputs['Metallic'].default_value=.48
s['云层']='全天球连续采样，实景山脊 8192 列，云层光场与山体分离。'
s['版本']='天鹅湖 · 晨昏光影'
def camera(name,pt,az,angle,lens=25):
 c=D.cameras.new(name);c.lens=lens;c.clip_end=2600
 o=D.objects.new(name,c);s.collection.objects.link(o);o.location=pt
 v=Vector((math.sin(math.radians(az)),math.cos(math.radians(az)),math.tan(math.radians(angle))))
 o.rotation_euler=v.to_track_quat('-Z','Y').to_euler()
 return o
s.camera=camera('西岸 · 湖上晨光',(56.6,28.65,1.71),89,0,25)
camera('东岸 · 湖上夕照',(232.,43.,2.02),282,1.1,24)
camera('沙坑 · 砂面观察',(29.2,32.8,3.41),115,-17,26)
s.frame_set(1+round(6.86*240));s.timeline_markers.new('湖上晨光',frame=s.frame_current)
s.timeline_markers.new('湖上夕照',frame=1+round(17.42*240))
for a in bpy.context.screen.areas:
 if a.type=='VIEW_3D':a.spaces.active.camera=s.camera
bpy.ops.wm.save_as_mainfile(filepath=str(base.parent/'天鹅湖_V1.2_晨昏光影.blend'),compress=True)
