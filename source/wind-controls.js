// Bearings are meteorological: 0 is a wind FROM the north. The arrow shows travel.
const compass=['北','东北','东','东南','南','西南','西','西北']

export function windControls(apply){
 const panel=document.getElementById('solarPanel')
 const box=document.createElement('section')
 box.id='windControls'
 box.setAttribute('aria-label','云层和湖岸树梢的模拟风向与风速')
 box.innerHTML=`
 <style>
  :where(#solarPanel){max-height:calc(100dvh - 165px);overflow-y:auto;overscroll-behavior:contain}
  @media(max-height:540px){:where(#solarPanel){max-height:calc(100dvh - 115px)}}
  #windControls{display:grid;grid-template-columns:auto minmax(0,1fr) auto;align-items:center;gap:4px 10px;margin-top:10px;padding-top:10px;border-top:1px solid #d8eee334;font-size:13px;color:#d4e9e3;white-space:nowrap}
  #windControls label{letter-spacing:.04em}
  #windControls .windPick{position:relative;display:flex;align-items:center}
  #windDir{width:100%;min-width:0;height:35px;padding:0 22px 0 10px;border:1px solid #d5fff333;border-radius:11px;appearance:none;-webkit-appearance:none;cursor:pointer;color-scheme:dark;color:#e0faf0;background:#c5f8df18;font:inherit}
  #windDir option{background:#183436;color:white}
  #windControls .windPick svg{position:absolute;right:7px;pointer-events:none;width:13px;height:13px}
  #windControls .windTravel,#windValue{justify-self:end;display:flex;align-items:center;gap:5px;min-width:75px;justify-content:flex-end}
  #windArrow{width:17px;height:17px;color:#ace6cf;stroke-width:1.9}
  #windSpeed{width:100%;min-width:0;height:32px;margin:0;touch-action:pan-y;cursor:ew-resize;accent-color:#b5e7d8}
  #windValue{font:500 13px system-ui;font-variant-numeric:tabular-nums;color:#bcf0de}
  #windControls :focus-visible{outline:2px solid #ffe4a4;outline-offset:2px}
  @media(max-width:340px){#windControls{column-gap:6px}#windDir{padding-inline:6px 16px}#windControls .windPick svg{right:4px}}
 </style>
 <label for="windDir">风向</label>
 <span class="windPick">
  <select id="windDir" title="自动风向随时段变化，也可手动选择来风方向" aria-describedby="windFlow">
   <option value="auto">自动</option>
   ${compass.map((d,i)=>'<option value="'+i*45+'">'+d+'风</option>').join('')}
  </select>
  <svg viewBox="0 0 16 16" aria-hidden="true"><path d="m3 6 5 5 5-5"/></svg>
 </span>
 <span class="windTravel"><svg id="windArrow" aria-hidden="true" viewBox="0 0 20 20"><path d="M10 18V2M4 8l6-6 6 6"/></svg><span id="windFlow"></span></span>
 <label for="windSpeed">模拟风速</label>
 <input id="windSpeed" type="range" min="0" max="18" step="0.5" value="6" title="拖动可手动控风，调到 0 时云层停止移动">
 <span id="windValue"></span>`
 const scenes=document.createElement('div')
 scenes.className='sunrow lookouts'
 scenes.style.cssText='display:flex;gap:8px;margin-top:8px'
 scenes.innerHTML='<button data-viewlight="clouds" style="flex:1;border:1px solid #b4e4eb66;color:#cbf2f8">湖畔观云</button><button data-viewlight="golden" style="flex:1.4;color:#ffe3ab;border:1px solid #ffe1a959">晚霞渐变 · 72 秒</button>'
 const layer=document.createElement('div')
 layer.className='skyLayers'
 layer.innerHTML=`<label for="cloudMood">云景</label><span><select id="cloudMood" aria-label="选择云景"><option value="auto">自然变化</option><option value="azure">晴空薄云</option><option value="crown">山后积云</option><option value="sheet">层云晚霞</option></select><svg viewBox="0 0 20 20"><path d="m5 8 5 5 5-5"/></svg></span><button type="button" data-viewlight="peaks">峰后流霞 · 60 秒</button>`
 const bank=document.createElement('div')
 bank.className='sunrow lookouts'
 bank.style.cssText='display:flex;gap:8px;margin-top:8px'
 bank.innerHTML='<button type="button" data-viewlight="trees" style="flex:1;border:1px solid #acdabb66;color:#d9f1dd">北岸树影</button><button type="button" data-viewlight="leaves" style="flex:1;border:1px solid #acdabb66;color:#d9f1dd">林下看叶</button>'
 panel.append(layer,box,scenes,bank)
 const pick=box.querySelector('#windDir'),slider=box.querySelector('#windSpeed')
 const arrow=box.querySelector('#windArrow'),flow=box.querySelector('#windFlow'),value=box.querySelector('#windValue')
 let auto=true,index=0,speed=6,lastIndex=-1,lastSpeed=-1
 function show(){
  if(index===lastIndex&&speed===lastSpeed)return
  lastIndex=index;lastSpeed=speed
  if(auto)pick.options[0].textContent='自动 · '+compass[index]+'风'
  arrow.style.transform='rotate('+(index*45+180)+'deg)'
  arrow.style.visibility=speed?'visible':'hidden'
  flow.textContent=speed?'吹向'+compass[(index+4)%8]:'静风'
  slider.value=String(Math.round(speed*2)/2)
  value.textContent=speed.toFixed(1)+' m/s'
  slider.setAttribute('aria-valuetext',speed?speed.toFixed(1)+' 米每秒':'静风')
 }
 function commit(){
  auto=pick.value==='auto'
  if(!auto){
   index=Number(pick.value)/45
   speed=Number(slider.value)
   pick.options[0].textContent='自动 · 随时段'
  }
  lastIndex=-1
  show()
  apply({auto,from:index*45,speed})
 }
 pick.onchange=commit
 slider.oninput=()=>{if(auto)pick.value=String(index*45);commit()}
 // Avoid forwarding native select/range keys to movement and tour handlers.
 box.addEventListener('keydown',e=>{
  if(e.code!=='Escape'&&e.code!=='KeyT')e.stopPropagation()
 })
 commit()
 return (from,metersPerSecond)=>{
  if(!auto||!Number.isFinite(from)||!Number.isFinite(metersPerSecond))return
  index=(Math.round(from/45)%8+8)%8
  speed=Math.max(0,Math.min(18,Math.round(metersPerSecond*10)/10))
  show()
 }
}
