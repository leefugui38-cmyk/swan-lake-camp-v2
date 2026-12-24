export function lakeside(){
 let ctx,master,wind,water,on=true,flow,noise
 const $=document.getElementById('audio')
 function init(){
  if(ctx){if(ctx.state==='suspended'&&on)ctx.resume();return}
  if(!window.AudioContext)return
  ctx=new AudioContext();master=ctx.createGain();master.gain.value=on?.44:0;master.connect(ctx.destination)
  noise=ctx.createBuffer(1,ctx.sampleRate*6,ctx.sampleRate)
  const a=noise.getChannelData(0)
  for(let i=0;i<a.length;i++)a[i]=Math.random()*2-1
  wind=hiss(510,.04);water=hiss(1450,.013);flow=hiss(3200,0)
 }
 function hiss(hz,g,duration){
  if(!ctx)return
  const src=ctx.createBufferSource(),filter=ctx.createBiquadFilter(),amp=ctx.createGain()
  src.buffer=noise;src.loop=true;filter.type='bandpass';filter.frequency.value=hz;filter.Q.value=.77
  amp.gain.value=g;src.connect(filter).connect(amp).connect(master);src.start(0,Math.random()*5)
  if(duration){amp.gain.exponentialRampToValueAtTime(.0001,ctx.currentTime+duration);src.stop(ctx.currentTime+duration)}
  return amp.gain
 }
 function tone(hz,v=.05,d=.25,delay=0,end=hz){
  if(!ctx||!on)return
  const t=ctx.currentTime+delay,osc=ctx.createOscillator(),amp=ctx.createGain()
  osc.frequency.setValueAtTime(hz,t);osc.frequency.exponentialRampToValueAtTime(end,t+d)
  amp.gain.setValueAtTime(0,t);amp.gain.linearRampToValueAtTime(v,t+.009);amp.gain.exponentialRampToValueAtTime(.0001,t+d)
  osc.connect(amp).connect(master);osc.start(t);osc.stop(t+d)
 }
 let next=0
 function update(t,v,r,p){
  if(!ctx)return
  wind.value=.043+.045*v+.014*Math.sin(t*.48)
  water.value=.011+.008*Math.sin(t*1.24)+r*.09;flow.value=p*.073
  if(p&&t>next){tone(560+Math.random()*370,.018,.087,0,1380);next=t+.038}
 }
 function cue(what){
  if(what==='step'){hiss(430,.14,.24);hiss(2400,.034,.18);tone(108,.034,.15,0,66)}
  if(what==='wood'){tone(155,.09,.27,0,118);tone(270,.035,.22,.055);hiss(750,.1,.18)}
  if(what==='tea'){tone(1244,.05,.57);tone(1870,.02,.45,.029)}
  if(what==='rope'){hiss(1600,.10,.26);tone(293,.076,.5,0,228)}
  if(what==='close')[293,440,659,880,988].forEach((f,i)=>tone(f,.05,2.6,i*.27))
 }
 function toggle(){on=!on;init();if(master)master.gain.value=on?.44:0;$.classList.toggle('off',!on)}
 $.onclick=toggle
 document.addEventListener('visibilitychange',()=>{if(ctx)document.hidden?ctx.suspend():ctx.resume()})
 return {init,toggle,cue,update}
}
