const fs=require('fs'),zlib=require('zlib'),esbuild=require('esbuild');
process.chdir(__dirname);
const source=f=>fs.readFileSync(f,'utf8'),b64=f=>fs.readFileSync(f).toString('base64');
let tags='';
for(let [id,f] of Object.entries({model:'../Web/WestBank.glb',grid:'terrain.bin',field:'field.bin',sky:'maps/north-sky.jpg',ripples:'lake-normal.webp',clouds:'canopy-volume.bin',canopy:'shore-canopy.json',sprigs:'maps/sprigs.png'})){
 let buf=fs.readFileSync(f);if(id==='model')buf=require('./shore-pack.cjs')(buf);if(id==='clouds')buf=Buffer.concat([buf,fs.readFileSync('clouds/qinglan.bin'),fs.readFileSync('clouds/cirros.bin')]);if(['grid','model','field','clouds','canopy'].includes(id))buf=zlib.gzipSync(buf,{level:8});tags+='<script id="data-'+id+'" type="application/octet-stream">'+buf.toString('base64')+'</script>';
}
for(let n of [9788,9793,9794,9796,9803,9805,9883,9791,9799,9807,9808,9809,9810,9814,9853,9869,9877,9878,9823,9842])tags+='<script id="data-'+n+'" type="application/octet-stream">'+b64('photos/'+n+'.jpg')+'</script>';
let code=esbuild.buildSync({entryPoints:['main.js'],outfile:'runtime.js',format:'iife',bundle:true,target:'es2020',write:false,minify:true,nodePaths:(process.env.NODE_PATH||'').split(':'),legalComments:'inline'}).outputFiles[0].text;
fs.writeFileSync('../Web/index.html',source('page.html')+tags+'<script>/*'+source('three-LICENSE.txt')+'*/\n'+code.replace(/<\/script/ig,'<\\/script')+'</script></body></html>');
