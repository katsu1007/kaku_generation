# 「図面がとても大きく読めます」の時に、センチ・ミリの図面として読み直せる（z3 の単位の書き間違いの図面）
import os
from playwright.sync_api import sync_playwright
F=os.environ.get('KAKU_UNIT_DXF','tests/z3/05_cross_section_structure.dxf')
ok=lambda c,m: print(('OK  ' if c else 'NG  ')+m)
with sync_playwright() as p:
  b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox']);pg=b.new_page(viewport={'width':1100,'height':900});errs=[]
  pg.on('pageerror',lambda e:errs.append(str(e)))
  pg.goto('http://localhost:8765/');pg.wait_for_timeout(800)
  pg.check('#nt_ok');pg.click('#nt_go');pg.wait_for_timeout(300);pg.click('#i_go');pg.wait_for_timeout(300)
  pid=pg.evaluate('location.hash').split('/')[2]
  pg.goto(f'http://localhost:8765/#/p/{pid}/2');pg.wait_for_timeout(300);pg.set_input_files('#dwgFile',F)
  pg.wait_for_selector('.unit-retry button',timeout=120000)
  ok('とても大きく' in pg.locator('#dwgStatus').text_content(),'とても大きく読める知らせ')
  ok(pg.locator('.unit-retry button').count()==2,'センチ・ミリで読み直すボタンが出る')
  pg.click('.unit-retry [data-u=cm]')
  pg.wait_for_function("()=>document.querySelectorAll('#dwgFaces button').length>0||/読み込めません/.test((document.querySelector('#dwgStatus')||{}).textContent||'')",timeout=120000);pg.wait_for_timeout(800)
  d=pg.evaluate("async()=>{const a=await import('./js/app.js');const p=a.state.projects.find(x=>x.id==='%s');return p.drawing?{u:p.drawing.unitForce,n:p.drawing.plan.faces.length}:null}"%pid)
  ok(d and d['u']=='cm' and d['n']>0,f'センチとして読み直すと区画が出る（{d}）')
  ok(not errs,'画面のエラーなし '+str(errs[:2]))
  b.close()
