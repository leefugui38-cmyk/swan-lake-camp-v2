import * as T from 'three'
import {windControls} from './wind-controls.js'
const tau=2*Math.PI, V=T.Vector2
const flow=h=>{
 const a=(238+43*Math.sin((h-8)*tau/24)+11*Math.sin(h*tau/12))*Math.PI/180
 const speed=6-2.6*Math.cos((h-3)*tau/24)
 return [a,speed]
}
function grid(data,n,k,limit){
 if(n>limit){
  const step=2,out=new Uint8Array(n*n*k/2)
  for(let z=0,i=0;z<k;z++)for(let y=0;y<n;y+=step)for(let x=0;x<n;x+=step)
   for(let c=0;c<2;c++){
    let j=2*(x+n*(y+n*z))+c
    out[i++]=(data[j]+data[j+2]+data[j+2*n]+data[j+2*n+2]+2)>>2
   }
  data=out;n/=step
 }
 const t=new T.Data3DTexture(data,n,n,k)
 t.format=T.RGFormat;t.wrapS=t.wrapT=T.RepeatWrapping;t.unpackAlignment=1
 t.magFilter=T.LinearFilter;t.minFilter=T.LinearMipmapLinearFilter
 t.generateMipmaps=true;t.needsUpdate=true
 return t
}
// Small, periodic erosion field. Unlike the body it slips relative to the wind,
// so the filaments develop even while a single cumulus crosses the sun.
function curls(){
 let seed=9851,values=new Uint8Array(64**3*2)
 for(let i=0;i<values.length;i++){seed=(Math.imul(seed,1664525)+1013904223)>>>0;values[i]=seed>>>24}
 let t=grid(values,64,64,64);t.wrapR=T.RepeatWrapping;return t
}
export function windVolume(buffer,renderer){
 const lowBytes=512*512*52*2
 const oldSize=lowBytes+384*384*14*2, volumeSize=oldSize+128*480*112*2
 const hasIce=buffer.byteLength===volumeSize+512*512*12*2,hasPeak=hasIce||buffer.byteLength===volumeSize
 if(!hasPeak&&buffer.byteLength!==oldSize)throw Error('云层体积数据无效')
 let gl=renderer.getContext(),limit=gl.getParameter(gl.MAX_3D_TEXTURE_SIZE)
 const low=new Uint8Array(buffer,0,lowBytes),upper=new Uint8Array(buffer,lowBytes,oldSize-lowBytes)
 const lowMove=new V(),highMove=new V(),curl=new V()
 const bank=new T.Data3DTexture(hasPeak?new Uint8Array(buffer,oldSize,volumeSize-oldSize):new Uint8Array(2),hasPeak?128:1,hasPeak?480:1,hasPeak?112:1)
 bank.format=T.RGFormat;bank.unpackAlignment=1;bank.minFilter=T.LinearMipmapLinearFilter;bank.magFilter=T.LinearFilter;bank.generateMipmaps=true;bank.needsUpdate=true
 const state=new T.Vector4(),target=new T.Vector4(),offset=new V()
 const anvils=hasIce?new Uint8Array(buffer,volumeSize):new Uint8Array(2)
 const ice=hasIce?grid(anvils,512,12,limit):grid(anvils,1,1,limit)
 const tower=new T.Vector4(),boughs={value:new T.Vector4()}
 let branchClock=0
 const fields={towerLife:{value:tower},bankIce:{value:ice},peakBank:{value:bank},skyMix:{value:state},peakMove:{value:offset},bankLow:{value:grid(low,512,52,limit)},bankHigh:{value:grid(upper,384,14,limit)},eddy:{value:curls()},
  lowMove:{value:lowMove},highMove:{value:highMove},curlMove:{value:curl},sunCloud:{value:0}}
 const fract=x=>x-Math.floor(x)
 function sunlight(x,n,sun){
  if(sun.y<.018)return 0
  // Same VDB data, sampled on the CPU for one direct-light path to the shore.
  const ox=x-166,oy=n+16,step=16/sun.y,dx=step*sun.x,dy=-step*sun.z
  x+=dx*48.5-166-lowMove.x;n+=dy*48.5+16-lowMove.y
  let d=0
  for(let k=0;k<52&&d<5;k++,x+=dx,n+=dy){
   let u=x/16+255.5,v=n/16+255.5
   const a=fract(u),b=fract(v),i=Math.floor(u),j=Math.floor(v)
   const y=2*(k*512*512+(j&511)*512),next=2*(k*512*512+((j+1)&511)*512),l=(i&511)*2,r=((i+1)&511)*2
   d+=((low[y+l]*(1-a)+low[y+r]*a)*(1-b)+(low[next+l]*(1-a)+low[next+r]*a)*b)/255*step*.012
  }
  const amount=smooth(state.x,.025,.72)
  const opening=1-smooth(sun.x,.57,.95)*(1-smooth(sun.y,.15,.54))*.88
  const k=amount*opening*smooth(sun.y,.043,.228)
  // A light pass through the middle deck for the same ground and water beam.
  let high=0
  for(let i=0;i<14;i++){
   const len=(2250+40*i)/sun.y
   const a=(ox-highMove.x+sun.x*len)/40+191.5
   const b=(oy-highMove.y-sun.z*len)/40+191.5
   const j=Math.floor(a),q=Math.floor(b),sx=fract(a),sy=fract(b)
   const row=(r)=>{let ind=(i*384+(r%384+384)%384)*384
     return upper[2*(ind+(j%384+384)%384)]*(1-sx)+upper[2*(ind+((j+1)%384+384)%384)]*sx}
   high+=((1-sy)*row(q)+sy*row(q+1))/255
  }
  const top=high*.078*state.w*smooth(sun.y,.058,.3)/Math.max(.12,sun.y)
  // The same wind, extinction and upper deck that filter the sky also soften
  // light on the terrain. The CPU integrates the bulk, the GPU resolves curls.
  let veil=0
  if(hasIce&&sun.y>.07)for(let z=0;z<12;z++){
   const t=(4208+76*z)/sun.y, shear=1.19*(1+.18*((z+.5)/12-.5)/(1+highMove.length()/1900))
   const u=(ox-highMove.x*shear+sun.x*t)/76+255.5, v=(oy-highMove.y*shear-sun.z*t)/76+255.5
   const ix=Math.floor(u),iy=Math.floor(v),a=fract(u),b=fract(v)
   const row=y=>{const start=(z*512+(y&511))*512
    return anvils[2*(start+(ix&511))]*(1-a)+anvils[2*(start+((ix+1)&511))]*a}
   veil+=((1-b)*row(iy)+b*row(iy+1))/255
  }
  const mist=veil*.0035*76*(state.y*.86+state.w*.28)*smooth(sun.y,.08,.28)/Math.max(.12,sun.y)
  return 1-Math.exp(-Math.min(5.,d*k+top+mist*.81))
 }
 // Integrate a soft cone about the direct path. Stability is independent of seek order.
 function diskOcclusion(x,n,sun){
   if(sun.y<.043)return 0
   const width=.0036+.0086*(1-T.MathUtils.smoothstep(sun.y,.06,.35))
   const ray=new T.Vector3()
   let sum=0,total=0
   for(let i=-14;i<=14;i++){
    const angle=i*width/14, a=Math.cos(angle),b=Math.sin(angle)
    ray.set(sun.x*a-sun.z*b*.44,sun.y+b,sun.z*a+sun.x*b*.44).normalize()
    const w=15-Math.abs(i)
    sum+=w*sunlight(x,n,ray);total+=w
   }
   return sum/total
 }
 let settings,prior=null,clockMove=0
 const display=windControls(s=>{settings=s})
 const menu=document.getElementById('cloudMood')
 const smooth=T.MathUtils.smoothstep
 let look='auto',transition=1,previous=new T.Vector4()
 // Low moisture, cirrus, tower, mid-level veil. The reference groups span
 // eight months. Solar position, not the EXIF clock alone, drives the blend.
 function atmosphere(sun,cycle,dt){
   const m=menu?.value||'auto'
   if(m!==look){previous.copy(state);transition=0;look=m}
   const y=sun.y,west=smooth(-sun.x,-.17,.56),noon=smooth(y,.35,.86)
   const late=(1-smooth(y,.043,.41))*smooth(y,-.2,-.034)
   const drift=.5+.5*Math.sin(clockMove*.0019+cycle.hour*tau/24)
   const weather=.5+.5*Math.sin(clockMove*.00097+cycle.hour*tau/12)
   target.set(.085+.29*noon+.219*west*drift+late*(.24+.15*weather),
       .21+.245*noon+west*(.382+.23*weather)+.047*late,
       .03+.115*noon+west*(.19+.19*drift)+.692*late,
       .05+.14*drift+.49*late*west+.07*weather)
   // Mid-afternoon: distinct low lobes with large openings over the lake.
   const lift=smooth(y,.145,.362)*(.92-.76*noon)*west
   target.x+=lift*.285
   target.y*=1.-.264*lift
   if(cycle.peaks)target.set(.224,.514,1,.416)
   if(m==='azure')target.set(.015,.14,.034,.03)
   if(m==='crown')target.set(.63,.48,1,.28)
   if(m==='sheet')target.set(.511,1.13,.55,1.26)
   transition=Math.min(1,transition+dt/2.4)
   state.copy(previous).lerp(target,smooth(transition,0,1))
   // A bank of convective cells. Heat feeds the towers at different rates.
   // Losing the heat source cuts off the updraft, then drier air enters at
   // the base. End before civil twilight, including forced weather presets.
   const phase=cycle.hour*3.64+(cycle.hour-18)*1.69+clockMove*.00176+6.283*fract(cycle.dayIndex*.618034)
   const dry=1-smooth(y,-.087,.007)
   const feed=west*(1-smooth(y,.017,.163))
   const build=(.27+.09*Math.sin(phase*.81))*(1-feed)+feed
   const grow=build*(1-dry*.13)
   tower.set(grow,dry,Math.sin(phase),Math.cos(phase))
   state.z=hasPeak?state.z*smooth(y,-.087,-.058)*Math.max(west,smooth(y,.1,.47)):0
   // Orographic condensation anchors the group near 103 degrees. Wind advects
   // the droplets faster than the cloud formation itself and renews the edge.
   offset.copy(lowMove).multiplyScalar(.7/(1+lowMove.length()/1910))
 }
 function step(dt,cycle,sun,eye){
   const h=cycle.hour
   if(prior===null){
    // Seed the field for the time of day. The Blender reference layout is 16:00.
    let span=(h-16)*10,ns=Math.ceil(Math.abs(span))
    for(let i=0;i<ns;i++){
      let [a,v]=flow(16+(h-16)*(i+.5)/ns)
      lowMove.x-=Math.sin(a)*v*span/ns;lowMove.y-=Math.cos(a)*v*span/ns
    }
    highMove.copy(lowMove).multiplyScalar(1.39)
   }
   let [a,v]=settings.auto?flow(h):[settings.from*Math.PI/180,settings.speed]
   display(a*180/Math.PI,v)
   // Wind bearing is the direction it comes from. The third component
   // advances only when moving, including in the manually frozen time mode.
   branchClock+=dt*v*.114
   const bend=1.-Math.exp(-v*.148)
   boughs.value.set(-Math.sin(a)*bend,Math.cos(a)*bend,branchClock,bend)
   let sec=dt
   if(prior!==null&&cycle.playing&&!cycle.glow){
     let diff=(h-prior+36)%24-12
     if(diff>=0&&diff<.45)sec=10*diff
   }
   prior=h
   let dx=-Math.sin(a)*v*sec,dn=-Math.cos(a)*v*sec
   lowMove.x+=dx;lowMove.y+=dn;highMove.x+=1.39*dx;highMove.y+=1.39*dn
   clockMove+=sec*v
   curl.set(clockMove*.21,clockMove*.11)
   atmosphere(sun,cycle,dt)
   fields.sunCloud.value=diskOcclusion(eye.x,eye.n,sun.y<0?sun.clone().negate():sun)
 }
 return {fields,step,boughs}
}
