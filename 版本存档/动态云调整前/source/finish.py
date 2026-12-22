# North entrance and southern bridge planting, inferred from the field photos.
group('20 北岸 · 建筑入口、百叶、沿街花池')
# White end wall with high windows, deep green frames on the main face.
for yy in [86.8,89.2,91.6]:
 box('Glass',65.70,yy,3.57,.22,2.14,.56)
 for a in [-1.07,0,1.07]:box('Pine',65.586,yy+a,3.57,.07,.053,.61)
 for a in [-.302,.302]:box('Pine',65.586,yy,3.57+a,.07,2.19,.053)
for x in [66.7,67.94]:
 box('Glass',x,93.84,3.58,1.17,.14,.57)
 for u in [-.59,.59]:box('Pine',x+u,93.931,3.58,.04,.05,.59)
 for z in [3.28,3.87]:box('Pine',x,93.93,z,1.21,.05,.055)
for i in range(23):box('Pine',65.63,86.4,1.73+i*.081,.152,1.12,.057)
for x in [68.84,70,71.7,72.5,73.83,75.6,76.43]:
 box('Stucco',x,93.93,2.44,.15,.17,3.19)
for x in [71.94,72.23,74.43,74.73]:
 rod('Steel',(x,94.05,1.64),(x,94.05,2.25),.017)
for x in [65.78,79.81]:
 rod('Soffit',(x,93.87,.82),(x,93.87,4.14),.048)
for yy in [84.43,95.03]:
 rod('Tile',(64.12,yy,4.27),(81.33,yy,4.27),.055)
for x in [64.26,81.25]:rod('Tile',(x,84.28,4.29),(x,95.1,4.29),.055)
def planter(x,y,w,l,z):
 block(x-w/2,y-l/2,x+w/2,y+l/2);box('Ridge',x,y,z+.068,w,l,.155)
 box('Dark',x,y,z+.26,w-.15,l-.15,.35)
 for i in range(round(max(w,l)*6)):
  u=x+R(-.19,.19) if w<l else x-w/2+.12+i/6
  v=y+R(-.19,.19) if l<w else y-l/2+.12+i/6
  for a in [0,1.27,2.54]:card('Shrub',u,v,z+.08,.85,R(.49,.73),a)
mat('Shrub','593332',.87,0,'shore-thicket.png',True)
planter(65.2,89.5,.8,5.53,.829);planter(66.82,94.29,3.15,.72,.829);planter(77.87,94.29,3.58,.72,.829)
# Paired planters at the pier. Small landing pontoon by the west corner.
for x in [69.32,80.68]:
 rod('Trim',(x,84.42,.88),(x,84.42,1.36),.187,.267,12)
 for k in range(6):card('Thicket',x,84.42,1.27,.74,.63,k*pi/6)
 meta['trees'].append([x,84.42,.232])
for i in range(15):
 box('Teak',67.99,76.67+i*.17,.195,1.6,.16,.12)
for x in [67.33,68.66]:box('Tile',x,77.87,.073,.26,2.57,.21)
# A compact separate coffee kiosk across the road in IMG_9808.
group('21 北岸 · 咖啡亭')
x,y=56.65,101.44
block(x-2.51,y-1.59,x+2.51,y+1.59)
box('Wood',x,y,2.2,5,3.05,2.86);box('Trim',x,y,3.71,5.46,3.68,.19)
box('Dark',x,y-1.54,2.48,3.41,.055,1.24);box('Wood',x,y-1.84,1.84,3.72,.63,.121)
for q in np.arange(-2.42,2.48,.133):
 if abs(q)>1.71:box('Cedar',x+q,y-1.55,2.21,.086,.052,2.77)
 else:box('Cedar',x+q,y-1.55,1.27,.086,.052,1.1)
for u in [-1.65,-.85,.85,1.65]:box('Trim',x+u,y-1.59,2.48,.064,.084,1.19)
for u in [-1.42,-.7,0,.7,1.42]:
 rod('Trim',(x+u,y-1.93,1.914),(x+u,y-1.93,2.046),.041,.062)
 box('Glow',x+u,y-1.66,3.39,.081,.12,.077)
box('Cedar',x,y-1.71,3.16,5,1.09,.085)
# Short flagstone approach from the asphalt, kept below the kerb.
for i in range(11):
 u=x-2.5+i*.50
 for j in range(8):
  v=y-1.76-j*.52
  if distpath(u,v)<1.75:break
  box('Curb' if (i+j)%5 else 'Soffit',u,v,H(u,v)-.033,.494,.513,.11)
# Raised sign with block letters (built as geometry for GLB).
letters={'C':[[0,0,0,1],[0,0,.62,0],[0,1,.62,1]],'O':[[0,0,0,1],[0,0,.62,0],[0,1,.62,1],[.62,0,.62,1]],'F':[[0,0,0,1],[0,1,.62,1],[0,.54,.55,.54]],'E':[[0,0,0,1],[0,1,.62,1],[0,.54,.55,.54],[0,0,.62,0]]}
for q in [-1.15,0,1.15]:box('Alu',x+q,y-1.78,3.84,.035,.051,.10)
for i,ch in enumerate('COFFEE'):
 for l,b,r,t in letters[ch]:
  box('Orange',x-1.28+i*.46+(l+r)*.22,y-1.78,3.908+(b+t)*.22,(r-l)*.44+.058,.066,(t-b)*.44+.058)
# South bank. Low vegetation on the two sides and deciduous tree near bridge end.
group('22 南岸 · 桥头植被和岸石')
for a,b,s,fol in [(206,-139.93,6.8,False),(205.7,-148.85,6.8,True),(222.45,-147.38,4.7,False),(224.5,-140.17,6.3,True)]:
 tree(a,b,s,fol)
for i in range(60):
 a=R(0,2*pi);x=215.8+9.18*cos(a);y=-151.5+4.47*sin(a)
 if distpath(x,y)<2.45:continue
 if i%3==0:rock(x,y,R(.18,.47),R(.23,.61),R(.13,.42))
 elif H(x,y)>0:
  rush(x,y,R(.65,1.02))
flush()
