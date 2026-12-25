// Research only. Input is legacy.readWithFixtures output in metres.
// Keep original faces and fixtures intact. Return review candidates separately.
const key = (x,y) => x+','+y;
const inside = (b,x,y) => x>b[0] && y>b[1] && x<b[2] && y<b[3];
const disjoint = (a,b) => a[2]<b[0] || b[2]<a[0] || a[3]<b[1] || b[3]<a[1];
const near = (a,b) => Math.abs(a.cx-b.cx)<.025 && Math.abs(a.cy-b.cy)<.025;

// Only isolated cycles with exactly two incident edges at each vertex.
function rings(segs) {
  const adj=new Map(), points=new Map();
  for(const [x,y,u,v] of segs) {
    const a=key(x,y), b=key(u,v);
    points.set(a,[x,y]); points.set(b,[u,v]);
    for(const [i,j] of [[a,b],[b,a]]) {
      if(!adj.has(i)) adj.set(i,[]);
      adj.get(i).push(j);
    }
  }
  const seen=new Set(), out=[];
  for(const start of adj.keys()) {
    if(seen.has(start)) continue;
    const p=[];
    let prev, cur=start;
    while(!seen.has(cur) && adj.get(cur).length===2) {
      seen.add(cur); p.push(points.get(cur));
      const next=adj.get(cur).find(k=>k!==prev);
      if(next===undefined) break;
      prev=cur; cur=next;
    }
    if(cur!==start || p.length<4 || p.length>256) continue;
    const X=p.map(q=>q[0]), Y=p.map(q=>q[1]);
    const b=[Math.min(...X),Math.min(...Y),Math.max(...X),Math.max(...Y)];
    const w=b[2]-b[0], h=b[3]-b[1], cx=b[0]+w/2, cy=b[1]+h/2;
    const rect=p.length===4 && p.every(([x,y],i)=>{
      const [u,v]=p[(i+1)%4]; return x===u || y===v;
    });
    const oval=p.length>=16 && p.every(([x,y],i)=>{
      const [u,v]=p[(i+1)%p.length];
      return Math.abs(Math.hypot(2*(x-cx)/w,2*(y-cy)/h)-1)<.035 &&
        Math.hypot((x-u)/w,(y-v)/h)<.22;
    });
    if(rect || oval) out.push({b,w,h,cx,cy,rect,oval});
  }
  return out;
}

import {dimSegs} from '../../js/dimline.js';

function box(f) {
  if(f.poly.length!==4 || f.holes?.length) return;
  const r=rings(f.poly.map((p,j)=>[...p,...f.poly[(j+1)%4]]))[0];
  return r?.rect ? r.b : undefined;
}
const matches=(a,b)=>a && b && a.every((v,i)=>Math.abs(v-b[i])<=.031);

// A dimension must span the common edge and have separate short ticks at both ends.
function splitByDimension(segs,texts,faces) {
  if(faces.length!==2 || faces.some(f=>f.name || !box(f)) || segs.length>500 ||
     segs.some(([x,y,u,v])=>Math.hypot(x-u,y-v)>100)) return false;
  for(const i of dimSegs(segs,texts)) {
    const [x,y,u,v]=segs[i];
    if(x!==u && y!==v) continue;
    const swap=x===u;
    const align=([a,b,c,d])=>swap?[b,a,d,c]:[a,b,c,d];
    const [a,h,c]=align(segs[i]), low=Math.min(a,c), high=Math.max(a,c);
    const ticks=[low,high].every(end=>segs.some(s=>{
      const [l,m,r,n]=align(s);
      return l===end && r===end && (m-h)*(n-h)<0 && Math.abs(m-n)<=.35;
    }));
    if(!ticks) continue;
    const [top,bottom]=faces.map(f=>align(box(f))).sort((a,b)=>a[1]-b[1]);
    if([top,bottom].every(b=>Math.abs(b[0]-low)<.05 && Math.abs(b[2]-high)<.05)
      && Math.abs(top[3]-h)<.05 && Math.abs(bottom[1]-h)<.05) return true;
  }
  return false;
}

export function propose({allSegs=[],texts=[],plan,fixtures=[]}) {
  const cuts=[], additions=[], areas=plan.faces.map(f=>f.area);
  if(allSegs.length>20000) return {cuts,additions,areas,skipped:true};
  const loops=rings(allSegs);
  for(const r of loops) {
    const {b,w,h,rect,oval}=r;
    const short=Math.min(w,h), long=Math.max(w,h);
    if(short<.2 || long>3) continue;
    const labels=texts.filter(t=>inside(b,t.x,t.y));
    if(labels.length!==1) continue;
    const {x,y,t}=labels[0];
    if(Math.abs(x-r.cx)>.3*w || Math.abs(y-r.cy)>.3*h) continue;
    if(oval && /^(洗面器|手洗器)$/.test(t) && short>=.32 && short<=.62 && long>=.45 && long<=.85) {
      const inner=loops.filter(q=>q.oval && near(q,r) &&
        q.w/w>.4 && q.w/w<.86 && q.h/h>.4 && q.h/h<.86);
      if(inner.length===1 && [...fixtures,...additions].every(f=>f.b && disjoint(f.b,b)))
        additions.push({t:'basin',b});
      continue;
    }
    const column=/^(柱|既存柱)$/.test(t) && long<=1.2 && long/short<=2;
    const fixed=/^(既存受付カウンター|残置カウンター)$/.test(t) && short<=1.2 && long>=1;
    if(!rect || !(column || fixed)) continue;
    // Reject touching/crossing lines, interior detail and partial overlaps.
    const local=allSegs.filter(([x,y,u,v])=>!disjoint(b,[Math.min(x,u),Math.min(y,v),Math.max(x,u),Math.max(y,v)]));
    if(local.length!==4 || fixtures.some(f=>!f.b || !disjoint(f.b,b))) continue;
    // Restrict to simple rectangular parent rooms. Avoid double deductions.
    const parents=plan.faces.flatMap((f,i)=>{
      const bounds=box(f);
      if(!bounds || !inside(bounds,b[0],b[1]) || !inside(bounds,b[2],b[3])) return [];
      // Raster area and displayed vertices differ. Require a matching outer
      // source rectangle and evidence that its area still includes this island.
      const outer=loops.filter(q=>q.rect && matches(bounds,q.b));
      if(outer.length!==1) return [];
      const delta=outer[0].w*outer[0].h-f.area;
      return delta>=-.01 && delta<Math.min(.2,w*h*.6) ? [i] : [];
    });
    if(parents.length!==1) continue;
    const i=parents[0];
    const others=plan.faces.flatMap((_,j)=>j===i?[]:[j]);
    if(others.length>1 || others.some(j=>!matches(box(plan.faces[j]),b) ||
        plan.faces[j].name!==t || Math.abs(plan.faces[j].area-w*h)>.03)) continue;
    if(areas[i]-w*h<1) continue;
    cuts.push({i,b,t,area:w*h,duplicate:others[0]}); areas[i]-=w*h;
  }
  const merge=!cuts.length && splitByDimension(allSegs,texts,plan.faces);
  const omitted=new Set(cuts.map(c=>c.duplicate));
  return {cuts,additions,merge,areas:merge?[areas[0]+areas[1]]:areas.filter((_,i)=>!omitted.has(i))};
}
