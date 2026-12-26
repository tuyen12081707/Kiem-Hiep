import * as THREE from 'three';

/** Linh thú dạng linh thể: thân bán trong suốt, viền sáng. Dựng bằng code, dùng cho hạc hộ pháp, Linh Hồ và Thanh Loan. */
export interface Beast { root: THREE.Group; /** t: thời gian, gait: 0 đứng yên, 1 chạy hoặc vỗ cánh nhanh. */ pose(t: number, gait: number): void; dispose(): void }

function spirit(color: string, tip: string): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: true, side: THREE.DoubleSide,
    uniforms: { c: { value: new THREE.Color(color) }, d: { value: new THREE.Color(tip) } },
    vertexShader: 'varying vec3 vN; varying vec3 vV; varying float vH; void main(){ vec4 m = modelViewMatrix * vec4(position, 1.); vN = normalize(normalMatrix * normal); vV = normalize(-m.xyz); vH = uv.x; gl_Position = projectionMatrix * m; }',
    fragmentShader: 'uniform vec3 c; uniform vec3 d; varying vec3 vN; varying vec3 vV; varying float vH; void main(){ float f = pow(1. - abs(dot(normalize(vN), normalize(vV))), 1.6); float l = .5 + .5 * max(normalize(vN).y, 0.); vec3 k = mix(c, d, clamp(vH, 0., 1.)) * l; gl_FragColor = vec4(k * .8 + d * f * .55, .9); }',
  });
}
/** Ống thuôn dọc theo một đường cong. uv.x là màu từ gốc (a) tới ngọn (b). */
function limb(pts: [number, number, number][], radii: number[], a = 0, b = 0, sides = 8): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), n = Math.max(6, pts.length * 4), g = new THREE.TubeGeometry(curve, n, 1, sides, false), pos = g.attributes.position, uv = g.attributes.uv, c = new THREE.Vector3(), v = new THREE.Vector3();
  for (let i = 0; i <= n; i++) {
    const k = (i / n) * (radii.length - 1), j = Math.min(radii.length - 2, Math.floor(k)), r = radii[j] + (radii[j + 1] - radii[j]) * (k - j);
    curve.getPointAt(i / n, c);
    for (let s = 0; s <= sides; s++) { const id = i * (sides + 1) + s; v.fromBufferAttribute(pos, id).sub(c).multiplyScalar(r).add(c); pos.setXYZ(id, v.x, v.y, v.z); uv.setX(id, a + (b - a) * (i / n)); }
  }
  g.computeVertexNormals();
  return g;
}
/** Cánh: các lông vũ xếp quạt, gốc ở x = 0, xòe theo +x. */
function wing(span: number, chord: number, feathers: number): THREE.BufferGeometry {
  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
  for (let i = 0; i < feathers; i++) {
    const k = i / (feathers - 1), x0 = span * 0.62 * k, a = -1.35 + k * 1.15, len = chord * (0.75 + 0.7 * Math.sin(k * 2.2)), w = chord * 0.17, b = pos.length / 3, dx = Math.sin(a + 1.2) * len * (0.25 + k), dz = -Math.cos(a * 0.55) * len;
    for (let s = 0; s <= 5; s++) { const u = s / 5, h = w * Math.sin(Math.PI * (0.18 + u * 0.82)) ; pos.push(x0 + dx * u - h, -0.02 * i * 0.2 + 0.05 * u * u, dz * u, x0 + dx * u + h, -0.004 * i + 0.05 * u * u, dz * u); uv.push(u * 0.9, 0, u * 0.9, 1); if (s < 5) { const q = b + s * 2; idx.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); } }
  }
  const arm = limb([[0, 0.01, 0.02], [span * 0.34, 0.06, 0.05], [span * 0.68, 0.02, -0.02]], [0.055, 0.045, 0.015]), n = pos.length / 3, ap = arm.attributes.position, ai = arm.index as THREE.BufferAttribute;
  for (let i = 0; i < ap.count; i++) { pos.push(ap.getX(i), ap.getY(i), ap.getZ(i)); uv.push(0, 0); }
  for (let i = 0; i < ai.count; i++) idx.push(ai.getX(i) + n);
  arm.dispose();
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}
const done = (root: THREE.Group, mat: THREE.Material): (() => void) => () => { root.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose(); }); mat.dispose(); root.removeFromParent(); };

