import * as T from 'three'
import {solar} from './solar.js'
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
 if(buffer.byteLength!==lowBytes+384*384*14*2)throw Error('云层体积数据无效')
 let gl=renderer.getContext(),limit=gl.getParameter(gl.MAX_3D_TEXTURE_SIZE)
 const low=new Uint8Array(buffer,0,lowBytes),upper=new Uint8Array(buffer,lowBytes)
 const lowMove=new V(),highMove=new V(),curl=new V()
 const fields={bankLow:{value:grid(low,512,52,limit)},bankHigh:{value:grid(upper,384,14,limit)},eddy:{value:curls()},
  lowMove:{value:lowMove},highMove:{value:highMove},curlMove:{value:curl},sunCloud:{value:0}}
 const fract=x=>x-Math.floor(x)
 function sunlight(x,n,sun){
  if(sun.y<.015)return 0
  // Same VDB data, sampled on the CPU for one direct-light path to the shore.
  const step=16/sun.y,dx=step*sun.x,dy=-step*sun.z
  x+=dx*48.5-166-lowMove.x;n+=dy*48.5+16-lowMove.y
  let d=0
  for(let k=0;k<52&&d<5;k++,x+=dx,n+=dy){
   let u=x/16+255.5,v=n/16+255.5
   const a=fract(u),b=fract(v),i=Math.floor(u),j=Math.floor(v)
   const y=2*(k*512*512+(j&511)*512),next=2*(k*512*512+((j+1)&511)*512),l=(i&511)*2,r=((i+1)&511)*2
   d+=((low[y+l]*(1-a)+low[y+r]*a)*(1-b)+(low[next+l]*(1-a)+low[next+r]*a)*b)/255*step*.012
  }
  return (1-Math.exp(-Math.min(5.,d)))*T.MathUtils.smoothstep(sun.y,.06,.205)
 }
 // Integrate a soft cone about the direct path. Stability is independent of seek order.
 function diskOcclusion(x,n,sun){
   const center=sunlight(x,n,sun),fade=solar.uAfternoon.value
   if(fade<=0||sun.y<.06)return center
   const width=.0036+.0086*(1-T.MathUtils.smoothstep(sun.y,.06,.35))
   const ray=new T.Vector3()
   let sum=0,total=0
   for(let i=-14;i<=14;i++){
    const angle=i*width/14, a=Math.cos(angle),b=Math.sin(angle)
    ray.set(sun.x*a-sun.z*b*.44,sun.y+b,sun.z*a+sun.x*b*.44).normalize()
    const w=15-Math.abs(i)
    sum+=w*sunlight(x,n,ray);total+=w
   }
   return center+(sum/total-center)*fade
 }
 let settings,prior=null,clockMove=0
 const display=windControls(s=>{settings=s})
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
   fields.sunCloud.value=diskOcclusion(eye.x,eye.n,sun)
 }
 return {fields,step}
}
