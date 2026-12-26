"""Gắn bộ xương của game vào mẫu nhân vật làm sẵn (tượng tĩnh, một texture).
Chạy: blender -b --factory-startup -P build_ready.py -- <thư mục mẫu> <thư mục ra> [ready_m] [ready_f]
Trục Blender: nhìn về -Y, tay phải ở -X, Z hướng lên. Mốc khớp đo trên ảnh chiếu thẳng của từng mẫu."""
import bpy, bmesh, sys, os, json, numpy as np
from mathutils import Vector, Matrix
from mathutils.kdtree import KDTree

V = lambda *a: np.array(a, float)
JOINTS = ['body', 'hips', 'spine', 'chest', 'head', 'shR', 'elR', 'haR', 'shL', 'elL', 'haL', 'thR', 'knR', 'ftR', 'thL', 'knL', 'ftL', 'slR', 'slL']
J = {n: i for i, n in enumerate(JOINTS)}
def smooth(a, b, x): t = np.clip((np.asarray(x, float) - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)

SPEC = {
    'ready_m': dict(tall=1.80, crown=.885, sh=(.160, -.02, .525), el=(.285, -.015, .305), ha=(.392, -.045, .075), tip=(.408, -.065, -.085), th=(.095, -.03, .03), kn=(.155, -.015, -.41), ft=(.200, .015, -.85),
                    hips=(0, -.055, .06), spine=(0, -.06, .18), chest=(0, -.06, .36), head=(0, -.035, .635), headC=(0, -.05, .76), pit=(.165, .40), hem=-.70, hair=.36, waist=(.158, .155, .125, .25),
                    sword=((.097, -.256, .37), (.408, .118, -.50)), curl=.055, clasp=(0, .005, .900), temple=((-.085, .09), (.66, .86), .045)),
    'ready_f': dict(tall=1.70, crown=.905, sh=(.150, -.07, .490), el=(.395, -.07, .325), ha=(.625, -.085, .150), tip=(.700, -.085, .105), th=(.070, -.09, .02), kn=(.066, -.07, -.42), ft=(.060, -.04, -.86),
                    hips=(0, -.10, .05), spine=(0, -.10, .17), chest=(0, -.09, .34), head=(0, -.075, .600), headC=(0, -.10, .75), pit=(.150, .39), hem=-.742, hair=.36, waist=(.135, .115, .10, .28), sword=None, clasp=(0, -.125, .885), curl=.030),
}

def load(path):
    bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=path)
    o = [x for x in bpy.data.objects if x.type == 'MESH'][0]; o.data.transform(o.matrix_world); o.matrix_world = Matrix(); return o

def texel(o):
    """Màu texture tại từng đỉnh, dùng để phân biệt da, tóc, vải."""
    im = next(i for i in bpy.data.images if i.name == 'diffuse'); w, h = im.size; px = np.empty(w * h * 4, np.float32); im.pixels.foreach_get(px); px = px.reshape(h, w, 4)[..., :3]
    me = o.data; n = len(me.loops); uv = np.empty(n * 2); me.uv_layers[0].data.foreach_get('uv', uv); uv = uv.reshape(-1, 2); li = np.empty(n, int); me.loops.foreach_get('vertex_index', li)
    c = px[np.clip((uv[:, 1] * h).astype(int), 0, h - 1), np.clip((uv[:, 0] * w).astype(int), 0, w - 1)]; out = np.zeros((len(me.vertices), 3)); k = np.zeros(len(me.vertices)); np.add.at(out, li, c); np.add.at(k, li, 1); return out / np.maximum(k, 1)[:, None]

def verts(o): a = np.empty(len(o.data.vertices) * 3); o.data.vertices.foreach_get('co', a); return a.reshape(-1, 3)
def edges(o): a = np.empty(len(o.data.edges) * 2, int); o.data.edges.foreach_get('vertices', a); return a.reshape(-1, 2)

def weld(o):
    bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5); bm.to_mesh(o.data); bm.free()

