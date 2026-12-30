# 前のKAKUのバックアップを読み込む：前に取り込んで、こちらで直した案件は、聞いてから上書きする（2026-12-30 バグ探し）
# 見本の案件だけを使う
import os, json
from playwright.sync_api import sync_playwright
U = os.environ.get('KAKU_URL', 'http://localhost:8765/'); bad = []; os.makedirs('tests/e2e/out', exist_ok=True); F = 'tests/e2e/out/old-backup-test.json'
def ok(c, m, x=''):
    print(('OK  ' if c else 'NG  ') + m + ('' if c else f'　{x}'))
    if not c: bad.append(m)
old = lambda *n: open(F, 'w', encoding='utf-8').write(json.dumps({'app': 'KAKU', 'kind': 'backup', 'data': {'kaku-estimate-v1': json.dumps([{'id': i, 'name': f'前の案件{i}', 'rooms': [{'name': '部屋', 'w': 4, 'h': 3}], 'items': [{'desc': '養生', 'qty': 1, 'price': 1000}]} for i in n], ensure_ascii=False)}}, ensure_ascii=False))
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox']); pg = b.new_context(viewport={'width': 1100, 'height': 900}, service_workers='block').new_page(); pg.set_default_timeout(8000); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)[:300]))
    pg.goto(U); pg.wait_for_selector('#nt_ok'); pg.check('#nt_ok'); pg.click('#nt_go'); pg.wait_for_timeout(300); pg.evaluate("async()=>{const a=await import('./js/app.js');a.state.settings.introSeen=1;await a.saveSettings()}"); pg.goto(U); pg.wait_for_selector('#view button')
    names = lambda: sorted(pg.evaluate("async()=>(await import('./js/app.js')).state.projects.map(p=>p.name)"))
    def imp(): pg.goto(U + '#/projects'); pg.goto(U + '#/settings'); pg.wait_for_selector('#bimp', state='attached'); pg.wait_for_timeout(200); pg.set_input_files('#bimp', F); pg.wait_for_timeout(700)
    old(1, 2); imp(); ok(names() == ['前の案件1', '前の案件2'] and not pg.locator('.modal-bg').count(), '初めて読み込む時は、聞かずに入る', names())
    pg.evaluate("async()=>{const a=await import('./js/app.js');const p=a.state.projects.find(x=>x.name==='前の案件1');p.name='こちらで直した';a.touch(p);await a.flush()}")
    old(1, 2, 3); imp(); t = pg.locator('.modal-bg').inner_text() if pg.locator('.modal-bg').count() else ''; ok('3 件のうち 2 件は、前に取り込んであります' in t, 'もうある案件がある時は聞く', (t, names()))
    if t: pg.locator('.modal-bg [data-close]').first.click(); pg.wait_for_timeout(400)
    ok(names() == ['こちらで直した', '前の案件2'], '小窓を × で閉じたら、何も読み込まない', names())
    if t: imp(); pg.locator('.modal-bg button', has_text='無い案件だけ足す').click(); pg.wait_for_timeout(500)
    ok(names() == ['こちらで直した', '前の案件2', '前の案件3'], '「無い案件だけ足す」：こちらで直した案件は残る', names())
    if t: imp(); pg.locator('.modal-bg button', has_text='上書きする').click(); pg.wait_for_timeout(500)
    ok(names() == ['前の案件1', '前の案件2', '前の案件3'], '「上書きする」：前のKAKUの中身に戻る', names())
    os.remove(F); print(errs or 'no errors'); b.close()
if bad or errs: raise SystemExit(1)
