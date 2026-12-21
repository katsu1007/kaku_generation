"""既存の正解付きDXFで確認の印を検証。KAKU_TESTS と起動済みの KAKU_URL を使う。"""
import json
import os
from pathlib import Path

from playwright.sync_api import sync_playwright

root = Path(os.environ.get('KAKU_TESTS', '../gaisan/kaku-tests'))
drawing = root / 'fixtures/fix_tests7/b7_food_factory.dxf'
rooms = json.loads(drawing.with_suffix('.answer.json').read_text())['rooms']
url = os.environ.get('KAKU_URL', 'http://127.0.0.1:8765/').rstrip('/') + '/'

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.environ.get('KAKU_CHROMIUM'))
    page = browser.new_page(service_workers='block')
    page.goto(url)
    page.wait_for_function("()=>document.querySelector('#view button, #nt_ok')")
    pid = page.evaluate("""async () => {
        const a = await import('./js/app.js');
        a.state.settings.noticeSeen = a.state.settings.introSeen = 1;
        await a.saveSettings();
        const p = a.newProject({name:'test'});
        await a.flush();
        return p.id;
    }""")
    page.goto(f'{url}#/p/{pid}/2')
    page.set_input_files('#dwgFile', str(drawing))
    page.wait_for_selector('#dwgFaces button', state='attached', timeout=90000)
    results = page.evaluate("""async ([pid, rooms]) => {
        const {state} = await import('./js/app.js');
        const {pip} = await import('./js/lighting.js');
        const {faces} = state.projects.find(p => p.id === pid).drawing.plan;
        return rooms.map(r => {
            const [x,y] = r.point_inside;
            const face = faces.find(f => pip(x/1000, y/1000, f.poly));
            return face && [face.area, !!face.v2diff];
        });
    }""", [pid, rooms])
    browser.close()

checked = 0
for room, result in zip(rooms, results):
    assert result, room['name']
    area, flagged = result
    error = abs(area / room['area_m2'] - 1)
    if 'ブース込み' in room.get('note', '') and error > .10:
        assert flagged, room['name']
        checked += 1
    elif error <= .05:
        assert not flagged, room['name']
print(f'食品工場の正解点 {len(results)} 室を照合、ブース込みで10%超ずれた {checked} 室に印')
