"""Dựng bộ cảnh: điện, tháp, cổng, đình, nhà, cầu, tường thành, chòi, thuyền, lều, núi trụ, đá, đảo nổi và cây.
Chạy: blender -b --factory-startup -P tools/map/build_kit.py -- <thư mục tạm> [tên...]
rồi:  node tools/blender/pack.mjs <thư mục tạm> src/assets/scene
Màu sơn và bóng khuất nướng vào màu đỉnh, nên cả công trình chỉ còn vài vật liệu (xem PAL). Trục Z hướng lên, mặt tiền nhìn về -Y."""
import bpy, sys, os, math, random
from math import pi, sin, cos, tau
from mathutils import Vector, noise

# Tên mảng -> (vật liệu trong game, màu nướng vào đỉnh)
PAL = {
    'marble': ('stone', 0xe6dfd0), 'marble2': ('stone', 0xd2d8d6), 'brick': ('stone', 0xa9a69c), 'floor': ('paint', 0x6a5a4c), 'wall': ('paint', 0xeadfc8), 'red': ('paint', 0xb23a26), 'beam': ('paint', 0x2a7072), 'frieze': ('paint', 0x2f8494),
    'bracket': ('paint', 0x3a9484), 'bracket2': ('paint', 0xc05a38), 'rafter': ('paint', 0x94402a), 'lattice': ('paint', 0x7e2c1c), 'plaque': ('paint', 0x16385a), 'ridge': ('paint', 0x4a6a74), 'timber': ('paint', 0x5e432e), 'timber2': ('paint', 0x7a5a3c),
    'cloth': ('paint', 0x8c3a2a), 'cloth2': ('paint', 0xb89a6c), 'straw': ('paint', 0xa8894e), 'rope': ('paint', 0x8a7450), 'paper': ('paper', 0xffffff), 'roof': ('roof', 0xffffff), 'gold': ('gold', 0xffffff), 'cliff': ('cliff', 0xffffff),
    'bark': ('bark', 0x6a5140), 'bark2': ('bark', 0x4c3a30), 'culm': ('bark', 0x7c9a48), 'turf': ('turf', 0xffffff), 'leaf': ('leaf', 0xffffff), 'needle': ('needle', 0xffffff), 'blade': ('blade', 0xffffff),
}
def lin(h): return [((c / 12.92) if c <= .04045 else ((c + .055) / 1.055) ** 2.4) for c in ((h >> 16 & 255) / 255, (h >> 8 & 255) / 255, (h & 255) / 255)]

def outward(vs, fs):
    """Khối kín mà mặt quay vào trong thì lật ra. Game chỉ vẽ mặt ngoài: lộn mặt là nhìn xuyên xuống đáy khối, như mặt cầu từng hiện thấp hơn chân người gần một mét."""
    edge, vol = {}, 0
    for f in fs:
        for i, a in enumerate(f):
            b = f[(i + 1) % len(f)]
            if (Vector(vs[a]) - Vector(vs[b])).length > 1e-6: k = (min(a, b), max(a, b)); edge[k] = edge.get(k, 0) + 1
        for i in range(1, len(f) - 1): vol += Vector(vs[f[0]]).dot(Vector(vs[f[i]]).cross(Vector(vs[f[i + 1]])))
    return [tuple(reversed(f)) for f in fs] if vol < 0 and all(n == 2 for n in edge.values()) else fs

class Kit:
    def __init__(s): s.v = []; s.f = []; s.m = []; s.uv = []; s.mats = []; s.c = []; s.n = []
    def mat(s, n):
        if n not in s.mats: s.mats.append(n)
        return s.mats.index(n)
    def add(s, vs, fs, mat, uvs=None, shade=None, normal=None):
        fs = outward(vs, fs); o = len(s.v); g, h = PAL[mat]; k = s.mat(g); s.v += [tuple(p) for p in vs]; q = lin(h); s.c += [[c * (shade[i] if shade else 1) for c in q] for i in range(len(vs))]; s.n += normal or [None] * len(vs)
        for f in fs: s.f.append(tuple(i + o for i in f)); s.m.append(k); s.uv.append([uvs[i] for i in f] if uvs else [(0, 0)] * len(f))
    def box(s, x, y, z, w, d, h, mat, rot=0, taper=1, cut=1):
        """Hộp tâm (x, y), đáy ở z. cut chia mặt dài để màu đỉnh có chỗ bám."""
        vs, fs = [], []; n = max(1, cut)
        for i in range(n + 1):
            u = -w / 2 + w * i / n
            for a, b, t in ((-d / 2, 0, 1), (d / 2, 0, 1), (d / 2, h, taper), (-d / 2, h, taper)):
                px, py = u * t, a * t; vs.append((x + px * cos(rot) - py * sin(rot), y + px * sin(rot) + py * cos(rot), z + b))
        for i in range(n):
            a, b = i * 4, i * 4 + 4
            for j in range(4): q = (j + 1) % 4; fs.append((a + j, a + q, b + q, b + j))
        fs += [(3, 2, 1, 0), (n * 4, n * 4 + 1, n * 4 + 2, n * 4 + 3)]
        s.add(vs, fs, mat)
    def lathe(s, x, y, z, prof, seg, mat, rot=0):
        """Khối tròn xoay (hoặc lăng trụ khi seg nhỏ) từ các cặp (bán kính, cao)."""
        vs, fs = [], []
        for r, h in prof:
            for i in range(seg): a = rot + tau * i / seg; vs.append((x + cos(a) * r, y + sin(a) * r, z + h))
        for k in range(len(prof) - 1):
            for i in range(seg): j = (i + 1) % seg; a = k * seg; fs.append((a + i, a + j, a + seg + j, a + seg + i))
        if prof[0][0] > 1e-3: fs.append(tuple(reversed(range(seg))))
        if prof[-1][0] > 1e-3: fs.append(tuple((len(prof) - 1) * seg + i for i in range(seg)))
        s.add(vs, fs, mat)
    def tube(s, pts, r, mat, seg=6, tip=1.0):
        P = [Vector(p) for p in pts]; vs, fs = [], []; n = len(P)
        for i, p in enumerate(P):
            t = (P[min(i + 1, n - 1)] - P[max(i - 1, 0)]).normalized(); u = t.cross(Vector((0, 0, 1)));
            if u.length < .05: u = t.cross(Vector((1, 0, 0)))
            u.normalize(); w = u.cross(t).normalized(); q = r * (1 + (tip - 1) * i / (n - 1))
            for k in range(seg): a = tau * k / seg; vs.append(p + u * cos(a) * q + w * sin(a) * q)
        for i in range(n - 1):
            for k in range(seg): j = (k + 1) % seg; fs.append((i * seg + k, i * seg + j, i * seg + seg + j, i * seg + seg + k))
        fs += [tuple(reversed(range(seg))), tuple((n - 1) * seg + k for k in range(seg))]
        s.add(vs, fs, mat)
    def roof(s, z, corners, h, top, lift, mat='roof', rows=10, side=14, ridge='ridge', rr=.13, gold=True):
        """Mái cong trên đa giác lồi: mép dưới võng, góc hếch; top là đa giác đỉnh mái cùng số góc."""
        n = len(corners); per = []; u = 0
        for c in range(n):
            a, b = Vector(corners[c]), Vector(corners[(c + 1) % n]); ta, tb = Vector(top[c]), Vector(top[(c + 1) % n]); l = (b - a).length
            for i in range(side + 1):
                t = i / side; k = abs(t - .5) * 2; per.append((a.lerp(b, t) * (1 + .06 * k ** 6), ta.lerp(tb, t), k ** 4.5, u + l * t))
            u += l
        vs, uv = [], []; W = len(per)
        def at(p, v): q = p[0].lerp(p[1], v); return (q.x, q.y, z + h * v ** 1.5 + lift * p[2] * (1 - v) ** 2.4)
        for r in range(rows + 1):
            v = r / rows
            for p in per: vs.append(at(p, v)); uv.append((p[3] / .42, v * rows * .8))
        fs = [(r * W + i, r * W + i + 1, r * W + W + i + 1, r * W + W + i) for r in range(rows) for i in range(W - 1) if (i + 1) % (side + 1)]
        s.add(vs, fs, mat, uv)
        # Mặt dưới mái và diềm mép
        lo = [(x, y, q - .16) for x, y, q in vs[:W]]; inn = [(p[0].x * .72, p[0].y * .72, z - .02) for p in per]
        s.add(vs[:W] + lo + inn, [(i, W + i, W + i + 1, i + 1) for i in range(W - 1) if (i + 1) % (side + 1)] + [(W + i, 2 * W + i, 2 * W + i + 1, W + i + 1) for i in range(W - 1) if (i + 1) % (side + 1)], 'beam')
        # Rui dưới mái
        for i, p in enumerate(per):
            if i % (side + 1) == side: continue
            for q in (0, .5):
                a = Vector(lo[i]).lerp(Vector(lo[i + 1]), q); b = Vector(inn[i]).lerp(Vector(inn[i + 1]), q); d = (b - a); e = a + d * .02; g = a + d * .55
                s.tube([(e.x, e.y, e.z - .03), (g.x, g.y, g.z - .05)], .045, 'rafter', 4)
        for c in range(n):
            p = per[c * (side + 1)]; line = [at(p, 1 - i / 12) for i in range(13)]; end = Vector(line[-1]); out = (end - Vector(line[-2])).normalized()
            line = [(x, y, q + .07) for x, y, q in line] + [tuple(end + out * .30 + Vector((0, 0, .25))), tuple(end + out * .45 + Vector((0, 0, .60)))]
            s.tube(line, rr, ridge, 7, .55)
            for i in (9, 10, 11): x, y, q = line[i]; s.lathe(x, y, q + rr * .6, [(.07, 0), (.09, .1), (.05, .2), (.075, .28), (0, .38)], 6, 'gold' if gold else ridge)

