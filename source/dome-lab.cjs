/* Local renderer checks only. Ships no hooks. */
const fs=require('fs'),p=process.env.W+'/lab/'
fs.mkdirSync(p,{recursive:true})
const code=fs.readFileSync('share-build.cjs','utf8').replace('../dist/',p).replace(/^src=cut\(src,' window\.westTest=.*$/m,'').replace("||src.includes('westTest')","")
eval(code)
