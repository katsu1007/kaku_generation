// Experimental boundary-set policy. Not imported by production code.
// Based only on public command behaviour, no Autodesk/Zoo source code.
import { polygonizeFaces, innerWidth, overlapArea } from '../../js/polygonize.js';
import { furnitureLines } from '../../js/lineroles.js';
import { dimSegs } from '../../js/dimline.js';
export function selectBoundary(s,mode='explicit') {
 const off=new Set(mode==='heuristic'?[...furnitureLines(s.segs),...dimSegs(s.segs,s.texts)]:[]);
 if(mode==='explicit')s.roles.forEach((r,i)=>{if(['furniture','dimension','door-symbol'].includes(r))off.add(i);});
 const segs=s.segs.filter((_,i)=>!off.has(i)).map(v=>v.slice());
 // Collinear endpoint gaps only; a known door closure is separate from tolerance.
 const bridges=[];const eps=1e-6,tol=s.gapTolerance||0;
 const ends=segs.flatMap((v,i)=>[[v[0],v[1],i],[v[2],v[3],i]]);
 if(tol>0)for(let i=0;i<ends.length;i++)for(let j=i+1;j<ends.length;j++){
  const a=ends[i],b=ends[j],d=Math.hypot(a[0]-b[0],a[1]-b[1]);if(a[2]===b[2]||d<=eps||d>tol)continue;
  const A=segs[a[2]],B=segs[b[2]],ux=(b[0]-a[0])/d,uy=(b[1]-a[1])/d;
  const parallel=v=>Math.abs(ux*(v[3]-v[1])-uy*(v[2]-v[0]))<eps;
  const loose=p=>ends.filter(q=>Math.hypot(p[0]-q[0],p[1]-q[1])<eps).length===1;
  if(parallel(A)&&parallel(B)&&loose(a)&&loose(b))bridges.push([a[0],a[1],b[0],b[1]]);
 }
 if(mode==='explicit')bridges.push(...(s.doorClosures||[]));
 return {segs:segs.concat(bridges),removed:[...off],bridges,original:s.segs};
}
export function boundaryFaces(s,mode='explicit') {
 const selected=selectBoundary(s,mode);
 const faces=polygonizeFaces(selected.segs).filter(f=>!s.ignoreNarrowWalls||innerWidth(f.poly,f.holes)>=0.04);
 if(mode!=='explicit')return{faces,...selected};
 // Small nested column/counter rings are obstacles, not separate floor rooms.
 // Membership is explicit sample metadata, NOT a learned/automatic classifier.
 const obstacles=s.segs.filter((_,i)=>['column','retained-counter'].includes(s.roles[i]));
 const obstacleFaces=polygonizeFaces(obstacles);
 const kept=faces.filter(f=>!obstacleFaces.some(o=>Math.abs(o.area-f.area)<1e-6&&overlapArea(o.poly,f.poly)>f.area-1e-6));
 return{faces:kept,...selected};
}
