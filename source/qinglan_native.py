"""Build the native, editable three-layer sky in background Blender.
Run in source with Blender -b --disable-autoexec ../天鹅湖_V1.2_风动云_逆光.blend --python-exit-code 1 -P photo_native.py
"""
from pathlib import Path
import os, bpy, math
from mathutils import Vector
assert bpy.app.background
D=bpy.data
s=bpy.context.scene
root=Path(__file__).resolve().parent
out=root.parent/'晴岚暮云'
assert Path(D.filepath).stem=='天鹅湖_V1.2_风动云_逆光'
assert (root/'clouds/qinglan.vdb').is_file()
bpy.context.preferences.filepaths.save_version=0
qa=os.getenv('LAKE_QA')
def find(tree,label):
    return next(n for n in tree.nodes if n.label==label)
def key(socket,v,f):
    socket.default_value=v
    socket.keyframe_insert(data_path='default_value',frame=f)
def mix(a,b,k):
    return tuple(x+(y-x)*k for x,y in zip(a,b))
def smooth(lo,hi,x):
    k=max(0.,min(1.,(x-lo)/(hi-lo)))
    return k*k*(3.-2.*k)
def anim_value(obj,field,x,frame):
    setattr(obj,field,x)
    obj.keyframe_insert(data_path=field,frame=frame)
s.frame_set(4321)
near=D.materials['低云 · 凝结水滴']
high=D.materials['高云 · 柔光薄云']
mat=near.copy()
mat.name='峰后流霞 · 东向积云'
t=mat.node_tree
if t.animation_data and t.animation_data.action:
    t.animation_data.action=t.animation_data.action.copy()
def n(label):
    return find(t,label)
def wire(target,v):
    for link in list(target.links): t.links.remove(link)
    if isinstance(v,bpy.types.NodeSocket):t.links.new(v,target)
    else:target.default_value=v
def node(kind,label,x,y):
    a=t.nodes.new('ShaderNode'+kind);a.label=label;a.location=x,y
    return a
# Leave the traced ridge mask intact. This bank needs full density at 11 km.
wire(n('远云淡化').inputs[1],1.)
n('远云淡化').label='远端主体'
n('消光系数').inputs[1].default_value=.0092
n('卷边与水汽').inputs['Scale'].default_value=.0091
# Rolling edge detail at the cloud boundary. Retain the contours of the real VDB.
ramp=n('云缘细节').inputs[1].links[0].from_node.inputs[0].links[0].from_node
ramp.inputs[3].default_value=.34
ramp.inputs[4].default_value=.74
n('厚云自遮光').inputs[1].links[0].from_node.inputs[1].default_value=.08
fade=n('逆光暗部').inputs[0].links[0].from_node
fade.inputs[1].default_value=.35;fade.inputs[2].default_value=.907
# A slightly contoured scattering response breaks up the rolls under the cap.
turb=node('MapRange','小尺度云腔',-73,-980)
turb.clamp=True;turb.interpolation_type='SMOOTHSTEP'
for i,v in enumerate([n('卷边与水汽').outputs['Fac'],.30,.7,.147,-.107]):wire(turb.inputs[i],v)
shell=node('Math','云腔明暗',226,-902);shell.operation='ADD'
wire(shell.inputs[0],n('厚云自遮光').outputs[0]);wire(shell.inputs[1],turb.outputs[0])
wire(fade.inputs[0],shell.outputs[0])
# Sunset light catches the cloud tops above the darkened basin.
alt=node('SeparateXYZ','海拔',-150,865)
wire(alt.inputs[0],n('空间位置').outputs['Position'])
grad=node('MapRange','金顶高度',101,830)
grad.interpolation_type='SMOOTHSTEP'
for i,v in enumerate([alt.outputs[2],958.,1650.,.0,1.]):wire(grad.inputs[i],v)
edge=node('Math','高处向阳',325,877);edge.operation='MULTIPLY'
wire(edge.inputs[0],grad.outputs[0]);wire(edge.inputs[1],n('逆光暗部').outputs[0])
extra=node('VectorMath','余晖上缘',572,900);extra.operation='SCALE'
wire(extra.inputs['Scale'],edge.outputs[0])
cross=node('VectorMath','夕阳云冠',1090,829);cross.operation='ADD'
wire(cross.inputs[0],n('薄边和云隙金光').outputs[0]);wire(cross.inputs[1],extra.outputs[0])
# Link sky visibility with western light. An occluded, low lobe stays slate
# even when a neighbouring high turret is lit. Controls are visible in the shader.
exposure=node('Math','云顶与云底受光',113,1055);exposure.operation='MULTIPLY_ADD'
wire(exposure.inputs[0],grad.outputs[0]);wire(exposure.inputs[1],.74);wire(exposure.inputs[2],.26)
split=node('Math','云体内透射',406,1115);split.operation='MULTIPLY'
wire(split.inputs[0],exposure.outputs[0]);wire(split.inputs[1],n('逆光暗部').outputs[0])
wire(n('受光与背光色差').inputs['Scale'],split.outputs[0])
wire(n('体积散射亮度').inputs[0],cross.outputs[0])
# Thin, open sky in the west- and east-facing camera sectors.
for m,k,step in [(near,.0018,48.),(high,.00048,75.)]:
    find(m.node_tree,'消光系数').inputs[1].default_value=k
    for vol in D.volumes:
        if len(vol.materials) and vol.materials[0]==m:vol.render.step_size=step
