"""Gắn bộ xương của game vào mẫu kẻ địch làm sẵn. Dùng chung phần xuất tệp với build_ready.py.
Chạy: blender -b --factory-startup -P build_foes.py -- <thư mục mẫu> <thư mục ra> [ready_bandit] [ready_archer] [ready_assassin] [ready_palm]
Trục Blender: nhìn về -Y, tay phải ở -X, Z hướng lên. Khớp ghi cho bên trái (+X), bên phải soi gương trừ khi có mục riêng."""
import bpy, bmesh, sys, os, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from build_ready import V, J, JOINTS, smooth, load, texel, verts, edges, weld, flood, finish

SPEC = {
    # arm: ranh giới giữa thân và tay theo độ cao (z, x). hem: trên mốc này là tà áo hoặc ống quần rộng, dưới là chân.
    'ready_bandit': dict(tall=1.76, crown=.83, sh=(.185, .03, .52), el=(.325, .03, .22), ha=(.392, -.045, .03), tip=(.412, -.07, -.10), th=(.10, .0, .02), kn=(.150, .015, -.46), ft=(.168, .055, -.87),
        hips=(0, -.02, .08), spine=(0, -.02, .20), chest=(0, -.01, .38), head=(0, .02, .645), headC=(0, -.02, .74), arm=[(.46, .20), (.3, .203), (.2, .215), (.1, .245), (0, .31), (-.15, .34)],
        hem=-.46, split=.05, knee=1., waist=(.17, .19, .11, .12), curl='R',
        props=[('hips', [(.115, -.17, .165), (.19, -.05, .10), (.27, .0, -.03), (.33, .025, -.16), (.42, .045, -.385)], .034), ('spine', [(-.03, -.225, .365), (.105, -.185, .185)], .034)]),
    'ready_archer': dict(tall=1.64, crown=.56, sh=(.135, -.04, .25), el=(.235, -.065, .035), ha=(.305, -.255, .005), tip=(.33, -.335, 0), th=(.08, -.05, -.04), kn=(.115, -.055, -.46), ft=(.145, -.04, -.87),
        right=dict(sh=(.135, -.04, .25), el=(.235, None, .05), ha=(.302, None, -.13), tip=(.335, None, -.26)),
        hips=(0, -.06, -.01), spine=(0, -.06, .08), chest=(0, -.06, .17), head=(0, -.045, .335), headC=(0, -.07, .43), arm=[(.18, .128), (.1, .14), (0, .158), (-.1, .205), (-.2, .228), (-.28, .245)],
        hem=-.832, split=.085, knee=.62, waist=(.125, .12, .07, .02), curl='', sleeve=1, tail=(.075, .10),
        props=[('haL', [(.205, -.30, .96), (.206, -.30, .85), (.235, -.30, .7), (.268, -.30, .6), (.315, -.30, .4), (.330, -.30, .2), (.330, -.30, -.2), (.318, -.30, -.4), (.283, -.30, -.6), (.235, -.30, -.8), (.222, -.30, -.96)], .030)], shrink=.72),
    'ready_assassin': dict(tall=1.76, crown=.95, sh=(.195, -.03, .54), el=(.335, -.045, .32), ha=(.462, -.125, .06), tip=(.487, -.145, -.10), th=(.10, -.05, .0), kn=(.175, -.045, -.47), ft=(.235, .0, -.86),
        hips=(0, -.05, .08), spine=(0, -.05, .20), chest=(0, -.04, .38), head=(0, -.04, .675), headC=(0, -.09, .80), arm=[(.43, .195), (.3, .22), (.2, .27), (0, .36), (-.12, .385)],
        hem=-.12, split=.05, knee=1., waist=(.19, .16, .12, .12), curl='RL',
        props=[('chest', [(.28, .115, .89), (.15, .115, .67), (.05, .125, .50), (-.07, .145, .30), (-.19, .19, .10), (-.33, .25, -.10), (-.39, .275, -.155)], .040)]),
    'ready_palm': dict(tall=1.80, crown=.79, sh=(.205, .06, .40), el=(.300, .055, .15), ha=(.312, -.055, -.055), tip=(.302, -.09, -.14), th=(.10, .05, -.02), kn=(.165, .06, -.47), ft=(.205, .085, -.87),
        right=dict(sh=(.205, .06, .40), el=(.300, .05, .17), ha=(.345, -.225, .165), tip=(.352, -.325, .155)),
        hips=(0, .03, .06), spine=(0, .03, .16), chest=(0, .04, .30), head=(0, .05, .51), headC=(0, .0, .62), arm=[(.32, .187), (.2, .195), (.1, .212), (0, .236), (-.16, .248)],
        hem=-.606, split=.085, knee=.62, waist=(.185, .15, .16, .10), curl='', props=[], cut='polearm'),
}

