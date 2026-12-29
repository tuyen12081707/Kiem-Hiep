import * as THREE from 'three';
import { clamp01 } from '../core/math';
import { fxMaterial } from '../engine/materials';
import { SHAPES } from './formShapes';

export type FormId = keyof typeof SHAPES;
/** Thứ tự này đi qua mạng: chỉ thêm vào cuối. */
export const FORMS = Object.keys(SHAPES) as readonly FormId[];
type V3 = THREE.Vector3;
/** Ai đang giữ hình này bên mình: hình đi theo người đó. */
export interface Bearer { renderPos: V3 }
interface Live { mesh: THREE.Mesh; u: Record<string, THREE.IUniform>; on: boolean; hold: boolean; turn: number; id: FormId; t: number; dur: number; a: V3; b: V3; size: number; yaw: number; dist: number; who: Bearer | null; k: number; quit: number }
/** pale: màu thứ hai. bend: kiểu uốn trong vertex shader (1 lượn sóng, 2 vỗ cánh, 3 lửa phất, 4 quét trễ). follow: đi theo người ra chiêu. */
interface Style { pale: number; bend?: 1 | 2 | 3 | 4; follow?: true; play(f: Live, me: Forms): void }

const VERTEX = /* glsl */ `
attribute float aK; attribute vec3 aBud; uniform float uTime,uSeed,uOpen,uBend,uWave; varying vec2 vUv; varying vec3 vWPos; varying vec3 vN; varying float vK;
void main(){ vUv=uv; vK=aK; vec3 P=mix(aBud,position,uOpen), n=normal;
  if(uBend>3.5){ float r=length(P.xz), a=uWave*r*r; mat2 m=mat2(cos(a),sin(a),-sin(a),cos(a)); P.xz=m*P.xz; n.xz=m*n.xz; }
  else if(uBend>2.5){ float h=max(P.y+.5,0.); P.x+=sin(P.y*5.-uTime*11.+uSeed)*.07*h; P.z+=cos(P.y*4.-uTime*9.+uSeed)*.05*h; }
  else if(uBend>1.5){ float w=abs(P.x); P.y+=sin(uTime*uWave+uSeed)*w*w*.34; }
  else if(uBend>.5){ float s=uWave+P.z, far=smoothstep(.5,4.,s); P.y+=sin(s*1.02)*.95+.35-max(1.6-s,0.)*2.2; P.x+=sin(s*.95)*1.15*far; }
  vec4 w=modelMatrix*vec4(P,1.); vWPos=w.xyz; vN=normalize(mat3(modelMatrix)*n); gl_Position=projectionMatrix*viewMatrix*w; }`;
const HEAD = 'uniform vec3 uCol,uPale; uniform float uA,uT,uSeed,uGrow; varying float vK;';
/** Phần đặc: tô khối rõ để từ xa vẫn nhận ra hình, viền sáng như linh khí. */
const SOLID = `${HEAD} void main(){ if(vUv.y>uGrow) discard; vec3 V=normalize(cameraPosition-vWPos), N=normalize(vN); if(dot(N,V)<0.) N=-N; float f=pow(1.-abs(dot(N,V)),1.7), lit=.30+.42*max(N.y,0.)+.34*max(dot(N,V),0.);
  vec3 base=uCol, rim=uCol; if(vK>11.5){ float n=fbm2(vec2(vUv.x*26.+uSeed,vUv.y*3.-uTime*2.6)), h=smoothstep(.42,.75,n+vUv.y*.32); base=mix(uCol*(.28+.5*n),uPale,h*h*.8); rim=mix(uCol,uPale,.4); } else if(vK>10.5){ base=vec3(.30,.17,.075); rim=uCol*.6; } else if(vK>9.5) base=vec3(.95,.18,.36); else if(vK>7.5) base=vec3(1.,.66,.2); else if(vK>6.5){ vec2 g=vec2(vUv.x*11.,vUv.y*58.); g.x+=mod(floor(g.y),2.)*.5; base=uCol*(.55+.6*smoothstep(.52,.16,length(fract(g)-.5))); } else if(vK>1.5) base=uCol*.09+.012; else if(vK>.5){ base=uPale; rim=uPale; }
  float edge=uGrow<.995?smoothstep(.05,0.,uGrow-vUv.y):0.; vec3 c=base*lit*1.12+rim*f*.62+vec3(.22)*pow(f,3.)+uPale*edge*.6; float a=uA*.96; gl_FragColor=vec4(c*a,a); }`;
