# Single loose rows above the lake, and smaller forked trees inside the bend, from IMG_9807 / 9823 / 9869.
group('24 岸树 · 分枝疏冠与水边垂枝')
for x,y,h,sty in [(40,81,7.8,0),(43.8,84.9,8.1,1),(56.3,84.6,6.4,4),(59.7,83.5,5.3,4),(91.3,92.8,5.8,2),(102.6,110.4,4.55,2),(111.4,111.1,4.2,2),(105,122,7.8,1),(116,122.5,6,0),(24.8,1.5,6.9,2),(24.2,8.28,5.2,2),(200.3,-135.6,4.7,3),(217,-155.8,5.3,4),(229,-135.4,6.3,4)]:
 if distpath(x,y)>2.86 and H(x,y)>.1 and min([math.hypot(x-u,y-v) for u,v,_ in meta['trees']])>1.9:individual(x,y,h,sty)
flush()
# Vary grass height with distance to the water and the kerb, and conform each tuft to the local tangent.
group('25 林下与路缘 · 地形贴合草簇')
tufts=[]
for g in range(3):
 turf=Grow()
 for j in range(83):
  a=uplant(0,6.2832);p=Rad(a,uplant(.008,.177),-.014)
  turf.ribbon(p,a+.23,uplant(.015,.076),uplant(.053,.136),uplant(.014,.043),uplant(.002,.006),rgb(plant_rng.choice(['709338','779336','63802c','90a93e','9ba956','526d21'])),2)
 tufts.append(turf.skin('Grass_tip_'+str(g),'GrassTip'))
for j in range(345):
 y=uplant(9.3,58.9);x=float(coast(y))-uplant(.16,1.19) if j<176 else road(y)+plant_rng.choice([-1,1])*uplant(1.64,2.03)
 if x<19.75 and 31<y<34 or distpath(x,y)<1.6:continue
 z=H(x,y);w=uplant(.61,1.17)
 if z<.026:continue
 me=plant_rng.choice(tufts)
 ob=add(me.name,me);ob.location=(x,y,z);ob.scale=(w,w,uplant(.44,1.25) if j<176 else uplant(.46,.82))
 normal=V((H(x-.1,y)-H(x+.1,y),H(x,y-.1)-H(x,y+.1),.20)).normalized()
 ob.rotation_euler=normal.to_track_quat('Z','Y').to_euler()
with (out/'验收/西岸草地高程剖面.csv').open('w',encoding='utf-8-sig') as f:
 writer=csv.writer(f);writer.writerow(['北向Y_m','东向X_m','地表相对湖面_m','东西坡度_%','类型'])
 for y in [12,18,24,30,32.5,35,39,42,45,49,53,57]:
  for x in np.arange(6,66.01,.25):
   z=H(x,y);d=distpath(x,y)
   kind='路基' if d<1.44 else '水下' if z<0 else '建筑地坪' if 9.4<x<18.5 and 17.5<y<47.5 else '白砂' if SD[ys.searchsorted(y),xs.searchsorted(x)]>0 else '草坡'
   writer.writerow([y,x,round(z,3),round(200*(H(x+.25,y)-H(x-.25,y)),2),kind])
print('plant forms',len(meta['treeForms']),'reed clumps',len(meta['reedClumps']),'leaves',sum(o.data.get('单片数量',0) for o in S.objects))

