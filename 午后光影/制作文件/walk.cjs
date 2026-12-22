// Local walkable edition. No photo files or external assets needed.
module.exports=({main,html,game,cut})=>{
 html=html.replace('<time id="dayclock">17:21</time><span id="clockMode"></span>','<span id="city">桂林</span><time id="dayclock">--:--</time><span id="clockMode">演示</span>')
 .replace('桂林天鹅湖 · 从正午到夜幕','桂林天鹅湖 · 午后漫步')
 .replace('</style>',game('guilin.css')+'\n#solarPanel .noon{color:#ffdfae;width:100%;font-size:14px;min-height:35px;background:#ffcb710f;border:1px solid #ffd89566;border-radius:14px;margin-top:8px;}#solarPanel .noon:hover{background:#ffcb7130}</style>')
 .replace('<div class="sunrow skyPhase">','<button class="noon" id="beginNoon">从正午到夜幕　·　120 秒</button><div class="sunrow skyPhase">')
 .replace(/<button [^>]*id="refBtn".*?<\/button>/,'<button class="btn" id="refBtn" aria-label="从此处重看午后光影" title="重看午后光影 P"><svg viewBox="0 0 24 24"><path d="M2 18h20M5 21h14M4 15a8 8 0 1 1 16 0M12 2v2m-9 1 2 2m16-2-2 2"/></svg></button>')
 .replace('地图选点 / 查看附近的原片','地图选点 / 原地重看午后光影')
 .replace('按 T 调节日照，拖动时间轴或选时段会暂停时间，天鹅仍可游动。','打开时从桂林当天中午开始，两分钟演示到日落后一小时左右。按 P 在当前机位重新开始。按 T 可调时间、风向和风速，或选「回到实时」跟随桂林时钟。')
 main=cut(main,'function photo(){','function third(){',`function replayAfternoon(){
  sunTime.show(false);sunTime.afternoon();newView=true
  toast('午后光影　·　12:00 起　/　T 调节时间',3100)
 }`)
 main=main.replace("button('refBtn',photo)","button('refBtn',replayAfternoon);button('beginNoon',replayAfternoon)")
 .replace("KeyP:photo,","KeyP:replayAfternoon,")
 .replace('  if([\'sunrise\'',`  if(!mark||mark==='afternoon'){
   viewLight('golden');replayAfternoon();return
  }
  if(mark==='live'){jump(7);sunTime.toggle(false,true);return}
  if(['sunrise'`)
 .replace(' recast(newView)',' recast(newView||sunTime.glow&&sunTime.playing)')
 .replace(' drawMirror(newView);',' drawMirror(newView||sunTime.glow&&sunTime.playing);')
 return {html,main}
}
