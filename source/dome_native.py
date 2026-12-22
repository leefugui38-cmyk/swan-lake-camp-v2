"""Generate the four-volume Blender workbench. Use from source in background mode.

Blender -b --disable-autoexec ../晴岚暮云/桂海晴岚_云层工作台.blend --python-exit-code 1 -P dome_native.py
DOME_TEST=base renders the old sky from the new cameras without saving the .blend.
DOME_TEST=layers checks the two existing cloud decks before adding the ice layer.
DOME_TEST=all previews the finished sky without saving. DOME_PACK_ONLY=1 embeds existing
JPEGs in a fresh workbench. DOME_RENDER_ONLY=1 renders only. DOME_SHOTS takes a list of
azimuth@HHMM (local solar time). DOME_WIDTH and DOME_SAMPLES control the JPEGs.
"""
import bpy
from math import radians, pi, sin, cos, tan
from mathutils import Vector
from pathlib import Path
import os

D = bpy.data
s = bpy.context.scene
src = Path(__file__).resolve().parent
out = src.parent / '全天云境'
assert bpy.app.background and Path(D.filepath).stem == '桂海晴岚_云层工作台'
out.mkdir(exist_ok=True)
bpy.context.preferences.filepaths.save_version = 0
test = os.getenv('DOME_TEST')
shots = os.getenv('DOME_SHOTS', '68@1508' if test else '68@1508 137@1508 48@1508 103@1757 276@1748').split()
width = int(os.getenv('DOME_WIDTH', '672' if test else '1440'))
samples = int(os.getenv('DOME_SAMPLES', '3' if test else '9'))
new = D.collections.new('28 全天云境 · 冰晶层与取景')
s.collection.children.link(new)
cams = {}

def camera(az, el, label):
    c = D.cameras.new(f'全天云境 {az:03}° · {label}')
    c.lens = 18/tan(radians(32.5))
    c.sensor_fit = 'HORIZONTAL'
    c.clip_end = 45000
    c.passepartout_alpha = 1.
    obj = D.objects.new(c.name, c)
    new.objects.link(obj)
    obj.location = (232.,43.,2.02) if az == 276 else (63.,32.,1.45)
    d = Vector((sin(radians(az)), cos(radians(az)), tan(radians(el))))
    obj.rotation_euler = d.to_track_quat('-Z','Y').to_euler()
    cams[az] = obj
    return obj

for spec in [(68,21,'东偏北'),(137,21,'东南'),(48,21,'东北'),(103,10,'峰后'),(276,15,'西照'),(0,81,'天顶')]:
    camera(*spec)
for c in D.cameras:
    c.clip_end = max(c.clip_end,45000)
s.frame_set(3633)
s.camera = cams[68]

def find(t,label):
    return next(n for n in t.nodes if n.label == label)

def key(sock,v,frame):
    sock.default_value = v
    sock.keyframe_insert(data_path='default_value',frame=frame)

def smooth(a,b,x):
    x = max(0., min(1., (x-a)/(b-a)))
    return x*x*(3.-2.*x)

def mix(a,b,u):
    return tuple(x+(y-x)*u for x,y in zip(a,b))

