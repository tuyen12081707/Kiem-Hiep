"""
Dựng toàn bộ nhân vật của Thần Kiếm Lục trong Blender rồi xuất GLB.

    npm run models            (gọi Blender ở chế độ nền)

Lưới người gốc: Blender Studio "Human Base Meshes" (CC0). Trên đó script nặn lại tỉ lệ và khuôn mặt,
dựng y phục nhiều lớp, tóc theo lọn, giáp, mũ, tính trọng số xương, nướng AO vào vertex color và tạo shape key cho avatar.

Hệ trục Blender: mặt nhìn về -Y, Z lên. Khi xuất glTF thành +Z phía trước, Y lên, khớp với game.
Vật liệu đặt tên theo VÙNG (skin, robe, robe2, trim, ...). Game tự tô màu theo bảng màu trong rigStyles.ts.
"""
import bpy, sys, os, json, math
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from mathutils.kdtree import KDTree

ARGS = sys.argv[sys.argv.index('--') + 1:]
SRC, OUT = ARGS[0], ARGS[1]
ONLY = ARGS[2].split(',') if len(ARGS) > 2 else None
rng = np.random.default_rng(7)

JOINTS = ['body', 'hips', 'spine', 'chest', 'head', 'shR', 'elR', 'haR', 'shL', 'elL', 'haL', 'thR', 'knR', 'ftR', 'thL', 'knL', 'ftL']
J = {n: i for i, n in enumerate(JOINTS)}
V = lambda *a: np.array(a, float)
unit = lambda a: a / (np.linalg.norm(a, axis=-1, keepdims=True) + 1e-12)
def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)

# ───────────────────────── Lưới tối giản: verts, faces, vùng, trọng số ─────────────────────────
class Mesh:
    def __init__(s, v, f, region, w=None, part='base'):
        s.v = np.array(v, float).reshape(-1, 3); s.f = [tuple(int(i) for i in x) for x in f]
        s.region = region; s.w = w; s.part = part; s.uv = None
    def copy(s, region=None):
        m = Mesh(s.v.copy(), list(s.f), region or s.region, None if s.w is None else s.w.copy(), s.part); return m
    def keep(s, mask):
        """Giữ các mặt mà mọi đỉnh nằm trong mask."""
        f = [x for x in s.f if all(mask[i] for i in x)]
        used = np.zeros(len(s.v), bool)
        for x in f: used[list(x)] = True
        idx = np.cumsum(used) - 1
        s.v = s.v[used]; s.f = [tuple(int(idx[i]) for i in x) for x in f]
        if s.w is not None: s.w = s.w[used]
        return s
    def edges(s):
        e = set()
        for x in s.f:
            for a, b in zip(x, x[1:] + x[:1]): e.add((min(a, b), max(a, b)))
        return np.array(sorted(e))
    def normals(s):
        n = np.zeros_like(s.v)
        for x in s.f:
            p = s.v[list(x)]; c = np.zeros(3)
            for i in range(1, len(x) - 1): c += np.cross(p[i] - p[0], p[i + 1] - p[0])
            n[list(x)] += c
        return unit(n)
    def relax(s, it, k=.5, mask=None):
        e = s.edges(); n = len(s.v); deg = np.bincount(e.ravel(), minlength=n)[:, None] + 1e-9
        # Đỉnh biên chỉ trượt theo biên để viền áo không co lại
        cnt = {}
        for x in s.f:
            for a, b in zip(x, x[1:] + x[:1]): q = (min(a, b), max(a, b)); cnt[q] = cnt.get(q, 0) + 1
        be = np.array([q for q, c in cnt.items() if c == 1]).reshape(-1, 2).astype(int)
        isb = np.zeros(n, bool); isb[be.ravel()] = True
        bdeg = np.bincount(be.ravel(), minlength=n)[:, None] + 1e-9
        for _ in range(it):
            a = np.zeros_like(s.v); np.add.at(a, e[:, 0], s.v[e[:, 1]]); np.add.at(a, e[:, 1], s.v[e[:, 0]]); a /= deg
            if len(be):
                b = np.zeros_like(s.v); np.add.at(b, be[:, 0], s.v[be[:, 1]]); np.add.at(b, be[:, 1], s.v[be[:, 0]]); a[isb] = (b / bdeg)[isb]
            d = (a - s.v) * k
            if mask is not None: d *= mask[:, None]
            s.v = s.v + d
        return s
    def inflate(s, d): s.v = s.v + s.normals() * (d if np.isscalar(d) else np.asarray(d)[:, None]); return s
    def bvh(s): return BVHTree.FromPolygons([tuple(x) for x in s.v], s.f)

def join(ms, region=None, part=None):
    v, f, w, o = [], [], [], 0
    for m in ms:
        v.append(m.v); f += [tuple(i + o for i in x) for x in m.f]; w.append(m.w if m.w is not None else np.zeros((len(m.v), 17))); o += len(m.v)
    return Mesh(np.vstack(v), f, region or ms[0].region, np.vstack(w), part or ms[0].part)
def rigid(m, joint):
    m.w = np.zeros((len(m.v), 17)); m.w[:, J[joint]] = 1; return m

# ───────────────────────── Khối dựng sẵn ─────────────────────────
def grid(P, region, closed_u=False, closed_v=False):
    """P[i][j] là lưới điểm -> mesh tứ giác."""
    P = np.array(P); a, b = P.shape[:2]; f = []
    for i in range(a if closed_u else a - 1):
        for j in range(b if closed_v else b - 1):
            i2, j2 = (i + 1) % a, (j + 1) % b
            f.append((i * b + j, i2 * b + j, i2 * b + j2, i * b + j2))
    return Mesh(P.reshape(-1, 3), f, region)
def flip(m): m.f = [x[::-1] for x in m.f]; return m
def outward(m, c=None):
    c = m.v.mean(0) if c is None else c
    if ((m.v - c) * m.normals()).sum() < 0: flip(m)
    return m
def tube(path, rx, ry, up, region, seg=8, cap=True):
    """Quét tiết diện elip dọc theo đường path. rx, ry: mảng bán kính; up: vector 'bề dày' tại mỗi điểm."""
    path = np.array(path, float); n = len(path); T = unit(np.gradient(path, axis=0)); up = np.broadcast_to(np.array(up, float), path.shape)
    S = unit(np.cross(T, up)); U = unit(np.cross(S, T)); rx = np.broadcast_to(rx, n); ry = np.broadcast_to(ry, n)
    a = np.linspace(0, 2 * np.pi, seg, endpoint=False)
    P = path[:, None] + S[:, None] * (np.cos(a) * rx[:, None])[..., None] + U[:, None] * (np.sin(a) * ry[:, None])[..., None]
    m = grid(P, region, closed_v=True)
    if cap: m.f += [tuple(range(seg))[::-1], tuple(range((n - 1) * seg, n * seg))]
    return outward_tube(m, path, seg)
def outward_tube(m, path, seg):
    c = np.repeat(path, seg, 0)
    if ((m.v - c) * m.normals()).sum() < 0: flip(m)
    return m
def lathe(pts, region, c=(0, 0, 0), seg=32, sy=1., tilt=0.):
    a = np.linspace(0, 2 * np.pi, seg, endpoint=False); pts = np.array(pts, float)
    P = np.stack([np.stack([r * np.sin(a), -r * np.cos(a) * sy, np.full(seg, z)], -1) for r, z in pts])
    m = grid(P, region, closed_v=True); ct, st = math.cos(tilt), math.sin(tilt)
    y, z = m.v[:, 1].copy(), m.v[:, 2].copy(); m.v[:, 1] = y * ct - z * st; m.v[:, 2] = y * st + z * ct
    m.v += V(*c); return m
