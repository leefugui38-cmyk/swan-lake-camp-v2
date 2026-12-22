const fs=require('fs'), path=require('path')
const root=path.join(process.env.W,'soft'),out=path.resolve(__dirname,'../云光精修')
const shots=[
 ['云缘透光','全天云境　·　东南 137°　/　15:08','9-137',62,39],
 ['低云阴影','湖岸风影　·　东偏北 68°　/　15:08','10-68',51,47],
 ['远处薄云','湖岸风影　·　东北 48°　/　15:08','10-48',43,57],
 ['夕阳逆光','湖岸风影　·　西岸望日　/　17:32','10-west',42,30]
].map(([name,caption,id,x,y])=>({name,caption,x,y,images:['orig','final'].map(prefix=>'data:image/png;base64,'+fs.readFileSync(path.join(root,prefix+id+'.png')).toString('base64'))}))
fs.writeFileSync(path.join(out,'天鹅湖_云层精修对照.html'),`<!doctype html>
<html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>天鹅湖 · 云层精修对照</title>
<style>
:root{color-scheme:dark;font-family:system-ui,"PingFang SC",sans-serif;color:#eef5f8;background:#0d1923}
*{box-sizing:border-box} body{margin:0;min-height:100dvh;display:grid;align-content:center}
main{padding:24px 0;margin:auto;width:min(94vw,1440px,calc((100dvh - 176px) * 1.778));min-width:min(94vw,700px)}
header,nav,footer,.zoom{display:flex;align-items:center;flex-wrap:wrap;gap:6px}
header,footer{justify-content:space-between;gap:14px}
h1{font:500 clamp(20px,2.2vw,32px)/1.4 "Songti SC",serif;letter-spacing:.08em;margin:0}
#caption,small{font-size:13px;letter-spacing:.04em;color:#b9ced9}
button{font:inherit;cursor:pointer;border-radius:22px;border:1px solid #94abc339;background:transparent;color:#d7e6ef;padding:7px 14px;font-size:14px}
button[aria-pressed=true]{background:#deedf4;color:#193145}
button:hover{border-color:#fff}
figure{position:relative;aspect-ratio:16/9;overflow:hidden;margin:17px 0;border-radius:12px;background:#1b2d3e;user-select:none;--p:50%}
.layer{inset:0;overflow:hidden;position:absolute}
img{display:block;width:100%;height:100%;object-fit:cover;transform:scale(var(--scale));transform-origin:var(--ox) var(--oy);pointer-events:none}
#old{clip-path:inset(0 calc(100% - var(--p)) 0 0)}
#bar{position:absolute;left:var(--p);width:2px;top:0;bottom:0;background:white;box-shadow:0 0 5px #1b293d42;transform:translateX(-50%)}
#bar:after{content:'‹　›';white-space:nowrap;position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:43px;text-align:center;height:43px;line-height:40px;font-size:18px;border:1px solid #fff;border-radius:100%;background:#101f31cc}
b{position:absolute;font-size:13px;letter-spacing:.08em;top:15px;padding:6px 12px;background:#112b42a6;border-radius:5px;font-weight:500}
b:first-of-type{left:15px}b:last-of-type{right:15px}
input{position:absolute;inset:0;margin:0;opacity:0;width:100%;height:100%;cursor:ew-resize;touch-action:pan-y}
figure:focus-within{outline:2px solid #8ae6ff;outline-offset:3px}
footer span{font-variant-numeric:tabular-nums}
@media(max-width:740px){main{width:94vw;padding:18px 0}figure{aspect-ratio:1.22}button{padding:7px 9px;font-size:13px}small{width:100%}header,footer{gap:12px}b{font-size:12px}}
</style>
<main>
<header><h1>天鹅湖 · 云层精修</h1><nav aria-label="机位"></nav></header>
<figure>
<div class="layer"><img id="after" alt="精修后"></div><div class="layer" id="old"><img id="before" alt="精修前"></div>
<div id="bar"></div><b>精修前</b><b>精修后</b><input id="slider" type="range" min="0" max="100" value="50" step=".1" aria-label="左右拖动对比云层">
</figure>
<footer><span id="caption"></span><small>同机位网页截图　·　拖动分界线对比</small>
<div class="zoom"><button data-scale="1">全景</button><button data-scale="2">2×</button><button data-scale="4">4×</button></div></footer>
</main>
<script>
const shots=${JSON.stringify(shots)},$=s=>document.querySelector(s),fig=$('figure'),range=$('input')
function place(){fig.style.setProperty('--p',range.value+'%')}
range.oninput=place
function select(i){
 const a=shots[i]
 $('#caption').textContent=a.caption
 for(const [key,v] of [['--ox',a.x],['--oy',a.y]])fig.style.setProperty(key,v+'%')
 $('#before').src=a.images[0];$('#after').src=a.images[1]
 document.querySelectorAll('nav button').forEach((b,k)=>b.setAttribute('aria-pressed',k===i))
 range.value=50;place()
}
shots.forEach(({name},i)=>{const el=document.createElement('button');el.textContent=name;el.onclick=()=>select(i);$('nav').append(el)})
const zoom=[...document.querySelectorAll('.zoom button')]
for(const b of zoom)b.onclick=()=>{fig.style.setProperty('--scale',b.dataset.scale);zoom.forEach(k=>k.setAttribute('aria-pressed',b===k))}
select(0);zoom[1].click()
</script></html>`)
