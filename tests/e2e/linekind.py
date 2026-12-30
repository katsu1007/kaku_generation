# 「線を外す」：照明などの線を自動で外した図面でも、同じ種類の線をまとめて外せる・1本外した後も種類が分かる（2026-12-30 バグ探し）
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
    run = lambda js, *a: pg.evaluate("async([id,...A])=>{const a=await import('./js/app.js'),J=await import('./js/project.js'),C=await import('./js/calc.js'),F=await import('./js/floors.js'),p=a.findProject(id);const r=await(async()=>{" + js + "})();a.touch(p);return r}", [pid, *a])
    hop(2); LK = "const K=p.drawing.plan.kinds||p.drawing.plan,S=p.drawing.plan.segs;"
    def read(f):
        pg.wait_for_selector('#dwgFile', state='attached'); run("window.__old=p.drawing"); pg.set_input_files('#dwgFile', 'tests/z3/' + f); wait()
    def wait():
        for _ in range(80):
            pg.wait_for_timeout(100); m = pg.locator('.modal-bg button', has_text='読み直す')
            if m.count(): m.first.click()
            if run("return !!(p.drawing&&p.drawing!==window.__old&&!p.drawing.lineOffDirty&&document.querySelector('#dwgFaces button'))"): break
        pg.wait_for_timeout(300)
    def tap(i):      # 線の真ん中をタップする
        if not pg.locator('[data-mode=lineoff].on').count(): pg.locator('[data-mode=lineoff]').first.click(); pg.wait_for_timeout(150)
        xy = pg.evaluate("""async([id,i])=>{const a=await import('./js/app.js'),s=a.state.projects.find(x=>x.id===id).drawing.plan.segs[i],v=document.querySelector('svg.pv'),q=v.createSVGPoint();v.scrollIntoView({block:'center'});q.x=(s[0]+s[2])/2;q.y=-(s[1]+s[3])/2;const m=q.matrixTransform(v.getScreenCTM());return [m.x,m.y]}""", [pid, i])
        pg.mouse.click(xy[0], xy[1]); pg.wait_for_timeout(200); return pg.inner_text('#dwgBar')
    for f in ('09_reflected_ceiling_plan.dxf', '01_complex_3ldk_plan.dxf'):
        read(f); r = run(LK + "return {n:S.length,sg:(K.sg||[]).length,gk:(K.gk||[]).length,auto:!!p.drawing.autoLines,read:!!p.drawing.plan.gk}"); ok(r['n'] == r['sg'] and r['gk'] > 1, f'線ごとの種類が付いている（{f}）', r)
        i = run(LK + "const L=S.map((s,i)=>[Math.hypot(s[2]-s[0],s[3]-s[1]),i]).sort((a,b)=>b[0]-a[0]);const c={};K.sg.forEach(k=>c[k]=(c[k]||0)+1);const near=(x,y,s)=>{const dx=s[2]-s[0],dy=s[3]-s[1],t=Math.max(0,Math.min(1,((x-s[0])*dx+(y-s[1])*dy)/(dx*dx+dy*dy||1)));return Math.hypot(s[0]+t*dx-x,s[1]+t*dy-y)};return L.find(q=>c[K.sg[q[1]]]>1&&S.every((s,k)=>k===q[1]||near((S[q[1]][0]+S[q[1]][2])/2,(S[q[1]][1]+S[q[1]][3])/2,s)>.1)&&(p.drawing.plan.ignSegs||[]).every(s=>near((S[q[1]][0]+S[q[1]][2])/2,(S[q[1]][1]+S[q[1]][3])/2,s)>.1))[1]"); t = tap(i); same = run(LK + "return K.sg.filter(k=>k===K.sg[A[0]]).length", i); ok(f'同じ種類を全部外す（{same}本）' in t, '線をタップすると「同じ種類を全部外す」が出る', t[:80])
        run("window.__old=p.drawing"); pg.click('[data-act=loOne]'); pg.wait_for_timeout(150); pg.locator('[data-act=loApply]').first.click(); wait(); q = run(LK + "return {n:S.length,sg:(K.sg||[]).length,gk:(K.gk||[]).length,off:(p.drawing.plan.offSegs||[]).length,read:!!p.drawing.plan.gk}")
        ok(q['n'] == q['sg'] and q['off'] >= 1 and q['read'] == r['read'], '1本だけ外して作り直した後も、線の種類が残る（読み取りに渡す物も変わらない）', q); t = tap(i); ok('同じ種類を全部外す' in t, '2回目も「同じ種類を全部外す」が選べる', t[:80])
        if r['read']: continue      # 種類ごと外すのは、照明を自動で外した図面だけで見る（時間がかかるので）
        key = run(LK + "return K.gk[K.sg[A[0]]]", i); run("window.__old=p.drawing"); pg.click('[data-act=loKind]'); pg.wait_for_timeout(150); pg.locator('[data-act=loApply]').first.click(); wait(); z = run(LK + "return {has:(K.gk||[]).includes(A[0])&&K.sg.includes(K.gk.indexOf(A[0])),off:(p.drawing.plan.offSegs||[]).length,keys:(p.drawing.lineOff||{}).keys,n:S.length,sg:(K.sg||[]).length}", key)
        ok(not z['has'] and z['off'] >= same and z['n'] == z['sg'], '種類ごと外すと、その種類の線は区画に使われない', z)
    print(errs or 'no errors'); b.close()
raise SystemExit(1 if bad or errs else 0)
