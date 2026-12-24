import * as T from 'three'
import {sitPose} from './weight.js'
import {person} from './actors.js'
import {chair,table,cup,kettle,lantern} from './gear.js'
import {canopy} from './tarp.js'
import {lakeside} from './sound.js'
import {route} from './path.js'

const $=id=>document.getElementById(id),V=(...p)=>new T.Vector3(...p)
const {sin,cos,PI,hypot,abs,atan2}=Math,{lerp,clamp,smoothstep}=T.MathUtils
const approach=(a,b,k)=>lerp(a,b,1-Math.exp(-k))
const delta=a=>atan2(sin(a),cos(a)), face=(p,q)=>atan2(q.x-p.x,p.z-q.z)
const turn=(p,q,k)=>p+delta(q-p)*(1-Math.exp(-k))
const dist=(p,q)=>hypot(p.x-q.x,p.z-q.z)
const offset=(p,x,z,a=p.a??0)=>({x:p.x+cos(a)*x-sin(a)*z,z:p.z+sin(a)*x+cos(a)*z})
const local=(p,q)=>({x:(q.x-p.x)*cos(p.a)+(q.z-p.z)*sin(p.a),z:(q.z-p.z)*cos(p.a)-(q.x-p.x)*sin(p.a)})
const key='swan.west.tea.07'
export function campground({host,visitor,scene,canvas,cam,user,floor,reason,closest,sand,solar,lakeWx,renderer,mobile}){
 const hub=new T.Group()
 hub.position.set(46,0,-25);hub.rotation.y=-PI/2;scene.add(hub);hub.updateMatrixWorld()
 const g=(x,z)=>floor(46-z,25-x), height=p=>g(p.x,p.z), here=(p,y=0)=>V(p.x,height(p)+y,p.z)
 const world=p=>hub.localToWorld(p), absolute=(p,y=0)=>world(here(p,y))
 const sound=lakeside()
 let stored=null
 try{stored=JSON.parse(localStorage.getItem(key))}catch{}
 const save=()=>{
  const things=goods.map(({x,z,a})=>({x,z,a}))
  try{localStorage.setItem(key,JSON.stringify({things,h,tau,levels,served,done,spill,drank}))}catch{}
 }
 const drank=stored?.drank??[0,0]
 const hero=person(false,host),guest=person(true,visitor), tent=canopy(g)
 const poles=tent.poles.map(([x,z])=>({x,z})),peg={x:tent.anchors[1][0],z:tent.anchors[1][1]},mast=poles[1]
 const bag={x:-2.08,z:1.83}
 hero.pack.position.copy(here(bag,.080));hero.pack.rotation.y=-.34;hub.add(hero.pack)
 const start={x:2.05,z:.55,a:-2.55}
 let h=stored?.h??1.30,tau=stored?.tau??.08,levels=stored?.levels??[0,0],served=!!stored?.served,done=!!stored?.done,spill=stored?.spill||0
 const p={x:.04,z:1.56,a:.27},n={...start},origin={x:0,z:0}
 const goods=[{mesh:chair(true),name:'琥珀椅',x:.76,z:.47,a:PI*.54},{mesh:chair(),name:'绿椅',x:-.95,z:.38,a:.16},{mesh:table(),name:'茶桌',x:-.04,z:-.65,a:0}]
 const [amber,green,desk]=goods
 for(let i=0;i<3;i++){
  const o=goods[i];if(stored?.things?.[i])Object.assign(o,stored.things[i])
  o.w=i===2?.53:.325;o.l=i===2?.35:.305
  o.mesh.position.copy(here(o));o.mesh.rotation.y=-o.a
  hub.add(o.mesh)
 }
 const pot=kettle(),cups=[cup(true),cup()],lamp=lantern(),seatLight=new T.PointLight(0xffbc71,2,7,1.55)
 const fill=new T.DirectionalLight(0xffe0b6,1);fill.position.set(-2,5,5);hub.add(fill,fill.target)
 const glow=new T.PointLight(0xffcb86,3,9,1.7),edge=new T.DirectionalLight(0xabcffe,.48)
 glow.position.set(.08,g(0,0)+1.59,.55);edge.position.set(4,7,-3)
 hub.add(glow,edge,edge.target,tent.root,hero.root,guest.root)
 desk.mesh.add(lamp,pot,...cups,seatLight)
 lamp.position.set(.35,.68,-.218);seatLight.position.set(.35,1.045,-.218)
 const rest=V(.3,.68,0),teaAt=[V(-.20,.68,.148),V(.02,.68,.072)]
 pot.position.copy(rest);cups.forEach((c,i)=>{c.position.copy(teaAt[i]);c.userData.fill(levels[i]-drank[i])})
 const stream=new T.Mesh(new T.CylinderGeometry(.0037,.0028,1,9),new T.MeshBasicMaterial({color:0xffc477,transparent:true,opacity:.78}))
 desk.mesh.add(stream);stream.visible=false
 function mistTexture(){
  let c=document.createElement('canvas');c.width=c.height=64
  let b=c.getContext('2d'),f=b.createRadialGradient(32,32,0,32,32,32)
  f.addColorStop(0,'white');f.addColorStop(.38,'#ffffff98');f.addColorStop(1,'#ffffff00');b.fillStyle=f;b.fillRect(0,0,64,64)
  return new T.CanvasTexture(c)
 }
 const soft=mistTexture()
 const vapor=Array.from({length:21},(_,i)=>{
  const a=new T.Sprite(new T.SpriteMaterial({map:soft,depthWrite:false,transparent:true,opacity:.12}))
  ;[pot,...cups][i%3].add(a);return a
 })
 const halo=new T.Sprite(new T.SpriteMaterial({map:soft,color:0xffba69,depthWrite:false,blending:T.AdditiveBlending}))
 lamp.add(halo);halo.position.y=.16;halo.scale.setScalar(.75)
 const footprints=[...goods,p,n].map(o=>{
  let mesh=new T.Mesh(new T.PlaneGeometry(1,1),new T.MeshBasicMaterial({map:soft,transparent:true,depthWrite:false,opacity:.65,color:0x190e06}))
  hub.add(mesh);mesh.rotation.order='YXZ';return mesh
 })
 // A separate contact shadow follows each boot, including on sloping turf.
 // Preserve diffuse occlusion at the chair when both legs extend forward.
 const pads=[...hero.limbs,...guest.limbs].map(l=>{
  const m=new T.MeshBasicMaterial({map:soft,transparent:true,depthWrite:false,color:0x110e09})
  const patch=new T.Mesh(new T.PlaneGeometry(1,1),m)
  hub.add(patch)
  return {l,patch}
 })
 function groundShade(){
  for(const {l,patch} of pads){
   const q=l.plant
   if(!q)continue
   const size=hero.limbs.includes(l)?1:.927
   const b=offset(q,0,-.047*size)
   const gradeX=(g(b.x+.088,b.z)-g(b.x-.088,b.z))/.176
   const gradeZ=(g(b.x,b.z+.115)-g(b.x,b.z-.115))/.23
   patch.position.copy(here(b,.008))
   patch.quaternion.setFromUnitVectors(up,V(-gradeX,1,-gradeZ).normalize()).multiply(quat(q.a)).multiply(pitchX(-PI/2))
   const h=clamp(l.arc/.093,0,1)
   patch.scale.set((.29+.092*h)*size,(.486+.08*h)*size,1)
   patch.material.opacity=lerp(.88,.19,h)
  }
 }


 const target=new T.Group();hub.add(target)
 const marker=new T.MeshBasicMaterial({color:0xffdb8d,transparent:true,opacity:.94,depthTest:true,side:T.DoubleSide})
 function stencil(verts){
  const geom=new T.Shape();verts.forEach(([x,z],i)=>i?geom.lineTo(x,z):geom.moveTo(x,z))
  let m=new T.Mesh(new T.ShapeGeometry(geom),marker);m.rotation.x=PI/2;target.add(m)
 }
 stencil([[-.17,-.47],[0,-.68],[.17,-.47],[0,-.53]])
 for(const i of [-1,1])for(const j of [-1,1])stencil([[.38,.19],[.38,.37],[.17,.37],[.17,.34],[.35,.34],[.35,.19]].map(([x,z])=>[x*i,z*j]))
 const aligned=()=>cos(amber.a)>.765&&dist(amber,origin)<3.1&&Math.abs(amber.x)<2.65
 const shade=()=>h>=2.1&&tau>=.65
 const poured=i=>levels[i]>=.60
 let npcSit=aligned()?1:0,npcPath=[],npcGoal='',npcDelay=0,npcBlocked=false
 if(npcSit)Object.assign(n,{x:amber.x,z:amber.z,a:amber.a})
 let direct=null,reachAdjust=0,lastInput=0
 let t=0,yaw=-.10,pitch=.197,zoom=3.42,sitting=done,sit=done?1:0,grip=null,handCup=-1,task='',hold=false,attempt=0,progress=0,work=0,focus=null,hover=null
 let routeP=[],destination=null,speed=0,move=0,raised=false,camReady=false,staged=false,shutter=false,speakUntil=0,shotAt=0
 let sip=0,lastCue=0,direction=1,returnPos=null,cta=null,tip='',caption='',guide=null,pourIndex=0,spilled=false,entering=null
 let anim=0,walkBridge=null,roam=false,navMessage='',lastStage=-1,arm=0
 if(!passSpawn())for(let i=0;i<9&&!passSpawn();i++){p.x=0;p.z=2.6+i*.32}
 function passSpawn(){return !goods.some(o=>edgeBox(o,p)<.23)&&dist(p,n)>.49}
 if(done){Object.assign(p,{x:green.x,z:green.z,a:green.a});handCup=1}
 const keys=new Set(),joy={x:0,z:0}
 function edgeBox(o,q){const a=local(o,q);return hypot(Math.max(0,abs(a.x)-o.w),Math.max(0,abs(a.z)-o.l))}
 function boundary(q){
  const x=46-q.z,m=25-q.x
  if(x<6.2||x>65.8||m<9.2||m>58.8)return '再往前就离开西岸了'
  return reason(x,m,.2)
 }
 function pass(q,mode='p',ignore=null){
  if(hypot(q.x,q.z)>5&&boundary(q))return false
  if(dist(q,bag)<.46||poles.some(o=>dist(q,o)<.342))return false
  if(goods.some(o=>o!==ignore&&o!==grip&&edgeBox(o,q)<(o===desk?.324:local(o,q).z>.08?.401:.278)))return false
  if(mode==='p'&&(dist(q,n)<.46||npcSit>.3&&dist(q,offset(n,0,-.44))<.343))return false
  return true
 }
 function valid(o,b,carried=false){
  if(dist(b,origin)>4.3)return '桌椅留在天幕周围，往回走一点'
  for(const i of [-1,1])for(const j of [-1,1]){
   const a=offset(b,i*o.w,j*o.l),x=46-a.z,m=25-a.x
   if(boundary(a)||closest(x,m).dist<1.8||sand[Math.round((m-9)*4)*241+Math.round((x-6)*4)]>0)return '请换到平整的草地'
   if(abs(height(a)-height(b))>.079)return '这里坡度太大'
  }
  let box={...b,w:o.w,l:o.l}
  if(edgeBox(box,bag)<.33||poles.some(a=>edgeBox(box,a)<.11)||edgeBox(box,n)<.26||!carried&&edgeBox(box,p)<.13)return '给人和支杆留点空间'
  for(const a of goods)if(o!==a){
   const d=abs(a.a-b.a),c=abs(cos(d)),s=abs(sin(d)),u=local(a,b),v=local(b,a)
   if(abs(u.x)<a.w+o.w*c+o.l*s+.08&&abs(u.z)<a.l+o.l*c+o.w*s+.08&&abs(v.x)<o.w+a.w*c+a.l*s+.08&&abs(v.z)<o.l+a.l*c+a.w*s+.08)return '太挤了，挪开一点'
  }
  return ''
 }
 function say(msg,seconds=3.2,by=false){
  speakUntil=t+seconds
  $('caption').innerHTML=(by?'<b>阿禾　</b>':'')+msg
 }
 function pathTo(q,range=0){
  const r=route(p,q,a=>pass(a),range)
  if(!r){say('这边过不去，绕到另一侧试试');return false}
  routeP=r;destination=q;return true
 }
 function go(){
  if(settle||!guide?.obj||grip||sitting||task||entering)return
  const o=guide.obj
  if(dist(o,p)<=guide.r+.04){say('已经到了，'+guide.close,2);return}
  if(o===desk){
   const stance=offset(desk,-.05,.802)
   if(pass(stance)&&pathTo(stance))return
  }
  if(o===n&&handCup===0){
   const stance=offset(n,.08,-.88)
   if(pass(stance)&&pathTo(stance))return
  }
  pathTo(o,guide.r)
 }
 function walk(q,r,step,dt=step/1.7){
  if(!r.length)return false
  const v=r[0],d=dist(q,v),a=face(q,v),k=Math.min(1,step/(d||1))
  q.a=steer(q.a,v.back??a,dt);if(v.back!=null&&abs(delta(v.back-q.a))>.08)return false; q.x=lerp(q.x,v.x,k);q.z=lerp(q.z,v.z,k)
  if(d<=step+.00001)r.shift()
  return true
 }
 // Stage the feet in front of the sling before any descent. During the
 // entire sit-to-stand cycle, the footprint reference stays on the ground.
 let settle=null,heroPhase=sitting?1:null,guestPhase=npcSit?1:null
 const seatMark=o=>({...at(o,0,-.44),width:.288,split:.074,exact:true})
 const seatHeight=(o,u)=>clamp(sitPose(u).drop/.43,0,1)
 const seatSpot=(o,q,u)=>{
  const b=sitPose(u).back
  Object.assign(q,at(o,0,b))
 }
 const steer=(a,b,dt,rate=4.8)=>a+clamp(delta(b-a)*(1-Math.exp(-dt*14)),-rate*dt,rate*dt)
 const safeSeat=(o,v,npc=false)=>pass(v,npc?'npc':'p',o)&&edgeBox(o,v)>.124
 function toSeat(q,o,npc){
  const target=seatMark(o),ok=v=>safeSeat(o,v,npc)
  if(!ok(target))return null
  const approach=[0,-.18,.18,-.30,.30,-.44,.44].map(x=>at(o,x,-.735))
  const around=v=>ok(v)&&edgeBox(o,v)>.356
  for(const point of approach){
   if(!around(point))continue
   const near=at(o,local(o,point).x*.57,-.577)
   if(!ok(near))continue
   const path=route(q,point,around)
   if(path){
    path.push({...near,back:o.a},{...target,back:o.a})
    return path
   }
  }
  return route(q,target,v=>ok(v)&&(edgeBox(o,v)>.30||local(o,v).z<-.409))
 }
 function companion(dt){
  const want=aligned()&&grip!==amber&&entering!=='rise'
  const dest=want?seatMark(amber):start,id=want?'chair':'view'
  if(npcGoal!==id){npcPath=[];npcDelay=.06;npcGoal=id;npcBlocked=false}
  if(guestPhase!=null){
   const prev=npcSit
   guestPhase=clamp(guestPhase+dt*(want?.84:-.82),0,1)
   seatSpot(amber,n,guestPhase);npcSit=seatHeight(amber,guestPhase)
   if(prev<.93&&npcSit>=.93)say(shade()?'这儿刚好，湖面全看得见。':'这边有点低。帮我把靠湖的杆子撑高些？',4,true)
   if(!want&&guestPhase===0){guestPhase=null;npcPath=[[.2,-.695],[0,-.676],[-.19,-.69]].map(([x,z])=>at(amber,x,z)).filter(q=>pass(q,'npc')).slice(0,1);npcDelay=0}
   return false
  }
  npcDelay-=dt
  if(dist(n,dest)>.004){
   if(npcDelay<=0&&!npcPath.length){
    npcPath=(want?toSeat(n,amber,true):route(n,dest,a=>pass(a,'npc')&&dist(a,p)>.4))||[]
    npcBlocked=!npcPath.length;npcDelay=npcBlocked?.8:.12
   }
   if(npcPath.length){
    const q=npcPath[0]
    if(dist(q,p)<.43&&dist(q,p)<dist(n,p)){
     if(npcDelay<0){npcPath=route(n,dest,a=>(want?safeSeat(amber,a,true):pass(a,'npc'))&&dist(a,p)>.455)||[];npcDelay=.55}
    }else return walk(n,npcPath,dt*1.22,dt)
   }
  }else{
   n.a=steer(n.a,want?amber.a:face(n,p),dt,want?3.85:1.9)
   npcPath=[];npcBlocked=false
   if(want&&abs(delta(n.a-amber.a))<.012&&guest.gait.still){
    guestPhase=0;seatSpot(amber,n,0)
   }
  }
  return false
 }
 function seat(on){
  if(settle)return
  if(on){
   if(dist(green,amber)>3.35&&handCup===1&&!done){say('两把椅子太远了，先把绿椅挪近些。');return}
   const path=toSeat(p,green,false)
   if(!path)return say('椅子前面太挤，给双脚留点位置。')
   settle={mode:'approach',path};routeP=[];hover=null;pitch=.18
  }else{
   if(sip>0)return say('先把这口茶喝完。',1)
   still=false;settle={mode:'rise'};pitch=.22
  }
 }
 function sitFrame(dt){
  const mode=settle.mode
  if(mode==='approach'){
   if(settle.path.length){
    walk(p,settle.path,dt*1.39,dt)
    return
   }
   p.a=steer(p.a,green.a,dt,4.1)
   if(abs(delta(p.a-green.a))<.009&&hero.gait.still){
    settle.mode='lower';heroPhase=0;seatSpot(green,p,0);sitting=true
   }
  }else if(mode==='leave'){
   if(!settle.exit)settle.exit=[0,-.162,.162,-.31,.31,-.455,.455].map(x=>at(green,x,-.662)).find(q=>pass(q)&&safeSeat(green,{x:(p.x+q.x)/2,z:(p.z+q.z)/2}))
   const q=settle.exit
   if(q&&dist(p,q)>.003){walk(p,[q],dt*.79,dt);return}
   settle=null
  }else{
   const down=mode==='lower',u=heroPhase
   heroPhase=clamp(u+dt*(down?.81:-.79),0,1)
   sit=seatHeight(green,heroPhase)
   seatSpot(green,p,heroPhase)
   if(down&&u<.72&&heroPhase>=.72)sound.cue('wood')
   if(down&&heroPhase===1){
    settle=null
    if(handCup===1&&!done){sip=1.70;done=true;save();shotAt=t+2.47}
   }else if(!down&&heroPhase===0){
    settle.mode='leave';heroPhase=null;sitting=false;sound.cue('wood')
   }
  }
 }
 function markFor(o,q,phase,active){
  if(phase!=null||active&&dist(q,seatMark(o))<.006&&abs(delta(q.a-o.a))<.018)return seatMark(o)
  return null
 }
 function seatedOffset(o,q,phase){
  if(phase==null)return 0
  return (height(o)-height(q)+.002)*seatHeight(o,phase)
 }


 function objective(){
  const d=(idx,label,aim,obj,r,y,close)=>({idx,label,aim,obj,r,y,close})
  if(!aligned()||grip===amber)return d(1,'给阿禾留个座','把琥珀椅转向湖面',amber,1.12,1.1,'搬起琥珀椅')
  if(h<2.1)return d(2,'一起撑天幕','抬高靠湖的短杆',mast,.76,h+.19,'按住抬高支杆')
  if(tau<.65)return d(2,'一起撑天幕','去地钉旁收紧风绳',peg,.79,.53,'按住收绳')
  if(npcSit<.90)return d(2,'一起撑天幕',npcBlocked?'挪开挡路的桌椅':'给阿禾让个位置',n,1.0,1.8,'稍微让开一步')
  if(!poured(0)||!poured(1))return d(3,'一壶热茶',!poured(0)?'给阿禾斟第一杯茶':'再给自己斟一杯',desk,.98,1.22,'按住斟茶')
  if(!served)return handCup===0?d(4,'一壶热茶','把茶递到阿禾手里',n,1.03,1.63,'递茶给阿禾'):d(4,'一壶热茶','端起阿禾的杯子',desk,.98,1.22,'端起茶杯')
  if(handCup!==1&&!done)return d(5,'湖边坐坐','去桌边取自己的茶',desk,.98,1.22,'端起茶杯')
  if(!done)return d(5,'湖边坐坐','坐到阿禾身边喝茶',green,1.05,1.12,'坐到绿椅上')
  return d(6,'西岸留影','两把椅子，一湖山色',sitting?null:green,1.05,1.12,'坐下来')
 }
 const nearO=o=>o===desk?edgeBox(o,p)<.88:dist(o,p)<(o===n?1.43:o===peg||o===mast?1.12:1.37)
 function find(){
  if(hover&&nearO(hover))return hover
  if(guide.obj&&nearO(guide.obj))return guide.obj
  return [green,amber,desk,mast,peg,n].filter(o=>nearO(o)&&!(o===amber&&npcSit>.3)).sort((a,b)=>dist(p,a)-dist(p,b))[0]
 }
 function next(){
  if(settle)return []
  if(entering)return []
  if(task&&job?.stop)return []
  if(task)return [task==='pole'?'抬高支杆':task==='rope'?'收紧绳子':task==='pour'?'倾壶斟茶':'']
  if(grip&&job?.stop)return []
  if(grip)return ['放下'+grip.name,'','取消']
  if(sitting)return [handCup===1&&levels[1]-drank[1]>.02?'喝一口茶':done?'静坐听湖':'起身',handCup===1||done?'起身':'']
  if(handCup>=0){
   if(handCup===0&&nearO(n))return ['递茶给阿禾','','放回']
   if(handCup===1&&nearO(green))return ['坐下喝茶','','放回']
   return ['走近'+(handCup===0?'阿禾':'绿椅'),'','放回']
  }
  if(focus===amber&&!aligned())return ['搬起琥珀椅']
  if(focus===amber&&aligned()&&!served)return [guide.obj===mast?'走近短杆':'跟阿禾说话','请阿禾让座']
  if(focus===green)return ['搬起绿椅',done?'坐下':'试坐']
  if(focus===mast&&h<2.1)return ['按住抬杆']
  if(focus===peg&&h>=2.1&&tau<.65)return ['按住收绳']
  if(focus===desk&&done&&levels[1]-drank[1]>.02)return ['取自己的茶','搬起茶桌']
  if(focus===desk)return [guide.obj===desk?(guide.idx===3?'按住斟茶':served?'取自己的茶':'端起客茶'):'查看茶壶','搬起茶桌']
  if(focus===n&&guide.obj!==desk)return guide.obj===mast?['走近短杆','跟阿禾说话']:['跟阿禾说话']
  return guide.obj?['走近'+(guide.obj.name|| (guide.obj===mast?'短杆':guide.obj===peg?'地钉':'阿禾'))]:['留影']
 }
 // Approach an actual working stance before any contact with the object.
 let job=null,carrying=null,refuse='',lastHand=null,prevP={...p},prevN={...n},twist=0
 const ease=(f,a,b)=>smoothstep(f,a,b)
 const quat=(a=0)=>new T.Quaternion().setFromAxisAngle(V(0,1,0),-a)
 function at(q,x,z,a=q.a){return {...offset(q,x,z,a),a}}
 const gripDistance=o=>o===desk?.86:.805
 function resolveSpot(op,o){
  let spots=[]
  if(op==='carry')spots=[0,-.075,.075].map(x=>at(o,x,gripDistance(o)))
  if(op==='pole'){
   const a=face(p,mast)
   spots=[a,.26,1.45,-.78].map(a=>at(o,0,.458,a))
  }
  if(op==='rope'){
   const a=atan2(1.25,-1.50)
   spots=[a,a+PI].map(b=>at({x:peg.x-.377,z:peg.z+.314},0,.474,b))
  }
  if(op==='pour'||op==='take'||op==='return'){
   const pick=op==='pour'?.027:teaAt[op==='return'?handCup:served?1:0].x-.06
   spots=[pick,pick+.062,pick-.06,pick+.128,pick-.125].map(x=>at(desk,x,.765))
  }
  if(op==='give'){
   spots=[0,.14,-.14,.27,-.27,.38,-.38].map(x=>{
    const q=at(n,x,-.88);q.a=face(q,n);return q
   })
  }
  for(const q of spots){
   if(!pass(q))continue
   const path=dist(p,q)<.055?[q]:route(p,q,u=>pass(u))
   if(path&&path.length<41)return {path,q}
  }
  say(op==='give'?'阿禾前面放不下脚，先挪开桌椅。':'这边没有落脚处，挪开周围的东西再试。',2.4)
 }
 function startJob(op,o){
  if(job)return false
  const spot=resolveSpot(op,o)
  if(!spot)return false
  job={op,o,age:0,q:spot.q,path:spot.path,stop:false,drop:false,u:0,reach:0,curl:0,ready:false}
  routeP=[];hover=null;focus=o;anim=0
  return true
 }
 function startCarry(o){
  if(o===amber&&served){say('阿禾正在喝茶，可以挪动自己的绿椅');return}
  if(o===amber&&npcSit>.15){say('等我站起来。',1.8,true);entering='rise';anim=0;return}
  if(!startJob('carry',o))return
  grip=o;carrying={x:o.x,z:o.z,a:o.a};direction=o.a;arm=0;reachAdjust=0
  yaw=face(p,o);pitch=.36;hold=false;save()
 }
 function carried(){
  return carrying
 }
 function put(cancel=false){
  if(!grip||!job||job.stop)return
  if(cancel&&!job.ready){job=null;grip=null;target.visible=false;return}
  if(cancel){direction=grip.a;job.undo=true}
  job.drop=true
 }
 function landed(){
  const o=grip
  Object.assign(o,carrying)
  const undo=job.undo;grip=null;target.visible=false;arm=0;pitch=.22;hover=null;job=null
  sound.cue('wood')
  if(!undo){
   if(o===amber){
    if(aligned())say('嗯，就这儿。我过来啦。',2.7,true)
    else say(dist(amber,origin)>3.1||abs(amber.x)>2.65?'想坐在天幕下，能挪近些吗？':'再转一点吧，我想面朝湖水。',3.6,true)
   }else if(o===green)say(cos(o.a)>.7?'坐下就能看见湖面。':'试试看这个朝向。')
   else say('桌腿已调平，茶水稳住了。')
  }
  save()
 }
 function walkToJob(dt){
  const j=job
  if(j.op==='carry'&&!j.drop)direction+=dt*1.42*(Number(keys.has('KeyR'))-Number(keys.has('KeyQ')))
  if(j.ready)return
  if(j.path.length){
   let target=j.path[0],d=dist(p,target)
   if(d>.001){
    const a=face(p,target),b=Math.min(1,dt*1.62/d)
    p.x=lerp(p.x,target.x,b);p.z=lerp(p.z,target.z,b)
    p.a=steer(p.a,dist(p,j.q)<.36?j.q.a:a,dt)
   }
   if(d<=dt*1.62+.0001)j.path.shift()
  }else{
   p.a=steer(p.a,j.q.a,dt)
   if(abs(delta(j.q.a-p.a))<.012&&hero.gait.still){Object.assign(p,j.q);j.ready=true;j.age=0}
  }
 }
 function handleCarry(dt){
  const j=job,o=grip
  if(j.ready&&j.age>=1.12&&!j.stop){
   const rate=o===desk?.86:1.14
   const dx=joy.x+Number(keys.has('KeyD')||keys.has('ArrowRight'))-Number(keys.has('KeyA')||keys.has('ArrowLeft'))
   const dz=joy.z+Number(keys.has('KeyS')||keys.has('ArrowDown'))-Number(keys.has('KeyW')||keys.has('ArrowUp'))
   const r=Math.max(1,hypot(dx,dz)),v=offset(carrying,j.drop?0:dx/r*rate*dt,j.drop?0:dz/r*rate*dt,yaw)
   if(j.undo){const s=Math.min(1,dt*1.15/Math.max(.001,dist(carrying,o)));v.x=lerp(carrying.x,o.x,s);v.z=lerp(carrying.z,o.z,s)}
   const a=carrying.a+clamp(delta(direction-carrying.a),-dt*1.16,dt*1.16)
   const b={...v,a},feet=at(b,0,gripDistance(o)),bad=valid(o,b,true)
   if(pass(feet)&&!bad){
    Object.assign(p,feet);carrying=b;refuse=''
   }else{
    refuse=bad||'身后有东西，腾点地方再转身'
    direction=carrying.a;j.drop=false;j.undo=false
    if(abs(dx)+abs(dz)>.02){
     b.a=carrying.a
     const f=at(b,0,gripDistance(o))
     if(pass(f)&&!valid(o,b,true)){Object.assign(p,f);carrying=b;refuse=''}
    }
   }
   if(j.drop&&abs(delta(direction-carrying.a))<.005&&(!j.undo||dist(o,carrying)<.005)){
    const why=valid(o,carrying)
    if(!why){if(hero.gait.still){j.stop=true;j.out=0}}
    else {say(why,2);j.drop=false}
   }
  }
  const k=.80*(j.stop?Math.max(0,1-j.out/1.11):Math.min(1,j.age/1.12))
  j.curve=k/.8
  j.reach=ease(k,.02,.31);j.curl=ease(k,.31,.445);j.u=ease(k,.445,.80)
  arm=j.u
  if(j.stop&&j.out>=1.11)landed()
 }

 function freeNear(o){
  for(let j=0;j<16;j++){
   let q=offset(o,0,-.83,o.a+j*PI/8)
   if(pass(q))return q
  }
 }
 function drink(i){
  drank[i]=Math.min(levels[i],drank[i]+.165)
  cups[i].userData.fill(levels[i]-drank[i]);save()
 }
 let still=false,priorSip=0

 function begin(name,obj){
  if(!startJob(name,obj))return
  task=name;hold=true;progress=0;spilled=false;raised=false
  if(name==='pour')pourIndex=poured(0)?1:0
 }
 function end(){
  if(!task||!job||job.stop)return
  if(!job.ready){task='';job=null;hold=false;return}
  job.stop=true;job.out=0;job.returnFrom=job.age
  hold=false
  if(task==='pole'){
   if(h>=2.1&&h<=2.51){say('撑住了。顺着绳子去找地钉。');sound.cue('rope')}
   else if(h>2.51){job.bounce=h;say('杆子滑回了一节，在金色范围松手。')}
   else say('还低了点，继续往上撑。',1.7)
  }else if(task==='rope'){
   if(tau>=.65&&tau<=.91){sound.cue('rope');say('听，布面安静下来了。',3.2,true)}
   else if(tau>.91){job.bounce=tau;say('绳扣回弹了，稍微松一点。')}
   else say('风绳还有点松，再拉一下。')
  }else if(task==='pour'){
   if(spilled||levels[pourIndex]>.96){
    levels[pourIndex]=.24;spill++;say('茶溢出来了。留一点杯沿，再试一次。')
   }else if(poured(pourIndex)){sound.cue('tea');say(levels[pourIndex]>.83?'有点满，端的时候慢些。':pourIndex?'够了，两杯都正好。':'七分茶，刚好留出杯沿。',2.4)}
   else say('茶还浅，可以接着斟。',1.7)
   cups[pourIndex].userData.fill(levels[pourIndex])
  }
  if(!job.bounce)save()
 }

 function action(alt=false){
  if($('journal').open||entering||task||!cta)return
  const a=cta[alt?1:0]
  if(!a)return
  routeP=[];destination=null
  if(grip)return put()
  if(a.startsWith('走近'))return go()
  if(a==='按住抬杆')return begin('pole',mast)
  if(a==='按住收绳')return begin('rope',peg)
  if(a==='按住斟茶')return begin('pour',desk)
  if(a.startsWith('搬起')||a==='请阿禾让座')return startCarry(focus)
  if(a==='起身')return seat(false)
  if(a==='静坐听湖'){still=true;return}
  if(a==='喝一口茶'){if(sip<=0){sip=1.38;sound.cue('tea')
   const lines=cos(green.a)>.72?['水面上有一对黑天鹅。','听，是风掠过芦苇的声音。','下次，换我来泡茶。']:['你那边能看见湖吗？','我们把椅子挪近一点吧。','下次，换我来泡茶。']
   const ln=lines[Math.floor(drank[1]/.165)-1]
   if(ln)say(ln,3.1,true)}return}
  if(a==='试坐'||a==='坐下'||a==='坐下喝茶')return seat(true)
  if(a==='递茶给阿禾'){if(startJob('give',n))entering='give';return}
  if(a==='端起客茶'||a==='取自己的茶'){if(startJob('take',desk))entering='take';return}
  if(a==='查看茶壶')return say(done?'壶里还有余温。':guide.aim+'，然后再来桌边吧。')
  if(a==='跟阿禾说话')return say(done?'喜欢这里。下次，换我来泡茶。':guide.idx===1?'我想面朝湖水，坐在天幕底下。':guide.idx===2?'收紧那根风绳，就能坐稳了。':'别斟太满，七分就好。',3.5,true)
  if(a==='留影')shutter=true
 }
 function cancel(){
  if(settle){if(settle.mode==='approach')settle=null;return}
  if(grip)return put(true)
  if(task)return end()
  if(sitting)return seat(false)
  if(handCup!==-1&&!entering){if(startJob('return',desk))entering='return';return}
  routeP=[];destination=null;hover=null
 }
 // Frame the very same actors that perform camp activities, in their current poses.
 let closeup=0,orbit=0,tilt=0,range=1,cut=false
 const busy=()=>!!(job||settle||task||grip||entering||routeP.length||move>.06||sip>.001)
 function frameRange(value){
  range=clamp(value,.63,3.94)
  $('framing').textContent=range>=2.55?'半身':'全身'
 }
 $('framing').onclick=()=>{
  frameRange(range>=2.55?1.34:3.74)
  tilt=.05
  cut=true
 }
 function portraitView(id){
  if(id&&busy())return
  frameRange(closeup&&id?range:1.34);closeup=id;cut=true;orbit=id===1?.29:-.28;tilt=.052;lastInput=t
  const b=$('portrait')
  b.setAttribute('aria-pressed',String(!!id))
  b.title=['切换人物近景 V','看阿禾 V','返回营地 V'][id]
  $('sitter').hidden=!id
  $('swap').firstChild.textContent=id===1?'主角':'阿禾'
  $('swap').setAttribute('aria-label',id===1?'切换到阿禾':'切换到主角')
  document.querySelector('main').classList.toggle('portrait',!!id)
 }
 $('portrait').onclick=()=>portraitView((closeup+1)%3)
 let clay=false
 $('clay').onclick=()=>{
  clay=!clay
  hero.finish(clay);guest.finish(clay)
  $('clay').textContent=clay?'看定妆':'看白模'
  $('clay').setAttribute('aria-pressed',String(clay))
 }
 $('swap').onclick=()=>portraitView(3-closeup)
 $('leaveShot').onclick=()=>portraitView(0)
 function press(code){
  if(still){still=false;lastInput=t;return}
  sound.init();lastInput=t
  if(code==='KeyH'){journal();return}
  if($('journal').open)return
  if(code==='KeyV'){portraitView((closeup+1)%3);return}
  if(closeup&&code!=='KeyP'&&code!=='KeyM'){
   portraitView(0)
   if(!['KeyA','KeyS','KeyD','KeyW','ArrowUp','ArrowLeft','ArrowDown','ArrowRight'].includes(code))return
  }
  if(code==='KeyE')action()
  if(code==='KeyF')action(true)
  if(code==='KeyG')go()
  if(code==='Escape')cancel()
  if(code==='KeyM')sound.toggle()
  if(code==='KeyP')shutter=true
  if(code==='KeyQ'&&grip)direction-=.105
  if(code==='KeyR'&&grip)direction+=.105
  keys.add(code)
 }
 function release(code){
  keys.delete(code)
  if(code==='KeyE'&&task){hold=false;end()}
 }
 function releaseAll(){
  direct=null
  release('KeyE');keys.clear();joy.x=joy.z=0;padId=null
  $('pad').firstChild.style.transform='';pointers.clear()
 }
 function journal(){const j=$('journal');if(j.open)j.close();else{releaseAll();$('reset').textContent='重新布置营地';j.showModal()}}
 $('help').onclick=$('resume').onclick=document.querySelector('.close').onclick=journal
 $('reset').onclick=()=>{if($('reset').textContent!=='确定重来？'){$('reset').textContent='确定重来？';return}
  try{localStorage.removeItem(key)}catch{}location.reload()}
 $('shoot').onclick=()=>shutter=true
 $('mark').onclick=()=>{sound.init();go()}
 $('wxSummary').setAttribute('aria-expanded','false')
 window.addEventListener('keydown',e=>{
  if(e.metaKey||e.ctrlKey||e.altKey||e.repeat)return
  if(e.code==='Escape'&&$('journal').open)return
  if(['ArrowLeft','ArrowUp','ArrowDown','ArrowRight','Space'].includes(e.code))e.preventDefault()
  press(e.code)
 })
 window.addEventListener('keyup',e=>release(e.code))
 addEventListener('blur',releaseAll)
 const pointers=new Map()
 let padId=null,span=0
 function pad(e){
  const r=$('pad').getBoundingClientRect(),dx=e.clientX-r.left-r.width/2,dz=e.clientY-r.top-r.height/2,d=Math.max(hypot(dx,dz),r.width*.34)
  joy.x=dx/d;joy.z=dz/d
  $('pad').firstChild.style.transform='translate('+joy.x*31+'px,'+joy.z*31+'px)'
 }
 $('pad').onpointerdown=e=>{sound.init();padId=e.pointerId;$('pad').setPointerCapture(padId);pad(e)}
 $('pad').onpointermove=e=>{if(e.pointerId===padId)pad(e)}
 $('pad').onlostpointercapture=()=>{padId=null;joy.x=joy.z=0;$('pad').firstChild.style.transform=''}
 for(const [id,code] of Object.entries({main:'KeyE',extra:'KeyF',back:'Escape',left:'KeyQ',right:'KeyR'})){
  $(id).onpointerdown=e=>{e.preventDefault();$(id).setPointerCapture(e.pointerId);press(code)}
  $(id).onpointerup=$(id).onpointercancel=$(id).onlostpointercapture=()=>release(code)
  $(id).onclick=e=>{if(e.detail===0){press(code);release(code)}}
 }
 const ray=new T.Raycaster()
 function pick(x,y){
  if(task||sitting||entering)return
  ray.setFromCamera(new T.Vector2(x/innerWidth*2-1,1-y/innerHeight*2),cam)
  let a=hub.worldToLocal(ray.ray.origin.clone()),w=hub.worldToLocal(ray.ray.at(1,V())).sub(a).normalize()
  if(!grip){
   let hit=null,best=1000
   for(let o of [...goods,mast,peg,n]){
    let r=o===n?1.05:o===mast?h*.64:o===peg?.23:.61,c=here(o,r),d=c.clone().sub(a).dot(w)
    let e=c.distanceTo(a.clone().addScaledVector(w,d))
    if(d>0&&d<best&&e<(o===desk?.69:o===n?.56:.49)){hit=o;best=d}
   }
   if(hit){
    hover=hit
    if(!nearO(hit))pathTo(hit,hit===desk?.98:hit===mast||hit===peg?.8:1.04)
    else say('已靠近'+(hit.name|| (hit===n?'阿禾':hit===mast?'支杆':'地钉')),1.1)
    return
   }
  }
  for(let k=.1;k<=40;k+=.13){
   const b=a.clone().addScaledVector(w,k)
   if(b.y<g(b.x,b.z)){
    if(boundary(b)||!pass(b))return say('这里走不过去',1.4)
    hover=null;pathTo(b);return
   }
  }
 }
 function directStart(e){
  if(settle||pointers.size||task||entering||sitting||handCup!==-1||grip||e.button!==0)return
  const uv=new T.Vector2(e.clientX/innerWidth*2-1,1-e.clientY/innerHeight*2)
  ray.setFromCamera(uv,cam)
  let top=null,d=Infinity
  for(const o of goods){
   const hit=ray.intersectObject(o.mesh,true)[0]
   if(hit&&hit.distance<d){top=o;d=hit.distance}
  }
  if(top&&nearO(top)){
   if(top===desk&&guide.idx===3&&guide.obj===desk){begin('pour',desk);return 'task'}
   if(top!==desk&&(top!==amber||!aligned()&&npcSit<.12))return top
  }
  if(guide.obj===mast&&nearO(mast)||guide.obj===peg&&nearO(peg)){
   const o=guide.obj
   const lo=absolute(o).project(cam),hi=absolute(o,o===peg?.55:h).project(cam)
   const d=new T.Line3(V(lo.x,lo.y,0),V(hi.x,hi.y,0)).closestPointToPoint(V(uv.x,uv.y,0),true,V())
   if(hypot((d.x-uv.x)*innerWidth,(d.y-uv.y)*innerHeight)<75){
    begin(o===peg?'rope':'pole',o);return 'task'
   }
  }
 }
 canvas.onpointerdown=e=>{
  sound.init();$('wxSummary').setAttribute('aria-expanded','false')
  lastInput=t;still=false
  const obj=closeup?null:directStart(e)
  if(obj)direct={obj,id:e.pointerId,started:obj==='task'}
  canvas.setPointerCapture(e.pointerId);pointers.set(e.pointerId,{x:e.clientX,y:e.clientY,s:0});span=0
 }
 canvas.onpointermove=e=>{
  const a=pointers.get(e.pointerId);if(!a)return
  let dx=e.clientX-a.x,dy=e.clientY-a.y;a.x=e.clientX;a.y=e.clientY;a.s+=hypot(dx,dy)
  if(closeup){
   if(pointers.size>1){
    const [b,c]=pointers.values(),d=hypot(b.x-c.x,b.y-c.y)
    if(span>0)frameRange(range+(span-d)*.005)
    span=d;b.s=c.s=100
   }else if(a.s>3){orbit-=dx*.007;tilt=clamp(tilt+dy*.004,-.27,.43)}
   return
  }
  if(pointers.size>1){const [b,c]=pointers.values();const d=hypot(c.x-b.x,c.y-b.y)
   if(span>0)zoom=clamp(zoom+(span-d)*.012,1.85,6)
   span=d;b.s=c.s=100;return}
  lastInput=t
  if(direct?.id===e.pointerId&&direct.obj!=='task'){
   if(a.s>5&&!direct.started){startCarry(direct.obj);direct.started=true}
   if(grip){
    direction+=dx*(innerWidth<620?.015:.009)
    reachAdjust=clamp(reachAdjust-dy*.002,-.06,.53)
   }
   return
  }
  if(task){
   let change=task==='rope'?dy:-dy
   progress+=Math.max(0,change)*.006;return
  }
  if(a.s>3){yaw+=dx*.005;pitch=clamp(pitch+dy*.004,-.29,.86);hover=null}
 }
 canvas.onpointerup=e=>{
  const a=pointers.get(e.pointerId);pointers.delete(e.pointerId)
  if(direct?.id===e.pointerId){
   const x=direct;direct=null
   if(x.started){if(x.obj==='task')end();else put();return}
  }
  if(!closeup&&a&&a.s<6)pick(a.x,a.y)
 }
 canvas.onpointercancel=e=>{pointers.delete(e.pointerId);if(direct?.id===e.pointerId){direct=null;cancel()}}
 canvas.onwheel=e=>{lastInput=t;e.preventDefault();if(closeup){frameRange(range+e.deltaY*.0016);return}zoom=clamp(zoom+e.deltaY*.0035,1.85,6)}
 canvas.oncontextmenu=e=>e.preventDefault()

 const standAt=(q,k)=>{p.x=approach(p.x,q.x,k);p.z=approach(p.z,q.z,k)}
 function movePlayer(dt){
  let walked=0
  if(settle){sitFrame(dt)
  }else if(sitting){
  }else if(job){walkToJob(dt)}else if(entering){
  }else{
   const x=joy.x+Number(keys.has('KeyD')||keys.has('ArrowRight'))-Number(keys.has('KeyA')||keys.has('ArrowLeft'))
   const z=joy.z+Number(keys.has('KeyS')||keys.has('ArrowDown'))-Number(keys.has('KeyW')||keys.has('ArrowUp'))
   const r=hypot(x,z),rate=grip?1.14:handCup!==-1?1.28:keys.has('ShiftLeft')||keys.has('ShiftRight')?2.58:1.30
   speed=approach(speed,r>.1?rate*Math.min(r,1):0,dt*12)
   if(r>.1){
    routeP=[];hover=null
    const a=yaw+atan2(x,-z),size=speed*dt*(1-.96*ease(abs(delta(a-p.a)),.55,1.95))
    const b={...p}
    function advance(dx,dz){
     const q={x:p.x+dx,z:p.z+dz}
     if(pass(q)){p.x=q.x;p.z=q.z;return true}
     return false
    }
    const dx=sin(a)*size,dz=-cos(a)*size
    if(!advance(dx,dz)){advance(dx,0);advance(0,dz)}
    if(dist(b,p)<.0001&&t>lastCue){const s=boundary({x:p.x+dx,z:p.z+dz});if(s)say(s,1.8);lastCue=t+1.5}
    walked=dist(b,p)/dt
    p.a=steer(p.a,a,dt,5.0)
   }else if(routeP.length){
    const q=routeP[0]
    if(!pass(q)){routeP=[];say('前面有人或桌椅，稍微绕一下。',1.3)}
    else{
     walk(p,routeP,dt*rate,dt);walked=rate
     if(destination){
      const targetYaw=face(p,destination)
      if(rate*dt<dist(p,destination))yaw=turn(yaw,targetYaw,dt*3.4)
     }
    }
   }else if(grip)p.a=turn(p.a,yaw,dt*12)
   if(grip)direction+=dt*1.42*(Number(keys.has('KeyR'))-Number(keys.has('KeyQ')))
  }
  move=approach(move,Math.min(1,walked/1.65),dt*12)
  anim+=dt
  walkBridge=(walkBridge||0)+dt*walked
  if(walkBridge>.76){sound.cue('step');walkBridge=0}
 }
 const up=V(0,1,0)
 function workOnTea(dt){
  stream.visible=false
  const j=job
  if(entering==='rise'&&anim>1.28&&guestPhase==null&&dist(n,amber)>.65){
   entering=null;startCarry(amber);return
  }
  if(!j)return
  if(j.ready)j.age+=dt
  if(j.stop)j.out+=dt
  if(grip){handleCarry(dt);return}
  if(entering){
   const f=j.age
   if(entering==='give'){
    if(f>=1.27&&!served){served=true;guestFirstSip=t+1.3;handCup=-1;sound.cue('tea');save()}
    if(f>=1.92){
     say(spill?'慢慢来，湖水也不着急。':'正好七分。来，坐一会儿吧。',3.4,true)
     entering=null;job=null
    }
   }else{
    if(f>=.57&&!j.picked){j.picked=true;sound.cue('tea')}
    if(f>=1.31){handCup=entering==='take'?served?1:0:-1;entering=null;job=null}
   }
   return
  }
  const pour=task==='pour'
  const duration=pour?1.16:.49
  const k=j.stop?Math.max(0,Math.min(duration,j.returnFrom)-j.out*(pour?1.36:1.10)):Math.min(duration,j.age)
  j.reach=ease(k,.01,.32);j.curl=ease(k,.32,.48);j.u=ease(k,.48,duration)
  if(j.bounce){
   if(task==='pole')h=lerp(j.bounce,1.92,ease(j.out,0,.31))
   if(task==='rope')tau=lerp(j.bounce,.32,ease(j.out,0,.31))
  }
  if(!j.stop&&j.age>=.49){
   if(task==='pole'){h=clamp(h+dt*.52+progress*.39,1.3,2.65);if(h>=2.65)end()}
   if(task==='rope'){tau=clamp(tau+dt*.42+progress*.45,0,1);if(tau>=1)end()}
   progress=0
  }
  if(pour){
   // Clear the tray before tipping, then align the spout above the chosen cup.
   const u=ease(k,.48,.98),tilt=ease(k,.82,1.16),idx=pourIndex
   const angle=tilt*(.73+.095*levels[idx])
   pot.rotation.z=angle
   const mouth=pot.userData.spout.clone().applyQuaternion(pot.quaternion)
   const aim=teaAt[idx].clone().add(V(0,.182,0)).sub(mouth)
   pot.position.copy(rest).lerp(aim,u)
   pot.position.y=rest.y+ease(k,.48,.73)*.119+tilt*(aim.y-rest.y-.119)+.014*sin(PI*u)
   work=u
   stream.visible=!j.stop&&j.age>=1.085
   if(stream.visible){
    const a=mouth.add(pot.position),b=teaAt[idx].clone().add(V(0,.011+levels[idx]*.06,0))
    stream.position.lerpVectors(a,b,.5);stream.scale.y=a.distanceTo(b)
    stream.quaternion.setFromUnitVectors(up,a.sub(b).normalize())
    levels[idx]=Math.min(1,levels[idx]+dt*.385);cups[idx].userData.fill(levels[idx])
    if(levels[idx]>=1){spilled=true;end()}
   }
  }
  if(j.stop&&k<=0){task='';job=null;hold=false;save()}
 }

 function placeActor(o,q){
  o.root.position.copy(here(q));o.root.rotation.y=-q.a
 }
 let guestFirstSip=0
 const axX=V(1,0,0),axZ=V(0,0,1)
 const twistZ=value=>new T.Quaternion().setFromAxisAngle(axZ,value)
 const pitchX=value=>new T.Quaternion().setFromAxisAngle(axX,value)
 const vHold=twistZ(-PI/2)
 const keyLight=new T.PointLight(0xffdbb6,0,4.2,1.6);hub.add(keyLight)
 const adjuster=new T.Group();hub.add(adjuster)
 const rubber=new T.MeshStandardMaterial({color:0x594732,roughness:.71})
 function fitting(parent,r,len,mat){
  const m=new T.Mesh(new T.CylinderGeometry(r,r,len,20),mat)
  m.rotation.z=PI/2;m.castShadow=true;m.receiveShadow=true;parent.add(m);return m
 }
 fitting(adjuster,.012,.126,rubber)
 for(const side of [-1,1]){
  const tie=fitting(adjuster,.006,.119,rubber);tie.scale.y=1.126;tie.rotation.z=-side*.451;tie.position.set(side*.029,-.059,0)
 }
 const sampleFloor=q=>{
  const y=height(q),road=closest(46-q.z,25-q.x)
  if(road.dist<2.6)return(x,z)=>height(offset(q,x,z))-y
  return(x,z)=>{const v=offset(q,x,z);return floor(46-v.z,25-v.x,road)-y}
 }
 function contact(who,mesh,point,q,kind,reach=1,curl=1){
  const p=who.root.worldToLocal(mesh.localToWorld(point.clone()))
  const rotation=who.root.getWorldQuaternion(new T.Quaternion()).invert().multiply(mesh.getWorldQuaternion(new T.Quaternion())).multiply(q)
  // Approach across the open palm and only then curl the fingers around the rail.
  
  return {p,q:rotation,kind,reach,curl}
 }
 function matchChair(o,q,amt){
  const mesh=o.mesh
  const v=height(q)
  mesh.position.set(q.x,v+amt,q.z)
  const s=clamp(1-amt/.07,0,1)
  mesh.rotation.set(0,-q.a,0,'YXZ')
  if(s&&o!==desk){
   mesh.rotation.x=-s*Math.atan2(height(offset(q,0,.22))-height(offset(q,0,-.22)),.44)
   mesh.rotation.z=s*Math.atan2(height(offset(q,.26,0))-height(offset(q,-.26,0)),.52)
   mesh.position.y+=s*.002
  }
 }
 function props(dt,walking){
  const day=solar.uDay.value,wind=clamp(.09+(lakeWx.wind?.[1]??2)/8,.09,1)
  tent.update(t,[2.51,h,2.50,2.52],[.89,tau,.87,.87],wind)
  adjuster.position.copy(tent.lines.belay).add(V(0,.119,0));adjuster.rotation.y=atan2(1.25,1.5)
  seatLight.intensity=lerp(.64,.026,day);glow.intensity=lerp(1.43,.075,day);fill.intensity=lerp(.69,.08,day);edge.intensity=lerp(.65,.22,day);halo.material.opacity=(1-day)*.55+.04
  // Warm bounce on working hands and faces under the canopy after dark.
  const near=p.x*p.x+p.z*p.z<35
  const side=offset(p,.95,-.64)
  keyLight.color.setHex(0xffdbb6);keyLight.position.set(side.x,height(p)+1.82,side.z)
  keyLight.intensity=lerp(keyLight.intensity,(1-day)*(near?((job||grip)?.97:.37):.08),1-Math.exp(-dt*5))
  sound.update(t,wind,lakeWx.uniform.value.y,stream.visible?1:0)
  placeActor(hero,p);placeActor(guest,n)
  const j=job,f=j?.age||0,reach=j?.reach||0,curl=j?.curl||0
  let left=null,right=null,bend=0,nod=0,otherHand=null,guestBend=0
  target.visible=!!grip
  for(const o of goods)matchChair(o,o===grip?carrying:o,o===grip?arm*((grip===desk?.223:.217)+.006*sin(t*8)*move):0)
  const low=sitting?0:(1-ease(dist(p,mast),.83,2.74))*(1-ease(h,1.32,2.09))
  const duck=.30*low
  bend=duck
  if(grip){
   const box=grip===desk,hook=s=>contact(hero,grip.mesh,box?V(.23*s,.64,.43):V(.165*s,.855,.385),pitchX(-.26),'HANDLE',reach,curl)
   left=hook(-1);right=hook(1)
   bend=(box?.67:.39)*reach-arm*(box?.27:.29)
   nod=.165*reach-.11*arm
   marker.color.set(refuse?0xff7851:grip===amber&&cos(direction)>.765?0x95ffcb:0xffd579)
   target.position.copy(here(carrying,.072));target.rotation.y=-direction;target.scale.x=box?1.53:1
  }else if(task==='pole'){
   const k=clamp((h-1.30)/1.26,0,1)
   bend=lerp(duck,.30-.101*k,reach)
   left=contact(hero,hub,here(mast,.792),quat(p.a).multiply(twistZ(PI/2)).multiply(pitchX(-.33)),'BASE',reach,curl)
   right=contact(hero,hub,here(mast,.989+.425*k),quat(p.a).multiply(vHold).multiply(pitchX(-.42)),'POLE',reach,curl)
   nod=lerp(.24,-.15,k)*reach
  }else if(task==='rope'){
   bend=reach*clamp((1.4-(adjuster.position.y-height(p)))*.93,.53,.96)
   const a=adjuster.rotation.y+p.a
   right=contact(hero,adjuster,V(),quat(Math.cos(a)<0?PI:0).multiply(pitchX(-.58)),'HANDLE',reach,curl)
   nod=.024*reach
  }else if(task==='pour'){
   bend=reach*(.577-.048*work);nod=reach*.14
   left=contact(hero,desk.mesh,V(-.23,.64,.43),pitchX(-.62),'HANDLE',reach,curl)
   right=contact(hero,pot,pot.userData.grip,pitchX(-.29+1.02*work),'HANDLE',reach,curl)
  
  }
  const giving=entering==='give',taking=entering==='take'||entering==='return'
  const drinkEase=sip>0&&sip<1.38?ease(sip,0,.55)*(1-ease(sip,.83,1.38)):0
  const sipG=served&&!giving&&levels[0]-drank[0]>.02?Math.pow(Math.max(0,sin((t-guestFirstSip)*.43)),10):0
  if(priorSip>.68&&sipG<=.68)drink(0)
  priorSip=sipG
  // Cups live in the camp frame throughout the exchange. There is no reparenting
  // or free-flight segment between the two separate, opposed handles.
  for(let i=0;i<2;i++){
   const c=cups[i],localCup=teaAt[i]
   const travel=taking&&i===(entering==='return'?handCup:served?1:0)
   const actorCup=handCup===i,isGuest=i===0&&served
   const holdGuest=i===0&&giving
   if(!travel&&!isGuest&&!actorCup&&!holdGuest){
    if(c.parent!==desk.mesh)desk.mesh.add(c)
    c.position.copy(localCup);c.quaternion.identity();continue
   }
   if(c.parent!==hub)hub.add(c)
   const heldBy=(a,st,s,guestSide)=>{
    const who=guestSide?guest:hero
    const seatCurve=guestSide?guestPhase:heroPhase
    const clearing=seatCurve!=null?sin(PI*seatCurve):0
    const point=here(offset(a,guestSide?.108:.092,-.344-.096*clearing),1.033-.278*st+.036*clearing)
    const rot=quat(a.a).multiply(pitchX(s*.33))
    if(s>.0001){
     // The near lip of the cup meets the mouth, with a short arc around the scarf.
     const lip=hub.worldToLocal(who.head.localToWorld(V(0,.021,-.13)))
     const top=V(0,.079,.046).applyQuaternion(rot)
     point.lerp(lip.sub(top),s)
     point.addScaledVector(V(0,0,-1).applyQuaternion(quat(a.a)),sin(s*PI)*.038)
    }
    if(guestSide)rot.multiply(quat(PI))
    return {point,rot}
   }
   const own=heldBy(p,sit,drinkEase,false),other=heldBy(n,npcSit,sipG,true)
   const hook=(who,s,k=1,l=1)=>contact(who,c,V(s*.092,.0585,0),quat(s<0?PI:0).multiply(vHold).multiply(pitchX(-.21-.89*(who===hero?drinkEase:sipG))),'CUP',k,l)
   if(holdGuest){
    const center=here(offset(n,0,-.43),.892)
    const one=ease(f,.07,.72),two=ease(f,1.32,1.91)
    c.position.copy(own.point).lerp(center,one).lerp(other.point,two)
    c.quaternion.copy(own.rot).slerp(quat(n.a+PI),one).slerp(other.rot,two)
    right=hook(hero,1,1-ease(f,1.25,1.74),1-ease(f,1.07,1.25))
    otherHand=hook(guest,-1,ease(f,.29,.74),ease(f,.75,.99))
    bend=.34*one*(1-ease(f,1.21,1.87));nod=.14*one*(1-two)
    guestBend=.19*one*(1-two)
   }else if(travel){
    const k=entering==='return'?1.31-f:f,reachCup=ease(k,0,.375),closed=ease(k,.38,.56),lift=ease(k,.56,1.28)
    const foot=hub.worldToLocal(desk.mesh.localToWorld(localCup.clone()))
    c.position.copy(foot).lerp(own.point,lift)
    c.position.y+=.074*sin(PI*lift)
    c.quaternion.copy(quat(desk.a)).slerp(own.rot,lift)
    bend=reachCup*.607*(1-lift);nod=.11*reachCup*(1-lift)
    right=hook(hero,1,reachCup,closed)
   }else if(isGuest){
    c.position.copy(other.point);c.quaternion.copy(other.rot)
    otherHand=hook(guest,-1)
   }else{
    c.position.copy(own.point);c.quaternion.copy(own.rot)
    right=hook(hero,1)
   }
  }
  const look=clamp(-delta(face(n,p)-n.a),-.65,.65)*(entering||dist(p,n)<2.8?.93:.38)
  const travelP=dist(p,prevP),travelN=dist(n,prevN)
  prevP={...p};prevN={...n}
  guest.update(dt,{time:t,view:closeup===2?{angle:orbit,tilt}:null,frame:n,chair:npcGoal==='chair'?amber:null,mark:markFor(amber,n,guestPhase,npcGoal==='chair'),seatPhase:guestPhase,seatY:seatedOffset(amber,n,guestPhase),sipping:sipG,speed:walking?.77:0,distance:travelN,ground:sampleFloor(n),sit:npcSit,look:look*(1-sipG),right:otherHand,bend:guestBend,nod:.08*sipG})
  const baseMark=markFor(green,p,heroPhase,settle?.mode==='approach')
  const readyFoot=grip&&dist(p,at(carrying,0,gripDistance(grip)))<.07
  const mark=baseMark||(readyFoot?{...p,width:.31,split:.104,exact:true}:null)
  hero.update(dt,{time:t,view:closeup===1?{angle:orbit,tilt}:null,frame:p,mark,chair:settle?.mode==='approach'?green:null,clearance:grip&&!j?.ready?1-ease(dist(p,j.q),.05,.63):0,desk:task==='pour'||taking,seatPhase:heroPhase,seatY:seatedOffset(green,p,heroPhase),lift:grip&&grip!==desk&&j?.ready?j.curve:null,sipping:drinkEase,speed:Math.max(move,Math.min(1,travelP/(1.72*dt))),distance:travelP,ground:sampleFloor(p),sit,bend,low:low+.082*(1-low)*(task==='pole'?reach:0),nod:nod+.075*drinkEase,left,right,look:sitting?.21*sin(t*.53)*(1-drinkEase):job?0:clamp(-delta(yaw-p.a),-.46,.46)})

  for(let i=0;i<vapor.length;i++){
   const s=vapor[i],j=i%3,a=(t*.65+i*.321)%1,scale=.039+.099*a
   s.visible=j===0||levels[j-1]-drank[j-1]>.1
   s.material.opacity=.18*sin(PI*a)
   s.position.set((j?0:-.162)+.018*sin(a*6+i)+wind*a*.074,(j?.071:.15)+a*.22,.014*cos(t+i))
   s.scale.set(scale,scale*1.64,1)
  }
  groundShade()
  ;[...goods,p,n].forEach((o,i)=>{
   let s=footprints[i],a=o===grip?carrying:o
   s.position.copy(here(a,.011));s.rotation.x=-PI*.5+atan2(g(a.x,a.z+.1)-g(a.x,a.z-.1),.2)
   s.material.opacity=i>=3?.41:o===grip?.62-.31*arm:.65;s.rotation.y=0;s.scale.set(i===2?1.68:1.06,i===2?1.21:.85,1)
  })
  if(sip>.51&&sip-dt<=.51)drink(1)
  sip=Math.max(0,sip-dt)
  if(shotAt&&t>=shotAt){
   shotAt=0;sound.cue('close');say('今天的湖面，像多了一片天。',5,true)
  }
 }
 const eye=V(),aim=V(),cloth=tent.root.children.find(a=>a.userData.cloth),occ=new T.Raycaster()
 if(cloth){cloth.material.transparent=true;cloth.material.depthWrite=false}
 function camera(dt){
  const narrow=cam.aspect<.72
  let q=offset(p,grip?.43:sitting?.72:narrow?.79:.65,0,yaw),distCam=lerp(zoom,zoom*.85,sit)*(narrow?1.22:1)
  let goal=here(q,1.04-.18*sit),pos=goal.clone().add(V(-sin(yaw)*cos(pitch),sin(pitch),cos(yaw)*cos(pitch)).multiplyScalar(distCam))
  if(grip&&job?.ready){pos=here(offset(p,cam.aspect<.85?1.54:1.98,.18,p.a),1.59);goal=here(offset(p,0,-.42,p.a),.92)}
  let k=dt*13,lens=cam.aspect<.72?72:cam.aspect<.95?66:53
  if(closeup){
   const actor=closeup===1?hero:guest
   const mask=actor.faceModel
   const anchor=hub.worldToLocal(mask.localToWorld(V(0,.018,-.008)))
   const front=hub.worldToLocal(mask.localToWorld(V(0,.018,-1))).sub(anchor)
   const a=atan2(front.x,-front.z)+orbit
   const pull=smoothstep(range,1.4,3.74)
   const dist=(narrow?1.23:1.05)*range*(1-pull*(narrow?.445:.366))
   lens=2*Math.atan((narrow?.747:(.612+pull*.022))*range*.5/dist)*180/PI
   const focusY=lerp(.105+.251*(range-1),anchor.y-actor.root.position.y-(closeup===1?.832:.77),pull)
   goal=anchor.add(V(0,-focusY,0))
   // A soft catch from the open side of the tarp in inspection mode.
   keyLight.position.copy(goal).add(V(Math.sin(a+.76)*.94,focusY+.41,-Math.cos(a+.76)*.94))
   keyLight.color.setHex(0xfff3e1);keyLight.intensity=.86
   pos=goal.clone().add(V(sin(a)*cos(tilt),sin(tilt),-cos(a)*cos(tilt)).multiplyScalar(dist))
   k=dt*17
  }else if((settle?.mode==='lower'||settle?.mode==='rise'||(sitting&&sip>.001))){
   const a=green.a,side=offset(green,-1.94,-1.66,a);pos=here(side,1.18);goal=here(offset(green,0,-.19,a),.80);k=dt*5.1;lens=narrow?65:46
  }else if((task==='pour'||entering==='take'||entering==='return')&&job?.ready){
   const u=local(desk,p);let q=offset(desk,u.x<-.65?.49:-.34,u.z<0?1.03:-1.02)
   pos=here(q,1.52);goal=here(offset(desk,.025,.067),.86);k=dt*10;lens=narrow?62:44
  }else if((task==='pole'||task==='rope')&&job?.ready){
   let pole=task==='pole',o=pole?mast:peg
   goal=pole?here(o,1.08):adjuster.position.clone()
   pos=pole?here(offset(o,1.78,.79),1.39):goal.clone().add(V(.94,.69,.86));k=dt*10;lens=narrow?65:46
  }else if(entering==='give'&&job?.ready){
   const a={x:(p.x+n.x)/2,z:(p.z+n.z)/2,a:face(p,n)}
   goal=here(a,.995);pos=here(offset(a,1.31,-.16),1.255);k=dt*9;lens=narrow?67:48
  }else{
   if(!sitting&&!grip&&routeP.length){goal.y-=.02}
   // Pull in before the camera crosses walls or a trunk behind the avatar.
   const span=pos.distanceTo(goal)
   for(let i=.44;i<span;i+=.19){
    const v=goal.clone().lerp(pos,i/span)
    if(boundary(v)==='请绕行'){pos.lerpVectors(goal,pos,Math.max(.68,i-.20)/span);break}
   }
   pos.y=Math.max(pos.y,g(pos.x,pos.z)+.40)
  }
  if(narrow&&(task||entering||settle||sitting&&sip>0)){pos.lerpVectors(goal,pos,1.31)}
  if(sitting||settle)k=Math.min(dt*4.6,k)
  if(!camReady||cut){eye.copy(pos);aim.copy(goal);camReady=true;if(cut)cam.fov=lens;cut=false}
  eye.lerp(pos,1-Math.exp(-k));aim.lerp(goal,1-Math.exp(-k))
  cam.position.copy(world(eye.clone()));cam.lookAt(world(aim.clone()))
  cam.fov=approach(cam.fov,lens,dt*8);cam.updateProjectionMatrix();cam.updateMatrixWorld()
  if(cloth){
   cloth.updateWorldMatrix(true,false)
   const ray=world(aim.clone()).sub(cam.position)
   occ.far=ray.length();occ.set(cam.position,ray.normalize())
   const overlap=occ.intersectObject(cloth,false).length>0
   cloth.material.opacity=approach(cloth.material.opacity,overlap?.052:1,dt*21)
  }
  Object.assign(user,{x:46-p.z,n:25-p.x,yaw:90+yaw*180/PI,pitch:-pitch,vel:move})
 }
 function meter(a,min,max,text){
  $('meter').hidden=false;$('zone').style.left=min*100+'%';$('zone').style.width=(max-min)*100+'%'
  $('level').style.left=clamp(a*100,0,100)+'%';$('meter').lastElementChild.textContent=text
 }
 function ui(){
  document.querySelector('main').classList.toggle('still',still)
  document.querySelector('main').classList.toggle('quiet',done&&sitting&&t>Math.max(speakUntil,lastInput+6))
  $('portrait').disabled=!closeup&&busy()
  guide=objective()
  if(hover&&!nearO(hover)&&!routeP.length)hover=null
  focus=find()
  cta=next()
  $('meter').hidden=true
  $('twist').hidden=!grip
  if(settle)tip=settle.mode==='approach'?'转到椅前':settle.mode==='lower'?'慢慢坐下':'扶稳起身'
  else if(job&&!job.ready)tip='正在调整站位'
  else if(job?.stop)tip=task==='pour'?'轻放茶壶':grip?'稳稳落地':'松手'
  else if(grip){
   const ang=Math.round(abs(delta(direction))*180/PI)
   tip=refuse|| (grip===desk?'挪到合适的位置，避开椅子和支杆':ang<=40?'朝向湖面 · 可以落地':'离正对湖面还差 '+ang+'°')
   tip+=(mobile||innerWidth<=720?'':'　Q / R 转向')
  }else if(task){
   tip='金色区间松手'
   if(task==='pole')meter((h-1.3)/1.35,.8/1.35,1.21/1.35,'支杆高度　'+h.toFixed(2)+' 米')
   if(task==='rope')meter(tau,.65,.91,'风绳张力　'+Math.round(tau*100)+'%')
   if(task==='pour')meter(levels[pourIndex],.6,.83,(pourIndex?'自己的杯子':'阿禾的杯子')+'　'+Math.round(levels[pourIndex]*100)+'%')
  }else if(entering)tip=''
  else if(sitting)tip=done?'拖动看风景　·　拍照留下这一刻':cos(green.a)>.73?'这里能看见湖面。':'从这里望过去，湖在侧面。'
  else if(routeP.length)tip='走近中　·　移动可中断'
  else if(cta[0]?.startsWith('按住'))tip='松手停在金色区间'
  else if(handCup!==-1)tip='手里端着热茶'
  else if(focus===amber&&!aligned())tip='按住椅子左右拖动，松手放下'
  else tip=''
  const title='0'+guide.idx+'　/　'+guide.label
  if($('chapter').textContent!==title)$('chapter').textContent=title
  if($('aim').textContent!==guide.aim)$('aim').textContent=guide.aim
  if($('tip').textContent!==tip)$('tip').textContent=tip
  for(let i=0;i<3;i++){
   const b=$(['main','extra','back'][i])
   b.hidden=!cta[i]
   if(b.dataset.action!==(cta[i]||'')){b.dataset.action=cta[i]||'';b.innerHTML='<kbd>'+['E','F','Esc'][i]+'</kbd>'+(cta[i]||'')}
  }
  $('caption').style.opacity=t<speakUntil?1:0
  const m=$('mark'),o=guide.obj
  m.hidden=!o||!!grip||!!task||!!entering||sitting
  if(!m.hidden){
   const v=absolute(o,guide.y).project(cam),w=innerWidth,b=innerHeight
   const outside=v.z>1||v.z< -1
   const x=outside?(delta(face(p,o)-yaw)>0?w-48:48):(1+v.x)*w*.5
   const y=outside?b*.51:(1-v.y)*b*.5
   m.style.left=clamp(x,50,w-50)+'px';m.style.top=clamp(y,95,b*.72)+'px'
   m.lastElementChild.textContent=(o===n?'阿禾':o===mast?'短杆':o===peg?'地钉':o.name)+'  '+dist(o,p).toFixed(1)+' m'
  }
 }
 function step(dt){
  if($('journal').open)dt=0
  if(dt>0){
   // Preserve short transfer and contact phases on low-frame-rate phones.
   const steps=Math.max(1,Math.ceil(dt*36)),h=dt/steps
   for(let i=0;i<steps;i++){
    t+=h;movePlayer(h)
    const w=companion(h)
    workOnTea(h);props(h,w)
   }
   camera(dt);ui()
  }
  return move>.04||settle||!hero.gait.still||!guest.gait.still||task||npcPath.length||grip||arm>.1
 }
 function after(){
  if(!shutter)return
  shutter=false;const link=document.createElement('a')
  link.download='桂林天鹅湖 · '+$('dayclock').textContent.replace(':','点')+'分.png'
  link.href=canvas.toDataURL('image/png');link.click()
  $('flash').animate([{opacity:.9},{opacity:0}],{duration:420})
  sound.cue('tea')
 }
 if(!stored)say('能帮我把这把椅子转向湖面吗？',4.2,true)
 
 if(location.hash==='#cast')portraitView(1)
 // QA_ACCESS
 return {step,after}
}
