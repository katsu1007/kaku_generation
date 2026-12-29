# 部屋の名前と器具の食い違いのお知らせ（④確認。便所なのに便器が1つも数に入っていない、など。スマホの幅）
# 図面は、ここで作った四角3つと名前だけ。読み取りの良し悪しではなく、画面の動きを見る
from playwright.sync_api import sync_playwright
import os,sys
os.makedirs('tests/e2e/shots', exist_ok=True)
U=os.environ.get('KAKU_URL','http://localhost:8765/');bad=0
def ok(name,c):
    global bad;bad+=not c;print(('OK  ' if c else 'NG  ')+name)
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    pg=b.new_page(viewport={'width':390,'height':844},device_scale_factor=2,is_mobile=True,has_touch=True)
    errs=[];pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto(U);pg.wait_for_timeout(800);pg.check('#nt_ok');pg.click('#nt_go');pg.wait_for_timeout(300);pg.click('#i_go');pg.wait_for_timeout(300)
    pid=pg.evaluate('location.hash').split('/')[2];P=f"(await import('./js/app.js')).state.projects.find(x=>x.id==='{pid}')"
    step=lambda n:(pg.evaluate(f"location.hash='#/p/{pid}/{n}'"),pg.wait_for_timeout(500))
    pg.evaluate("""async pid=>{const a=await import('./js/app.js'),p=a.state.projects.find(x=>x.id===pid);
      const sq=(i,x,n)=>({i,no:i,name:n,area:12,peri:14,cx:x+2,cy:1.5,poly:[[x,0],[x+4,0],[x+4,3],[x,3]]}),F=[sq(1,0,'男子トイレ'),sq(2,4,'女子トイレ'),sq(3,8,'浴室')];
      const segs=F.flatMap(f=>f.poly.map((q,k)=>[...q,...f.poly[(k+1)%4]]));
      p.drawing={fileName:'t.dxf',plan:{faces:F,segs,dsegs:[],bbox:[0,0,12,3]},open:{},zones:[],fixtures:[{t:'toilet',b:[1,1,1.4,1.7]},{t:'bath',b:[9,1,10.6,1.8]}]};
      p.rooms=F.map((f,k)=>({id:'r'+k,name:f.name,shape:'free',area:f.area,perim:f.peri,h:2.5,qty:1,doors:0,winCount:0,windows:[],faces:[f.i],src:'plan',color:k}))}""",pid)
    snap=lambda:pg.evaluate(f"async()=>{{const p={P};return JSON.stringify([p.lines.length,p.rooms,p.drawing.fixtures])}}")
    row=lambda t:pg.locator(f'#workChk > .checks .chk:has-text("{t}")')
    m0=snap();step(4);print(pg.inner_text('#workChk').replace('\n',' / ')[:500])
    ok('便器の無い女子トイレだけが出る（男子トイレ・浴室は出ない）',row('便器が1つも数に入っていません').count()==1 and '「女子トイレ」に' in row('便器が1つも数に入っていません').inner_text() and row('「男子トイレ」').count()==0 and row('「浴室」').count()==0)
    ok('見せるだけで、行・部屋・器具は変わらない',snap()==m0)
    pg.evaluate("document.querySelector('#workChk').scrollIntoView()");pg.screenshot(path='tests/e2e/shots/roomfx.png')
    # 「器具ではない」（確認の画面の却下）にした便器は数えない → 男子トイレも同じ行に入る
    pg.evaluate(f"async()=>{{const p={P};p.drawing.review={{fx:{{0:{{d:'reject'}}}}}}}}");step(3);step(4)
    ok('却下した便器の部屋も、同じ1行に入る',row('便器が1つも数に入っていません').count()==1 and '「男子トイレ」「女子トイレ」に' in row('便器が1つも数に入っていません').inner_text())
    ok('④確認の器具の数にも、却下した便器は入らない',row('図面に便器が').count()==0 and row('図面に浴槽が 1 個').count()==1)
    # 現場調査の紙にも載る
    h=pg.evaluate(f"async()=>{{const p={P},d=await import('./js/docs.js'),J=await import('./js/project.js');return d.surveyHtml(p,undefined,J.countedFixtures(p.drawing))}}");ok('現場調査の紙に載る','「男子トイレ」「女子トイレ」に、便器が1つも数に入っていません' in h)
    # 「要らない」で外れ、「見る」で②部屋へ
    row('便器が1つも数に入っていません').locator('[data-wgo]').click();pg.wait_for_timeout(500);ok('「見る」で②部屋へ',pg.evaluate('location.hash').endswith('/2'));step(4)
    row('便器が1つも数に入っていません').locator('[data-woff]').click();pg.wait_for_timeout(400);ok('「要らない」で外れる',row('便器が1つも数に入っていません').count()==0 and '「要らない」にした物（1）' in pg.inner_text('#workChk'))
    ok('画面のエラーなし',not errs);print(errs);b.close()
sys.exit(1 if bad else 0)
