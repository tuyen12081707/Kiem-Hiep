import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { clamp01 } from '../core/math';
import { fxMaterial } from '../engine/materials';
import { Forms } from './Forms';
import { birdGeometry, foxGeometry, dragonGeometry, lotusGeometry, shardGeometry } from './shapes';
import { Showpieces, type ShowId } from './Showpiece';

/** Vừa phát sáng vừa che bớt nền phía sau, nên chiêu vẫn rõ màu giữa cảnh sáng thay vì cháy trắng. */
const GLAZE: THREE.ShaderMaterialParameters = { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor };
const DOWN = new THREE.Vector3(0, -1, 0);
/** Chèn đoạn uốn lượn vào vertex shader chung. P là đỉnh trước khi biến đổi. */
const WAVY = (vs: string, body: string): string => vs.replace('void main(){', 'uniform float uSeed,uTime; void main(){').replace('vUv=uv;', `vUv=uv; vec3 P=position; ${body}`).replaceAll('vec4(position,1.)', 'vec4(P,1.)').replaceAll('vec4(position,1.0)', 'vec4(P,1.0)');
const SWARM = 96, BOLT_PTS = 26, BOLT_ARMS = 4;

interface Sword { state: 'free' | 'held' | 'fly' | 'fade'; t: number; dur: number; delay: number; scale: number; from: THREE.Vector3; to: THREE.Vector3; pos: THREE.Vector3; dir: THREE.Vector3; color: THREE.Color; hit: ((p: THREE.Vector3) => void) | null }
interface Fx { mesh: THREE.Mesh; u: Record<string, THREE.IUniform>; t: number; dur: number; hold: boolean }
interface Bolt { mesh: THREE.Mesh; u: Record<string, THREE.IUniform>; a: THREE.Vector3; b: THREE.Vector3; w: number; t: number; dur: number; next: number }
/** Hiệu ứng giữ lâu: tự cập nhật vị trí rồi gọi end() để tắt dần. */
export interface Held { set(x: number, y: number, z: number, scale?: number): void; end(): void }

/** Kiếm Trung Quốc: lưỡi vát nhọn, chắn kiếm cánh nhạn, tua. Mũi hướng -Y. uv.x: 0 thân, 1 chuôi, 2 vệt sáng kéo phía sau. */
function swordGeometry(): THREE.BufferGeometry {
  const tag = (g: THREE.BufferGeometry, k: number): THREE.BufferGeometry => { const n = g.toNonIndexed(), uv = n.attributes.uv as THREE.BufferAttribute, p = n.attributes.position; for (let i = 0; i < uv.count; i++) uv.setXY(i, k, clamp01((p.getY(i) + 0.05) / 1.9)); return n; };
  const tip = tag(new THREE.CylinderGeometry(0.066, 0.001, 0.3, 4).scale(1, 1, 0.24).translate(0, 0.15, 0), 0), blade = tag(new THREE.CylinderGeometry(0.078, 0.066, 1.2, 4).scale(1, 1, 0.24).translate(0, 0.9, 0), 0);
  const guard = tag(new THREE.CylinderGeometry(0.02, 0.17, 0.1, 4).scale(1, 1, 0.4).translate(0, 1.53, 0), 1), grip = tag(new THREE.CylinderGeometry(0.028, 0.032, 0.32, 6).translate(0, 1.74, 0), 1), knob = tag(new THREE.SphereGeometry(0.05, 8, 6).translate(0, 1.93, 0), 1);
  const trail = [0, Math.PI / 2].map((r) => { const g = new THREE.PlaneGeometry(0.3, 3.2).toNonIndexed(), uv = g.attributes.uv as THREE.BufferAttribute; for (let i = 0; i < uv.count; i++) uv.setXY(i, 2 + uv.getX(i), uv.getY(i)); return g.translate(0, 2.3, 0).rotateY(r); });
  return mergeGeometries([tip, blade, guard, grip, knob, ...trail]);
}
/** Bàn tay úp xuống, các ngón hướng +Z. */
function handGeometry(): THREE.BufferGeometry {
  const cap = (r: number, l: number, x: number, z: number, yaw: number, pitch: number): THREE.BufferGeometry => new THREE.CapsuleGeometry(r, l, 5, 12).rotateX(Math.PI / 2).translate(0, 0, l / 2).rotateX(pitch).rotateY(yaw).translate(x, 0, z).toNonIndexed();
  const parts = [new THREE.SphereGeometry(0.52, 24, 14).scale(1, 0.36, 1.06).toNonIndexed(), new THREE.SphereGeometry(0.24, 14, 10).scale(1, 0.8, 1.5).translate(-0.36, -0.07, -0.05).toNonIndexed(), new THREE.SphereGeometry(0.34, 20, 12).scale(1, 0.55, 0.8).translate(0, -0.06, -0.42).toNonIndexed()];
  for (const [x, l, y] of [[-0.33, 0.6, -0.12], [-0.115, 0.74, -0.03], [0.1, 0.68, 0.06], [0.31, 0.5, 0.17]]) { parts.push(cap(0.105, l * 0.55, x, 0.42, y, 0.04)); parts.push(cap(0.094, l * 0.6, x + Math.sin(y) * l * 0.66, 0.42 + Math.cos(y) * l * 0.66, y, 0.3)); }
  parts.push(cap(0.115, 0.3, -0.42, 0.02, -0.85, 0.12), cap(0.1, 0.22, -0.66, 0.23, -0.5, 0.25));
  return mergeGeometries(parts);
}

