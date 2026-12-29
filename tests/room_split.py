"""部屋の「広さ」と「分け方」を、別々に採点する物差し（2026-12-29・かつ「今のカクに足りない物差しは入れていこう」）

広さの合計が合っていても、2つの部屋が1つにくっついていたり、1つの部屋が2つに分かれていたりすると、見積もりの中身は違う。
合計だけの点では見えないので、部屋の形（床の外まわり）を正解と重ねて、1部屋ずつ対にする。

  広さ    正解の部屋の合計と、読み取った部屋の合計の差
  分け方  正解の部屋と読み取った部屋が、1対1で重なっているか（重なり ÷ 合わせた広さ が 5割以上なら同じ部屋）
          f1 = 2 × 対になった数 ÷（正解の数 + 読み取った数）。くっつき・分かれすぎ・余りがあると下がる

考え方だけ、床の広さと部屋の分け方を別々に測るベンチマークを参考にした。式も書き方も自前で、データやプログラムは使っていない。

使い方（1）：regress_drawing.py が、図面ごとに呼ぶ
使い方（2）：python3 tests/room_split.py < 入力.json
            入力 = {"answers": [[輪, …], …], "rooms": [[輪, …], …]}（1部屋＝輪の一覧、輪＝[[x, y], …]、単位は m）
図面の名前・座標は、返す値に入れない。標準の Python だけで動く。
"""
import json
import sys

STEP = 0.05   # この間かく（m）の横線で切って、重なりを測る
MATCH = 0.5   # 重なり ÷ 合わせた広さ が、これ以上なら同じ部屋
TIGHT = 0.9   # これ以上なら、形もきっちり合っている（5割だけだと、もうほとんど満点で、良くなったかが見えない）
TINY = 0.05   # これより小さい形（㎡）は数えない


def _merge(spans):
    out = []
    for a, b in sorted(spans):
        if out and a <= out[-1][1]:
            out[-1] = (out[-1][0], max(out[-1][1], b))
        else:
            out.append((a, b))
    return out