/** Hạc hoặc loan: thân nhìn về +Z. tail: số lông đuôi dài. */
export function makeBird(color: string, tip: string, tail = 0): Beast {
  const root = new THREE.Group(), mat = spirit(color, tip), add = (g: THREE.BufferGeometry, to: THREE.Object3D = root): THREE.Mesh => { const m = new THREE.Mesh(g, mat); m.frustumCulled = false; to.add(m); return m; };
  add(limb([[0, 0, -0.34], [0, 0.03, -0.1], [0, 0.04, 0.14], [0, 0.1, 0.27], [0, 0.24, 0.4], [0, 0.3, 0.54]], [0.02, 0.13, 0.12, 0.055, 0.035, 0.045], 0.15, 0));
  add(limb([[0, 0.31, 0.53], [0, 0.29, 0.62], [0, 0.265, 0.74]], [0.04, 0.02, 0.002], 1, 1, 6));
  if (tail) add(limb([[0, 0.33, 0.52], [0, 0.42, 0.47], [0, 0.46, 0.38]], [0.012, 0.014, 0.002], 1, 1, 5));
  else for (const s of [-1, 1]) add(limb([[s * 0.04, -0.05, -0.2], [s * 0.04, -0.09, -0.45], [s * 0.03, -0.08, -0.72]], [0.014, 0.01, 0.004], 1, 1, 5));
  const wings = [-1, 1].map((s) => { const g = new THREE.Group(); g.position.set(s * 0.07, 0.07, 0.06); g.scale.x = s; add(wing(1.05, 0.46, 9), g); root.add(g); return g; }), plumes: THREE.Mesh[] = [];
  for (let i = 0; i < Math.max(3, tail); i++) { const k = i / Math.max(2, Math.max(3, tail) - 1) - 0.5, len = tail ? 1.15 - Math.abs(k) * 0.5 : 0.32; plumes.push(add(limb([[k * 0.05, 0, -0.3], [k * 0.25, 0.03, -0.3 - len * 0.5], [k * 0.45, -0.02, -0.3 - len]], [0.018, 0.035, 0.006], 0.2, 1, 5))); }
  return { root, pose(t, gait) { const f = Math.sin(t * (5 + gait * 7)) * (0.42 + gait * 0.25); wings.forEach((w, i) => { w.rotation.z = (i ? 1 : -1) * (f + 0.12); w.rotation.y = (i ? 1 : -1) * -0.12 * f; }); plumes.forEach((p, i) => { p.rotation.x = Math.sin(t * 3 + i) * 0.08; }); root.position.y += 0; }, dispose: done(root, mat) };
}
/** Cáo linh: ba đuôi, nhìn về +Z. */
export function makeFox(color: string, tip: string): Beast {
  const root = new THREE.Group(), body = new THREE.Group(), head = new THREE.Group(), mat = spirit(color, tip), add = (g: THREE.BufferGeometry, to: THREE.Object3D = body): THREE.Mesh => { const m = new THREE.Mesh(g, mat); m.frustumCulled = false; to.add(m); return m; };
  root.add(body); body.add(head); head.position.set(0, 0.46, 0.27);
  add(limb([[0, 0.34, -0.26], [0, 0.36, -0.08], [0, 0.35, 0.1], [0, 0.4, 0.22], [0, 0.47, 0.3]], [0.07, 0.1, 0.105, 0.085, 0.06], 0.05, 0));
  add(limb([[0, 0.02, -0.06], [0, 0.03, 0.04], [0, 0, 0.13], [0, -0.025, 0.23]], [0.05, 0.095, 0.05, 0.012], 0, 0.5), head);
  for (const s of [-1, 1]) add(limb([[s * 0.05, 0.07, 0.01], [s * 0.075, 0.15, -0.005], [s * 0.085, 0.23, -0.02]], [0.04, 0.026, 0.002], 0.1, 1, 6), head);
  const legs = ([[-1, 0.18], [1, 0.18], [-1, -0.2], [1, -0.2]] as const).map(([s, z]) => { const g = new THREE.Group(); g.position.set(s * 0.06, 0.32, z); add(limb([[0, 0.02, 0], [0, -0.14, z < 0 ? -0.04 : 0.01], [0, -0.3, 0.01], [0, -0.31, 0.05]], [0.045, 0.028, 0.02, 0.018], 0, 0.9, 6), g); body.add(g); return g; });
  const tails = [-1, 0, 1].map((k) => { const g = new THREE.Group(); g.position.set(0, 0.36, -0.26); add(limb([[0, 0, 0], [k * 0.08, 0.1, -0.16], [k * 0.2, 0.26, -0.3], [k * 0.27, 0.46, -0.32]], [0.03, 0.07, 0.085, 0.004], 0, 1), g); body.add(g); return g; });
  return { root, pose(t, gait) { const w = t * 13; legs.forEach((l, i) => { l.rotation.x = Math.sin(w + (i === 0 || i === 3 ? 0 : Math.PI)) * 0.75 * gait; }); body.position.y = Math.abs(Math.sin(w)) * 0.05 * gait; head.rotation.x = Math.sin(t * 1.7) * 0.07; head.rotation.y = Math.sin(t * 0.8) * 0.25 * (1 - gait); tails.forEach((g, i) => { g.rotation.z = Math.sin(t * 2.2 + i * 1.3) * 0.16; g.rotation.x = Math.sin(t * 1.6 + i) * 0.12 - gait * 0.35; }); }, dispose: done(root, mat) };
}