def ball(c, r, region, seg=12, scale=(1, 1, 1)):
    t = np.linspace(.02, np.pi - .02, seg // 2 + 2); m = lathe([(math.sin(x), math.cos(x)) for x in t], region, seg=seg); m.v = m.v * V(*scale) * r + V(*c)
    return outward(m)

# ───────────────────────── Cơ thể ─────────────────────────
SEX = {
    'f': dict(name='GEO-body_female_realistic', sh=(.150, .002, 1.335), el=(.237, .020, 1.118), wr=(.330, -.022, .905), tip=(.415, -.075, .755),
              th=(.088, -.012, .845), kn=(.106, .000, .475), an=(.118, .036, .085), neck=1.405, headc=(0, -.045, 1.545), eye=(.033, -.122, 1.534), mouth=1.4655, mw=.0245, chin=1.424, nose=(0, -.160, 1.500)),
    'm': dict(name='GEO-body_male_realistic', sh=(.172, .005, 1.375), el=(.272, .012, 1.130), wr=(.372, -.045, .915), tip=(.452, -.112, .750),
              th=(.092, -.012, .865), kn=(.130, .012, .490), an=(.170, .048, .085), neck=1.445, headc=(0, -.045, 1.590), eye=(.033, -.122, 1.574), mouth=1.5005, mw=.0300, chin=1.455, nose=(0, -.158, 1.538)),
}
def load_body(sex):
    s = SEX[sex]; o = bpy.data.objects[s['name']]
    def geo(o):
        M = np.array(o.matrix_world); v = np.array([x.co[:] for x in o.data.vertices]); return v @ M[:3, :3].T + M[:3, 3], [tuple(p.vertices) for p in o.data.polygons]
    v, f = geo(o); eyes = [geo(bpy.data.objects[s['name'] + '.eye.' + k]) for k in 'LR']
    cx = (eyes[0][0][:, 0].mean() + eyes[1][0][:, 0].mean()) / 2; v[:, 0] -= cx
    for e in eyes: e[0][:, 0] -= cx
    return Mesh(v, f, 'skin'), [Mesh(e[0], e[1], 'eye') for e in eyes]

class Face:
    """Các phép nặn mặt, viết trên hệ tọa độ gốc của lưới. Dùng cho cả tạo dáng cố định lẫn shape key của avatar."""
    def __init__(s, k): s.k = k; s.e = V(*k['eye']); s.n = V(*k['nose']); s.mz = k['mouth']; s.chin = k['chin']; s.hc = V(*k['headc'])
    def _eye(s, p, fn, r0=.0165, r1=.036):
        q = p.copy(); sx = np.where(p[:, 0] < 0, -1., 1.); m = p * np.stack([sx, np.ones_like(sx), np.ones_like(sx)], 1)
        d = np.linalg.norm((m - s.e) * V(.85, .8, 1.15), axis=1); w = 1 - smooth(r0, r1, d); m = m + fn(m - s.e) * w[:, None]; m[:, 0] *= sx
        return m - p
    def headw(s, p): return smooth(s.chin - .035, s.chin + .02, p[:, 2])
    def d(s, key, p):
        x, y, z = p.T; o = np.zeros_like(p); front = smooth(.0, -.09, y)
        if key == 'faceWidth': o[:, 0] = x * .10 * s.headw(p)
        elif key == 'jaw': o[:, 0] = x * .20 * np.exp(-((z - s.mz + .008) / .032) ** 2) * smooth(.045, -.05, y)
        elif key == 'chin': o[:, 2] = -.013 * (1 - smooth(s.chin - .004, s.mz - .004, z)) * smooth(s.chin - .06, s.chin - .015, z) * front; o[:, 1] = o[:, 2] * .35
        elif key == 'chinSharp': w = np.exp(-((z - s.chin - .006) / .017) ** 2) * front; o[:, 0] = -x * .42 * w; o[:, 2] = -.005 * w * np.exp(-(x / .016) ** 2)
        elif key == 'cheek':
            c = V(.050, -.112, s.mz + .026); w = np.exp(-(((np.abs(x) - c[0]) / .026) ** 2 + ((z - c[2]) / .024) ** 2)) * front; o[:, 0] = np.sign(x) * .0065 * w; o[:, 1] = -.0045 * w
        elif key == 'full':
            w = np.exp(-(((np.abs(x) - .052) / .024) ** 2 + ((z - s.mz + .004) / .034) ** 2)) * smooth(.02, -.05, y); u = np.exp(-((z - s.chin - .002) / .020) ** 2) * front * np.exp(-(x / .045) ** 2); o[:, 0] = np.sign(x) * .0095 * w; o[:, 1] = -.0055 * w - .003 * u; o[:, 2] = -.003 * u
        elif key == 'eyeSize': return s._eye(p, lambda q: q * V(.25, .25, .325))
        elif key == 'eyeSpace': return s._eye(p, lambda q: np.broadcast_to(V(.0038, .0009, 0), q.shape))
        elif key == 'eyeHeight': return s._eye(p, lambda q: np.broadcast_to(V(0, 0, .0052), q.shape))
        elif key == 'eyeTilt':
            t = .17; return s._eye(p, lambda q: np.stack([q[:, 0] * (math.cos(t) - 1) - q[:, 2] * math.sin(t), 0 * q[:, 0], q[:, 0] * math.sin(t) + q[:, 2] * (math.cos(t) - 1)], 1))
        elif key == 'noseWidth': w = np.exp(-((z - s.n[2] + .004) / .016) ** 2) * smooth(.030, .012, np.abs(x)) * smooth(-.105, -.13, y); o[:, 0] = x * .30 * w
        elif key == 'noseHeight': w = smooth(s.n[2] - .02, s.n[2] - .004, z) * smooth(s.e[2] + .018, s.e[2] - .012, z) * np.exp(-(x / .012) ** 2) * front; o[:, 1] = -.0075 * w
        elif key == 'noseLength': w = np.exp(-(((z - s.n[2] + .004) / .017) ** 2 + (x / .02) ** 2)) * front; o[:, 2] = -.0065 * w
        elif key == 'mouthWidth': w = np.exp(-((z - s.mz) / .013) ** 2) * smooth(.05, .028, np.abs(x)) * smooth(-.09, -.12, y); o[:, 0] = x * .20 * w
        elif key == 'smile': w = np.exp(-(((np.abs(x) - s.k['mw'] * 1.02) / .011) ** 2 + ((z - s.mz) / .011) ** 2)) * front; o[:, 2] = .0042 * w; o[:, 1] = .0012 * w
        elif key == 'browLow': w = np.exp(-((z - s.e[2] - .021) / .012) ** 2) * smooth(.062, .03, np.abs(x)) * front; o[:, 2] = -.0035 * w
        elif key == 'lips': w = np.exp(-(((z - s.mz) / .0105) ** 2 + (x / (s.k['mw'] * .95)) ** 2)) * smooth(-.10, -.13, y); o[:, 2] = np.sign(z - s.mz) * np.maximum(np.abs(z - s.mz) - .003, 0) * .75 * w; o[:, 1] = -.0032 * w
        elif key == 'brow': w = np.exp(-((z - s.e[2] - .019) / .011) ** 2) * smooth(.062, .03, np.abs(x)) * front; o[:, 1] = -.0055 * w
        elif key == 'ear': w = smooth(.070, .078, np.abs(x)) * np.exp(-((z - s.e[2] + .012) / .04) ** 2) * smooth(-.09, -.07, y); o[:, 0] = np.sign(x) * .010 * w; o[:, 2] = (z - s.e[2] + .012) * .25 * w
        elif key == 'taper': w = 1 - smooth(s.chin, s.e[2] + .005, z); o[:, 0] = -x * .13 * w * s.headw(p) * smooth(.06, -.03, y)   # mặt thon dần xuống cằm
        elif key == 'noseSlim': w = smooth(s.n[2] - .022, s.n[2] - .010, z) * smooth(s.e[2] + .012, s.e[2] - .010, z) * smooth(.026, .013, np.abs(x)) * smooth(-.10, -.128, y); o[:, 0] = -x * .22 * w
        elif key == 'bridge': w = np.exp(-((z - s.e[2] + .004) / .017) ** 2) * np.exp(-(x / .0085) ** 2) * smooth(-.09, -.12, y); o[:, 1] = -.0055 * w
        elif key == 'lipBack': w = np.exp(-(((z - s.mz) / .015) ** 2 + (x / .030) ** 2)) * smooth(-.09, -.125, y); o[:, 1] = .0035 * w
        else: raise KeyError(key)
        return o
    def seal(s, body, amt):
        """Khép hẳn hai môi. Môi trên hay môi dưới phân theo đường đi trên lưới (gần mũi hay gần cằm), không theo độ cao, nên không đỉnh nào bị kéo nhầm làm lật mặt."""
        import heapq
        v = body.v; box = (np.abs(v[:, 0]) < .045) & (np.abs(v[:, 2] - s.mz) < .034) & (v[:, 1] < -.075); adj = {}
        for i, j in body.edges():
            if box[i] and box[j]: L = float(np.linalg.norm(v[i] - v[j])); adj.setdefault(int(i), []).append((int(j), L)); adj.setdefault(int(j), []).append((int(i), L))
        def dist(z):
            c = [i for i in adj if v[i, 1] < -.135]; st = min(c, key=lambda i: abs(v[i, 0]) + abs(v[i, 2] - z)); D = {st: 0.}; h = [(0., st)]
            while h:
                d, i = heapq.heappop(h)
                if d > D[i]: continue
                for j, L in adj[i]:
                    if d + L < D.get(j, 9.): D[j] = d + L; heapq.heappush(h, (d + L, j))
            return D
        up, lo = dist(s.mz + .016), dist(s.mz - .016); ids = np.array([i for i in adj if i in up and i in lo]); side = np.array([1. if up[i] < lo[i] else -1. for i in ids]); x, y, z = v[ids].T
        w = np.exp(-((z - s.mz - .001) / .006) ** 2) * smooth(s.k['mw'] * 1.25, s.k['mw'] * .7, np.abs(x)) * smooth(-.112, -.128, y); v[ids, 2] -= side * .0011 * amt * w
    def lids(s, p, eyes, up, lo):
        """Xoay mi quanh trục ngang của nhãn cầu: mi trên phủ một phần tròng, mi vẫn nằm ngoài nhãn cầu. Chỉ áp cho da."""
        p = p.copy()
        for e in eyes:
            c = (e.v.max(0) + e.v.min(0)) / 2; R = np.ptp(e.v[:, 2]) / 2; q = p - c; sx = 1 if c[0] > 0 else -1; x = q[:, 0] * sx / R; d = np.linalg.norm(q, axis=1) / R
            phi = np.arctan2(q[:, 2], -q[:, 1]); near = (1 - smooth(1.45, 2.05, d)) * (q[:, 1] < R * .15) * np.clip(1 - np.abs((x + .04) / 1.22) ** 5, 0, 1)
            a = -up * near * smooth(1.35, .62, phi) * smooth(-.10, .22, phi) + lo * near * smooth(-1.25, -.55, phi) * smooth(.05, -.20, phi)
            y, z = q[:, 1].copy(), q[:, 2].copy(); p[:, 1] = c[1] + y * np.cos(a) + z * np.sin(a); p[:, 2] = c[2] + z * np.cos(a) - y * np.sin(a)
        return p
    def bend(s, p, amounts):
        for k, a in amounts.items():
            if k in ('mw', 'lidUp', 'lidLo', 'seal'): continue
            p = p + s.d(k, p) * a
        return p
FACE_KEYS = ['faceWidth', 'jaw', 'chin', 'chinSharp', 'cheek', 'eyeSize', 'eyeSpace', 'eyeHeight', 'eyeTilt', 'noseWidth', 'noseHeight', 'noseLength', 'mouthWidth', 'lips', 'brow', 'ear', 'full']

def curl_hand(v, k, side):
    """Khép các ngón quanh chuôi kiếm bằng phép uốn trụ."""
    sx = -1 if side == 'R' else 1; M = V(sx, 1, 1); wr, tip = V(*k['wr']), V(*k['tip']); a = unit(tip - wr); fwd = unit(V(0, -1, 0) - a * np.dot(V(0, -1, 0), a)); palm = unit(np.cross(a, fwd))
    if palm[0] > 0: palm = -palm
    q = v * M; d = q - wr; L = np.linalg.norm(tip - wr); s = d @ a; t = d @ fwd; n = d @ palm
    near = (np.abs(t) < .09) & (np.abs(n) < .07) & (s > -.02) & (q[:, 0] > wr[0] - .06)
    kn = L * .52; thumb = near & (t > .030) & (s < L * .72)
    m = near & (s > kn) & ~thumb; ang_max = 3.5; r = (L - kn) / ang_max
    th = np.clip((s[m] - kn) / r, 0, 4); ins = r - n[m] * .9
    s2 = kn + np.sin(th) * ins; n2 = r - np.cos(th) * ins
    out = d.copy(); out[m] = a * s2[:, None] + fwd * (t[m] * .92)[:, None] + palm * n2[:, None]
    # Ngón cái gập vào phía lòng bàn tay
    w = smooth(.026, .055, t) * thumb; out += (palm * .022 - fwd * .016)[None] * w[:, None]
    v[near] = ((out + wr) * M)[near]
    c = wr + a * (kn + .004) + palm * r * 1.05
    return dict(grip=(c * M).tolist())

def build_body(sex, st):
    k = SEX[sex]; body, eyes = load_body(sex); face = Face(k)
    mould = st.get('face', {})
    body.v = face.bend(body.v, mould)
    for e in eyes: e.v = face.bend(e.v, {k_: a for k_, a in mould.items() if k_.startswith('eye')})
    face.seal(body, mould.get('seal', 0))
    body.v = face.lids(body.v, eyes, mould.get('lidUp', 0), mould.get('lidLo', 0))
    grips = {s: curl_hand(body.v, k, s)['grip'] for s in 'RL'}
    b, hs = st.get('bulk', 1.), st.get('head', 1.05)
    neck, crotch, leg = k['neck'], .80, st.get('leg', 1.07)
    def warp(p):
        p = np.array(p, float).reshape(-1, 3).copy(); w = smooth(neck - .02, neck + .035, p[:, 2])
        c = V(0, -.03, neck); headp = c + (p - c) * hs
        q = p.copy(); torso = 1 + (b - 1) * smooth(.10, .5, p[:, 2]); q[:, 0] *= torso; q[:, 1] = -.01 + (q[:, 1] + .01) * torso
        p = q * (1 - w[:, None]) + headp * w[:, None]
        p[:, 2] = np.where(p[:, 2] < crotch, p[:, 2] * leg, p[:, 2] + crotch * (leg - 1)); return p
    body.v = warp(body.v)
    for e in eyes: e.v = warp(e.v)
    top = body.v[:, 2].max(); g = st.get('tall', 1.80) / top
    W = lambda p: warp(p) * g
    body.v *= g
    for e in eyes: e.v *= g
    P = {}
    for s, sx in (('R', -1), ('L', 1)):
        for a, c in (('sh', 'sh'), ('el', 'el'), ('ha', 'wr'), ('tip', 'tip'), ('th', 'th'), ('kn', 'kn'), ('ft', 'an')): P[a + s] = W(V(*k[c]) * V(sx, 1, 1))[0]
        P['grip' + s] = W(grips[s])[0]
    P['hips'] = V(0, P['thR'][1] + .004, P['thR'][2] + .025); P['spine'] = P['hips'] + V(0, 0, .11); P['chest'] = V(0, .0, P['spine'][2] + .17); P['head'] = W(V(0, -.020, neck + .012))[0]; P['body'] = V(0, 0, 0)
    P['neck'] = W(V(0, -.02, neck))[0]
    return body, eyes, P, face, W, k

def auto_weights(body, P):
    """Trọng số nhiệt (heat) của Blender tính trên cơ thể trần, sau đó chuyển sang quần áo."""
    me = bpy.data.meshes.new('w'); me.from_pydata([tuple(x) for x in body.v], [], body.f); o = bpy.data.objects.new('w', me); bpy.context.scene.collection.objects.link(o)
    ad = bpy.data.armatures.new('wa'); ao = bpy.data.objects.new('wa', ad); bpy.context.scene.collection.objects.link(ao); bpy.context.view_layer.objects.active = ao; ao.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT')
    top = V(0, -.03, body.v[:, 2].max() - .03)
    seg = {'hips': (P['hips'], P['spine']), 'spine': (P['spine'], P['chest']), 'chest': (P['chest'], P['neck']), 'head': (P['head'], top)}
    for s in 'RL': seg.update({'sh' + s: (P['sh' + s], P['el' + s]), 'el' + s: (P['el' + s], P['ha' + s]), 'ha' + s: (P['ha' + s], P['tip' + s]), 'th' + s: (P['th' + s], P['kn' + s]), 'kn' + s: (P['kn' + s], P['ft' + s]), 'ft' + s: (P['ft' + s], P['ft' + s] + V(0, -.12, -.05))})
    for n, (a, c) in seg.items(): e = ad.edit_bones.new(n); e.head, e.tail = Vector(a), Vector(c)
    bpy.ops.object.mode_set(mode='OBJECT'); o.select_set(True); bpy.context.view_layer.objects.active = ao
    bpy.ops.object.parent_set(type='ARMATURE_AUTO')
    w = np.zeros((len(body.v), 17)); names = [g.name for g in o.vertex_groups]
    for i, x in enumerate(me.vertices):
        for g in x.groups: w[i, J[names[g.group]]] = g.weight
    bpy.data.objects.remove(o); bpy.data.objects.remove(ao)
    miss = w.sum(1) < 1e-4
    if miss.any(): print('  heat bỏ sót', int(miss.sum()), 'đỉnh, lấy theo láng giềng')
    kd = KDTree(int((~miss).sum())); src = np.where(~miss)[0]
    for i in src: kd.insert(body.v[i], int(i))
    kd.balance()
    for i in np.where(miss)[0]: w[i] = w[kd.find(body.v[i])[1]]
    # Đầu cứng hoàn toàn để mặt không méo khi cúi
    hw = smooth(P['head'][2] + .0, P['head'][2] + .05, body.v[:, 2])[:, None]; hard = np.zeros(17); hard[J['head']] = 1; w = w * (1 - hw) + hard * hw
    body.w = w / w.sum(1, keepdims=True)

class Transfer:
    def __init__(s, body):
        s.kd = KDTree(len(body.v)); s.w = body.w
        for i, p in enumerate(body.v): s.kd.insert(p, i)
        s.kd.balance()
    def __call__(s, m, n=6):
        out = np.zeros((len(m.v), 17))
        for i, p in enumerate(m.v):
            r = s.kd.find_n(p, n); d = np.array([x[2] for x in r]); k = 1 / (d + .004) ** 2; out[i] = (s.w[[x[1] for x in r]] * k[:, None]).sum(0) / k.sum()
        m.w = out; return m

# ───────────────────────── Y phục ─────────────────────────
def arm_param(v, P, s):
    """Tham số dọc cánh tay: 0 ở vai, 1 ở khuỷu, 2 ở cổ tay; kèm khoảng cách tới trục và điểm trên trục."""
    A, B, C = P['sh' + s], P['el' + s], P['ha' + s]
    def seg(a, b): t = ((v - a) @ (b - a)) / ((b - a) @ (b - a)); q = a + np.clip(t, 0, None)[:, None] * (b - a); return t, q, np.linalg.norm(v - q, axis=1)
    t1, q1, d1 = seg(A, B); t2, q2, d2 = seg(B, C); low = t2 > 0
    return np.where(low, 1 + t2, np.minimum(t1, 1)), np.where(low[:, None], q2, q1), np.where(low, d2, d1)

def band(target, z0, z1, off, region, joint, n=48, thick=.006, tilt=0., rows=3, zc=None):
    """Dải ôm quanh thân tại độ cao z (đai, băng trán, cổ tay...)."""
    bv = target.bvh(); a = np.linspace(0, 2 * np.pi, n, endpoint=False); cy = -.01 if zc is None else zc; P = []
    for z, o in [(z0, 0), *[(z0 + (z1 - z0) * i / (rows - 1), thick) for i in range(rows)], (z1, 0)]:
        ring = []
        for t in a:
            d = V(math.sin(t), -math.cos(t), 0); zz = z + tilt * -math.cos(t); best = None
            hit = bv.ray_cast(Vector((d[0] * .5, cy + d[1] * .5, zz)), Vector(-d), .6)
            r = .5 - hit[3] if hit[0] is not None else (ring[-1][3] if ring else .12); ring.append((d[0], d[1], zz, r))
        r = np.array([x[3] for x in ring])
        for _ in range(3): r = np.maximum(r, (np.roll(r, 1) + np.roll(r, -1)) / 2)
        P.append([V(x[0] * (q + off + o), cy + x[1] * (q + off + o), x[2]) for x, q in zip(ring, r)])
    m = grid(P, region, closed_v=True); return rigid(outward(m), joint) if joint else outward(m)

def strip(target, pts, width, region, off=.006, thick=.005, n=30, taper=None):
    """Dải vải bám bề mặt theo đường dẫn (cổ áo giao lĩnh, nẹp)."""
    bv = target.bvh(); pts = np.array(pts, float); t = np.linspace(0, len(pts) - 1, n); path = []
    for x in t:   # Catmull-Rom
        i = min(int(x), len(pts) - 2); u = x - i; p0, p1, p2, p3 = pts[max(i - 1, 0)], pts[i], pts[i + 1], pts[min(i + 2, len(pts) - 1)]
        path.append(.5 * (2 * p1 + (p2 - p0) * u + (2 * p0 - 5 * p1 + 4 * p2 - p3) * u ** 2 + (3 * p1 - p0 - 3 * p2 + p3) * u ** 3))
    path = np.array(path); hit = [bv.find_nearest(Vector(p)) for p in path]; q = np.array([h[0] for h in hit]); nm = np.array([h[1] for h in hit])
    for _ in range(4): nm[1:-1] = unit(nm[:-2] + nm[1:-1] * 2 + nm[2:]); q[1:-1] = (q[:-2] + q[1:-1] * 2 + q[2:]) / 4
    T = unit(np.gradient(q, axis=0)); S = unit(np.cross(T, nm)); w = width / 2 * (np.ones(n) if taper is None else np.interp(np.linspace(0, 1, n), *zip(*taper)))
    def off_pt(p, o):
        h = bv.find_nearest(Vector(p)); s = (p - np.array(h[0])) @ np.array(h[1]); return p + np.array(h[1]) * max(0, o - s) if s < o else p
    R = []
    for i in range(n):
        row = [q[i] + S[i] * w[i] * a + nm[i] * (off + o) for a, o in ((-1, -.004), (-1, thick * .7), (-.5, thick), (0, thick * 1.1), (.5, thick), (1, thick * .7), (1, -.004))]
        R.append([off_pt(p, max(.0005, o)) for p, o in zip(row, (0, off, off + thick * .6, off + thick * .6, off + thick * .6, off, 0))])
    m = grid(R, region); 
    if (m.normals() * np.repeat(nm, 7, 0)).sum() < 0: flip(m)
    return m

def drape(m, armw, z0, z1):
    """Vải không bó sát: lấp khe giữa ngực, rồi buông từ chỗ nhô nhất xuống đai."""
    body = armw < .35; c = V(0, .01); d = m.v[:, :2] - c; az = np.arctan2(d[:, 0], -d[:, 1]); r = np.linalg.norm(d, axis=1); NA, NZ = 40, 30
    zs = np.linspace(z1, z0 - .03, NZ); R = np.zeros((NZ, NA)); az0 = np.linspace(-np.pi, np.pi, NA, endpoint=False); xy = lambda rr: np.stack([np.sin(az0) * rr, -np.cos(az0) * rr], 1)
    for i, z in enumerate(zs):
        sel = body & (np.abs(m.v[:, 2] - z) < .022)
        if sel.sum() < 8: R[i] = R[i - 1]; continue
        o = np.argsort(az[sel]); R[i] = np.interp(az0, az[sel][o], r[sel][o], period=2 * np.pi)
        p = xy(R[i])                                        # bao lồi theo vòng ngang
        dirs = np.stack([np.sin(az0), -np.cos(az0)], 1); sup = (p @ dirs.T).max(0); R[i] = .35 * R[i] + .65 * np.min(sup[None] / np.clip(dirs @ dirs.T, .2, None), axis=1)
    for i in range(1, NZ): R[i] = np.maximum(R[i], R[i - 1] * (1 - .016 * i / NZ * 1.6))
    for _ in range(9): R = (R + np.roll(R, 1, 1) + np.roll(R, -1, 1)) / 3
    for _ in range(3): R[1:-1] = (R[:-2] + R[1:-1] * 2 + R[2:]) / 4
    R += .007
    fz = np.clip((zs[0] - m.v[:, 2]) / (zs[0] - zs[-1]) * (NZ - 1), 0, NZ - 1.001); fa = (az + np.pi) / (2 * np.pi) * NA; i0, j0 = fz.astype(int), fa.astype(int) % NA; a, b = fz - i0, fa - fa.astype(int); j1 = (j0 + 1) % NA
    want = (R[i0, j0] * (1 - b) + R[i0, j1] * b) * (1 - a) + (R[i0 + 1, j0] * (1 - b) + R[i0 + 1, j1] * b) * a
    k = smooth(.45, .1, armw) * smooth(z1 + .01, z1 - .07, m.v[:, 2]); folds = .0045 * np.sin(az * 9 + m.v[:, 2] * 14) * smooth(z1 - .1, z0, m.v[:, 2])
    nr = r + (want + folds - r) * k; m.v[:, :2] = c + d * (nr / np.maximum(r, 1e-6))[:, None]

def dress(body, P, st, tr, bodybvh):
    """Trả về danh sách mảnh y phục và mặt nạ da còn lộ ra."""
    out = []; v = body.v; w = body.w; g = P['head'][2]; neck = P['neck'][2]; hipz = P['hips'][2]
    arm = {s: arm_param(v, P, s) for s in 'RL'}; wa = {s: w[:, J['sh' + s]] + w[:, J['el' + s]] + w[:, J['ha' + s]] for s in 'RL'}
    side = np.where(v[:, 0] < 0, 'R', 'L'); ap = np.where(side == 'R', arm['R'][0], arm['L'][0]); isarm = np.where(side == 'R', wa['R'], wa['L']) > .5
    hand = np.where(side == 'R', w[:, J['haR']], w[:, J['haL']])
    legz = w[:, [J['thR'], J['knR'], J['ftR'], J['thL'], J['knL'], J['ftL']]].sum(1)
    torso = (~isarm) & (v[:, 2] > hipz - .13) & (v[:, 2] < neck + .02)
    b = st.get('bulk', 1.); sl = st.get('sleeve', 'wide'); slen = {'wide': 1.86, 'tight': 1.95, 'short': .62}[sl]
    front = v[:, 1] < -.0
    cross = P['chest'][2] + st.get('vcut', .115); halfneck = .062
    def vneck(p, z0, slope): return (p[:, 1] < .015) & (np.abs(p[:, 0]) < np.clip((p[:, 2] - z0) * slope, 0, None))
    slope = halfneck / (neck - cross)

    # Lớp trong (trung y) lộ ở cổ
    inner = body.copy('inner').keep(torso & (np.abs(v[:, 0]) < .088) & (v[:, 2] > cross - .02) & (v[:, 2] < neck + .004)); inner.w = None
    inner.keep(~vneck(inner.v, cross + .055, slope * 1.35)); inner.relax(5); inner.inflate(.005); out.append(inner)

    # Áo ngoài: thân + tay liền mảnh
    robe = body.copy('robe').keep((torso & (v[:, 2] < neck - .004)) | (isarm & (ap < slen) & (hand < .5)))
    robe.keep(~vneck(robe.v, cross + .004, slope)); robe.relax(14, .55); robe.inflate(.013 + .004 * (b - 1))
    drape(robe, robe.w[:, [J[q + s_] for q in ('sh', 'el', 'ha') for s_ in 'RL']].sum(1), hipz + .16, P['shL'][2] - .02)
    for s in 'RL':
        t, q, d = arm_param(robe.v, P, s); m = (np.sign(robe.v[:, 0]) == (-1 if s == 'R' else 1)) & (robe.w[:, J['sh' + s]] + robe.w[:, J['el' + s]] > .45)
        if sl == 'wide': k = 1 + .10 * smooth(.0, .5, t) + 1.65 * np.clip((t - .7) / 1.16, 0, 1.1) ** 1.25
        elif sl == 'tight': k = 1.04 + .12 * smooth(.2, .8, t) - .10 * smooth(1.1, 1.5, t)
        else: k = 1.12 + .30 * smooth(.1, .6, t)
        rad = robe.v - q; droop = V(0, .03, -.115) * (smooth(1.2, 1.95, t) if sl == 'wide' else 0 * t)[:, None]
        robe.v = np.where(m[:, None], q + rad * k[:, None] + droop * (np.clip(rad[:, 2] * -14, 0, 1))[:, None], robe.v)
        # Nếp gấp ở khuỷu và nách
        fold = np.sin(t * 21 + np.arctan2(rad[:, 1], rad[:, 2]) * 2) * .0035 * np.exp(-((t - .95) / .38) ** 2) * m; robe.v += robe.normals() * fold[:, None]
    robe.w = None; robe_bvh_src = robe.copy(); out.append(robe)
    tr(robe_bvh_src)
    # Mép tay áo
    if sl != 'tight':
        for s in 'RL':
            t, q, d = arm_param(robe.v, P, s); edge = (t > slen - (.13 if sl == 'wide' else .12)) & (np.sign(robe.v[:, 0]) == (-1 if s == 'R' else 1)) & (robe_bvh_src.w[:, J['sh' + s]] + robe_bvh_src.w[:, J['el' + s]] > .45)
            c = robe_bvh_src.copy('trim').keep(edge); c.w = None
            if len(c.f): c.inflate(.0028); out.append(c)

    # Cổ áo chéo: vạt trái đè vạt phải
    nz = neck + .012; wz = hipz + .13
    fbv = robe_bvh_src.bvh()
    def front_pt(q): h = fbv.ray_cast(Vector((q[0], -1, q[2])), Vector((0, 1, 0))); return V(q[0], h[0][1], q[2]) if h[0] is not None else q
    for sx, o in ((1, .010), (-1, .015)):
        pts = [V(sx * .02, .075, nz + .010), V(-sx * .052, .035, nz + .012), V(-sx * .066, -.022, nz - .004), V(-sx * .040, -.10, (nz + cross) / 2 + .012), V(sx * .004, -.16, cross - .004), V(sx * .058 * b, -.17, (cross + wz) / 2), V(sx * .098 * b, -.14, wz - .02)]
        pts = pts[:4] + [front_pt(q) for q in pts[4:]]; src = join([robe_bvh_src, body.copy()]); out.append(strip(src, pts, .044, 'trim', off=o, n=34))
        out.append(strip(src, [p + V(sx * .011, 0, .009) for p in pts[:5]] , .024, 'inner', off=.003, n=24))

    # Đai lưng, khóa ngọc, dây lưng
    zb = hipz + .115; aw = robe_bvh_src.w[:, [J[q + s_] for q in ('sh', 'el', 'ha') for s_ in 'RL']].sum(1); base = robe_bvh_src.copy().keep((aw < .25) & (np.abs(robe_bvh_src.v[:, 0]) < .235 * b))
    out.append(band(base, zb - .045, zb + .050, .012, 'robe2', 'hips')); out.append(band(base, zb + .040, zb + .054, .016, 'trim', 'hips')); out.append(band(base, zb - .052, zb - .038, .016, 'trim', 'hips')); out.append(band(base, zb - .010, zb + .014, .018, 'leather', 'hips'))
    hb = base.bvh().ray_cast(Vector((0, -.6, zb)), Vector((0, 1, 0)))[0]; fy = hb[1] - .030
    for r, zz, reg in ((.030, .008, 'metal'), (.019, .013, 'gem')):
        m = lathe([(r, 0), (r, zz * .7), (r * .75, zz), (.0008, zz * 1.05)], reg, seg=24); m.v = np.stack([m.v[:, 0], fy - m.v[:, 2] + .004, zb + m.v[:, 1]], 1); out.append(rigid(outward(m, V(0, fy + .05, zb)), 'hips'))
    if st.get('sash', True):
        for x0, L, ph in ((-.035, .46, 0), (.012, .38, 1.)):
            n = 14; t = np.linspace(0, 1, n); c = np.stack([x0 + .012 * np.sin(t * 3 + ph) - .02 * t, fy - .006 - .055 * t - .01 * np.sin(t * 5 + ph), zb - .02 - L * t], 1)
            P2 = [[c[i] + V(u * (.017 + .012 * t[i]), .004 * abs(u), 0) for u in (-1, -.33, .33, 1)] for i in range(n)]; m = grid(P2, 'trim'); out.append(rigid(m, 'hips'))

    # Quần, ủng, đế
    boot = st.get('boot', .40) * 1.0; kz = P['ftR'][2]; bootz = kz + (P['knR'][2] - kz) * boot * 2
    def slim(m):
        """Bó thon dần từ đùi xuống cổ chân quanh trục ống chân."""
        z = m.v[:, 2]; k = np.interp(z, [kz - .03, kz + .05, kz + (P['knR'][2] - kz) * .62, P['knR'][2], hipz - .10, hipz], [.84, .80, .80, .88, .95, 1.])
        for sx, kn, ft in ((-1, P['knR'], P['ftR']), (1, P['knL'], P['ftL'])):
            q = np.sign(m.v[:, 0]) == sx; t = np.clip((z[q] - ft[2]) / (kn[2] - ft[2]), 0, 1.6)
            for a in (0, 1): c = ft[a] + (kn[a] - ft[a]) * t + (.010 * t * (a == 1)); m.v[q, a] = c + (m.v[q, a] - c) * k[q]
    pants = body.copy('robe2').keep((legz > .3) & (v[:, 2] > bootz - .03) & (v[:, 2] < hipz + .06)); pants.w = None; pants.relax(6); pants.inflate(.012 + .010 * np.exp(-((pants.v[:, 2] - P['knR'][2] - .03) / .11) ** 2)); slim(pants); out.append(pants)
    shaft = body.copy('leather').keep((legz > .3) & (v[:, 2] < bootz + .01) & (v[:, 2] > kz - .035)); shaft.w = None; shaft.relax(8); shaft.inflate(.006); slim(shaft); out.append(shaft); foot = shaft
    for sx in (-1, 1):
        fv = v[(np.sign(v[:, 0]) == sx) & (v[:, 2] < kz + .01)]; c = fv.mean(0); heel, toe_ = fv[:, 1].max(), fv[:, 1].min(); L = heel - toe_; low = fv[fv[:, 2] < .05]
        mid = lambda y: np.interp(y, [toe_ + L * .25, heel - L * .2], [low[np.abs(low[:, 1] - toe_ - L * .25) < .03][:, 0].mean(), low[np.abs(low[:, 1] - heel + L * .2) < .03][:, 0].mean()])
        for reg, grow, z0, z1 in (('leather', 0, .012, None), ('sole', .006, .0, .020)):
            R = []
            for t in np.linspace(0, 1, 22):
                y = heel + .012 - t * (L + .036); hw = np.interp(t, [0, .06, .2, .45, .7, .88, .97, 1], [.004, .022, .028, .028, .034, .026, .011, .002]) * (L / .245) + grow * (t > .02) * (t < .98); top = np.interp(t, [0, .06, .2, .36, .5, .7, .88, 1], [.03, .070, kz + .008, kz - .004, .062, .043, .037, .037]); lift = .016 * smooth(.78, 1, t); zt = top if z1 is None else z1
                R.append([(mid(y) + math.copysign(abs(math.cos(a)) ** .72, math.cos(a)) * hw, y, lift + z0 + (zt - z0) * (.5 + .5 * math.copysign(abs(math.sin(a)) ** (.62 if math.sin(a) < 0 or z1 else .95), math.sin(a)))) for a in np.linspace(0, 2 * math.pi, 18, endpoint=False)])
            m = outward(grid(R, reg, closed_v=True)); jn = 'R' if sx < 0 else 'L'; m = rigid(m, 'ft' + jn); out.append(m)
    for s, sx in (('R', -1), ('L', 1)):
        half = foot.copy().keep(np.sign(foot.v[:, 0]) == sx); c = half.v[half.v[:, 2] > bootz - .05].mean(0); half.v -= V(c[0], c[1] + .01, 0)
        half.keep(half.v[:, 2] > bootz - .06); m = band(half, bootz - .035, bootz - .002, .003, 'trim', None, n=24); m.v += V(c[0], c[1] + .01, 0); out.append(m)

    # Hộ thủ
    if st.get('bracer', True):
        for s in 'RL':
            br = body.copy('leather').keep((ap > 1.38) & (ap < 1.96) & isarm & (side == s) & (hand < .6)); br.w = None; br.relax(6); br.inflate(.010 if sl == 'wide' else .019); out.append(br)
            t, _, _ = arm_param(br.v, P, s)
            for a in (1.40, 1.88):
                r = br.copy('metal').keep((t > a - .05) & (t < a + .09)); r.inflate(.004); out.append(r) if len(r.f) else None

    # Giáp vai xếp lớp
    if st.get('pauldron'):
        for s, sx in (('R', -1), ('L', 1)):
            A, B = P['sh' + s], P['el' + s]; ax = unit(B - A); outv = unit(V(sx, 0, .75) - ax * (V(sx, 0, .75) @ ax)); fw = np.cross(ax, outv); r0 = .056 * b + .004; n = st['pauldron']
            for i in range(n):
                R = []
                for a in np.linspace(-1.25, 1.25, 13):
                    row = []
                    for u, lift in ((0, -.006), (0, .003), (.35, .006), (.75, .006), (1, .012), (1.04, .004)):
                        row.append(A + ax * (-.012 + i * .040 + u * .060) + (outv * math.cos(a) + fw * math.sin(a) * .95) * (r0 + .016 + .007 * i + lift + .010 * u - .02 * max(0, .25 - (i + u) * .3)))
                    R.append(row)
                m = grid(R, 'metal' if st.get('plate', 'metal') == 'metal' else 'leather'); c = A + ax * .03
                if ((m.v - c) * m.normals()).sum() < 0: flip(m)
                m.w = np.zeros((len(m.v), 17)); k = .62 + .3 * i / max(1, n - 1); m.w[:, J['sh' + s]] = k; m.w[:, J['chest']] = 1 - k; out.append(m)
                e = Mesh(np.array([r[4] for r in R]), [], 'trim'); tb = tube(e.v, .0045, .0045, ax, 'trim', seg=6); tb.w = np.zeros((len(tb.v), 17)); tb.w[:, J['sh' + s]] = k; tb.w[:, J['chest']] = 1 - k; out.append(tb)
    if st.get('chestplate'):
        cp = body.copy('metal').keep(torso & (v[:, 2] > hipz + .19) & (v[:, 2] < neck - .075) & (np.abs(v[:, 0]) < .135 * b)); cp.w = None; cp.relax(22, .55); cp.inflate(.030); out.append(cp)
        out.append(band(cp, cp.v[:, 2].min() + .004, cp.v[:, 2].min() + .022, .002, 'trim', None))
    for m in out:
        if m.w is None: tr(m)
    skin = (hand > .4) | ((v[:, 2] > cross - .02) & (~isarm) & ((v[:, 2] > neck - .025) | vneck(v, cross - .02, slope * 1.5))) | (isarm & (ap > slen - .12))
    if st.get('bracer', True) : skin &= ~(isarm & (ap > 1.45) & (ap < 1.88))
    skin |= (np.abs(v[:, 0]) < .075) & (v[:, 2] > neck - .03)
    return out, skin

# ───────────────────────── Tóc và mũ ─────────────────────────
class Hair:
    def __init__(s, body, P, face, W):
        s.P = P; s.W = W; h = body.copy('hair').keep(body.v[:, 2] > P['head'][2] - .0); s.src = h; s.bv = h.bvh()
        s.c = W(face.hc)[0]; s.top = body.v[:, 2].max(); s.eye = W(face.e)[0]; s.r = s.top - s.c[2]; s.cards = []
    def surf(s, d, lift=0.):
        d = unit(np.array(d, float)); h = s.bv.ray_cast(Vector(s.c + d * .4), Vector(-d), .5); p = np.array(h[0]) if h[0] is not None else s.c + d * .1
        return p + d * lift
    def hairline(s, v, fr=.068, side=.0):
        """>0: thuộc vùng da đầu có tóc."""
        q = v - s.c; az = np.arctan2(np.abs(q[:, 0]), -q[:, 1]); zf = s.eye[2] + fr + .006 * np.cos(az * 5)   # trán
        zs = np.interp(az, [0, .55, .95, 1.22, 1.45, 1.75, 2.2, 3.2], [zf.mean() + .004, zf.mean() + .016, s.eye[2] + .052, s.eye[2] + .010 + side, s.eye[2] + .030, s.eye[2] + .002, s.eye[2] - .055, s.eye[2] - .072])
        return v[:, 2] - zs
    def cap(s, lift=.007, part='hair', **k):
        m = s.src.copy('hair'); ears = (np.abs(m.v[:, 0]) > .080 * s.r / .105) & (m.v[:, 2] < s.eye[2] + .025); hl = s.hairline(m.v, **k); m.keep((hl > -.004) & ~ears); hl = s.hairline(m.v, **k); m.relax(8); m.inflate(lift * smooth(-.004, .022, hl) + .0012); m.part = part; m.uv = np.stack([-1 - np.abs(np.arctan2(m.v[:, 0], -(m.v[:, 1] - s.c[1]))) / math.pi, np.clip(hl / .030, -.5, 3)], 1); return rigid(m, 'head')
    def lock(s, pts, w, th=.007, part='hair', prof=None, seg=7, n=12):
        pts = np.array(pts, float); t = np.linspace(0, len(pts) - 1, n); out = []
        for x in t:
            i = min(int(x), len(pts) - 2); u = x - i; p0, p1, p2, p3 = pts[max(i - 1, 0)], pts[i], pts[i + 1], pts[min(i + 2, len(pts) - 1)]
            out.append(.5 * (2 * p1 + (p2 - p0) * u + (2 * p0 - 5 * p1 + 4 * p2 - p3) * u ** 2 + (3 * p1 - p0 - 3 * p2 + p3) * u ** 3))
        path = np.array(out); k = np.linspace(0, 1, n); pr = np.interp(k, *zip(*(prof or [(0, .35), (.18, 1), (.6, .85), (1, .06)]))); up = unit(path - s.c)
        m = tube(path, w * pr, np.maximum(th * pr, .0008), up, 'hair', seg=seg); m.part = part; q = rng.uniform(0, .9); m.uv = np.stack([np.tile(np.abs(np.arange(seg) / seg - .5) * .14 + q, n), np.repeat(k * .6, seg)], 1); rigid(m, 'head'); z = s.P['head'][2] - .035; k = .9 * smooth(z, z - .13, m.v[:, 2]); m.w[:, J['head']] = 1 - k; m.w[:, J['chest']] = k
        # Thẻ tóc mỏng phủ ngoài lọn: shader tách thành từng sợi trong suốt nên viền tóc tơi ra
        S = unit(np.cross(unit(np.gradient(path, axis=0)), up)); t = np.linspace(0, 1, n); hw = w * np.interp(t, *zip(*(prof or [(0, .35), (.18, 1), (.6, .85), (1, .06)]))); hw = np.maximum(hw * 1.4, w * .3); a = np.linspace(-1, 1, 5)
        c = grid(path[:, None] + S[:, None] * (a[None, :, None] * hw[:, None, None]) + up[:, None] * ((th * (1.25 - 1.5 * a ** 2))[None, :, None] + rng.uniform(.0004, .002)), 'hair')
        if (c.normals() * np.repeat(up, 5, 0)).sum() < 0: flip(c)
        c.part = part; c.uv = np.stack([2 + len(s.cards) % 50 + np.tile(.02 + .96 * (a + 1) / 2, n), np.repeat(t, 5)], 1); rigid(c, 'head'); k = .9 * smooth(z, z - .13, c.v[:, 2]); c.w[:, J['head']] = 1 - k; c.w[:, J['chest']] = k; s.cards.append(c); return m
    def over(s, d0, d1, lift, n=6, bulge=.0, root=None):
        """Đường chạy trên da đầu từ hướng d0 tới d1."""
        a, b = unit(np.array(d0, float)), unit(np.array(d1, float)); w = math.acos(np.clip(a @ b, -1, 1)); r = []
        for t in np.linspace(0, 1, n):
            d = (math.sin((1 - t) * w) * a + math.sin(t * w) * b) / math.sin(w); r.append(s.surf(d, (lift + bulge * math.sin(t * math.pi)) if root is None else root + (lift - root) * smooth(0, .55, t) + bulge * math.sin(t * math.pi)))
        return r
    def dir_at(s, az, dz): return s.dir_line(az, dz)
    def dir_line(s, az, dz=.0):
        """Hướng từ tâm sọ tới chân tóc tại góc phương vị az (0 = trước mặt, dương = trái)."""
        a = abs(az); z = np.interp(a, [0, .55, .95, 1.22, 1.45, 1.75, 2.2, 3.2], [.072, .084, .050, .006, .030, .002, -.055, -.072]) + dz + s.eye[2] - s.c[2]
        return V(math.sin(az) * .085, -math.cos(az) * .1, z)
    def wisps(s, anchor, part, n=84, span=1.42, L=(.26, .46)):
        """Tóc con ở chân tóc trước: chỉ có thẻ mỏng, dài ngắn khác nhau, che chỗ lọn đặc trồi lên khỏi da đầu."""
        for i in range(n):
            az = -span + 2 * span * (i + rng.uniform(.1, .9)) / n; a = unit(s.dir_line(az, rng.uniform(-.004, .007))); b = unit(np.array(anchor, float)); e = unit(a + (b - a) * rng.uniform(*L) + V(rng.uniform(-.05, .05), 0, 0))
            path = np.array(s.over(a, e, rng.uniform(.0035, .0075), n=9, root=.0006)); up = unit(path - s.c); S = unit(np.cross(unit(np.gradient(path, axis=0)), up)); t = np.linspace(0, 1, 9); hw = rng.uniform(.0045, .0085) * np.interp(t, [0, .3, 1], [.75, 1, .8]); q = np.linspace(-1, 1, 4)
            c = grid(path[:, None] + S[:, None] * (q[None, :, None] * hw[:, None, None]), 'hair')
            if (c.normals() * np.repeat(up, 4, 0)).sum() < 0: flip(c)
            c.part = part; c.uv = np.stack([2 + len(s.cards) % 50 + np.tile(.02 + .96 * (q + 1) / 2, 9), np.repeat(t, 4)], 1); s.cards.append(rigid(c, 'head'))
    def swept(s, anchor, part, n=54, lift=.008, w=.0125, jitter=.0, skip=None):
        """Tóc chải ngược về điểm buộc."""
        out = []
        for i in range(n):
            az = -math.pi + (i + .5) / n * 2 * math.pi
            if skip and skip(az): continue
            d0 = s.dir_line(az, .006 + rng.uniform(-.006, .011) + .013 * smooth(1.5, 1.1, abs(az))); out.append(s.lock(s.over(d0, anchor, lift - .003 + rng.uniform(-.0015, .003), bulge=.004, root=-.0065), w * rng.uniform(.85, 1.2), .0055, part, [(0, .6), (.2, 1), (.7, .8), (1, .45)]))
        for i in range(n // 2):
            az = -math.pi + (i + rng.uniform(.2, .8)) / (n // 2) * 2 * math.pi; d0 = unit(unit(s.dir_line(az, .0)) * .62 + unit(np.array(anchor)) * .38)
            if skip and skip(az): continue
            out.append(s.lock(s.over(d0, anchor, lift + .0035, bulge=.003), w * .8, .005, part, [(0, .05), (.3, 1), (1, .5)]))
        return out
    def fringe(s, part, spec, len_=1.):
        """Mai/tóc mái: spec = [(az gốc, az ngọn, độ dài, độ phồng)]"""
        out = []
        for a0, a1, L, bl in spec:
            r = s.surf(s.dir_line(a0, .030), .006); d = V(math.sin(a1) * .088, -math.cos(a1) * .108, 0); pts = [s.surf(s.dir_line(a0 * .8, .058), -.006), r + V(0, 0, .002) + unit(r - s.c) * bl * .5]
            for t in (.3, .65, 1.): z = r[2] - L * len_ * t; q = s.c + d * (1.03 + bl * 5 * math.sin(t * 2.2)); pts.append(V(q[0] * (1 - .10 * t * t), q[1], z))
            out.append(s.lock(pts, .0085, .0045, part, [(0, .06), (.3, 1), (.7, .75), (1, .05)], n=16))
        return out
    def knot(s, anchor, part, r=.036, h=.052):
        d = unit(np.array(anchor, float)); b0 = s.surf(d, .006); out = []
        core = ball(b0 + d * h * .52, r, 'hair', 16, (1, 1, 1.08)); core.part = part; out.append(rigid(core, 'head')); s1 = unit(np.cross(d, V(0, 1, .2))); s2 = np.cross(d, s1)
        for i in range(12):
            a = i / 12 * 2 * math.pi; pts = []
            for t in np.linspace(0, 1, 6): th = t * math.pi * .96 + .02; q = a + t * 1.5; pts.append(b0 + d * (h * .52 - math.cos(th) * r * 1.12) + (s1 * math.cos(q) + s2 * math.sin(q)) * math.sin(th) * r * 1.10)
            m = s.lock(pts, .011, .005, part, [(0, .6), (.5, 1), (1, .3)]); out.append(m)
        ring = tube([b0 + d * .004 + (s1 * math.cos(a) + s2 * math.sin(a)) * r * .74 for a in np.linspace(0, 2 * math.pi, 25)], .0065, .0065, d, 'trim', 6, False); ring.part = part; out.append(rigid(ring, 'head'))
        return out, b0 + d * h * .6, d, s1

def hairstyles(H, which):
    out = []; up = V(0, .055, .11); back = V(0, .115, .055)
    if 'topknot' in which:   # Búi kiếm khách
        p = 'hair:topknot'; H.wisps(up, p); out += [H.cap(part=p)] + H.swept(up, p); k, c, d, s1 = H.knot(up, p); out += k + H.fringe(p, [(1.06, 1.17, .150, .010), (-1.06, -1.17, .150, .010), (1.16, 1.26, .110, .008), (-1.16, -1.26, .110, .008)])
        pin = tube([c - s1 * .085, c - s1 * .03, c + s1 * .03, c + s1 * .092], [.0022, .003, .003, .0045], [.0022, .003, .003, .0045], d, 'metal', 8); pin.part = p; j = ball(c + s1 * .098, .0085, 'gem', 10); j.part = p; out += [rigid(pin, 'head'), rigid(j, 'head')]
    if 'ponytail' in which:  # Đuôi ngựa cao, ngọc quan
        p = 'hair:ponytail'; a = V(0, .095, .10); H.wisps(a, p); out += [H.cap(part=p)] + H.swept(a, p); b0 = H.surf(a, .006); d = unit(a)
        g = lathe([(.026, 0), (.030, .008), (.025, .020), (.028, .034), (.021, .038)], 'metal', seg=20); ang = math.atan2(d[1], d[2]); y, z = g.v[:, 1].copy(), g.v[:, 2].copy(); g.v[:, 1] = y * math.cos(ang) + z * math.sin(ang); g.v[:, 2] = -y * math.sin(ang) + z * math.cos(ang); g.v += b0; g.part = p; out.append(rigid(g, 'head'))
        for i in range(16):
            q = i / 16 * 2 * math.pi; r = .016 if i % 2 else .008; o = V(math.cos(q) * r, 0, math.sin(q) * r); sp = rng.uniform(.8, 1.25)
            out.append(H.lock([b0 + d * .02 + o, b0 + d * .070 + o * 1.7, b0 + V(o[0] * 3.2, .098, .012 + o[2] * 1.5), b0 + V(o[0] * 3.8, .122, -.115 * sp), b0 + V(o[0] * 3.2, .112, -.235 * sp), b0 + V(o[0] * 2., .095, -.36 * sp)], .0165, .010, p, [(0, .55), (.3, 1), (.7, .8), (1, .04)], n=16))
        out += H.fringe(p, [(1.04, 1.15, .165, .010), (-1.04, -1.15, .165, .010), (.62, 1.0, .098, .014), (.48, .86, .085, .015), (.34, .70, .070, .015), (-.55, -.95, .092, .013), (-.42, -.80, .076, .013)])
    if 'swept' in which:     # Tóc trước vuốt bồng ra sau, buộc nhỏ sau gáy
        p = 'hair:swept'; a = V(0, .110, .050); H.wisps(V(0, .02, .115), p, n=96, span=1.36, L=(.35, .62)); out += [H.cap(lift=.008, part=p)] + H.swept(a, p, lift=.004, w=.010, skip=lambda q: abs(q) < .9)
        for i in range(92):
            az = -1.30 + 2.60 * (i * .618 % 1) + rng.uniform(-.02, .02); f = max(.12, 1 - .52 * az * az); lift = (.017 + rng.uniform(-.005, .006)) * f; side = .10 + az * .45; r0 = H.surf(H.dir_line(az, rng.uniform(.010, .030)), -.005)
            out.append(H.lock([r0, H.surf(unit(H.dir_line(az, .044)), lift * .5), H.surf(unit(V(math.sin(az) * .075 + side * .012, -.040, .115)), lift * .9), H.surf(unit(V(math.sin(az) * .062 + side * .02, .035, .115)), lift * .72), H.surf(unit(V(math.sin(az) * .045, .095, .080)), .013)], .0068 * rng.uniform(.7, 1.35), .0034, p, [(0, .12), (.22, .9), (.55, 1), (1, .3)], n=14, seg=6))
        for sx in (-1, 1):
            for i in range(9):   # tóc mai ngắn
                az = sx * (1.10 + .035 * i); r = H.surf(H.dir_line(az, .026), .004); q = H.surf(H.dir_line(az, .002), .003); out.append(H.lock([r, q, q + V(sx * -.001, .002, -rng.uniform(.010, .018))], .0055, .0022, p, [(0, .3), (.4, 1), (1, .06)], n=8))
        b0 = H.surf(a, .010); d = unit(a); ring = tube([b0 + V(math.cos(q) * .015, .006, math.sin(q) * .015) for q in np.linspace(0, 2 * math.pi, 21)], .005, .005, d, 'trim', 6, False); ring.part = p; out.append(rigid(ring, 'head'))
        for i in range(12):
            q = i / 12 * 2 * math.pi; r = .012 if i % 2 else .006; o = V(math.cos(q) * r, 0, math.sin(q) * r); sp = rng.uniform(.8, 1.2)
            out.append(H.lock([b0 + o, b0 + d * .022 + o * 1.6, b0 + V(o[0] * 2.4, .036, -.070 * sp), b0 + V(o[0] * 1.8, .026, -.165 * sp)], .012, .008, p, [(0, .6), (.3, 1), (.7, .8), (1, .04)], n=12))
    if 'halfup' in which:    # Nửa búi nửa xõa
        p = 'hair:halfup'; H.wisps(up, p); out += [H.cap(lift=.009, part=p)] + H.swept(up, p, skip=lambda a: abs(a) > 1.75); k, c, d, s1 = H.knot(up, p, .028, .040); out += k
        for i in range(34):
            az = (1.42 + (i / 33) * (2 * math.pi - 2.84)); az = az if az < math.pi else az - 2 * math.pi; dn = V(math.sin(az) * .1, -math.cos(az) * .11, .0); s0 = unit(unit(H.dir_line(az, .055)) * .7 + unit(up) * .3); L = rng.uniform(.80, 1.12); r1 = H.surf(H.dir_line(az, .01), .013)
            e = H.c + dn * 1.13; back_ = max(0, -math.cos(az)); L *= 1 + 1.15 * smooth(.35, .8, back_); z1 = H.eye[2] - .10
            out.append(H.lock([H.surf(s0, .008), H.surf(unit(H.dir_line(az, .045)), .013), r1, V(e[0] * 1.02, e[1] + .010, z1), V(e[0] * 1.02, e[1] + .02 + .012 * back_, z1 - .085 * L), V(e[0] * .92, e[1] + .03 + .055 * back_, z1 - .185 * L)], .0145, .007, p, [(0, .3), (.2, 1), (.7, .9), (1, .05)], n=15))
        out += H.fringe(p, [(.96, 1.08, .195, .010), (-.96, -1.08, .195, .010), (1.08, 1.22, .225, .010), (-1.08, -1.22, .225, .010), (.70, 1.0, .120, .014), (-.70, -1.0, .120, .014)])
    if 'wild' in which:      # Tóc ngắn phong trần
        p = 'hair:wild'; out += [H.cap(lift=.011, part=p)]; crown = V(0, .03, .115)
        for i in range(74):
            az = rng.uniform(-math.pi, math.pi); f = rng.uniform(.0, .8); s0 = unit(unit(crown) * f + unit(H.dir_line(az, .035)) * (1 - f)); e0 = unit(H.dir_line(az, .012)); mid = unit(s0 + e0); tip = H.surf(e0, .020) + V(math.sin(az) * .013, -math.cos(az) * .013, -rng.uniform(.012, .042) - (.03 if abs(az) > 2 else 0))
            out.append(H.lock([H.surf(s0, .008), H.surf(mid, .019), H.surf(e0, .017), tip], .0125 * rng.uniform(.8, 1.2), .0065, p, [(0, .3), (.3, 1), (.65, .8), (1, .04)], n=10))
    if 'long' in which:      # Tóc xõa rẽ ngôi (ma đầu / nữ hiệp)
        p = 'hair:long'; out += [H.cap(lift=.009, part=p)]; part_ = V(.0, -.028, .115)
        for i in range(60):
            az = -math.pi + (i + .5) / 60 * 2 * math.pi
            if abs(az) < .50: continue
            dn = V(math.sin(az) * .1, -math.cos(az) * .11, 0); e = H.c + dn * (1.10 + .05 * rng.random()); L = rng.uniform(.8, 1.15); z1 = H.eye[2] - .09; fr = 1 if abs(az) < 1.35 else 0; L *= 1 + 1.25 * smooth(.35, .8, -math.cos(az)); s0 = unit(unit(part_ + V(.006 * np.sign(az), 0, 0)) * .85 + unit(H.dir_line(az, .05)) * .15)
            out.append(H.lock([H.surf(s0, .007), H.surf(unit(unit(s0) + unit(H.dir_line(az, .04))), .015), H.surf(H.dir_line(az, .012), .016), V(e[0] * 1.04, e[1] + .006, z1), V(e[0] * 1.03, e[1] + .012 + .01 * (1 - fr), z1 - .10 * L), V(e[0] * .9, e[1] + .02 + .05 * (1 - fr), z1 - .215 * L)], .0150, .0065, p, [(0, .3), (.2, 1), (.75, .9), (1, .05)], n=16))
    return out + H.cards

def headgear(H, kind, st, chest):
    p = 'gear:' + kind; out = []; e = H.eye; c = H.c
    if kind == 'glasses':    # Kính tròn gọng mảnh
        ex = abs(e[0]); ey = e[1] - .0235; R = .0225
        for sx in (-1, 1):
            c0 = V(sx * (ex + .001), ey, e[2] - .003); pts = [c0 + V(math.cos(q) * R, abs(math.cos(q)) * .002 + (.004 if math.cos(q) * sx > 0 else 0) * abs(math.cos(q)), math.sin(q) * R * .96) for q in np.linspace(0, 2 * math.pi, 41)]
            m = tube(pts, .0013, .0013, V(0, -1, 0), 'horn', 7, False); m.part = p; out.append(rigid(m, 'head'))
            a0 = c0 + V(sx * R, .004, .006); arm = tube([a0, V(sx * .077, e[1] + .012, e[2] + .004), V(sx * .081, e[1] + .060, e[2] + .003), V(sx * .080, e[1] + .092, e[2] - .012)], .0013, .0018, V(1, 0, 0), 'horn', 6); arm.part = p; out.append(rigid(arm, 'head'))
        br = tube([V(-(ex - R + .001), ey, e[2] + .001), V(0, ey - .003, e[2] + .005), V(ex - R + .001, ey, e[2] + .001)], .0013, .0013, V(0, -1, 0), 'horn', 6); br.part = p; out.append(rigid(br, 'head')); return out
    if kind == 'hat':        # Nón lá đan nan, quai lụa
        o = (0, c[1] + .012, H.top - .040); prof = [(.300, .000), (.296, .010), (.24, .040), (.16, .088), (.08, .134), (.018, .164), (.0008, .168)]
        out.append(lathe(prof, 'straw', o, 56, 1, -.05)); out.append(flip(lathe([(r * .985, z - .007) for r, z in prof], 'straw2', o, 40, 1, -.05)))
        for r, z in ((.300, .004), (.245, .040), (.19, .072), (.135, .104), (.08, .136), (.03, .160)):
            t = tube([(r * math.sin(a), -r * math.cos(a), z) for a in np.linspace(0, 2 * math.pi, 57)], .0042 if r == .3 else .0022, .0042 if r == .3 else .0022, (0, 0, 1), 'straw2', 6, False); ct, s_ = math.cos(-.05), math.sin(-.05); y, z2 = t.v[:, 1].copy(), t.v[:, 2].copy(); t.v[:, 1] = y * ct - z2 * s_; t.v[:, 2] = y * s_ + z2 * ct; t.v += V(*o); out.append(t)
    elif kind == 'bandana':
        src = H.src.copy(); src.v = src.v - V(0, c[1], 0); m = band(src, e[2] + .040, e[2] + .078, .012, 'trim', None, n=36, thick=.005, zc=0, tilt=.006); m.v += V(0, c[1], 0); out.append(m); b0 = H.surf(V(0, .1, .02), .016)
        out.append(ball(b0, .016, 'trim', 10))
        for sx in (-1, 1): out.append(H.lock([b0, b0 + V(sx * .02, .03, -.02), b0 + V(sx * .035, .045, -.08), b0 + V(sx * .03, .04, -.16)], .015, .003, p, [(0, .3), (.3, 1), (1, .8)])); out[-1].region = 'trim'
        # Khăn che mặt
        mk = H.src.copy('trim').keep((H.src.v[:, 2] < e[2] - .030) & (H.src.v[:, 2] > H.P['head'][2] + .012) & (H.src.v[:, 1] < .045)); mk.relax(16); mk.inflate(.0065); out.append(mk)
    elif kind == 'hood':
        m = H.src.copy('robe2'); q = m.v - c; az = np.arctan2(np.abs(q[:, 0]), -q[:, 1]); op = (az < .82) & (m.v[:, 2] < e[2] + .058) & (m.v[:, 2] > e[2] - .5); m.keep(~op); m.relax(26, .6); m.inflate(.024); q = m.v - c; m.v[:, 1] += -.014 * smooth(.3, -.8, unit(q)[:, 1] * 1.); out.append(m)
        mk = H.src.copy('robe').keep((H.src.v[:, 2] < e[2] - .018) & (H.src.v[:, 2] > H.P['head'][2] + .0) & (H.src.v[:, 1] < .05)); mk.relax(14); mk.inflate(.007); out.append(mk)
        t = Mesh(m.v, m.f, 'trim'); 
    elif kind == 'monk':     # Giới cô và tràng hạt lớn
        src = H.src.copy(); src.v = src.v - V(0, c[1], 0); m = band(src, e[2] + .048, e[2] + .062, .003, 'metal', None, n=36, thick=.005, zc=0, tilt=.01); m.v += V(0, c[1], 0); out.append(m); out.append(ball(H.surf(V(0, -.1, e[2] + .058 - c[2]), .010), .010, 'gem', 10))
    elif kind == 'crown':    # Huyết ma quan
        src = H.src.copy(); src.v = src.v - V(0, c[1], 0); m = band(src, e[2] + .056, e[2] + .078, .011, 'metal', None, n=36, thick=.006, zc=0, tilt=.012); m.v += V(0, c[1], 0); out.append(m)
        for i in range(-3, 4):
            a = i * .36; r = H.surf(V(math.sin(a), -math.cos(a), .72 - .05 * abs(i)), .012); h = .085 - .016 * abs(i); o = unit(V(math.sin(a), -math.cos(a) * .7, 0)); out.append(tube([r, r + V(0, 0, h * .5) + o * .010, r + V(0, .004, h) + o * .004], [.010, .007, .0006], [.004, .003, .0006], o, 'metal', 6))
        out.append(ball(H.surf(V(0, -1, .62), .021), .010, 'gem', 10))
        for sx in (-1, 1):
            r = H.surf(V(sx * .75, -.35, .72), .0); out.append(tube([r, r + V(sx * .045, -.012, .035), r + V(sx * .075, .0, .095), r + V(sx * .062, .02, .165)], [.017, .014, .009, .0008], [.017, .014, .009, .0008], (0, 1, 0), 'horn', 8))
    for m in out: m.part = p; rigid(m, 'head')
    if kind == 'monk':
        beads = []
        for i in range(22):
            a = i / 22 * 2 * math.pi; q = V(math.sin(a) * .125 * st['bulk'], 0, H.P['neck'][2] + .015 - .205 * ((1 + math.cos(a)) / 2) ** 1.3); d_ = -1 if math.cos(a) > -.35 else 1; h = chest.ray_cast(Vector((q[0], d_, q[2])), Vector((0, -d_, 0))); q[1] = (h[0][1] if h[0] is not None else .03) + d_ * .012; b = ball(q, .021, 'leather', 10); b.part = p; beads.append(rigid(b, 'chest'))
        out += beads
    return out

# ───────────────────────── UV khuôn mặt để game vẽ mắt, mày, môi ─────────────────────────
def face_uv(pt, c, eyez):
    th = math.atan2(pt[0], -(pt[1] - (c[1] + .02))); a = abs(th); f = .40 * a / 1.2 if a < 1.2 else .40 + .10 * (a - 1.2) / (math.pi - 1.2)
    return .5 + math.copysign(f, th), .5 + (pt[2] - (eyez - .030)) / .26
def landmarks(body, eyes, H, face, W, k):
    bs, be = body.bvh(), join([e.copy() for e in eyes]).bvh(); L = {}
    def ray(x, z): a = bs.ray_cast(Vector((x, -1, z)), Vector((0, 1, 0))); b = be.ray_cast(Vector((x, -1, z)), Vector((0, 1, 0))); return a, b
    def uv(x, z): a = ray(x, z)[0]; return [round(q, 5) for q in face_uv(np.array(a[0]), H.c, H.eye[2])]
    ec = eyes[0].v.mean(0); hw = np.ptp(eyes[0].v[:, 0]) / 2; up, lo = [], []
    for x in np.linspace(ec[0] - hw * 1.25, ec[0] + hw * 1.45, 34):
        vis = [z for z in np.linspace(ec[2] - hw * 1.1, ec[2] + hw * 1.1, 220) if (lambda r: r[1][0] is not None and (r[0][0] is None or r[1][3] < r[0][3]))(ray(x, z))]
        if len(vis) >= 2: up.append(uv(x, max(vis) + .0009)); lo.append(uv(x, min(vis) - .0009))
    sm = lambda a: (lambda q: ([q.__setitem__(slice(1, -1), (q[:-2] + 2 * q[1:-1] + q[2:]) / 4) for _ in range(3)], q.round(5).tolist())[1])(np.array(a))   # bỏ răng cưa do tia rời rạc
    L['lidUp'], L['lidLo'] = sm(up), sm(lo); L['eye'] = uv(ec[0], ec[2]); g = H.eye[2]
    f = lambda x, z: W(face.bend(np.array([[x, -.15, z]]), {}))[0]
    s = W(V(0, -.1, k['mouth']))[0]; mw = k['mw'] * (W(V(1, 0, 1.55))[0][0]); z0 = s[2]; sc = mw / k['mw']
    # Tìm khe môi: chỗ lõm sâu nhất trên đường giữa quanh vị trí ước lượng
    zs = np.linspace(z0 - .008 * sc, z0 + .008 * sc, 60); ys = np.array([ray(0, z)[0][0][1] for z in zs]); z0 = float(zs[ys.argmax()]); L['mouthZ'] = z0
    # Lần theo khe môi thật từ giữa ra khóe: khóe là nơi khe hết sâu
    depth = lambda x, z: (lambda h: h[0][1] if h[0] is not None else 9.)(ray(x, z)[0]); mid, corner = [z0], 0.
    for x in np.arange(.001, .046, .001) * sc:
        zz = np.linspace(mid[-1] - .0022 * sc, mid[-1] + .0022 * sc, 19); d = np.array([depth(x, z) for z in zz]); zc = float(zz[d.argmax()]); groove = d.max() - (depth(x, zc + .0035 * sc) + depth(x, zc - .0035 * sc)) / 2
        if groove < .0004: break
        mid.append(.5 * mid[-1] + .5 * zc); corner = x
    mw = float(np.clip(corner, .019 * sc, .034 * sc)); xs = np.arange(len(mid)) * .001 * sc; zm = lambda x: float(np.interp(abs(x), xs, mid)); L['mouthW'] = round(mw, 4)
    X = np.linspace(-1, 1, 21); arc = lambda x: np.sqrt(np.clip(1 - x * x, 0, 1))
    L['lipUp'] = [uv(x * mw, zm(x * mw) + sc * .0080 * arc(x) ** 1.2 * (1 + .10 * math.exp(-((abs(x) - .25) / .16) ** 2) - .16 * math.exp(-(x / .10) ** 2))) for x in X]
    L['lipLo'] = [uv(x * mw, zm(x * mw) - sc * .0095 * arc(x) ** 1.35) for x in X]; L['lipMid'] = [[(a[0] + b[0]) / 2, .5 + (zm(x * mw) - (H.eye[2] - .030)) / .26] for x, a, b in zip(X, L['lipUp'], L['lipLo'])]   # tia lọt vào khe môi nên lấy phương ngang từ hai môi
    L['brow'] = [uv(ec[0] + sc * dx, ec[2] + sc * dz) for dx, dz in ((-.0180, .0185), (-.006, .0215), (.007, .0238), (.019, .0232), (.0290, .0178))]
    L['cheek'] = uv(.047 * sc, z0 + .026 * sc); L['forehead'] = uv(0, ec[2] + .045 * sc); L['chin'] = uv(0, z0 - .028 * sc); L['nose'] = uv(0, z0 + .034 * sc); L['philtrum'] = uv(0, z0 + .0145 * sc)
    a, b = uv(0, ec[2]), uv(.02, ec[2]); L['hairline'] = [[round(q, 5) for q in face_uv(H.surf(H.dir_line(az, .0)), H.c, H.eye[2])] for az in np.linspace(-1.42, 1.42, 31)]; L['perMeter'] = [(b[0] - a[0]) / .02, 1 / .26]
    return L

# ───────────────────────── Nướng AO, xuất ─────────────────────────
def bake_ao(ms, rays=20, dist=.16):
    solid = [m for m in ms if m.part == 'base']; bv = join([m.copy() for m in solid]).bvh(); g = (1 + 5 ** .5) / 2
    dirs = np.array([[math.cos(2 * math.pi * i / g) * math.sqrt(1 - ((i + .5) / rays) ** 2), math.sin(2 * math.pi * i / g) * math.sqrt(1 - ((i + .5) / rays) ** 2), (i + .5) / rays] for i in range(rays)])
    for m in ms:
        n = m.normals(); ao = np.ones(len(m.v))
        for i, (p, q) in enumerate(zip(m.v, n)):
            t = unit(np.cross(q, V(0, 0, 1) if abs(q[2]) < .9 else V(1, 0, 0))); b = np.cross(q, t); s = 0; o = Vector(p + q * .004)
            for d in dirs:
                h = bv.ray_cast(o, Vector(t * d[0] + b * d[1] + q * d[2]), dist)
                if h[0] is not None: s += 1 - h[3] / dist
            ao[i] = 1 - .85 * s / rays
        e = m.edges()
        for _ in range(2):
            a = ao.copy(); c = np.ones(len(ao))
            if len(e): np.add.at(a, e[:, 0], ao[e[:, 1]]); np.add.at(a, e[:, 1], ao[e[:, 0]]); np.add.at(c, e[:, 0], 1); np.add.at(c, e[:, 1], 1)
            ao = a / c
        m.ao = np.clip(ao, 0, 1)

def export(name, ms, P, face, W, Winv, extras, morphs, H):
    sc = bpy.data.scenes.new(name); bpy.context.window.scene = sc; ad = bpy.data.armatures.new('rig'); ao = bpy.data.objects.new('rig', ad); sc.collection.objects.link(ao); bpy.context.view_layer.objects.active = ao
    bpy.ops.object.mode_set(mode='EDIT')
    for j in JOINTS: e = ad.edit_bones.new(j); e.head = Vector(P[j]); e.tail = Vector(P[j]) + Vector((0, 0, .05))
    bpy.ops.object.mode_set(mode='OBJECT'); groups = {}
    for m in ms: groups.setdefault((m.part, m.region), []).append(m)
    objs = [ao]; tris = 0
    for (part, reg), lst in groups.items():
        aos = np.concatenate([m.ao for m in lst]); uvs = np.vstack([m.uv if m.uv is not None else np.full((len(m.v), 2), np.nan) for m in lst]); m = join(lst); me = bpy.data.meshes.new(part + '|' + reg); me.from_pydata([tuple(x) for x in m.v], [], m.f); me.shade_smooth(); tris += sum(len(x) - 2 for x in m.f)
        mat = bpy.data.materials.get(reg) or bpy.data.materials.new(reg); me.materials.append(mat); o = bpy.data.objects.new(part + '|' + reg, me); sc.collection.objects.link(o); objs.append(o)
        col = me.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT'); col.data.foreach_set('color', np.stack([aos, aos, aos, np.ones_like(aos)], 1).ravel().astype(np.float32)); me.color_attributes.active_color = col
        uv = me.uv_layers.new(name='UVMap')
        if reg == 'skin':
            for p in me.polygons:
                q = [face_uv(m.v[me.loops[i].vertex_index], H.c, H.eye[2]) for i in p.loop_indices]; wrap = max(a[0] for a in q) - min(a[0] for a in q) > .5
                for i, (a, b) in zip(p.loop_indices, q): uv.data[i].uv = (min(max((.999 if q[0][0] > .5 else .001) if wrap and abs(a - q[0][0]) > .5 else a, .001), .999), min(max(b, .001), .999))
        elif reg == 'eye':
            for p in me.polygons:
                for i in p.loop_indices:
                    x = m.v[me.loops[i].vertex_index]; c = extras['eyeC']; sx = 1 if x[0] > 0 else -1; uv.data[i].uv = (.5 + (x[0] - c[0] * sx) / extras['eyeR'] / 2 * sx, .5 + (x[2] - c[2]) / extras['eyeR'] / 2 if x[1] < c[1] + extras['eyeR'] * .2 else 0.)
        elif part.startswith('hair') and reg == 'hair':
            for p in me.polygons:
                for i in p.loop_indices: j = me.loops[i].vertex_index; x = m.v[j]; uv.data[i].uv = uvs[j] if uvs[j][0] == uvs[j][0] else (abs(math.atan2(x[0], -(x[1] - H.c[1]))) / 3.1416, x[2] - H.c[2])
        for j in JOINTS: o.vertex_groups.new(name=j)
        w = m.w.copy(); order = np.argsort(-w, 1)
        for i in range(len(w)): w[i, order[i, 4:]] = 0
        w /= w.sum(1, keepdims=True)
        for i, j in zip(*np.nonzero(w > .004)): o.vertex_groups[int(j)].add([int(i)], float(w[i, j]), 'REPLACE')
        o.parent = ao; md = o.modifiers.new('a', 'ARMATURE'); md.object = ao
        if morphs and (reg in ('skin', 'eye') or part.startswith('hair')):
            src = Winv(m.v); o.shape_key_add(name='Basis')
            for key in FACE_KEYS:
                if part.startswith('hair') and key not in ('faceWidth',): continue
                d = W(src + face.d(key, src)) - W(src); k = o.shape_key_add(name=key); k.data.foreach_set('co', (m.v + d).ravel().astype(np.float32))
    g = lambda p: [round(float(p[0]), 5), round(float(p[2]), 5), round(float(-p[1]), 5)]   # sang hệ trục game
    sc['rig'] = json.dumps({'joints': {j: g(P[j]) for j in JOINTS}, 'tip': {s: g(P['tip' + s]) for s in 'RL'}, 'grip': {s: g(P['grip' + s]) for s in 'RL'}, 'face': extras['face'], 'eyeZ': round(float(H.eye[2]), 4), 'top': round(float(H.top), 4), 'waist': extras['waist'], 'headC': g(H.c)})
    for o in bpy.data.objects: o.select_set(False) if o.name in sc.objects else None
    print('  miệng', extras['face']['mouthW']); path = os.path.join(OUT, name + '.glb')
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_active_scene=True, export_yup=True, export_animations=False, export_extras=True, export_skins=True, export_morph=True, export_morph_normal=False, export_materials='EXPORT', export_vertex_color='ACTIVE', export_all_influences=False, export_apply=False)
    print(f'  {name}: {len(groups)} mảnh, {tris} tam giác, {os.path.getsize(path) // 1024} KB')

MF = dict(smile=1.05, seal=1.35, lidUp=.13, lidLo=.04, taper=.75, noseSlim=.5, bridge=.5, lipBack=.6, eyeHeight=-.4, faceWidth=-.35, eyeSize=1.05, noseWidth=-.6, noseHeight=.15, mouthWidth=-.45, lips=.05, jaw=-.5, chinSharp=.5, cheek=.15, eyeTilt=.45, brow=-.35, ear=-.5)
MM = dict(smile=.8, seal=1.05, lidUp=.17, lidLo=.06, taper=.7, noseSlim=.7, bridge=.7, lipBack=.5, eyeHeight=-.2, faceWidth=-.35, eyeSize=.75, noseWidth=-.8, noseHeight=.5, mouthWidth=-.55, lips=-.1, jaw=-.5, chinSharp=.35, cheek=-.05, eyeTilt=.42, brow=-.45, ear=-.5)
STYLES = ['topknot', 'swept', 'ponytail', 'halfup', 'wild', 'long']
CHARS = {
    'hero_m': dict(sex='m', tall=1.80, face=MM, hair=STYLES, gear=['hat', 'glasses'], bulk=1., sleeve='wide', morphs=True),
    'hero_f': dict(sex='f', tall=1.74, face=MF, hair=STYLES, gear=['hat', 'glasses'], bulk=1., sleeve='wide', morphs=True, leg=1.09),
    'bandit': dict(sex='m', tall=1.80, face={**MM, 'jaw': .5, 'brow': .9, 'noseWidth': .5}, hair=['wild'], gear=['bandana'], bulk=1.16, sleeve='short', pauldron=3, plate='leather', boot=.46, sash=False),
    'archer': dict(sex='m', tall=1.80, face=MM, hair=['topknot'], gear=[], bulk=.98, sleeve='tight', boot=.46, pauldron=2, plate='leather'),
    'assassin': dict(sex='f', tall=1.76, face=MF, hair=[], gear=['hood'], bulk=.98, sleeve='tight', boot=.46, leg=1.10),
    'palm': dict(sex='m', tall=1.78, face={**MM, 'jaw': 1., 'brow': 1.2, 'faceWidth': .7, 'noseWidth': .9, 'eyeSize': .07}, hair=[], gear=['monk'], bulk=1.38, sleeve='short', pauldron=3, boot=.42, chestplate=False, head=.98, leg=1.0),
    'lord': dict(sex='m', tall=1.82, face={**MM, 'jaw': -.4, 'chinSharp': .6, 'cheek': -.8, 'brow': .7, 'eyeTilt': .9}, hair=['long'], gear=['crown'], bulk=1.10, sleeve='wide', pauldron=4, chestplate=True, boot=.44, leg=1.10),
}

def dark_mouth(skin, body, L, H):
    """Đánh dấu mặt trong khoang miệng bằng ao = 0 để game tô tối, khỏi lộ vệt sáng giữa hai môi."""
    bv = body.bvh(); z0 = L['mouthZ']; v = skin.v
    for i in np.flatnonzero((np.abs(v[:, 0]) < L['mouthW'] * 1.05) & (np.abs(v[:, 2] - z0) < .012) & (v[:, 1] < H.c[1])):
        ys = [h[0][1] for dz in (-.0045, .0045) if (h := bv.ray_cast(Vector((v[i, 0], -1, z0 + dz)), Vector((0, 1, 0))))[0] is not None]
        if ys and v[i, 1] > max(ys) + .0050: skin.ao[i] = 0.

def make(name):
    st = CHARS[name]; print('▶', name); body, eyes, P, face, W, k = build_body(st['sex'], st); auto_weights(body, P); tr = Transfer(body); H = Hair(body, P, face, W)
    # Nghịch đảo của W trên vùng đầu (tuyến tính), đủ cho shape key
    a = W(V(0, 0, 0) + V(0, -.05, 1.6))[0]; ex = [(W(V(0, -.05, 1.6) + e * .01)[0] - a) / .01 for e in np.eye(3)]; Mi = np.linalg.inv(np.stack(ex, 1)); Winv = lambda p: (np.asarray(p) - a) @ Mi.T + V(0, -.05, 1.6)
    clothes, skinmask = dress(body, P, st, tr, None)
    L = landmarks(body, eyes, H, face, W, k)
    skin = body.copy(); skin.keep(skinmask); ms = [skin] + [rigid(e, 'head') for e in eyes] + clothes + hairstyles(H, st['hair'])
    for g in st['gear']: ms += headgear(H, g, st, join([m.copy() for m in clothes if m.region in ('robe', 'trim', 'inner')] + [body.copy()]).bvh())
    for m in ms:
        if m.w is None: tr(m)
    ms = [m for m in ms if len(m.f)]; bake_ao(ms); dark_mouth(skin, body, L, H); robe = next(m for m in ms if m.region == 'robe'); z = P['hips'][2] + .075; s = robe.v[np.abs(robe.v[:, 2] - z) < .02]; s = s[np.abs(s[:, 0]) < .24]
    ec = eyes[0].v.mean(0); extras = dict(face=L, eyeC=ec, eyeR=float(np.ptp(eyes[0].v[:, 0]) / 2), waist=[round(float(s[:, 0].max()), 4), round(float(-s[:, 1].min()), 4), round(float(s[:, 1].max()), 4), .075])
    export(name, ms, P, face, W, Winv, extras, st.get('morphs', False), H)

os.makedirs(OUT, exist_ok=True)
for n in CHARS:
    if ONLY is None or n in ONLY: make(n)