def rect(w, d): return [(-w, -d), (w, -d), (w, d), (-w, d)]
def poly(n, r, rot=0): return [(cos(rot + tau * i / n) * r, sin(rot + tau * i / n) * r) for i in range(n)]

def bracket(k, x, y, z, rot, s=1.):
    """Đấu củng: ba tầng tay đỡ xòe ra."""
    for i in range(3):
        w = (.35 + i * .3) * s; k.box(x, y, z + i * .17 * s, w, .13 * s, .1 * s, 'bracket', rot); k.box(x, y, z + i * .17 * s, .13 * s, w * 1.15, .1 * s, 'bracket2', rot)
def rail(k, a, b, z, posts=None):
    """Lan can đá trắng giữa hai điểm."""
    a, b = Vector(a), Vector(b); l = (b - a).length; n = posts or max(1, round(l / 1.5)); r = math.atan2(b.y - a.y, b.x - a.x); z1 = z[1] if isinstance(z, tuple) else z; z0 = z[0] if isinstance(z, tuple) else z
    for i in range(n + 1):
        p = a.lerp(b, i / n); h = z0 + (z1 - z0) * i / n
        k.box(p.x, p.y, h - .1, .2, .2, 1.12, 'marble', r); k.lathe(p.x, p.y, h + 1.02, [(.13, 0), (.13, .05), (.07, .09), (.13, .2), (.11, .32), (0, .42)], 8, 'marble')
        if i < n:
            q = a.lerp(b, (i + 1) / n); h2 = z0 + (z1 - z0) * (i + 1) / n
            for t, th in ((.84, .055), (.50, .04)): k.tube([(p.x, p.y, h + t), (q.x, q.y, h2 + t)], th, 'marble', 6)
            m = (p + q) / 2; k.box(m.x, m.y, (h + h2) / 2 + .02, l / n - .2, .07, .42, 'marble2', r); k.lathe(m.x, m.y, (h + h2) / 2 + .5, [(.05, 0), (.09, .1), (.09, .18), (.05, .28)], 6, 'marble')
def stairs(k, x, y0, y1, z0, z1, w, sides=True):
    n = max(1, round(abs(z1 - z0) / .17)); d = (y1 - y0) / n
    for i in range(n): k.box(x, y0 + d * (i + .5), min(z0, z1) - .3, w, abs(d) + .02, z0 + (z1 - z0) * (i + 1) / n - min(z0, z1) + .3, 'marble', 0, 1, 4)
    if sides:
        for s in (-1, 1): rail(k, (x + s * (w / 2 + .15), y0), (x + s * (w / 2 + .15), y1), (z0, z1))
def column(k, x, y, z, h, r, mat='red'):
    k.lathe(x, y, z, [(r * 1.7, 0), (r * 1.75, .12), (r * 1.35, .26), (r * 1.15, .3)], 14, 'marble'); k.lathe(x, y, z + .28, [(r, 0), (r * 1.02, h * .4), (r * .9, h - .28)], 14, mat); k.lathe(x, y, z + h * .93, [(r * 1.06, 0), (r * 1.08, .16)], 14, 'gold')
def wall(k, x0, x1, y, z, h, rot=0, door=False):
    """Một gian: khung gỗ, cửa chấn song sáng đèn phía sau."""
    c, s = cos(rot), sin(rot); T = lambda x, q: (x * c - q * s, x * s + q * c)
    w = x1 - x0; m = (x0 + x1) / 2; lo = 0 if door else .75
    if not door: k.box(*T(m, y), z, w, .16, lo, 'wall', rot)
    k.box(*T(m, y), z + h - .55, w, .18, .55, 'frieze', rot); k.box(*T(m, y + .1), z + lo, w - .1, .04, h - .55 - lo, 'paper', rot)
    n = 4 if w > 2 else 2
    for i in range(n + 1): k.box(*T(x0 + w * i / n, y), z + lo, .11, .13, h - .55 - lo, 'lattice', rot)
    for i in range(n):
        a = x0 + w * i / n; b = w / n
        for j in range(1, 4): k.box(*T(a + b * j / 4, y - .02), z + lo + .5, .03, .05, h - 1.15 - lo, 'lattice', rot)
        for j in range(0, 8): k.box(*T(a + b / 2, y - .02), z + lo + .5 + (h - 1.15 - lo) * j / 7, b, .05, .03, 'lattice', rot)
        if door: k.box(*T(a + b / 2, y - .02), z, b - .1, .07, .5, 'lattice', rot)

