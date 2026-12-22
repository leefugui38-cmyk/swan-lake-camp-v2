"""Native shading addendum for the packed Swan Lake V1.2 scene. No external images."""
def apply_native_banks():
    import bpy

    def node(t, kind, title, x, y):
        n = t.nodes.new('ShaderNode' + kind)
        n.label = title
        n.location = (x, y)
        return n

    def wire(t, source, dest):
        if isinstance(source, bpy.types.NodeSocket):
            t.links.new(source, dest)
        else:
            dest.default_value = source

    def ramp(t, src, start, end, low, high, title, x, y):
        n = node(t, 'MapRange', title, x, y)
        n.interpolation_type = 'SMOOTHSTEP'
        n.clamp = True
        for i, v in enumerate((src, start, end, low, high)):
            wire(t, v, n.inputs[i])
        return n.outputs[0]

    def math(t, op, a, b, title, x, y):
        n = node(t, 'Math', title, x, y)
        n.operation = op
        wire(t, a, n.inputs[0])
        wire(t, b, n.inputs[1])
        return n.outputs[0]

    def mix(t, a, b, amount, title, x, y, mode='MIX'):
        n = node(t, 'MixRGB', title, x, y)
        n.blend_type = mode
        for i, val in enumerate((amount, a, b)):
            wire(t, val, n.inputs[i])
        return n.outputs[0]

    def noise(t, pos, scale, detail, title, x, y):
        n = node(t, 'TexNoise', title, x, y)
        wire(t, pos, n.inputs['Vector'])
        n.inputs['Scale'].default_value = scale
        n.inputs['Detail'].default_value = detail
        n.inputs['Roughness'].default_value = .56
        return n

    def bump(t, h, height, strength, title, x, y, previous=None):
        n = node(t, 'Bump', title, x, y)
        wire(t, h, n.inputs['Height'])
        n.inputs['Strength'].default_value = strength
        n.inputs['Distance'].default_value = height
        if previous is not None:
            wire(t, previous, n.inputs['Normal'])
        return n.outputs['Normal']

    # Share the original UV-based Survey fields and the two photographic surface maps.
    # The three material slots all evaluate both sides of a boundary on the same surface.
    for name in ('Turf', 'Sand', 'Wet'):
        material = bpy.data.materials.get(name)
        if not material or material.get('bank_detail_v1'):
            continue
        t = material.node_tree
        bs = next(n for n in t.nodes if n.type == 'BSDF_PRINCIPLED')
        final = next(n for n in t.nodes if n.type == 'OUTPUT_MATERIAL')
        old_bump = next(n for n in t.nodes if n.type == 'BUMP')
        split = next(n for n in t.nodes if n.type == 'SEPXYZ')
        pos = next(n for n in t.nodes if n.type == 'TEX_COORD').outputs['Object']
        top = bs.inputs['Base Color'].links[0].from_node
        combined = top.inputs[1].links[0].from_node
        grass = combined.inputs[1].links[0].from_node
        sand = combined.inputs[2].links[0].from_node
        f = combined.inputs[0].links[0].from_node
        wetness = top.inputs[0].links[0].from_socket
        low = noise(t, pos, .52, 3.1, '草甸 · 生长色差', -1420, 1260)
        fine = noise(t, pos, 26., 2., '切边 · 细草与砂砾', -1400, -1150)
        variation = ramp(t, low.outputs[0], .23, .78, .74, 1.16, '草叶深浅', -1140, 1190)
        # Offset the original texture lookups in object space so the mirrored scans break up.
        offset = node(t, 'VectorMath', '打散重复纹理', -1780, 1150)
        offset.operation = 'SCALE'
        offset.inputs['Scale'].default_value = .46
        wire(t, low.outputs['Color'], offset.inputs[0])
        varied = node(t, 'VectorMath', '草地 · 连续采样', -1770, 730)
        varied.operation = 'ADD'
        wire(t, pos, varied.inputs[0])
        wire(t, offset.outputs[0], varied.inputs[1])
        for n in list(t.nodes):
            if n.type == 'MAPPING':
                wire(t, varied.outputs[0], n.inputs[0])
        grass.inputs[2].default_value = (1.025, 1.33, 1.17, 1.)
        edge = ramp(t, fine.outputs[0], .24, .77, -.014, .014, '草缘细部', -1110, -1130)
        outline = math(t, 'ADD', split.outputs['X'], edge, '沿原草坎轮廓', -800, -975)
        wire(t, outline, f.inputs[0])
        f.inputs[1].default_value = -.019
        f.inputs[2].default_value = .022
        dist = math(t, 'ABSOLUTE', outline, 0., '坑缘距离', -555, -940)
        turf_dark = ramp(t, dist, .01, .59, .63, 1., '坑沿深绿草皮', -350, -886)
        rich = math(t, 'MULTIPLY', variation, turf_dark, '草坡受光差异', -575, 1130)
        sod = mix(t, grass.outputs[0], rich, 1., '草皮', 30, 925, 'MULTIPLY')
        wire(t, sod, combined.inputs[1])
        # Centimetre-scale hollows. Vary their width, blend gently into the original scan,
        # and use the same field for cavity colour, roughness and the normal.
        churn = noise(t, pos, 5.9, 3.2, '砂地 · 踩踏与堆积', -1200, -1560)
        pushed = ramp(t, churn.outputs[0], .25, .71, .72, 1.11, '压砂与松砂', -900, -1530)
        powder = mix(t, sand.outputs[0], pushed, .70, '砂面细节', -170, -1480, 'MULTIPLY')
        wire(t, powder, combined.inputs[2])
        combined.location = (354, 485)
        top.location = (642, 475)
        old_bump.location = (971, 264)
        old_bump.inputs['Strength'].default_value = .31
        old_bump.inputs['Distance'].default_value = .012
        cavities = math(t, 'MULTIPLY', pushed, f.outputs[0], '砂地起伏', 708, -760)
        # Ease the normal at the border so there is no artificial step across grass.
        level = math(t, 'SUBTRACT', pushed, .91, '压砂相对高度', 160, -1020)
        wire(t, level, cavities.node.inputs[0])
        granular = bump(t, cavities, .076, .72, '脚印 · 微法线', 1240, 15, old_bump.outputs[0])
        tip = bump(t, fine.outputs[0], .009, .5, '碎草与砂粒', 1540, 35, granular)
        wire(t, tip, bs.inputs['Normal'])
        r = ramp(t, pushed, .72, 1.10, .59, .89, '压砂粗糙度', 490, -1160)
        leaf = ramp(t, low.outputs[0], .3, .69, .726, .89, '草叶粗糙度', 442, 1040)
        dry = mix(t, leaf, r, f.outputs[0], '砂与草皮反射', 942, 982)
        wet = mix(t, dry, (.47,.47,.47,1.), wetness, '潮湿岸线', 1300, 980)
        wire(t, wet, bs.inputs['Roughness'])
        bs.inputs['Specular IOR Level'].default_value = .13
        bs.location = (1840, 413)
        final.location = (2190, 425)
        material['bank_detail_v1'] = True

    # Thin backlighting is restricted to the individually modelled leaves and blades.
    # The cutout cards retain their original opacity gates and animated emission.
    for name in ('LeafDetail','Leaves','CrownA','CrownB','ReedBlade','Sedge','GrassTip','Plume'):
        material = bpy.data.materials.get(name)
        if not material or material.get('bank_detail_v1'):
            continue
        t = material.node_tree
        bs = next(n for n in t.nodes if n.type == 'BSDF_PRINCIPLED')
        final = next(n for n in t.nodes if n.type == 'OUTPUT_MATERIAL')
        colour = bs.inputs['Base Color'].links[0].from_socket
        mesh = name in ('LeafDetail','ReedBlade','GrassTip','Plume')
        bs.inputs['Specular IOR Level'].default_value = .27 if mesh else .115
        bs.inputs['Roughness'].default_value = .56 if mesh else .79
        if mesh:
            bs.location = (24, 370)
            coord = node(t, 'TexCoord', '叶片局部坐标', -1200,-212)
            veins = noise(t, coord.outputs['Object'], 105 if name=='LeafDetail' else 62, 2., '叶面 · 细纹', -945,-187)
            wire(t, bump(t,veins.outputs[0],.00089,.54,'叶面微起伏',-620,-170),bs.inputs['Normal'])
            rough = ramp(t, veins.outputs[0], .31,.72,.47,.70,'叶蜡粗糙度',-366,-471)
            wire(t, rough, bs.inputs['Roughness'])
            glow = node(t, 'BsdfTranslucent', '薄叶透光', 32,702)
            wire(t, colour, glow.inputs['Color'])
            mixer = node(t,'MixShader','背光 · 叶缘',369,514)
            mixer.inputs[0].default_value = .235 if name=='LeafDetail' else .145
            wire(t, bs.outputs[0],mixer.inputs[1])
            wire(t, glow.outputs[0],mixer.inputs[2])
            wire(t,mixer.outputs[0],final.inputs['Surface'])
            final.location = (650,460)
        else:
            normal = bump(t,colour,.007,.31,'树冠叶簇',-226,-414)
            wire(t,normal,bs.inputs['Normal'])
        material['bank_detail_v1'] = True