t0=s.world.node_tree
# Break the east-facing cloud bank away from the near veil.
for m in [near,high]:
    tree=m.node_tree
    def factor(tp,l,x,y):
        a=tree.nodes.new('ShaderNode'+tp);a.label=l;a.location=(x,y)
        return a
    axis=factor('VectorMath','东南 · 远景开口',-530,1210);axis.operation='DOT_PRODUCT'
    tree.links.new(find(tree,'观察方向').outputs[0],axis.inputs[0])
    axis.inputs[1].default_value=(.954,-.227,.189)
    gape=factor('MapRange','稀薄云带',-295,1210);gape.interpolation_type='SMOOTHSTEP';gape.clamp=True
    tree.links.new(axis.outputs['Value'],gape.inputs[0])
    for i,v in enumerate([.841,.957,1.,.025]):gape.inputs[i+1].default_value=v
    blend=factor('Math','山巅晴空',-75,1210);blend.operation='MULTIPLY'
    ext=find(tree,'消光系数').inputs[0]
    tree.links.new(ext.links[0].from_socket,blend.inputs[0]);tree.links.new(gape.outputs[0],blend.inputs[1])
    tree.links.new(blend.outputs[0],ext)
# Keep the cool mountain silhouettes distinct from the fiery bank.
land=find(t0,'同一条山水分界').inputs[2]
mist=t0.nodes.new('ShaderNodeMixRGB');mist.label='峰间暮霭';mist.location=(490,-1060)
mist.inputs[2].default_value=(.139,.161,.185,1)
t0.links.new(land.links[0].from_socket,mist.inputs[1]);t0.links.new(mist.outputs[0],land)
# Give shaded grass and leaf canopies a soft fill near sunset.
cgroup=D.collections.new('27 桂海晴岚 · 远积云与高层碎云')
s.collection.children.link(cgroup)
light=D.lights.new('湖岸 · 散射余光','SUN')
light.color=(1.,.83,.65)
light.angle=.55
light.use_shadow=False
fill=D.objects.new('山前散射',light);cgroup.objects.link(fill)
fill.rotation_euler=(math.radians(15),math.radians(-39),0)
# The broad night fill lights the land only. A glossy 8-degree disc would
# otherwise rise on the water without a corresponding source in the sky.
D.objects['夜空补光'].visible_glossy=False
fill.visible_glossy=False
for i in range(289):
    f=1+20*i;a=(i/12-6)*math.pi/12
    el=.906*math.sin(a);east=math.cos(a)
    daylight=smooth(-.144,.20,el)
    evening=smooth(-.3,.4,-east)
    sunset=evening*smooth(-.093,-.008,el)*(1-smooth(.014,.093,el))
    gloaming=smooth(-.119,-.014,el)*(1-smooth(.014,.195,el))
    # On September 30 the east cloud remained white at about +5 degrees,
    # warm apricot at +1.6 and deep coral as the sun sank below the horizon.
    apricot=evening*smooth(.002,.027,el)*(1-smooth(.027,.083,el))
    cool_gap=evening*smooth(.026,.093,el)*(1-smooth(.17,.42,el))
    top=mix((.008,.02,.056),(1.07,1.023,.879),smooth(-.076,.075,el))
    bottom=mix((.003,.009,.026),(.23,.303,.369),daylight)
    top=mix(top,(1.53,.49,.206),sunset)
    bottom=mix(bottom,(.217,.166,.214),sunset)
    top=mix(top,(1.38,.659,.312),apricot)
    bottom=mix(bottom,(.267,.229,.258),apricot)
    key(n('受光与背光色差').inputs[0],tuple(a-b for a,b in zip(top,bottom)),f)
    key(n('云底颜色').inputs[1],bottom,f)
    key(extra.inputs[0],(.267*sunset,.343*sunset,-.039*sunset),f)
    sky=mix((.002,.006,.019),(.048,.169,.441),daylight)
    horizon=mix((.009,.021,.06),(.332,.604,.782),daylight)
    horizon=mix(horizon,(.516,.363,.283),gloaming)
    sky=mix(sky,(.019,.058,.163),gloaming*.85)
    sky=mix(sky,(.018,.14,.413),cool_gap)
    horizon=mix(horizon,(.128,.397,.672),cool_gap)
    key(find(t0,'天顶').outputs[0],(*sky,1),f)
    key(find(t0,'地平线').outputs[0],(*horizon,1),f)
    key(mist.inputs[0],.23*gloaming+.07*daylight,f)
    anim_value(light,'energy',.69*gloaming+.042*daylight,f)