def hall():
    k = Kit()
    for i, (w, d, z, h) in enumerate(((34, 24, 0, 1.3), (30, 20, 1.3, 1.3))):
        k.box(0, 0, z - (1.5 if i == 0 else 0), w, d, h + (1.5 if i == 0 else 0), 'marble', 0, 1, 14); k.box(0, 0, z + h - .16, w + .4, d + .4, .16, 'marble', 0, 1, 14); k.box(0, 0, z, w + .3, d + .3, .2, 'marble', 0, 1, 14)
        x, y, q = w / 2 - .1, d / 2 - .1, z + h
        for a, b in (((-x, -y), (-4.6, -y)), ((4.6, -y), (x, -y)), ((x, -y), (x, y)), ((x, y), (-x, y)), ((-x, y), (-x, -y))): rail(k, a, b, q)
        stairs(k, 0, -d / 2 - 2.6, -d / 2, z, z + h, 8.6)
    z = 2.6; xs = [-12, -8.6, -5.2, -1.9, 1.9, 5.2, 8.6, 12]; ys = [-7.4, -4.4, 0, 4.4, 7.4]; H = 5.4
    for x in xs:
        for y in ys:
            if abs(x) == 12 or abs(y) == 7.4: column(k, x, y, z, H, .3)
    for i in range(7):
        if 0 < i < 6: wall(k, xs[i], xs[i + 1], -4.4, z, H - .4, 0, i in (2, 3, 4)); wall(k, -xs[i + 1], -xs[i], -4.4, z, H - .4, pi)
    for s in (-1, 1):
        for a, b in ((-4.4, 0), (0, 4.4)): wall(k, a, b, -8.6, z, H - .4, s * pi / 2)
    k.box(0, 0, z - .02, 24.6, 15.4, .06, 'floor', 0, 1, 10)
    for y in (-7.4, 7.4): k.box(0, y, z + H - .5, 24.4, .3, .5, 'beam', 0, 1, 14)
    for x in (-12, 12): k.box(x, 0, z + H - .5, .3, 15, .5, 'beam', 0, 1, 2)
    for i in range(17): x = -12 + 24 * i / 16; bracket(k, x, -7.5, z + H, 0); bracket(k, x, 7.5, z + H, 0)
    for i in range(1, 10): y = -7.4 + 14.8 * i / 10; bracket(k, -12.1, y, z + H, pi / 2); bracket(k, 12.1, y, z + H, pi / 2)
    k.roof(z + H + .55, rect(15.2, 10.6), 2.5, rect(9.8, 5.6), 1.35, side=22)
    z2 = z + H + 2.7; k.box(0, 0, z2 - .3, 18.8, 10.4, .8, 'beam', 0, 1, 10)
    for x in (-9, -6, -3, 0, 3, 6, 9):
        for y in (-5, 5): k.lathe(x, y, z2 + .3, [(.22, 0), (.2, 2.3)], 12, 'red')
    for i in range(6): wall(k, -9 + 3 * i, -6 + 3 * i, -4.9, z2 + .4, 2.2, 0); wall(k, -9 + 3 * i, -6 + 3 * i, -4.9, z2 + .4, 2.2, pi)
    for s in (-1, 1): wall(k, -4.9, 4.9, -8.9, z2 + .4, 2.2, s * pi / 2)
    rail(k, (-9.7, -5.8), (9.7, -5.8), z2 + .4)
    for i in range(13): x = -9 + 18 * i / 12; bracket(k, x, -5.1, z2 + 2.55, 0, .9); bracket(k, x, 5.1, z2 + 2.55, 0, .9)
    for i in range(1, 7): y = -5 + 10 * i / 7; bracket(k, -9.1, y, z2 + 2.55, pi / 2, .9); bracket(k, 9.1, y, z2 + 2.55, pi / 2, .9)
    zr = z2 + 3.05; k.roof(zr, rect(12.4, 8.2), 4.4, [(-7, -.01), (7, -.01), (7, .01), (-7, .01)], 1.7, side=22)
    k.box(0, 0, zr + 4.3, 14.6, .42, .62, 'ridge', 0, 1, 10); k.box(0, 0, zr + 4.9, 14.6, .56, .12, 'gold', 0, 1, 10)
    for s in (-1, 1): k.tube([(s * 6.9, 0, zr + 4.5), (s * 7.5, 0, zr + 5.0), (s * 7.6, 0, zr + 5.7), (s * 7.1, 0, zr + 6.3), (s * 6.6, 0, zr + 6.1)], .27, 'gold', 8, .3)
    k.lathe(0, 0, zr + 5, [(.5, 0), (.55, .2), (.25, .4), (.42, .75), (.42, 1.), (.12, 1.35), (.2, 1.6), (0, 2.3)], 14, 'gold')
    k.box(0, -5.55, z2 + 1.3, 3.8, .14, 1.35, 'plaque'); k.box(0, -5.6, z2 + 1.22, 4.1, .1, .12, 'gold'); k.box(0, -5.6, z2 + 2.6, 4.1, .1, .12, 'gold')
    return k

def pagoda():
    k = Kit(); R = 5.2; z = 0; rot = pi / 8
    k.lathe(0, 0, -2, [(R + 2.2, 0), (R + 2.2, 3.1), (R + 2.4, 3.1), (R + 2.4, 3.3)], 8, 'marble', rot); P = poly(8, R + 2.1, rot); z = 1.3
    for i in range(8):
        if i != 5: rail(k, P[i], P[(i + 1) % 8], z)
    stairs(k, 0, -R - 4.6, -R - 1.9, 0, z, 3.2)
    for t in range(7):
        r = R * (1 - t * .092); h = 3.6 - t * .2; C = poly(8, r, rot)
        k.lathe(0, 0, z, [(r * .82, 0), (r * .82, h)], 8, 'wall', rot)
        for i in range(8):
            x, y = C[i]; k.lathe(x, y, z, [(.2, 0), (.17, h)], 10, 'red'); a = rot + tau * (i + .5) / 8; ap = r * .82 * cos(pi / 8); w = r * .82 * sin(pi / 8) * 1.1
            wall(k, -w / 1.25, w / 1.25, -ap - .06, z + .05, h - .35, a + pi / 2, t == 0 or i % 2 == 0)
            nx, ny = C[(i + 1) % 8]; L = math.hypot(nx - x, ny - y); k.box((x + nx) / 2, (y + ny) / 2, z + h - .3, L, .2, .3, 'beam', math.atan2(ny - y, nx - x))
            for q in (0, .33, .66): bracket(k, x + (nx - x) * q, y + (ny - y) * q, z + h, a + pi / 2, .62)
        top = R * (1 - (t + 1) * .092) * .95 if t < 6 else .3
        k.roof(z + h + .35, poly(8, r + 1.75, rot), 1.15 if t < 6 else 3.2, poly(8, top, rot), .75, rows=7, side=6, rr=.085)
        z += h + 1.35
        if t < 6:
            q = R * (1 - (t + 1) * .092) + .5; k.lathe(0, 0, z - .15, [(q, 0), (q + .1, .15)], 8, 'beam', rot); Q = poly(8, q - .05, rot)
            for i in range(8):
                a, b = Q[i], Q[(i + 1) % 8]
                for h2 in (.38, .72): k.tube([(a[0], a[1], z + h2), (b[0], b[1], z + h2)], .045, 'red', 5)
    k.lathe(0, 0, z + 1.9, [(.5, 0), (.7, .3), (.3, .6), (.55, 1), (.18, 1.4), (.5, 1.6), (.16, 1.9), (.42, 2.1), (.13, 2.4), (.33, 2.6), (.1, 2.9), (.24, 3.2), (0, 4.6)], 14, 'gold')
    return k