def tint(mat, deck):
    # Keep the original mountain occultation and directional VDB transport.
    # The high ice cloud has no camera-relative aperture.
    t = mat.node_tree
    def n(label):
        return find(t,label)
    def wire(target,v):
        if isinstance(v,bpy.types.NodeSocket):
            t.links.new(v,target)
        else:
            target.default_value = v
    def node(name,label,x,y):
        a = t.nodes.new('ShaderNode'+name)
        a.location = (x,y)
        a.label = label
        return a
    def math(op,label,x,y,*args):
        a = node('Math',label,x,y)
        a.operation = op
        for i,v in enumerate(args):
            wire(a.inputs[i],v)
        return a.outputs[0]
    def ramp(label,x,y,*args):
        a = node('MapRange',label,x,y)
        a.clamp = True
        a.interpolation_type = 'SMOOTHSTEP'
        for i,v in enumerate(args):
            wire(a.inputs[i],v)
        return a.outputs[0]
    ice = deck == 2
    if ice:
        wire(n('消光系数').inputs[0],n('云缘细节').outputs[0])
        for lab in ['东南 · 远景开口','稀薄云带','山巅晴空']:
            t.nodes.remove(n(lab))
    else:
        # Preserve the distant cumulus sightline without a stark hole.
        aperture = n('稀薄云带')
        for i,v in enumerate([.902,.988,.94,.135]):
            aperture.inputs[i+1].default_value = v
    fall = n('远云淡化').inputs[1].links[0].from_node
    fall.inputs[1].default_value = (6750.,10400.,17800.)[deck]
    fall.inputs[2].default_value = (3260.,6100.,13300.)[deck]
    fall.label = '天际线雾化 · 米'
    noise = n('卷边与水汽')
    noise.inputs['Scale'].default_value = (.039,.017,.0107)[deck]
    noise.inputs['Detail'].default_value = 3.9
    noise.inputs['Roughness'].default_value = .58
    erosion = n('云缘细节').inputs[1].links[0].from_node
    erosion.inputs[1].default_value = 1.98
    r = erosion.inputs[0].links[0].from_node
    r.label = '细碎结构'
    r.inputs[1].default_value,r.inputs[2].default_value = .43,.566
    # Bring out fine parcels where the base grid straddles saturation.
    # The variation is in local space and travels with the material.
    density = n('OpenVDB 密度').outputs['Density']
    moisture = math('MULTIPLY_ADD','水汽扰动',-1190,950,noise.outputs['Fac'],.91,-.455)
    eddy = math('ADD','瞬时水汽',-955,950,density,moisture)
    gate = ramp('凝结分布',-740,950,eddy,(.047,.016,.007)[deck],
                (.218,.15,.094)[deck],.008,1.)
    shaped = math('MULTIPLY','云隙',-493,950,density,gate)
    wire(n('远云淡化').inputs[0],shaped)
    # RGB channels carry East/up/West visibility integrated through local voxels.
    dep = n('厚云自遮光').inputs[1].links[0].from_node
    dep.inputs[1].default_value = (.25,.17,.09)[deck]
    light = n('逆光暗部').inputs[0].links[0].from_node
    light.label = '层内受光'
    light.inputs[1].default_value,light.inputs[2].default_value = ((.055,.74),(.08,.835),(.075,.93))[deck]
    cavity = math('MULTIPLY_ADD','细部遮光',50,-970,noise.outputs['Fac'],-1.27,.635)
    depth = math('ADD','厚薄差异',315,-970,n('厚云自遮光').outputs[0],cavity)
    wire(light.inputs[0],depth)
    # Forward silver lining needs a low optical depth and a clear sunward path.
    open_edge = ramp('斜照薄缘',477,-1035,density,.016,(.43,.36,.31)[deck],1.,.085)
    silver = math('MULTIPLY','透光边部',743,-910,open_edge,n('朝阳透光').outputs[0])
    wire(n('薄边透光').inputs['Scale'],silver)
    # Roll off the low sun through backlit thin wisps, retaining a cooler core.
    # The volume transfer has its own angular response and never tints the whole sky.
    angle = n('逆光方向').outputs['Value']
    border = ramp('透光夹角',-230,-1100,angle,.28,.99,.09,1.)
    sunlit = math('MULTIPLY','边缘亮度',-12,-1280,border,open_edge)
    fringe = math('MULTIPLY','朝阳镶边',302,-1340,sunlit,n('逆光暗部').outputs[0])
    combined = math('MULTIPLY_ADD','轻薄透射',780,-1285,fringe,.55,silver)
    wire(n('薄边透光').inputs['Scale'],combined)
    for i in range(289):
        f = 1+i*20
        a = (i/12-6)*pi/12
        el = sin(a)*.906
        e = el+(.011,.021,.033)[deck]
        day = smooth(-.164,.235,e)
        dawn = smooth(-.129,.028,e)*(1-smooth(.033,.263,e))
        gold = smooth(-.075,.021,e)*(1-smooth(.041,.196,e))
        coral = smooth(-.112,-.051,e)*(1-smooth(-.038,.034,e))
        base = mix((.003,.008,.02),(.117,.175,.25),day)
        base = mix(base,(.168,.158,.204),.55*dawn)
        top = mix((.018,.035,.076),(1.25,1.217,1.17),smooth(-.115,.155,e))
        top = mix(top,(1.45,.804,.377),gold*.79)
        top = mix(top,(.942,.371,.265),coral*.74)
        key(n('云底颜色').inputs[1],base,f)
        key(n('受光与背光色差').inputs[0],tuple(x-y for x,y in zip(top,base)),f)
        key(n('薄边透光').inputs[0],(.57*day+2.63*gold+.516*coral,
                                     .50*day+1.37*gold+.204*coral,
                                     .43*day+.352*gold+.097*coral),f)
        phase = (i-192)*.081+1.34*deck
        strength = (.00425,.00094,.00252)[deck]
        wet = (.14+.86*smooth(-.127,.08,e))*(1+.13*sin(phase)+.054*cos(1.97*phase))
        key(n('消光系数').inputs[1],strength*wet,f)
        key(gate.node.inputs[1],(.132,.070,.049)[deck]
            +(.04,.024,.013)[deck]*sin(phase*1.51),f)
    # Reuse the native 12-minute key spacing to avoid interleaved legacy W keys.
    if ice:
        for tick in range(121):
            key(noise.inputs['W'],.0456*tick,1+48*tick)
    return mat