def cut_sword(o, ab):
    """Bỏ thanh kiếm dính ở hông: chọn theo khoảng cách tới trục kiếm và màu tối, rồi vá lỗ bằng màu vải kế bên."""
    A, B = V(*ab[0]), V(*ab[1]); d = B - A; v = verts(o); c = texel(o); t = (v - A) @ d / (d @ d); r = np.linalg.norm(v - (A + np.clip(t, -.02, 1.02)[:, None] * d), axis=1)
    lum = c.mean(1); sat = c.max(1) - c.min(1); free = (t < .1) | (t > .72)
    bad = (r < np.where(t < .30, .060, .040)) & (free | ((lum < .66) & (sat < .13)))
    e = edges(o)
    for _ in range(2):   # nuốt các đỉnh lẻ nằm lọt giữa phần đã chọn
        k = np.zeros(len(v)); m = np.zeros(len(v)); np.add.at(k, e[:, 0], bad[e[:, 1]]); np.add.at(k, e[:, 1], bad[e[:, 0]]); np.add.at(m, e[:, 0], 1); np.add.at(m, e[:, 1], 1); bad |= (k / np.maximum(m, 1) > .6) & (r < .045)
    bm = bmesh.new(); bm.from_mesh(o.data); bm.verts.ensure_lookup_table(); bmesh.ops.delete(bm, geom=[bm.verts[i] for i in np.nonzero(bad)[0]], context='VERTS')
    bmesh.ops.delete(bm, geom=[x for x in bm.verts if not x.link_faces], context='VERTS')
    # Mảnh vụn còn sót quanh trục kiếm
    seen = set(); isles = []
    for x in bm.verts:
        if x in seen: continue
        st = [x]; seen.add(x); isle = []
        while st:
            y = st.pop(); isle.append(y)
            for ed in y.link_edges:
                z = ed.other_vert(y)
                if z not in seen: seen.add(z); st.append(z)
        isles.append(isle)
    isles.sort(key=len); dust = [x for i in isles[:-1] if len(i) < 200 for x in i]; bmesh.ops.delete(bm, geom=dust, context='VERTS')
    uvl = bm.loops.layers.uv.active; rim = [x for x in bm.edges if x.is_boundary]; made = bmesh.ops.holes_fill(bm, edges=rim, sides=0)['faces']; made = bmesh.ops.triangulate(bm, faces=made)['faces']
    for f in made:
        # Lấy màu vải kế bên, bỏ qua các điểm còn vương màu xám của kiếm
        opt = [l[uvl].uv.copy() for x in f.verts for l in x.link_loops if l.face not in made]
        if opt:
            q = max(opt, key=pick)
            for l in f.loops: l[uvl].uv = q
        f.smooth = True
    print('  bỏ kiếm:', int(bad.sum()), 'đỉnh, mảnh vụn', len(dust), ', vá', len(made), 'mặt, mép hở còn', sum(x.is_boundary for x in bm.edges)); bm.to_mesh(o.data); bm.free()

PX = None
def pick(u):
    h, w = PX.shape[:2]; c = PX[min(h - 1, max(0, int(u[1] * h))), min(w - 1, max(0, int(u[0] * w)))]; return float(c.mean() + 1.5 * (c.max() - c.min()))
def cache_px():
    global PX
    im = next(i for i in bpy.data.images if i.name == 'diffuse'); w, h = im.size; a = np.empty(w * h * 4, np.float32); im.pixels.foreach_get(a); PX = a.reshape(h, w, 4)[..., :3]

def flood(n, e, ok, seed):
    adj = [[] for _ in range(n)]
    for a, b in e:
        if ok[a] and ok[b]: adj[a].append(b); adj[b].append(a)
    out = np.zeros(n, bool); st = [i for i in np.nonzero(seed & ok)[0]]; out[st] = True
    while st:
        for b in adj[st.pop()]:
            if not out[b]: out[b] = True; st.append(b)
    return out