def gate():
    k = Kit(); X = (-6.4, -2.9, 2.9, 6.4); H = (6.2, 8.6, 8.6, 6.2)
    for x, h in zip(X, H):
        k.box(x, 0, -.6, 1.3, 2.7, 1.5, 'marble', 0, .88, 2); k.lathe(x, 0, .8, [(.42, 0), (.40, h - .8)], 16, 'red')
        for s in (-1, 1): k.lathe(x, s * .85, .9, [(.34, 0), (.4, .25), (.3, .5), (.36, .85), (.2, 1.25), (0, 1.45)], 12, 'marble')
    def beam(x0, x1, z): k.box((x0 + x1) / 2, 0, z, x1 - x0, .42, .6, 'beam', 0, 1, 8); k.box((x0 + x1) / 2, 0, z - .1, x1 - x0, .5, .1, 'gold', 0, 1, 8); k.box((x0 + x1) / 2, 0, z + .6, x1 - x0, .5, .08, 'gold', 0, 1, 8)
    beam(-2.9, 2.9, 5.6); beam(-2.9, 2.9, 7.9); beam(-6.9, -2.9, 4.3); beam(2.9, 6.9, 4.3); beam(-6.9, -2.9, 5.7); beam(2.9, 6.9, 5.7)
    k.box(0, 0, 6.3, 3.9, .22, 1.5, 'plaque')
    for s in (-1, 1):
        k.box(s * 2.45, 0, 6.28, .8, .16, 1.6, 'frieze'); k.box(s * 4.9, 0, 4.98, 3.4, .16, .72, 'frieze')
        for i in range(6): bracket(k, s * (3.1 + i * .72), 0, 6.38, 0, .85)
    for i in range(9): bracket(k, -3 + i * .75, 0, 8.58, 0, .95)
    def cap(cx, z, w, d, h, rw):
        q = Kit(); q.roof(z, rect(w, d), h, [(-rw, -.01), (rw, -.01), (rw, .01), (-rw, .01)], .85, rows=8, side=12, rr=.1); q.box(0, 0, z + h - .05, rw * 2 + .5, .3, .42, 'ridge', 0, 1, 6)
        for s in (-1, 1): q.tube([(s * rw, 0, z + h + .1), (s * (rw + .45), 0, z + h + .4), (s * (rw + .4), 0, z + h + .95), (s * (rw + .05), 0, z + h + 1.1)], .16, 'gold', 7, .35)
        o = len(k.v); k.v += [(x + cx, y, zz) for x, y, zz in q.v]; k.f += [tuple(i + o for i in f) for f in q.f]; k.uv += q.uv; k.c += q.c; k.n += q.n; k.m += [k.mat(q.mats[i]) for i in q.m]
    cap(0, 9.2, 4.6, 1.9, 1.7, 3.1); cap(-5.1, 7.0, 3., 1.6, 1.3, 1.7); cap(5.1, 7.0, 3., 1.6, 1.3, 1.7)
    k.lathe(0, 0, 11.2, [(.25, 0), (.3, .15), (.14, .3), (.26, .55), (0, 1.1)], 12, 'gold')
    return k

def pavilion():
    k = Kit(); rot = pi / 6; k.lathe(0, 0, -1.5, [(4.1, 0), (4.1, 2.1), (4.25, 2.1), (4.25, 2.25)], 6, 'marble', rot); z = .75; C = poly(6, 3.1, rot); P = poly(6, 3.95, rot)
    for i, (x, y) in enumerate(C):
        column(k, x, y, z, 3.9, .19); nx, ny = C[(i + 1) % 6]; a = math.atan2(ny - y, nx - x); L = math.hypot(nx - x, ny - y); m = ((x + nx) / 2, (y + ny) / 2)
        k.box(*m, z + 3.4, L, .2, .45, 'beam', a, 1, 4); k.box(*m, z + 2.95, L, .08, .4, 'frieze', a)
        if i != 3: k.box(*m, z + .48, L - .3, .5, .09, 'red', a); rail(k, P[i], P[(i + 1) % 6], z, 2)
        for q in (0, .25, .5, .75): bracket(k, x + (nx - x) * q, y + (ny - y) * q, z + 3.85, a, .6)
    stairs(k, 0, -5.4, -3.5, 0, z, 2.4, False)
    k.roof(z + 4.3, poly(6, 4.9, rot), 1.5, poly(6, 2.2, rot), .95, rows=8, side=9, rr=.09); k.lathe(0, 0, z + 5.6, [(2.1, 0), (2.0, .7)], 6, 'red', rot)
    k.roof(z + 6.3, poly(6, 3.3, rot), 2.5, poly(6, .22, rot), .8, rows=9, side=8, rr=.085); k.lathe(0, 0, z + 8.7, [(.35, 0), (.45, .25), (.18, .45), (.36, .8), (.1, 1.15), (0, 1.8)], 12, 'gold')
    return k

def bridge():
    """Cầu vòm dài 16 m dọc trục Y, đỉnh cao 2,6 m."""
    k = Kit(); L, W, H, n = 16, 4.2, 2.6, 28; z = lambda y: H * cos(y / L * pi) ** .9 if abs(y) < L / 2 else 0
    vs, fs = [], []
    for i in range(n + 1):
        y = -L / 2 + L * i / n; t = z(y); r2 = 5.4 ** 2 - y * y; b = min(t - .55, (math.sqrt(r2) - 4.0) if r2 > 0 else -9); b = max(b, -2.2)
        vs += [(-W / 2, y, t), (W / 2, y, t), (W / 2, y, b), (-W / 2, y, b)]
    for i in range(n):
        a, b = i * 4, i * 4 + 4
        for j in range(4): q = (j + 1) % 4; fs.append((a + j, b + j, b + q, a + q))
    fs += [(0, 1, 2, 3), (n * 4 + 3, n * 4 + 2, n * 4 + 1, n * 4)]; k.add(vs, fs, 'marble')
    for s in (-1, 1):
        for i in range(10): y0 = -L / 2 + L * i / 10; y1 = y0 + L / 10; rail(k, (s * (W / 2 - .12), y0), (s * (W / 2 - .12), y1), (z(y0), z(y1)), 1)
    return k

