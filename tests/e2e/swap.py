# 図面を入れ替える時に、人が入れた物が残る：同じ図面の読み直し・2枚目の図面・図面を消す（js/reread.js。2026-12-30 バグ探し）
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
    # 同じ図面の読み直しは入れた物を引き継ぐ。別の図面を読んだ時・図面を消した時は、前の図面で入れた行が残る
    hop(2)
    def read(f):
        pg.wait_for_selector('#dwgFile', state='attached'); run("window.__old=p.drawing"); pg.set_input_files('#dwgFile', 'tests/z3/' + f)
        for _ in range(300):
            pg.wait_for_timeout(100); m = pg.locator('.modal-bg button', has_text='読み直す')
            if m.count(): m.first.click()
            if run("return !!(p.drawing&&p.drawing!==window.__old&&document.querySelector('#dwgFaces button'))"): break
        pg.wait_for_timeout(500)
    T = lambda: run("const T=C.totals(p,a.opts());return {n:p.lines.length,t:Math.round(T.subtotal),q:p.lines.map((l,i)=>[l.name,T.lines[i].qty,l.price]),link:p.rooms.filter(r=>r.src==='plan').length,rooms:p.rooms.length,off:p.rooms.map(r=>JSON.stringify(r.wallOff||null)),L:(p.drawing&&p.drawing.lights||[]).length}")
    A, B = '01_complex_3ldk_plan.dxf', '02_two_story_house.dxf'; read(A); pg.locator('[data-act=selRest]').first.click(); pg.wait_for_timeout(200); pg.locator('[data-act=mkEach]').first.click(); pg.wait_for_timeout(600)
    pg.locator('[data-act=fixLines]').first.click(); pg.wait_for_selector('#fxGo'); pg.click('#fxGo'); pg.wait_for_timeout(300)
    run("const f=p.drawing.plan.faces.find(z=>z.area>4),M=a.masterItems(),w=M.find(i=>i.cat==='demoW'&&+i.price>0),r=p.rooms.find(r=>r.faces.includes(f.i));p.lines.push({id:'rw',itemId:w.id,name:'部屋の壁の解体',unit:'㎡',kind:w.kind,cat:'demoW',price:1000,cost:'',loss:'',sheet:0,qty:0,basis:{measure:'wall',rooms:[r.id]}});p.drawing.walls=[{id:'w1',pts:[[f.cx,f.cy],[f.cx+1,f.cy]],len:3,h:2.5,itemId:w.id,room:r.id}];p.drawing.lights=[{id:'l1',item:'e-dl100',x:f.cx,y:f.cy,room:r.id,auto:true}];J.syncDemoLines(p)")
    t0 = T(); touch = "const f=p.drawing.plan.faces.find(z=>z.area>4);p.drawing.lights=[...(p.drawing.lights||[]),{id:'l'+Date.now(),item:'e-dl100',x:f.cx+.3,y:f.cy}];J.syncDemoLines(p)"; one = lambda q: sum(x[1] for x in q if x[0] == 'ダウンライト')
    read(A); t1 = T(); ok(t1['q'] == t0['q'] and t1['link'] == t0['link'] == t0['rooms'] and t1['off'] == t0['off'], '同じ図面を読み直しても、行・部屋のつながり・壁から引く分がそのまま', (t0, t1)); run(touch); t2 = T(); ok(t2['L'] == 2 and one(t2['q']) == one(t0['q']) + 1 and t2['n'] == t0['n'], '読み直した後に照明を足すと、前の照明に足される', t2)
    read(B); t3 = T(); ok(t3['t'] == t2['t'] and t3['n'] == t2['n'] and t3['link'] == 0 and t3['off'] == t2['off'], '別の図面を読んでも、前の図面で入れた行と金額が残る', (t2['t'], t3['t'])); run(touch); t4 = T(); ok(one(t4['q']) == one(t3['q']) + 1 and all(x in t4['q'] for x in t3['q']) and t4['off'] == t3['off'], '別の図面に照明を足しても、前の図面の行は消えない', [x for x in t3['q'] if x not in t4['q']][:4])
    pg.locator('[data-act=selRest]').first.click(); pg.wait_for_timeout(200); pg.locator('[data-act=mkEach]').first.click(); pg.wait_for_timeout(600); t5 = T(); pg.locator('[data-act=dwgClear]').first.click(); pg.wait_for_timeout(300); pg.locator('.modal-bg button', has_text='消す').last.click(); pg.wait_for_timeout(300); t6 = T(); ok(t6['q'] == t5['q'] and t6['link'] == 0, '図面を消しても、部屋と行は残る', [x for x in t5['q'] if x not in t6['q']][:4])
    pg.click('#toast button'); pg.wait_for_timeout(300); t7 = T(); ok(t7['q'] == t5['q'] and t7['link'] == t5['link'] and run("return p.lines.some(l=>l.fromDemo)"), '「元に戻す」で、図面・部屋のつながり・自動の行が戻る', (t5['link'], t7['link']))
    pg.locator('[data-act=dwgClear]').first.click(); pg.wait_for_timeout(300); pg.locator('.modal-bg button', has_text='消す').last.click(); pg.wait_for_timeout(300); hop(1); hop(2); read(A); g = run("return [p.rooms.filter(r=>r.faces).length,p.drawing.plan.faces.length]"); pg.locator('[data-act=selRest]').first.click(); pg.wait_for_timeout(200); pg.locator('[data-act=mkEach]').first.click(); pg.wait_for_timeout(600); t8 = T()
    ok(g[0] == 0 and t8['link'] == t0['link'] and t8['rooms'] == t5['rooms'] + t0['link'], '図面を消してから別の図面を読んだ時、前の部屋が新しい図面の区画に付かない', (g, t8['link'], t8['rooms'], t5['rooms']))
    print(errs or 'no errors'); b.close()
raise SystemExit(1 if bad or errs else 0)
