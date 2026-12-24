"""West shore • glTF-ready wardrobe. Operates on the unbound, posed-in-place studio meshes."""
from math import cos,sin,pi
import bpy
import numpy as np

# Artwork from the original character's shellwear.js embroidery paths.
FOSSIL=['0,11 6,11 12,10 17,10 21,9 24,8 28,8 30,9 33,8 35,9 37,8 39,8 41,6 41,4 43,3 46,4 47,5 48,7 50,8 46,7 44,6 42,7 42,9 40,10 37,10 36,11 33,11', '23,9 20,11 18,14 17,17 14,20 11,19 8,20', '18,16 14,17 12,16 10,17', '27,9 23,13 22,16 20,19 21,22 19,25 19,27', '20,19 17,21 16,23', '20,19 19,22 17,24', '28,8 30,6 33,4 34,1 37,0', '34,2 37,2 38,3', '31,9 30,12 32,15 33,18 32,20 31,21 32,25 34,26', '32,20 34,22 35,24', '32,20 30,23 31,25', '35,10 37,13 39,16 42,16 43,14 46,14 48,15', '42,16 44,17 45,19', '42,16 45,15 47,16', '25,9 25,11 26,13', '27,9 27,12 29,14', '29,9 29,12 31,14', '33,10 33,12 35,14', '35,9 35,11 37,13', '44,4 43,5 44,6 46,6']
LETTERS=[['0,0 2,6 4,0', '1,2 3,2'], ['0,0 0,6 3,6 4,5 4,4 3,3 0,3', '2,3 4,0'], ['4,5.5 3,6 1,6 0,5 0,1 1,0 3,0 4,.5'], ['0,6 0,4'], ['0,6 4,6', '2,6 2,0'], ['4,0 0,0 0,6 4,6', '0,3 3,3'], ['0,0 0,6 3,6 4,5 4,4 3,3 0,3', '2,3 4,0'], ['0,6 2,3 4,6', '2,3 2,0'], ['0,6 4,0', '4,6 0,0']]

def rgb(h):
    c=np.array([(h>>16)&255,(h>>8)&255,h&255],np.float32)/255
    return np.where(c<.04045,c/12.92,((c+.055)/1.055)**2.4)

def _emblem(girl):
    # Rasterise the narrow strokes with partial pixel coverage. y=0 is the
    # lower edge in Blender image memory. Artwork is seen from the negative Y axis.
    mask=np.zeros((1024,1024),np.float32)
    W,H=(62,53) if girl else (77,61)
    X,Y=(.25+.50*girl+.087)*1024-W/2,(.5+(1.351-1.225)*1.44)*1024-H/2
    def ink(line,r,letter=None):
        def project(pair):
            x,y=map(float,pair.split(','))
            if letter is None:return X+x/50*W,Y+(1-.733*y/27)*H
            return X+(x+letter*5.8)*W/51,Y+y*H*.028
        P=list(map(project,line.split()))
        for (x,y),(a,b) in zip(P,P[1:]):
            j=int(min(y,b)-2);i=int(min(x,a)-2)
            section=mask[j:int(max(y,b)+3),i:int(max(x,a)+3)]
            h,v=np.indices(section.shape,dtype=np.float32)
            h+=j+.5-y;v+=i+.5-x
            t=np.clip((v*(a-x)+h*(b-y))/((a-x)**2+(b-y)**2),0,1)
            dist=np.hypot(v-t*(a-x),h-t*(b-y))
            np.maximum(section,np.clip(r+.54-dist,0,1),out=section)
    for i,line in enumerate(FOSSIL):ink(line,.83 if i<10 else .60)
    for i,letter in enumerate(LETTERS):
        for line in letter:ink(line,.68,i)
    return mask

