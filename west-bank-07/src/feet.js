// Each boot owns a support point in camp metres. Turning the actor never
// rotates a planted footprint. Only a swing phase can replace the support.
import * as T from 'three'
const {sin,cos,hypot,abs,atan2,sqrt,acos,PI}=Math
const {smoothstep:ease,lerp,clamp}=T.MathUtils
const V=(...a)=>new T.Vector3(...a),Q=()=>new T.Quaternion()
const up=V(0,1,0),right=V(1,0,0),v=V(),inv=Q(),rot=Q()
const side=V(),thighUp=V(),back=V(),basis=new T.Matrix4()
const angle=a=>atan2(sin(a),cos(a))
const gap=(a,b)=>hypot(a.x-b.x,a.z-b.z)
const mix=(a,b,u)=>({x:lerp(a.x,b.x,u),z:lerp(a.z,b.z,u),a:a.a+angle(b.a-a.a)*u})
const relative=(p,x,z)=>({x:p.x+x*cos(p.a)-z*sin(p.a),z:p.z+x*sin(p.a)+z*cos(p.a),a:p.a})
function offsetFoot(p,s,w,f){
 const t=relative(p,s*w,-s*f)
 t.a+=s*.123
 return t
}
const error=(a,b)=>gap(a,b)+.112*abs(angle(a.a-b.a))
const curve=u=>u*u*u*(10+u*(6*u-15))
export function feetState(){return {prior:null,swing:null,next:1,weight:0,drive:0,arc:0,speed:0,twist:0,lead:0,still:false,vertical:0}}
export function stride(state,limbs,dt,o,scale){
 const st=state,frame=o.frame||{x:0,z:0,a:0}
 const q=o.mark||frame
 const w=(o.mark?.width??.235)*.5*scale,f=(o.mark?.split??.042)*.5*scale
 const targets=limbs.map(l=>offsetFoot(q,l.s,w,f))
 if(!st.prior||gap(st.prior,q)>1.5||!o.frame){
  st.prior={...q};st.swing=null;st.roll=null;st.dwell=0;st.travel=0
  limbs.forEach((l,i)=>{
   l.plant=targets[i];l.planted=true;l.arc=0;l.pitch=0
   l.goal=V();l.sole=Q()
   const points=new Map()
   // Use the actual heel, lug and rand contour including the rounded toe.
   l.foot.traverse(obj=>{
    if(!obj.isMesh)return
    const attr=obj.geometry.attributes.position
    for(let j=0;j<attr.count;j++){
     const p=V().fromBufferAttribute(attr,j)
     if(p.y<-.101)points.set(p.toArray().join(','),p)
    }
   })
   l.tread=l.contactSole||Array.from(points.values())
  })
  st.still=true
  if(!o.frame)st.prior=null
  return st
 }
 const h=Math.max(.0001,dt),vx=(q.x-st.prior.x)/h,vz=(q.z-st.prior.z)/h
 const vel=hypot(vx,vz),omega=clamp(angle(q.a-st.prior.a)/h,-5.6,5.6)
 const turning=abs(omega),pace=vel/scale
 const active=vel>.042||turning>.16
 const blend=1-Math.exp(-dt*15),track=1-Math.exp(-dt*21)
 st.speed=lerp(st.speed,Math.min(1,pace/1.48),blend)
 st.twist=lerp(st.twist,omega,blend)
 st.prior={...q}
 // Average human walking takes one step per ~0.50 s, including a shared
 // support interval. Use the short-footwork solver for pivots and corrections.
 const forward=(vx*sin(q.a)-vz*cos(q.a))/Math.max(.001,vel)
 const linear=pace>.50&&turning<1.05&&forward>.945
 const load=(o.lift!=null||w>.145*scale)
 st.travel=linear?(st.travel||0)+h:0
 const cruise=linear&&st.travel>.32
 const cycle=clamp(.500+(1.30-pace)*.115,.27,.56)
 const period=Math.min(cycle,lerp(.65,.725,ease(pace,1.50,2.55))/Math.max(.5,pace))
 const sharing=lerp(.20,.095,ease(pace,1.42,2.45))
 const stroke=period*(1-sharing)
 if(!cruise)st.dwell=0
 if(st.roll){
  const r=st.roll
  r.elapsed+=dt
  const u=ease(r.elapsed/r.duration,0,1)
  r.front.pitch=.14*(1-u)
  r.rear.pitch=-.222*u
  if(u>=1||!cruise)st.roll=null
 }
 if(!cruise)for(const f of limbs)if(f.planted)f.pitch=lerp(f.pitch,0,blend)
 if(!st.swing&&st.dwell>0)st.dwell=Math.max(0,st.dwell-h)
 if(!st.swing&&!(st.dwell>1e-7)){
  const d=limbs.map((l,i)=>error(l.plant,targets[i]))
  let i=st.next
  if(!cruise&&(d[1-i]>d[i]+.109||(!active&&d[i]<d[1-i])))i=1-i
  if(forward<-.25&&pace>.25){
   const a=limbs[i].plant,b=limbs[1-i].plant
   if((a.x-b.x)*vx+(a.z-b.z)*vz>.085*vel)i=1-i
  }
  if(active||d[i]>(o.mark?.exact?.004:.034)){
   const l=limbs[i]
   const correction=active?clamp(.55/(pace+.22),.154,st.speed<.28?.174:.35):clamp(.15+d[i]*.40,.155,.29)
   // Sidestep around the carried chair with quicker, smaller placements.
   const sideStep=load&&turning>.48&&abs(forward)<.65&&pace>.28
   const duration=cruise?stroke:Math.min(correction,sideStep?.226:.78/Math.max(1,turning))
   st.swing={i,origin:l.plant,end:null,elapsed:0,duration,lift:0,long:cruise,entry:l.pitch}
   st.next=1-i
  }
 }
 const s=st.swing
 let weight=0,drive=st.dwell>0?st.drive:0,up=0
 if(s){
  const l=limbs[s.i],support=limbs[1-s.i]
  if(!s.long&&active)s.duration=Math.max(s.duration-.25*dt,Math.min(s.duration,Math.max(s.elapsed+dt,.50/(pace+.23)),.83/Math.max(1,turning)))
  // A carried object can reverse direction before the projected long step
  // lands. Replant from the current lifted position, easing into a shorter
  // catch step instead of dragging the leg across the old forward target.
  if(s.long&&forward<-.25&&pace>.25){
   s.long=false;s.origin=l.plant;s.entry=l.pitch;s.catchHeight=l.arc
   s.elapsed=0;s.end=null
   const aim={x:q.x+vx*.17,z:q.z+vz*.17}
   s.duration=clamp(.056+.30*gap(l.plant,aim),.105,.257)
  }
  const before=s.elapsed
  s.elapsed+=dt
  const stepRange=gap(support.plant,targets[1-s.i])
  const supportDistance=gap(support.plant,q)/scale
  if(s.catchHeight==null&&!s.long&&stepRange>.15&&s.elapsed>dt*1.5)s.elapsed=Math.max(s.elapsed,s.duration*ease(stepRange,.08,.273))
  if(s.long&&s.elapsed>dt*1.5&&supportDistance>.391)s.elapsed=Math.max(s.elapsed,s.duration*ease(supportDistance,.295,.445))
  s.elapsed=Math.min(s.elapsed,before+dt*(s.long?1.12:1.32))
  const t=Math.min(1,s.elapsed/s.duration)
  const remaining=Math.max(0,s.duration-s.elapsed)
  // At heel strike the lead is half of one stance interval. The body
  // crosses this distance again during the same foot's trailing stance.
  const lead=s.catchHeight!=null?remaining+.05:s.long?remaining+period*(1+sharing)*.5:Math.min(remaining+s.duration*.44,.69/Math.max(.1,vel))
  const da=clamp(omega*lead,-.79,.79)
  const ahead={x:q.x+vx*lead,z:q.z+vz*lead,a:q.a+da}
  const width=s.long?(load?.092:.070)*scale:active?Math.max(.089*scale,w-.025*scale):w
  let end=offsetFoot(ahead,l.s,width,active?0:f)
  if(!active)end=targets[s.i]
  const r=angle(end.a-support.plant.a)*.5+support.plant.a
  const across=((end.x-support.plant.x)*cos(r)+(end.z-support.plant.z)*sin(r))*l.s
  const length=Math.abs((end.z-support.plant.z)*cos(r)-(end.x-support.plant.x)*sin(r))
  const room=(.158*scale-across)*(1-ease(length,.115,.32))
  if(room>0){end.x+=l.s*room*cos(r);end.z+=l.s*room*sin(r)}
  // Arrest a backward step in front of the chair before the heel reaches
  // the low crossbar. Do this on the planned landing, never on a planted sole.
  if(o.chair&&gap(o.chair,q)<.87){
   const seat=o.chair,cs=cos(seat.a),sn=sin(seat.a)
   const forwardZ=(q.z-seat.z)*cs-(q.x-seat.x)*sn
   const endZ=(end.z-seat.z)*cs-(end.x-seat.x)*sn
   const sideX=(end.x-seat.x)*cs+(end.z-seat.z)*sn
   if(forwardZ<-.361&&abs(sideX)<.39&&endZ>-.401){
    end.x+=sn*(endZ+.401);end.z-=cs*(endZ+.401)
   }
  }
  const was=s.end
  if(!s.end)s.end=end
  else s.end=mix(s.end,end,(1-Math.exp(-dt*37))*(1-ease(t,.72,.985)))
  if(!s.long){
   const maxRange=gap(s.end,targets[s.i])
   if(maxRange>.285)s.end=mix(s.end,targets[s.i],1-.285/maxRange)
  }else{
   const range=gap(s.end,q),limit=scale*(.415+remaining*Math.min(2.8,pace))
   if(range>limit)s.end=mix(s.end,targets[s.i],1-limit/range)
  }
  if(was){
   const delta=gap(was,s.end)
   const limit=dt*(2.7+1.8*(1-t))*(1-ease(t,.83,1))
   if(delta>limit)s.end=mix(was,s.end,limit/delta)
  }
  const dist=gap(s.origin,s.end)
  const k=s.long?t*t*(3-2*t):curve(t),arc=sin(PI*t)**2
  s.lift=lerp(s.lift,s.long?clamp(.020+.029*dist,.032,.075):clamp(.024+.065*dist,.029,.126),t<.2?1:blend)
  const prev=l.plant
  l.plant=mix(s.origin,s.end,k)
  const pathSide=l.s*arc*(.012+.064*ease(turning,1,4))
  l.plant.x+=pathSide*cos(q.a);l.plant.z+=pathSide*sin(q.a)
  const along=(s.end.x-s.origin.x)*sin(q.a)-(s.end.z-s.origin.z)*cos(q.a)
  l.arc=s.lift*arc
  l.pitch=(-.24*sin(2*PI*t)+.053*arc)*clamp(along/.84,-.45,1)
  if(s.long)l.pitch=lerp(s.entry,-.23,ease(t,0,.14))*(1-ease(t,.19,.49))+.14*ease(t,.47,.78)
  if(s.catchHeight!=null)l.arc+=s.catchHeight*(1-ease(t,0,.88))
  if(s.long&&!cruise)l.pitch=lerp(l.pitch,0,ease(t,.77,1))
  if(!s.long)l.pitch+=s.entry*(1-ease(t,0,.46))
  l.planted=false
  weight=support.s*arc
  drive=l.s*(2*k-1)*clamp(along/.88,-1,1)
  up=arc*(s.long?.45:1)
  const remainingDistance=gap(prev,s.end)
  const brake=s.long||pace>1.66||load?Infinity:sqrt(72*remainingDistance)
  const speedCap=dt*Math.min(brake,Math.max(4.91,pace*2.5))
  const delta=gap(prev,l.plant)
  if(delta>speedCap){
   l.plant=mix(prev,l.plant,speedCap/delta)
   l.arc=Math.max(l.arc,.022*ease(gap(l.plant,s.end),0,.18))
  }else if(t>=1){
   l.plant=s.end;l.arc=0;l.pitch=0;l.planted=true;st.swing=null
   if(s.long&&cruise){
    const trailing=((q.x-support.plant.x)*sin(q.a)-(q.z-support.plant.z)*cos(q.a))/scale
    st.dwell=Math.max(0,Math.min(period+dt-s.elapsed,(.411-trailing)/Math.max(.5,pace)))
    l.pitch=.14
    st.roll={front:l,rear:support,duration:Math.max(dt,st.dwell-dt),elapsed:0}
   }
  }
 }
 st.still=!st.swing&&limbs.every((l,i)=>error(l.plant,targets[i])<(o.mark?.exact?.0041:.036))
 st.weight=lerp(st.weight,weight,track)
 st.drive=lerp(st.drive,drive,blend)
 st.vertical=lerp(st.vertical,up,track)
 return st
}
function align(l,base,ground,scale){
 const a=l.plant,pitch=l.pitch
 const c=cos(base.a),s=sin(base.a),x=((a.x-base.x)*c+(a.z-base.z)*s)/scale,z=((a.z-base.z)*c-(a.x-base.x)*s)/scale
 const yaw=angle(base.a-a.a),ca=cos(yaw),sa=sin(yaw)
 const sample=(u,v)=>ground?ground((x+u*ca+v*sa)*scale,(z-u*sa+v*ca)*scale)/scale:0
 const a0=sample(-.051,-.172),b=sample(.051,-.172),d=sample(-.051,.07),e=sample(.051,.07)
 const dx=clamp((b-a0+e-d)/.204,-.46,.46),dz=clamp((d+e-a0-b)/.484,-.46,.46)
 const n=v.set(-ca*dx-sa*dz,1,sa*dx-ca*dz).normalize()
 const surface=l.sole.setFromUnitVectors(up,n).multiply(rot.setFromAxisAngle(up,yaw))
 const edge=pitch>0?.070:-.172
 // Roll round the edge in contact, keeping the sole clear through toe-off.
 l.goal.set(0,.112*cos(pitch)+edge*sin(pitch),edge*(1-cos(pitch))+.112*sin(pitch)).applyQuaternion(surface)
 l.goal.x+=x;l.goal.z+=z
 surface.multiply(rot.setFromAxisAngle(right,pitch))
 let y=-1e3
 for(const pt of l.tread){
  v.copy(pt).applyQuaternion(surface)
  const h=ground?ground((l.goal.x+v.x)*scale,(l.goal.z+v.z)*scale)/scale:0
  y=Math.max(y,h-v.y)
 }
 l.goal.y=y+.00022+l.arc
}
export function solveLegs(limbs,hips,dt,o,phase,sit,walk,bend,scale){
 const frame=o.frame||{x:0,z:0,a:0}
 // Move the pelvis down when either leg would run out of reach. The
 // supporting heel stays at the same spot, even on downhill turning steps.
 let limit=2
 for(const l of limbs){
  align(l,frame,o.ground,scale)
  const hipX=hips.position.x+l.thigh.position.x,hipZ=hips.position.z
  const horizontal=(l.goal.x-hipX)**2+(l.goal.z-hipZ)**2
  limit=Math.min(limit,l.goal.y+sqrt(Math.max(.02,.837**2-horizontal)))
 }
 const diff=hips.position.y-limit
 const sink=Math.max(0,diff,(limbs[0].sink||0)-dt*.59)
 limbs[0].sink=sink
 hips.position.y-=sink
 for(const l of limbs){
  const ankle=v.copy(l.goal).sub(hips.position).sub(l.thigh.position)
  const dist=Math.max(.01,ankle.length()),a=.431,b=.4065,d=Math.min(a+b-.000002,dist)
  const along=clamp((a*a-b*b+d*d)/(2*d),-a,a),out=sqrt(Math.max(0,a*a-along*along))
  ankle.normalize()
  const pole=lerp(.105+.31*bend,.14,sit)
  back.set(-l.s*pole,0,1)
  side.crossVectors(back,ankle).normalize();back.crossVectors(ankle,side)
  thighUp.copy(ankle).multiplyScalar(-along).addScaledVector(back,out).normalize()
  back.crossVectors(side,thighUp)
  l.thigh.quaternion.setFromRotationMatrix(basis.makeBasis(side,thighUp,back))
  l.shin.rotation.set(-acos(clamp((d*d-a*a-b*b)/(2*a*b),-1,1)),0,0)
  inv.copy(l.thigh.quaternion).multiply(l.shin.quaternion).invert()
  l.foot.quaternion.copy(inv).multiply(l.sole)
 }
}
