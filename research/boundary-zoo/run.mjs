import fs from 'node:fs';
import assert from 'node:assert/strict';
import {performance} from 'node:perf_hooks';
import {samples,symbols,toDxf} from './samples.mjs';
import {boundaryFaces,selectBoundary} from './prototype.mjs';
import {polygonizeFaces} from '../../js/polygonize.js';
import {classifySymbol} from '../../js/symdict.js';
const root=new URL('./',import.meta.url);fs.mkdirSync(new URL('generated/',root),{recursive:true});
const rounded=x=>+x.toFixed(6),areas=F=>F.map(f=>rounded(f.area)).sort((a,b)=>a-b);
function score(actual,expected) {const used=new Set();let tp=0;for(const x of expected){const k=actual.findIndex((y,i)=>!used.has(i)&&Math.abs(x-y)<=0.01);if(k>=0){used.add(k);tp++;}}return{tp,fp:actual.length-tp,fn:expected.length-tp,areaError:rounded(Math.abs(actual.reduce((a,b)=>a+b,0)-expected.reduce((a,b)=>a+b,0)))};}
const rows=samples.map(s=>{
 const expected=s.expectedAreas.slice().sort((a,b)=>a-b),out={id:s.id,expected};
 for(const mode of ['currentPolygonizer','heuristic','explicit']){
  const run=()=>mode==='currentPolygonizer'?polygonizeFaces(s.segs):boundaryFaces(s,mode).faces;
  for(let i=0;i<3;i++)run();const times=[];let F;for(let i=0;i<21;i++){const t=performance.now();F=run();times.push(performance.now()-t);}times.sort((a,b)=>a-b);
  const actual=areas(F);out[mode]={areas:actual,...score(actual,expected),medianMs:rounded(times[10]),p95Ms:rounded(times[19])};
 }
 fs.writeFileSync(new URL(`generated/${s.id}.dxf`,root),toDxf(s));
 const {roles,...publicShape}=s;fs.writeFileSync(new URL(`generated/${s.id}.json`,root),JSON.stringify(s,null,2));
 return out;
});
const symbolRows=symbols.map(x=>{const before=classifySymbol(x.feature),after=classifySymbol(structuredClone(x.feature));assert.deepEqual(after,before);return{id:x.id,result:before.result,category:before.category,unchanged:true};});
const summary={componentOnly:true,areaMatchToleranceM2:0.01,timing:{warmup:3,repeats:21,clock:'performance.now',unit:'ms'},rows,symbolRows};
fs.writeFileSync(new URL('results.json',root),JSON.stringify(summary,null,2));
console.log(JSON.stringify(summary,null,2));
