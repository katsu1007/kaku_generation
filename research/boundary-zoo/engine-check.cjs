// Headless local production embedded engine; synthetic DXF only.
const {chromium}=require('playwright');const fs=require('fs');const path=require('path');
(async()=>{
 const {samples,toDxf}=await import('./samples.mjs');const {selectBoundary}=await import('./prototype.mjs');
 const b=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM||'/usr/bin/chromium',args:['--no-sandbox']});
 const p=await b.newPage();await p.route('**/*',route=>new URL(route.request().url()).hostname==='127.0.0.1'?route.continue():route.abort());
 await p.goto((process.env.BASE||'http://127.0.0.1:8766')+'/engine-local.html');
 const result=[];
 for(const s of samples){const item={id:s.id,expected:s.expectedAreas};
  for(const mode of ['current','explicit']){
   const selected=selectBoundary(s),dxf=toDxf(mode==='current'?s:{...s,segs:selected.segs,roles:selected.segs.map(()=> 'wall')});
   item[mode]=await p.evaluate(async({dxf,id})=>{
    const times=[],outputs=[];let outcome;
    for(let i=0;i<8;i++){const t=performance.now();outcome=await KakuEngine.importFiles([new File([dxf],id+'.dxf')]);const ms=performance.now()-t;
     const P=KakuEngine.plan();if(i){times.push(ms);outputs.push((P?.faces||[]).map(f=>f.area).sort((a,b)=>a-b));}}
    times.sort((a,b)=>a-b);return{areas:outputs[0],stable:outputs.every(v=>JSON.stringify(v)===JSON.stringify(outputs[0])),medianMs:times[3],p95Ms:times[6],message:outcome.message};
   },{dxf,id:s.id});
  }result.push(item);console.log(JSON.stringify(item));
 }
 await b.close();fs.writeFileSync(path.join(__dirname,'engine-results.json'),JSON.stringify({scope:'embedded production engine DXF import, not final app postprocessing',warmup:1,repeats:7,order:'current then explicit for each sample; no randomization',rows:result},null,2));
})().catch(e=>{console.error(e);process.exit(1)});