const RUNE = /* glsl */ `
  float seg(vec2 p,vec2 a,vec2 b){ vec2 q=p-a,d=b-a; return length(q-d*clamp(dot(q,d)/dot(d,d),0.,1.)); }
  float line(float d,float w){ return smoothstep(w,w*.25,d); }
  // Chữ triện: vài nét ngẫu nhiên theo từng ô, đủ giống phù văn khi nhìn từ xa
  float glyph(vec2 p,float id){ float g=1e3; for(int i=0;i<5;i++){ float k=float(i); vec2 a=floor(vec2(h12(vec2(id,k)),h12(vec2(id,k+7.)))*3.)-1., b=floor(vec2(h12(vec2(id,k+13.)),h12(vec2(id,k+23.)))*3.)-1.; if(a==b)b.x=-a.x+.5; if(i%2==0)b.y=a.y; else b.x=a.x; g=min(g,seg(p,a*.6,b*.6)); } return line(g,.16); }
  float band(vec2 p,float r,float w,float n,float spin,float seed){ float a=(atan(p.y,p.x)+spin)/6.28318*n, l=length(p); vec2 q=vec2((fract(a)-.5)*6.28318*r/n,l-r)/w*1.35; return abs(l-r)<w?glyph(q,floor(mod(a,n))+seed):0.; }`;