def along(v, pts):
    """Khoảng cách từ mỗi đỉnh tới một đường gấp khúc."""
    r = np.full(len(v), 9.)
    for a, b in zip(pts[:-1], pts[1:]):
        a, b = V(*a), V(*b); d = b - a; t = np.clip((v - a) @ d / (d @ d), 0, 1); r = np.minimum(r, np.linalg.norm(v - a - t[:, None] * d, axis=1))
    return r

def cut_polearm(o):
    """Bỏ cây thương ở tay phải và thanh kiếm ở tay trái, giữ nắm tay, vá lỗ bằng màu da kế bên."""
    v = verts(o); x, y, z = v.T; c = texel(o); skin = (c[:, 0] > c[:, 2] + .10) & (c[:, 0] > .40) & (c[:, 0] < .97)
    pole = np.hypot(x + .352, y + .298) < .030; bad = pole & ((z < .118) | (z > .205)); bad |= (z > .43) & (x < -.312) & (y < -.18)
    r = along(v, [(.22, -.39, .065), (.283, -.19, -.045), (.30, -.10, -.09), (.39, .40, -.355)]); near = np.linalg.norm(v - V(.302, -.075, -.10), axis=1) < .062
    bad |= (r < .055) & (y < -.135); bad |= (r < .036) & (y > -.03) & ~near; bad |= (r < .026) & near & ~skin & (y < -.115)
    bm = bmesh.new(); bm.from_mesh(o.data); bm.verts.ensure_lookup_table(); bmesh.ops.delete(bm, geom=[bm.verts[i] for i in np.nonzero(bad)[0]], context='VERTS')
    bmesh.ops.delete(bm, geom=[q for q in bm.verts if not q.link_faces], context='VERTS')
    seen, isles = set(), []
    for q in bm.verts:
        if q in seen: continue
        st, isle = [q], []; seen.add(q)
        while st:
            a = st.pop(); isle.append(a)
            for e in a.link_edges:
                b = e.other_vert(a)
                if b not in seen: seen.add(b); st.append(b)
        isles.append(isle)
    isles.sort(key=len); dust = [q for i in isles[:-1] for q in i]; print('  mảnh rời bỏ đi:', [len(i) for i in isles[:-1]]); bmesh.ops.delete(bm, geom=dust, context='VERTS')
    uvl = bm.loops.layers.uv.active; made = bmesh.ops.holes_fill(bm, edges=[e for e in bm.edges if e.is_boundary], sides=0)['faces']; made = bmesh.ops.triangulate(bm, faces=made)['faces']; own = set(made)
    for f in made:
        opt = [l[uvl].uv.copy() for q in f.verts for l in q.link_loops if l.face not in own]
        if opt:
            for l in f.loops: l[uvl].uv = opt[0]
        f.smooth = True
    print('  cắt vũ khí:', int(bad.sum()), 'đỉnh, vá', len(made), 'mặt, mép hở còn', sum(e.is_boundary for e in bm.edges)); bm.to_mesh(o.data); bm.free()