# The bank is registered in metres in lake coordinates. Link displacement,
# not absolute coordinates, so there is no offset by the lake centre.
volume=D.volumes.new('东偏南 · 峰后积云')
volume.filepath=str(root/'clouds/qinglan.vdb')
volume.render.step_size=12.;volume.display.density=.011
volume.materials.append(mat)
bank=D.objects.new('103° · 暮色积云',volume)
cgroup.objects.link(bank)
# The VDB is already in lake coordinates. Counteract scaling about its foot,
# leaving the original XY translation channels available to the wind drivers.
# Use an independent world-space 4D humidity field for changing lobe outlines.
# Thin fragments evaporate before the optically thick centre. The extinction
# socket drives both absorption and scattering, including rays from the lake.
humid=node('TexNoise','局地湿度 · 云团生消',-1470,1190)
humid.noise_dimensions='4D'
wire(humid.inputs['Vector'],n('空间位置').outputs['Position'])
humid.inputs['Scale'].default_value=.00178
humid.inputs['Detail'].default_value=3.2
gate=node('MapRange','水汽凝结与蒸散',-1190,1180)
gate.interpolation_type='SMOOTHSTEP';gate.clamp=True
wire(gate.inputs[0],humid.outputs['Fac'])
wire(gate.inputs[3],0.);wire(gate.inputs[4],1.)
body=n('远端主体')
shade=node('Math','云体 · 阳面蒸散',-952,1105);shade.operation='MULTIPLY'
wire(shade.inputs[0],n('OpenVDB 密度').outputs['Density'])
wire(shade.inputs[1],gate.outputs[0])
wire(body.inputs[0],shade.outputs[0])
for minute in range(1441):
    f=1+4*minute
    # A growing afternoon updraft, temporary gaps, then a cooling anvil.
    el=.906*math.sin((minute-360)*math.pi/720)
    build=smooth(745,1040,minute)
    decay=smooth(.005,.087,-el) if minute>1080 else 0.
    lull=1.-.32*smooth(925,958,minute)*(1.-smooth(958,988,minute))
    phase=(minute-1080)*.074
    lift=build*lull
    height=.70+.30*lift+.018*lift*math.sin(phase)-.14*decay
    width=.84+.16*build+.014*lift*math.sin(phase*.57)+.067*decay
    depth=.79+.21*lift+.03*lift*math.sin(phase*1.55)
    scale=(depth,width,height)
    anim_value(bank,'scale',scale,f)
    anim_value(bank,'delta_location',(10666*(1-depth),-2440*(1-width),360*(1.-height)),f)
    wet=lift*(1.-decay)
    # Alter erosion at a larger scale than the pre-existing rim turbulence.
    dry=.092+.482*(1.-wet)+.12*decay+.03*math.sin(phase*1.68)
    key(gate.inputs[1],dry,f);key(gate.inputs[2],dry+.24,f)
    key(humid.inputs['W'],(minute-1080)*.027,f)
    key(n('消光系数').inputs[1],.0092*wet*(1.+.093*math.sin(phase*.74)),f)
