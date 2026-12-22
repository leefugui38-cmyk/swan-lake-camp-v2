# Extra native material nodes for the editable Blender scene, added after portable GLB export.
S.view_settings.exposure=.58
for key in ['Turf','Sand','Wet']:
 t=materials[key].node_tree;connect=t.links.new
 t.nodes.clear()
 def nd(typ,x,y):
  n=t.nodes.new('ShaderNode'+typ);n.location=(x,y);return n
 def tex(file,pos,v):
  n=nd('TexImage',*pos);n.image=D.images.load(str(base/'maps'/file),check_existing=True)
  connect(v,n.inputs[0]);return n.outputs[0]
 def mix(a,b,f,x,y,mode='MIX'):
  m=nd('MixRGB',x,y);m.blend_type=mode
  for i,v in enumerate([f,a,b]):
   if isinstance(v,(float,tuple)):m.inputs[i].default_value=v
   else:connect(v,m.inputs[i])
  return m.outputs[0]
 def fade(v,low,high,x,y):
  m=nd('MapRange',x,y);m.clamp=True;m.inputs[1].default_value=low;m.inputs[2].default_value=high;connect(v,m.inputs[0])
  return m.outputs[0]
 ptN=nd('TexCoord',-1660,200).outputs['Object'];uvS=nd('UVMap',-1250,-700);uvS.uv_map='Survey'
 split=nd('SeparateXYZ',-890,-630);connect(uvS.outputs[0],split.inputs[0])
 def tile(r,k,j):
  m=nd('Mapping',-1400,600-j*370);m.inputs['Rotation'].default_value[2]=r;m.inputs['Scale'].default_value=(k,k*.94,k);connect(ptN,m.inputs[0])
  return m.outputs[0]
 g=tex('grass.jpg',(-995,660),tile(.66,.32,0))
 g2=tex('grass.jpg',(-995,310),tile(-.785,.73,1))
 s=tex('bunker-sand-v2.jpg',(-995,-100),tile(-.43,.42,2))
 g=mix(g,g2,.55,-570,515);g=mix(g,(1.16,1.43,1.23,1.),1.,-311,520,'MULTIPLY')
 f=fade(split.outputs['X'],-.05,.064,-374,-150)
 w=fade(split.outputs['Y'],.62,.94,-201,-503)
 top=mix(g,s,f,12,345);top=mix(top,(.11,.075,.042,1.),w,272,297)
 bump=nd('Bump',521,65);bump.inputs['Strength'].default_value=.22;bump.inputs['Distance'].default_value=.025;connect(top,bump.inputs['Height'])
 bs=nd('BsdfPrincipled',777,352);connect(top,bs.inputs['Base Color']);connect(bump.outputs[0],bs.inputs['Normal']);bs.inputs['Roughness'].default_value=.94
 connect(bs.outputs[0],nd('OutputMaterial',1140,320).inputs[0])
# Small wind ripples and a glancing reflection on lake water.
t=materials['Lake'].node_tree
bs=next(n for n in t.nodes if n.type=='BSDF_PRINCIPLED')
bs.inputs['Roughness'].default_value=.08;bs.inputs['Metallic'].default_value=.53
texc=nd('TexCoord',-1060,200);noise=nd('TexNoise',-750,200)
noise.inputs['Scale'].default_value=3.6;noise.inputs['Detail'].default_value=3.2
bump=nd('Bump',-460,150);bump.inputs['Strength'].default_value=.34;bump.inputs['Distance'].default_value=.017
t.links.new(texc.outputs['Object'],noise.inputs[0]);t.links.new(noise.outputs[0],bump.inputs['Height']);t.links.new(bump.outputs[0],bs.inputs['Normal'])
for name,tint in [('Thicket',(.35,.55,.31,1)),('Shrub',(.34,.09,.18,1))]:
 t=materials[name].node_tree;shade=next(n for n in t.nodes if n.type=='BSDF_PRINCIPLED')
 n=next(n for n in t.nodes if n.type=='TEX_IMAGE');n.location=(-780,370)
 mixer=nd('MixRGB',-415,420);mixer.blend_type='MULTIPLY';mixer.inputs[0].default_value=1.;mixer.inputs[2].default_value=tint
 t.links.new(n.outputs[0],mixer.inputs[1]);t.links.new(mixer.outputs[0],shade.inputs['Base Color'])
