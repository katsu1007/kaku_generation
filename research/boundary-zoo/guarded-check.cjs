const {chromium}=require('playwright');
const fs=require('node:fs'), path=require('node:path'), assert=require('node:assert/strict');
(async()=>{
  const {samples,toDxf}=await import('./samples.mjs');
  const basin=require('./generated/synthetic-labelled-basin.json');
  const label=(t,x=2,y=2)=>({t,x,y});
  const cases=[...samples];
  function add(id,base,texts,expectedAreas=base.expectedAreas,expectedEquipment=[],segs=base.segs){
    cases.push({id,segs,texts,expectedAreas,expectedEquipment});
  }
  add('column-text',samples[2],[label('柱',1.25,1.25)]);
  add('counter-text',samples[3],[label('残置カウンター',2,1.5)]);
  add('table-text',samples[1],[label('テーブル',2,1.5)]);
  add('column-removal',samples[2],[label('撤去柱',1.25,1.25)],[24]);
  add('column-offset',samples[2],[label('柱',1.9,1.25)]);
  add('column-conflict',samples[2],[label('柱',1.25,1.25),label('撤去',1.35,1.25)],[24]);
  add('column-crossing',samples[2],[label('柱',1.25,1.25)],undefined,[],[...samples[2].segs,[.8,1.25,1.7,1.25,0]]);
  add('basin',basin,basin.texts,[24],basin.expectedEquipment);
  add('basin-shift',basin,[label('洗面器',3,2.5)],[24],[{t:'basin',b:[2.7,2.25,3.3,2.75]}],
    basin.segs.map(([x,y,u,v,k],i)=>i<4?[x,y,u,v,k]:[x+1,y+.5,u+1,v+.5,k]));
  add('basin-unlabelled',basin,[],[24],basin.expectedEquipment);
  add('oval-chair',basin,[label('椅子')],[24]);
  add('single-oval',basin,[label('洗面器')],[24],[],basin.segs.slice(0,44));
  add('text-only',samples[0],[label('洗面器')]);
  add('oval-offset',basin,[label('洗面器',2.8,2)],[24]);
  add('wall-number',samples[6],[label('4000',3.1,2)]);
  add('wrong-length',samples[4],[label('5000',3,2.15)],[12,12]);
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM||'/usr/bin/chromium',args:['--no-sandbox']});
  try {
    const p=await browser.newPage();
    await p.route('**/*',r=>new URL(r.request().url()).hostname==='127.0.0.1'?r.continue():r.abort());
    await p.goto('http://127.0.0.1:8766/engine-local.html');
    const rows=[];
    for(const s of cases){
      // Remove all semantic layer names. Pass neither sample IDs nor answers to detector.
      const dxf=toDxf({...s,roles:s.segs.map(()=>'0')});
      const row=await p.evaluate(async dxf=>{
        const {readWithFixtures}=await import('/js/legacy.js');
        const {propose}=await import('/research/boundary-zoo/guarded.mjs');
        const t=performance.now();
        let o; try { o=await readWithFixtures(new File([dxf],'test.dxf')); } catch(e) {
          if(!String(e).includes('区画が見つかりません')) throw e;
          return {noRoom:true,readMs:performance.now()-t,extraMs:0,areas:[],fixtures:[],trial:{areas:[],cuts:[],additions:[]}};
        }
        const readMs=performance.now()-t;
        const before=JSON.stringify([o.plan,o.allSegs,o.texts,o.fixtures]);
        const trial=propose(o);
        const times=[];
        for(let i=0;i<7;i++){
          const t=performance.now();
          for(let j=0;j<100;j++) propose(o);
          times.push((performance.now()-t)/100);
        }
        if(before!==JSON.stringify([o.plan,o.allSegs,o.texts,o.fixtures])) throw Error('mutated input');
        if(trial.additions.length && propose({...o,fixtures:[...o.fixtures,...trial.additions]}).additions.length) throw Error('duplicate');
        return {readMs,extraMs:times.sort((a,b)=>a-b)[3],areas:o.plan.faces.map(f=>f.area),fixtures:o.fixtures,trial};
      },dxf);
      rows.push({id:s.id,expected:s.expectedAreas,devices:s.expectedEquipment||[],...row});
      console.log(s.id,row.areas,row.trial.areas,row.fixtures.length,row.trial.additions.length);
    }
    const median=a=>a.sort((a,b)=>a-b)[Math.floor(a.length/2)];
    function score(trial){
      let tp=0,fp=0,fn=0,roomCountMismatch=0,error=0;
      for(const r of rows){
        const areas=trial?r.trial.areas:r.areas;
        if(areas.length!==r.expected.length) roomCountMismatch++;
        const sum=a=>a.reduce((s,x)=>s+x,0);
        error+=Math.abs(sum(areas)-sum(r.expected));
        const missing=[...r.devices];
        for(const f of [...r.fixtures,...(trial?r.trial.additions:[])]){
          const i=missing.findIndex(d=>d.t===f.t && d.b.every((v,k)=>Math.abs(v-f.b[k])<.03));
          if(i<0) fp++; else {tp++; missing.splice(i,1);}
        }
        fn+=missing.length;
      }
      return {tp,fp,fn,roomCountMismatch,meanAbsoluteTotalAreaError:error/rows.length};
    }
    const summary={current:score(false),candidate:score(true),readMedianMs:median(rows.map(r=>r.readMs)),extraMedianMs:median(rows.map(r=>r.extraMs))};
    console.log(summary);
    fs.writeFileSync(path.join(__dirname,'guarded-results.json'),JSON.stringify({summary,rows},null,2));
    assert.deepEqual(rows.filter(r=>r.noRoom).map(r=>r.id),['gap-300mm-open']);
    assert.deepEqual(rows.filter(r=>r.trial.merge).map(r=>r.id),['dimension-crossing']);
    assert.deepEqual(rows.filter(r=>r.trial.cuts.length).map(r=>r.id),['column-text','counter-text']);
    assert.deepEqual(rows.filter(r=>r.trial.additions.length).map(r=>r.id),['basin','basin-shift']);
    assert.ok(summary.candidate.fp<=summary.current.fp && summary.candidate.fn<summary.current.fn);
    assert.ok(summary.candidate.meanAbsoluteTotalAreaError<summary.current.meanAbsoluteTotalAreaError);
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
