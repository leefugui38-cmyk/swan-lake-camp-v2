const {bundle,read,root,files}=require('./build.cjs')
const fs=require('node:fs'),path=require('node:path'),http=require('node:http')
const host='127.0.0.1'
const forecast=read('src/main.js').match(/const localForecast='(https:\/\/api\.open-meteo\.com\/[^']+)'/)[1]
let forecastPromise,expires=0
function weather(){
 if(!forecastPromise||Date.now()>=expires){
  expires=Date.now()+600000
  forecastPromise=fetch(forecast,{signal:AbortSignal.timeout(4500)})
   .then(r=>r.ok?r.json():null).then(j=>j?.current??null).catch(()=>null)
   .then(current=>{if(!current)expires=Date.now()+60000;return current})
 }
 return forecastPromise
}
async function serve(port,qa=false){
 const scripts=new Map()
 const srv=http.createServer(async(req,res)=>{
  res.setHeader('Cache-Control','no-store')
  try{
   const p=new URL(req.url,'http://localhost').pathname
   if(p==='/api/guilin'){
    const current=qa?null:await weather()
    res.setHeader('Content-Type','application/json')
    return res.end(JSON.stringify({epoch:Date.now(),current}))
   }
   if(p==='/'||p==='/index.html'){
    const {page,script,name}=await bundle(qa)
    scripts.set('/'+name,script)
    if(scripts.size>4)scripts.delete(scripts.keys().next().value)
    res.setHeader('Content-Type','text/html;charset=utf-8')
    return res.end(page)
   }
   if(scripts.has(p)){
    res.setHeader('Content-Type','application/javascript')
    return res.end(scripts.get(p))
   }
   if(p.startsWith('/data/')&&files.includes(p.slice(6))){
    const f=p.slice(6)
    res.setHeader('Content-Type',({'.jpg':'image/jpeg','.webp':'image/webp','.png':'image/png'})[path.extname(f)]||'application/octet-stream')
    return res.end(fs.readFileSync(path.join(root,'data',f)))
   }
   res.writeHead(p==='/favicon.ico'?204:404);res.end()
  }catch(e){console.error(e);res.writeHead(500);res.end('Build failed. Check the terminal.')}
 })
 await new Promise((yes,no)=>srv.once('error',no).listen(port,host,yes))
 const url='http://'+host+':'+srv.address().port+'/'
 console.log(url)
 return {srv,url}
}
module.exports=serve
if(require.main===module)serve(Number(process.env.PORT||18707)).catch(e=>{console.error(e);process.exitCode=1})