def kd_of(p):
    k = KDTree(len(p))
    for i, q in enumerate(p): k.insert(q, i)
    k.balance(); return k

def tint_hair(o, box):
    """Vùng tóc mai trong texture bị loang sáng: tô về màu tóc, giữ lại chút vân."""
    im = next(i for i in bpy.data.images if i.name == 'diffuse'); w, h = im.size; a = np.empty(w * h * 4, np.float32); im.pixels.foreach_get(a); a = a.reshape(h, w, 4); mask = np.zeros((h, w), np.float32); me = o.data; uv = me.uv_layers[0].data; (y0, y1), (z0, z1), x0 = box
    for f in me.polygons:
        ws = [float(smooth(y0 - .02, y0 + .02, p.y) * smooth(y1 + .02, y1 - .02, p.y) * smooth(z0 - .02, z0 + .02, p.z) * smooth(z1 + .05, z1 - .05, p.z) * smooth(x0 - .015, x0 + .015, abs(p.x))) for p in (me.vertices[i].co for i in f.vertices)][:3]
        if max(ws) <= 0: continue
        q = np.array([uv[i].uv[:] for i in f.loop_indices][:3]) * (w, h); lo = np.maximum(np.floor(q.min(0)).astype(int) - 2, 0); hi = np.minimum(np.ceil(q.max(0)).astype(int) + 2, (w, h))
        gx, gy = np.meshgrid(np.arange(lo[0], hi[0]) + .5, np.arange(lo[1], hi[1]) + .5); d = (q[1, 1] - q[2, 1]) * (q[0, 0] - q[2, 0]) + (q[2, 0] - q[1, 0]) * (q[0, 1] - q[2, 1])
        if abs(d) < 1e-6: continue
        u = ((q[1, 1] - q[2, 1]) * (gx - q[2, 0]) + (q[2, 0] - q[1, 0]) * (gy - q[2, 1])) / d; t = ((q[2, 1] - q[0, 1]) * (gx - q[2, 0]) + (q[0, 0] - q[2, 0]) * (gy - q[2, 1])) / d; part = mask[lo[1]:hi[1], lo[0]:hi[0]]; np.maximum(part, np.where((u > -.15) & (t > -.15) & (u + t < 1.15), np.clip(u * ws[0] + t * ws[1] + (1 - u - t) * ws[2], 0, 1), 0), out=part)
    lum = a[..., :3].mean(-1); m = (mask > 0) & (lum > .15); k = .15 + (lum - .15) * .22; a[m, :3] = a[m, :3] * (1 - mask[m])[:, None] + k[m][:, None] * V(1.02, .98, .98) * mask[m][:, None]; im.pixels.foreach_set(a.ravel()); im.update(); im.pack(); print('  tô tóc mai', int(m.sum()), 'điểm ảnh')

