// With the local game running, use: node tools/check-walking-layers.cjs <url> [output-directory]
// Requires Playwright and pngjs. CHROME_PATH can point to an installed Chromium executable.
const {chromium}=require('playwright');
const {PNG}=require('pngjs');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const path=require('node:path');
const url=new URL(process.argv[2] || 'http://127.0.0.1:8798/');
url.searchParams.set('survey-test','');
const output=process.argv[3];
const routes=[
  {site:0,name:'西岸沙坑',heading:90,side:'a',length:15},
  {site:1,name:'北岸草地',heading:180,side:'a',length:12},
  {site:2,name:'东南石岸',heading:295,side:'d',length:10}
];

function difference(first,second){
  const a=PNG.sync.read(first),b=PNG.sync.read(second);
  let total=0;
  for(let k=0;k<a.data.length;k+=4)
    for(let c=0;c<3;c++)total+=Math.abs(a.data[k+c]-b.data[k+c]);
  return total/(a.width*a.height*3);
}

async function walk(page,key,distance){
  await page.evaluate(distance=>{
    const start=surveyTest.state();
    window.walkResult=null;
    surveyTest.frame=state=>{
      if(state.inLake)throw Error('角色进入水面');
      const travelled=Math.hypot(state.x-start.x,state.n-start.n);
      if(travelled>=distance){
        window.walkResult=travelled;
        window.dispatchEvent(new KeyboardEvent('keyup',{code:window.walkCode}));
        surveyTest.frame=()=>{};
      }
    };
  },distance);
  await page.evaluate(key=>{window.walkCode='Key'+key.toUpperCase();},key);
  await page.keyboard.down(key);
  try{await page.waitForFunction(()=>window.walkResult!==null,null,{timeout:30000});}
  finally{await page.keyboard.up(key);}
  return page.evaluate(()=>window.walkResult);
}

async function main(){
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH, args:['--enable-unsafe-swiftshader']});
  try{
    const page=await browser.newPage({viewport:{width:1000,height:640}});
    const errors=[],panoramas=[];
    page.on('pageerror',error=>errors.push(error.message));
    page.on('console',message=>{if(message.type()==='error')errors.push(message.text());});
    page.on('request',request=>{if(/\/surround\/\d+\.webp/.test(request.url()))panoramas.push(request.url());});
    await page.goto(url.href);
    await page.waitForFunction(()=>window.surveyTest);
    if(output)await fs.mkdir(output,{recursive:true});
    for(const r of routes){
      await page.locator('#miniBtn').click();
      await page.locator('.dest').nth(r.site).click();
      await page.evaluate(yaw=>surveyTest.heading(yaw*Math.PI/180),r.heading);
      await page.waitForTimeout(700);
      const start=await page.evaluate(()=>surveyTest.state());
      const canvas=await page.locator('#land').boundingBox();
      // HUD-free upper sky strip. Waves, grass and the avatar may legitimately animate at rest.
      const clip={x:Math.round(canvas.x+.35*canvas.width),y:Math.round(canvas.y+.06*canvas.height),
                  width:Math.round(canvas.width*.30),height:Math.round(canvas.height*.10)};
      if(output && r.site===0)await page.evaluate(()=>{
        const stream=document.querySelector('#land').captureStream(30);
        const type=MediaRecorder.isTypeSupported('video/mp4;codecs=avc1.42001E')?'video/mp4;codecs=avc1.42001E':'video/webm';
        const recorder=new MediaRecorder(stream,{mimeType:type,videoBitsPerSecond:4500000}),parts=[];
        recorder.ondataavailable=e=>{if(e.data.size)parts.push(e.data);};
        window.endWalkVideo=()=>new Promise(resolve=>{
          recorder.onstop=async()=>{
            stream.getTracks().forEach(t=>t.stop());
            const reader=new FileReader();
            reader.onload=()=>resolve({type,data:reader.result.split(',')[1]});
            reader.readAsDataURL(new Blob(parts,{type}));
          };
          recorder.stop();
        });
        recorder.start();
      });
      let outward;
      if(r.site===0){
        // A misregistered canopy used to cross this patch of open sky at 8 m.
        const skyPatch={x:Math.round(canvas.x+.80*canvas.width),y:Math.round(canvas.y+.045*canvas.height),
                        width:Math.round(canvas.width*.17),height:Math.round(canvas.height*.12)};
        const shot=()=>page.screenshot({clip:skyPatch,style:'#game > :not(#land){visibility:hidden!important}'});
        const initial=await shot();
        const first=await walk(page,r.side,8);
        const delta=difference(initial,await shot());
        assert(delta<7,'西岸横移时天空出现近景遮挡 '+delta);
        outward=first+await walk(page,r.side,r.length-first);
      }else outward=await walk(page,r.side,r.length);
      await page.waitForTimeout(850);
      const still=await page.screenshot({clip});
      await page.waitForTimeout(850);
      const stillDelta=difference(still,await page.screenshot({clip}));
      assert(stillDelta<1.5,r.name+' 停步后天空仍发生变化 '+stillDelta);
      await walk(page,r.side==='a'?'d':'a',outward-.18);
      const end=await page.evaluate(()=>surveyTest.state());
      const closure=Math.hypot(end.x-start.x,end.n-start.n);
      assert(closure<.65,r.name+' 原路折返偏差 '+closure);
      if(output && r.site===0){
        const {data,type}=await page.evaluate(()=>window.endWalkVideo());
        await fs.writeFile(path.join(output,'西岸横移与折返.'+(type.startsWith('video/mp4')?'mp4':'webm')),Buffer.from(data,'base64'));
      }
      console.log(r.name,JSON.stringify({outwardMetres:+outward.toFixed(2),returnErrorMetres:+closure.toFixed(2),stoppedSkyDelta:+stillDelta.toFixed(3)}));
    }
    assert.deepEqual(errors,[],'浏览器渲染错误');
    assert.deepEqual(panoramas,[],'走动时重新加载了拍摄站全景');
  }finally{await browser.close();}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