def skin(o, P, sp):
    v = verts(o); e = edges(o); n = len(v); x, y, z = v.T; W = np.zeros((n, len(JOINTS)))
    a = smooth(P['spine'][2] - .06, P['spine'][2] + .04, z); b = smooth(P['chest'][2] - .08, P['chest'][2] + .05, z); hz = P['head'][2]; hd = smooth(hz - .03, hz + .03, z)
    W[:, J['hips']] = 1 - a; W[:, J['spine']] = a * (1 - b); W[:, J['chest']] = b * (1 - hd); W[:, J['head']] = hd
    fixed = np.zeros(n, bool); arms = np.zeros(n, bool); prop = np.zeros(n, bool)
    for j, pts, r in sp['props']: m = along(v, pts) < r; prop |= m
    zs, xs = zip(*sorted(sp['arm'])); edge = np.interp(z, zs, xs); pz = max(zs)
    for s, sx in (('R', -1), ('L', 1)):
        S, E, H, T = P['sh' + s], P['el' + s], P['ha' + s], P['tip' + s]; X = x * sx
        # Khớp chưa biết độ sâu: lấy giữa bề dày của tay tại đó
        for k in ('el', 'ha', 'tip'):
            q = P[k + s]
            if np.isnan(q[1]): m = (np.hypot(x - q[0], z - q[2]) < .03) & (X > edge); q[1] = (y[m].min() + y[m].max()) / 2; print('  độ sâu', k + s, round(q[1], 3))
        arm = flood(n, e, (X > edge) & ~prop & (z > min(H[2], T[2]) - .12), np.linalg.norm(v - (H + T) / 2, axis=1) < .07); arms |= arm
        d1 = (E - S) / np.linalg.norm(E - S); L1 = np.linalg.norm(E - S); d2 = (H - E) / np.linalg.norm(H - E); L2 = np.linalg.norm(H - E); d3 = (T - H) / np.linalg.norm(T - H)
        s1 = (v - S) @ d1; mid = d1 + d2; mid /= np.linalg.norm(mid); s2 = (v - E) @ mid; s3 = (v - H) @ d3
        inn = smooth(-.055, .075, s1) * np.where(arm, 1, smooth(pz - .01, pz + .09, z) * (X > .06)); low = smooth(-.045, .045, s2)
        hand = smooth(-.02, .02, s3) * arm * (np.linalg.norm(v - (H + np.clip(s3, 0, .2)[:, None] * d3), axis=1) < .085) * (low > .5)
        row = np.zeros((n, len(JOINTS))); fall = np.zeros(n)
        if sp.get('sleeve'):
            # Ống tay rộng: phần rủ dưới trục cẳng tay treo theo xương ống tay
            t = np.clip((v - E) @ d2 / L2, 0, 1); r = np.linalg.norm(v - (E + t[:, None] * L2 * d2), axis=1); fall = smooth(.035, .10, r) * low * arm * (1 - hand)
        row[:, J['sh' + s]] = 1 - low; row[:, J['el' + s]] = low * (1 - hand) * (1 - fall); row[:, J['ha' + s]] = low * hand; row[:, J['sl' + s]] = low * fall * (1 - hand); row /= row.sum(1, keepdims=True)
        W = W * (1 - inn)[:, None] + row * inn[:, None]; print(f'  tay {s}: {int(arm.sum())} đỉnh, bàn tay {int((hand > .5).sum())}')
    # Chân: tà áo loang giữa hai đùi, dưới mép áo thì mỗi bên một chân
    top = P['thR'][2]; leg = z < sp['hem']; w = sp['split']; side = np.where(leg, (x > 0) * 1., smooth(-w, w, x)); th = smooth(top + .05, top - .20, z); kz, fz = P['knR'][2], P['ftR'][2]
    kn = np.where(leg, smooth(kz + .06, kz - .06, z), sp['knee'] * (smooth(kz + .06, kz - .06, z) if sp['knee'] == 1 else smooth(kz + .16, kz - .20, z))); ft = np.where(leg, smooth(fz + .06, fz - .01, z), 0)
    row = np.zeros((n, len(JOINTS)))
    for s, k in (('R', 1 - side), ('L', side)): row[:, J['th' + s]] = k * (1 - kn); row[:, J['kn' + s]] = k * kn * (1 - ft); row[:, J['ft' + s]] = k * kn * ft
    g = (th * ~arms)[:, None]; W = W * (1 - g) + row * g; fixed |= leg & (np.abs(x) < .05)
    if 'tail' in sp:   # đuôi tóc: gốc theo đầu, ngọn theo ngực
        m = (y > sp['tail'][0]) & (z > sp['tail'][1]); k = .25 + .75 * smooth(hz - .10, hz + .20, z); W[m] = 0; W[m, J['head']] = k[m]; W[m, J['chest']] = 1 - k[m]; fixed |= m
    face = (z > hz + .035) & ~prop & ~arms; W[face] = 0; W[face, J['head']] = 1; fixed |= face
    for j, pts, r in sp['props']: m = (along(v, pts) < r); W[m] = 0; W[m, J[j]] = 1; fixed |= m
    if 'tail' in sp: pass
    free = ~fixed
    for _ in range(5):
        acc = W.copy(); m = np.ones(n); np.add.at(acc, e[:, 0], W[e[:, 1]]); np.add.at(acc, e[:, 1], W[e[:, 0]]); np.add.at(m, e[:, 0], 1); np.add.at(m, e[:, 1], 1); W[free] = (acc / m[:, None])[free]
    return W / W.sum(1, keepdims=True)

