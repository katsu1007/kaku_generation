# 図面から自動で入る行に、人が直した所が残る・コピーした行と消した行・階ごとの内訳・真ん中が抜けた部屋の描き方（2026-12-30 バグ探し）
# リポジトリの見本の図面だけを使う（お客さんの図面は要らない）。KAKU_URL でサーバーの場所を変えられる
import os, json
from playwright.sync_api import sync_playwright
U = os.environ.get('KAKU_URL', 'http://localhost:8765/'); bad = []
def ok(c, m, x=''):
    print(('OK  ' if c else 'NG  ') + m + ('' if c else f'　{x}'))
    if not c: bad.append(m)
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox']); pg = b.new_context(viewport={'width': 1300, 'height': 1000}, service_workers='block').new_page(); pg.set_default_timeout(8000)
    errs = []; pg.on('pageerror', lambda e: errs.append(str(e)[:300]))
    pg.goto(U); pg.wait_for_selector('#nt_ok'); pg.check('#nt_ok'); pg.click('#nt_go'); pg.wait_for_timeout(300)
    pg.evaluate("async()=>{const a=await import('./js/app.js');a.state.settings.introSeen=1;await a.saveSettings()}"); pg.goto(U); pg.wait_for_selector('#view button')
    pid = pg.evaluate("async()=>{const a=await import('./js/app.js');const p=a.newProject({name:'見本'});await a.flush();return p.id}")
    hop = lambda k: (pg.evaluate("h=>{location.hash=h}", f'#/p/{pid}/{k}'), pg.wait_for_timeout(400))
    L = lambda: pg.evaluate("async id=>{const a=await import('./js/app.js');return a.findProject(id).lines.map(l=>({id:l.id,n:l.name,q:l.qty,p:l.price,c:l.cost,f:l.fromFix||'',d:l.fromDemo||'',ok:!!l.ok,code:l.code||'',item:l.itemId}))}", pid)
    run = lambda js, *a: pg.evaluate("async([id,...A])=>{const a=await import('./js/app.js'),J=await import('./js/project.js'),C=await import('./js/calc.js'),F=await import('./js/floors.js'),p=a.findProject(id);const r=await(async()=>{" + js + "})();a.touch(p);return r}", [pid, *a])
    hop(2); pg.wait_for_selector('#dwgFile', state='attached'); pg.set_input_files('#dwgFile', 'tests/z3/01_complex_3ldk_plan.dxf')
    pg.wait_for_selector('#dwgFaces button', state='attached', timeout=90000); pg.wait_for_timeout(1200)
    pg.locator('[data-act=selRest]').first.click(); pg.wait_for_timeout(200); pg.locator('[data-act=mkEach]').first.click(); pg.wait_for_timeout(600)

    # 1. 器具を明細に入れる：選んだ品目・直した単価・品番が、もう一度入れても残る
    pg.locator('[data-act=fixLines]').first.click(); pg.wait_for_selector('#fxGo')
    t = pg.evaluate("()=>[...document.querySelectorAll('[data-ft]')].find(r=>r.querySelectorAll('[data-k=body] option').length>2).dataset.ft"); sel = pg.locator(f'[data-ft={t}] [data-k=body]')
    v = [o.get_attribute('value') for o in sel.locator('option').all()][-1]; sel.select_option(v); pg.click('#fxGo'); pg.wait_for_timeout(400)
    run("const l=p.lines.find(l=>l.fromFix===A[0]&&l.kind!=='labor');l.price=123456;l.code='自分の品番';l.name='名前を直した器具'", t); a0 = L()
    pg.locator('[data-act=fixLines]').first.click(); pg.wait_for_selector('#fxGo'); ok(pg.locator(f'[data-ft={t}] [data-k=body]').input_value() == v, '器具を入れ直す画面は、前に選んだ品目から始まる'); pg.click('#fxGo'); pg.wait_for_timeout(400); a1 = L()
    ok(a0 == a1, '器具をもう一度入れても、直した単価・品番・名前・並びが変わらない', [x for x in a1 if x not in a0][:3])

    # 2. 壁の解体：単価を直す→図面を触っても残る。種類を変えたら新しい種類の単価。コピーした行・消した行
    W = run("return a.masterItems().filter(i=>i.cat==='demoW'&&+i.price>0).map(i=>[i.id,+i.price])"); w0 = W[0]; w1 = next(w for w in W if w[1] != w0[1])
    run("p.drawing.walls=[{id:'w1',len:3,h:2.5,itemId:A[0]}];J.syncDemoLines(p);const l=p.lines.find(l=>l.fromDemo&&l.itemId===A[0]);l.price=9999;l.cost=5000;l.code='X-1';l.ok=C.okMark(l,p.rooms,a.opts(),p.lines);p.drawing.noteTest=1;J.syncDemoLines(p)", w0[0])
    d = next(x for x in L() if x['item'] == w0[0]); ok((d['p'], d['c'], d['code'], d['ok']) == (9999, 5000, 'X-1', True), '壁の解体の行：直した単価・原価・品番・確認済みが、図面を触っても残る', d)
    order = [x['id'] for x in L()]; run("p.drawing.walls[0].len=4;J.syncDemoLines(p)"); d2 = next(x for x in L() if x['item'] == w0[0]); ok(d2['q'] == 10 and d2['p'] == 9999 and [x['id'] for x in L()] == order, '壁の長さを直すと、数だけ変わる（単価と並びはそのまま）', d2)
    hop(3); pg.evaluate("()=>document.querySelectorAll('.modal-bg').forEach(m=>{const c=m.querySelector('[data-close],[data-later],.x');if(c)c.click();else m.remove()})"); pg.wait_for_timeout(200)
    pg.evaluate("()=>document.querySelectorAll('[data-line] details').forEach(d=>{d.open=true})"); row = pg.locator(f'[data-line="{d["id"]}"]').first; row.locator('[data-act=dupLine]').click(); pg.wait_for_timeout(300); n = len(L()); run("J.syncDemoLines(p)"); ok(len(L()) == n and n == len(order) + 1, 'コピーした行は、図面を触っても消えない', (len(order), n, len(L())))
    pg.evaluate("()=>document.querySelectorAll('[data-line] details').forEach(d=>{d.open=true})"); pg.locator(f'[data-line="{d["id"]}"]').first.locator('[data-act=delLine]').click(); pg.wait_for_timeout(300); run("J.syncDemoLines(p)")
    ok(not any(x['d'] and x['item'] == w0[0] for x in L()), '消した自動の行は、図面の数が同じ間は入れ直さない')
    run("p.drawing.walls[0].itemId=A[0];J.syncDemoLines(p)", w1[0]); d3 = next((x for x in L() if x['d'] and x['item'] == w1[0]), None); ok(bool(d3) and float(d3['p']) == w1[1], '壁の解体の種類を変えたら、新しい種類の単価になる', (d3, w1))

    # 3. 階ごとの内訳：足すと全体と同じ
    r = run("""const F2=new Map(p.drawing.plan.faces.map(f=>[f.i,f])),X=p.rooms.map(r=>F2.get(r.faces[0]).cx).sort((m,n)=>m-n),mid=X[X.length>>1];p.rooms.forEach(r=>{r.lv=F2.get(r.faces[0]).cx<mid?'1F':'2F'});
      const f=p.drawing.plan.faces.find(z=>z.area>4);p.drawing.hatsu=[{id:'h1',rect:[f.cx,f.cy,f.cx+.4,f.cy+1],w:.4,l:1,t:100,d:300,cut:true,back:true}];J.syncDemoLines(p);const T=C.totals(p,a.opts()),all={};p.lines.forEach((l,i)=>{all[l.id]=[l.name,T.lines[i].qty,0]});F.floorBreakdown(p,a.opts()).parts.forEach(x=>x.rows.forEach(y=>{const k=all[y.l.id]?y.l.id:(p.lines.find(l=>l.fromDemo&&l.fromDemo===y.l.fromDemo)||{}).id;if(all[k])all[k][2]+=y.qty;else all['?'+y.l.name]=[y.l.name,0,y.qty]}));
      return Object.values(all).filter(v=>v[1]>0||v[2]>0)""")
    ng = [x for x in r if abs(x[1] - x[2]) > 0.02]; ok(len(r) > 4 and not ng, f'階ごとの内訳を足すと、全体の数と同じ（{len(r)}行）', ng[:4])

    # 4. 真ん中に便所のかたまりがある部屋：図面に、外まわりと穴をつなぐ斜めの線を出さない
    q = pg.evaluate("""async()=>{const a=await import('./js/app.js'),B=await import('./js/floorfill.js'),O=[[0,0],[20,0],[20,12],[0,12]],H=[[7,4],[7,8],[13,8],[13,4]],P=B.bridge(O,[H]),W=[[7.15,4.15],[12.85,4.15],[12.85,7.85],[7.15,7.85]];
      const ln=Q=>Q.map((v,i)=>[...v,...Q[(i+1)%Q.length]]),p=a.newProject({name:'穴のある部屋'});p.drawing={fileName:'t.dxf',plan:{faces:[{i:1,no:1,name:'事務室',area:216,peri:84,poly:P,cx:3,cy:6,cores:[H]},{i:2,no:2,name:'便所',area:21.09,peri:18.8,poly:W,cx:10,cy:6}],segs:[...ln(O),...ln([[7,4],[13,4],[13,8],[7,8]]),...ln(W)],dsegs:[],bbox:[0,0,20,12]},open:{},fixtures:[],zones:[],src2:{texts:[]}};a.touch(p);await a.flush();return p.id}""")
    pg.evaluate("h=>{location.hash=h}", f'#/p/{q}/2'); pg.wait_for_selector('#dwgFaces button', state='attached'); pg.wait_for_timeout(400); pg.locator('[data-act=selRest]').first.click(); pg.wait_for_timeout(300)
    s = pg.evaluate("""()=>{const E=[...document.querySelectorAll('svg.pv .faces [data-i="1"]')],R=[...document.querySelectorAll('svg.pv .faces .rim')].map(e=>e.getAttribute('d')),seg=R.join('').split('M').filter(Boolean).flatMap(t=>{const v=t.split('L').map(z=>z.trim().split(/\\s+/).map(Number));return v.slice(1).map((w,i)=>[...v[i],...w])});return {st:E.map(e=>e.getAttribute('stroke')),n:R.length,diag:seg.filter(z=>Math.abs(z[0]-z[2])>.01&&Math.abs(z[1]-z[3])>.01).length,len:seg.reduce((t,z)=>t+Math.hypot(z[2]-z[0],z[3]-z[1]),0)}}""")
    ok(s['n'] == 1 and s['diag'] == 0 and set(s['st']) == {'none'} and abs(s['len'] - 84) < 0.01, '真ん中が抜けた部屋：斜めの線が出ず、ふちは外まわり＋穴のまわり', s)
    pg.locator('[data-act=mkEach]').first.click(); pg.wait_for_timeout(500); g = pg.evaluate("async id=>{const a=await import('./js/app.js'),C=await import('./js/calc.js'),p=a.findProject(id),r=p.rooms.find(r=>r.faces.includes(1)),g=C.roomGeom(r,a.opts());return [r.area,r.perim,g.floor]}", q)
    ok(abs(g[0] - 216) < 0.5 and abs(g[1] - 84) < 0.5, f'部屋にした時の広さと周りにも、穴の分が効く（{g[0]}㎡・{g[1]}m）', g)

    print(errs or 'no errors'); b.close()
raise SystemExit(1 if bad or errs else 0)
