"""Build the Guihai Qinglan cloud system inside Blender. Distances in metres ENU.
Blender -b --factory-startup --disable-autoexec --python-exit-code 1 -P qinglan_bake.py
"""
from pathlib import Path
import math, bpy, numpy as np, openvdb as vdb
assert bpy.app.background
root=Path(__file__).resolve().parent/'clouds'
# Non-uniformly spaced, independently scaled condensation regions. Values are
# (axis east, axis north, height above lake, three radii, moisture, billow depth).
# This map is also embedded in the blend's Text Editor, so it can be restaged.
heads=[
 (382,2890,887,438,937,163,.34,1),(483,2440,974,323,315,196,.54,2),
 (557,1810,874,475,760,288,.48,2),(280,1490,975,354,382,192,.63,2),
 (541,945,746,513,568,115,.47,1),(318,592,775,320,391,129,.36,1),
 (185,226,975,518,640,308,.82,2),(253,110,1228,321,319,225,.72,2),
 (309,-432,927,621,839,365,.86,2),(422,-544,1178,451,457,267,.79,2),
 (310,-788,1397,312,297,254,.91,2),(358,-880,1567,192,162,158,.82,2),
 (451,-1117,1388,193,210,196,.58,2),(372,-1300,1020,351,391,228,.63,2),
 (34,-1780,960,407,641,220,.54,2),(222,-2026,1041,284,385,227,.48,2),
 (365,-2610,923,342,307,120,.39,1),(459,-3440,869,302,505,174,.45,1),
 # Smaller cells on the shadowed side break the continuous face.
 (-369,1159,884,224,518,113,.53,1),(-656,929,909,166,242,104,.30,1),
 (-466,-91,1124,252,210,161,.73,2),(-491,-462,1142,213,315,169,.69,2),
 (-315,-801,1265,217,191,236,.72,2),(-652,-1299,994,201,412,132,.54,2),
 # Detached middle and upper streamers, asymmetrically framing the clear air.
 (-137,3717,1573,399,870,117,.118,1),(-388,2670,1465,206,568,76,.133,1),
 (-383,2140,1468,128,213,38,.094,1),(311,912,1641,261,610,62,.06,1),
 (264,407,1698,177,262,38,.057,1),(468,-2773,1664,324,740,73,.117,1),
 (740,-3391,1710,251,523,82,.123,1),(67,-3756,2010,383,1530,91,.116,1),
 (-152,3360,2082,362,1928,101,.099,1),(-662,1678,1987,274,668,63,.084,1),
 (-609,612,1928,164,288,33,.061,0),
 (690,-197,688,482,1478,244,.48,1),(197,1535,658,366,1118,203,.41,1),
 (646,-2111,665,262,781,219,.61,1),(-635,-1400,723,294,678,126,.58,2),
 (-183,1024,1003,197,336,168,.69,2),(-519,1407,952,102,254,147,.42,2),
 (436,658,1124,129,219,122,.42,2),(340,-298,1325,204,241,170,.84,2),
 (445,-35,1456,149,189,132,.81,2),(284,-465,1473,164,138,94,.77,2),
 (198,-1053,1578,138,165,137,.79,2),(-94,-1358,1342,262,235,124,.81,2),
 (-36,-1599,1406,101,171,89,.55,2),(-566,-1514,1100,141,114,155,.71,2),
 (605,-2607,1073,218,369,129,.48,1)]
N=(128,480,112); spacing=22.; centre=(10666,-2440)
origin=(-1397.,-5269.,371.)
rng=np.random.default_rng(11378)
U=rng.uniform
field=np.zeros(N,np.float32)
def stamp(a,b,c,rx,ry,rz,water,level):
    r=np.array([rx,ry,rz])
    p=(np.array([a,b,c])-origin)/spacing
    roi=tuple(slice(max(0,math.floor(o-rad*1.32/spacing)),min(size,math.ceil(o+rad*1.32/spacing)+1)) for o,rad,size in zip(p,r,N))
    u,v,w=np.ogrid[roi]
    f=1.-((u-p[0])*spacing/rx)**2-((v-p[1])*spacing/ry)**2-((w-p[2])*spacing/rz)**2
    # Broad, soft vapor near the boundary, compact liquid water further in.
    d=water*np.clip((f+.036)/.53,0.,1.)**.76
    field[roi]=np.maximum(field[roi],d)
    if not level:return
    for i in range(14 if level==2 else 8):
        az=U(0,math.tau);s=U(-.42,1.);t=U(.73,1.)*math.sqrt(1.-s*s)
        q=U(.248,.52)
        stamp(a+rx*t*math.cos(az),b+ry*t*math.sin(az),c+rz*s*.91,rx*q*U(.65,1.11),ry*q,rz*q*U(.82,1.24),water*U(.57,1.01),level-1)
for row in heads:stamp(*row)
def smooth(x):
    x=np.clip(x,0.,1.)
    return x*x*(3.-2.*x)