# Simple overcast lower hemisphere avoids stretched nadir in the overview and on reflective materials.
t=S.world.node_tree
z=nd('SeparateXYZ',-240,-320);t.links.new(next(n for n in t.nodes if n.type=='TEX_COORD').outputs['Generated'],z.inputs[0])
factor=nd('MapRange',-65,-350);factor.clamp=True;factor.inputs[1].default_value=-.16;factor.inputs[2].default_value=-.031;t.links.new(z.outputs['Z'],factor.inputs[0])
n=next(n for n in t.nodes if n.type=='TEX_ENVIRONMENT');bg=next(n for n in t.nodes if n.type=='BACKGROUND')
m=nd('MixRGB',180,-38);m.inputs[1].default_value=(.29,.37,.31,1)
t.links.new(factor.outputs[0],m.inputs[0]);t.links.new(n.outputs[0],m.inputs[2]);t.links.new(m.outputs[0],bg.inputs[0]);bg.location=(420,0);next(n for n in t.nodes if n.type=='OUTPUT_WORLD').location=(712,0)

# Remap the horizon once. The source photo's foreground rises out of view to avoid duplicate reeds, people or shorelines.
# The mapping scales angles around the complete vertical axis for a continuous azimuth seam.
t=S.world.node_tree
def shader_math(op,x,y,a,b):
 m=nd('Math',x,y);m.operation=op
 for i,v in enumerate([a,b]):
  if isinstance(v,(float,int)):m.inputs[i].default_value=v
  else:t.links.new(v,m.inputs[i])
 return m.outputs[0]
coord=next(n for n in t.nodes if n.type=='TEX_COORD');coord.location=(-2060,30)
z.location=(-1760,300)
az=shader_math('ARCTAN2',-1510,580,z.outputs[0],z.outputs[1])
uv=shader_math('MULTIPLY_ADD',-1300,580,az,1/(2*pi));uv.node.inputs[2].default_value=.5
ramp=nd('ValToRGB',-1070,580);ramp.color_ramp.interpolation='LINEAR';ramp.width=264
for i,(ang,shift) in enumerate(profileUV):
 el=ramp.color_ramp.elements[i] if i<2 else ramp.color_ramp.elements.new((ang+180)/360)
 el.position=(ang+180)/360;el.color=(shift,shift,shift,1.)
t.links.new(uv,ramp.inputs[0])
m=nd('CombineXYZ',-635,580)
t.links.new(shader_math('MULTIPLY',-765,391,ramp.outputs[0],pi),m.inputs[2])
v=nd('VectorMath',-410,501);v.operation='ADD';t.links.new(coord.outputs['Generated'],v.inputs[0]);t.links.new(m.outputs[0],v.inputs[1])
mapping.location=(-169,580);n.location=(90,640);t.links.new(v.outputs[0],mapping.inputs[0])
factor.inputs[1].default_value=-.061;factor.inputs[2].default_value=-.008

# A small amount of ambient transmission on shaded, thin foliage.
for key,k in [('Leaves',.23),('LeafDetail',.33),('ReedBlade',.11),('Plume',.115),('GrassTip',.11)]:
 t=materials[key].node_tree
 bs=next(o for o in t.nodes if o.type=='BSDF_PRINCIPLED')
 if bs.inputs['Base Color'].links:
  t.links.new(bs.inputs['Base Color'].links[0].from_socket,bs.inputs['Emission Color'])
  bs.inputs['Emission Strength'].default_value=k
  bs.inputs['Specular IOR Level'].default_value=.18