def skin(o, P, sp):
    v = verts(o); e = edges(o); c = texel(o); n = len(v); W = np.zeros((n, len(JOINTS))); lum = c.mean(1); sat = c.max(1) - c.min(1); x, y, z = v.T
    flesh = (c[:, 0] > c[:, 2] + .10) & (c[:, 0] > .45); dark = lum < .26
    # Thân: hông, bụng, ngực, đầu theo độ cao
    a = smooth(P['spine'][2] - .06, P['spine'][2] + .04, z); b = smooth(P['chest'][2] - .08, P['chest'][2] + .05, z); hd = smooth(P['head'][2] - .035, P['head'][2] + .03, z)
    W[:, J['hips']] = 1 - a; W[:, J['spine']] = a * (1 - b); W[:, J['chest']] = b * (1 - hd); W[:, J['head']] = hd
    fixed = np.zeros(n, bool); arms = np.zeros(n, bool)
    for s, sx in (('R', -1), ('L', 1)):
        S, E, H, T = P['sh' + s], P['el' + s], P['ha' + s], P['tip' + s]; X = x * sx; px, pz = sp['pit']
        # Tay áo: loang từ bàn tay, chặn ở khe nách
        block = X > np.where(z > pz - .015, px + .004, np.where(z > pz - .10, px - .004, .5 * px))
        if s == 'R': arm = flood(n, e, block, np.linalg.norm(v - H, axis=1) < .07); mould = (kd_of(v[arm]), kd_of(v[~arm]))
        else:   # bên trái có thể dính tà áo vì thanh kiếm cũ: soi gương theo bên phải
            q = v * V(-1, 1, 1); arm = block & (X > .10) & np.array([mould[0].find(p)[2] < mould[1].find(p)[2] for p in q]); arm = flood(n, e, arm, np.linalg.norm(v - H, axis=1) < .07)
        arms |= arm
        d1 = (E - S) / np.linalg.norm(E - S); L1 = np.linalg.norm(E - S); d2 = (H - E) / np.linalg.norm(H - E); L2 = np.linalg.norm(H - E)
        s1 = (v - S) @ d1; s2 = (v - E) @ d2; t = np.where(s2 > 0, 1 + s2 / L2, np.clip(s1 / L1, -1, 1))
        inn = smooth(-.055, .075, s1) * np.where(arm, 1, smooth(pz - .01, pz + .09, z) * (X > .06))
        up = 1 - smooth(-.055, .055, s2); fall = smooth(.55, 1.35, t) * arm
        row = np.zeros((n, len(JOINTS))); row[:, J['sh' + s]] = up * (1 - fall); row[:, J['el' + s]] = (1 - up) * (1 - fall); row[:, J['sl' + s]] = fall
        W = W * (1 - inn)[:, None] + row * inn[:, None]
        # Bàn tay cứng theo cổ tay
        q = np.clip((v - H) @ (T - H) / ((T - H) @ (T - H)), -.6, 1.2); hand = arm & flesh & (np.linalg.norm(v - (H + q[:, None] * (T - H)), axis=1) < .075); W[hand] = 0; W[hand, J['ha' + s]] = 1; fixed |= hand
        print(f'  tay {s}: {int(arm.sum())} đỉnh, bàn tay {int(hand.sum())}')
    # Tà áo theo hai đùi, phía dưới gối theo cẳng chân
    top = P['thR'][2]; low = (~arms) & (z < top + .06); side = smooth(-.085, .085, x); th = smooth(top + .05, top - .20, z); kz = P['knR'][2]; leg = z < sp['hem'] + .004
    if sp['sword']: leg |= dark & (z < kz - .06) & ~arms
    kn = np.where(leg, smooth(kz + .05, kz - .05, z), .62 * smooth(kz + .16, kz - .20, z)); fz = P['ftR'][2]; ft = np.where(leg, smooth(fz + .07, fz - .01, z), 0); side = np.where(leg, (x > 0) * 1., side)
    row = np.zeros((n, len(JOINTS)))
    for s, k in (('R', 1 - side), ('L', side)): row[:, J['th' + s]] = k * (1 - kn); row[:, J['kn' + s]] = k * kn * (1 - ft); row[:, J['ft' + s]] = k * kn * ft
    g = (th * low)[:, None]; W = W * (1 - g) + row * g; fixed |= leg & (dark | (z < sp['hem'] - .02))
    # Tóc dài và dải buộc: phần trên theo đầu, đuôi theo ngực
    hz = P['head'][2]; back = y > P['head'][1] + (.115 if sp['sword'] else .085); hair = (~arms) & (z > sp['hair'] - .30) & ((dark & (z > sp['hair'] - .25)) | (back & (z > .30)))
    k = .30 + .70 * smooth(hz - .28, hz + .02, z); W[hair] = 0; W[hair, J['head']] = k[hair]; W[hair, J['chest']] = 1 - k[hair]; face = (z > hz + .035); W[face] = 0; W[face, J['head']] = 1; fixed |= face
    # Làm mềm chỗ nối giữa các vùng
    free = ~fixed
    for _ in range(6):
        acc = W.copy(); m = np.ones(n); np.add.at(acc, e[:, 0], W[e[:, 1]]); np.add.at(acc, e[:, 1], W[e[:, 0]]); np.add.at(m, e[:, 0], 1); np.add.at(m, e[:, 1], 1); W[free] = (acc / m[:, None])[free]
    # Mặt nối tay áo với tà áo là do mẫu bị dính, cắt đi để vung tay không kéo giãn vải
    bm = bmesh.new(); bm.from_mesh(o.data); bm.verts.ensure_lookup_table(); cut = [q for q in bm.faces if len({bool(arms[u.index]) for u in q.verts}) > 1 and q.calc_center_median().z < sp['pit'][1] - .09]; print('  tách tay áo khỏi tà áo:', len(cut), 'mặt')
    bmesh.ops.delete(bm, geom=cut, context='FACES_ONLY'); bm.to_mesh(o.data); bm.free(); assert len(o.data.vertices) == n
    # Mặt nạ nhuộm: vải 1, đầu tóc 0.5 (chỉ dải buộc), da mặt và bàn tay 0
    dye = np.ones(n); dye[(z > hz + .06) | ((z > hz - .01) & (lum < .5))] = .5; dye[(z > hz - .06) & (z < hz + .20) & (np.abs(x) < .085) & (y < P['head'][1] - .055) & ~dark & ((c[:, 0] > c[:, 2] + .03) | (lum > .62) | (np.abs(x) < .05) & (z < hz + .13))] = 0; dye[hair & dark & ((y > P['head'][1] + .06) | (z > sp['hair']))] = .5; dye[flesh & (arms | (z > hz - .12))] = 0
    # Rìa khuôn mặt 0.12: chỉ điểm ảnh tối ở đây được nhuộm theo tóc, còn mắt và mày giữ nguyên
    dye[(dye == 0) & ~arms & (z > hz + .02) & ((np.abs(x) > .058) | (z > hz + .165))] = .12
    return W / W.sum(1, keepdims=True), dye

