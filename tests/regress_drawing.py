"""使い方: KAKU_TESTS=../gaisan/kaku-tests python3 tests/regress_drawing.py [実図面.jww]
新しいKAKUの「②部屋 → 図面を選ぶ」で全部のテスト図面を読み、区画の数と部屋の面積を、正解と前のKAKUの点数（baseline.json）と比べる"""
import argparse, glob, json, os
from pathlib import Path
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright
import room_split  # 部屋の「広さ」と「分け方」を別々に採点する（tests/room_split.py）
H0=os.environ.get('KAKU_TESTS','../gaisan/kaku-tests')  # 非公開の gaisan リポジトリの kaku-tests（図面と正解はここには入れない）
URL=os.environ.get('KAKU_URL','http://localhost:8765/')  # 新しいKAKUを置いたローカルのサーバー
parser = argparse.ArgumentParser(description='既存の正解付き図面を通常の画面から読み込む回帰テスト')
parser.add_argument('jww', nargs='?')
parser.add_argument('--expect-count', type=int)
parser.add_argument('--scores', type=Path, help='今回の採点を保存（図面や座標は含まない）')
parser.add_argument('--against', type=Path, help='固定された正解で別のコミットを実測した採点と比較')
parser.add_argument('--summary-only', action='store_true', help='図面名やブラウザのエラー詳細を出力しない')
args = parser.parse_args()
if args.against:
    base = json.loads(args.against.read_text())
elif args.scores:
    base = None
else:
    manifest = Path(H0) / 'baseline-generation.json'
    base = json.loads((manifest if manifest.exists() else Path(H0) / 'baseline.json').read_text())

files = sorted(glob.glob(H0 + '/fixtures/*/*.answer.json'))
if not files or args.expect_count is not None and len(files) != args.expect_count:
    raise SystemExit(f'正解付きDXFは {len(files)} 枚（期待 {args.expect_count}）')
items = [(os.path.relpath(f, H0+'/fixtures').removesuffix('.answer.json'),
          f.removesuffix('.answer.json')+'.dxf', json.loads(Path(f).read_text())) for f in files]
if args.jww:
    items.append(('__jww__', args.jww, {}))
if sum(not Path(path).is_file() for _, path, _ in items):
    raise SystemExit('正解資料に対応する図面ファイルがありません')

origin = urlsplit(URL).netloc
errs=[];res={}
with sync_playwright() as p:
    browser_args = {'executable_path': os.environ['KAKU_CHROMIUM']} if os.environ.get('KAKU_CHROMIUM') else {}
    b=p.chromium.launch(**browser_args)
    ctx=b.new_context(viewport={'width':1280,'height':900}, service_workers='block')
    ctx.route('**/*', lambda route: route.continue_() if urlsplit(route.request.url).netloc == origin else route.abort())
    pg=ctx.new_page()
    pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto(URL)
    pg.wait_for_function("()=>document.querySelector('#view button, #nt_ok')")
    pg.evaluate("async()=>{const a=await import('./js/app.js');a.state.settings.noticeSeen=1;a.state.settings.introSeen=1;await a.saveSettings()}")
    if pg.locator('#nt_ok').count():
        pg.locator('#nt_ok').check()
        pg.locator('#nt_go').click()
    for key,path,A in items:
        pid=pg.evaluate("async()=>{const a=await import('./js/app.js');const p=a.newProject({name:'test'});await a.flush();return p.id}")
        pg.goto(URL+f'#/p/{pid}/2')
        pg.set_input_files('#dwgFile',path)
        try: pg.wait_for_function("()=>document.querySelector('#dwgFaces button')||/読み込めません|見つかりません/.test((document.querySelector('#dwgStatus')||{}).textContent||'')",timeout=90000)
        except Exception:
            res[key] = {'err': 'timeout'}
            if not args.summary_only: print('  時間切れ', key, flush=True)
            continue
        d=pg.evaluate("async()=>{const a=await import('./js/app.js');const p=a.state.projects.find(x=>x.id==='"+pid+"');return p.drawing?{areas:p.drawing.plan.faces.map(f=>f.area),fx:p.drawing.fixtures||[],open:p.drawing.open||{}}:{areas:[],fx:[],open:{}}}")
        if not d['areas']:
            res[key] = {'err': 'no faces'}
            continue
        areas=d['areas']
        r={'faces':len(areas),'fxc':{},'open':round(sum(x['len'] for v in d['open'].values() for x in v),2)}
        for x in d['fx']: r['fxc'][x['t']]=r['fxc'].get(x['t'],0)+1
        if A.get('fixtures') is not None and key!='__jww__':
            det=[{'t':x['t'],'b':x['b'],'back':x.get('back')} for x in d['fx']]
            fx=A.get('fixtures',[]);used=set();h=t=bk=0
            for a in fx:
                ab=a.get('bbox') or a.get('bbox_mm');cx=(ab[0]+ab[2])/2;cy=(ab[1]+ab[3])/2
                m=[i for i,q in enumerate(det) if i not in used and q['b'][0]*1000-50<=cx<=q['b'][2]*1000+50 and q['b'][1]*1000-50<=cy<=q['b'][3]*1000+50]
                if not m:continue
                q=det[m[0]];used.add(m[0]);h+=1
                if q['t']==a['type'] or (a['type'] in('slop',) and q['t']=='sink'):t+=1
                if q.get('back')==a.get('back') or q.get('back') in ((a.get('back_alt') or [])+([a['back2']] if a.get('back2') else [])):bk+=1
            r.update({'hit':h,'type':t,'back':bk,'extra':len(det)-len(used),'n':len(fx)})
        if A.get('rooms'):
            used=set();hr=0
            for rm in A['rooms']:
                ar=rm.get('area') or rm.get('area_m2') or 0
                m=[i for i,v in enumerate(areas) if i not in used and ar and abs(v-ar)<=max(.3,ar*.15)]
                if m:used.add(m[0]);hr+=1
            r['room']=hr;r['rooms']=len(A['rooms'])
            # 上の room は「広さの近い区画があるか」だけで、場所も分け方も見ていない。部屋の形を重ねた点も付ける
            r['split']=room_split.measure(A,pg.evaluate(room_split.ROOMS_JS,pid))
        res[key] = r
        if not args.summary_only: print('  読んだ', key, r['faces'], r['fxc'], flush=True)
    b.close()