if test != 'base':
    lower = D.materials['低云 · 凝结水滴']
    middle = D.materials['高云 · 柔光薄云']
    if test != 'layers':
        upper = middle.copy()
        upper.name = '晴岚 · 冰晶卷云'
        t = upper.node_tree
        if t.animation_data and t.animation_data.action:
            t.animation_data.action = t.animation_data.action.copy()
        vol = D.volumes.new('晴岚 · 4.17 km 冰晶层')
        vol.filepath = str(src/'clouds/cirros.vdb')
        vol.materials.append(tint(upper,2))
        vol.render.step_size = 22.
        vol.display.density = .024
        assert vol.grids.load() and {'density','color'} <= {g.name for g in vol.grids}
        ice = D.objects.new('4170 米 · 高空冰晶',vol)
        new.objects.link(ice)
        ice.parent = D.objects['风场 · 自动或手动']
        ice.display_type = 'BOUNDS'
        ice.visible_diffuse = ice.visible_transmission = ice.visible_shadow = False
        # Reuse the wind controller for both automatic and manual flow.
        for axis in (0,1):
            driver = ice.driver_add('location',axis).driver
            driver.type = 'SCRIPTED'
            var = driver.variables.new()
            var.type = 'SINGLE_PROP'
            var.name = 'wind'
            var.targets[0].id = D.objects['积云 · 风向平移']
            var.targets[0].data_path = f'location[{axis}]'
            driver.expression = '1.6541*wind'
    for idx,mat in enumerate((lower,middle)):
        tint(mat,idx)
        for volume in D.volumes:
            if len(volume.materials)>0 and volume.materials[0] == mat:
                volume.render.step_size = (6.4,14.)[idx]

if os.getenv('DOME_METAL','1') != '0':
    pref = bpy.context.preferences.addons['cycles'].preferences
    if any(t[0]=='METAL' for t in pref.get_device_types(bpy.context)):
        pref.compute_device_type = 'METAL'
        pref.refresh_devices()
        for device in pref.devices:
            device.use = (device.type=='METAL')
        if any(device.use for device in pref.devices):
            s.cycles.device = 'GPU'

s.render.engine = 'CYCLES'
s.render.image_settings.file_format = 'JPEG'
s.render.image_settings.quality = 97
s.render.resolution_percentage = 100
s.render.resolution_x = width
s.render.resolution_y = round(width*7/12)
s.render.use_border = False
s.render.filter_size = 1.05
s.cycles.samples = samples
s.cycles.volume_step_rate = float(os.getenv('DOME_STEP', '2.4' if test else '1.24'))
s.cycles.volume_max_steps = 448
s.cycles.volume_biased = True
s.cycles.use_denoising = os.getenv("DOME_DENOISE", "1") == "1"
s.cycles.use_preview_denoising = True
s.cycles.volume_preview_step_rate = 2.8
s.render.filepath = '//全天云境_当前帧.jpg'

# Keep all samples inside the rebuilt file, including the legacy three renders.
if not test:
    bpy.ops.file.pack_all()
    assert len(D.volumes)==4 and all(v.packed_file for v in D.volumes)
    print('EMBEDDED',[(v.name,v.packed_file.size) for v in D.volumes],flush=True)
pictures = []
for spec in shots:
    az, stamp = spec.split('@')
    az = int(az)
    s.camera = cams[az]
    s.frame_set(1 + (int(stamp[:2])*60+int(stamp[2:]))*4)
    path = out / f'{"预览" if test else "Cycles"}_{az:03}°_{stamp}.jpg'
    s.render.filepath = str(path)
    print('RENDER',path.name, s.camera.name, s.frame_current, flush=True)
    if os.getenv('DOME_PACK_ONLY')!='1':
        bpy.ops.render.render(write_still=True)
    if not test:
        im = D.images.load(str(path),check_existing=False)
        im.name = f'{s.frame_current}  {az:03}° · {stamp[:2]}时{stamp[2:]}分 · 全天云境'
        im.pack()
        im.use_fake_user = True
        pictures.append(im)
        assert im.packed_file
    print('DONE',path.name, flush=True)