def fbm(p, o=5): return noise.fractal(Vector(p), 1., 2.1, o)
def peak(seed, spires, seg=52, rows=42):
    """Cụm trụ đá kiểu Trương Gia Giới: khe nứt dọc, bậc ngang, đỉnh tù. Đơn vị: chiều cao trụ chính là 1."""
    k = Kit(); rnd = random.Random(seed)
    for n, (sx, sy, h, r) in enumerate(spires):
        o = Vector((seed * 7.3 + n * 3.1, n * 5.7, seed)); vs, fs = [], []; lx, ly = rnd.uniform(-.06, .06), rnd.uniform(-.06, .06)
        for j in range(rows + 1):
            t = j / rows; z = h * t
            for i in range(seg):
                a = tau * i / seg; c, s = cos(a), sin(a)
                big = fbm((c * .9 + o.x, s * .9 + o.y, z * 1.3 + o.z), 4); crack = abs(fbm((c * 3.2 + o.x, s * 3.2 + o.y, z * .55 + o.z), 4)); col = abs(noise.noise(Vector((c * 7 + o.x, s * 7, z * .5))))
                st = (t + big * .10) * 9; led = (math.floor(st) + min(1, (st % 1) * 3.2)) / 9
                prof = 1.55 - 1.0 * max(0, led) ** .62; cap = math.sqrt(max(0, 1 - max(0, (t - .90) / .10) ** 2.2))
                R = r * max(.03, prof * (.80 + big * .50 - (.30 - min(.30, crack * 1.1)) * .95 + col * .16)) * cap
                vs.append((sx + lx * t * h + c * R, sy + ly * t * h + s * R, z + fbm((c * 2 + o.x, s * 2, o.z), 3) * .05 * h * t))
        for j in range(rows):
            for i in range(seg): q = (i + 1) % seg; fs.append((j * seg + i, j * seg + q, j * seg + seg + q, j * seg + seg + i))
        k.add(vs, fs, 'cliff')
    return k

def railseg():
    k = Kit(); rail(k, (-.75, 0), (.75, 0), 0, 1); return k

def house():
    k = Kit(); k.box(0, 0, -1.2, 9.4, 7.4, 1.8, 'brick', 0, 1, 5); z = .6; X = (-4, -1.35, 1.35, 4); H = 3.1
    for x in X:
        for y in (-3, 3): k.box(x, y, z, .26, .26, H, 'timber')
    for i in range(3): wall(k, X[i], X[i + 1], -2.95, z, H, 0, i == 1); wall(k, -X[i + 1], -X[i], -2.95, z, H, pi)
    for s in (-1, 1): k.box(s * 3.95, 0, z, .18, 5.9, H, 'wall', 0, 1, 1); k.box(s * 4.02, 0, z + 1.5, .12, 6, .16, 'timber'); k.box(s * 4.02, 0, z, .12, .2, H, 'timber')
    k.box(0, 0, z + H - .1, 8.6, 6.4, .3, 'timber', 0, 1, 4); k.roof(z + H + .15, rect(5.6, 4.5), 2.5, [(-3.4, -.01), (3.4, -.01), (3.4, .01), (-3.4, .01)], .7, rows=7, side=9, rr=.1, gold=False); k.box(0, 0, z + H + 2.55, 7.2, .3, .36, 'ridge', 0, 1, 4)
    stairs(k, 0, -4.7, -3.7, 0, z, 2, False)
    for s in (-1, 1): k.lathe(s * 1.9, -4.3, z + 2.2, [(.06, 0), (.24, .1), (.28, .3), (.22, .5), (.06, .6)], 10, 'paper'); k.tube([(s * 1.9, -4.3, z + 2.8), (s * 1.9, -4.2, z + 3.2)], .02, 'timber', 4)
    return k
def tower():
    k = Kit()
    for x in (-1.5, 1.5):
        for y in (-1.5, 1.5): k.tube([(x * 1.35, y * 1.35, -.6), (x, y, 5.2), (x, y, 8.1)], .15, 'timber', 7)
    for h, r in ((1.6, 1.88), (3.6, 1.72)):
        for i in range(4): a, b = [(c * r, d * r) for c, d in ((-1, -1), (1, -1), (1, 1), (-1, 1), (-1, -1))[i:i + 2]]; k.tube([(*a, h), (*b, h)], .08, 'timber2', 5); k.tube([(*a, h), (b[0] * .93, b[1] * .93, h + 1.9)], .06, 'timber2', 5)
    k.box(0, 0, 5.1, 4.4, 4.4, .2, 'timber2', 0, 1, 5)
    for i in range(4):
        a, b = [(c * 2.1, d * 2.1) for c, d in ((-1, -1), (1, -1), (1, 1), (-1, 1), (-1, -1))[i:i + 2]]
        for q in range(9): x, y = a[0] + (b[0] - a[0]) * q / 8, a[1] + (b[1] - a[1]) * q / 8; k.box(x, y, 5.3, .3, .3 if q in (0, 8) else .1, .95 + (q % 2) * .12, 'timber')
    k.roof(8, rect(2.9, 2.9), 1.9, rect(.12, .12), .35, 'straw', rows=5, side=5, ridge='timber', rr=.09, gold=False)
    for i in range(14): k.box(2.25, -1.1, .1 + i * .37, .06, .75, .06, 'timber2')
    for y in (-1.45, -.75): k.tube([(2.45, y, -.4), (2.2, y, 6)], .06, 'timber', 5)
    k.tube([(0, 0, 9.7), (0, 0, 12)], .05, 'timber', 5); fl = [(x * .3, .12 * sin(x * 1.1), 11.9 - (y * .5) - x * .03) for x in range(6) for y in range(3)]; k.add(fl, [(x * 3 + y, x * 3 + y + 1, x * 3 + y + 4, x * 3 + y + 3) for x in range(5) for y in range(2)], 'cloth')
    return k
def rampart():
    """Một đoạn tường thành dài 6 m."""
    k = Kit(); k.box(0, 0, -3, 6, 2.6, 7.6, 'brick', 0, .96, 6); k.box(0, 0, 4.5, 6, 2.9, .3, 'marble2', 0, 1, 6)
    for i in range(4):
        for y in (-1.25, 1.25): k.box(-2.25 + i * 1.5, y, 4.8, .85, .36, .95, 'brick')
    for x in range(8):
        for z in range(9): k.box(-2.63 + x * .75 + (z % 2) * .2 - .1, -1.3 + z * .012, .1 + z * .48, .66, .09, .4, 'brick' if (x * 3 + z) % 5 else 'marble2')
    return k