def shape(rings, strips=()):
    """部屋の形 → {横線の番号: [(左, 右), …]}。同じ所が2重にあっても1回だけ数える。
    rings＝外まわりの輪、strips＝足した床の帯 (左, 右, 下, 高さ)（部屋の holes.runs）"""
    rows = {}
    for p in rings:
        if len(p) < 3:
            continue
        ys = [q[1] for q in p]
        edges = [(p[i - 1], p[i]) for i in range(len(p))]
        for k in range(int(min(ys) // STEP), int(max(ys) // STEP) + 1):
            y = (k + 0.5) * STEP
            xs = sorted((b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0] for a, b in edges if (a[1] > y) != (b[1] > y))
            if xs:
                rows.setdefault(k, []).extend((xs[i], xs[i + 1]) for i in range(0, len(xs) - 1, 2))
    for x0, x1, y0, h in strips:
        for k in range(int(y0 // STEP), int((y0 + h) // STEP) + 1):
            if y0 <= (k + 0.5) * STEP < y0 + h:
                rows.setdefault(k, []).append((x0, x1))
    return {k: _merge(v) for k, v in rows.items()}


def join(shapes):
    rows = {}
    for s in shapes:
        for k, v in s.items():
            rows.setdefault(k, []).extend(v)
    return {k: _merge(v) for k, v in rows.items()}


def size(s):
    return sum(b - a for row in s.values() for a, b in row) * STEP


def common(s, t):
    if len(t) < len(s):
        s, t = t, s
    return sum(max(0.0, min(b, d) - max(a, c)) for k, row in s.items() for a, b in row for c, d in t.get(k, ())) * STEP


def has(s, x, y):
    return any(a <= x <= b for a, b in s.get(int(y // STEP), ()))


def score(answers, rooms, off=None):
    """answers・rooms＝ shape() の一覧。正解に部屋の形がある図面用。off＝アプリが部屋にしなかった区画（階段・PS など対象外）の形"""
    a = [size(s) for s in answers]
    rooms = [s for s in rooms if size(s) >= TINY]
    b = [size(s) for s in rooms]
    C = [[common(s, t) for t in rooms] for s in answers]
    na, nb = range(len(a)), range(len(b))
    pair, used = {}, set()
    for v, i, j in sorted(((C[i][j] / (a[i] + b[j] - C[i][j]), i, j) for i in na for j in nb if C[i][j] > 0), reverse=True):
        if v >= MATCH and i not in pair and j not in used:
            pair[i] = (j, v)
            used.add(j)
    inside = [j for j in nb if sum(C[i][j] for i in na) >= b[j] * 0.5]          # 正解の部屋の中にある部屋
    covers = {j: [i for i in na if C[i][j] >= a[i] * 0.5] for j in nb}           # その部屋が半分以上おおっている正解の部屋
    joined = [i for i in na if i not in pair and any(i in v and len(v) > 1 for v in covers.values())]
    skipped = [i for i in na if i not in pair and i not in joined and off and common(answers[i], off) >= a[i] * 0.5]
    spare = [j for j in inside if j not in used]                                  # 正解の部屋の中で、余っている部屋
    double = [j for j in spare if any(k != j and common(rooms[j], rooms[k]) >= b[j] * 0.5 for k in nb)]   # 余りのうち、ほかの部屋と同じ床
    n, m = len(pair), len(a) + len(b)
    return {
        'answers': len(a), 'rooms': len(b), 'match': n,
        'tight': sum(v >= TIGHT for _, v in pair.values()),   # 対になった中で、形もきっちり合っている部屋
        'joined': len(joined),                          # ほかの部屋とくっついている正解の部屋
        'off': len(skipped),                            # アプリが対象外にした正解の部屋（階段・PS など。点は付かない）
        'lost': len(a) - n - len(joined) - len(skipped),   # 取れていない・形が大きく違う正解の部屋
        'spare': len(spare),                            # 分かれすぎ・2重（正解の部屋の中で余っている部屋）
        'double': len(double),                          # 余りのうち、同じ床を二度数えている物
        'outside': len(b) - len(inside),                # 正解の部屋が無い所を部屋にしている
        'f1': round(2 * n / m, 4) if m else 1.0,
        'overlap': round(sum(v for _, v in pair.values()) / n, 3) if n else 0.0,   # 対になった部屋の重なり具合
        'fit': [round(pair[i][1], 3) if i in pair else 0.0 for i in na],   # 正解の部屋ごとの重なり具合（対になっていない部屋は0。参考）
        'answer_area': round(sum(a), 2), 'area': round(sum(b), 2),
    }


def score_points(points, rooms, fine=None, off=None):
    """points＝[(x, y, ㎡), …]。正解が部屋の中の点と㎡だけの図面用（余りは分からない）。
    fine＝1区画ずつの部屋。まとめ方（rooms）と 1区画ずつ（fine）の、どちらかで1部屋に取れていれば合い
    （便所のブースを、便所にまとめて数えるか 1つずつ数えるかは、正解によって違うため）。
    tight＝合いの中で広さも近い（0.3㎡か15%以内）、near＝点の真下に部屋が無く、すぐ横（80cmまで）で見つけた、one＝片方の数え方だけで合い。
    部屋の形の正解が無いので、部屋の場所がずれた事には気づけない（形のある図面で見る）"""
    around = [(0, 0)] + [(r * u, r * v) for r in (0.1, 0.2, 0.3, 0.45, 0.6, 0.8) for u, v in ((1, 0), (-1, 0), (0, 1), (0, -1), (0.7, 0.7), (-0.7, 0.7), (0.7, -0.7), (-0.7, -0.7))]

    def look(group):
        b, own, near = [size(s) for s in group], [], []
        for x, y, _ in points:   # 点が家具の上に乗っていたら、すぐ横を見る
            v = None
            for k, (u, w) in enumerate(around):
                h = [j for j, s in enumerate(group) if b[j] >= TINY and has(s, x + u, y + w)]
                if h:
                    v = min(h, key=lambda j: b[j])
                    break
                if off and has(off, x + u, y + w):
                    v = 'off'
                    break
            own.append(v)
            near.append(k > 0 and v not in (None, 'off'))
        said = ['off' if j == 'off' else 'lost' if j is None else 'joined' if own.count(j) > 1
                else 'match' if min(b[j], p[2]) >= MATCH * max(b[j], p[2]) else 'lost' for j, p in zip(own, points)]
        return [(v, v == 'match' and abs(b[j] - p[2]) <= max(0.3, p[2] * 0.15), q) for v, j, p, q in zip(said, own, points, near)]

    A = look(rooms)
    B = look(fine) if fine is not None else A
    best = [next(k for k in ('match', 'off', 'lost', 'joined') if k in (p[0], q[0])) for p, q in zip(A, B)]
    hit = [[x for x in q if x[0] == 'match'] for q in zip(A, B)]
    return {'answers': len(points), **{k: best.count(k) for k in ('match', 'joined', 'off', 'lost')},
            'tight': sum(any(x[1] for x in h) for h in hit), 'near': sum(bool(h) and all(x[2] for x in h) for h in hit), 'one': sum(len(h) == 1 for h in hit)}


def total(scores):
    """図面ごとの点を足す（部屋の形の正解がある図面だけ。点だけの正解は、アプリの部屋の数が分からないので f1 を出せない）。広さは、足りない図面と多い図面で打ち消し合うので、図面ごとの差の平均も出す"""
    S = [s for s in scores if s and 'rooms' in s]
    keys = ('answers', 'rooms', 'match', 'tight', 'joined', 'off', 'lost', 'spare', 'double', 'outside')
    T = {k: sum(s.get(k, 0) for s in S) for k in keys}
    m = T['answers'] + T['rooms']
    T['f1'] = round(2 * T['match'] / m, 4) if m else None
    A = [(s['area'], s['answer_area']) for s in S if s.get('answer_area')]
    T['area_diff'] = round((sum(x for x, _ in A) / sum(y for _, y in A) - 1) * 100, 2) if A else 0.0
    T['area_diff_mean'] = round(sum(abs(x / y - 1) for x, y in A) / len(A) * 100, 2) if A else 0.0
    return T


# 画面で「部屋にする」を押した後の、部屋の形をもらう（どの版のアプリでも取れる物だけを使う）
ROOMS_JS = r"""async pid => {
  const a = await import('./js/app.js'), p = a.state.projects.find(x => x.id === pid), d = p && p.drawing;
  if (!d || !d.plan) return { rooms: [], zones: [] };
  const h = document.querySelector('#dwgFaces');
  if (h) { const b = document.createElement('button'); b.dataset.act = 'lMakeAll'; h.appendChild(b); b.click(); await new Promise(r => setTimeout(r, 300)); document.querySelectorAll('.modal-bg').forEach(m => m.remove()); }
  const F = new Map(d.plan.faces.map(f => [f.i, f.poly])), made = new Set(p.rooms.flatMap(r => r.faces || []));
  return { rooms: p.rooms.filter(r => (r.faces || []).length).map(r => ({ faces: r.faces, rings: r.faces.map(i => F.get(i)).filter(Boolean),
      strips: r.holes && r.holes.runs && !r.noHoles ? r.holes.runs.map(q => [q[0], q[1], q[2], r.holes.cs]) : [] })),
    zones: (d.zones || []).map(z => z.faces || []), off: d.plan.faces.filter(f => !made.has(f.i)).map(f => f.poly) };
}"""


def measure(answer, got):
    """answer＝正解（*.answer.json）、got＝ROOMS_JS の結果 → {'zone': 名前でまとめた部屋の点, 'room': 1区画ずつ部屋にした時の点}（正解が点だけの図面は 'points'）"""
    R = [g for g in answer.get('rooms') or []]
    if not R:
        return None
    u = (answer.get('unit_scale_to_mm') or 1) / 1000
    rooms = [shape(r['rings'], r.get('strips') or ()) for r in got['rooms']]
    own = {i: k for k, r in enumerate(got['rooms']) for i in r['faces']}
    groups = [sorted({own[i] for i in z if i in own}) for z in got['zones']]
    groups += [[k] for k in range(len(rooms)) if not any(k in g for g in groups)]
    zones = [join([rooms[k] for k in g]) for g in groups if g]
    off = shape(got.get('off') or [])
    if all(g.get('poly') for g in R):
        A = [shape([[[x * u, y * u] for x, y in g['poly']]]) for g in R]
        return {'zone': score(A, zones, off), 'room': score(A, rooms, off)}
    if all(g.get('point_inside') for g in R):
        P = [(g['point_inside'][0] * u, g['point_inside'][1] * u, g.get('area_m2') or g.get('area') or 0) for g in R]
        return {'points': score_points(P, zones, rooms, off)}
    return None


if __name__ == '__main__':
    q = json.load(sys.stdin)
    f = lambda k: [shape(r) for r in q[k]]
    off = shape(q.get('off') or [])
    print(json.dumps(score_points(q['points'], f('rooms'), f('fine') if 'fine' in q else None, off) if 'points' in q else score(f('answers'), f('rooms'), off)))
