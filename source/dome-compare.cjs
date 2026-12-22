// A self-contained comparison sheet. All images are unedited WebGL readbacks.
const fs=require('fs'),prefix=process.env.W+'/',d='../全天云境/'
const cuts=[['b2','风吹约 10 分钟','68°'],['a68','东偏北','68°'],['a137','东南','137°'],['a48','东北','48°'],['a90','抬头','仰角 69°'],['b7','风吹 1 小时 50 分','68°']]
const groups=cuts.map(([k,item,angle])=>[item,angle,...['v8','e9'].map(x=>'data:image/jpeg;base64,'+fs.readFileSync(prefix+x+k+'.jpg').toString('base64'))])
const links=[['sky','东偏北　68°'],['sky137','东南　137°'],['sky48','东北　48°']].map(([key,label])=>'<a href="https://guilin-swan-lake-walk.corallark14.chatgpt.site/#'+key+'"><img alt="'+label+'" src="data:image/jpeg;base64,'+fs.readFileSync(prefix+'deployed/m-'+key+'.jpg').toString('base64')+'">'+label+'</a>').join('')
fs.writeFileSync(d+'天鹅湖_云层对照.html',`<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>桂海晴岚 · 天鹅湖云层对照</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#0e1e28;color:#e9f3fc;font:15px/1.6 "PingFang SC",sans-serif}main{max-width:1260px;width:92%;margin:4vh auto}header,footer,nav{display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap}nav{justify-content:flex-start;margin-block:22px 14px;gap:8px}
h1{font:600 clamp(23px,3vw,35px) "Songti SC",serif;margin:0;letter-spacing:.05em}small{font-size:14px;letter-spacing:.06em;color:#bdd7e2}button{font:inherit;font-size:14px;cursor:pointer;color:#d7e6ed;border-radius:50px;border:1px solid #406071;background:none;padding:5px 14px}button[aria-pressed=true]{background:#e3f0ee;border-color:#e3f0ee;color:#132d34}button:hover{border-color:#92d4eb}
figure{position:relative;aspect-ratio:16/9;overflow:hidden;background:#112737;border-radius:10px;margin:0;--x:54%;user-select:none}img{display:block;width:100%;position:absolute;inset:0}#old{clip-path:inset(0 calc(100% - var(--x)) 0 0)}i{position:absolute;top:0;left:var(--x);height:100%;width:2px;background:white;box-shadow:0 0 6px #17445a52}i:after{content:'‹　›';position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);background:#f1f8fd;color:#0f2b3d;font:20px/42px sans-serif;text-align:center;width:42px;border-radius:50%}figure span{position:absolute;bottom:12px;left:12px;border-radius:5px;background:#102838bb;color:white;padding:4px 9px;font-size:13px}figure span+span{left:auto;right:12px}input{position:absolute;inset:0;width:100%;height:100%;margin:0;opacity:0;cursor:ew-resize}figure:focus-within{outline:2px solid #bff2ee}footer{margin:12px 0 22px;font-size:14px;color:#d6e4eb}p{color:#aabfc9;max-width:64em;margin:.5em 0}a{color:#c0e8ef}b{font-weight:500} @media(max-width:680px){main{width:94%}body{font-size:14px}nav{margin:14px 0}button{font-size:13px;padding:4px 10px}figure span{font-size:10px;bottom:6px;padding:2px 6px}i:after{font-size:14px;line-height:28px;width:28px}}
section{display:grid;grid-template-columns:repeat(3,1fr);gap:2%;margin:0 auto 48px;max-width:940px}section img{border-radius:8px;width:100%;position:static;margin-bottom:.6em}section a{font-size:clamp(11px,1.65vw,15px);text-align:center;text-decoration:none}section a:hover img{outline:1px solid white}h2{margin:36px 0 2px;font:600 24px "Songti SC",serif}h2+p{margin-bottom:20px}
</style><main><header><h1>桂海晴岚 · 天鹅湖云层对照</h1><small>西岸水边　 /　 桂林 15:08</small></header>
<nav aria-label="选择相同机位的网页画面"></nav>
<figure><img id="now" alt="新版体积云"><img id="old" alt="旧版天穹高云"><span>旧版</span><span>新版</span><i></i><input aria-label="对照分界线" type="range" min="0" max="100" value="54" step=".1"></figure>
<footer><b></b><div>左右拖动分界线，可用方向键微调</div></footer>
<p>两侧均为网页渲染画面。测试将日照固定在 2026 年 12 月 20 日 15:08，给两个版本相同的风场与镜头。长时间测试采用加速推进，分别累计约 10 分钟和 1 小时 50 分钟的风场位移。</p>
<p>先把分界线拖到右边，观察画面中间偏左的竖向白纹。再向左拖，看新版厚云的灰蓝色底部和薄边。点击上方按钮可检查其他方向。</p>
<p><a href="https://guilin-swan-lake-walk.corallark14.chatgpt.site/#sky">进入网页漫步</a>　 ·　 <a href="天鹅湖_环视与风动.mp4">看 60 秒环视</a></p>
<h2>沿湖看云</h2><p>线上版的三个竖屏机位，按截图中的方向估算。点击画面，进入对应的 15:08 预览。</p>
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