def curl(o, P, W, s, length):
    """Khép ngón tay quanh chuôi vũ khí, cuộn về phía thân."""
    v = verts(o); H, T = P['ha' + s], P['tip' + s]; d = (T - H) / np.linalg.norm(T - H); inn = V(1 if s == 'R' else -1, 0, 0); inn = inn - d * (inn @ d); inn /= np.linalg.norm(inn); L = np.linalg.norm(T - H); kn = L * .5; q = (v - H) @ d; h = (v - H) @ inn; m = (W[:, J['ha' + s]] > .5) & (q > kn); r = length * .42
    a = np.clip((q - kn) / r, 0, 3.2); ex = (q - kn) - a * r; c = H + d * kn + inn * r; rad = r - h
    new = c + (-inn * np.cos(a)[:, None] + d * np.sin(a)[:, None]) * rad[:, None] + (inn * np.sin(a)[:, None] + d * np.cos(a)[:, None]) * ex[:, None]; off = v - H - q[:, None] * d - h[:, None] * inn
    v[m] = (new + off)[m]; o.data.vertices.foreach_set('co', v.ravel()); return c

def run(name, src, out):
    sp = SPEC[name]; o = load(os.path.join(src, name + '.glb')); print(name); weld(o)
    if sp.get('cut'): cut_polearm(o)
    P = {k: V(*sp[k]) for k in ('hips', 'spine', 'chest', 'head', 'headC')}; P['body'] = V(0, 0, 0)
    for s, sx in (('R', -1), ('L', 1)):
        own = {**sp, **(sp.get('right', {}) if s == 'R' else {})}
        for k in ('sh', 'el', 'ha', 'tip', 'th', 'kn', 'ft'): P[k + s] = np.array([np.nan if q is None else q for q in own[k]], float) * V(sx, 1, 1)
    W = skin(o, P, sp)
    for s in 'RL': P['sl' + s] = P['el' + s].copy()
    if 'shrink' in sp:   # cung dài quá người: thu ngắn hai cánh, giữ nguyên chỗ tay nắm
        v = verts(o); g = V(.330, -.30, 0); m = along(v, sp['props'][0][1]) < sp['props'][0][2]; k = sp['shrink']; far = np.maximum(np.abs(v[:, 2]) - .05, 0) * m; v[:, 2] -= np.sign(v[:, 2]) * far * (1 - k); v[:, 0] -= (v[:, 0] - g[0]) * (1 - k) * (far > .15); o.data.vertices.foreach_set('co', v.ravel())
    grip = {s: curl(o, P, W, s, .05) if s in sp['curl'] else P['ha' + s] + (P['tip' + s] - P['ha' + s]) * .55 for s in 'RL'}
    finish(name, o, P, W, np.ones(len(W)), grip, sp, out, 1024, 512)

if __name__ == '__main__':
    args = sys.argv[sys.argv.index('--') + 1:]
    for n in args[2:] or list(SPEC): run(n, args[0], args[1])
