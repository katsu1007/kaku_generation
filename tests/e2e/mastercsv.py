# 単価マスターの CSV：Excel で保存し直した物（Shift_JIS）も取り込める・空の単価は 0 円にしない（2026-12-30 バグ探し）
import os
from playwright.sync_api import sync_playwright
U = os.environ.get('KAKU_URL', 'http://localhost:8765/'); bad = []; os.makedirs('tests/e2e/out', exist_ok=True); F = 'tests/e2e/out/master-test.csv'
def ok(c, m, x=''):
    print(('OK  ' if c else 'NG  ') + m + ('' if c else f'　{x}'))
    if not c: bad.append(m)
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox']); ctx = b.new_context(viewport={'width': 1100, 'height': 900}, service_workers='block', accept_downloads=True); pg = ctx.new_page(); pg.set_default_timeout(8000); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)[:300]))
    pg.goto(U); pg.wait_for_selector('#nt_ok'); pg.check('#nt_ok'); pg.click('#nt_go'); pg.wait_for_timeout(300); pg.evaluate("async()=>{const a=await import('./js/app.js');a.state.settings.introSeen=1;await a.saveSettings()}"); pg.goto(U); pg.wait_for_selector('#view button'); pg.goto(U + '#/master'); pg.wait_for_selector('#mexp')
    st = lambda: pg.evaluate("async()=>{const a=await import('./js/app.js');return [a.state.priceOverrides,a.masterItems().length,a.state.customItems.map(i=>[i.name,i.price])]}")
    toast = lambda: pg.locator('#toast:visible').inner_text() if pg.locator('#toast:visible').count() else ''
    n0 = st()[1]
    with pg.expect_download() as d: pg.click('#mexp')
    L = open(d.value.path(), encoding='utf-8-sig', newline='').read().split('\r\n')
    def imp(rows, enc): open(F, 'w', encoding=enc, newline='', errors='replace').write('\r\n'.join(rows)); pg.set_input_files('#mimp', F); pg.wait_for_timeout(700); return toast()
    t = imp(L, 'utf-8-sig'); ok(st() == [{}, n0, []], '書き出した物をそのまま取り込むと、何も変わらない', (t, st()))
    import csv, io
    R = list(csv.reader(io.StringIO('\r\n'.join(L)))); H = R[0]; ip = H.index('単価'); a, z = R[1], R[2]; was = z[ip]
    def out(rows): s = io.StringIO(); csv.writer(s).writerows(rows); return s.getvalue().split('\r\n')
    a2 = list(a); a2[ip] = '7,777'; z2 = list(z); z2[ip] = ''; new = [''] * len(H); new[H.index('品目')] = '自分の品目'; new[H.index('単位')] = '㎡'; new[ip] = '500'
    t = imp(out([H, a2, z2, new]), 'cp932'); s = st(); ok('3 件' in t and s[0] == {a[0]: 7777} and s[2] == [['自分の品目', 500]], 'Excel で保存した形（Shift_JIS）も読める。単価を空にした行は前の単価のまま', (t, s, was))
    os.remove(F); print(errs or 'no errors'); b.close()
if bad or errs: raise SystemExit(1)
