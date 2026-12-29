# 凡例の色から見つけた所（②部屋の図面の下の「図面で見る」）。PDF を選ぶ所から、③工事に入る所・外す所・④確認まで（スマホの幅）
# 図面はここで作った小さい PDF（部屋2つと凡例。お客さんの図面ではない）。読み取りの良し悪しではなく、画面の動きを見る
from playwright.sync_api import sync_playwright
import os,sys
os.makedirs('tests/e2e/shots', exist_ok=True)
U=os.environ.get('KAKU_URL','http://localhost:8765/');bad=0
def ok(name,c):
    global bad;bad+=not c;print(('OK  ' if c else 'NG  ')+name)
def pdf():
    mm=72/25.4;o=[]
    def box(x,y,w,h,c=None): o.append((f'{c} rg ' if c else '')+f'{x*mm:.3f} {y*mm:.3f} {w*mm:.3f} {h*mm:.3f} re '+('f' if c else 'S'))
    def txt(t,x,y,h): o.append(f'0 0 0 rg BT /F1 {h*mm:.2f} Tf {x*mm:.2f} {y*mm:.2f} Td <{t.encode("utf-16-be").hex()}> Tj ET')
    o.append('0 0 0 RG 0.5 w')
    for x in (30,132): box(x,60,100,80);box(x+3,63,94,74)                          # 1/50：5m×4m の部屋が2つ（壁の厚み 15cm）
    for k in range(60): o.append(f'0.2 w {(250+k)*mm:.2f} {20*mm:.2f} m {(250+k)*mm:.2f} {22*mm:.2f} l S')   # 線の数を足すだけの目盛り
    box(40,60,40,3,'0.19 0.73 0.19');box(129,80,3,20,'0.19 0.73 0.19')              # 2m と 1m の緑の帯
    box(200,180,14,9,'0.19 0.73 0.19');txt('緑箇所：手すり取付の所',220,186,3);txt('FL0-2000mmまでコンパネ下地',220,182,3)
    txt('会議室',70,100,5);txt('事務室',172,100,5);txt('S=1/50',20,10,4)
    s='\n'.join(o).encode();B=[b'<</Type/Catalog/Pages 2 0 R>>',b'<</Type/Pages/Kids[3 0 R]/Count 1>>',b'<</Type/Page/Parent 2 0 R/MediaBox[0 0 %d %d]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>'%(420*mm,297*mm),b'<</Length %d>>stream\n'%len(s)+s+b'\nendstream',
      b'<</Type/Font/Subtype/Type0/BaseFont/HeiseiKakuGo-W5/Encoding/UniJIS-UTF16-H/DescendantFonts[6 0 R]>>',b'<</Type/Font/Subtype/CIDFontType0/BaseFont/HeiseiKakuGo-W5/CIDSystemInfo<</Registry(Adobe)/Ordering(Japan1)/Supplement 2>>/FontDescriptor 7 0 R>>',b'<</Type/FontDescriptor/FontName/HeiseiKakuGo-W5/Flags 4/FontBBox[-92 -250 1010 922]/ItalicAngle 0/Ascent 752/Descent -221/CapHeight 737/StemV 114>>']
    d=b'%PDF-1.5\n';at=[]
    for i,b in enumerate(B): at.append(len(d));d+=b'%d 0 obj'%(i+1)+b+b'endobj\n'
    x=len(d);return d+b'xref\n0 %d\n0000000000 65535 f \n'%(len(B)+1)+b''.join(b'%010d 00000 n \n'%a for a in at)+b'trailer<</Size %d/Root 1 0 R>>\nstartxref\n%d\n%%%%EOF'%(len(B)+1,x)
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox']);pg=b.new_page(viewport={'width':390,'height':844},device_scale_factor=2,is_mobile=True,has_touch=True)
    errs=[];pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.set_default_timeout(8000);pg.goto(U);pg.wait_for_timeout(800);pg.check('#nt_ok');pg.click('#nt_go');pg.wait_for_timeout(300);pg.click('#i_go');pg.wait_for_timeout(300)
    pid=pg.evaluate('location.hash').split('/')[2];P=f"(await import('./js/app.js')).state.projects.find(x=>x.id==='{pid}')";go=lambda n:(pg.evaluate(f"location.hash='#/p/{pid}/{n}'"),pg.wait_for_timeout(600))
    L=lambda:{k:v for k,v in pg.evaluate(f"async()=>({P}).lines.map(l=>[l.itemId,l.qty])")}
    go(2);pg.set_input_files('#dwgFile',{'name':'legend.pdf','mimeType':'application/pdf','buffer':pdf()})
    pg.wait_for_selector('#lgdOpen',timeout=90000);ok('帯に 2 か所と出る','2 か所' in pg.inner_text('#dwgLegend'));ok('開くまでは図に番号を出さない',pg.locator('.overlay text[data-px="14"]').count()==0);ok('押すまでは何も入らない',L()=={})
    go(4);ok('④確認で、入っていないと知らせる','図面の凡例に' in pg.inner_text('body'));go(2)
    pg.click('#lgdOpen');pg.wait_for_timeout(300);t=pg.inner_text('#lgdBox');ok('説明の字が図面のまま出る','緑箇所：手すり取付の所' in t);ok('長さ 3m・高さ 2m・6㎡','3m' in t and '6㎡' in t and pg.input_value('[data-lgh]')=='2')
    ok('図に枠と番号が2つ出る',pg.locator('.overlay text[data-px="14"]').count()==2);ok('品目はコンパネ',pg.input_value('[data-lgi]')=='b-konpa');pg.locator('#lgdBox').scroll_into_view_if_needed();pg.screenshot(path='tests/e2e/shots/legend.png')
    pg.click('[data-lgon]');pg.wait_for_timeout(300);ok('③工事に 6㎡ 入る',L()=={'b-konpa':6})
    pg.check('[data-lgw]');pg.wait_for_timeout(200);ok('貼る手間も入る',L()=={'b-konpa':6,'w-bW':6})
    n=[pg.evaluate('e=>e.closest("label").innerText.includes("1m")',e) for e in pg.query_selector_all('[data-lgm]')].index(True);pg.locator('[data-lgm]').nth(n).uncheck();pg.wait_for_timeout(200);ok('チェックを外した所は抜ける',L()=={'b-konpa':4,'w-bW':4})
    pg.wait_for_timeout(1500)   # 「元に戻す」は保存ごとに1段なので、保存を待ってから高さを直す
    pg.fill('[data-lgh]','1.5');pg.locator('[data-lgh]').blur();pg.wait_for_timeout(200);ok('高さを直すと㎡も変わる',L()=={'b-konpa':3,'w-bW':3})
    pg.click('#undoBtn');pg.wait_for_timeout(500);ok('元に戻すで、高さも行も戻る',L()=={'b-konpa':4,'w-bW':4} and pg.input_value('[data-lgh]')=='2')
    go(4);ok('入れた後は、④確認で知らせない','図面の凡例に' not in pg.inner_text('body'));go(2)
    # 縮尺を人が直した時は長さも直り、工事対象外の範囲の中は数えない（会議室の側の 2m の帯を囲む）
    q=lambda js:(pg.evaluate("async()=>{const p=%s,d=p.drawing;%s;(await import('./js/project.js')).syncDemoLines(p)}"%(P,js)),L())[1]
    ok('縮尺を ×2 にすると、長さも2倍',q('d.scaleUser=2')=={'b-konpa':8,'w-bW':8});ok('工事対象外の範囲の中は数えない',q("delete d.scaleUser;d.outZones=[{id:'z',poly:[[1,2],[5,2],[5,4],[1,4]]}]")=={});ok('範囲を消すと戻る',q('delete d.outZones')=={'b-konpa':4,'w-bW':4})
    pg.click('[data-lgoff]');pg.wait_for_timeout(300);ok('外すと行も消える',L()=={});ok('画面のエラーなし',not errs);print(errs);b.close()
sys.exit(1 if bad else 0)