/** Phần mờ: lửa, vệt kéo, quầng, khói. */
const VEIL = `${HEAD} void main(){ float x=abs(vUv.x-.5)*2., y=clamp(vUv.y,0.,1.), a; vec3 c;
  if(vK>8.5){ vec3 V=normalize(cameraPosition-vWPos); float d=abs(dot(normalize(vN),V)), n=fbm3(vWPos*2.1+vec3(uSeed,-uTime*1.6,0.)); a=smoothstep(uT*.95-.12,uT*.95+.2,n+d*.35)*smoothstep(0.,.5,d)*.8; c=mix(uCol*.75,uPale,smoothstep(.45,.85,n+d*.3-uT*.6))*(.45+.55*d); }
  else if(vK>5.5){ if(y>uT) discard; float h=vUv.x*.85+.02; vec3 r=clamp(abs(fract(h+vec3(0.,.67,.33))*6.-3.)-1.,0.,1.); a=pow(1.-y,1.4)*smoothstep(1.,.86,x)*(.5+.5*smoothstep(0.,.06,y)); c=mix(vec3(1.),r,.82)*.95; }
  else if(vK>4.5){ a=pow(1.-y,1.8)*.5; c=mix(uCol,uPale,.35)*.8; }
  else if(vK>3.5){ if(y>uT) discard; float n=fbm2(vec2(vUv.x*4.+uSeed,y*7.-uTime*4.)); a=pow(max(1.-x,0.),.9)*pow(1.-y,1.3)*(.35+.9*n); c=mix(uCol,uPale,.3*(1.-y)+.35*n)*.9; }
  else { float n=fbm2(vec2(vUv.x*3.+uSeed,y*2.4-uTime*3.2)), s=(1.-x)*(1.05-y)*1.9+n*1.1-.95; a=smoothstep(.0,.42,s)*smoothstep(0.,.22,y); c=mix(uCol*.8,uPale,smoothstep(.3,1.05,s)); }
  a*=uA*step(vUv.y,uGrow+.02); gl_FragColor=vec4(c*a,a*.72); }`;
const GLAZE: THREE.ShaderMaterialParameters = { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor };

const ease = (k: number): number => 1 - (1 - clamp01(k)) ** 3, span = (k: number, a: number, b: number): number => clamp01((k - a) / (b - a)), hill = (k: number): number => 4 * k * (1 - k), smooth = (k: number): number => k * k * (3 - 2 * k);
/** Hiện nhanh, tan cuối. */
const fade = (f: Live, inn = 0.06, out = 0.25): number => Math.min(1, f.k / inn, (1 - f.k) / out);
const P = new THREE.Vector3();
/** Hình đứng yên tại chỗ. */
const stand = (f: Live, me: Forms, up = 0.02): void => { f.mesh.position.set(f.a.x, me.ground(f.a.x, f.a.z) + up, f.a.z); f.mesh.rotation.y = f.yaw; };
/** Bay thẳng từ đầu tới cuối đường. Vệt đuôi dài dần theo quãng đã bay, không thò ra sau lưng người phóng. */
const travel = (f: Live, k: number): void => { f.u.uT.value = clamp01((k * f.dist) / (3.2 * f.size)); f.mesh.position.lerpVectors(f.a, f.b, k); f.mesh.rotation.set(-Math.atan2(f.b.y - f.a.y, Math.max(0.01, f.dist)), f.yaw, 0); };
const home = (f: Live): V3 => (f.who ? P.copy(f.who.renderPos).setY(f.who.renderPos.y + 1.1) : P.copy(f.a));
const with_ = (f: Live, up: number): void => { if (f.who) f.mesh.position.copy(f.who.renderPos); else f.mesh.position.copy(f.a); f.mesh.position.y += up; };

