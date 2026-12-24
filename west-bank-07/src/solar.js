import * as T from 'three'
import {liveClock,localDay,minuteOfDay,solarPosition,ephemeris,timeLabel} from './guilin.mjs'
const $=id=>document.getElementById(id),ease=(lo,hi,n)=>T.MathUtils.smoothstep(n,lo,hi)
const daySun='<circle cx="12" cy="12" r="5"/><path d="M12 1v3m0 16v3M1 12h3m16 0h3M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2"/>'
const nightMoon='<path d="M20 16A9 9 0 1 1 8 3a10 10 0 0 0 12 13Z"/><path d="M17 3v6m-3-3h6"/>'
const pad=i=>String(i).padStart(2,'0')
export const solar={
 uDuskMix:{value:1},uAfternoon:{value:0},uEvening:{value:0},uSlant:{value:0},uSun:{value:new T.Vector3(1,0,0)},uDay:{value:1},uWarm:{value:0},uRise:{value:1},uNight:{value:0},
 uTint:{value:new T.Color()},uLamp:{value:0}
}

export function dayCycle(scene,shadow,hemi,site,leaves,glow,now){
 const civil=true
 let hour,date,last=-1,prev=-1
  const leafColor=new T.Color(),direction=new T.Vector3(),sun=solar.uSun.value,tint=solar.uTint.value
 const poles=site.floods.concat([[56.65,99.16,3.15],[17.96,32.5,4.77],[75,84,3.71]])
 // A budget of three moving point-light slots. Each reaches zero before leaving the local cluster.
 const lights=Array.from({length:3},()=>{let l=new T.PointLight(0xffd69b,0,24,2);scene.add(l);return l})

 function step(dt,user){
  const stamp=now()
  const instant=Math.floor(stamp/100)
  if(instant!==last){
   last=instant
   date=localDay(stamp)
   hour=minuteOfDay(stamp)/60
   const position=solarPosition(date,hour*60)
   sun.set(position.east,position.up,-position.north)
   if(Math.floor(stamp/60000)!==prev){
    prev=Math.floor(stamp/60000)
    const label=timeLabel(minuteOfDay(stamp))
    $('dayicon').innerHTML=sun.y>=-.01454?daySun:nightMoon
    $('dayclock').textContent=label
    const dateString=new Date(date*86400000).toISOString().slice(0,10)
    $('dayclock').dateTime=dateString+'T'+label+':00+08:00'
    const events=ephemeris(date)
    $('wxDay').textContent=dateString.slice(5)+'   日出 '+timeLabel(Math.round(events.rise))+'   日落 '+timeLabel(Math.round(events.set))
   }
    const y=sun.y,day=civil?ease(-.152,.312,y):ease(-.18,.32,y)
   const moon=civil?1-ease(-.162,-.016,y):1-ease(-.19,.012,y)
   // Continuous daylight and twilight lobes. Only sunset receives saturated amber.
   const afternoon=solar.uDuskMix.value*ease(-.156,.43,-sun.x)*ease(-.241,-.091,y)
   const slant=1-ease(.089,.731,y)
   const dusk=afternoon*(1-ease(.103,.415,y))
   solar.uAfternoon.value=afternoon;solar.uSlant.value=slant;solar.uEvening.value=dusk
   const rise=(1-afternoon*(1-ease(0,.02,y)))*(civil?ease(-.01454,.089,y):ease(-.012,.09,y))
   const warm=ease(civil?-.126:-.18,.01,y)*(1-ease(.01,.47,y)),bright=Math.pow(ease(.023,.57,y),.52),lamp=civil?1-ease(-.10,.021,y):1-ease(-.114,.035,y)
   solar.uDay.value=day;solar.uWarm.value=warm;solar.uRise.value=rise;solar.uNight.value=moon;solar.uLamp.value=lamp
   tint.setRGB(1,.302+.627*bright,.074+.735*bright)
   tint.g+=afternoon*(1-.6*dusk)*(.052-.093*slant)
   tint.b+=afternoon*(1-.6*dusk)*(.037-.124*slant)
   direction.copy(sun).multiplyScalar(y>=0?1:-1)
   if(y>=0){shadow.color.copy(tint);shadow.intensity=rise*(1.03+1.63*Math.sqrt(y))}
   else{shadow.color.setRGB(.31,.54,1);shadow.intensity=moon*.21}
   hemi.color.setRGB(.018+.75*day+.18*warm,.048+.80*day+.045*warm,.112+.87*day+.022*warm)
   hemi.groundColor.setRGB(.023+.52*day+.10*warm,.032+.46*day,.053+.25*day)
   hemi.intensity=1.98
   scene.fog.color.setRGB(.006+.435*day+.23*warm,.019+.541*day+.062*warm,.046+.53*day)
   scene.fog.density=.0021+.00076*warm+.00038*moon
   // Match the atmospheric veil on nearby trees to the cool inter-peak haze.
   // Matches the shader envelope in atmosphere.js. Restrict to western evening.
   const diffuse=afternoon*(1-dusk)*ease(.01,.24,y)
   hemi.color.r-=diffuse*.03
   hemi.color.b+=diffuse*.041
   hemi.groundColor.b+=diffuse*.026
   scene.fog.color.lerp(new T.Color(.371+.061*slant,.513-.023*slant,.614-.032*slant),diffuse*.62)
   scene.fog.density*=1-diffuse*(.046+.064*slant)
   if(dusk>0){
     const cloudLight=ease(-.14,.117,y)
     scene.fog.color.lerp(new T.Color(.036+.209*cloudLight,.056+.23*cloudLight,.105+.236*cloudLight),.83*dusk)
     scene.fog.density*=1-.16*dusk
     hemi.color.r-=dusk*.092*warm
     hemi.color.g+=dusk*.007*day
     hemi.color.b+=dusk*.024*day
   }
   leafColor.setRGB(.021+.98*day+.16*warm,.049+.95*day,.107+.9*day)
   leafColor.r+=diffuse*.038*slant
   leafColor.g-=diffuse*.051*slant
   for(const [m,c] of leaves)m.color.copy(c).multiply(leafColor)
   for(const m of glow)m.emissive.setRGB(1,.54,.16).multiplyScalar(lamp*2.4)

 }
  let on=solar.uLamp.value
  if(on>0){
   let near=poles.map(([x,n,h],i)=>({x,n,h,i,d:Math.hypot(x-user.x,n-user.n)})).sort((a,b)=>a.d-b.d)
   lights.forEach((l,i)=>{
    const {x,n,h,d,i:k}=near[i],high=k<site.floods.length
    l.position.set(x,h,-n);l.distance=high?27:9
    l.intensity=on*(high?82:8)*(1-ease(Math.min(20,near[3].d-6),Math.min(38,near[3].d),d))
   })
  }else for(let l of lights)l.intensity=0
  return solar.uDay.value
 }

 return {step,direction,realtime:true,get dayIndex(){return date},get hour(){return hour}}
}