def _image(name):
    shell=name=='wbShell'
    label={'wbShell':'WestBank_Ripstop','wbTrim':'WestBank_Braid','wbPants':'WestBank_Twill'}[name]
    image=bpy.data.images.get(label)
    if image:return image
    n=1024 if shell else 256
    image=bpy.data.images.new(label,n,n,alpha=False)
    image.colorspace_settings.name='sRGB'
    a=np.empty((n,n,4),np.float32);a[:,:,3]=1
    y,x=np.indices((64,64),dtype=np.float32)
    f=2*pi/64
    if shell:
        grid=(x%8==0).astype(float)+(y%8==0)
        weave=.984+.036*np.cos((x+y)*pi)+.019*np.sin(17*f*y)+.011*np.cos(15*f*x)-.034*grid
    else:
        weave=.912+.053*np.sin((x*21+y*16)*f)+.025*np.cos(x*pi)+.028*np.cos(y*pi)
    weave=np.tile(weave,(n//64,n//64))
    if shell:
        for girl,coat,thread in [(False,0xf96113,0xfffcf4),(True,0xf0e6d4,0x333734)]:
            s=slice(512,1024) if girl else slice(0,512)
            mask=_emblem(girl)[:,s,None]
            a[:,s,:3]=(rgb(coat)*(1-mask)+rgb(thread)*mask)*weave[:,s,None]
            # The closed base torso continues under the half-open wings.
            # Only the visible insert receives the rib-knit undershirt colour.
            v,u=np.indices((1024,512),dtype=np.float32)
            dx=np.abs((u+.5)/1024-.25)
            z=(v+.5-512)/(1024*1.44)+1.225
            insert=np.clip((.61*(z-1.381)+.004-dx)*1200,0,1)*np.clip((z-1.382)*500,0,1)
            knit=rgb(0x766a59 if girl else 0x292728)
            light=.89+.08*np.cos(u*pi/2)+.025*np.sin(v*pi/3)
            a[:,s,:3]=a[:,s,:3]*(1-insert[:,:,None])+knit*(insert*light)[:,:,None]
    elif name=='wbTrim':
        # A continuous two-colour braid survives the heavy in-game decimation.
        # The remaining hardware and edge finishes sample the white swatch.
        v,u=np.indices((n,n),dtype=np.float32)
        a[:,:,:3]=1
        phase=2*pi*(u/n+v/n*3.3)
        pattern=np.clip(.5+3.1*np.cos(phase),0,1)
        cord=rgb(0x633617)+pattern[:,:,None]*(rgb(0xfbc05f)-rgb(0x633617))
        a[:162,:,:3]=cord[:162]*(.967+.031*np.sin(v[:162,:,None]*pi*.54))
    else:a[:,:,:3]=weave[:,:,None]
    # For byte-backed generated images Blender stores the pixel buffer in
    # image space. Encode the baked linear albedo once, before PNG packing.
    linear=np.clip(a[:,:,:3],0,1)
    a[:,:,:3]=np.where(linear<.0031308,12.92*linear,1.055*linear**(1/2.4)-.055)
    image.pixels.foreach_set(a.ravel());image.update();image.pack()
    return image

def _material(name):
    mat=bpy.data.materials.get(name)
    if mat:return mat
    rough,metal={
      'wbShell':(.64,0.),'wbPants':(.79,0.),'wbSkin':(.64,0.),
      'wbNubuck':(.69,0.),'wbTrim':(.74,0.),'wbHardware':(.31,.72)
    }[name]
    mat=bpy.data.materials.new(name);mat.use_nodes=True
    tree=mat.node_tree;nodes=tree.nodes;link=tree.links.new
    p=next(n for n in nodes if n.type=='BSDF_PRINCIPLED')
    p.inputs['Roughness'].default_value=rough
    p.inputs['Metallic'].default_value=metal
    mat.roughness=rough;mat.metallic=metal
    color=nodes.new('ShaderNodeVertexColor');color.layer_name='Col';color.location=(-700,-70)
    source=color.outputs['Color']
    if name in ('wbShell','wbPants','wbTrim'):
        tex=nodes.new('ShaderNodeTexImage');tex.image=_image(name);tex.location=(-720,360)
        m=nodes.new('ShaderNodeMix');m.data_type='RGBA';m.blend_type='MULTIPLY';m.inputs[0].default_value=1
        m.location=(-355,185)
        link(tex.outputs['Color'],m.inputs[6]);link(source,m.inputs[7]);source=m.outputs[2]
    link(source,p.inputs['Base Color'])
    return mat

def _tone(mesh,p):
    # Local curvature supplies soft, pose-independent contact in creases.
    e=np.empty((len(mesh.edges),2),np.int32)
    mesh.edges.foreach_get('vertices',e.ravel())
    normals=np.empty_like(p);mesh.vertices.foreach_get('normal',normals.ravel())
    a,b=e.T
    delta=p[b]-p[a]
    total=np.maximum(1e-6,np.bincount(e.ravel(),np.repeat(np.linalg.norm(delta,axis=1),2),minlength=len(p)))
    shade=np.bincount(a,(delta*normals[a]).sum(1),minlength=len(p))-np.bincount(b,(delta*normals[b]).sum(1),minlength=len(p))
    return 1-np.clip(shade/total*1.45,0,.32)

def _boot(label,girl,side,p):
    # Recover each boot's local coordinates after the two outward toe rotations.
    x,y,z=p.T*1000/(.91 if girl else 1)
    x=x-side*132*(.875/.91 if girl else 1)
    c=cos(.15);s=sin(.15)*side
    x,y=(x*c+y*s)*side,-x*s+y*c
    n=len(p);i=np.arange(n)
    def fill(h):return np.tile(rgb(h),(n,1))
    if '鞋面与软领' in label:
        tone=fill(0xd99340)
        grain=.986+.041*np.sin(x*.91+y*.59+z*1.33)+.025*np.sin(z*2.8-x*.77)
        # Toe burnishing and wax-darkened leather at the welt.
        shade=grain*(1-.27*np.exp(-((z-37)/12)**2)-.14*np.exp(-((y+194)/28)**2)+.06*np.exp(-((y+133)/40)**2))
        tone*=shade[:,None]
        # The last, rolled padded collar and tongue are separate contiguous lofts.
        fine=n>2000;cols=56 if fine else 28
        collar=cols*(35 if fine else 20);tongue=collar+10*cols
        tone[(i>=collar)&(i<tongue)]=rgb(0x432e26)
        tone[(i>=tongue)&(i<tongue+(572 if fine else 168))]=rgb(0xb97231)
        tone[i>=tongue+572]=rgb(0xd18b3a)
        return 'wbNubuck',tone
    if '抓地橡胶' in label:return 'wbTrim',fill(0x704224)
    if '沿条与中底' in label:
        tone=fill(0xab662a)
        row=i//(56 if n>500 else 28)
        tone[row<=2]=rgb(0x895328)
        tone[(row==4)|(row==6)]=rgb(0x7f4821)
        tone[row>=8]=rgb(0xc28849)
        return 'wbTrim',tone
    if '绳孔与缝线' in label:
        # Fourteen metal eyelets follow the seam geometry. Use a second slot
        # for these only, keeping stitch thread matte.
        tone=fill(0xf4c778);tone[z<30]=rgb(0x704524)
        tone[i>=n-14*14*7]=rgb(0xaf884d)
        return 'wbTrim',tone
    tone=fill(0xffffff)
    tone[(abs(x)>43)&(z<132)]=rgb(0x3e2a20)
    return 'wbTrim',tone

def finish(o,girl):
    """Assign one glTF-compatible finish to a member of the studio ready list."""
    region=o['region']
    if region=='head':return
    m=o.data;label=o.name
    n=len(m.vertices)
    p=np.empty((n,3),np.float32);m.vertices.foreach_get('co',p.ravel())
    x,y,z=(p/np.array([.875,.89,.927],np.float32) if girl else p).T
    def has(*words):return any(w in label for w in words)
    def paint(h):return np.tile(rgb(h),(n,1))
    def bell(t):return np.exp(-t*t)
    if region.startswith('boot'):
        key,col=_boot(label,girl,1 if region.endswith('.L') else -1,p)
    elif region=='neck' or region.startswith('hand'):
        key='wbSkin'
        col=paint(0xe4ad90 if girl else 0xcb906c)
        if region=='neck':
            shade=.94-.24*bell((z-1.572)/.038)-.26*bell((z-1.502)/.031)
            col*=shade[:,None]*np.array((1,.96,.93),np.float32)
        elif has('指甲'):col=paint(0xedbcac if girl else 0xd79982)
        else:col*=(1-.103*bell((z-.724)/.027))[:,None]
    elif has('腕表表带'):
        key='wbTrim';col=paint(0x272825)
    elif has('表盘刻度','指针'):
        key='wbHardware';col=paint(0xf3dcab)
    elif has('腕表'):
        key='wbHardware'
        col=paint(0x272b2d if label.endswith('.002') else 0xbba179 if label.endswith('.001') else 0x424544)
    elif has('前襟锁头','袋口止扣','齿牙','拉环'):
        key='wbHardware';col=paint(0x635e54)
    elif has('内搭','针织领口'):
        key='wbTrim';col=paint(0x766a59 if girl else 0x292728)
    elif has('防水拉链贴条','斜插袋','领口压胶'):
        key='wbTrim';col=paint(0xab9e89 if girl else 0x6f341f)
    elif has('拉链','前襟齿轨','拉绳','胶头','织带扣','尾夹','链边密缝','帽口抽绳'):
        key='wbTrim';col=paint(0x413c37 if girl else 0x302929)
    elif region=='pants':
        key='wbPants';col=paint(0x707050 if girl else 0x424346)
        if has('徒步长裤'):
            shade=_tone(m,p)*(.98-.24*bell((z-.945)/.052)-.11*bell((z-.182)/.038)
                     -.16*bell(x/.055)*bell((z-.777)/.14)+.095*bell((z-.56)/.081))
            col*=shade[:,None]
        elif has('裤脚压边','侧袋滚边'):col*=.76
        else:col*=.57
    else:
        key='wbShell';col=paint(0xffffff)
        if has('冲锋衣','连肩衣袖','后收风帽','翻折风领'):
            shade=_tone(m,p)
            if has('冲锋衣'):
                shade*=1-.24*bell((abs(x)-.17)/.044)*bell((z-1.266)/.156)-.34*bell((z-1.427)/.088)*(y>.03)
                shade*=1-.16*bell(x/.013)*(y<0)
            elif has('连肩衣袖'):
                shade*=1-.26*bell((abs(x)-.184)/.046)*bell((z-1.26)/.16)-.16*bell((z-.91)/.028)
            elif has('翻折风领'):shade*=.945-.10*bell((z-1.466)/.033)
            else:shade*=.93
            col*=shade[:,None]
        elif has('魔术贴'):col*=.52
        elif has('弹力下摆','调节袖口','领口滚边','帽口绳道'):col*=.82
        else:col*=.57
    m.materials.clear();m.materials.append(_material(key))
    if has('绳孔与缝线') and n>14*14*7:
        m.materials.append(_material('wbHardware'))
        for poly in m.polygons:poly.material_index=int(poly.vertices[0]>=n-14*14*7)
    attr=m.color_attributes.get('Col') or m.color_attributes.new(name='Col',type='FLOAT_COLOR',domain='POINT')
    rgba=np.ones((n,4),np.float32);rgba[:,:3]=np.clip(col,0,1)
    attr.data.foreach_set('color',rgba.ravel())
    uv=m.uv_layers.get('UVMap') or m.uv_layers.new(name='UVMap')
    idx=np.empty(len(m.loops),np.int32);m.loops.foreach_get('vertex_index',idx)
    coords=np.empty((len(idx),2),np.float32)
    if key=='wbShell':
        # Front panels use a full-width chart. Only the front of the main
        # torso may sample the embroidery island, so no rear or sleeve ghosts.
        u=.077+.21*(x-np.mean(x))+.12*y
        coords[:,0]=np.clip(u[idx],.014,.136)
        if has('冲锋衣'):
            face_y=np.empty((len(m.polygons),3),np.float32)
            m.polygons.foreach_get('center',face_y.ravel())
            loops=np.empty(len(m.polygons),np.int32);m.polygons.foreach_get('loop_total',loops)
            front=np.repeat(face_y[:,1]<0,loops)
            coords[front,0]=.25+x[idx[front]]
        coords[:,0]+=.50*girl
        coords[:,1]=.5+(z[idx]-1.225)*1.44
    elif key=='wbTrim':
        coords[:]=(.5,.81)
        if has('圆鞋带'):
            coords[:,0]=(p[idx,0]+p[idx,1]*.34+p[idx,2]*.47)*83
            coords[:,1]=p[idx,2]*2.38
    else:
        coords[:,0]=(x+.58*y)[idx]*4.8
        coords[:,1]=(z+.27*y)[idx]*4.8
    uv.data.foreach_set('uv',coords.ravel())
    m.update()