def fort():
    """Cổng thành: khối đá có vòm và lầu gác."""
    k = Kit(); w, d, h, r, a0 = 6.5, 2.6, 6.8, 2.6, 3.
    for s in (-1, 1): k.box(s * (w + r) / 2, 0, -2, w - r, d * 2, h + 2, 'brick', 0, 1, 4)
    n = 14; vs = []; fs = []
    for y in (-d, d):
        for i in range(n + 1): a = pi * i / n; vs += [(-cos(a) * r, y, a0 + sin(a) * r), (-cos(a) * r, y, h)]
    m = (n + 1) * 2
    for i in range(n): a = i * 2; fs += [(a, a + 2, a + 3, a + 1), (m + a, m + a + 1, m + a + 3, m + a + 2), (a, m + a, m + a + 2, a + 2)]
    k.add(vs, fs, 'brick')
    for i in range(13): a = pi * i / 12; k.box(-cos(a) * (r + .25), -d - .04, a0 + sin(a) * (r + .25) - .25, .5, .16, .5, 'marble2')
    k.box(0, 0, h, w * 2 + .5, d * 2 + .5, .35, 'marble', 0, 1, 10)
    for i in range(12):
        for y in (-d, d): k.box(-w + .3 + i * (w * 2 - .6) / 11, y, h + .35, .75, .34, .85, 'brick')
    z = h + .35
    for x in (-4.2, -1.4, 1.4, 4.2):
        for y in (-1.5, 1.5): column(k, x, y, z, 3, .17)
    for i in range(3): x = -4.2 + i * 2.8; wall(k, x, x + 2.8, -1.2, z, 2.9, 0, i == 1); wall(k, x, x + 2.8, -1.2, z, 2.9, pi)
    for i in range(9): bracket(k, -4.2 + i * 1.05, -1.6, z + 3, 0, .7); bracket(k, -4.2 + i * 1.05, 1.6, z + 3, 0, .7)
    k.roof(z + 3.4, rect(6, 3.2), 2.4, [(-3.6, -.01), (3.6, -.01), (3.6, .01), (-3.6, .01)], 1.05, rows=8, side=14, rr=.11); k.box(0, 0, z + 5.75, 7.6, .34, .46, 'ridge', 0, 1, 6); k.box(0, -1.75, z + 2.1, 2.6, .12, .9, 'plaque')
    return k
def boat():
    k = Kit(); n = 16; vs, fs = [], []; L = 3.4
    def ring(q, f): t = -1 + 2 * q / n; w = .95 * (1 - abs(t) ** 2.6) ** .6 + .05; up = .75 * abs(t) ** 2.4; return [(x * w * f, t * L * (1 if f == 1 else .97), up + z * (1 if f == 1 else .8)) for x, z in ((-1, .55), (-.86, .1), (-.4, -.18), (.4, -.18), (.86, .1), (1, .55))]
    for f in (1, .9):
        o = len(vs)
        for q in range(n + 1): vs += ring(q, f)
        for q in range(n):
            for j in range(5): a = o + q * 6 + j; fs.append((a, a + 6, a + 7, a + 1) if f == 1 else (a, a + 1, a + 7, a + 6))
    k.add(vs, fs, 'timber')
    for s in (-1, 1): k.tube([(s * abs(ring(q, 1)[0][0]), ring(q, 1)[0][1], ring(q, 1)[0][2]) for q in range(n + 1)], .06, 'timber2', 5)
    for y in (-1.9, 1.7): k.box(0, y, .38, 1.5, .4, .07, 'timber2')
    m = 9; vs, fs = [], []
    for y in (-1.3, 0, 1.2):
        for i in range(m + 1): a = pi * i / m; vs.append((-cos(a) * .92, y, .5 + sin(a) * 1.05))
    for r in range(2):
        for i in range(m): a = r * (m + 1) + i; fs.append((a, a + 1, a + m + 2, a + m + 1))
    k.add(vs, fs, 'straw'); k.tube([(0, 3.1, 1), (0, 3.2, 2.5)], .035, 'timber', 5); k.lathe(0, 3.2, 1.85, [(.05, 0), (.17, .08), (.2, .24), (.16, .4), (.05, .48)], 9, 'paper')
    return k
def tent():
    k = Kit(); n = 10
    for i in range(n):
        a, b = tau * i / n, tau * (i + 1) / n; m = 'cloth' if i % 2 else 'cloth2'
        if i == 7: continue
        P = lambda r, z, q: (cos(q) * r, sin(q) * r, z); k.add([P(2.5, 0, a), P(2.5, 0, b), P(2.3, 1.5, b), P(2.3, 1.5, a), P(2.75, 1.42, a), P(2.75, 1.42, b), P(.16, 3.6, b), P(.16, 3.6, a), P(1.2, 2.3, a), P(1.2, 2.3, b)], [(0, 1, 2, 3), (4, 5, 9, 8), (8, 9, 6, 7)], m)
        k.tube([P(2.7, 1.44, a), P(3.7, -.1, a)], .02, 'rope', 4)
    k.tube([(0, 0, 0), (0, 0, 4.4)], .07, 'timber', 6); k.box(.42, 0, 3.9, .8, .03, .45, 'cloth')
    return k
def blob(seed, r, sx, sy, sz, amp=.42, seg=22, rows=15, flat=0.):
    """Tảng đá: cầu méo theo nhiễu, có mặt cắt phẳng."""
    k = Kit(); vs, fs = [], []; o = Vector((seed * 3.7, seed * 1.9, 0)); rnd = random.Random(seed); cuts = [(Vector((rnd.uniform(-1, 1), rnd.uniform(-1, 1), rnd.uniform(-.3, 1))).normalized(), rnd.uniform(.55, .85)) for _ in range(7)]
    for j in range(rows + 1):
        t = pi * j / rows
        for i in range(seg):
            a = tau * i / seg; d = Vector((sin(t) * cos(a), sin(t) * sin(a), cos(t))); q = 1 + (fbm(d * 1.1 + o, 4)) * amp - abs(fbm(d * 2.6 + o, 4)) * amp * .6
            for n, c in cuts:
                x = d.dot(n) * q
                if x > c: q *= .18 + .82 * c / x
            vs.append((d.x * q * r * sx, d.y * q * r * sy, d.z * q * r * sz))
    for j in range(rows):
        for i in range(seg): q = (i + 1) % seg; fs.append((j * seg + i, j * seg + seg + i, j * seg + seg + q, j * seg + q))
    k.add(vs, fs, 'cliff'); return k
def merge(*parts):
    k = Kit()
    for q, (x, y, z, s) in parts:
        o = len(k.v); k.v += [(a * s + x, b * s + y, c * s + z) for a, b, c in q.v]; k.f += [tuple(i + o for i in f) for f in q.f]; k.uv += q.uv; k.c += q.c; k.n += q.n; k.m += [k.mat(q.mats[i]) for i in q.m]
    return k
def isle():
    """Đảo nổi bán kính 1: mặt cỏ phẳng, đáy là chùm đá nhọn."""
    k = Kit(); seg, rows = 40, 20; vs, fs = [], []
    for j in range(rows + 1):
        t = j / rows
        for i in range(seg):
            a = tau * i / seg; c, s = cos(a), sin(a); edge = 1 + fbm((c * 1.3, s * 1.3, 2), 3) * .22; f = abs(fbm((c * 2.6, s * 2.6, t * 1.2), 4)); r = edge * (1 - t ** 1.25) * (1 - f * .5 * t ** .4) + .015; vs.append((c * r, s * r, -1.75 * t ** .85 * (1 + fbm((c * 1.7, s * 1.7, 5), 3) * .35)))
    for j in range(rows):
        for i in range(seg): q = (i + 1) % seg; fs.append((j * seg + i, j * seg + seg + i, j * seg + seg + q, j * seg + q))
    k.add(vs, fs, 'cliff'); vs, fs = [], []
    for j in range(7):
        t = j / 6
        for i in range(seg): a = tau * i / seg; c, s = cos(a), sin(a); r = (1 + fbm((c * 1.3, s * 1.3, 2), 3) * .22) * t * 1.02; vs.append((c * r, s * r, .05 * (1 - t ** 3) - (.03 if j == 6 else 0)))
    for j in range(6):
        for i in range(seg): q = (i + 1) % seg; fs.append((j * seg + i, j * seg + seg + i, j * seg + seg + q, j * seg + q))
    k.add(vs, fs, 'turf'); return k

