// A self-contained comparison sheet. All images are unedited WebGL readbacks.
const fs=require('fs'),prefix=process.env.W+'/shore/',d='../湖岸风影/'
const cuts=[[4,'北岸疏冠','15:08'],[0,'西岸阔冠','15:08'],[1,'林下仰望','15:08'],[6,'码头垂枝','15:08'],[7,'低云底部','15:08'],[10,'薄缘夕照','17:15'],[11,'峰后余晖','17:55']]
const groups=cuts.map(([k,item,angle])=>[item,angle,...['old','last'].map(x=>'data:image/jpeg;base64,'+fs.readFileSync(prefix+x+k+'.jpg').toString('base64'))])
const links=[['trees','北岸树影'],['leaves','林下看叶'],['willow','水边垂枝']].map(([key,label])=>'<a href="https://guilin-swan-lake-walk.corallark14.chatgpt.site/#'+key+'"><img alt="'+label+'" src="data:image/jpeg;base64,'+fs.readFileSync(prefix+'final/m-'+key+'.jpg').toString('base64')+'">'+label+'</a>').join('')
fs.writeFileSync(d+'湖岸风影_新旧对照.html',`<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>桂海晴岚 · 湖岸风影</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#0e1e28;color:#e9f3fc;font:15px/1.6 "PingFang SC",sans-serif}main{max-width:1260px;width:92%;margin:4vh auto}header,footer,nav{display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap}nav{justify-content:flex-start;margin-block:22px 14px;gap:8px}
h1{font:600 clamp(23px,3vw,35px) "Songti SC",serif;margin:0;letter-spacing:.05em}small{font-size:14px;letter-spacing:.06em;color:#bdd7e2}button{font:inherit;font-size:14px;cursor:pointer;color:#d7e6ed;border-radius:50px;border:1px solid #406071;background:none;padding:5px 14px}button[aria-pressed=true]{background:#e3f0ee;border-color:#e3f0ee;color:#132d34}button:hover{border-color:#92d4eb}
figure{position:relative;aspect-ratio:16/9;overflow:hidden;background:#112737;border-radius:10px;margin:0;--x:54%;user-select:none}img{display:block;width:100%;position:absolute;inset:0}#old{clip-path:inset(0 calc(100% - var(--x)) 0 0)}i{position:absolute;top:0;left:var(--x);height:100%;width:2px;background:white;box-shadow:0 0 6px #17445a52}i:after{content:'‹　›';position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);background:#f1f8fd;color:#0f2b3d;font:20px/42px sans-serif;text-align:center;width:42px;border-radius:50%}figure span{position:absolute;bottom:12px;left:12px;border-radius:5px;background:#102838bb;color:white;padding:4px 9px;font-size:13px}figure span+span{left:auto;right:12px}input{position:absolute;inset:0;width:100%;height:100%;margin:0;opacity:0;cursor:ew-resize}figure:focus-within{outline:2px solid #bff2ee}footer{margin:12px 0 22px;font-size:14px;color:#d6e4eb}p{color:#aabfc9;max-width:64em;margin:.5em 0}a{color:#c0e8ef}b{font-weight:500} @media(max-width:680px){main{width:94%}body{font-size:14px}nav{margin:14px 0}button{font-size:13px;padding:4px 10px}figure span{font-size:10px;bottom:6px;padding:2px 6px}i:after{font-size:14px;line-height:28px;width:28px}}
section{display:grid;grid-template-columns:repeat(3,1fr);gap:2%;margin:0 auto 48px;max-width:940px}section img{border-radius:8px;width:100%;position:static;margin-bottom:.6em}section a{font-size:clamp(11px,1.65vw,15px);text-align:center;text-decoration:none}section a:hover img{outline:1px solid white}h2{margin:36px 0 2px;font:600 24px "Songti SC",serif}h2+p{margin-bottom:20px}
</style><main><header><h1>桂海晴岚 · 湖岸风影</h1><small>桂林天鹅湖　/　网页实机</small></header>
<nav aria-label="选择相同机位的网页画面"></nav>
<figure><img id="now" alt="第 10 版网页"><img id="old" alt="第 9 版网页"><span>第 9 版</span><span>第 10 版</span><i></i><input aria-label="对照分界线" type="range" min="0" max="100" value="54" step=".1"></figure>
<footer><b></b><div>左右拖动分界线，可用方向键微调</div></footer>
<p>左右两侧来自同一机位、相同桂林时间与风场的网页画面。对照日期为 2026 年 12 月 20 日。</p>
<p>先看北岸小树的低处分叉与枝梢间隙，再切到「低云底部」和「薄缘夕照」，观察云底起伏、亮边和水中倒影。</p>
<p><a href="https://guilin-swan-lake-walk.corallark14.chatgpt.site/#sky">在线观云</a>　 ·　 <a href="天鹅湖_岸树与云影.mp4">40 秒风动演示</a>　 ·　 <a href="桂海晴岚_湖岸风影.html#trees">离线漫步</a></p>
<h2>沿岸看树</h2><p>点击竖屏画面进入对应的预览机位。左上角的时钟可以调节风向和光照。</p>
<section>${links}</section></main><script>
const scenes=${JSON.stringify(groups)},q=s=>document.querySelector(s),rs=q('input'),box=q('figure')
rs.oninput=()=>box.style.setProperty('--x',rs.value+'%')
const nodes=scenes.map(([label,angle,prev,current],i)=>{
 const n=document.createElement('button');n.textContent=label
 n.onclick=()=>{q('#old').src=prev;q('#now').src=current
  q('b').textContent=angle+'　/　'+label
  nodes.forEach(m=>m.setAttribute('aria-pressed',String(m===n)))
  rs.value=54;rs.oninput()}
 q('nav').append(n);return n
})
nodes[0].click()
</script></html>`)
