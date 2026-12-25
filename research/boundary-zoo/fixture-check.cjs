const {chromium}=require('playwright');const fs=require('fs');const path=require('path');
(async()=>{
 const {samples,toDxf}=await import('./samples.mjs');const {selectBoundary}=await import('./prototype.mjs');
 const oval=(cx,cy,rx,ry,n=40)=>Array.from({length:n},(_,i)=>{const a=i/n*Math.PI*2,c=(i+1)/n*Math.PI*2;return[cx+rx*Math.cos(a),cy+ry*Math.sin(a),cx+rx*Math.cos(c),cy+ry*Math.sin(c),0];});
 const base=samples[0];const device={...base,id:'synthetic-labelled-basin',segs:base.segs.concat(oval(2,2,.3,.25),oval(2,2,.2,.15)),roles:base.roles.concat(Array(80).fill('equipment')),texts:[{t:'洗面器',x:2,y:2}],expectedEquipment:[{t:'basin',b:[1.7,1.75,2.3,2.25]}]};
 const cases=[{...base,expectedEquipment:[]},{...samples[1],expectedEquipment:[]},{...samples[5],expectedEquipment:[]},device];
 fs.writeFileSync(path.join(__dirname,'generated/synthetic-labelled-basin.dxf'),toDxf(device));fs.writeFileSync(path.join(__dirname,'generated/synthetic-labelled-basin.json'),JSON.stringify(device,null,2));
 const b=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM||'/usr/bin/chromium',args:['--no-sandbox']});const p=await b.newPage();
 await p.route('**/*',r=>new URL(r.request().url()).hostname==='127.0.0.1'?r.continue():r.abort());await p.goto((process.env.BASE||'http://127.0.0.1:8766')+'/engine-local.html');
 const rows=[];for(const s of cases){const row={id:s.id,expectedEquipment:s.expectedEquipment};
  // Same original stream is used for equipment in both policies, never filtered.
  for(const mode of ['current','dualStream'])row[mode]=await p.evaluate(async({dxf,id})=>{const {readWithFixtures}=await import('/js/legacy.js');const t=performance.now();try{const out=await readWithFixtures(new File([dxf],id+'.dxf'));return{ms:performance.now()-t,fixtures:out.fixtures,areas:out.plan.faces.map(f=>f.area)};}catch(e){return{error:String(e),ms:performance.now()-t}}},{dxf:toDxf(s),id:s.id});
  row.unchanged=JSON.stringify(row.current.fixtures)===JSON.stringify(row.dualStream.fixtures);rows.push(row);console.log(JSON.stringify(row));
 }
 await b.close();fs.writeFileSync(path.join(__dirname,'fixture-results.json'),JSON.stringify({scope:'legacy.readWithFixtures detector; no final app shape classification',repeats:1,rows},null,2));
})().catch(e=>{console.error(e);process.exit(1)});