# ── Cây: thân là ống, tán là các tấm lá có pháp tuyến tỏa ra từ tâm tán nên nhìn mềm và tròn ──
def card(k, rnd, p, size, mat, center, lo, hi, tilt=1., aspect=1., droop=None):
    if droop is None: n = Vector((rnd.gauss(0, 1), rnd.gauss(0, 1), rnd.gauss(0, 1) * tilt)).normalized(); u = n.cross(Vector((0, 0, 1))); u = u.normalized() if u.length > .05 else Vector((1, 0, 0)); v = n.cross(u); a = rnd.uniform(0, tau); u, v = u * cos(a) + v * sin(a), v * cos(a) - u * sin(a)
    else: v = -droop.normalized(); u = v.cross(Vector((rnd.gauss(0, 1), rnd.gauss(0, 1), .2))).normalized()
    s = size * rnd.uniform(.8, 1.25); out = (p - center); out = (out.normalized() + Vector((0, 0, .55))).normalized(); h = max(0, min(1, (p.z - lo) / max(.01, hi - lo))); sh = .42 + .58 * h ** .8 * rnd.uniform(.82, 1.12)
    q = [p + (u * a * aspect + v * b) * s for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))]; k.add(q, [(0, 1, 2, 3)], mat, [(0, 0), (1, 0), (1, 1), (0, 1)], [sh * (.8 if i < 2 else 1) for i in range(4)], [((x - center).normalized() * .5 + out).normalized() for x in q])
def limb(k, rnd, p, d, l, r, depth, tips, mat, bend=.5, up=.25):
    pts = [p]; n = 5
    for i in range(n): d = (d + Vector((rnd.gauss(0, 1), rnd.gauss(0, 1), rnd.gauss(0, .5) + up)) * bend * .35).normalized(); pts.append(pts[-1] + d * l / n)
    k.tube(pts, r, mat, 7 if depth > 1 else 5, .55)
    if depth <= 1: tips += [pts[-1], pts[3]]
    if depth > 0:
        m = rnd.choice((2, 3)) if depth > 1 else 2; a0 = rnd.uniform(0, tau)
        for i in range(m + (1 if depth > 1 else 0)):
            a = a0 + tau * i / (m + 1) + rnd.uniform(-.4, .4); s = Vector((cos(a), sin(a), 0)); e = (d * .55 + s * .85 + Vector((0, 0, rnd.uniform(-.05, .3)))).normalized(); limb(k, rnd, pts[rnd.choice((3, 4, 5)) if i else 5], e, l * rnd.uniform(.6, .8), r * .55, depth - 1, tips, mat, bend, up)
def broad(seed, h, spread, puff, count, depth=2):
    """Cây tán tròn (đào, phong, ngân hạnh): cao h mét."""
    rnd = random.Random(seed); k = Kit(); tips = []; limb(k, rnd, Vector((0, 0, -.4)), Vector((rnd.uniform(-.25, .25), rnd.uniform(-.25, .25), 1)), h * .5, h * .036, depth, tips, 'bark', .75)
    for i in range(5): a = tau * i / 5 + rnd.random(); k.tube([(0, 0, .3), (cos(a) * h * .05, sin(a) * h * .05, .08), (cos(a) * h * .12, sin(a) * h * .12, -.3)], h * .018, 'bark', 5, .4)
    c = sum(tips, Vector()) / len(tips); lo = min(t.z for t in tips) - puff; hi = max(t.z for t in tips) + puff
    for i in range(count):
        t = tips[i % len(tips)]; o = Vector((rnd.gauss(0, 1), rnd.gauss(0, 1), rnd.gauss(0, 1))).normalized() * puff * rnd.uniform(.35, 1.); o.z *= .62; o.x *= spread; o.y *= spread; card(k, rnd, t + o, puff * .52, 'leaf', c - Vector((0, 0, h * .12)), lo, hi, .8)
    return k
def pine(seed, h):
    """Tùng cổ: thân uốn, tán từng tầng phẳng như mây."""
    rnd = random.Random(seed); k = Kit(); p = Vector((0, 0, -.4)); pts = [p]; lean = Vector((rnd.uniform(-.3, .3), rnd.uniform(-.3, .3), 0))
    for i in range(9): p = p + Vector((sin(i * 1.25 + seed) * .07 * h + lean.x * h * .06, cos(i * 1.05 + seed) * .05 * h + lean.y * h * .06, h / 9)); pts.append(p)
    k.tube(pts, h * .038, 'bark2', 8, .35)
    for q in range(8):
        t = .36 + q * .085; i = t * 9; a = q * 2.4 + seed; b = pts[int(i)].lerp(pts[min(9, int(i) + 1)], i % 1); l = h * (.36 - q * .026); d = Vector((cos(a), sin(a), .12)); e = b + d * l; m = b + d * l * .5 + Vector((0, 0, h * .03)); k.tube([b, m, e], h * .013, 'bark2', 5, .5)
        for c, r in ((e, l * .62), (m, l * .46)):
            for _ in range(15): x = rnd.uniform(0, tau); w = r * math.sqrt(rnd.random()); card(k, rnd, c + Vector((cos(x) * w, sin(x) * w, r * .16 * (1 - (w / r) ** 2) + rnd.uniform(-.05, .05) * h * .3)), r * .46, 'needle', c - Vector((0, 0, r * .8)), c.z - r * .2, c.z + r * .2, 5.)
    c = pts[-1]
    for _ in range(18): x = rnd.uniform(0, tau); w = h * .13 * math.sqrt(rnd.random()); card(k, rnd, c + Vector((cos(x) * w, sin(x) * w, h * .03 - w * .3)), h * .075, 'needle', c - Vector((0, 0, h * .15)), c.z - h * .05, c.z + h * .04, 4.)
    return k
def willow(seed, h):
    rnd = random.Random(seed); k = Kit(); tips = []; limb(k, rnd, Vector((0, 0, -.4)), Vector((.12, 0, 1)), h * .55, h * .042, 2, tips, 'bark', .6, .4); c = sum(tips, Vector()) / len(tips)
    for i in range(150):
        t = tips[i % len(tips)] + Vector((rnd.gauss(0, 1), rnd.gauss(0, 1), rnd.gauss(0, .4))) * h * .07; l = h * rnd.uniform(.16, .3); n = 2
        for j in range(n): card(k, rnd, t - Vector((0, 0, l * (j + .4))), l * .62, 'blade', c, h * .15, h * .85, aspect=.42, droop=Vector((rnd.gauss(0, .1), rnd.gauss(0, .1), -1)))
    return k