def curl(o, P, W, length):
    """Khép các ngón tay phải quanh chuôi kiếm: cuộn phần ngón về phía lòng bàn tay (hướng vào thân)."""
    v = verts(o); H, T = P['haR'], P['tipR']; d = (T - H) / np.linalg.norm(T - H); inn = V(1, 0, 0); inn = inn - d * (inn @ d); inn /= np.linalg.norm(inn); L = np.linalg.norm(T - H); kn = L * .48; s = (v - H) @ d; h = (v - H) @ inn; m = (W[:, J['haR']] > .5) & (s > kn); r = length * .42
    a = np.clip((s - kn) / r, 0, 3.4); ex = (s - kn) - a * r; c = H + d * kn + inn * r; rad = (r - h)
    new = c + (-inn * np.cos(a)[:, None] + d * np.sin(a)[:, None]) * rad[:, None] + (inn * np.sin(a)[:, None] + d * np.cos(a)[:, None]) * ex[:, None]; side = v - H - s[:, None] * d - h[:, None] * inn
    v[m] = (new + side)[m]; o.data.vertices.foreach_set('co', v.ravel()); return H + d * kn + inn * r

def run(name, src, out):
    global PX
    sp = SPEC[name]; o = load(os.path.join(src, name + '.glb')); print(name); cache_px(); weld(o)
    if sp['sword']: cut_sword(o, sp['sword'])
    if sp.get('temple'): tint_hair(o, sp['temple'])
    P = {k: V(*sp[k]) for k in ('hips', 'spine', 'chest', 'head', 'headC')}; P['body'] = V(0, 0, 0)
    for s, sx in (('R', -1), ('L', 1)):
        for k in ('sh', 'el', 'ha', 'tip', 'th', 'kn', 'ft'): P[k + s] = V(*sp[k]) * V(sx, 1, 1)
        P['sl' + s] = P['el' + s].copy()
    W, dye = skin(o, P, sp); grip = {'R': curl(o, P, W, sp['curl']), 'L': P['haL'] + (P['tipL'] - P['haL']) * .5}
    finish(name, o, P, W, dye, grip, sp, out)

