# A low, irregular backdrop beyond the walkable strip. Joins the last row of terrain vertices.
# Avoid a second photographed bank near the horizon by placing the distant photograph's foot below the live ground.
profileUV=[(-180.,.012),(-155.,.023),(-113.,.026),(-96.,.019),(-82.,.015),(-63.,.013),(-41.,.014),(-17.,.012),(-7.,.002),(8.,.000),(19.,.000),(31.,.000),(43.,.000),(57.,.000),(81.,.000),(93.,.000),(101.,.005),(110.,.002),(146.,.000),(160.,.003),(180.,.012)]
meta['horizon']=profileUV
group('23 远岸 · 林带和地形延伸')
mat('Meadow','647844')
step=4
perimeter=[(x,ys[0]) for x in xs[:-1:step]]+[(xs[-1],y) for y in ys[:-1:step]]+[(x,ys[-1]) for x in xs[:0:-step]]+[(xs[0],y) for y in ys[:0:-step]]
for k,(x,y) in enumerate(perimeter):
 if k and k%3==0:
  u=x+R(-4.7,4.7);v=y+R(-3.8,3.8)
  u=min(xs[-1]-.1,max(xs[0]+.1,u));v=min(ys[-1]-.1,max(ys[0]+.1,v))
  if H(u,v)>0:tree(u,v,R(4.1,11.7),True,True)
# Independent clusters behind the northern shore and around two corners of the park
for j in range(77):
 u,v=R(42,274),R(133,160)
 if j%3==0:u,v=R(318,341),R(-148,133)
 if j%4==0:u,v=R(-44,-23),R(20,132)
 tree(u,v,R(6.5,14.3),True,True)
flush()
# A thin transition apron below the existing boundary. Its far edge rises slightly.
group('23 远岸 · 林带和地形延伸')
vv=[];ff=[]
for i,(x,y) in enumerate(perimeter):
 a=atan2(y+12,x-149)
 for k,g in enumerate([-.013,0.,.06,.21,.42,.86]):
  h=H(x,y)-.25 if k==0 else H(x,y)-.07+g*(7.1+1.7*sin(a*8)+1.7*sin(a*20)+.7*cos(a*25))
  vv.append((149+(x-149)*(1+g),-12+(y+12)*(1+g),h))
  if k:
   j=i*6+k;b=((i+1)%len(perimeter))*6+k
   ff.append((j-1,j,b,b-1))
batch('Meadow').push(vv,ff)
flush()


# Mid-distance buildings, IMG_9878 / 9879 / 9881. They occupy a separate spatial layer.
group('26 北侧山脚 · 浅墙深檐建筑群')
mat('FarBrick','b78462');mat('FarSand','dfd4b6');mat('FarRoof','835c4d');mat('FarSide','b6987b');mat('FarWindow','3e4b51')
for j,(x0,y0,count,z,cream) in enumerate([(211,257,2,11,False),(237,249,3,13,True),(275,246,2,11,False),(309,233,3,12,False),(348,222,2,12,True),(378,207,2,11,False),(401,183,3,11,True)]):
 for i in range(count):
  x=x0+i*11.15;y=y0-i*2.43+(1 if i%2 else 0)
  height=z+2.8+(i%2)*.45;w=11.3
  box('FarSand' if cream else 'FarSide',x,y,height/2-.4,w,12.47,height+.8)
  box('FarBrick',x,y-6.26,height-2.12,w,.28,4.1)
  for a in (-4.22,-1.45,1.45,4.22):
   if cream and i==0 and a>0:continue
   for k in range(3):
    box('FarWindow',x+a,y-6.54,height-(k*3.01+1.96),1.89,.25,1.75)
  for k in range(3):box('FarSand',x,y-6.73,height-(k*3.01+2.95),w,.82,.22)
  for a in (-5.54,0,5.54):box('FarSand',x+a,y-6.67,height-5.5,.42,.39,10.5)
  box('FarRoof',x,y,height,w+1.1,13.55,.37)
  for a in (-1,1):quad('FarRoof',(x-6.1,y+a*6.7,height+.15),(x+6.1,y+a*6.7,height+.15),(x+6.1,y,height+1.86),(x-6.1,y,height+1.86))
  for a in (-1,1):batch('FarBrick').push([(x+a*5.72,y-6.27,height+.11),(x+a*5.72,y+6.27,height+.11),(x+a*5.72,y,height+1.79)],[(0,1,2)])
  rod('FarRoof',(x-6.11,y,height+1.91),(x+6.11,y,height+1.91),.18)
# Break up the base with a continuous line of tree silhouettes at the field perimeter.
for j in range(134):
 x=63+j*2.5;y=196-max(0,x-277)*.43+R(-7,7);z=R(.7,1.82)
 h=R(4.7,9.5)
 for a in [0,1.64]:card(pick(['CrownA','CrownB']),x,y,z,h*1.3,h,a)
flush()

