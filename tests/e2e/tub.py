# 造り付けの浴槽（湯口のある温泉）は、ユニットバスとは別の行で明細に入る（担当表44番・2026-12-31）
# リポジトリの見本の図面だけを使う。KAKU_URL でサーバーの場所を変えられる
import os
from playwright.sync_api import sync_playwright
U = os.environ.get('KAKU_URL', 'http://localhost:8765/'); bad = []
def ok(c, m, x=''):
    print(('OK  ' if c else 'NG  ') + m + ('' if c else f'　{x}'))
    if not c: bad.append(m)
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox']); pg = b.new_context(viewport={'width': 430, 'height': 900}, service_workers='block').new_page(); pg.set_default_timeout(8000)
    errs = []; pg.on('pageerror', lambda e: errs.append(str(e)[:300]))
    pg.goto(U); pg.wait_for_selector('#nt_ok'); pg.check('#nt_ok'); pg.click('#nt_go'); pg.wait_for_timeout(300)
    pg.evaluate("async()=>{const a=await import('./js/app.js');a.state.settings.introSeen=1;await a.saveSettings()}"); pg.goto(U); pg.wait_for_selector('#view button')
    pid = pg.evaluate("async()=>{const a=await import('./js/app.js');const p=a.newProject({name:'見本'});await a.flush();return p.id}")
    pg.evaluate("h=>{location.hash=h}", f'#/p/{pid}/2'); pg.wait_for_selector('#dwgFile', state='attached'); pg.set_input_files('#dwgFile', 'tests/z3/01_complex_3ldk_plan.dxf')
    pg.wait_for_selector('#dwgFaces button', state='attached', timeout=90000); pg.wait_for_timeout(1000)
    run = lambda js: pg.evaluate("async id=>{const a=await import('./js/app.js'),J=await import('./js/project.js'),W=await import('./js/workcheck.js'),p=a.findProject(id);const r=await(async()=>{" + js + "})();a.touch(p);return r}", pid)
    n0 = run("const c=J.countedFixtures(p.drawing).filter(x=>x&&!x.off&&x.t==='bath').length;p.drawing.fixtures=[...p.drawing.fixtures,{t:'bath',b:[1,1,3.31,2.6],src:'extra',how:'tub',built:true}];return c")
    pg.locator('[data-act=fixLines]').first.click(); pg.wait_for_selector('[data-ft=tub]')
    ok(pg.locator('[data-ft=tub] [data-k=n]').input_value() == '1', '造り付けの浴槽が、別の欄に出る'); ok(pg.locator('[data-ft=tub] [data-k=body]').input_value() == 's-b-tub', '初めの品目は、ユニットバスではない')
    ok(pg.locator('[data-ft=bath]').count() == (1 if n0 else 0) and (not n0 or pg.locator('[data-ft=bath] [data-k=n]').input_value() == str(n0)), '浴槽（ユニットバス）の数は変わらない', n0)
    ok(pg.evaluate("()=>{const m=document.querySelector('.modal');return [...m.querySelectorAll('[data-ft=tub] *')].every(e=>e.getBoundingClientRect().right<=innerWidth+1)}"), 'スマホの幅からはみ出さない')
    pg.click('#fxGo'); pg.wait_for_timeout(400)
    L = run("return p.lines.filter(l=>l.fromFix==='tub').map(l=>[l.name,l.spec,l.qty,+l.price||0])"); ok(len(L) == 2 and '長さ2.31m×奥行1.6m' in L[0][1] and L[0][3] == 0, '図面の大きさが規格に入り、単価は空のまま', L)
    K = run("return W.workChecks(p,a.opts(),J.countedFixtures(p.drawing)).map(x=>x.key)"); ok(not any(k in ('fx:tub', 'fxN:tub', 'fx:bath', 'fxN:bath') for k in K), '入れた後は、入れ忘れ・数の違いの知らせが出ない', K)
    run("p.drawing.fixtures=p.drawing.fixtures.filter(x=>!x.built)"); K = run("return W.workChecks(p,a.opts(),J.countedFixtures(p.drawing)).map(x=>x.key)"); ok('fxOld:tub' in K, '図面から無くなったら、残った行を知らせる', K)
    ok(not errs, '画面のエラーが無い', errs); b.close()
print('全部OK' if not bad else f'NG {len(bad)}'); raise SystemExit(1 if bad else 0)
