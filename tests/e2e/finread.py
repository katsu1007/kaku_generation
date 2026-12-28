# 図面に書いてある仕上げを、部屋に入れる（②部屋の「図面に書いてある仕上げを入れる」と、部屋の「仕上げ」の画面。スマホの幅）
# 図面は、ここで作った四角2つと字だけ。読み取りの良し悪しではなく、画面の動きを見る
from playwright.sync_api import sync_playwright
import os,sys
os.makedirs('tests/e2e/shots', exist_ok=True)
U='http://localhost:8765/';bad=0
def ok(name,c):
    global bad;bad+=not c;print(('OK  ' if c else 'NG  ')+name)
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    pg=b.new_page(viewport={'width':390,'height':844},device_scale_factor=2,is_mobile=True,has_touch=True)
    errs=[];pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto(U);pg.wait_for_timeout(800);pg.check('#nt_ok');pg.click('#nt_go');pg.wait_for_timeout(300);pg.click('#i_go');pg.wait_for_timeout(300)
    pid=pg.evaluate('location.hash').split('/')[2];P=f"(await import('./js/app.js')).state.projects.find(x=>x.id==='{pid}')"
    pg.evaluate("""async pid=>{const a=await import('./js/app.js'),p=a.state.projects.find(x=>x.id===pid);
      const sq=(i,x,y,w,h,n)=>({i,no:i,name:n,area:w*h,peri:2*(w+h),cx:x+w/2,cy:y+h/2,poly:[[x,y],[x+w,y],[x+w,y+h],[x,y+h]]}),F=[sq(1,0,0,5,4,'会議室'),sq(2,5,0,4,4,'倉庫')],col=(x,L)=>L.map((t,k)=>({t,x,y:3.6-k*0.3}));
      const segs=F.flatMap(f=>f.poly.map((q,k)=>[...q,...f.poly[(k+1)%4]]));
      p.drawing={fileName:'t.dxf',plan:{faces:F,segs,dsegs:[],bbox:[0,0,9,4]},open:{},fixtures:[],zones:[],src2:{texts:[...col(1,['会議室','≪改修前≫','床：カーペット','壁：ビニルクロス','天井：岩綿吸音板']),...col(1,['','','','','','≪改修後≫','床：タイルカーペット','壁：ビニルクロス','天井：塗装']).filter(t=>t.t),...col(6,['倉庫','床：長尺シート','壁：塗装'])]}};
      p.rooms=F.map((f,k)=>({id:'r'+k,name:f.name,shape:'free',area:f.area,perim:f.peri,h:2.5,qty:1,doors:0,winCount:0,windows:[],faces:[f.i],src:'plan',color:k}));location.hash='#/p/'+pid+'/1'}""",pid);pg.wait_for_timeout(300)
    pg.evaluate(f"location.hash='#/p/{pid}/2'");pg.wait_for_timeout(600)
    lines=lambda:pg.evaluate(f"async()=>Object.fromEntries({P}.lines.filter(l=>Array.isArray((l.basis||{{}}).rooms)).map(l=>[l.itemId,l.basis.rooms.join()]))")
    ok('帯に 2 部屋と出る','2 部屋' in pg.inner_text('.finbar'));ok('押すまでは何も入らない',lines()=={})
    pg.click('#finAll');pg.wait_for_timeout(300);t=pg.inner_text('.modal');pg.screenshot(path='tests/e2e/shots/finread_all.png')
    ok('改修前 → 改修後 が出る','カーペット → タイルカーペット' in t);ok('同じ材料の壁は、チェックが外れている',pg.locator('.finsec').first.locator('[data-fr]').nth(1).is_checked()==False)
    ok('チェックの数がボタンに出る','4 件' in pg.inner_text('[data-ok]'))
    # 倉庫は改修前・改修後の区別が無い：今の仕上げとして読むと、はがす物に変わる
    pg.click('[data-flip]');pg.wait_for_timeout(200);ok('今の仕上げとして読むと、はがす物になる','今：長尺シート' in pg.inner_text('.finsec >> nth=1'));pg.click('[data-flip]');pg.wait_for_timeout(200)
    pg.click('[data-ok]');pg.wait_for_timeout(500);L=lines();print(L)
    ok('会議室：床の解体とタイルカーペット・天井の塗装',L.get('w-dF-carpet')=='r0' and L.get('f-tc')=='r0' and L.get('c-ep')=='r0');ok('倉庫：長尺シートと壁の塗装',L.get('f-ls')=='r1' and L.get('wl-ep')=='r1');ok('チェックを外した壁のクロスは入らない','wl-cloth' not in L)
    ok('2回目は「入っています」',(pg.click('#finAll'),pg.wait_for_timeout(300),'入っています' in pg.inner_text('.modal'))[2]);pg.click('[data-no]');pg.wait_for_timeout(200)
    # 部屋の仕上げの画面：チェックした枠だけ下に入り、決定するまで③工事は変わらない
    pg.locator('[data-act=roomFin]').first.click();pg.wait_for_timeout(300);pg.locator('.finbox [data-fr]').nth(1).check();pg.click('[data-frset]');pg.wait_for_timeout(200)
    ok('チェックした壁が下の欄に入る',pg.locator('[data-slot=wF]').input_value()=='wl-cloth' and pg.locator('[data-slot=fF]').input_value()=='f-tc');ok('決定するまで入らない','wl-cloth' not in lines());pg.screenshot(path='tests/e2e/shots/finread_room.png')
    pg.click('.modal [data-ok]');pg.wait_for_timeout(400);ok('決定で入る',lines().get('wl-cloth')=='r0')
    pg.click('#undoBtn') if pg.locator('#undoBtn').count() else None
    ok('画面のエラーなし',not errs);print(errs);b.close()
sys.exit(1 if bad else 0)
