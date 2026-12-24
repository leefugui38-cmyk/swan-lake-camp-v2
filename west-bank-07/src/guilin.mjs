// Local civil time and the sun at the lake. Rounded location, no viewer geolocation.
// NOAA solar calculator / Meeus: https://gml.noaa.gov/grad/solcalc/calcdetails.html
const {sin,cos,tan,PI,asin,atan2,acos}=Math
const deg=PI/180, lat=25.3*deg, lon=110.4, zone=480
const ms=60000,day=1440*ms
const clamp=v=>Math.min(1,Math.max(-1,v))
export const localDay=instant=>Math.floor((instant+zone*ms)/day)
export const minuteOfDay=instant=>(instant+zone*ms-localDay(instant)*day)/ms
export const timeLabel=m=>[Math.floor(m/60)%24,Math.floor(m%60)].map(n=>String(n).padStart(2,'0')).join(':')
function sunTerms(date,minutes){
 const t=(date+(minutes-zone)/1440-10957.5)/36525
 const mean=((280.46646+t*(36000.76983+.0003032*t))%360)*deg
 const anomaly=(357.52911+t*(35999.05029-.0001537*t))*deg
 const ecc=.016708634-t*(.000042037+.0000001267*t)
 const correction=sin(anomaly)*(1.914602-t*(.004817+t*.000014))+sin(2*anomaly)*(.019993-.000101*t)+.000289*sin(3*anomaly)
 const omega=(125.04-1934.136*t)*deg
 const lambda=mean+deg*(correction-.00569-.00478*sin(omega))
 const tilt=deg*(23+(26+(21.448-t*(46.815+t*(.00059-t*.001813)))/60)/60+.00256*cos(omega))
 const d=asin(sin(tilt)*sin(lambda))
 const y=tan(tilt/2)**2
 const eot=(4/deg)*(y*sin(2*mean)-2*ecc*sin(anomaly)+4*ecc*y*sin(anomaly)*cos(2*mean)-.5*y*y*sin(4*mean)-1.25*ecc*ecc*sin(2*anomaly))
 return {d,transit:720+zone-4*lon-eot}
}
export function ephemeris(date){
 // Iterate at each crossing. -0.833 degrees accounts for the upper limb and mean refraction.
 function crossing(sign){
  let t=720+360*sign
  for(let i=0;i<3;i++){
   const {d,transit}=sunTerms(date,t)
   t=transit+sign*4*acos(clamp((sin(-.833*deg)-sin(lat)*sin(d))/(cos(lat)*cos(d))))/deg
  }
  return t
 }
 return {rise:crossing(-1),noon:crossing(0),set:crossing(1)}
}
export function solarPosition(date,minutes){
 const {d,transit}=sunTerms(date,minutes)
 const h=(minutes-transit)*deg/4
 const east=-cos(d)*sin(h),north=cos(lat)*sin(d)-sin(lat)*cos(d)*cos(h)
 const up=sin(lat)*sin(d)+cos(lat)*cos(d)*cos(h)
 return {east,north,up,azimuth:(atan2(east,north)/deg+360)%360,elevation:asin(clamp(up))/deg}
}
export function liveClock(){
 let offset=0,inFlight=false,lastSync=-Infinity
 const now=()=>Date.now()+offset
 // HTTP Date is only precise to one second. Correct material skew, otherwise keep local precision.
 async function refresh(){
  if(location.protocol!=='https:'||inFlight||performance.now()-lastSync<30000)return
  const ctl=new AbortController(),limit=setTimeout(()=>ctl.abort(),5500),start=performance.now()
  inFlight=true
  try{
   const u=new URL('.',location.href);u.searchParams.set('clock',String(Date.now()))
   const response=await fetch(u,{method:'HEAD',cache:'no-store',signal:ctl.signal,credentials:'omit'})
   const arrival=Date.now(),rtt=performance.now()-start
   const stamp=Date.parse(response.headers.get('Date'))
   if(!response.ok||!Number.isFinite(stamp)||Number(response.headers.get('Age'))>1||rtt>5000)return
   const delta=stamp+500+rtt*.5-arrival
   offset=Math.abs(delta)>3000?delta:0
   lastSync=performance.now()
  }catch{/* Use device UTC even if HEAD is blocked. */}
  finally{clearTimeout(limit);inFlight=false}
 }
 refresh()
 setInterval(()=>{if(!document.hidden)refresh()},900000)
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh()})
 window.addEventListener('pageshow',refresh)
 window.addEventListener('online',refresh)
 return {now,refresh}
}
