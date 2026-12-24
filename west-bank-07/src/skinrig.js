import * as T from 'three'
const V=(...a)=>new T.Vector3(...a),Q=()=>new T.Quaternion(),up=V(0,1,0)
const turn=new T.Matrix4().makeRotationY(Math.PI)
const name=b=>b.name.replace(/[^a-zA-Z]/g,'')
// A palette in root coordinates. A common skeleton is shared by the glTF
// primitives. Bone locations are read from Blender's bind pose in metres.
export function fitSkin(asset,root,guest,scale,limbs,hips,body,head,skin){
 const parts=[]
 asset.scene.traverse(o=>{if(o.isSkinnedMesh)parts.push(o)})
 const source=parts[0].skeleton,bind={},bones={}
 const list=source.bones.map((b,i)=>{
  const id=name(b),n=new T.Bone()
  n.name=id;bones[id]=n
  bind[id]=V().setFromMatrixPosition(source.boneInverses[i].clone().invert()).applyMatrix4(turn)
  return n
 })
 const expression=eyelids(parts,guest)
 const sk=new T.Skeleton(list,list.map(()=>new T.Matrix4()))
 const clay=new T.MeshStandardMaterial({color:0xeeeae1,roughness:.73,side:T.DoubleSide})
 const surface=new Map()
 for(const m of parts){
  root.add(m);m.position.set(0,0,0);m.quaternion.identity();m.scale.setScalar(1)
  m.bind(sk,new T.Matrix4());m.bindMode=T.DetachedBindMode
  m.frustumCulled=false;m.castShadow=true;m.receiveShadow=true
  if(m.material.map)m.material.map.anisotropy=4
  surface.set(m,m.material)
 }
 head.position.subVectors(bind.Head,bind.Hips).divideScalar(scale)
 for(const l of limbs){
  const side=l.side=l.s<0?'L':'R',f=bind['Foot'+side],toe=bind['Toe'+side]
  l.thigh.position.subVectors(bind['Thigh'+side],bind.Hips).divideScalar(scale)
  l.home.subVectors(bind['UpperArm'+side],bind.Hips).divideScalar(scale)
  l.elbow.position.subVectors(bind['Forearm'+side],bind['UpperArm'+side]).divideScalar(scale)
  l.lower.subVectors(bind['Hand'+side],bind['Forearm'+side]).divideScalar(scale)
  l.upper=l.elbow.position.length()
  l.shoulderRest.copy(l.elbow.position).normalize()
  l.wristRest.copy(l.lower).normalize()
  l.toeOffset=Q().setFromAxisAngle(up,Math.atan2(toe.x-f.x,f.z-toe.z))
  const sole=new Map()
  for(const m of parts){
   const pos=m.geometry.attributes.position
   for(let i=0;i<pos.count;i++){
    if(pos.getY(i)>.007||pos.getX(i)*l.s>=0)continue
    const p=V().fromBufferAttribute(pos,i).applyMatrix4(turn).sub(f).applyQuaternion(l.toeOffset).divideScalar(scale)
    const k=Math.round(p.x*50)+':'+Math.round(p.z*50)
    if(!sole.has(k)||sole.get(k).y>p.y)sole.set(k,p)
   }
  }
  if(!sole.size)throw Error('Missing boot tread '+side)
  l.contactSole=[...sole.values()]
  surface.set(l.hand,l.hand.material)
 }
 // Map a rest point directly onto a live contact point, retaining the
 // model's original weighting for the shoulder, elbow, hip and knee.
 function set(id,src,dst,q,r=1){
  const mat=bones[id].matrixWorld
  mat.makeRotationFromQuaternion(q).scale(V(r,r,r))
  mat.setPosition(dst.clone().sub(src.clone().applyQuaternion(q).multiplyScalar(r)))
  mat.multiply(turn)
 }
 function along(id,end,a,b){
  const u=bind[end].clone().sub(bind[id]),v=b.clone().sub(a)
  const ratio=v.length()/u.length(),q=Q().setFromUnitVectors(u.normalize(),v.normalize())
  set(id,bind[id],a,q,ratio)
 }
 function update(time,view){
  expression(time,view)
  const hip=hips.position.clone().multiplyScalar(scale),trunk=body.quaternion,face=trunk.clone().multiply(head.quaternion)
  const local=p=>p.clone().applyQuaternion(trunk).multiplyScalar(scale).add(hip)
  for(const id of ['Root','Hips'])set(id,bind.Hips,hip,Q())
  set('Spine',bind.Hips,hip,Q().slerp(trunk,.55))
  set('Chest',bind.Hips,hip,Q().slerp(trunk,.95))
  set('UpperChest',bind.Hips,hip,trunk)
  const neck=local(head.position)
  set('Neck',bind.Head,neck,trunk.clone().slerp(face,.38))
  set('Head',bind.Head,neck,face)
  for(const l of limbs){
   const s=l.side
   const socket=l.thigh.position.clone().multiplyScalar(scale).add(hip)
   const knee=V(0,-.431*scale,0).applyQuaternion(l.thigh.quaternion).add(socket)
   const ankle=l.goal.clone().multiplyScalar(scale)
   along('Thigh'+s,'Shin'+s,socket,knee)
   along('Shin'+s,'Foot'+s,knee,ankle)
   const foot=l.sole.clone().multiply(l.toeOffset)
   for(const id of ['Foot','Toe'])set(id+s,bind['Foot'+s],ankle,foot)
   const shoulder=local(l.arm.position),elbow=l.elbow.position.clone().applyQuaternion(l.arm.quaternion).applyQuaternion(trunk).multiplyScalar(l.arm.scale.x*scale).add(shoulder)
   set('Shoulder'+s,bind['UpperArm'+s],shoulder,trunk)
   along('UpperArm'+s,'Forearm'+s,shoulder,elbow)
   along('Forearm'+s,'Hand'+s,elbow,l.wrist)
   bones['Hand'+s].matrixWorld.copy(bones['Forearm'+s].matrixWorld)
  }
 }
 function finish(white){for(const [mesh,m] of surface)mesh.material=white&&!/^wbEye(Iris|Pupil)/.test(m.name)?clay:m}
 return {update,finish}
}

