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
export function dayCycle(scene,shadow,hemi,site,leaves,glow,force){
 const dial=$('sunRange'),panel=$('solarPanel'),cfg=site.sunpath,lat=cfg.latitude*Math.PI/180
 const civil=cfg.guilin?liveClock():null
 let realtime=!!civil, date, events, presets={}, position, lastSecond=-1
 let endGlow=null,glowRate=106/60/72,peakView=false
 let hour=cfg.start,playing=!civil,prev=-1,changed=true,rate=0
 const rates=[cfg.seconds,60,600,1800]
 const leafColor=new T.Color(),direction=new T.Vector3(),sun=solar.uSun.value,tint=solar.uTint.value
 const poles=site.floods.concat([[43.3,18.7,2.8],[56.65,99.16,3.15],[17.96,32.5,4.77],[75,84,3.71]])
 // A budget of three moving point-light slots. Each reaches zero before leaving the local cluster.
 const lights=Array.from({length:3},()=>{let l=new T.PointLight(0xffd69b,0,24,2);scene.add(l);return l})
 function show(open=panel.hidden){
  panel.hidden=!open;$('timeBtn').setAttribute('aria-expanded',String(open))
 }
 function refreshDay(id){
  date=id;events=ephemeris(date);prev=-1
  const dt=new Date(id*86400000)
  $('guilinDate').textContent='桂林　'+(dt.getUTCMonth()+1)+'月'+dt.getUTCDate()+'日'
  $('riseAt').textContent=timeLabel(Math.round(events.rise))
  $('setAt').textContent=timeLabel(Math.round(events.set))
  presets={morning:Math.round(events.rise+42),noon:Math.round(events.noon),dusk:Math.round(events.set-42),night:1320}
  const a=events.rise/14.4,b=events.set/14.4
  dial.style.background='linear-gradient(90deg,#444e7f '+(a-7)+'%,#ffa766 '+a+'%,#b0dbea '+(a+8)+'%,#b0dbea '+(b-8)+'%,#ee995c '+b+'%,#475286 '+(b+7)+'%)'
  for(const b of panel.querySelectorAll('[data-slot]'))b.title=b.textContent+' '+timeLabel(presets[b.dataset.slot])
 }
 function toggle(v,live=false){
  if(live){endGlow=null;peakView=false}
  realtime=!!civil&&live;playing=!realtime&&v
  if(civil){
   $('timeBtn').classList.toggle('preview',!realtime)
   $('clockMode').textContent=realtime?'实时':playing?'演示':'预览'
   $('returnLive').disabled=realtime
   $('returnLive').textContent=realtime?'实时同步':'回到实时'
   $('playDay').textContent=playing?'暂停演示':endGlow!==null?'继续演示':'加速演示'
  }else $('playDay').textContent=playing?'暂停时间':'继续时间'
  prev=-1;changed=true;force()
 }
 function set(h){
  peakView=false;endGlow=null;hour=(h%24+24)%24;toggle(false)
 }
 function clock(){
  const mins=Math.floor(hour*60+.0000001)%1440
  if(prev===mins)return
  prev=mins;dial.value=mins
  const txt=pad(Math.floor(mins/60))+':'+pad(mins%60)
  $('dayclock').textContent=txt;dial.setAttribute('aria-valuetext',txt)
  $('dayicon').innerHTML=sun.y>=-.01454?daySun:nightMoon
  if(civil){
   const {elevation:e,azimuth:a}=position
   const am=hour*60<events.noon
   const phase=e< -6?'夜间':e<-.833?(am?'晨曦':'暮光'):e<10?(am?'晨光':'夕照'):Math.abs(hour*60-events.noon)<25?'正午':am?'上午':'下午'
   const az=['北','东北','东','东南','南','西南','西','西北'][Math.round(a/45)%8]
   $('progressDay').textContent=e<-.833?phase:phase+' · '+az
   $('altitude').textContent=e< -6?'岸灯已亮':'太阳高度 '+Math.round(e)+'°'
   $('dayclock').dateTime=new Date(date*86400000).toISOString().slice(0,10)+'T'+txt+':00+08:00'
   for(const b of panel.querySelectorAll('[data-slot]'))b.classList.toggle('picked',!realtime&&!playing&&mins===presets[b.dataset.slot])
   return
  }
  $('progressDay').textContent=sun.y<0?'夜间  ·  月光':(hour<11.8?'东侧':hour<12.2?'正南':'西侧')+'  ·  太阳高度 '+Math.round(Math.asin(sun.y)*180/Math.PI)+'°'
 }
 function step(dt,user){
  if(realtime){
   const stamp=civil.now(),sec=Math.floor(stamp/100)
   if(changed||sec!==lastSecond){
    lastSecond=sec
    const id=localDay(stamp)
    if(id!==date)refreshDay(id)
    hour=minuteOfDay(stamp)/60
    changed=true
   }
  }else if(playing){
   if(endGlow!==null){
    hour+=Math.min(dt,.18)*glowRate
    if(hour>=endGlow){const keep=peakView;set(endGlow);peakView=keep}
   }else hour=(hour+dt*24/rates[rate])%24
  }
  if(changed||playing){
   changed=false
   if(civil){
    position=solarPosition(date,hour*60)
    sun.set(position.east,position.up,-position.north)
   }else{
    const a=(hour-6)*Math.PI/12
    sun.set(Math.cos(a),Math.cos(lat)*Math.sin(a),Math.sin(lat)*Math.sin(a))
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
   clock()
  }
  let on=solar.uLamp.value
  if(on>0){
   let near=poles.map(([x,n,h],i)=>({x,n,h,i,d:Math.hypot(x-user.x,n-user.n)})).sort((a,b)=>a.d-b.d)
   lights.forEach((l,i)=>{
    const {x,n,h,d,i:k}=near[i],high=k<site.floods.length
    l.position.set(x,h,-n);l.distance=high?27:9
    l.intensity=on*(high?82:k===site.floods.length?2.4:8)*(1-ease(Math.min(20,near[3].d-6),Math.min(38,near[3].d),d))
   })
  }else for(let l of lights)l.intensity=0
  return solar.uDay.value
 }
 if(civil){
  toggle(false,true)
  $('returnLive').onclick=()=>{
   civil.refresh();toggle(false,true)
   // A direct demo link must not restart the animation when a live viewer reloads.
   if(/^#(afternoon|peaks|cirrus|trees|leaves|willow|sky(48|137)?|golden|clouds|sunset|sunrise)$/.test(location.hash))
    history.replaceState(history.state,'',location.pathname+location.search)
  }
  for(const b of panel.querySelectorAll('[data-slot]'))b.onclick=()=>set(presets[b.dataset.slot]/60)
  const wake=()=>{if(realtime&&!document.hidden){lastSecond=-1;changed=true;force()}}
  document.addEventListener('visibilitychange',wake);window.addEventListener('pageshow',wake)
 }
 $('timeBtn').onclick=()=>show()
 $('playDay').onclick=()=>toggle(!playing)
 $('speedDay').onclick=()=>{
  peakView=false;endGlow=null;rate=(rate+1)%rates.length;$('speedDay').textContent=rates[rate]/60+' 分钟 / 天';toggle(true)
 }
 dial.oninput=()=>set(Number(dial.value)/60)
 dial.onchange=()=>dial.blur()
 for(let b of panel.querySelectorAll('[data-hour]'))b.onclick=()=>set(Number(b.dataset.hour))
 document.addEventListener('pointerdown',e=>{if(!panel.hidden&&!e.target.closest('#sunbar'))show(false)})
 document.addEventListener('keydown',e=>{if(e.code==='Escape')show(false)})
 function scenic(morning){
  if(!civil){set(morning?6.74:17.43);return}
  const today=localDay(civil.now())
  if(date!==today)refreshDay(today)
  set(Math.round(morning?events.rise+47:events.set-34)/60)
 }
 function mountainGlow(){
  if(civil){const today=localDay(civil.now());if(date!==today)refreshDay(today)}
  const setAt=civil?events.set/60:18
  peakView=true;hour=setAt-33/60;endGlow=setAt+22/60
  glowRate=(endGlow-hour)/60
  toggle(true)
 }
 function afternoon(){
  peakView=false
  const today=civil?localDay(civil.now()):date
  if(civil&&date!==today)refreshDay(today)
  hour=12;endGlow=Math.max(19,(civil?events.set:1080)/60+68/60)
  glowRate=(endGlow-hour)/120
  toggle(true)
 }
 function golden(){
  peakView=false
  glowRate=106/60/72
  const sunset=civil?events.set/60:18
  hour=sunset-82/60;endGlow=sunset+24/60;toggle(true)
 }
 return {step,set,show,toggle,direction,scenic,golden,afternoon,mountainGlow,get dayIndex(){return date||0},get peaks(){return peakView},get glow(){return endGlow!==null},get realtime(){return realtime},get hour(){return hour},get playing(){return playing}}
}