if args.scores:
    args.scores.write_text(json.dumps(res, ensure_ascii=False))
bad, hint = [], []   # hint＝不合格にはしない、見ておく事
if base is not None and args.against and res.keys() != base.keys():
    bad.append('比較する図面セットが一致しません')
for index, (k, r) in enumerate(res.items(), start=1):
    label = f'図面 {index}' if args.summary_only else k
    if 'err' in r:
        bad.append(f"{label} 読み取り失敗 ({r['err']})")
        continue
    if base is None:
        continue
    o = base.get(k)
    if not o or 'err' in o:
        bad.append(f'{label} 比較できる計測値がありません')
        continue
    if k == '__jww__' and not args.against:
        tot = {}
        for item, count in o.get('c', {}).items():
            kind = item.split(':')[0]
            tot[kind] = tot.get(kind, 0) + count
        if r['fxc'] != tot: bad.append(f'{label} 器具数が前と違います')
        continue
    for metric in ('hit', 'type', 'back', 'room'):
        if r.get(metric, 0) < o.get(metric, 0):
            bad.append(f"{label} {metric}: {o[metric]} → {r.get(metric, 0)}")
    if r.get('extra', 0) > o.get('extra', 0):
        bad.append(f"{label} extra: {o.get('extra', 0)} → {r['extra']}")
    # 分け方：合計の広さが合っていても、部屋がくっついた・分かれた・抜けたら知らせる（前の採点に無ければ比べない）
    for level, now in (r.get('split') or {}).items():
        was = (o.get('split') or {}).get(level)
        if was and now['match'] < was['match']:
            bad.append(f"{label} 部屋の分け方（{level}）1対1で合う部屋: {was['match']} → {now['match']}（正解 {now['answers']}）")
        elif was and now.get('f1', 1) < was.get('f1', 1) - 1e-9:
            bad.append(f"{label} 部屋の分け方（{level}）点: {was['f1']} → {now['f1']}（余り {was['spare']} → {now['spare']}、正解の外 {was['outside']} → {now['outside']}）")
        elif was and now.get('tight', 0) < was.get('tight', 0):
            bad.append(f"{label} 部屋の分け方（{level}）{'広さも近い' if level == 'points' else '形もきっちり合う'}部屋: {was['tight']} → {now['tight']}")
        elif was and level != 'points' and now['double'] > was.get('double', 0):
            bad.append(f"{label} 部屋の分け方（{level}）同じ床を二度数えた部屋: {was.get('double', 0)} → {now['double']}")
        elif was and now.get('one', 0) > was.get('one', 0):
            hint.append(f"{label} 部屋の分け方（{level}）まとめた数え方か1区画ずつの、片方でしか合わない部屋: {was.get('one', 0)} → {now['one']}")
        elif was and was.get('fit') and len(was['fit']) == len(now.get('fit') or []) and max(p - q for p, q in zip(was['fit'], now['fit'])) > 0.05:
            p, q = max(zip(was['fit'], now['fit']), key=lambda v: v[0] - v[1])
            hint.append(f"{label} 部屋の分け方（{level}）重なり具合が下がった部屋があります: {p} → {q}")   # 不合格にはしない
    if r['faces'] != o['faces']:
        bad.append(f"{label} faces: {o['faces']} → {r['faces']}")
    if not args.summary_only:
        print(label, {m: r[m] for m in ('faces', 'hit', 'type', 'back', 'extra', 'room', 'open') if m in r})

for level, word in (('zone', '名前でまとめた部屋'), ('room', '1区画ずつの部屋'), ('points', '点だけの正解')):
    S = [r['split'][level] for r in res.values() if r.get('split') and level in r['split']]
    if S and level != 'points':
        T = room_split.total(S)
        print(f"{word}（{len(S)} 枚）: 分け方の点 {T['f1']}（正解 {T['answers']}・合う {T['match']}（うち形もきっちり {T['tight']}）・くっつき {T['joined']}・対象外にした {T['off']}・取れていない {T['lost']}・余り {T['spare']}（うち同じ床の2重 {T['double']}）・正解の外 {T['outside']}）／広さの合計の差 {T['area_diff']:+}%・図面ごとの差の平均 {T['area_diff_mean']}%")
    elif S:
        T = {k: sum(x[k] for x in S) for k in S[0]}
        print(f"{word}（{len(S)} 枚。部屋の場所のずれは分からない）: 正解 {T['answers']}・合う {T['match']}（うち広さも近い {T['tight']}、点のすぐ横で見つけた {T['near']}、片方の数え方だけ {T['one']}）・くっつき {T['joined']}・対象外にした {T['off']}・取れていない {T['lost']}")

if errs:
    bad.append(f'ブラウザのJavaScriptエラー {len(errs)}件')
    if not args.summary_only: print(*errs[:3], sep='\n')
print(f'正解付きDXF {len(files)} 枚、読み取り成功 {sum("err" not in res[k] for k, _, _ in items if k != "__jww__")} 枚')
if hint: print('参考：', *hint, sep='\n')
if bad:
    print(*bad, sep='\n')
    raise SystemExit(1)
print('採点完了' if base is None else '回帰なし')