def finish(name, o, P, W, dye, grip, sp, out, tex=2048, aux=1024):
    """Đưa mẫu về cỡ thật, dựng khung xương, ghi trọng số và xuất GLB."""
    v = verts(o); floor = v[:, 2].min(); g = sp['tall'] / (sp['crown'] - floor); shift = V(0, -P['hips'][1], -floor); f = lambda p: (np.asarray(p) + shift) * g
    o.data.vertices.foreach_set('co', f(v).ravel()); body = P['body']; P = {k: f(p) for k, p in P.items()}; P['body'] = body; grip = {k: f(p) for k, p in grip.items()}
    # Khung xương và xuất
    o.data.validate(); assert len(o.data.vertices) == len(W)
    ad = bpy.data.armatures.new('rig'); ao = bpy.data.objects.new('rig', ad); bpy.context.scene.collection.objects.link(ao); bpy.context.view_layer.objects.active = ao; bpy.ops.object.mode_set(mode='EDIT')
    for j in JOINTS: b = ad.edit_bones.new(j); b.head = Vector(P[j]); b.tail = Vector(P[j]) + Vector((0, 0, .05))
    bpy.ops.object.mode_set(mode='OBJECT'); o.name = o.data.name = 'base|whole'; o.parent = ao
    for q in list(bpy.data.objects):
        if q not in (o, ao): bpy.data.objects.remove(q)
    order = np.argsort(-W, 1); np.put_along_axis(W, order[:, 4:], 0, 1); W /= W.sum(1, keepdims=True)
    for j in JOINTS: o.vertex_groups.new(name=j)
    for i, j in zip(*np.nonzero(W > .004)): o.vertex_groups[int(j)].add([int(i)], float(W[i, j]), 'REPLACE')
    md = o.modifiers.new('a', 'ARMATURE'); md.object = ao
    for a in list(o.data.color_attributes): o.data.color_attributes.remove(a)
    col = o.data.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT'); col.data.foreach_set('color', np.stack([dye, dye, dye, np.ones_like(dye)], 1).ravel().astype(np.float32)); o.data.color_attributes.active_color = col
    for im in bpy.data.images:
        if im.name in ('normal', 'orm'): im.scale(aux, aux)
        elif im.name == 'diffuse' and tex < 2048: im.scale(tex, tex)
    G = lambda p: [round(float(p[0]), 5), round(float(p[2]), 5), round(float(-p[1]), 5)]; w = sp['waist']; hz = P['hips'][2]
    bpy.context.scene['rig'] = json.dumps({'joints': {j: G(P[j]) for j in JOINTS}, 'tip': {s: G(P['tip' + s]) for s in 'RL'}, 'grip': {s: G(grip[s]) for s in 'RL'}, 'face': None, 'top': sp['tall'], 'waist': [w[0] * g, w[1] * g, w[2] * g, (w[3] - floor) * g - hz], 'headC': G(P['headC']), 'crown': None if sp.get('bare') else G(f(V(*sp.get('clasp', sp['headC']))))})
    path = os.path.join(out, name + '.glb')
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', export_yup=True, export_animations=False, export_extras=True, export_skins=True, export_materials='EXPORT', export_image_format='JPEG', export_jpeg_quality=88, export_vertex_color='ACTIVE', export_all_influences=False, export_apply=False, export_tangents=False)
    print('  xong', os.path.getsize(path) // 1024, 'KB', len(v), 'đỉnh, khớp', {k: G(P[k]) for k in ('shR', 'elR', 'haR', 'thR', 'knR', 'ftR')})

if __name__ == '__main__':
    args = sys.argv[sys.argv.index('--') + 1:]
    for n in args[2:] or list(SPEC): run(n, args[0], args[1])
