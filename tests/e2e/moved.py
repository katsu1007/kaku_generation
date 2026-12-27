# 読んでいる間に移った先の画面が、前の案件に化けないか／狭い部屋の名前
import subprocess,time,sys
from playwright.sync_api import sync_playwright
import os
D=os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))));sv=subprocess.Popen(['python3','-m','http.server','8816','--bind','127.0.0.1','-d',D],stdout=-3,stderr=-3);time.sleep(1);U='http://127.0.0.1:8816/index.html'
def ok(n,b,x=''): print(('○ ' if b else '× ')+n,x,flush=True)
try:
  with sync_playwright() as p:
    b=p.chromium.launch(executable_path=os.environ.get('CHROME','/usr/bin/google-chrome'),args=['--no-sandbox'])
    for to in ('乙','一覧','③','そのまま'):
        c=b.new_context(viewport={'width':390,'height':844},service_workers='block');g=c.new_page();er=[];g.on('pageerror',lambda e:er.append(str(e)[:150]));g.goto(U);g.wait_for_timeout(700)
        ids=g.evaluate("async()=>{const A=await import('/js/app.js');const a=A.newProject({name:'甲'}),b=A.newProject({name:'乙'});await A.flush();return [a.id,b.id]}")
        g.goto(U+'#/p/'+ids[0]+'/2');g.wait_for_selector('#dwgFile',state='attached');g.evaluate("()=>{window.__t=[];new MutationObserver(m=>m.forEach(x=>x.addedNodes.forEach(n=>{const t=n.textContent;if(/区画|読み込めません/.test(t)&&t.length<140)__t.push(t)}))).observe(document.body,{childList:true,subtree:true})}");g.set_input_files('#dwgFile',D+'/tests/z3/10_clinic_plan.dxf');g.wait_for_timeout(250)
        h={'乙':'#/p/'+ids[1]+'/2','一覧':'#/','③':'#/p/'+ids[0]+'/3'}.get(to)
        if h: g.evaluate("h=>{location.hash=h}",h)
        g.wait_for_function("async()=>{const A=await import('/js/app.js');return A.state.projects.some(p=>p.drawing)}",timeout=12000);g.wait_for_timeout(900)
        n=g.evaluate("(document.querySelector('[data-out=pname]')||{}).textContent||''");t=' / '.join(g.evaluate("__t"))
        if to=='乙':
            ok('乙の画面のまま（甲に化けない）',n=='乙' and ids[1] in g.evaluate("document.querySelector('.steps a').href"),n);print('  出ている窓:',g.evaluate("(document.querySelector('.modal-bg')||{}).innerText||''")[:160].replace('\n','/'));g.evaluate("document.querySelectorAll('.modal-bg').forEach(m=>m.remove())");g.click('#addRoom',timeout=4000);g.wait_for_timeout(200);d=g.evaluate("async()=>{const A=await import('/js/app.js');return Object.fromEntries(A.state.projects.map(p=>[p.name,p.rooms.length]))}");ok('  「部屋を足す」は乙に入る',d=={'甲':0,'乙':1},d)
        elif to=='③': ok('同じ案件の③へ移っても、読んだ図面が出る',g.locator('svg:visible').count()>3 and g.evaluate("document.querySelector('.steps .on .n').textContent")=='3')
        elif to=='そのまま': ok('そのまま待つと図面が出る',n=='甲' and '14' in t)
        ok('  間違った「読み込めませんでした」が出ない','読み込めませんでした' not in t,t[:90]);ok('  エラーなし',not er,er);c.close()
    b.close()
finally: sv.terminate()