bank.display_type='BOUNDS'
bank.visible_diffuse=False;bank.visible_transmission=False;bank.visible_shadow=False
assert volume.grids.load()
assert {'density','color'}<=set(g.name for g in volume.grids)
wind=D.objects['积云 · 风向平移']
for axis in range(2):
    curve=bank.driver_add('location',axis);drv=curve.driver;drv.type='SCRIPTED'
    v=drv.variables.new();v.type='SINGLE_PROP';v.name='wind'
    v.targets[0].id=wind;v.targets[0].data_path='location['+str(axis)+']'
    drv.expression='0.83*(wind-('+str(float(wind.location[axis]))+'))'
bank['说明']='东偏南约 103°。午后水汽聚集，近黄昏云顶发亮。太阳落下约 5° 时散尽。云底锚定，风场、升流与湿度共同影响云形。'
lake=D.materials['Lake'].node_tree
water=next(q for q in lake.nodes if q.type=='BSDF_PRINCIPLED')
water.inputs['Roughness'].default_value=.032
water.inputs['Metallic'].default_value=.472
for a in lake.nodes:
    if a.type=='BUMP':a.inputs['Strength'].default_value*=.27
def camera(name,pos,az,el,mm):
    c=D.cameras.new(name);c.clip_end=26000;c.lens=mm
    ob=D.objects.new(name,c);cgroup.objects.link(ob);ob.location=pos
    direction=Vector((math.sin(math.radians(az)),math.cos(math.radians(az)),math.tan(math.radians(el))))
    ob.rotation_euler=direction.to_track_quat('-Z','Y').to_euler()
    return ob
s.camera=camera('西岸 · 峰后流霞',(63.,32.,1.45),103.45,3.55,45.45)
camera('西岸 · 金顶近观',(62.,37.,1.66),103.4,6.5,71.)
s.frame_set(4321)
s.render.engine='CYCLES';s.cycles.volume_step_rate=1.26;s.cycles.volume_preview_step_rate=3.
s.cycles.volume_max_steps=230
s.cycles.samples=18;s.cycles.use_denoising=True
s.render.resolution_x=1600;s.render.resolution_y=900;s.render.resolution_percentage=100
s.render.image_settings.file_format='JPEG';s.render.image_settings.quality=97
s.render.filepath='//桂海晴岚_Cycles.jpg'
s['云层']='三组可编辑 OpenVDB 体积，低层积云、高层薄云及峰后远云。按地方太阳时进行光照演示。'
s['版本']='桂海晴岚 · 湖上暮云'
s['云团造型']='东南远云体积由 Blender 内的 qinglan_bake.py 塑形。材质内的高度与透射可调，三组体积均已内嵌。'
source=D.texts.load(str(root/'qinglan_bake.py'),internal=True)
source.use_module=False
for a in bpy.context.screen.areas:
    if a.type=='VIEW_3D':
        a.spaces.active.camera=s.camera
        a.spaces.active.clip_end=26000
        a.spaces.active.region_3d.view_perspective='CAMERA'
for title,f in [('午后初聚',3481),('峰顶白云',4228),('晚霞渐浓',4293),('峰后金顶',4321),('云缘消散',4369),('云团散尽',4413)]:
    s.timeline_markers.new(title,frame=f)
print('Bank',bank.location[:],bank.dimensions[:],flush=True)
if not qa:
    out.mkdir(exist_ok=True)
    bpy.ops.file.pack_all()
    bpy.context.view_layer.objects.active=bank
    bank.select_set(True)
    assert all(v.packed_file for v in D.volumes)
    bpy.ops.wm.save_as_mainfile(filepath=str(out/'桂海晴岚_湖上暮云.blend'),compress=True,relative_remap=False)
s.render.filepath=qa or str(out/'桂海晴岚_Cycles.jpg')
s.render.resolution_x=int(os.getenv('LAKE_WIDTH','1440'));s.render.resolution_y=round(s.render.resolution_x*.5625)
s.cycles.samples=int(os.getenv('LAKE_SAMPLES','13'))
if qa:
    s.frame_set(int(os.getenv('LAKE_FRAME','4321')))
    s.cycles.volume_step_rate=1.26
bpy.ops.render.render(write_still=True)