/** Hiệu ứng pháp thuật: trận đồ, lôi điện, cột sáng, màn chắn, linh kiếm hàng loạt, đại thủ ấn, phù lục. Tất cả dựng sẵn trước warmUp(). */
export class SpellFx {
  readonly group = new THREE.Group();
  readonly shows = new Showpieces();
  /** Hình khối của chiêu Q từng nhân vật. */ readonly forms: Forms;
  private readonly swarm: THREE.InstancedMesh;
  private readonly swords: Sword[] = [];
  private readonly runes: Fx[] = [];
  private readonly pillars: Fx[] = [];
  private readonly domes: Fx[] = [];
  private readonly bolts: Bolt[] = [];
  private readonly papers: Fx[] = [];
  private readonly lotuses: Fx[] = [];
  private readonly shards: Fx[] = [];
  private readonly dragons: Fx[] = [];
  private readonly birds: Fx[] = [];
  private readonly foxes: Fx[] = [];
  private readonly hand: Fx;
  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly s = new THREE.Vector3();
  private readonly v = new THREE.Vector3();
  private readonly eye = new THREE.Vector3();
  /** ground: độ cao mặt đất, để trận đồ ôm theo địa hình. */
  constructor(scene: THREE.Scene, private readonly ground: (x: number, z: number) => number) {
    this.forms = new Forms(ground);
    scene.add(this.group, this.shows.group, this.forms.group);
    const mat = fxMaterial(/* glsl */ `varying vec3 vC; void main(){ vec3 V=normalize(cameraPosition-vWPos); float f=pow(1.-abs(dot(normalize(vN),V)),1.4);
      if(vUv.x>1.5){ float x=abs(vUv.x-2.5)*2., y=clamp(vUv.y,0.,1.); float a=pow(max(1.-x,0.),2.5)*pow(1.-y,1.8)*(.55+.6*vn2(vec2(x*5.,y*7.-uTime*9.))); gl_FragColor=vec4(vC*a*.8,a*.4); return; }
      float edge=vUv.x<.5?.55+.45*smoothstep(.0,.5,vUv.y):.35; vec3 c=vC*(edge*.8+f*.75)+vec3(.35,.4,.4)*(pow(f,3.)+.35*edge)*(1.-step(.5,vUv.x)); gl_FragColor=vec4(c,.88); }`, {}, { ...GLAZE });
    mat.vertexShader = mat.vertexShader.replace('varying vec3 vN;', 'varying vec3 vN; varying vec3 vC;').replace('vUv=uv;', `vUv=uv; vC=vec3(1.);
      #ifdef USE_INSTANCING_COLOR
        vC=instanceColor;
      #endif
      `);
    this.swarm = new THREE.InstancedMesh(swordGeometry(), mat, SWARM);
    this.swarm.frustumCulled = false;
    this.swarm.renderOrder = 7;
    this.m.makeScale(0, 0, 0);
    for (let i = 0; i < SWARM; i++) {
      this.swarm.setMatrixAt(i, this.m);
      this.swarm.setColorAt(i, new THREE.Color());
      this.swords.push({ state: 'free', t: 0, dur: 1, delay: 0, scale: 1, from: new THREE.Vector3(), to: new THREE.Vector3(), pos: new THREE.Vector3(), dir: DOWN.clone(), color: new THREE.Color(), hit: null });
    }
    this.group.add(this.swarm);

    const pool = (list: Fx[], n: number, geo: () => THREE.BufferGeometry, frag: string, order = 4, opts: THREE.ShaderMaterialParameters = GLAZE): void => {
      for (let i = 0; i < n; i++) {
        const u = { uCol: { value: new THREE.Color() }, uT: { value: 0 }, uA: { value: 0 }, uSeed: { value: i * 17.3 }, uR: { value: 1 } };
        const mesh = new THREE.Mesh(geo(), fxMaterial(`uniform vec3 uCol; uniform float uT,uA,uSeed,uR; ${frag}`, u, opts));
        mesh.visible = false; mesh.renderOrder = order; mesh.frustumCulled = false;
        this.group.add(mesh);
        list.push({ mesh, u, t: 0, dur: 1, hold: false });
      }
    };
    // Trận đồ: hai vành phù văn quay ngược nhau, sao tám cánh và bát quái ở tâm
    pool(this.runes, 6, () => new THREE.PlaneGeometry(2, 2, 14, 14).rotateX(-Math.PI / 2), `${RUNE}
      void main(){ vec2 p=(vUv-.5)*2.; float l=length(p), a=atan(p.y,p.x), s=uTime*.35+uSeed, w=1./max(1.,uR*.28); if(l>1.) discard;
        float g=line(abs(l-.975),.022*w)+line(abs(l-.775),.014*w)+line(abs(l-.735),.008*w)+line(abs(l-.50),.010*w)+line(abs(l-.24),.012*w);
        g+=band(p,.875,.075,28.,s,uSeed)*.95+band(p,.62,.075,16.,-s*1.6,uSeed+40.)*.8;
        for(int k=0;k<2;k++){ float o=-s*.8+float(k)*.7854; for(int i=0;i<4;i++){ float q=o+float(i)*1.5708; g+=line(seg(p,vec2(cos(q),sin(q))*.735,vec2(cos(q+1.5708),sin(q+1.5708))*.735),.009)*.55; } }
        vec2 y=mat2(cos(s),-sin(s),sin(s),cos(s))*p/.235; float yy=length(y)<1.?1.:0., d1=length(y-vec2(0.,.5)), d2=length(y+vec2(0.,.5)); float half_=y.x>0.?1.:0.; if(d1<.5)half_=1.; if(d2<.5)half_=0.; if(d1<.16)half_=0.; if(d2<.16)half_=1.;
        float open=smoothstep(uT*1.15,uT*1.15-.12,l), glow=exp(-abs(l-.8)*7.)*.30+.10*(1.-l); float v=(g+yy*half_*.75*w*w)*open; float n=.7+.5*vn2(p*6.+uTime);
        gl_FragColor=vec4((uCol*(min(v,1.2)*1.15+glow*.45*open)*n+vec3(.8)*pow(min(v,1.),3.)*.12)*uA,(min(v,1.)*.6+.34*open*smoothstep(1.,.8,l))*uA); }`, 3, { ...GLAZE, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 });
    // Cột linh khí
    pool(this.pillars, 8, () => new THREE.CylinderGeometry(1, 1, 1, 28, 1, true).translate(0, 0.5, 0), `void main(){ vec3 V=normalize(cameraPosition-vWPos); float f=abs(dot(normalize(vN),V)), y=clamp(vUv.y,0.,1.);
      float n=fbm2(vec2(vUv.x*14.,y*3.-uTime*5.)); float a=pow(f,1.6)*pow(1.-y,1.25)*(.35+1.1*n)*uA; gl_FragColor=vec4((uCol*.8+vec3(.22)*pow(f,6.))*a,a*.45); }`, 6);
    // Màn chắn, vực kiếm, quầng nổ
    pool(this.domes, 5, () => new THREE.SphereGeometry(1, 40, 24), `void main(){ vec3 V=normalize(cameraPosition-vWPos);
      if(uSeed<0.){ // Kiếm vực: cả vòm hóa thành trời đêm hư không, sao trôi chậm
        vec2 g=vec2(vUv.x*90.+uTime*.25,vUv.y*46.), id=floor(g), q=fract(g)-.5; float st=step(.9,h12(id))*smoothstep(.22,.0,length(q))*(.5+.5*sin(uTime*3.+h12(id+9.)*40.)); float neb=fbm2(vec2(vUv.x*7.+uTime*.05,vUv.y*6.-uTime*.04)), rise=smoothstep(.48,.6,vUv.y);
        gl_FragColor=vec4((vec3(.012,.008,.045)+uCol*pow(neb,2.2)*.42+uCol*(1.-rise)*.5+vec3(.9,.85,1.)*st)*uA,.86*uA); return; }
      float f=pow(1.-abs(dot(normalize(vN),V)),2.6); vec2 g=vec2(vUv.x*26.,vUv.y*15.); g.x+=mod(floor(g.y),2.)*.5; vec2 c=abs(fract(g)-.5); float hex=smoothstep(.40,.49,max(c.x,c.y));
      float n=fbm2(vec2(vUv.x*9.+uTime*.4,vUv.y*7.-uTime*.6)), w=smoothstep(.09,0.,abs(fract(vUv.y*2.-uTime*.35)-.5)); float a=(f*(.7+n)+hex*(.05+.35*f)*smoothstep(.35,.7,n)+w*.12*f)*uA; gl_FragColor=vec4(uCol*a*.8,a*.5); }`, 6);
    // Lá phù: giấy vàng, chữ son
    pool(this.papers, 8, () => new THREE.PlaneGeometry(0.42, 0.94, 1, 6), `${RUNE} void main(){ vec2 p=(vUv-.5)*vec2(2.,4.6); float e=max(abs(vUv.x-.5)*2.,abs(vUv.y-.5)*2.); float in_=0.; for(int i=0;i<3;i++) in_=max(in_,glyph((p-vec2(0.,(float(i)-1.)*1.35))*1.35,uSeed+float(i)*3.));
      in_=max(in_,smoothstep(.05,.02,abs(e-.86))); vec3 c=mix(vec3(.80,.52,.13),vec3(.55,.02,.01),in_)+uCol*(in_*.35+.06+.06*sin(uTime*18.+uSeed)); gl_FragColor=vec4(c*uA,uA); }`, 7);
    // Sen, băng thứ, rồng, phượng của các bí kỹ
    pool(this.lotuses, 3, lotusGeometry, `void main(){ float y=clamp(vUv.y,0.,1.), rim=smoothstep(.28,.5,abs(vUv.x-.5)); float vein=.75+.25*sin(vUv.x*42.); vec3 V=normalize(cameraPosition-vWPos); float f=pow(1.-abs(dot(normalize(vN),V)),1.5);
      vec3 c=uCol*(.28+.6*y+.45*rim+.3*f)*vein+vec3(.32,.22,.1)*pow(1.-y,3.); float a=(.5+.4*rim+.2*f)*uA; gl_FragColor=vec4(c*a,a); }`, 6);
    pool(this.shards, 12, shardGeometry, `void main(){ vec3 V=normalize(cameraPosition-vWPos), N=normalize(vN); float f=pow(1.-abs(dot(N,V)),1.6), y=clamp(vUv.y,0.,1.); float n=vn2(vec2(vUv.x*9.,vWPos.y*3.+uSeed)); vec3 c=uCol*(.22+.5*f+.35*n*y)+vec3(.5,.6,.65)*(pow(f,3.)*.7+step(.86,n)*.25); float a=(.62+.3*f)*uA; gl_FragColor=vec4(c*a,a); }`, 5);
    pool(this.dragons, 2, dragonGeometry, `void main(){ vec3 V=normalize(cameraPosition-vWPos), N=normalize(vN); float f=pow(1.-abs(dot(N,V)),1.5), t=clamp(vUv.y,0.,1.); vec2 g=vec2(vUv.x*11.,t*62.); g.x+=mod(floor(g.y),2.)*.5; vec2 q=fract(g)-.5; float scale=vUv.x<.95?smoothstep(.5,.2,length(q)):.6;
      float horn=step(1.5,vUv.x), lit=.35+.4*max(N.y,0.); vec3 c=mix(uCol*(.24+.42*scale*lit+.62*f),vec3(1.,.72,.3)*(.42+.4*f),horn); float a=(.86-.3*t)*smoothstep(1.,.86,t)*uA; gl_FragColor=vec4(c*a,a); }`, 6);
    for (const d of this.dragons) { const m = d.mesh.material as THREE.ShaderMaterial; m.vertexShader = WAVY(m.vertexShader, 'float k=max(-position.z,0.); P.x+=sin(k*1.15-uTime*7.+uSeed)*.62*smoothstep(.2,2.2,k); P.y+=cos(k*.95-uTime*5.5)*.42*smoothstep(.2,2.4,k);'); }
    pool(this.birds, 13, birdGeometry, `void main(){ float body=step(1.,vUv.x), y=clamp(vUv.y,0.,1.); float barb=.6+.4*smoothstep(.12,.4,abs(fract(vUv.x*11.+y*.8)-.5)); float n=fbm2(vec2(vUv.x*5.,y*5.+uTime*3.)); float a=mix((.35+.65*y)*barb*(.6+.7*n),.95,body)*uA; vec3 c=uCol*(.4+.5*y)+vec3(.42,.3,.12)*pow(max(y,body),3.); gl_FragColor=vec4(c*a,a*.85); }`, 7);
    // Hồ ly ánh linh khí: viền sáng, đuôi tan thành khói
    pool(this.foxes, 10, foxGeometry, `void main(){ vec3 V=normalize(cameraPosition-vWPos), N=normalize(vN); float f=pow(1.-abs(dot(N,V)),1.4), y=clamp(vUv.y,0.,1.), eye=step(1.,vUv.x), n=fbm2(vec2(vWPos.x*5.+uSeed,vWPos.y*5.-uTime*2.)); float a=mix(smoothstep(.0,.5,y+n*.5-.12)*(.5+.5*f),1.,eye)*uA; vec3 c=mix(uCol*(.32+.95*f+.3*n*(1.-y))+vec3(.1)*max(N.y,0.),vec3(1.2,1.1,.8),eye); gl_FragColor=vec4(c*a,a*.9); }`, 6);
    for (const d of this.foxes) { const m = d.mesh.material as THREE.ShaderMaterial; m.vertexShader = WAVY(m.vertexShader, 'float back=max(-P.z-.15,0.), run=uTime*13.+uSeed; P.x+=sin(run*.6-back*4.)*.16*back; P.y+=sin(run-P.z*2.6)*.07*step(-.1,P.y)+(P.y<-.02?sin(run+P.z*5.)*.1:0.);'); }
    for (const d of this.birds) { const m = d.mesh.material as THREE.ShaderMaterial; m.vertexShader = WAVY(m.vertexShader, 'float wing=abs(P.x), flap=sin(uTime*11.+uSeed); P.y+=wing*wing*.75*flap; P.x*=1.-.16*wing*abs(flap);'); }
    const hands: Fx[] = [];
    pool(hands, 1, handGeometry, `void main(){ vec3 V=normalize(cameraPosition-vWPos), N=normalize(vN); float f=pow(1.-abs(dot(N,V)),1.7); float n=fbm3(vWPos*1.6+vec3(0.,uTime*1.4,0.)); float ln=smoothstep(.05,.0,abs(n-.5))*.8;
      float lit=.25+.35*max(N.y,0.)+.3*max(-N.y,0.); gl_FragColor=vec4((uCol*(lit*.75+f*.75+ln*.6)+vec3(.35,.3,.2)*pow(f,4.))*uA,(.62+.3*f)*uA); }`, 6);
    this.hand = hands[0];

    const idx: number[] = [], per = BOLT_PTS * 2;
    for (let a = 0; a < BOLT_ARMS; a++) for (let i = 0; i < BOLT_PTS - 1; i++) { const o = a * per + i * 2; idx.push(o, o + 1, o + 2, o + 2, o + 1, o + 3); }
    for (let i = 0; i < 12; i++) {
      const g = new THREE.BufferGeometry(), n = per * BOLT_ARMS, uv = new Float32Array(n * 2);
      for (let k = 0; k < n; k++) { uv[k * 2] = k % 2; uv[k * 2 + 1] = (Math.floor(k / 2) % BOLT_PTS) / (BOLT_PTS - 1); }
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage));
      g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 3).fill(0.577), 3));
      g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
      g.setIndex(idx);
      const u = { uCol: { value: new THREE.Color() }, uA: { value: 0 } };
      const mesh = new THREE.Mesh(g, fxMaterial(`uniform vec3 uCol; uniform float uA; void main(){ float x=abs(vUv.x-.5)*2.; float core=smoothstep(.17,.04,x), halo=pow(max(1.-x,0.),2.6); gl_FragColor=vec4((uCol*halo*.75+vec3(1.)*core*1.7+uCol*core)*uA,(core*.9+halo*.4)*uA); }`, u, GLAZE));
      mesh.visible = false; mesh.frustumCulled = false; mesh.renderOrder = 8;
      this.group.add(mesh);
      this.bolts.push({ mesh, u, a: new THREE.Vector3(), b: new THREE.Vector3(), w: 0.3, t: 0, dur: 0.3, next: 0 });
    }
  }

  // ───────────── Linh kiếm ─────────────
  /** Lấy một linh kiếm để tự điều khiển. -1 nếu đã hết. */
  take(c: THREE.Color): number {
    const i = this.swords.findIndex((s) => s.state === 'free');
    if (i < 0) return -1;
    const s = this.swords[i];
    s.state = 'held'; s.scale = 0; s.hit = null; s.color.copy(c);
    return i;
  }
  pose(i: number, pos: THREE.Vector3, tip: THREE.Vector3, scale = 1): void {
    const s = this.swords[i];
    if (!s || s.state !== 'held') return;
    s.pos.copy(pos); s.dir.copy(tip).normalize(); s.scale = scale;
  }
  /** Phóng kiếm tới đích; i < 0 thì tạo kiếm mới tại `from`. onHit luôn được gọi, kể cả khi hết kiếm để vẽ. */
  launch(i: number, from: THREE.Vector3 | null, to: THREE.Vector3, dur: number, c: THREE.Color, onHit: ((p: THREE.Vector3) => void) | null, delay = 0, scale = 1): void {
    const k = i >= 0 && this.swords[i].state === 'held' ? i : this.take(c);
    if (k < 0) { onHit?.(to); return; }
    const s = this.swords[k];
    if (from) s.pos.copy(from);
    s.from.copy(s.pos); s.to.copy(to); s.hit = onHit; s.t = -delay; s.dur = dur; s.scale = scale; s.state = 'fly';
    s.dir.subVectors(s.to, s.from).normalize();
  }
  drop(i: number): void { const s = this.swords[i]; if (s && s.state !== 'free') { s.state = 'fade'; s.t = 0; s.hit = null; } }

  // ───────────── Hình vẽ ─────────────
  private begin(list: Fx[], c: THREE.Color, dur: number, hold: boolean): Fx {
    const f = list.find((x) => !x.mesh.visible) ?? list.reduce((a, b) => (a.t / a.dur > b.t / b.dur && !a.hold ? a : b));
    f.t = 0; f.dur = dur; f.hold = hold; f.mesh.visible = true; f.mesh.userData.id = (f.mesh.userData.id ?? 0) + 1;
    (f.u.uCol.value as THREE.Color).copy(c);
    f.u.uA.value = 0;
    return f;
  }
  private handle(f: Fx, place: (x: number, y: number, z: number, scale?: number) => void): Held {
    const id = f.mesh.userData.id;
    return { set: (x, y, z, s) => { if (f.mesh.userData.id === id) place(x, y, z, s); }, end: () => { if (f.mesh.userData.id === id && f.hold) { f.hold = false; f.t = f.dur * 0.7; } } };
  }
  /** Trận đồ trên mặt đất, lưới uốn theo địa hình. dur = 0 nghĩa là giữ tới khi gọi end(). */
  rune(x: number, z: number, radius: number, c: THREE.Color, dur = 0): Held {
    const f = this.begin(this.runes, c, dur || 1.2, dur === 0);
    f.u.uR.value = radius;
    const p = f.mesh.geometry.attributes.position as THREE.BufferAttribute, uv = f.mesh.geometry.attributes.uv;
    const place = (px: number, _y: number, pz: number, r = radius): void => {
      const y0 = this.ground(px, pz);
      for (let i = 0; i < p.count; i++) { const lx = (uv.getX(i) - 0.5) * 2 * r, lz = (0.5 - uv.getY(i)) * 2 * r; p.setXYZ(i, lx, this.ground(px + lx, pz + lz) - y0 + 0.07, lz); }
      p.needsUpdate = true;
      f.mesh.position.set(px, y0, pz);
    };
    place(x, 0, z);
    return this.handle(f, place);
  }
  /** Trận đồ dựng đứng giữa không trung, hướng về yaw. */
  sigil(p: THREE.Vector3, yaw: number, radius: number, c: THREE.Color, dur: number): void {
    const f = this.begin(this.runes, c, dur, false), a = f.mesh.geometry.attributes.position as THREE.BufferAttribute, uv = f.mesh.geometry.attributes.uv, s = Math.sin(yaw), k = Math.cos(yaw);
    f.u.uR.value = radius;
    for (let i = 0; i < a.count; i++) { const lx = (uv.getX(i) - 0.5) * 2 * radius, ly = (uv.getY(i) - 0.5) * 2 * radius; a.setXYZ(i, lx * k, ly, -lx * s); }
    a.needsUpdate = true;
    f.mesh.position.copy(p);
  }
  pillar(x: number, y: number, z: number, radius: number, height: number, c: THREE.Color, dur = 0.6): void {
    const f = this.begin(this.pillars, c, dur, false);
    f.mesh.position.set(x, y, z); f.mesh.scale.set(radius, height, radius);
  }
  /** Quả cầu linh lực. night: vòm trời đêm bao trùm kiếm vực. */
  dome(x: number, y: number, z: number, radius: number, c: THREE.Color, dur = 0, night = false): Held {
    const f = this.begin(this.domes, c, dur || 1.2, dur === 0);
    f.u.uSeed.value = night ? -1 : 1;
    const place = (px: number, py: number, pz: number, r = radius): void => { f.mesh.position.set(px, py, pz); f.mesh.scale.setScalar(r); };
    place(x, y, z);
    return this.handle(f, place);
  }
  /** Lá phù giữ trên tay hoặc đang bay. */
  paper(c: THREE.Color): { set(p: THREE.Vector3, yaw: number, roll: number): void; end(): void } {
    const f = this.begin(this.papers, c, 0.3, true), id = f.mesh.userData.id;
    return { set: (p, yaw, roll) => { if (f.mesh.userData.id === id) { f.mesh.position.copy(p); f.mesh.rotation.set(-0.5, yaw, roll, 'YXZ'); } }, end: () => { if (f.mesh.userData.id === id) f.mesh.visible = false; } };
  }
  /** Linh thú nhỏ do nơi khác lái đi, cùng cách dùng với lá phù. */
  beast(kind: 'fox' | 'bird', c: THREE.Color, size: number): { set(p: THREE.Vector3, yaw: number, roll: number): void; end(): void } {
    const f = this.begin(kind === 'fox' ? this.foxes : this.birds, c, 0.3, true), id = f.mesh.userData.id;
    f.mesh.userData.path = null; f.mesh.scale.setScalar(size);
    return { set: (p, yaw, roll) => { if (f.mesh.userData.id === id) { f.mesh.position.copy(p); f.mesh.rotation.set(0, yaw, roll, 'YXZ'); } }, end: () => { if (f.mesh.userData.id === id && f.hold) { f.hold = false; f.t = 0.2; } } };
  }
  /** Bàn tay khổng lồ hạ từ độ cao h xuống đất trong dur giây rồi tan. */
  bigHand(x: number, y: number, z: number, yaw: number, size: number, h: number, c: THREE.Color, dur: number): void {
    const f = this.hand;
    this.begin([f], c, dur + 0.55, false);
    f.mesh.position.set(x, y, z); f.mesh.rotation.set(-1.25, yaw, 0, 'YXZ'); f.mesh.scale.setScalar(size);
    f.mesh.userData.fall = { y, h, land: dur, size };
  }
  /** Đóa sen nở trên mặt đất rồi tan. */
  lotus(x: number, z: number, radius: number, c: THREE.Color, dur: number): void {
    const f = this.begin(this.lotuses, c, dur, false);
    f.mesh.position.set(x, this.ground(x, z) + 0.08, z); f.mesh.rotation.y = x * 3.1 + z; f.mesh.userData.size = radius;
  }
  /** Cụm mũi nhọn đâm lên khỏi mặt đất: băng thứ, gai rễ. */
  shard(x: number, z: number, height: number, c: THREE.Color, dur: number): void {
    const f = this.begin(this.shards, c, dur, false);
    f.mesh.position.set(x, this.ground(x, z) - 0.05, z); f.mesh.rotation.y = x * 7.7 + z * 3.3; f.mesh.userData.size = height;
  }
  /** Rồng bay thẳng từ a tới b. */
  dragon(a: THREE.Vector3, b: THREE.Vector3, size: number, c: THREE.Color, dur: number): void { this.fly(this.dragons, a, b, size, c, dur); }
  /** Linh điểu lao từ a tới b. */
  bird(a: THREE.Vector3, b: THREE.Vector3, size: number, c: THREE.Color, dur: number): void { this.fly(this.birds, a, b, size, c, dur); }
  private fly(list: Fx[], a: THREE.Vector3, b: THREE.Vector3, size: number, c: THREE.Color, dur: number): void {
    const f = this.begin(list, c, dur, false);
    f.mesh.position.copy(a); f.mesh.scale.setScalar(size); f.mesh.rotation.set(-Math.atan2(b.y - a.y, Math.hypot(b.x - a.x, b.z - a.z)), Math.atan2(b.x - a.x, b.z - a.z), 0, 'YXZ');
    f.mesh.userData.path = { a: a.clone(), b: b.clone() };
  }
  /** Tia sét từ a tới b, rung liên tục tới khi tắt. */
  bolt(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Color, width = 0.32, dur = 0.34): void {
    const x = this.bolts.find((k) => !k.mesh.visible) ?? this.bolts.reduce((p, q) => (p.t / p.dur > q.t / q.dur ? p : q));
    x.a.copy(a); x.b.copy(b); x.w = width; x.t = 0; x.dur = dur; x.next = 0; x.mesh.visible = true;
    (x.u.uCol.value as THREE.Color).copy(c);
    this.shape(x);
  }
  private shape(b: Bolt): void {
    const pos = b.mesh.geometry.attributes.position as THREE.BufferAttribute, len = b.a.distanceTo(b.b), dir = this.v.subVectors(b.b, b.a).normalize(), side = new THREE.Vector3(), view = new THREE.Vector3(), p = new THREE.Vector3();
    const n1 = new THREE.Vector3(dir.z, 0, -dir.x + 1e-3).normalize(), n2 = new THREE.Vector3().crossVectors(dir, n1), d = dir.clone(), pts: THREE.Vector3[] = [];
    for (let arm = 0; arm < BOLT_ARMS; arm++) {
      const root = arm ? pts[Math.floor(BOLT_PTS * (0.15 + 0.2 * arm + Math.random() * 0.1))] : b.a, L = arm ? len * (0.16 + Math.random() * 0.16) : len, ad = arm ? d.clone().addScaledVector(n1, (Math.random() - 0.5) * 2.2).addScaledVector(n2, (Math.random() - 0.5) * 2.2).normalize() : d;
      let ox = 0, oy = 0;
      for (let i = 0; i < BOLT_PTS; i++) {
        const t = i / (BOLT_PTS - 1), pin = arm ? 1 : Math.sin(Math.PI * Math.min(1, t * 1.02)) ** 0.5, j = (arm ? 0.16 : 0.34) * Math.sqrt(L / 8);
        ox = ox * 0.8 + (Math.random() - 0.5) * j * 2; oy = oy * 0.8 + (Math.random() - 0.5) * j * 2;
        p.copy(root).addScaledVector(ad, L * t).addScaledVector(n1, ox * pin).addScaledVector(n2, oy * pin);
        if (!arm) pts.push(p.clone());
        side.crossVectors(ad, view.subVectors(this.eye, p)).normalize().multiplyScalar(b.w * (arm ? 0.45 * (1 - t) : 1));
        const k = (arm * BOLT_PTS + i) * 2;
        pos.setXYZ(k, p.x - side.x, p.y - side.y, p.z - side.z); pos.setXYZ(k + 1, p.x + side.x, p.y + side.y, p.z + side.z);
      }
    }
    pos.needsUpdate = true;
  }

  /** Bước mô phỏng: linh kiếm bay và gây sát thương theo tick cố định. */
  tick(dt: number): void {
    for (const s of this.swords) {
      if (s.state === 'fly') {
        s.t += dt;
        if (s.t < 0) continue;
        const k = Math.min(1, s.t / s.dur);
        s.pos.lerpVectors(s.from, s.to, k * k * 0.6 + k * 0.4);
        if (k >= 1) { s.state = 'fade'; s.t = 0; const cb = s.hit; s.hit = null; cb?.(s.to); }
      } else if (s.state === 'fade' && (s.t += dt) > 0.4) s.state = 'free';
    }
  }
  /** Bước vẽ. */
  update(dt: number, camera: THREE.Camera): void {
    this.eye.copy(camera.position);
    this.shows.update(dt, this.eye);
    this.forms.update(dt);
    const any = this.swords.some((s) => s.state !== 'free');
    this.swarm.visible = any;
    if (any) this.swords.forEach((s, i) => {
      const k = s.state === 'free' ? 0 : s.state === 'fade' ? Math.max(0, 1 - s.t / 0.4) : 1;
      this.q.setFromUnitVectors(DOWN, s.dir);
      this.swarm.setMatrixAt(i, this.m.compose(s.pos, this.q, this.s.set(s.scale * k, s.scale * (s.state === 'fade' ? 0.6 + 0.4 * k : k), s.scale * k)));
      this.swarm.instanceColor?.setXYZ(i, s.color.r, s.color.g, s.color.b);
    });
    if (any) this.swarm.instanceMatrix.needsUpdate = true;
    if (any && this.swarm.instanceColor) this.swarm.instanceColor.needsUpdate = true;
    for (const list of [this.runes, this.pillars, this.domes, this.papers, [this.hand]]) for (const f of list) {
      if (!f.mesh.visible) continue;
      f.t += dt;
      const k = f.hold ? Math.min(1, f.t / 0.3) : clamp01(f.t / f.dur);
      f.u.uT.value = f.hold ? 1 : Math.min(1, f.t / Math.min(0.35, f.dur * 0.5));
      f.u.uA.value = f.hold ? k : Math.min(1, k / 0.12) * Math.min(1, (1 - k) / 0.35);
      if (f.hold) f.u.uT.value = Math.min(1, f.t / 0.45);
      const fall = f.mesh.userData.fall as { y: number; h: number; land: number; size: number } | undefined;
      // Bàn tay dựng đứng trên trời rồi úp dần xuống
      if (fall) f.mesh.rotation.x = -1.25 * (1 - clamp01((f.t / fall.land - 0.72) / 0.28) ** 1.4);
      if (fall) { const a = clamp01(f.t / fall.land), e = a ** 2.6; f.mesh.position.y = fall.y + fall.size * 0.2 + fall.h * (1 - e); f.mesh.scale.setScalar(fall.size * (0.35 + 0.65 * Math.min(1, a * 2.2))); }
      if (!f.hold && f.t >= f.dur) f.mesh.visible = false;
    }
    for (const list of [this.lotuses, this.shards, this.dragons, this.birds, this.foxes]) for (const f of list) {
      if (!f.mesh.visible) continue;
      f.t += dt;
      if (f.hold) { f.u.uA.value = Math.min(1, f.t / 0.15); continue; }
      const k = clamp01(f.t / f.dur), path = f.mesh.userData.path as { a: THREE.Vector3; b: THREE.Vector3 } | undefined, size = f.mesh.userData.size as number;
      f.u.uT.value = k;
      f.u.uA.value = Math.min(1, k / 0.1) * Math.min(1, (1 - k) / (path ? 0.16 : 0.3));
      if (path) f.mesh.position.lerpVectors(path.a, path.b, k);
      // Sen bung cánh từ nụ, băng thứ đâm vọt lên
      else if (list === this.birds || list === this.foxes) { /* đang tan tại chỗ */ }
      else if (list === this.lotuses) { const o = 1 - (1 - Math.min(1, f.t / 0.32)) ** 3; f.mesh.scale.set(size * (0.35 + 0.65 * o), size * (1.5 - 0.75 * o), size * (0.35 + 0.65 * o)); }
      else { const o = Math.min(1, f.t / 0.09), w = size * 0.8 * (0.6 + 0.4 * o); f.mesh.scale.set(w, size * o * (1 - 0.35 * Math.max(0, k - 0.75) * 4), w); }
      if (f.t >= f.dur) f.mesh.visible = false;
    }
    for (const b of this.bolts) {
      if (!b.mesh.visible) continue;
      b.t += dt; b.next -= dt;
      if (b.next <= 0) { b.next = 0.05; this.shape(b); }
      b.u.uA.value = (1 - clamp01(b.t / b.dur)) ** 0.7 * (0.75 + 0.25 * Math.sin(b.t * 120));
      if (b.t >= b.dur) b.mesh.visible = false;
    }
  }
  /** Hiệu ứng lớn đặt trên mặt đất, yaw là hướng ra chiêu. */
  show(id: ShowId, x: number, z: number, yaw: number): void { this.shows.play(id, x, this.ground(x, z), z, yaw); }
  clear(): void {
    this.shows.clear(); this.forms.clear();
    for (const s of this.swords) { s.state = 'free'; s.hit = null; }
    for (const list of [this.runes, this.pillars, this.domes, this.papers, this.lotuses, this.shards, this.dragons, this.birds, this.foxes, [this.hand], this.bolts]) for (const f of list) f.mesh.visible = false;
  }
}