// The orbital rim in the sculpt is measured in the local millimetre system
// of visageplus.py. One relative shape closes both rims over the cornea.
function eyelids(parts,g){
 const lids=[],eyes=new Set()
 const unit=(g?1.014:1.055)*.001, ux=unit*(g?.989:.951),uy=unit*1.031
 const base=1.565*(g?.927:1),center=g?31.7:31.4,half=g?14.65:14
 const smooth=T.MathUtils.smoothstep
 for(const m of parts){
  const mat=m.material
  if(!/^wb(Face0|Eye)/.test(mat.name))continue
  const globe=mat.name.startsWith('wbEye')&&!!mat.map
  if(globe){
   eyes.add(mat.map)
   mat.roughness=.29
   mat.color.setRGB(1.17,1.24,1.33)
   mat.onBeforeCompile=s=>{
    s.fragmentShader=s.fragmentShader.replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
      vec2 deltaUV = vMapUv - vec2(.454,.445);
      totalEmissiveRadiance += vec3(.68,.71,.77)*exp(-dot(deltaUV,deltaUV)*1860.0);`)
   }
  }
  const geo=m.geometry,p=geo.attributes.position,a=new Float32Array(3*p.count)
  for(let i=0;i<p.count;i++){
   if(p.getZ(i)<.068)continue
   const x=Math.abs(p.getX(i))/ux, y=(p.getY(i)-base)/uy
   const u=(x-center)/half
   if(Math.abs(u)>=1.12)continue
   const w=Math.pow(Math.max(0,Math.cos(u*Math.PI/2)),.76)
   const crease=(g?103.1:103.8)+(g?1.51:1.16)*u-1.68*w
   const d=y-crease
   if(d>18||d<-10)continue
   const fade=(1-smooth(Math.abs(u),.78,1.12))*(1-smooth(d,6.1,17))*(1-smooth(-d,2.5,9))
   a[i*3+1]=-.98*d*uy*fade
   a[i*3+2]=unit*fade*(globe?-1.8:.62)
  }
  geo.morphTargetsRelative=true
  geo.morphAttributes.position=[new T.BufferAttribute(a,3)]
  m.updateMorphTargets()
  lids.push(m)
 }
 return (time,view)=>{
  const cycle=(time+(g?1.1:.12)+.22*Math.sin(time*1.18))%(g?4.32:5.17)
  const blink=smooth(cycle,3.14,3.24)*(1-smooth(cycle,3.268,3.412))
  for(const o of lids)o.morphTargetInfluences[0]=.096+.902*blink
  const angle=view?.angle||0
  const follow=1-smooth(Math.abs(angle),.55,1.32)
  const dx=.203*Math.sin(angle)*follow+.009*Math.tanh(7*Math.sin(.79*time))
  const dy=.002+(view?T.MathUtils.clamp((view.tilt-.068)*.21,-.042,.042):0)
  for(const tex of eyes)tex.offset.set(dx,dy)
 }
}
