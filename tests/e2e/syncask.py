# 保存先フォルダとバックアップ：小窓を × で閉じたら何もしない・ほかの端末で直された案件を上書きしない・明るさを変えても「元に戻す」が効く（2026-12-30 バグ探し）
# 見本の案件だけを使う。KAKU_URL でサーバーの場所を変えられる
import os, json
from playwright.sync_api import sync_playwright
U = os.environ.get('KAKU_URL', 'http://localhost:8765/'); bad = []
def ok(c, m, x=''):
    print(('OK  ' if c else 'NG  ') + m + ('' if c else f'　{x}'))
    if not c: bad.append(m)
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox']); ctx = b.new_context(viewport={'width': 1200, 'height': 900}, service_workers='block')
    # フォルダを選ぶ画面の代わりに、ブラウザの中の試し用のフォルダを使う（保存場所にはフォルダのつながりを書けないので、その分だけ文字にする）
    ctx.add_init_script("const P=IDBObjectStore.prototype.put;IDBObjectStore.prototype.put=function(v,k){if(v&&v.kind==='directory')v='（試験では保存しない）';return P.call(this,v,k)};window.showDirectoryPicker=async()=>{const r=await navigator.storage.getDirectory();const d=await r.getDirectoryHandle('KAKU共有',{create:true});d.queryPermission=async()=>'granted';d.requestPermission=async()=>'granted';return d}")
    pg = ctx.new_page(); pg.set_default_timeout(8000); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)[:300]))
    pg.goto(U); pg.wait_for_selector('#nt_ok'); pg.check('#nt_ok'); pg.click('#nt_go'); pg.wait_for_timeout(300)
    pg.evaluate("async()=>{const a=await import('./js/app.js');a.state.settings.introSeen=1;await a.saveSettings()}"); pg.goto(U); pg.wait_for_selector('#view button')
    pid = pg.evaluate("async()=>{const a=await import('./js/app.js');const p=a.newProject({name:'一番目'});const q=a.newProject({name:'二番目'});await a.flush();return p.id}")
    app = lambda js, *a: pg.evaluate("async([id,...A])=>{const a=await import('./js/app.js'),S=await import('./js/store.js'),p=a.findProject(id);" + js + "}", [pid, *a])
    name = lambda: app("return a.findProject(id).name"); ed = lambda v: (app("p.name=A[0];a.touch(p);await a.flush()", v), pg.wait_for_timeout(250)); toast = lambda: pg.locator('#toast:visible').inner_text() if pg.locator('#toast:visible').count() else ''
    # 1. 明るさの切り替え
    pg.evaluate("h=>{location.hash=h}", f'#/p/{pid}/1'); pg.wait_for_selector('#undoBtn'); ed('変えた名前'); pg.click('#themeBtn'); pg.wait_for_timeout(150); on = pg.locator('#undoBtn').is_enabled(); on and pg.click('#undoBtn'); pg.wait_for_timeout(500); ok(on and name() == '一番目', '明るさを変えた後も「元に戻す」が効く', (on, name()))
    n = app("return a.state.projects.length"); pg.click('#themeBtn'); pg.wait_for_timeout(150); pg.click('#dupBtn'); pg.wait_for_timeout(600); ok(app("return a.state.projects.length") == n + 1, '明るさを変えた後も「複製」が効く')
    # 2. バックアップ：後で直した案件・会社の情報が、古い中身に戻らない
    os.makedirs('tests/e2e/out', exist_ok=True); F = 'tests/e2e/out/backup-test.json'
    app("a.state.company.name='前の会社名';await a.saveKV('company',a.state.company)"); gone = app("const q=a.state.projects.find(x=>x.name==='二番目');return q.id"); open(F, 'w', encoding='utf-8').write(pg.evaluate("async()=>JSON.stringify(await (await import('./js/store.js')).exportAll())"))
    ed('後で直した名前'); app("a.state.company.name='今の会社名';await a.saveKV('company',a.state.company);await a.removeProject(a.findProject(A[0]))", gone); st = lambda: app("return [a.findProject(id).name,!!a.findProject(A[0]),a.state.company.name]", gone)
    def imp():
        pg.goto(U + '#/projects'); pg.goto(U + '#/settings'); pg.wait_for_selector('#bimp', state='attached'); pg.wait_for_timeout(200); pg.set_input_files('#bimp', F); pg.wait_for_selector('.modal-bg'); return pg.locator('.modal-bg').inner_text()
    t = imp(); ok('今の方が新しい案件（1件：「後で直した名前」）' in t and 'やめる' in t and '会社の情報' in t, '今の方が新しい案件がある時は、小窓に出る', t); pg.locator('.modal-bg [data-close]').first.click(); pg.wait_for_timeout(400); ok(st() == ['後で直した名前', False, '今の会社名'], '小窓を × で閉じたら、何も読み込まない', st())
    imp(); pg.locator('.modal-bg button', has_text='足す').first.click(); pg.wait_for_timeout(500); ok(st() == ['後で直した名前', True, '今の会社名'], '「足す」：無い案件だけ足して、新しい方の案件と会社の情報は残る', st()); ok('そのままにしました' in toast(), 'そのままにした件数を知らせる', toast())
    imp(); pg.check('[data-how=old]'); pg.check('[data-how=kv]'); pg.locator('.modal-bg button', has_text='足す').first.click(); pg.wait_for_timeout(500); ok(st() == ['一番目', True, '前の会社名'], '印を付けた時は、バックアップの中身に戻す', st())
    ed('もう一度直した'); imp(); pg.locator('.modal-bg button', has_text='入れ替える').click(); pg.wait_for_timeout(500); ok(st() == ['一番目', True, '前の会社名'], '「入れ替える」は、全部バックアップの中身にする', st()); os.remove(F)
    # 3. 保存先フォルダ：ほかの端末で直された案件を、自動の保存で上書きしない
    DIR = "const d=await (await navigator.storage.getDirectory()).getDirectoryHandle('KAKU共有');let f=null;for await(const [n,h] of d.entries())if(n.endsWith(id+'.kaku.json'))f=h;const o=f?JSON.parse(await (await f.getFile()).text()):null;"
    pg.goto(U + '#/projects'); pg.goto(U + '#/settings'); pg.wait_for_selector('#syPick'); pg.click('#syPick'); pg.wait_for_timeout(500); pg.click('#syNow')
    for _ in range(40):
        pg.wait_for_timeout(200)
        if '書き出し' in toast(): break
    ok(app(DIR + "return o&&o.project.name") == '一番目', 'フォルダと揃えると、案件が書かれる', (app(DIR + "return o&&o.project.name"), toast())); ed('自動で書く'); pg.wait_for_timeout(3000); ok(app(DIR + "return o.project.name") == '自動で書く', '直した案件は、自動でフォルダに書かれる')
    app(DIR + "o.project.name='ほかの端末で直した';o.project.updatedAt=Date.now();const w=await f.createWritable();await w.write(JSON.stringify(o));await w.close()"); pg.wait_for_timeout(30); ed('この端末で直した'); pg.wait_for_timeout(3000); ok(app(DIR + "return o.project.name") == 'ほかの端末で直した' and 'フォルダの方でも直されています' in toast(), 'ほかの端末で直された案件は、上書きせずに知らせる', (app(DIR + "return o.project.name"), toast()))
    def now(): pg.goto(U + '#/projects'); pg.goto(U + '#/settings'); pg.wait_for_selector('#syNow'); pg.wait_for_timeout(200); pg.click('#syNow'); pg.wait_for_selector('.modal-bg')
    two = lambda: [name(), app(DIR + "return o.project.name")]
    now(); pg.locator('.modal-bg [data-close]').first.click(); pg.wait_for_timeout(700); ok(two() == ['この端末で直した', 'ほかの端末で直した'] and '決めていない 1 件' in toast(), 'どちらにするかの小窓を × で閉じたら、どちらも変えない', (two(), toast())); ed('まだ直している'); pg.wait_for_timeout(3000); ok(two() == ['まだ直している', 'ほかの端末で直した'], '決めないままなら、その後の自動の保存でも上書きしない', two())
    now(); pg.locator('.modal-bg button', has_text='フォルダの方にする').click(); pg.wait_for_timeout(900); ok(two() == ['ほかの端末で直した'] * 2, '「フォルダの方にする」で、フォルダの中身になる', two()); ed('また直した'); pg.wait_for_timeout(3000); ok(two() == ['また直した'] * 2, '決めた後は、また自動で書かれる', two())
    # 4. 受け取った案件のファイル：× で閉じたら入れない
    R = 'tests/e2e/out/recv.kaku.json'; open(R, 'w', encoding='utf-8').write(json.dumps({'app': 'KAKU', 'kind': 'project', 'project': {**app("return JSON.parse(JSON.stringify(p))"), 'name': '受け取った'}}, ensure_ascii=False)); pg.goto(U + '#/projects'); pg.goto(U + '#/'); pg.wait_for_selector('#openKaku', state='attached'); n = app("return a.state.projects.length")
    pg.set_input_files('#openKaku', R); pg.wait_for_selector('.modal-bg'); pg.locator('.modal-bg [data-close]').first.click(); pg.wait_for_timeout(500); ok(app("return a.state.projects.length") == n and name() == 'また直した', '受け取った案件の小窓を × で閉じたら、入れない', (n, app("return a.state.projects.length"), name())); os.remove(R)
    print(errs or 'no errors'); b.close()
if bad or errs: raise SystemExit(1)
