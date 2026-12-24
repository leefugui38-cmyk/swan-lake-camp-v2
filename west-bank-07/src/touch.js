import * as T from 'three'
import raw from './grips.js'
const V=(...a)=>new T.Vector3(...a)
const decode=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0))
const source=Object.fromEntries(Object.entries(raw.pose).map(([k,v])=>[k,new Float32Array(new Int16Array(decode(v).buffer)).map(x=>x*.00001)]))
const radii={OPEN:0,HANDLE:.012,POLE:.021,CUP:.006,LOCK:.016,BASE:.025}
export function makeHand(parent,s,skin){
 const g=new T.BufferGeometry(),colors=decode(raw.color)
 const pos=new T.BufferAttribute(source.OPEN.slice(),3).setUsage(T.DynamicDrawUsage)
 g.setAttribute('position',pos);g.setIndex(new T.BufferAttribute(new Uint16Array(decode(raw.idx).buffer),1))
 const color=[]
 for(const v of colors){const f=v/150;color.push(f,f*f,f*f*1.02)}
 g.setAttribute('color',new T.Float32BufferAttribute(color,3))
 const m=skin.clone();m.vertexColors=true;m.roughness=.62
 const mesh=new T.Mesh(g,m);mesh.name=s<0?'Left • hand':'Right • hand'
 mesh.castShadow=mesh.receiveShadow=true;parent.add(mesh)
 // Reorient only the wrist rings, leaving the 5 contact surfaces locked to the grip.
 const rings=[],src=source.OPEN
 for(let i=0;i<src.length;i+=3)if(src[i+2]>.055)rings.push(i)
 const rawWrist=new Float32Array(src.length)
 mesh.userData.cuff=(axis,y0)=>{
  axis.x*=s
  const bend=new T.Quaternion().setFromUnitVectors(V(0,0,1),axis)
  const tmp=new T.Quaternion(),point=V(),pivot=V(0,y0,.080)
  for(const i of rings){
   point.fromArray(rawWrist,i)
   const w=T.MathUtils.smoothstep(point.z,.056,.091)
   point.sub(pivot)
   point.z+=.021*w*w;point.y*=1+.18*w
   point.applyQuaternion(tmp.identity().slerp(bend,w)).add(pivot).toArray(pos.array,i)
  }
  pos.needsUpdate=true
 }
 let last='',before=-1,prior=-1
 mesh.userData.pose=(kind,k,pre)=>{
  if(kind===last&&prior===pre&&Math.abs(k-before)<.00001)return
  last=kind;before=k;prior=pre
  const a=source.OPEN,b=source[kind],c=source[kind+'_START'],l=pos.array,r=radii[kind]+.00007+Math.sin(Math.PI*k)*.0035
  for(let j=0;j<a.length;j+=3){
   const w0=(1-pre)*(1-k),w1=pre*(1-k)
   l[j]=a[j]*w0+c[j]*w1+b[j]*k
   let y=a[j+1]*w0+c[j+1]*w1+b[j+1]*k,z=a[j+2]*w0+c[j+2]*w1+b[j+2]*k
   const d=Math.hypot(y,z)
   if(d<r&&d>1e-7){y*=r/d;z*=r/d}
   l[j+1]=y;l[j+2]=z
  }
  rawWrist.set(l);pos.needsUpdate=true;g.computeVertexNormals();g.computeBoundingSphere()
 }
 return mesh
}
const q=()=>new T.Quaternion(),Z=V(0,0,1),X=V(1,0,0)
const clamp=T.MathUtils.clamp
// Use an explicit wrist end-effector. The grip is the centreline of the implement,
// not a fingertip or the last vertex of the forearm.
export function solveArm(l,body,t,sit,phase,walk,bend,scale){
 const {s,arm,elbow,hand}=l
 const z=body.quaternion,hip=body.parent.position
 const shoulder=l.home.clone().applyQuaternion(z).add(hip).multiplyScalar(scale)
 const A=q().setFromEuler(new T.Euler(.018+.33*walk*Math.sin(phase)+.70*bend,0,s*(.002-.02*sit)))
 const B=q().setFromEuler(new T.Euler(.004+.12*walk+.23*bend,0,-s*.19*sit))
 const W=z.clone().multiply(A).multiply(B)
 const rest=elbow.position.clone().applyQuaternion(A).applyQuaternion(z).add(l.lower.clone().applyQuaternion(W)).multiplyScalar(scale).add(shoulder)
 const relax=W.clone().multiply(q().setFromAxisAngle(X,-Math.PI/2)).multiply(q().setFromAxisAngle(Z,-s*1.24))
 const ease=t?.reach??0
 const shape=t?.kind||'HANDLE',radius=radii[shape]
 const rot=relax.clone()
 const poised=T.MathUtils.smoothstep(ease,0,.68)
 if(t)rot.slerp(t.q,poised)
 else if(sit>0)rot.slerp(q().setFromEuler(new T.Euler(-.32,s*.55,0,'YXZ')),sit)
 const wy=T.MathUtils.lerp(.036,radius+.024,poised)
 const offset=V(0,wy,.080).applyQuaternion(rot)
 const center=rest.clone().sub(offset)
 if(sit>0){
  // Bend the elbow before the pelvis sinks. Hands travel above the rising
  // knees and come to rest on the thigh once the seat takes the weight.
  const arc=4*sit*(1-sit)
  center.lerp(V(s*.127*scale,.43+(scale<1?.201:.210)*scale,-.273*scale),sit)
  center.y+=.216*arc*scale
  center.z-=.137*arc*scale
 }
 if(ease<1&&sit<.38){
  // The outer thigh is an oriented, tapered collision volume. The support
  // line follows the leg through a crouch, independent of the camera.
  const inv=l.thigh.quaternion.clone().invert()
  const local=center.clone().multiplyScalar(1/scale).sub(hip).sub(l.thigh.position).applyQuaternion(inv)
  const orientation=inv.multiply(rot)
  const sample=V(),a=source.OPEN,b=source.HANDLE
  let clear=0
  for(let k=0;k<a.length;k+=36){
   sample.set(s*(a[k]*.57+b[k]*.43),a[k+1]*.57+b[k+1]*.43,a[k+2]*.57+b[k+2]*.43)
   sample.applyQuaternion(orientation).multiplyScalar(1/scale).add(local)
   const leg=clamp((-sample.y-.052)/.268,0,1)
   const axial=Math.max(0,sample.y-.012,-sample.y-.43)
   const r2=(.121-leg*.020)**2-axial**2-sample.z**2
   if(r2>0)clear=Math.max(clear,Math.sqrt(r2)-.006*leg-s*sample.x)
  }
  const move=Math.min(clear,.165)*(1-T.MathUtils.smoothstep(sit,.06,.38))
  center.addScaledVector(V(s,0,0).applyQuaternion(l.thigh.quaternion),move*scale)
  center.y+=move*.20*scale
 }
 if(t){
  const arc=4*ease*(1-ease)
  center.lerp(t.p,ease)
  center.addScaledVector(V(0,shape==='CUP'?.046:.119,shape==='CUP'?.04:.054).applyQuaternion(t.q),arc)
  center.y+=arc*(shape==='CUP'?.185:.074)
  if(shape==='POLE'||shape==='BASE'){
   // In a low squat, hands reach around the knee before they meet the shaft.
   const around=arc*(1-T.MathUtils.smoothstep(hip.y,.51,.84))
   center.x+=s*.136*around
   center.z-=.048*around
  }
 }
 const wrist=offset.add(center);l.wrist=wrist.clone()
 hand.position.copy(center).multiplyScalar(1/scale)
 hand.quaternion.copy(rot);hand.scale.set(s/scale,1/scale,1/scale)
 hand.userData.pose(shape,T.MathUtils.lerp(.43,t?.curl??.43,poised),poised)
 const to=wrist.clone().sub(shoulder),len=Math.max(.002,to.length())
 const ax=to.divideScalar(len)
 // Scapular protraction shares the last few cm of reach with the upper arm.
 const max=l.upper+l.lower.length()
 const extra=Math.max(0,len/scale-max+.010),pro=Math.min(.048,extra*.87)
 const d=len/scale-pro,reach=Math.max(1,(d+.0003)/max)
 const a=l.upper*reach,b=l.lower.length()*reach
 const pole=V(s*(sit?.98:.69),-.91,.50)
 if(t){
  const guide=Z.clone().applyQuaternion(rot)
  guide.addScaledVector(ax,-ax.dot(guide))
  pole.addScaledVector(guide,poised*(shape==='CUP'?.63:1.22))
 }
 pole.addScaledVector(ax,-ax.dot(pole)).normalize()
 const along=clamp((a*a-b*b+d*d)/(2*d),-a,a)
 const direction=ax.clone().multiplyScalar(along).addScaledVector(pole,Math.sqrt(Math.max(0,a*a-along*along)))
 const lower=ax.multiplyScalar(d).sub(direction)
 const aq=q().setFromUnitVectors(l.shoulderRest,direction.normalize())
 const bq=q().setFromUnitVectors(l.wristRest,lower.normalize())
 // Arm orientation in hand space, for local pose inspection.
 const u=lower.clone().negate().applyQuaternion(rot.clone().invert())
 l.measure=[...u.toArray().map(n=>+n.toFixed(2)),+reach.toFixed(2)]
 hand.userData.cuff(lower.clone().negate().applyQuaternion(rot.clone().invert()),wy)
 arm.quaternion.copy(z).invert().multiply(aq)
 elbow.quaternion.copy(aq).invert().multiply(bq)
 arm.scale.setScalar(reach)
 l.maxReach=reach;l.contact=t&&ease>.999?{target:t.p,kind:shape,curl:t.curl,stretch:reach}:null
 arm.position.copy(l.home).addScaledVector(wrist.clone().sub(shoulder).normalize().applyQuaternion(z.clone().invert()),pro)
}
