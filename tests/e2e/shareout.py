# 書き出し：共有メニューを途中でやめたら「書き出した」ことにしない（バックアップの日も進めない）・前の版の金額は出した時の決まりで（2026-12-30 バグ探し）
# 見本の案件だけを使う。iPhone の Safari のふりをして、共有メニューの代わりの物を差し込む
import os
from playwright.sync_api import sync_playwright
U = os.environ.get('KAKU_URL', 'http://localhost:8765/'); bad = []
def ok(c, m, x=''):
    print(('OK  ' if c else 'NG  ') + m + ('' if c else f'　{x}'))
    if not c: bad.append(m)
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    ctx = b.new_context(viewport={'width': 390, 'height': 844}, service_workers='block', user_agent='Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1')
    ctx.add_init_script("window.__sent=[];window.__cancel=true;navigator.canShare=()=>true;navigator.share=async d=>{window.__sent.push(d.files.map(f=>f.name));if(window.__cancel)throw new DOMException('やめた','AbortError')};window.print=()=>{}")
    pg = ctx.new_page(); pg.set_default_timeout(8000); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)[:300]))
    pg.goto(U); pg.wait_for_selector('#nt_ok'); pg.check('#nt_ok'); pg.click('#nt_go'); pg.wait_for_timeout(300)
    pid = pg.evaluate("""async()=>{const a=await import('./js/app.js');a.state.settings.introSeen=1;await a.saveSettings();
      const p=a.newProject({name:'書き出しの見本',rooms:[{id:'r',name:'部屋',shape:'rect',w:4,d:3,h:2.4,doors:1,winCount:1}],lines:[{id:'l1',name:'床 CF',unit:'㎡',kind:'mat',price:3000,basis:{measure:'floor',rooms:'all'}}]});await a.flush();return p.id}""")
    pg.goto(U); pg.wait_for_selector('#view button'); pg.wait_for_timeout(300)
    toast = lambda: pg.locator('#toast:visible').inner_text() if pg.locator('#toast:visible').count() else ''
    clear = lambda: pg.evaluate("()=>{const t=document.getElementById('toast');if(t)t.hidden=true;window.__sent.length=0}")
    sent = lambda: pg.evaluate("()=>window.__sent.length")
    last = lambda: pg.evaluate("async()=>(await import('./js/app.js')).state.settings.lastBackup||0")
    # 1. バックアップ
    pg.goto(U + '#/settings'); pg.wait_for_selector('#bexp'); clear(); pg.click('#bexp'); pg.wait_for_timeout(500); ok(sent() == 1 and last() == 0 and '書き出しました' not in toast(), 'バックアップ：共有メニューをやめたら、書き出したことにしない', (sent(), last(), toast()))
    pg.evaluate("()=>{window.__cancel=false}"); clear(); pg.click('#bexp'); pg.wait_for_timeout(500); ok(sent() == 1 and last() > 0 and '書き出しました' in toast(), 'バックアップ：渡せたら、日を覚えて知らせる', (sent(), last(), toast()))
    # 2. 書類
    pg.evaluate("h=>{location.hash=h}", f'#/p/{pid}/5'); pg.wait_for_selector('[data-doc=xlsx]')
    for k, t in (('xlsx', 'Excel を書き出しました'), ('csv', 'CSV を書き出しました'), ('kaku', '案件のファイルを渡しました')):
        r = []
        for c in ('true', 'false'): pg.evaluate("()=>{window.__cancel=" + c + "}"); clear(); pg.click(f'[data-doc={k}]'); pg.wait_for_timeout(500); r.append((sent(), t in toast()))
        ok(r == [(1, False), (1, True)], f'{t}：やめた時は出さず、渡せた時だけ出す', r)
    # 3. 見積書を出した後で計算の決まり（ロス率）を変えても、比べる小窓の「前の版」は出した時の金額
    pg.click('[data-doc=estimate]'); pg.wait_for_selector('[data-cmp]'); pg.evaluate("async()=>{const a=await import('./js/app.js');a.state.settings.loss=30;await a.saveSettings();document.body.classList.remove('printing')}"); pg.wait_for_timeout(200)
    pg.goto(U + '#/projects'); pg.evaluate("h=>{location.hash=h}", f'#/p/{pid}/5'); pg.wait_for_selector('[data-cmp]'); row = pg.evaluate("()=>document.querySelector('[data-cmp]').closest('tr').children[2].innerText.trim()"); pg.click('[data-cmp]'); pg.wait_for_selector('.modal-bg .kpi'); k = pg.evaluate("()=>[...document.querySelectorAll('.modal-bg .kpi .v')].map(e=>e.innerText.trim())")
    ok(k[0] == row and k[0] != k[1], '比べる小窓の「前の版」は、履歴の一覧と同じ金額', (row, k))
    print(errs or 'no errors'); b.close()
if bad or errs: raise SystemExit(1)
