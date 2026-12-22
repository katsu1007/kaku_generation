"""ローカルの②部屋で、既存の正解付きDXFの確認理由と部屋化を検証する。"""
import os
from pathlib import Path
from urllib.parse import urlsplit

from playwright.sync_api import sync_playwright

fixtures = Path(os.getenv('KAKU_TESTS', '../gaisan/kaku-tests')) / 'fixtures'
url = os.getenv('KAKU_URL', 'http://127.0.0.1:8765/').rstrip('/') + '/'
origin = urlsplit(url)
if origin.hostname not in ('localhost', '127.0.0.1'):
    raise ValueError('ローカルサーバーを指定してください')

cases = {
    'fix_tests7/b7_food_factory.dxf': ('通路の分断', '掃除用具庫'),
    'fix_tests5/fix5_rotated37_clinic.dxf': ('通路の分断', '個室と共用部分'),
    'fix_tests7/b7_nursery_curve.dxf': ('個室と共用部分',),
    'fix_tests1/F3_small_office.dxf': (),
}
reasons = {reason for expected in cases.values() for reason in expected}
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('KAKU_CHROMIUM'))
    ctx = browser.new_context(service_workers='block')
    ctx.route('**/*', lambda route: route.continue_()
              if urlsplit(route.request.url).netloc == origin.netloc else route.abort())
    page = ctx.new_page()
    page.goto(url)
    page.wait_for_selector('#view button, #nt_ok', state='attached')
    if page.locator('#nt_ok').count():
        page.check('#nt_ok')
        page.click('#nt_go')
    for drawing, expected in cases.items():
        pid = page.evaluate("""async () => {
            const app = await import('./js/app.js');
            app.state.settings.introSeen = 1;
            await app.saveSettings();
            const p = app.newProject({name:'review'});
            await app.flush();
            return p.id;
        }""")
        page.goto(url + '#/p/' + pid + '/2')
        page.set_input_files('#dwgFile', fixtures / drawing)
        page.wait_for_selector('#dwgFaces button', state='attached', timeout=120000)
        rows = page.locator('#dwgReview [data-rv-act=zoom][data-rv-kind=face]')
        texts = rows.all_text_contents()
        for reason in reasons:
            assert sum(reason in t for t in texts) == int(reason in expected), (drawing, reason)
        assert not page.evaluate("""async () => (await import('./js/app.js')).state.projects
            .find(p => p.id === location.hash.split('/')[2]).rooms.length""")
        print(drawing, 'OK', flush=True)
    browser.close()