if not test and os.getenv('DOME_RENDER_ONLY') != '1':
    s.frame_set(3633)
    s.camera = cams[68]
    s.render.filepath = '//全天云境_当前帧.jpg'
    s['版本'] = '桂海晴岚 · 全天云境'
    s['时间轴说明'] = '地方太阳时。3633 午后云隙，4273 西照，4309 峰后晚霞，4413 远云散去。'
    s['云层'] = '四组独立 OpenVDB 体积。积云、高层薄云、峰后积云及 4.17 至 5.08 千米冰晶层。'
    s['云团造型'] = '各层继承统一风场。体积的密度、消光、透射、背光和凝结分布均可单独调节。'
    ice['说明'] = '上层云覆盖 38.9 × 38.9 千米，平移速度是低层的 1.6541 倍。使用东、天顶、西三个方向预积分的体积透光率。风向来自「风场 · 自动或手动」。'
    D.objects['风场 · 自动或手动']['说明'] = '启用手动风可调整来向和风速。零风停止平移，层内水汽仍会变化。'
    for obj in bpy.context.selected_objects:
        obj.select_set(False)
    ice.select_set(True)
    bpy.context.view_layer.objects.active = ice
    for area_name in ('云层取景','湖岸建模','云层材质'):
        for area in D.workspaces[area_name].screens[0].areas:
            if area.type == 'VIEW_3D':
                space = area.spaces.active
                space.camera = s.camera
                space.clip_end = 45000
                space.region_3d.view_perspective = 'CAMERA'
    for area in D.workspaces['渲染留样'].screens[0].areas:
        if area.type=='IMAGE_EDITOR':
            area.spaces.active.image = pictures[0]
            area.spaces.active.show_region_ui = False
    for frame,tag in [(3633,'午后云隙'),(4273,'落日西照'),(4309,'峰后晚霞')]:
        s.timeline_markers.new(tag,frame=frame)
    old = D.texts['读我 · 桂海晴岚云层']
    old.name = '原工作台 · 旧版留样说明'
    notes = D.texts.new('读我 · 全天云境')
    notes.write("""桂海晴岚 · 全天云境

从「渲染留样」看 Cycles 实渲结果。在图像选择器里搜「全天云境」即可切换新版留样。
三处午后取景都在 3633 帧。方位从正北顺时针计，水平视场 65°，仰角 21°。
「云层取景」默认 068°。在大纲视图选 137° 或 048° 相机，用「视图 > 相机 > 设置活动物体为相机」切换，按 F12 重渲。
103° 朝向峰后晚霞，转到 4309 帧。276° 朝向西岸，转到 4273 帧。000° 相机用于检查天顶。
旧相机和三张旧版留样也已保留，可按 4228、4321、4413 检索原版留样。

在「云层材质」中选「4170 米 · 高空冰晶」编辑最上层。节点「凝结分布」控制云隙，「细碎结构」控制卷边，
「斜照薄缘」与「透光夹角」调节逆光透射范围。「消光系数」随时间变化，修改后可插入关键帧。
「风场 · 自动或手动」控制位移，风向按来向角度输入，正北 0°，西风 270°。零风时仍保留水汽变化。
体积内的方向透光率由 OpenVDB 预积分提供，Cycles 通过吸收和体积光源进行步进积分。
网页使用相同的体积密度数据，实时采样与离线渲染有所差别。

时间轴保持原工程地方太阳时，每分钟 4 帧。网页按桂林民用时间与日期计算太阳位置，节点时间无需一一对应。
""")
    for file in ('dome_bake.py','dome_native.py'):
        source = D.texts.load(str(src/file),internal=True)
        source.use_module = False
    assert len([i for i in D.images if 'Cycles' in i.name and i.packed_file]) >= 3
    assert all(i.packed_file for i in pictures)
    bpy.context.view_layer.update()
    result = out/'桂海晴岚_全天云境.blend'
    bpy.ops.wm.save_as_mainfile(filepath=str(result),compress=True,relative_remap=False)
    print('SAVED',result,len(pictures),s.camera.name,s.frame_current,flush=True)
