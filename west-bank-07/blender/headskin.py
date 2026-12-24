"""Baked portrait albedo for the West Bank cast. Use on studio.ready meshes before binding.
No position edits. UVs are in local anatomical space, independent of pose and camera.
"""
from pathlib import Path
import numpy as np
import bpy

ROOT=Path(__file__).resolve().parent/'skinwork'
def material(name,base,rough,tex=None,metallic=0.):
 m=bpy.data.materials.get(name)
 if m:return m
 m=bpy.data.materials.new(name)
 m.use_nodes=True
 c=np.array(base,dtype=float)/255.
 c=np.where(c<=.04045,c/12.92,((c+.055)/1.055)**2.4)
 m.diffuse_color=(*c,1)
 m.roughness=rough;m.metallic=metallic
 n=m.node_tree.nodes
 p=next(k for k in n if k.type=='BSDF_PRINCIPLED')
 p.inputs['Base Color'].default_value=m.diffuse_color
 p.inputs['Roughness'].default_value=rough
 p.inputs['Metallic'].default_value=metallic
 if tex:
  path=ROOT/(tex+'.png')
  t=n.new('ShaderNodeTexImage');t.location=(-390,370)
  t.image=bpy.data.images.load(str(path),check_existing=True)
  t.image.colorspace_settings.name='sRGB'
  if not t.image.packed_file:t.image.pack()
  m.node_tree.links.new(t.outputs['Color'],p.inputs['Base Color'])
 return m

def finish(o,girl):
 if o.get('region')!='head':return
 me=o.data;name=o.name;g=bool(girl);pid='02' if g else '01'
 xyz=np.empty((len(me.vertices),3),dtype='f')
 me.vertices.foreach_get('co',xyz.ravel())
 # Undo the studio transform for UV calculations only. All measurements below in mm.
 hs=1.014 if g else 1.055
 xyz-=(0,-.006*(.89 if g else 1),1.565*(.927 if g else 1))
 xyz*=1000/(hs*np.array((.989 if g else .951,1.,1.031)))
 x,y,z=xyz.T
 skin=(223,168,139) if g else (199,144,112)
 uv=np.zeros((len(x),2),'f')
 idx=np.empty(len(me.loops),np.int32)
 me.loops.foreach_get('vertex_index',idx)
 separate=False
 if '头颅' in name or '眼睑' in name:
  mat=material('wbFace'+pid,skin,.56,'wbFace'+pid)
  uv[:,0]=(x+90)/180;uv[:,1]=(z+9)/180
  # Taper the lower atlas into the neutral nape swatch under the jaw.
  slide=np.clip((y+59.)/25.,0.,1.)*np.clip((51.-z)/16.,0.,1.)
  uv[:,1]+=(.013-uv[:,1])*slide
  separate=True
 elif '耳轮' in name:
  mat=material('wbFaceEar'+pid,(216,150,124) if g else (189,124,96),.6)
 elif '虹膜' in name:
  uv[:,0]=(x-np.sign(x)*(31.13 if g else 30.83))/32+.5
  uv[:,1]=(z-(103.83 if g else 104.53))/32+.5
  mat=None
  for i in range(len(me.materials)):
   s=('White','Iris','Pupil')[min(i,2)]
   me.materials[i]=material('wbEye'+s,[(212,198,183),(69,43,25),(15,11,8)][min(i,2)],.36 if i==0 else .32,'wbEye')
 elif '眉弓' in name:
  mat=material('wbHairBrow'+pid,(77,49,37) if g else (50,37,29),.78,'wbBrow'+pid)
  width=len(x)//9
  uv[:,0]=np.linspace(.008,.992,width)[np.arange(len(x))%width]
  uv[:,1]=np.repeat(np.linspace(.005,.995,9),width)
 elif '眉丝' in name or '睫缘' in name:mat=material('wbEyeLashes'+pid,(41,29,24) if g else (28,22,19),.6)
 elif '渔夫帽' in name:
  if '气眼' in name:mat=material('wbHatGrommet',(100,91,68),.41,None,.66)
  elif '缝边' in name or '针脚' in name:mat=material('wbHatSeam',(117,110,84),.85)
  elif '帽带' in name:mat=material('wbHatBand',(79,79,59),.76)
  else:
   mat=material('wbHatCloth',(93,91,66),.81,'wbHat')
   uv[:,0]=(x-.34*z)/89;uv[:,1]=(y+z)/89
 elif '扎绳' in name:mat=material('wbHairTie',(19,19,20),.73)
 else:
  mat=material('wbHair'+pid,(48,33,26) if g else (26,21,18),.59,'wbHair'+pid)
  uv[:,0]=(x+.18*z-.10*y)/72
  uv[:,1]=(z+.51*y)/142
 if mat:
  if len(me.materials)==0:me.materials.append(mat)
  else:
   for i in range(len(me.materials)):me.materials[i]=mat
 layer=me.uv_layers.get('UVMap') or me.uv_layers.new(name='UVMap')
 me.uv_layers.active=layer
 coords=uv[idx].copy()
 if mat and mat.name in ('wbHair01','wbHair02'):
  # Each lofted lock has two cap faces. Decode its ring count from
  # those faces to align texture fibres from the root to the ends.
  count=np.empty(len(me.polygons),np.int32)
  me.polygons.foreach_get('loop_total',count)
  first=0; j=0
  caps=np.flatnonzero(count!=4)
  if len(caps)%2==0:
   for k,l in caps.reshape((-1,2)):
    n=count[k]
    if count[l]!=n or l!=k+1 or (k-first)%n:break
    height=(k-first)//n
    end=j+height*n*4
    turns=max(1,round(n/31)) if n>20 else .35 if n>=9 else .12
    q=coords[j:end].reshape(-1,4,2)
    base=np.arange(height*n)
    q[:,:,0]=(.71*np.sin(j)+(base%n)[:,None]+[0,1,1,0])*turns/n
    q[:,:,1]=((base//n)[:,None]+[0,0,1,1])/height
    coords[end:end+2*n]=(.212,.34)
    j=end+2*n;first=l+1
 if separate:
  # Split the rear triangles from the physical face, avoiding any projection through the skull.
  starts=np.empty(len(me.polygons),np.int32);me.polygons.foreach_get('loop_start',starts)
  vis=np.minimum.reduceat(-y[idx],starts)>31.
  rear=~np.repeat(vis,np.diff(np.r_[starts,len(idx)]))
  coords[rear]=(.022,.18)
 layer.uv.foreach_set('vector',coords.ravel())
 attr=me.color_attributes.get('Col') or me.color_attributes.new(name='Col',domain='POINT',type='FLOAT_COLOR')
 attr.data.foreach_set('color',np.ones(len(x)*4,'f'))
 me.color_attributes.active_color=attr
 me.update()
