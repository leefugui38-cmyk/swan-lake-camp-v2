group('19 环湖 · 行道树、石岸与灯杆')
def distpath(x,y):return np.linalg.norm(path[:,:2]-[x,y],axis=1).min()
for i in range(200,N-55,19):
 x,y,_=pt(i,-R(4.8,11))
 if distpath(x,y)<3.4 or 53<x<87 and 79<y<107:continue
 tree(x,y,R(4.4,8.7),True,True)
 if i%3==0:
  a,b,_=pt(i,5.5)
  if H(a,b)>.1 and distpath(a,b)>3:
   tree(a,b,R(3.7,7),True,True)
for i in [1305,1351,1366,1570,1650,1682,388,401,180,212,272,280,320,346,995,1108,1455]:
 x,y,_=pt(i,-4.4);tree(x,y,R(4.5,7.5),i%2==0)
for i in range(0,len(lake),3):
 x,y=lake[i]
 if x<69 and -6<y<74 or 66<x<100 and 69<y<88 or 202<x<229 and y<-130:continue
 for j in range(3 if i%2 else 6):
  a=x+R(-1,1);b=y+R(-1,1)
  if distpath(a,b)<2.6:continue
  if i%2==0:rock(a,b,R(.16,.6),R(.21,.64),R(.23,.62))
  elif H(a,b)>.015:
   rush(a,b,R(.83,1.32))
for x,y,w,l,h in [(280.5,-116,.78,.5,.92),(280.2,-119.5,.47,1.3,.47),(280.7,-114,.41,.47,.49)]:
 rock(x,y,w,l,h)
# Paired shaded rest pavilions near the northern bend
for x,y in [(86,114),(96,118)]:
 z=H(x,y);quad('Canvas',(x-3,y-2,z+2.74),(x+3,y-2,z+2.58),(x+3,y+2,z+2.85),(x-3,y+2,z+2.91))
 for dx in [-3,3]:
  for dy in [-2,2]:
   rod('Trim',(x+dx,y+dy,H(x+dx,y+dy)-.3),(x+dx,y+dy,z+3),.043)
   meta['trees'].append([x+dx,y+dy,.09])
 box('Wood',x,y,z+.73,1.95,.77,.084);block(x-1.05,y-.51,x+1.05,y+.51)
 for dx in [-.8,.8]:
  for dy in [-.3,.3]:rod('Alu',(x+dx,y+dy,z-.19),(x+dx,y+dy,z+.69),.04)
flush()