def bamboo(seed, h):
    """Bụi trúc năm thân."""
    rnd = random.Random(seed); k = Kit()
    for i in range(5):
        a = tau * i / 5 + rnd.random(); r = .25 + rnd.random() * .75; q = h * rnd.uniform(.78, 1.1); b = Vector((cos(a) * r, sin(a) * r, -.3)); lean = Vector((cos(a), sin(a), 0)) * q * rnd.uniform(.05, .14); P = [b + lean * (t / 12) ** 2.4 + Vector((0, 0, q * t / 12)) for t in range(13)]; k.tube(P, .075, 'culm', 6, .35)
        for t in range(1, 12): k.lathe(P[t].x, P[t].y, P[t].z - .02, [(.075 * (1 - t * .05) + .014, 0), (.075 * (1 - t * .05) + .014, .04)], 6, 'culm')
        for t in range(26): f = rnd.uniform(.42, 1); g = P[0].lerp(P[12], 0) + lean * f ** 2.4 + Vector((0, 0, q * f)); x = rnd.uniform(0, tau); d = Vector((cos(x), sin(x), -.45)); l = q * .085 * (1.25 - f * .5); card(k, rnd, g + d * l * .9, l * 1.05, 'blade', Vector((0, 0, h * .6)), h * .35, h, aspect=.8, droop=d)
    return k
def bush(seed):
    rnd = random.Random(seed); k = Kit(); c = Vector((0, 0, 0))
    for _ in range(26): a = rnd.uniform(0, tau); t = rnd.uniform(0, 1); r = .62 * math.sqrt(1 - t * t * .8); card(k, rnd, Vector((cos(a) * r, sin(a) * r, t * .62)), .36, 'leaf', c - Vector((0, 0, .3)), -.1, .75, .7)
    return k
def fern(seed):
    rnd = random.Random(seed); k = Kit()
    for i in range(11): a = tau * i / 11 + rnd.random() * .4; d = Vector((cos(a), sin(a), -.35 + rnd.random() * .5)); card(k, rnd, Vector((cos(a) * .42, sin(a) * .42, .42)), .44, 'blade', Vector((0, 0, -.2)), -.1, .7, aspect=.55, droop=d)
    return k

KIT = {
    'house': house, 'tower': tower, 'rampart': rampart, 'fort': fort, 'boat': boat, 'tent': tent, 'isle': isle,
    'rock_a': lambda: merge((blob(2, 1, 1, .85, .8), (0, 0, .2, 1)), (blob(5, .6, 1, 1, .7), (.95, .3, 0, 1)), (blob(9, .42, 1, .8, .9), (-.7, -.65, 0, 1))),
    'rock_b': lambda: merge((blob(12, 1, .75, .7, 1.5), (0, 0, .6, 1)), (blob(15, .7, .9, .8, 1.1), (.75, -.35, .1, 1)), (blob(21, .5, 1, 1, .6), (-.8, .4, 0, 1))),
    'tree_a': lambda: broad(4, 7, 1.15, 1.35, 230), 'tree_b': lambda: broad(11, 8.5, 1.3, 1.5, 260), 'tree_c': lambda: broad(23, 5.2, 1.2, 1.05, 170), 'pine_a': lambda: pine(2, 8), 'pine_b': lambda: pine(5, 10), 'willow': lambda: willow(7, 8), 'bamboo_a': lambda: bamboo(3, 9), 'bamboo_b': lambda: bamboo(8, 11.5), 'bush': lambda: bush(3), 'fern': lambda: fern(6),
    'railseg': railseg,
    'hall': hall, 'pagoda': pagoda, 'gate': gate, 'pavilion': pavilion, 'bridge': bridge,
    'peak_a': lambda: peak(3, [(0, 0, 1, .15), (.17, .05, .72, .12), (-.14, .10, .58, .12), (.04, -.17, .44, .13), (-.12, -.11, .30, .12)]),
    'peak_b': lambda: peak(8, [(0, 0, 1, .19), (-.22, .04, .55, .14), (.20, -.10, .38, .13)]),
    'peak_far': lambda: peak(3, [(0, 0, 1, .15), (.17, .05, .72, .12), (-.14, .10, .58, .12)], 22, 18),
    'peak_c': lambda: peak(14, [(0, 0, 1, .11), (.13, .10, .86, .09), (-.12, .03, .68, .09), (.02, -.15, .50, .10), (.22, -.03, .40, .10), (-.2, -.12, .27, .1)]),
}
def bake(name, k, out):
    bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene
    me = bpy.data.meshes.new(name); me.from_pydata(k.v, [], k.f); o = bpy.data.objects.new(name, me); sc.collection.objects.link(o)
    # Mỗi vật liệu một màu khác nhau, nếu không bước nén sẽ gộp chúng làm một
    for i, m in enumerate(k.mats):
        x = bpy.data.materials.new(m); x.use_nodes = True; x.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = ((i + 1) / 40, .5, .5, 1); me.materials.append(x)
    me.polygons.foreach_set('material_index', k.m); uv = me.uv_layers.new(name='UVMap'); flat = [c for f in k.uv for p in f for c in p]; uv.data.foreach_set('uv', flat)
    me.update(); me.shade_smooth(); me.set_sharp_from_angle(angle=.62)
    col = me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT'); me.color_attributes.active_color = col
    n = len(me.vertices); a = [1.] * (n * 4); plant = any(x is not None for x in k.n)
    if not plant:
        sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = 40; sc.world = bpy.data.worlds.new('w'); sc.world.light_settings.distance = .12 if name.startswith('peak') else .5 if name.startswith(('rock', 'isle')) else 2.2
        bpy.context.view_layer.objects.active = o; o.select_set(True); bpy.ops.object.bake(type='AO', target='VERTEX_COLORS'); col.data.foreach_get('color', a)
    lo = min(a[0::4]); av = sum(a[0::4]) / n
    for i in range(n):
        q = max(0, min(1, a[i * 4])); q = 1 if plant else .30 + .70 * q ** .75
        for j in range(3): a[i * 4 + j] = min(1, q * k.c[i][j])
        a[i * 4 + 3] = 1
    col.data.foreach_set('color', a); o.select_set(True)
    if plant:
        base = [v.normal.copy() for v in me.vertices]; me.normals_split_custom_set_from_vertices([k.n[i] if k.n[i] is not None else base[i] for i in range(n)])
    bpy.ops.export_scene.gltf(filepath=os.path.join(out, name + '.glb'), export_format='GLB', use_selection=True, export_yup=True, export_vertex_color='ACTIVE', export_all_vertex_colors=False, export_materials='EXPORT', export_animations=False)
    print(f'KIT {name}: {len(me.polygons)} mặt, {n} đỉnh, AO nhỏ nhất {lo:.2f}, trung bình {av:.2f}, {os.path.getsize(os.path.join(out, name + ".glb")) // 1024} KB')

if __name__ == '__main__':
    args = sys.argv[sys.argv.index('--') + 1:]; out = args[0]; os.makedirs(out, exist_ok=True)
    for n in args[1:] or KIT: bake(n, KIT[n](), out)
