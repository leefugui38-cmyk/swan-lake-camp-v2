# Roll the surface directly from the same terrain triangles used in the game.
group('03 环湖路 · 连续路面与路肩')
meta['road']=[round(float(road(y)),4) for y in np.arange(9,59.01,.25)]
N=len(path)
def pt(i,u,zoff=0):
 i%=N;x,y=path[i,:2]+right[i]*u
 return (float(x),float(y),float(path[i,2]+.038+u*crossfall[i]+zoff))
def strip(mat,i,l,r,h=0,uv=None):
 quad(mat,pt(i,l,h),pt(i,r,h),pt(i+1,r,h),pt(i+1,l,h),uv)
s=0
for i in range(N):
 ds=np.linalg.norm(path[(i+1)%N]-path[i])
 scale=meta['roadWidth']*.5
 strip('Asphalt',i,-scale,scale,0,[(-.86,s*.78),(.86,s*.78),(.86,(s+ds)*.78),(-.86,(s+ds)*.78)])
 for side in (-1,1):
  l,r=sorted([side*1.125,side*1.204])
  strip('Stripe',i,l,r,.006)
  l,r=sorted([side*meta['curbInner'],side*meta['curbOuter']])
  strip('Curb' if i%3 else 'Ridge',i,l,r,.045)
  for u in [l,r]:
   pts=[pt(i,u,-.09),pt(i+1,u,-.09),pt(i+1,u,.045),pt(i,u,.045)]
   quad('Ridge',*(pts if u==r else pts[::-1]))
 if i%28==0:
  for off in [0,.038,.076,.114,.152]:
   strip('Dark',i,-1.26+off,-1.244+off,.009)
 s+=ds
print('ROAD LENGTH',s)
meta['length']=float(s)
# low paired concrete rails with square posts and separate coping, IMG_9867–9869.
group('17 南岸 · 低栏石桥')
mat('Granite','a7a298');mat('Cap','c4c1b1')
def beam(m,a,b,d,h):
 x,y,z=(np.array(a)+b)/2;dx,dy,dz=np.subtract(b,a)
 box(m,x,y,z,math.hypot(dx,dy)+.02,d,h,atan2(dy,dx))
for i in range(1316,1344):
 beam('Ridge',pt(i,0,-.188),pt(i+1,0,-.188),3.14,.32)
for sign in [-1,1]:
 for k in range(11):
  i=round(1316+k*2.8);x,y,z=pt(i,sign*1.386)
  box('Granite',x,y,z+.296,.141,.14,.60);box('Cap',x,y,z+.637,.165,.165,.112)
  box('Ridge',x,y,z+.54,.145,.145,.025)
  if k<10:
   j=round(1316+(k+1)*2.8)
   for h in [.14,.436]:beam('Granite',pt(i,sign*1.38,h),pt(j,sign*1.38,h),.091,.106)
  meta['trees'].append([x,y,.09])
for i in [1317,1343]:
 x,y,z=pt(i,0);box('Ridge',x,y,z-.695,.61,3.57,1.24)

for i in list(range(1294,1316))+list(range(1345,1373)):
 for side in [-1,1]:
  x,y,z=pt(i,side*2.24)
  for ang in [.03,1.66]:card('Thicket',x,y,H(x,y)-.075,1.63,R(.7,1.2),ang)
# northern clubhouse surroundings
group('18 北岸 · 绿框白墙咖啡屋和临湖木台')
mat('Pine','17523e',.45);mat('Tile','475158');mat('Teak','997052');mat('TeakB','a78262')
block(65.65,85.5,79.85,93.98)
box('Stucco',72.75,89.7,2.41,14,8.15,3.24)
for sy in [-1,1]:
 y=89.7+sy*4.13
 for x in [67.1,69.6,72.1,74.6,77.1,78.48]:
  w=2.25 if x<78 else 1.04
  if sy==1 and x<69.5:continue
  box('Glass',x,y,2.39,w,.12,2.93)
  for xx in [x-w/2,x,x+w/2]:box('Pine',xx,y+sy*.07,2.39,.071,.116,3)
  for z in [1,3.17,3.84]:box('Pine',x,y+sy*.078,z,w+.06,.12,.077)
for x in [79.78]:
 for y in [86.1,88.45,90.8,93.08]:
  box('Trim',x,y,2.42,.3,.3,3.3)
  box('Glass',x,y+.60,2.4,.12,.92,2.77)
  for k in [-.48,.48]:box('Pine',x+(-.084 if x<70 else .084),y+.6+k,2.4,.07,.062,2.9)
# Low hip roof and close standing seams.
x0,x1,y0,y1=64.24,81.26,84.31,95.12;z=4.21
a=(x0,y0,z);b=(x1,y0,z);c=(x1,y1,z);d=(x0,y1,z);e=(69.50,89.7,5.21);f=(76.0,89.7,5.21)
quad('Tile',a,b,f,e);quad('Tile',d,e,f,c)
batch('Tile').push([a,b,c,d,e,f],[(0,4,3),(1,2,5)])
for u,v in [(a,e),(d,e),(b,f),(c,f),(e,f)]:rod('Ridge',u,v,.073)
for u,v in [(a,b),(b,c),(c,d),(d,a)]:
 beam('Trim',V(u)-V((0,0,.125)),V(v)-V((0,0,.125)),.13,.25)
for u in [y0,y1]:
 for x in np.arange(x0+.14,x1,.19):
  w=min(1,(x-x0)/5.26,(x1-x)/5.26)
  rod('Ridge',(x,u,z+.018),(x,lerp(u,89.7,w),z+w+.018),.014,k=4)
box('Soffit',72.75,89.7,4.051,17.04,10.8,.1)
# deck, bearing beams, lake piers and slatted seats
meta['pier']=[67,84.5,79.4,86.1,.885]
box('Seam',75.75,82.75,.709,17.49,6.7,.24)
for k in range(42):
 yy=79.48+k*.159
 box(pick(['Teak','TeakB','Teak']),75.75,yy,.848,17.5,.156,.074)
 for x in [68,72,76,80,84]:box('Seam',x,yy,.886,.008,.13,.002)
for x in np.arange(67.3,84.51,1.6):
 for y in (79.62,82.41,85.64):rod('Bark',(x,y,-1.4),(x,y,.66),.13)
for x in [68,81.82]:
 for j in range(6):box('Wood',x,84.1+.09*j,1.33,1.74,.076,.06)
 for sx in [-.68,.68]:
  box('Alu',x+sx,84.25,1.11,.045,.44,.46)
 block(x-.89,84,x+.89,84.65)
for x in [68,72.6,77.2,81.8]:
 box('Canvas',x,79.65,.89,.43,.24,.009)
 box('Orange',x,79.65,.898,.295,.09,.01)
# stone walk from main loop to porch, and from the side to water
for x,y,w,l in [(72.0,96.0,15.2,4.2),(81.45,90.86,2.9,10.9),(64.03,90.87,3.1,10.93)]:
 box('Curb',x,y,.77,w,l,.118)
for i in range(15):
 y=81.1+i*.33;box('Teak',66.23,y,.82,1.51,.327,.071)
meta['blocks'].append([67.05,79.25,84.42,79.43])
for y in [87.1,89.6,93.1]:
 for x in [62.07,83.28]:
  for a in [0,.96,1.9,2.72]:card('Thicket',x,y,H(x,y)-.05,1.35,.91,a)
flush()