def interp(a,x,y,z,cubic=False):
    nx,ny,nz=a.shape
    i=x.astype('i');j=y.astype('i');k=z.astype('i')
    u=x-i;v=y-j;w=z-k
    if cubic:u,v,w=smooth(u),smooth(v),smooth(w)
    i%=nx;j%=ny;k%=nz
    i1,j1,k1=(i+1)%nx,(j+1)%ny,(k+1)%nz
    def plane(h):return (1-u)*((1-v)*a[i,j,h]+v*a[i,j1,h])+u*((1-v)*a[i1,j,h]+v*a[i1,j1,h])
    return ((1-w)*plane(k)+w*plane(k1)).astype('f')
random=rng.uniform(-1,1,(128,128,128)).astype('f')
def noise(x,y,z,lenx,leny,lenz,idx):
    return interp(random,(x/lenx+idx*11.36)%128,(y/leny+idx*3.87)%128,(z/lenz+idx*1.72)%128,True)
# Erode the optical boundary in 3D. The higher shelf feels strong lateral shear.
d=np.zeros_like(field)
for a in range(0,128,8):
    i,j,k=[v.astype('f') for v in np.ogrid[a:a+8,0:N[1],0:N[2]]]
    x,y,z=(v*spacing+origin[n] for n,v in enumerate((i,j,k)))
    thin=smooth((z-1610)/310.)
    n=noise(x,y,z,587,738,361,2)
    m=noise(x,y,z,331,389,228,9)
    X=x+154*n+62*m
    Y=y+141*m-97*n+(z-800)*.107
    Z=z+(83*n-57*m)*(1.-thin*.57)
    a1=noise(X,Y,Z,143,158,124,7)
    b1=noise(X,Y,Z,85,91,84,13)
    c1=noise(X,Y,Z,42,47,43,11)
    small=noise(X,Y,Z,26,28,27,27)
    X+=74*b1+33*c1;Y+=69*a1-26*b1
    Z+=(52*a1+32*b1+23*c1+12*small)*(1.-.58*thin)
    Z+=61*noise(X,Y,Z,241,328,215,5)+42*noise(X,Y,Z,132,219,129,9)
    u,v,w=(np.clip((f-origin[n])/spacing,0,N[n]-1.01) for n,f in enumerate((X,Y,Z)))
    rim=interp(field,u,v,w)
    # Distinct wisps instead of a uniformly rough shell.
    mass=rim*np.clip(1.02+.77*a1+.63*b1+.89*c1+.65*small,.0,1.67)
    mass=mass*smooth((mass-.017)/.092)+.18*mass
    mass*=smooth((z-438)/142.)*smooth((2780-z)/357.)*smooth((1390-np.abs(x))/212.)*smooth((5260-np.abs(y))/277.)
    # Long gaps between the smaller banks expose patches of sky. Surface
    # scallops survive at upper levels while the feet merge into low haze.
    split=smooth((Y-420)/480.)*(1.-smooth((Y-1550)/920.))
    erosion=1.-split*smooth((Z+94*a1+27*b1+18*c1-646)/344.)
    mass*=erosion
    mass*=1.-.87*smooth((Y-2210)/1150.)
    mass*=1.-.86*smooth((-Y-1660)/1330.)
    deck=smooth((Z-1350)/256.)*smooth((abs(Y)-1280)/516.)
    mass*=1.-deck*(.39+.43*smooth((m+.7*a1+.22*b1+.30)/.76))
    mass*=1.-.72*smooth((Z-1710)/266.)
    d[a:a+8]=np.where(mass<.0043,0.,np.minimum(1,mass))
print('volume',np.count_nonzero(d),d.max(),flush=True)
g=vdb.FloatGrid();g.name='density';g.gridClass=vdb.GridClass.FOG_VOLUME
g.transform=vdb.createLinearTransform(spacing)
g.transform.postTranslate((centre[0]+origin[0],centre[1]+origin[1],origin[2]))
g.copyFromArray(d);g.pruneInactive();g.saveFloatAsHalf=True
def trans(x,axis):
    return np.exp(-.142*(np.cumsum(x,axis=axis)-x*.63))
sky=trans(d[:,:,::-1],2)[:,:,::-1]
east=trans(d[::-1],0)[::-1];west=trans(d,0)
L=np.stack((east,sky,west),axis=-1)
L[d==0]=0
l=vdb.Vec3SGrid();l.name='color';l.transform=g.transform;l.saveFloatAsHalf=True
l.copyFromArray(np.ascontiguousarray(L))
f=root/'qinglan.vdb'
vdb.write(str(f),grids=[g,l])
v=np.zeros_like(d);vdb.read(str(f),'density').copyToArray(v)
assert np.max(np.abs(v-d))<.002
light=np.zeros_like(L);vdb.read(str(f),'color').copyToArray(light)
assert np.max(np.abs(light-L))<.002
# Premultiply diffuse sky by mass for filtered samples on WebGL.
out=np.stack((v,v*light[:,:,:,1]),axis=-1)
np.rint(out.transpose(2,1,0,3)*255).astype('uint8').tofile(root/'qinglan.bin')
print(f,g.activeVoxelCount(),g.evalActiveVoxelDim(),g.transform.indexToWorld((64,240,56)))
del l,g