const STYLE: Record<FormId, Style> = {
  moon: { pale: 0xfff6d4, play: (f, me) => { travel(f, f.k); f.mesh.position.y = me.skim(f.a, f.mesh.position.x, f.mesh.position.z, 1.15); f.mesh.rotation.x = 0.42; f.mesh.rotation.z = f.b.x * 7 + f.t * 5; f.u.uA.value = fade(f, 0.1, 0.18); } },
  crystal: { pale: 0xeafaff, play: (f, me) => { stand(f, me, -0.06); f.mesh.rotation.y = f.yaw + Math.sin(f.a.x * 9 + f.a.z * 5) * 0.7; const o = ease(f.k / 0.14); f.u.uOpen.value = o * (1 + 0.12 * Math.sin(Math.min(1, f.k / 0.22) * Math.PI)); f.mesh.position.y -= span(f.k, 0.78, 1) * f.size * 0.7; f.u.uA.value = fade(f, 0.03, 0.15); } },
  slit: { pale: 0xffffff, play: (f) => { travel(f, 0); const w = (1 - f.k) ** 1.5; f.mesh.scale.set(f.size * (0.25 + w), f.size * (0.25 + w), f.dist); f.u.uGrow.value = f.k / 0.12; f.u.uA.value = fade(f, 0.02, 0.6); } },
  claw: { pale: 0xffffff, play: (f) => { travel(f, 0.5); f.mesh.rotation.x = 0.35; f.mesh.scale.setScalar(f.size * (0.9 + f.k * 0.25)); f.u.uGrow.value = f.k / 0.3; f.u.uA.value = fade(f, 0.02, 0.5); } },
  gourd: { pale: 0xe8321c, play: (f) => { with_(f, 2.5 + Math.sin(f.k * 9) * 0.06); f.mesh.rotation.set(0, f.yaw + Math.PI, 2.05 * smooth(span(f.k, 0.08, 0.38))); f.u.uGrow.value = 1; f.u.uA.value = fade(f, 0.1, 0.2); }, follow: true },
  echo: { pale: 0xffffff, play: (f) => { with_(f, 0.25); f.mesh.rotation.y = f.t * 3.4; f.mesh.scale.setScalar(f.size * (0.55 + 0.45 * ease(f.k * 2.4)) * (1 + 0.05 * Math.sin(f.t * 22))); f.u.uA.value = fade(f, 0.12, 0.14) * 0.85; }, follow: true },
  arc: { pale: 0xffffff, play: (f) => { with_(f, 0.85); f.mesh.rotation.y = f.yaw - 0.9 + ease(f.k / 0.8) * 8.2; f.mesh.scale.setScalar(f.size * (0.5 + 0.5 * ease(f.k / 0.5))); f.u.uA.value = fade(f, 0.05, 0.4); }, follow: true },
  whirl: { pale: 0xfff2f6, play: (f) => { with_(f, 0.05); f.mesh.rotation.y = f.t * 9.5; f.mesh.scale.setScalar(f.size * (0.65 + 0.35 * ease(f.k * 4))); f.u.uA.value = fade(f, 0.08, 0.2); }, follow: true },
  wolf: { pale: 0xf2fff8, play: (f) => { const k = clamp01(f.k / 0.72); travel(f, k); f.mesh.position.y += hill(k) * 0.9; f.mesh.rotation.x = -0.55 * (1 - 2 * k) * Math.min(1, f.dist / 3); f.u.uA.value = fade(f, 0.08, 0.28); } },
  serpent: { pale: 0xfff4c8, bend: 1, play: (f, me) => { const k = f.k / 0.86, far = f.dist + 4.5 * f.size; P.set(f.a.x + Math.sin(f.yaw) * far * k, 0, f.a.z + Math.cos(f.yaw) * far * k); f.mesh.position.set(P.x, me.ground(P.x, P.z) + 0.5 * f.size, P.z); f.mesh.rotation.set(0, f.yaw, 0); f.u.uWave.value = (far * k) / f.size + 1.2; f.u.uA.value = fade(f, 0.05, 0.2); } },
  spear: { pale: 0xf4fbff, play: (f) => {
    // Bay đi, cắm lại rung nhẹ, rồi quay đầu về tay
    const go = 0.36, stay = 0.62;
    if (f.k < go) { travel(f, f.k / go); f.u.uA.value = Math.min(1, f.k / 0.03); }
    else if (f.k < stay) { travel(f, 1); f.mesh.rotation.x += 0.5; f.mesh.rotation.z = Math.sin(f.t * 60) * 0.06 * (1 - span(f.k, go, stay)); f.u.uA.value = 1; }
    else { const k = span(f.k, stay, 1), h = home(f); f.mesh.rotation.set(0, Math.atan2(h.x - f.b.x, h.z - f.b.z), 0); f.mesh.position.lerpVectors(f.b, h, k * k * 0.4 + k * 0.6); f.u.uA.value = Math.min(1, (1 - k) / 0.1); }
  }, follow: true },
  bloodsea: { pale: 0xff8078, play: (f, me) => { stand(f, me); const k = ease(f.k / 0.75); f.mesh.scale.set(f.size * (0.22 + 0.78 * k), f.size * 0.5 * (0.35 + 0.65 * Math.sin(Math.min(1, f.k / 0.7) * 2.2)) * (1 - span(f.k, 0.7, 1) * 0.75), f.size * (0.22 + 0.78 * k)); f.u.uA.value = fade(f, 0.05, 0.3); } },
  surge: { pale: 0xecfffa, play: (f, me) => { const k = ease(f.k); P.lerpVectors(f.a, f.b, k); f.mesh.position.set(P.x, me.ground(P.x, P.z), P.z); f.mesh.rotation.set(0, f.yaw, 0); f.mesh.scale.set(f.size * (0.7 + 0.4 * k), f.size * 0.85 * Math.sin((0.12 + 0.88 * f.k) * Math.PI) ** 0.6, f.size); f.u.uA.value = fade(f, 0.08, 0.3); } },
  scythe: { pale: 0xf0e4ff, play: (f) => { with_(f, 0.95); f.mesh.rotation.set(0.05, f.yaw - 2.1 + smooth(clamp01(f.k / 0.72)) * 7.2, 0); f.mesh.scale.setScalar(f.size * (0.7 + 0.3 * ease(f.k * 3))); f.u.uA.value = fade(f, 0.06, 0.26); }, follow: true },
  flame: { pale: 0xffffff, bend: 3, play: (f) => { travel(f, f.k * f.k * 0.5 + f.k * 0.5); f.mesh.rotation.x += 1; f.u.uA.value = fade(f, 0.06, 0.12); } },
  icelotus: { pale: 0xf6fdff, play: (f, me) => { stand(f, me); const o = span(f.k, 0, 0.32); f.u.uOpen.value = smooth(o) * (1 + 0.1 * Math.sin(f.t * 3)); f.mesh.scale.setScalar(f.size * (0.4 + 0.6 * ease(f.k / 0.3))); f.mesh.rotation.y = f.yaw + f.t * 0.6; f.u.uA.value = fade(f, 0.06, 0.22); } },
  icepetals: { pale: 0xffffff, play: (f, me) => { stand(f, me, 0.25); f.mesh.scale.setScalar(f.size * (0.3 + 0.9 * ease(f.k))); f.mesh.rotation.y = f.yaw + ease(f.k) * 0.7; f.u.uA.value = fade(f, 0.04, 0.5); } },
  star: { pale: 0xfff3b8, play: (f) => { f.mesh.position.lerpVectors(f.a, f.b, f.k * f.k * 0.6 + f.k * 0.4); f.mesh.rotation.set(0.35, f.yaw, 0); f.u.uA.value = fade(f, 0.1, 0.08); } },
  dipper: { pale: 0xfff3b8, play: (f, me) => { stand(f, me, 0.04); f.u.uGrow.value = f.k / 0.32; f.u.uA.value = fade(f, 0.05, 0.25); } },
  glyph: { pale: 0xa8ffd8, play: (f, me) => {
    // Viết từng nét giữa trời, mặt chữ quay về phía người viết, rồi ngả xuống ấn mạnh
    const y = me.ground(f.a.x, f.a.z), s = Math.sin(f.yaw), c = Math.cos(f.yaw), fall = span(f.k, 0.5, 0.6) ** 2; f.u.uGrow.value = f.k / 0.36;
    f.mesh.position.set(f.a.x - s * 0.4 * (1 - fall), y + 0.16 + (3.5 + 0.35 * span(f.k, 0.36, 0.5)) * (1 - fall), f.a.z - c * 0.4 * (1 - fall)); f.mesh.rotation.set(0.32 + (Math.PI / 2 - 0.32) * fall, f.yaw, 0); f.mesh.scale.setScalar(f.size * (0.72 + 0.28 * fall)); f.u.uA.value = fade(f, 0.05, 0.22);
  } },
  garden: { pale: 0x4cc468, play: (f, me) => { stand(f, me); f.u.uOpen.value = ease(f.k / 0.2) * (1 + 0.06 * Math.sin(f.t * 7)); f.mesh.rotation.y = f.yaw + f.t * 0.5; f.u.uA.value = fade(f, 0.04, 0.2); } },
  roots: { pale: 0x86e658, play: (f, me) => { stand(f, me); f.u.uGrow.value = ease(f.k / 0.26) * 1.01; const g = 1 - 0.1 * Math.abs(Math.sin(f.t * 5.6)) * span(f.k, 0.25, 0.3); f.mesh.scale.set(f.size * g, f.size * (1.02 - span(f.k, 0.82, 1) * 0.9), f.size * g); f.u.uA.value = fade(f, 0.03, 0.12); } },
  firelotus: { pale: 0xffd878, play: (f, me) => { stand(f, me); f.u.uOpen.value = ease(f.k / 0.16); f.mesh.scale.setScalar(f.size * (0.35 + 0.65 * ease(f.k / 0.14))); f.mesh.rotation.y = f.yaw + f.t * 0.8; f.u.uA.value = fade(f, 0.04, 0.3); } },
  shade: { pale: 0xdce6ff, play: (f, me) => { const k = clamp01(f.k / 0.55); P.lerpVectors(f.a, f.b, k * k * 0.5 + k * 0.5); f.mesh.position.set(P.x, me.ground(P.x, P.z) + 0.05, P.z); f.mesh.rotation.set(0, f.yaw, 0); f.u.uA.value = fade(f, 0.12, 0.42); } },
  fist: { pale: 0xfff0c4, play: (f) => { travel(f, ease(f.k / 0.8)); f.mesh.scale.setScalar(f.size * (0.6 + 0.5 * f.k)); f.u.uA.value = fade(f, 0.08, 0.35); } },
  tiger: { pale: 0xfff8ea, play: (f, me) => {
    // Vọt lên từ dưới chân địch, quay mặt nhìn thẳng về người ra quyền, ngoạm một cái rồi tan
    const up = ease(f.k / 0.24), y = me.ground(f.a.x, f.a.z); f.mesh.position.set(f.a.x, y + (0.2 + 1.35 * up) * f.size * 0.72, f.a.z); f.mesh.rotation.set(-0.42 + 0.3 * Math.sin(Math.min(1, f.k / 0.4) * Math.PI), f.yaw + Math.PI, 0); f.mesh.scale.setScalar(f.size * (0.45 + 0.55 * up + 0.12 * f.k)); f.u.uA.value = fade(f, 0.06, 0.35);
  } },
  tail: { pale: 0xd4ffee, bend: 4, play: (f) => { with_(f, 0.35); const k = smooth(clamp01(f.k / 0.7)); f.mesh.rotation.y = f.yaw - 2.8 + k * 6.2; f.u.uWave.value = Math.sin(k * Math.PI) * 1.1; f.mesh.scale.setScalar(f.size * (0.7 + 0.3 * ease(f.k * 4))); f.u.uA.value = fade(f, 0.05, 0.25); }, follow: true },
  arrow: { pale: 0xfff2d8, play: (f) => { travel(f, f.k); f.mesh.position.y += hill(f.k) * f.dist * 0.07; f.mesh.rotation.x -= (1 - 2 * f.k) * 0.28; f.mesh.rotation.z = f.t * 14; f.u.uA.value = fade(f, 0.05, 0.1); } },
  hawk: { pale: 0xfff2dc, bend: 2, play: (f) => {
    // Bổ thẳng tới mục tiêu, xòe cánh ở điểm thấp nhất rồi vút lên
    const hit = 0.52, down = f.k < hit, k = down ? f.k / hit : span(f.k, hit, 1), s = Math.sin(f.yaw), c = Math.cos(f.yaw);
    if (down) { f.mesh.position.lerpVectors(f.a, f.b, k * k * 0.55 + k * 0.45); f.mesh.rotation.set(Math.atan2(f.a.y - f.b.y, f.dist) * (1 - k * 0.45), f.yaw, 0); f.u.uWave.value = 3; }
    else { f.mesh.position.set(f.b.x + s * k * 4.5, f.b.y + k * k * 5.5 + k * 0.6, f.b.z + c * k * 4.5); f.mesh.rotation.set(-0.95 * ease(k * 2), f.yaw, Math.sin(k * 3) * 0.3); f.u.uWave.value = 15; }
    f.u.uA.value = fade(f, 0.08, 0.2);
  } },
  fan: { pale: 0xf2f7ff, play: (f) => {
    const go = 0.28, stay = 0.7;
    if (f.k < go) f.mesh.position.lerpVectors(f.a, f.b, ease(f.k / go)); else if (f.k < stay) f.mesh.position.copy(f.b); else { const k = span(f.k, stay, 1); f.mesh.position.lerpVectors(f.b, home(f), k * k * 0.5 + k * 0.5); }
    f.mesh.position.y += Math.sin(f.t * 9) * 0.05; f.mesh.rotation.set(-0.8, f.yaw, 0); f.mesh.rotateY(f.t * 17); f.u.uA.value = fade(f, 0.05, 0.08);
  }, follow: true },
  foxball: { pale: 0xfff6e6, play: (f) => { f.mesh.position.lerpVectors(f.a, f.b, f.k); f.mesh.position.y += hill(f.k) * Math.min(2.1, 0.8 + f.dist * 0.22); f.mesh.rotation.set(0, f.yaw + Math.PI + Math.sin(f.k * Math.PI) * 0.9, Math.sin(f.k * 6) * 0.3); const q = 1 - 0.28 * Math.max(0, 1 - Math.min(f.k, 1 - f.k) / 0.1); f.mesh.scale.set(f.size * (2 - q), f.size * q, f.size * (2 - q)); f.u.uA.value = 1; } },
  bomb: { pale: 0xffe08a, play: (f, me) => { const k = clamp01(f.k / 0.55); f.mesh.position.lerpVectors(f.a, f.b, k); f.mesh.position.y = Math.max(f.mesh.position.y + hill(k) * 1.9, me.ground(f.b.x, f.b.z) + 0.3 * f.size); f.mesh.rotation.set(k < 1 ? f.t * 9 : 0.2, f.yaw, 0); f.mesh.scale.setScalar(f.size * (1 + (k < 1 ? 0 : 0.14 * Math.sin(f.t * 42)))); f.u.uA.value = Math.min(1, f.k / 0.04); } },
  boom: { pale: 0xffdf90, play: (f, me) => { stand(f, me); f.mesh.scale.setScalar(f.size * (0.25 + 0.85 * ease(f.k * 1.5))); f.mesh.position.y += f.k * 0.5; f.u.uT.value = f.k; f.u.uA.value = fade(f, 0.03, 0.3); } },
  rift: { pale: 0xffe29a, play: (f, me) => { stand(f, me, 0); f.u.uOpen.value = ease(f.k / 0.16) * (1 + 0.14 * Math.sin(Math.min(1, f.k / 0.24) * Math.PI)); f.mesh.position.y -= span(f.k, 0.72, 1) * f.size * 0.6; f.u.uA.value = fade(f, 0.03, 0.18); } },
  viper: { pale: 0xfff4d0, play: (f) => { travel(f, ease(clamp01(f.k / 0.6))); f.u.uT.value = 1; f.mesh.rotation.z = Math.sin(f.b.x * 31 + f.b.z * 17) * 0.5; f.u.uA.value = fade(f, 0.08, 0.36); } },
};

