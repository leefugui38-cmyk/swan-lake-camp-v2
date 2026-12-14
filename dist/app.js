import {meadows,plots} from './meadows.js';
import {initWorld, sites, kit} from './world.js';
const $=s=>document.querySelector(s), icons=()=>document.querySelectorAll('[data-i]').forEach(i=>{i.innerHTML='<svg aria-hidden="true"><use href="#'+i.dataset.i+'"></use></svg>';});icons();
const art=[
 '<path fill="#d59551" stroke="#624f37" d="m4 28 13-21 20 2 11 19-22 5Z"/><path fill="#e8bd76" stroke="#624f37" d="m4 28 13-21 10 25Z"/><path fill="#405246" d="m11 28 6-12 5 14Z"/><path d="m16 5 2 4m18-3 2 5M4 28l-3 2m46-2 4 2" stroke="#624f37" fill="none"/>',
 '<path d="m10 14 20 18m-18-1L31 7m-6 6 18 17m-17 2L42 8" fill="none" stroke="#846649" stroke-width="2.4"/><path d="m14 18 15 3 10-4-16-3Zm1-2 7-13 18 3-7 13Z" fill="#d5c49d" stroke="#665d47"/><path d="m11 16 11 3m11-4 10 2" stroke="#785939" stroke-width="2.5"/>',
 '<path d="M20 10c-5-13 17-12 13 0" stroke="#596550" fill="none" stroke-width="2"/><path d="m16 12 5-5h10l6 5-3 2H18Z" fill="#768778" stroke="#475748"/><path d="M21 14h10l2 13H19Z" fill="#f0c46c" stroke="#736944"/><path d="m19 13-2 16m17-16 2 16" stroke="#596250" stroke-width="2"/><path d="M17 28h19l1 4H16Z" fill="#708270" stroke="#485848"/>'
];
const key='swan-lake-fieldcamp-v2';
let stored={visited:[0],gear:[[],[],[]],site:0};
try{const p=JSON.parse(localStorage.getItem(key));if(p&&Array.isArray(p.gear)&&p.gear.length===3&&p.gear.every(Array.isArray)){stored.gear=p.gear.map(a=>[...new Set(a.filter(n=>Number.isInteger(n)&&n>=0&&n<3))]);stored.visited=[...new Set([0,...(Array.isArray(p.visited)?p.visited:[])].filter(i=>sites[i]))];stored.site=sites[p.site]?p.site:0;}}catch{}
function save(){try{localStorage.setItem(key,JSON.stringify(stored));}catch{}}
let world, frame={i:0,d:0,yaw:72,x:26.7,n:27,mark:{visible:false}}, selected=0,dialogType='',toastTimer,mode='idle',lastHUD=0,audio=null,sounding=false;
const panel=$('#panel'),slots=$('#slots');
function select(k){selected=k;slots.querySelectorAll('.slot').forEach((b,i)=>{b.classList.toggle('sel',i===k);b.setAttribute('aria-pressed',i===k);});updateHUD();}
kit.forEach((name,i)=>{let b=document.createElement('button');b.className='slot';b.title='选择'+name+'（'+(i+1)+'）';b.innerHTML='<small>'+(i+1)+'</small><svg viewBox="0 0 52 36" aria-hidden="true">'+art[i]+'</svg><span>'+name+'</span>';b.onclick=()=>select(i);slots.append(b);});
function notify(msg){$('#toast').textContent=msg;$('#toast').classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('#toast').classList.remove('show'),2500);}
function updateHUD(){
 const i=frame.i,s=sites[i],gear=stored.gear[i],done=gear.length===3,near=frame.d<=9;
 $('#placeName').textContent=s.name;$('#eng').textContent=s.en;$('#miniLocation').textContent=s.name;
 $('#coords').textContent=(25.275+frame.n/110850).toFixed(3)+'° N · '+(110.363+frame.x/100700).toFixed(3)+'° E';
 $('#hot span').textContent=s.name+'营位';$('#taskCount').textContent=gear.length+' / 3';
 $('#taskName').textContent=done?'营地已就绪':!gear.includes(0)?'搭建你的帐篷':!gear.includes(1)?'摆放折叠椅':'点亮营灯';
 $('#taskText').textContent=done?'沿环湖步道探索下一站':near?'在营位布置露营装备':'向营位靠近 · '+Math.round(frame.d)+' 米';
 document.querySelectorAll('.track em').forEach((e,j)=>e.classList.toggle('done',j<gear.length));
 const label=gear.includes(selected)?'收起'+kit[selected]:['搭建帐篷','摆放折叠椅','放置营灯'][selected];
 $('#action span').textContent=near?label:'距营位 '+Math.round(frame.d)+' m';$('#action').disabled=!world||!near;
}
function act(){if(!world||panel.open)return;const i=frame.i;if(frame.d>9){notify('靠近地图上的营位后可以布置装备');return;}
 const list=stored.gear[i],j=list.indexOf(selected);
 if(j>=0){list.splice(j,1);world.remove(i,selected);notify('已收起'+kit[selected]);}
 else{world.deploy(i,selected);list.push(selected);notify(list.length===3?sites[i].name+'的营地已就绪':'已布置'+kit[selected]);if(list.length<3)select([0,1,2].find(k=>!list.includes(k)));}
 save();updateHUD();}
