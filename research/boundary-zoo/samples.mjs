// Invented geometry only; SI metres. No customer drawings or expected values.
const rect=(x,y,w,h)=>[[x,y,x+w,y],[x+w,y,x+w,y+h],[x+w,y+h,x,y+h],[x,y+h,x,y]];
const arc=(cx,cy,r,a0,a1,n=24)=>Array.from({length:n},(_,i)=>{const a=a0+(a1-a0)*i/n,b=a0+(a1-a0)*(i+1)/n;return[cx+r*Math.cos(a),cy+r*Math.sin(a),cx+r*Math.cos(b),cy+r*Math.sin(b)];});
function sample(id,sets,areas,extra={}) {const segs=[],roles=[];for(const [role,ss] of sets)for(const s of ss){segs.push([...s,0]);roles.push(role);}return{id,segs,roles,expectedAreas:areas,texts:[],...extra};}
const room=rect(0,0,6,4);
const gap=g=>[[0,0,2,0],[2+g,0,6,0],...room.slice(1)];
export const samples=[
 sample('plain-room',[['wall',room]],[24]),
 sample('table-island',[['wall',room],['furniture',rect(1,1,2,1)]],[24]),
 sample('column-hole',[['wall',room],['column',rect(1,1,0.5,0.5)]],[23.75]),
 sample('retained-counter',[['wall',room],['retained-counter',rect(1,1,2,1)]],[22]),
 sample('dimension-crossing',[['wall',room],['dimension',[[0,2,6,2],[0,1.9,0,2.1],[6,1.9,6,2.1]]]],[24],{texts:[{t:'6000',x:3,y:2.15}]}),
 sample('door-swing',[['wall',room],['door-symbol',[[0,0,0.9,0],...arc(0,0,0.9,0,Math.PI/2)]]],[24]),
 sample('two-rooms',[['wall',room.concat([[3,0,3,4]])]],[12,12]),
 sample('gap-20mm',[['wall',gap(0.02)]],[24],{gapTolerance:0.03}),
 sample('gap-300mm-open',[['wall',gap(0.3)]],[],{gapTolerance:0.03}),
 sample('door-opening-900mm',[['wall',gap(0.9)],['door-symbol',arc(2,0,0.9,0,Math.PI/2)]],[24],{doorClosures:[[2,0,2.9,0]]}),
 sample('many-tables',[['wall',room],['furniture',Array.from({length:12},(_,i)=>rect(0.3+(i%4)*1.4,0.3+Math.floor(i/4)*1.1,0.8,0.6)).flat()]],[24]),
 sample('thin-wall-60mm',[['wall',room.concat([[2.97,0,2.97,4],[3.03,0,3.03,4]])]],[11.88,11.88],{ignoreNarrowWalls:true}),
];
// Classifier component controls, not a claim of end-to-end symbol detection.
export const symbols=[
 {id:'washbasin',feature:{short:500,long:600,arcShare:0.5,closed:true,innerClosed:true,dividers:null}},
 {id:'chair',feature:{short:545,long:571,arcShare:0.85,closed:true,innerClosed:false,dividers:null}},
 {id:'ambiguous-wc-basin',feature:{short:440,long:560,arcShare:0.5,closed:true,innerClosed:true,dividers:null}},
];
export function toDxf(s) {
 const pairs=['0','SECTION','2','HEADER','9','$INSUNITS','70','6','0','ENDSEC','0','SECTION','2','ENTITIES'];
 s.segs.forEach((v,i)=>pairs.push('0','LINE','8',s.roles[i], '10',String(v[0]),'20',String(v[1]),'11',String(v[2]),'21',String(v[3])));
 s.texts.forEach(t=>pairs.push('0','TEXT','8','text','10',String(t.x),'20',String(t.y),'40','0.15','1',t.t));
 pairs.push('0','ENDSEC','0','EOF');return pairs.join('\n')+'\n';
}