/** Pool chung cho mọi hình của chiêu Q: chừng ấy lưới, mượn hình học theo loại, hai vật liệu cho cả bộ. Đủ chỗ để mỗi hình nằm sẵn trên GPU từ lúc nạp. */
export class Forms {
  readonly group = new THREE.Group();
  private readonly geo = Object.fromEntries(FORMS.map((id) => [id, SHAPES[id]()])) as Record<FormId, THREE.BufferGeometry>;
  private readonly list: Live[] = [];
  constructor(readonly ground: (x: number, z: number) => number) {
    FORMS.forEach((id, i) => {
      const u = { uCol: { value: new THREE.Color() }, uPale: { value: new THREE.Color() }, uA: { value: 0 }, uT: { value: 0 }, uSeed: { value: i * 5.7 }, uGrow: { value: 1 }, uOpen: { value: 1 }, uBend: { value: 0 }, uWave: { value: 0 } };
      const skin = [fxMaterial(SOLID, u, { ...GLAZE, depthWrite: true }), fxMaterial(VEIL, u, GLAZE)];
      for (const m of skin) m.vertexShader = VERTEX;
      const mesh = new THREE.Mesh(this.geo[id], skin);
      mesh.visible = false; mesh.frustumCulled = false; mesh.renderOrder = 6; mesh.rotation.order = 'YXZ';
      this.group.add(mesh);
      this.list.push({ mesh, u, on: false, hold: false, turn: 0, id, t: 0, dur: 1, a: new THREE.Vector3(), b: new THREE.Vector3(), size: 1, yaw: 0, dist: 1, who: null, k: 0, quit: 0 });
    });
  }
  /** Độ cao của thứ lướt là là theo dốc, cách đất `up`. Phóng từ trên không thì hạ dần xuống trong hai mét đầu. Hình và chỗ trúng đòn cùng lấy ở đây nên luôn khớp nhau. */
  skim(a: V3, x: number, z: number, up: number): number { return this.ground(x, z) + up + (a.y - this.ground(a.x, a.z) - up) * Math.max(0, 1 - Math.hypot(x - a.x, z - a.z) / 2); }
  private begin(id: FormId, size: number, dur: number, c: THREE.Color): Live {
    // Ưu tiên lưới đang nghỉ, hết thì lấy hình sắp tan nhất
    const f = this.list.find((x) => !x.on && x.id === id) ?? this.list.find((x) => !x.on) ?? this.list.reduce((p, q) => (!q.hold && (p.hold || q.k > p.k) ? q : p)), s = STYLE[id];
    f.on = true; f.hold = false; f.turn++; f.id = id; f.t = 0; f.k = 0; f.quit = 0; f.dur = dur; f.size = size; f.who = null;
    f.mesh.geometry = this.geo[id]; f.mesh.scale.setScalar(size); f.mesh.rotation.set(0, 0, 0); f.mesh.visible = false;
    (f.u.uCol.value as THREE.Color).copy(c); (f.u.uPale.value as THREE.Color).set(s.pale);
    f.u.uA.value = 0; f.u.uT.value = 1; f.u.uGrow.value = 1; f.u.uOpen.value = 1; f.u.uBend.value = s.bend ?? 0; f.u.uWave.value = 0;
    return f;
  }
  /** Diễn trọn một hình từ `from` tới `to` (hình đứng yên thì `to` là hướng nhìn). Hàm này được `Mirror` bọc lại để người khác cũng thấy. Trả về hàm làm hình tan sớm. */
  show(id: FormId, from: V3, to: V3, size: number, dur: number, c: THREE.Color, who: Bearer | null = null): () => void {
    const f = this.begin(id, size, dur, c);
    f.a.copy(from); f.b.copy(to); f.dist = Math.hypot(to.x - from.x, to.z - from.z); f.yaw = f.dist > 1e-3 ? Math.atan2(to.x - from.x, to.z - from.z) : 0; f.who = STYLE[id].follow ? who : null;
    STYLE[id].play(f, this);
    const mine = f.turn;
    return () => { if (f.turn === mine && !f.quit) f.quit = 0.14; };
  }
  /** Chỉ báo cho máy khác, máy mình đã có hình do nơi khác lái. */
  tell(_id: FormId, _from: V3, _to: V3, _size: number, _dur: number, _c: THREE.Color): void {}
  /** Giữ một hình để tự lái, cùng cách dùng với lá phù. */
  hold(id: FormId, size: number, c: THREE.Color): { set(p: V3, yaw: number, roll: number): void; end(): void } {
    const f = this.begin(id, size, 1, c), mine = f.turn;
    f.hold = true; f.u.uA.value = 1;
    return { set: (p, yaw, roll) => { if (f.turn === mine) { f.mesh.visible = true; f.mesh.position.copy(p); f.mesh.rotation.set(0, yaw, roll); } }, end: () => { if (f.turn === mine) this.off(f); } };
  }
  private off(f: Live): void { f.on = false; f.hold = false; f.turn++; f.who = null; f.mesh.visible = false; }
  clear(): void { for (const f of this.list) if (f.on) this.off(f); }
  update(dt: number): void {
    for (const f of this.list) {
      if (!f.on) continue;
      f.t += dt;
      if (f.hold) continue;
      f.k = f.t / f.dur;
      if (f.k >= 1) { this.off(f); continue; }
      f.mesh.visible = true;
      STYLE[f.id].play(f, this);
      f.u.uA.value = clamp01(f.u.uA.value as number) * (f.quit ? f.quit / 0.14 : 1);
      if (f.quit && (f.quit -= dt) <= 0) this.off(f);
    }
  }
}
