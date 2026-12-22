 // Deterministic playback lets two looks share the camera, wind path and waves.
 const day=localDay(Date.parse('2026-12-17T17:21:00+08:00'))
 const event=ephemeris(day),start=720,duration=420,seconds=120
 const sunset=solarPosition(day,Math.round(event.set-34))
 const views=[[7,sunset.azimuth+9,.149],[15,105,.163],[14,21.1,.085]]
 let index=0,t=start,play=false,grade=1,speed=1
 let camDrag=null
 function go(i){
  index=i;const [n,yaw,pitch]=views[i];jump(n);user.yaw=yaw;user.pitch=pitch;newView=true
  document.querySelectorAll('[data-angle]').forEach((b,j)=>b.setAttribute('aria-pressed',j===i))
 }
 function appearance(g){
  grade=g;solar.uDuskMix.value=g
  document.querySelectorAll('[data-version]').forEach((b,j)=>b.setAttribute('aria-pressed',j===g))
  sunTime.set(t/60);newView=true
 }
 function time(n){
  t=n
  sunTime.set(n/60)
  const sun=solarPosition(day,n)
  $('hourText').textContent=timeLabel(n)
  $('sunPos').textContent='太阳高度 '+sun.elevation.toFixed(1)+'°'
  $('scrub').value=n
  $('scrub').setAttribute('aria-valuetext',timeLabel(n))
  document.querySelectorAll('[data-mark]').forEach(b=>b.setAttribute('aria-pressed',Math.floor(n)===Number(b.dataset.mark)))
  newView=true
 }
 function playNow(b){play=b;$('runFilm').textContent=play?'暂停':'播放';$('runFilm').setAttribute('aria-pressed',play)}
 function toggle(){
  if(!play&&t>=start+duration-.01)time(start)
  playNow(!play)
 }
 const pathWind=[]
 let x=0,y=0,swell=0
 function drift(h,dt,seed){
  let a=(238+43*Math.sin((h-8)*Math.PI/12)+11*Math.sin(h*Math.PI/6))*rad
  let speed=6-2.6*Math.cos((h-3)*Math.PI/12)
  x-=Math.sin(a)*speed*dt;y-=Math.cos(a)*speed*dt
  if(!seed)swell+=speed*dt
 }
 const span=(start/60-16)*10,n0=Math.ceil(Math.abs(span))
 for(let i=0;i<n0;i++)drift(16+(start/60-16)*(i+.5)/n0,span/n0,true)
 for(let i=0;i<=seconds*60+1;i++){
  pathWind.push([x,y,swell]);drift((start+duration*i/(seconds*60))/60,1/60)
 }
 sample={
  advance(dt){
   if(play){
    time(Math.min(start+duration,t+speed*dt*duration/seconds))
    if(t>=start+duration)playNow(false)
   }
   clock.value=(t-start)*seconds/duration
  },
  place(){
   const k=clamp(clock.value*60,0,seconds*60),i=Math.floor(k)
   const [x,y,s]=pathWind[i].map((a,j)=>mix(a,pathWind[i+1][j],k-i))
   air.lowMove.value.set(x,y);air.highMove.value.set(x*1.39,y*1.39)
   air.curlMove.value.set(s*.21,s*.11)
  },
  set(n,look,view=0){playNow(false);if(view!==index)go(view);time(n);appearance(look)},
  get stamp(){return t},get coverage(){return air.sunCloud.value},get solar(){return [solar.uAfternoon.value,solar.uSlant.value,solar.uEvening.value]},get position(){return [user.yaw,user.pitch]},get look(){return grade},
  get sun(){return solarPosition(day,t)}
 }
 document.querySelectorAll('[data-angle]').forEach((b,j)=>b.onclick=()=>go(j))
 document.querySelectorAll('[data-version]').forEach((b,j)=>b.onclick=()=>appearance(j))
 document.querySelectorAll('[data-mark]').forEach((b,i,marks)=>{
  if(i>0&&i!==marks.length-1)b.style.left=(+b.dataset.mark-start)/duration*100+'%'
  b.onclick=()=>{playNow(false);time(+b.dataset.mark)}
 })
 $('scrub').min=start;$('scrub').max=start+duration
 $('scrub').oninput=e=>{playNow(false);time(+e.target.value)}
 $('rate').onclick=()=>{speed=speed===1?.5:speed===.5?.25:speed===.25?2:1;$('rate').textContent=speed+'×'}
 $('runFilm').onclick=toggle
 $('fromStart').onclick=()=>{time(start);playNow(true)}
 $('guideBtn').onclick=()=>{playNow(false);$('notes').showModal()}
 $('exitNotes').onclick=()=>$('notes').close()
 canvas.onpointerdown=e=>{camDrag=[e.clientX,e.clientY];canvas.setPointerCapture(e.pointerId)}
 canvas.onpointermove=e=>{if(camDrag){user.yaw-=(e.clientX-camDrag[0])*81/innerHeight;user.pitch=clamp(user.pitch+(e.clientY-camDrag[1])*1.3/innerHeight,-1.08,1.15);camDrag=[e.clientX,e.clientY];newView=true}}
 canvas.onlostpointercapture=()=>camDrag=null
 window.addEventListener('keydown',e=>{
  if($('notes').open)return
  if(e.code==='KeyA')appearance(0)
  if(e.code==='KeyB')appearance(1)
  if(e.code==='KeyH')document.body.classList.toggle('clean')
  if(e.code==='Space'&&e.target.tagName!=='BUTTON'){e.preventDefault();toggle()}
 })
 window.review=sample
 go(0);appearance(1);time(start)
 if(location.hash==='#sunset')time(1041)
 else if(!location.hash)playNow(true)
 last=performance.now()-16
 loop(performance.now())
