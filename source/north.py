"""Blender environment bake. Material projection from two original cameras onto an angular grid.
No composited mountain ridge. The narrow join lies along the descending flank.
"""
import bpy,math,numpy as np
from pathlib import Path
assert bpy.app.background
bpy.ops.wm.read_factory_settings(use_empty=True)
base=Path(__file__).resolve().parent;D=bpy.data;S=bpy.context.scene
S.render.engine='CYCLES';S.cycles.samples=1;S.cycles.use_denoising=False
S.view_settings.view_transform="Standard"
S.render.resolution_x=8192;S.render.resolution_y=4096;S.render.resolution_percentage=100
S.render.filter_size=.65;S.render.image_settings.file_format="JPEG";S.render.image_settings.quality=97
S.render.filepath=str(base/'maps/north-sky.jpg')
c=D.cameras.new('Angular projection');o=D.objects.new("Angular projection",c)
S.collection.objects.link(o);o.location=(0,0,3);c.type='ORTHO';c.ortho_scale=4;S.camera=o
# Near the join, resolve down to 0.1 degrees. Outside this sector the original panorama is sampled once.
angles=np.r_[-180.,np.arange(-18,110.01,.125),180.]
elevs=np.r_[-90.,-40.,-20.,np.arange(-9,33.01,.25),90.]
X,Y=np.meshgrid(angles,elevs)
clip=lambda a:np.clip(a,0,1)
def smooth(a,b,v):
 t=clip((v-a)/(b-a));return t*t*(3-2*t)
def side(angle,focus,edge):
 d=np.radians(np.clip(X-angle,-34,34));u=500+focus*np.tan(d)
 y0=np.interp(u,edge[0],edge[1])
 # Cut below the actual foot of the mountains. Neither lake water nor lamp heads in the source photographs enter the sky.
 strength=(1.-.32*smooth(120,380,u)*(1-smooth(708,922,u))*(1-smooth(10,26,Y))) if angle<40 else (1.-.16*smooth(286,417,u)*(1.-smooth(604,759,u))*(1-smooth(9,21,Y)))
 v=y0-np.tan(np.radians(np.clip(Y,0,33)))*focus/np.cos(d)*strength
 return u/1000,1.-v/750
a,b=side(20.6,748,([0,100,205,271,360,470,618,735,795,827,857,922,965,1000],[402,408,424,435,436,424,420,419,418,418,418,419,420,421]))
e,f=side(72.57,748,([0,130,165,204,353,485,618,705,789,883,1000],[374,374,376,379,382,384,385,381,379,365,351]))
# Elevation-dependent seam. Only empty sky is feathered broadly. No soft overlap across the main summit.
sky=smooth(3.,9.,Y)
toEast=smooth(50.4-.24-3.5*sky,50.4+.24+3.5*sky,X)
left=smooth(-12.6-1.2*sky,-5.5+7.*sky,X)
right=1-smooth(99.35-1.6*sky,100.38+2.1*sky,X)
cut=23.+2.35*np.sin(np.radians(X*5.2))+1.7*np.sin(np.radians(X*12.3));weight=left*right*(1-smooth(cut-5,cut+6,Y))*smooth(-8,-4,Y)*(1.-smooth(.82,.998,np.where(X>50,f,b)))
# Preserve old sky directly overhead, where there are no landscape features.
v=np.stack([X/90,Y/90,X*0],-1).reshape(-1,3)
idx=np.arange(len(v)).reshape(X.shape)[:-1,:-1].ravel();w=X.shape[1]
fa=np.stack([idx,idx+1,idx+w+1,idx+w],-1)
m=D.meshes.new('Source angular grid');m.from_pydata(v.tolist(),[],fa.tolist());m.update()
ob=D.objects.new('North panorama reprojection',m);S.collection.objects.link(ob)
for name,uu,vv in [('World',X/360+.5,Y/180+.5),('North',a,b),('East',e,f),('Mix',weight,toEast),('Base',1-smooth(-1.45,.28,Y),toEast)]:
 l=m.uv_layers.new(name=name);uv=np.stack([uu,vv],-1).reshape(-1,2)[fa.ravel()];l.data.foreach_set('uv',uv.astype('f').ravel())
ma=D.materials.new('Photographic horizon');ma.use_nodes=True;m.materials.append(ma)
t=ma.node_tree;t.nodes.clear()
def uv(name):
 n=t.nodes.new('ShaderNodeUVMap');n.uv_map=name;return n.outputs[0]
def image(name,file):
 n=t.nodes.new('ShaderNodeTexImage');n.image=D.images.load(str(base/file));n.extension='EXTEND';n.interpolation='Linear'
 t.links.new(uv(name),n.inputs['Vector']);return n.outputs[0]
def mix(p,a,b):
 n=t.nodes.new('ShaderNodeMixRGB')
 for col,sock in zip([p,a,b],n.inputs):t.links.new(col,sock)
 return n.outputs[0]
x=t.nodes.new('ShaderNodeSeparateXYZ');t.links.new(uv('Mix'),x.inputs[0])
original=image('World','maps/lake-horizon-restored.jpg')
north=image('North','photos/9878.jpg');east=image('East','photos/9879.jpg')
atmos=t.nodes.new('ShaderNodeRGB');atmos.outputs[0].default_value=(.12,.17,.13,1.)
low=t.nodes.new('ShaderNodeSeparateXYZ');t.links.new(uv('Base'),low.inputs[0])
col=mix(x.outputs[0],original,mix(low.outputs[0],mix(x.outputs[1],north,east),atmos.outputs[0]))
n=t.nodes.new('ShaderNodeEmission');t.links.new(col,n.inputs[0]);t.links.new(n.outputs[0],t.nodes.new('ShaderNodeOutputMaterial').inputs[0])
bpy.ops.render.render(write_still=True)

