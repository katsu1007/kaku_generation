import sys,json
from playwright.sync_api import sync_playwright
F=sys.argv[1];out=sys.argv[2]
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox']);pg=b.new_page(viewport={'width':460,'height':1000},device_scale_factor=2)
    errs=[];pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto('http://localhost:8765/');pg.wait_for_timeout(800)
    pg.evaluate("async()=>{const a=await import('./js/app.js');a.state.settings.noticeSeen=1;a.state.settings.introSeen=1;a.state.settings.theme='dark';a.applyTheme()}")
    pid=pg.evaluate("async()=>{const a=await import('./js/app.js');const p=a.newProject({name:'t'});await a.flush();return p.id}")
    pg.goto(f'http://localhost:8765/#/p/{pid}/2');pg.wait_for_timeout(300);pg.set_input_files('#dwgFile',F)
    for i in range(300):
        pg.wait_for_timeout(1000)
        if pg.locator('.modal [data-later]').count(): pg.click('.modal [data-later]')
        pg.evaluate("()=>{const m=document.querySelector('.modal-bg');if(!m)return;if(m.innerText.includes('縮尺を選んで')){const b=[...m.querySelectorAll('button')].find(b=>b.innerText.includes('寸法から'));if(b)b.click();}else if(document.querySelector('#nt_ok')){const c=document.querySelector('#nt_ok');c.checked=true;c.dispatchEvent(new Event('change',{bubbles:true}));document.querySelector('#nt_go').click()}}")
        if pg.evaluate("async()=>{const a=await import('./js/app.js');const p=a.state.projects.find(x=>x.id==='%s');return !!(p.drawing&&p.drawing.plan&&p.drawing.fixtures)}"%pid): break
    pg.wait_for_timeout(1500)
    for k in range(5):
        if not pg.locator('.modal-bg').count(): break
        print('modal:',pg.inner_text('.modal-bg')[:200].replace('\n',' / '))
        if pg.locator('#nt_ok').count(): pg.evaluate("()=>{const c=document.querySelector('#nt_ok');c.checked=true;c.dispatchEvent(new Event('change',{bubbles:true}));document.querySelector('#nt_go').click()}")
        else: pg.keyboard.press('Escape')
    J="async()=>{const a=await import('./js/app.js');const p=a.state.projects.find(x=>x.id==='%s');"%pid
    pg.wait_for_timeout(6000)
    d=pg.evaluate(J+"const d=p.drawing;return {doors:d.doors,doorPairs:d.doorPairs,open:d.open,openWall:d.openWall,zones:d.zones,polyFaces:d.polyFaces,faceOff:d.faceOff,offAuto:d.offAuto,segs:d.plan.segs,sg:d.plan.sg,gk:d.plan.gk,pen:d.plan.pen,kinds:d.plan.kinds,faces:d.plan.faces.map(f=>({i:f.i,no:f.no,area:f.area,perim:f.perim,poly:f.poly,cx:f.cx,cy:f.cy,name:f.name||null})),fx:(d.fixtures||[]).map(x=>({t:x.t||x.type,b:x.b||x.box,name:x.name})),img:d.plan.pdfImg&&{w:d.plan.pdfImg.w,h:d.plan.pdfImg.h,m:d.plan.pdfImg.m},src:d.plan.pdfImg&&d.plan.pdfImg.src,keys:Object.keys(d),pkeys:Object.keys(d.plan)}}")
    json.dump(d,open(out,'w'),ensure_ascii=False)
    print(len(d['faces']),d['keys'],d['pkeys'])
    print(errs or 'no errors');b.close()
