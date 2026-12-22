"""Black swans • +X is forward, lake surface is z=0. Executed by west.py."""
def _build_swans_v12():
    import bpy
    from math import cos, sin, pi, atan2, tau
    from mathutils import Vector
    import random
    from array import array

    db = bpy.data
    scene = bpy.context.scene
    flock = db.collections.new("16 湖上 · 黑天鹅与尾波")
    scene.collection.children.link(flock)
    rng = random.Random(20261205)

    def finish(name, roughness):
        mat = db.materials.new(name)
        mat.use_nodes = True
        mat.use_backface_culling = True
        tree = mat.node_tree
        bsdf = next(n for n in tree.nodes if n.type == 'BSDF_PRINCIPLED')
        bsdf.inputs['Roughness'].default_value = roughness
        bsdf.inputs['Specular IOR Level'].default_value = .33
        colour = tree.nodes.new("ShaderNodeVertexColor")
        colour.layer_name = "Plumage"
        colour.location = (-360, 250)
        tree.links.new(colour.outputs['Color'], bsdf.inputs['Base Color'])
        return mat

    graphite = finish("Swan • graphite", .61)
    ripple = finish("Swan • wake", .19)

    # Ring lofts share a smooth skin. Point colours are stored in display sRGB.
    verts, faces, rgba = [], [], array('f')
    def point(position, colour):
        verts.append(position)
        rgba.extend(c / 255 for c in colour)
        rgba.append(1)
        return len(verts) - 1

    def connect(a,b):
        n = len(a)
        for k in range(n):
            faces.append((a[k-1], a[k], b[k], b[k-1]))

    def mesh(name, material, origin=(0,0,0)):
        data = db.meshes.new(name)
        offset = Vector(origin)
        data.from_pydata([Vector(p) - offset for p in verts], [], faces)
        data.update()
        data.polygons.foreach_set("use_smooth", [True]*len(faces))
        col = data.color_attributes.new(name="Plumage", type='BYTE_COLOR', domain='POINT')
        col.data.foreach_set("color_srgb", rgba)
        data.color_attributes.active_color = col
        data.materials.append(material)
        verts.clear()
        faces.clear()
        del rgba[:]
        return data

    def scale(rgb, f):
        return tuple(max(0,min(255,c*f)) for c in rgb)

    def spline(path, steps):
        rows = [Vector(q) for q in path] if len(path[0]) <= 4 else path
        out = []
        for k in range(len(rows)-1):
            a,b,c,d = rows[max(0,k-1)],rows[k],rows[k+1],rows[min(k+2,len(rows)-1)]
            for j in range(steps):
                t=j/steps
                out.append(tuple(.5*(2*y+t*(z-x+t*(2*x-5*y+4*z-w+t*(w-x+3*(y-z))))) for x,y,z,w in zip(a,b,c,d)))
        return out+[tuple(rows[-1])]

    def loft(rows, n, colour, bend=False, lateral=0):
        prev=None
        for i,(x,z,w,h) in enumerate(rows):
            v,u=0,1
            if bend:
                p,q=rows[max(0,i-1)],rows[min(i+1,len(rows)-1)]
                theta=atan2(q[1]-p[1],q[0]-p[0])
                v,u=-sin(theta),cos(theta)
            ring=[]
            for k in range(n):
                angle=tau*k/n
                t=sin(angle)
                rgb=colour(i,x,t) if callable(colour) else colour
                ring.append(point((x+h*t*v, lateral+w*cos(angle), z+h*t*u),rgb))
            if prev is not None:
                connect(prev,ring)
            else:
                faces.append(tuple(reversed(ring)))
            prev=ring
        faces.append(tuple(prev))

    def ellipsoid(center,radii,rgb,n=12,steps=7):
        x,y,z=center
        dx,dy,dz=radii
        rows=[]
        for k in range(steps+1):
            a=pi*(k+.06)/(steps+.12)
            rows.append((x-dx*cos(a),z,dy*sin(a),dz*sin(a)))
        loft(rows,n,rgb,lateral=y)

    # Convex vanes taper around a raised central shaft. Turned primaries carry
    # brighter slate tips. Near-white flight feathers are tucked underneath.
    def feather(path,normal,width,shade):
        spine=[Vector(p) for p in spline(path,2)]
        prev=None
        for k,ctr in enumerate(spine):
            axial=(spine[min(k+1,len(spine)-1)]-spine[max(0,k-1)]).normalized()
            if not k:
                side=Vector(normal).cross(axial).normalized()
            else:
                # Parallel transport keeps the tip untwisted through its curl.
                side=(side-axial*side.dot(axial)).normalized()
            up=axial.cross(side)
            t=k/(len(spine)-1)
            r=width*(.035+sin(pi*t)**.56)*(1.1-.23*t)
            tint=.74+.35*t
            section=[(-1,-.14,1.23),(-.76,-.014,.93),(-.23,.095,.98),(.0,.118,1.15),(.24,.095,1.02),(.7,.0,.97),(1,-.14,1.20),(0,-.28,.66)]
            ring=[point(ctr+r*(side*x+up*y),scale(shade,tint*f)) for x,y,f in reversed(section)]
            if prev:
                connect(prev,ring)
            prev=ring

    body=spline([
        (-.566,.158,.005,.005),(-.498,.143,.069,.036),(-.397,.109,.111,.072),
        (-.290,.087,.155,.124),(-.165,.087,.196,.165),(-.038,.088,.208,.184),
        (.103,.086,.196,.180),(.207,.090,.174,.158),(.289,.089,.135,.117),
        (.350,.093,.091,.084),(.379,.093,.044,.047),(.392,.089,.004,.005)
    ],3)
    loft(body,26,lambda i,x,t:scale((32,36,43),.92+.23*t+.08*sin(172*x)))
    for sign in (-1,1):
        for i in range(4):
            f=i/3
            feather([(-.24,sign*.056*f,.146),(-.415,sign*.085*f,.165),(-.554+f*.04,sign*.089*f,.208-f*.023)],(0,sign*f*.2,1),.044,(41,44,50))
        feather([(-.117,sign*.149,.141),(-.285,sign*.163,.121),(-.417,sign*.105,.136)],(0,sign,.7),.022,(184,181,170))
        # Scapulars follow the rounded flank. Root rows disappear into the breast.
        for row in range(4):
            for i in range(5):
                a=.01+.335*row+.047*(i%2)
                xs=.258-.099*i-.017*row
                span=.187+.03*rng.random()
                line=[]
                for j in range(4):
                    t=j/3
                    px=xs-t*span
                    b=min(len(body)-2,next((l for l in range(len(body)-1) if body[l+1][0]>=px),len(body)-2))
                    v,w=body[b],body[b+1]
                    u=(px-v[0])/(w[0]-v[0])
                    z,r,h=(v[k]*(1-u)+w[k]*u for k in (1,2,3))
                    angle=a+.14*t
                    offset=(-.018 if not j else .005+t*.011)+i*.0006
                    line.append((px,sign*(r+offset)*cos(angle),z+(h+offset)*sin(angle)))
                feather(line,(0,sign*cos(a),sin(a)),.049,scale((40,43,49),rng.uniform(.84,1.12)))
        # Black swans have conspicuous recurved wing tips.
        for row in range(2):
            for i in range(5):
                f=i/4
                y=.034+.124*f
                z=.246-.096*f*f
                tip=-.46+.09*f+.119*row+rng.uniform(-.026,.026)
                lift=.121-.064*f+.028*row+rng.uniform(-.021,.018)
                feather([
                    (.079+.096*row,sign*y,z-.018),
                    (-.105+.112*row,sign*y*1.16,z+.035+.018*row),
                    (tip+.101,sign*(y+.001),z+.008+.037*row),
                    (tip+.035,sign*y*.96,z+.35*lift+.016*row),
                    (tip+.008,sign*y*.91,z+.76*lift+.009*row),
                    (tip+.009,sign*y*.87,z+lift)
                ],(.05,sign*(.17+.92*f),1-.66*f),.053-.012*f,scale((44,47,54),rng.uniform(.91,1.13)))
        for i in range(2):
            feather([
                (.25,sign*.09,.185-.01*i),
                (.178,sign*(.13+.018*i),.215-.038*i),
                (.084,sign*(.148+.032*i),.238-.044*i),
                (.025,sign*(.151+.032*i),.239-.044*i)
            ],(.14,sign,.73-.25*i),.037,(37,40,46))
    body_mesh=mesh("Black swan • folded wings",graphite)

    neck_joint=(.244,0,.173)
    neck=spline([
        (.220,.119,.110,.115),(.254,.179,.119,.119),(.309,.271,.084,.083),
        (.333,.363,.061,.063),(.313,.450,.051,.052),(.268,.532,.046,.046),
        (.241,.609,.042,.041),(.239,.681,.038,.036),(.261,.750,.036,.034),
        (.304,.795,.038,.037),(.348,.809,.039,.038),(.380,.805,.038,.034)
    ],4)
    loft(neck,20,lambda i,x,t:scale((31,34,40),1.04+.149*t+.068*sin(2.9*i+2*t)),True)
    loft(spline([
        (.284,.790,.007,.008),(.307,.807,.038,.042),(.348,.816,.051,.051),
        (.389,.810,.051,.050),(.421,.802,.039,.033),(.444,.795,.027,.020),(.452,.789,.019,.014)
    ],3),20,lambda i,x,t:scale((26,28,32),1.01+.19*t))

    # Scarlet bill, ivory subterminal band and a dark lower lip.
    def bill(i,x,t):
        c=(233,225,204) if .516 < x < .541 else (175,35,36) if x>.541 else (219,47,46)
        return scale(c,1+.18*t) if t>-.59 else (83,25,27)
    loft([
        (.416,.802,.023,.024),(.427,.800,.032,.031),(.437,.794,.032,.029),(.461,.781,.030,.022),
        (.482,.771,.029,.017),(.513,.759,.027,.014),(.517,.758,.027,.014),
        (.539,.749,.026,.013),(.543,.748,.025,.013),(.557,.742,.021,.012),
        (.568,.738,.012,.010),(.571,.736,.002,.006)
    ],18,bill)
    for sign in (-1,1):
        ellipsoid((.387,sign*.049,.816),(.013,.005,.012),(9,10,13))
        ellipsoid((.389,sign*.052,.816),(.009,.004,.009),(162,58,31))
        ellipsoid((.390,sign*.055,.816),(.006,.003,.006),(6,6,8))
        ellipsoid((.393,sign*.057,.819),(.002,.0015,.002),(226,233,241),8,5)
        ellipsoid((.477,sign*.025,.784),(.009,.003,.0028),(62,16,15),10,5)
    neck_mesh=mesh("Black swan • S neck and bill",graphite,neck_joint)

    # Stationary model-space capillary crests riding at the waterline in Blender.
    for j in range(3):
        for side in (-1,1):
            p=None
            for k in range(38):
                t=k/37
                a=t*1.86
                x=.422*cos(a)-1.63*t*t-.10*j
                y=side*((.308+.088*j)*sin(a)+.42*t*t)
                width=(.007-.0016*j)*sin(.04+3.05*t)
                r=[point((x,y+w*width,.0035+.004*(1-abs(w))),(97,126,132) if w else (154,179,180)) for w in (-1,0,1)]
                if p:
                    for h in range(2):
                        faces.append((p[h],p[h+1],r[h+1],r[h]))
                p=r
    wake_mesh=mesh("Black swan • bow waves",ripple)
    wake_mesh.materials[0].use_backface_culling=False

    def place(name,data,parent=None):
        obj=db.objects.new(name,data)
        flock.objects.link(obj)
        obj.parent=parent
        return obj

    # Each swimmer has its own clear patch. Time is centred on the 08:30 camera.
    # Integer harmonics ensure the pose and first derivative match across midnight.
    zones=[
        (61.38,26.31,1.07,1.23,-10,3.37,1.01),
        (65.18,27.68,1.39,2.04,8,2.98,.97),
        (75.38,73.20,4.33,2.95,5,1.40,1.02),
        (85.65,71.40,4.16,3.60,-4,2.70,.94),
        (214.6,-121.2,5.24,3.35,-4,4.20,.99),
        (268.5,-103.5,4.46,5.41,4,1.40,1.04)
    ]
    meta['swans']=[]
    def swim(zone):
        x,y,rx,ry,turns,start,size=zone
        seed=rng.uniform(0,tau)
        meta['swans'].append(dict(x=x,y=y,rx=rx,ry=ry,turns=turns,start=start,size=size,seed=seed))

        def path(q):
            f=seed
            a=start+turns*q+.48*(sin(3*q+f)-sin(f))+.27*sin(5*q)
            r=.855+.087*sin(2*q+f)+.051*sin(7*q+2*f)
            return (x+rx*(r*cos(a)+.077*sin(q+f)+.052*sin(2*a+f)),
                    y+ry*(r*sin(a)+.075*sin(3*q+f)+.061*cos(2*a-f)))

        suffix='%02d'%len(meta['swans'])
        bird=place("BlackSwan"+suffix,None)
        bird.empty_display_type='PLAIN_AXES'
        bird.empty_display_size=.085
        bird.scale=(size,)*3
        body_obj=place("SwanBody"+suffix,body_mesh,bird)
        neck_obj=place("SwanNeck"+suffix,neck_mesh,body_obj)
        neck_obj.location=neck_joint
        wake=place("SwanWake"+suffix,wake_mesh,bird)
        wake.visible_shadow=False
        angle=None
        for frame in range(1,5762,12):
            q=(frame-2041)*tau/5760
            px,py=path(q)
            if H(px,py)>-.19:
                raise ValueError(f"Shallow swan zone {suffix} at {px:.3f},{py:.3f}")
            x1,y1=path(q-.0004)
            x2,y2=path(q+.0004)
            a=atan2(y2-y1,x2-x1)
            angle=a if angle is None else angle+(a-angle+pi)%tau-pi
            bird.location=(px,py,0)
            bird.rotation_euler.z=angle
            for axis in (0,1):
                bird.keyframe_insert(data_path='location',index=axis,frame=frame)
            bird.keyframe_insert(data_path='rotation_euler',index=2,frame=frame)
            body_obj.location.z=.006*sin(61*q+seed)
            body_obj.rotation_euler.y=.014*sin(54*q+2*seed)
            body_obj.keyframe_insert(data_path='location',index=2,frame=frame)
            body_obj.keyframe_insert(data_path='rotation_euler',index=1,frame=frame)
            neck_obj.rotation_euler.z=.27*sin(16*q+seed)+.13*sin(31*q+2*seed)
            neck_obj.rotation_euler.y=.045*sin(37*q+seed)+.16*max(0,sin(9*q+seed))**10
            for axis in (1,2):
                neck_obj.keyframe_insert(data_path='rotation_euler',index=axis,frame=frame)
    for zone in zones:
        swim(zone)
    scene.frame_set(scene.frame_current)
    print("SWANS",len(zones),"shared triangles",sum(len(m.loop_triangles) for m in (body_mesh,neck_mesh,wake_mesh)))
_build_swans_v12()
del _build_swans_v12