$('#action').onclick=act;
const route=[[22,-13],[20,18],[23,38],[30,57],[40,72],[53,91],[68,101],[91,111],[115,117],[144,109],[163,99],[186,86],[222,57],[255,33],[273,13],[288,-30],[298,-64],[290,-106],[284,-125],[252,-135],[234,-139],[215,-145],[196,-138],[174,-138],[144,-115],[120,-95],[95,-80],[71,-61],[54,-31],[38,-7]];
function mapDraw(c,big=false){
 if(!world)return;let ctx=c.getContext('2d'),W=c.width,H=c.height;
 const scale=Math.min((W-26)/354,(H-15)/334),X=x=>W*.5+(x-157)*scale,Y=n=>H*.5-(n+5)*scale;
 ctx.clearRect(0,0,W,H);ctx.fillStyle='#e9ebdb';ctx.fillRect(0,0,W,H);
 const path=points=>{ctx.beginPath();points.forEach(([x,n],i)=>i?ctx.lineTo(X(x),Y(n)):ctx.moveTo(X(x),Y(n)));ctx.closePath();};
 ctx.strokeStyle='#cdd4bc';ctx.lineWidth=big?1.1:.95;
 for(let j=0;j<23;j++){ctx.beginPath();for(let i=0;i<=130;i++){const x=(i/130)*(W+40)-20;const y=H*j/18-28+Math.sin(x/W*8+j*.31)*10+Math.cos(x/W*16-j*.1)*7;ctx.lineTo(x,y);}ctx.stroke();}
 for(const m of meadows){ctx.beginPath();ctx.ellipse(X(m.x),Y(m.n),m.rx*scale,m.rn*scale,0,0,Math.PI*2);ctx.fillStyle='#b6c99e';ctx.fill();}
 for(const p of plots){ctx.fillStyle=p.built?'#804525':'#758668';ctx.fillRect(X(p.x)-3,Y(p.n)-3,6,6);}
 path(world.lake);ctx.fillStyle='#a8c3b8';ctx.fill();ctx.strokeStyle='#7f9c8f';ctx.stroke();path(route);ctx.setLineDash([3,4]);ctx.strokeStyle='#a09573';ctx.lineWidth=big?2:1.5;ctx.stroke();ctx.setLineDash([]);
 sites.forEach((s,i)=>{ctx.beginPath();ctx.fillStyle=i===frame.i?'#b66a37':'#4e6550';ctx.arc(X(s.x),Y(s.n),big?4.8:4,0,Math.PI*2);ctx.fill();if(big){ctx.font='bold 14px sans-serif';ctx.fillStyle='#314b3d';ctx.fillText(s.name,X(s.x)+(i===2?-64:9),Y(s.n)+(i===0?15:-9));}});
 ctx.save();ctx.translate(X(frame.x),Y(frame.n));ctx.rotate(frame.yaw*Math.PI/180);ctx.beginPath();ctx.moveTo(0,-10);ctx.lineTo(6,7);ctx.lineTo(0,4);ctx.lineTo(-6,7);ctx.closePath();ctx.fillStyle='#cb7240';ctx.strokeStyle='#fff9e9';ctx.lineWidth=2;ctx.fill();ctx.stroke();ctx.restore();
 ctx.fillStyle='#536953';ctx.font='bold '+(big?14:15)+'px Georgia';ctx.fillText('N',W-24,21);ctx.beginPath();ctx.moveTo(W-18,26);ctx.lineTo(W-22,35);ctx.lineTo(W-14,35);ctx.fill();
}
function travel(i){if(!world)return;world.jump(i);stored.site=i;if(!stored.visited.includes(i))stored.visited.push(i);save();panel.close();notify('已抵达'+sites[i].name);}
function openPanel(type){if(!world)return;dialogType=type;world.pause(true);
 document.querySelectorAll('[data-nav]').forEach(b=>b.classList.toggle('active',b.dataset.nav===type));$('#modalKicker').textContent=type==='map'?'FIELD MAP':'FIELD JOURNAL';$('#modalTitle').textContent=type==='map'?'营地地图':'野外日志';
 const body=$('#modalBody');body.innerHTML='';
 if(type==='map'){
  let c=document.createElement('canvas');c.className='mapbig';c.width=550;c.height=190;body.append(c);mapDraw(c,true);const legend=document.createElement('p');legend.className='journal-note';legend.textContent='浅绿为新增草坡。北岸棕色方块是观景屋，从北岸营位向北越过公路，由朝湖的门进入。东岸和西南岸方块为建筑预留地。';body.append(legend);
  sites.forEach((s,i)=>{let b=document.createElement('button');b.className='dest';b.innerHTML='<img src="./assets/'+s.id+'.webp" alt=""><span><strong>'+s.name+'</strong><small>'+s.info+'</small></span><b>前往营位</b>';b.onclick=()=>travel(i);body.append(b);});
 }else{
  body.innerHTML='<h3>环湖足迹　'+stored.visited.length+' / 3</h3>'+sites.map((s,i)=>'<div class="journal-line '+(stored.visited.includes(i)?'done':'')+'"><i data-i="'+(stored.visited.includes(i)?'check':'pin')+'"></i>'+s.name+'<b>'+stored.gear[i].length+' / 3 件装备</b></div>').join('')+'<h3>探索与露营</h3><p class="journal-note">使用 WASD 或方向键移动，按住 Shift 奔跑。点击画面后，移动鼠标向左、向右环绕，向上仰视、向下俯视。滚轮调整距离，Esc 释放鼠标。触屏可滑动环顾，用左侧摇杆移动。沿草地绕湖，或在地图选择营位。按 1–3 选择装备，靠近营位按 E 布置或收起。进度保存在当前浏览器。</p>';icons();
 }
 if(!panel.open)panel.showModal();
}
panel.addEventListener('close',()=>{dialogType='';world?.pause(false);document.querySelectorAll('[data-nav]').forEach(b=>b.classList.toggle('active',b.dataset.nav==='explore'));});
panel.addEventListener('click',e=>{if(e.target===panel){const r=panel.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)panel.close();}});
$('#close').onclick=()=>panel.close();$('#miniBtn').onclick=()=>openPanel('map');
$('#hot').onclick=()=>{const st=sites[frame.i];world.pause(true);$('#modalKicker').textContent=st.en;$('#modalTitle').textContent=st.name;$('#modalBody').innerHTML='<img class="field-photo" src="./assets/'+st.id+'.webp" alt="'+st.name+'的实拍重建视角"><h3>'+st.tag+'</h3><p class="journal-note">'+st.info+'</p><button class="go-camp">前往营位</button>';$('.go-camp').onclick=()=>travel(frame.i);panel.showModal();};document.querySelectorAll('[data-nav]').forEach(b=>b.onclick=()=>b.dataset.nav==='explore'?(panel.open&&panel.close()):openPanel(b.dataset.nav));
$('#resetView').onclick=()=>{world?.recenter();notify('已恢复跟随视角');};
$('#fullBtn').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else if(document.documentElement.requestFullscreen)await document.documentElement.requestFullscreen();else notify('当前浏览器已使用可用画幅');}catch{notify('当前浏览器无法切换全屏');}};
$('#sound').onclick=async()=>{try{if(!audio){audio=new AudioContext();let buf=audio.createBuffer(1,audio.sampleRate*4,audio.sampleRate),data=buf.getChannelData(0),prev=0;for(let i=0;i<data.length;i++){prev=(prev+(Math.random()*2-1)*.025)/1.025;data[i]=prev*.72;}let src=audio.createBufferSource();src.buffer=buf;src.loop=true;src.connect(audio.destination);src.start();}if(!sounding)await audio.resume();else await audio.suspend();sounding=!sounding;let text=sounding?'关闭环境音':'开启环境音';$('#sound').title=text;$('#sound').setAttribute('aria-label',text);$('#sound').setAttribute('aria-pressed',sounding);$('#sound i').dataset.i=sounding?'audio':'mute';icons();}catch{notify('环境音暂不可用');}};
window.addEventListener('keydown',e=>{if(e.repeat||e.altKey||e.ctrlKey||e.metaKey||!world)return;if(e.code==='KeyM'){panel.open?panel.close():openPanel('map');return;}if(panel.open)return;if(e.code==='KeyE')act();if(/^Digit[1-3]$/.test(e.code))select(+e.code.slice(-1)-1);});
let jId=null;const pad=$('#pad');function padMove(e){if(e.pointerId!==jId)return;let r=pad.getBoundingClientRect(),x=(e.clientX-r.left-r.width/2)/(r.width*.36),y=(e.clientY-r.top-r.height/2)/(r.height*.36),q=Math.max(1,Math.hypot(x,y));x/=q;y/=q;world?.setJoy(x,y);pad.firstElementChild.style.transform='translate('+x*20+'px,'+y*20+'px)';}
pad.onpointerdown=e=>{jId=e.pointerId;pad.setPointerCapture(e.pointerId);padMove(e);};pad.onpointermove=padMove;pad.onpointercancel=pad.onpointerup=()=>{jId=null;world?.setJoy(0,0);pad.firstElementChild.style.transform='';};
select(0);
try{
 world=await initWorld($('#land'),f=>{frame=f;const hot=$('#hot');hot.style.display=f.mark.visible?'flex':'none';if(f.mark.visible){hot.style.left=f.mark.x+'px';hot.style.top=f.mark.y+'px';}
  if(performance.now()-lastHUD<130)return;lastHUD=performance.now();if(f.d<=9&&!stored.visited.includes(f.i)){stored.visited.push(f.i);save();notify('发现营位 · '+sites[f.i].name);}updateHUD();mapDraw($('#mini'));});
 stored.gear.forEach((a,i)=>world.restore(i,a));world.jump(stored.site);$('#loading').hidden=true;updateHUD();
}catch(err){console.error(err);$('#loading').innerHTML='<span>3D 场景未能载入。请使用支持 WebGL 2 的浏览器。</span><button onclick="location.reload()">重新载入</button>';}
