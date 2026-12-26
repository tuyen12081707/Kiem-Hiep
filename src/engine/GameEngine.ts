import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { SIM } from '../core/balance';
import { damp } from '../core/math';
import { LitePost } from './LitePost';
import { U } from './materials';
import { ScenePass } from './ScenePass';
import { TOUCH } from './device';
import type { Settings } from './SaveStore';

const GradeShader = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    uVignette: { value: 0.6 }, uHurt: { value: 0 }, uRush: { value: 0 }, uBlood: { value: 0 }, uFade: { value: 0 },
    uPx: { value: new THREE.Vector2(1, 1) }, uSharp: { value: TOUCH ? 0.5 : 0.35 },
    uSaturation: { value: 1.1 }, uContrast: { value: 1.1 }, uShade: { value: new THREE.Color(1, 1, 1) }, uLit: { value: new THREE.Color(1, 1, 1) },
  },
  vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse; uniform float uVignette,uHurt,uRush,uBlood,uFade,uSaturation,uContrast; uniform vec3 uShade,uLit; uniform vec2 uPx; uniform float uSharp; varying vec2 vUv;
    // Làm nét theo tương phản tại chỗ: vùng phẳng được nâng nhiều, cạnh gắt nâng ít nên không viền sáng, hạt li ti của bóng đổ thì bỏ qua
    vec3 sharp(vec3 c){
      vec3 n=texture2D(tDiffuse,vUv+vec2(0.,uPx.y)).rgb, s=texture2D(tDiffuse,vUv-vec2(0.,uPx.y)).rgb, e=texture2D(tDiffuse,vUv+vec2(uPx.x,0.)).rgb, w=texture2D(tDiffuse,vUv-vec2(uPx.x,0.)).rgb;
      n/=1.+n; s/=1.+s; e/=1.+e; w/=1.+w; vec3 m=c/(1.+c), lo=min(m,min(min(n,s),min(e,w))), hi=max(m,max(max(n,s),max(e,w)));
      vec3 k=-sqrt(clamp(min(lo,1.-hi)/max(hi,1e-4),0.,1.))*mix(.125,.2,uSharp)*smoothstep(vec3(.008),vec3(.045),hi-lo); m=clamp((m+(n+s+e+w)*k)/(1.+4.*k),0.,.985); return m/(1.-m);
    }
    void main(){
      vec2 d=vUv-.5; vec3 c;
      if(uRush>.01){ c=vec3(0.); for(int i=0;i<7;i++){ float k=float(i)/6.; c+=texture2D(tDiffuse,vUv-d*k*.09*uRush).rgb; } c/=7.; }
      else c=sharp(texture2D(tDiffuse,vUv).rgb);
      float l=dot(c,vec3(.2126,.7152,.0722)); c=max(mix(vec3(l),c,uSaturation-uHurt*.25),0.);
      // Bóng ngả lạnh, sáng ngả ấm, tương phản quanh xám giữa
      c=pow(c/.18,vec3(uContrast))*.18; c*=mix(uShade,uLit,smoothstep(.02,.7,l));
      c=mix(c,c*vec3(1.18,.78,.76),uBlood*.55);
      float v=dot(d,d); c*=1.-smoothstep(.12,.62,v)*uVignette;
      c+=vec3(.42,.012,.01)*smoothstep(.1,.5,v)*uHurt;
      gl_FragColor=vec4(c*(1.-uFade),1.);
    }`,
};

/** Các nấc hạ tải khi máy hụt khung hình: tỉ lệ độ phân giải và mức khử răng cưa tối đa. */
const LOAD_STEPS = TOUCH ? [{ scale: 1, samples: 2 }, { scale: 1, samples: 0 }, { scale: 0.85, samples: 0 }, { scale: 0.7, samples: 0 }, { scale: 0.56, samples: 0 }] : [{ scale: 1, samples: 4 }, { scale: 1, samples: 2 }, { scale: 0.85, samples: 2 }, { scale: 0.72, samples: 2 }, { scale: 0.6, samples: 0 }];
/** Điện thoại: màn nhỏ mật độ cao nên cần nhiều điểm ảnh hơn mỗi px CSS, đổi lại bóng đổ nhẹ và ít khử răng cưa. */
const QUALITY = TOUCH ? { low: { pr: 1, sh: 1024, ms: 0 }, medium: { pr: 1.35, sh: 1024, ms: 0 }, high: { pr: 2, sh: 2048, ms: 2 } } : { low: { pr: 0.75, sh: 1024, ms: 0 }, medium: { pr: 1, sh: 2048, ms: 2 }, high: { pr: 1.5, sh: 2048, ms: 4 } };

/** Tổng điểm ảnh tối đa mỗi khung: màn Retina lớn vẫn mượt ngay từ đầu, không phải đợi tự hạ tải. */
const BLOOM = TOUCH ? 0.42 : 0.6;
const MAX_PIXELS = TOUCH ? 1.4e6 : 2.3e6;

/** Điện thoại nhớ nấc đã ổn định, lần sau vào không phải lag vài giây rồi mới tự hạ. Lùi một nấc để còn cơ hội nét hơn. */
const STEP_KEY = 'than-kiem-luc.load';
const rememberStep = (n: number): void => { if (TOUCH) try { localStorage.setItem(STEP_KEY, String(n)); } catch { /* bộ nhớ bị chặn */ } };
function recallStep(): number {
  if (!TOUCH) return 0;
  try { return Math.min(LOAD_STEPS.length - 1, Math.max(0, Math.floor(Number(localStorage.getItem(STEP_KEY)) || 0) - 1)); } catch { return 0; }
}

/** Màu của một khu: nhân vào vùng tối, vùng sáng, và độ tương phản. */
export interface Tone { shade: number; lit: number; contrast: number }
export interface EngineHooks {
  /** Chạy đúng 60 lần mỗi giây mô phỏng. */
  fixed(dt: number): void;
  /** Chạy mỗi khung hình thật; alpha là phần dư để nội suy giữa hai tick. */
  frame(dt: number, alpha: number): void;
  /** Trả về true để bỏ ngay hit-stop, khi người chơi vừa nhấn nhảy, né hay đỡ. */
  breakFreeze?(): boolean;
}

/** Vòng lặp fixed-timestep, renderer, ánh sáng và hậu kỳ. */
export class GameEngine {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(55, 1, 0.1, 900);
  readonly sun = new THREE.DirectionalLight(0xffffff, 3);
  readonly hemi = new THREE.HemisphereLight(0xbfd8ff, 0x3a3020, 0.8);
  /** Số đèn điểm cố định: tắt bằng intensity = 0, không thêm bớt để tránh compile lại shader giữa trận. */
  readonly points: THREE.PointLight[] = [];
  readonly grade: ShaderPass;
  private readonly composer: EffectComposer;
  private readonly scenePass: ScenePass;
  private quality: Settings['quality'] = 'high';
  /** Nấc trong LOAD_STEPS. */
  loadStep = 0;
  private get maxSamples(): number { return window.devicePixelRatio > 1.25 ? Math.min(2, QUALITY[this.quality].ms) : QUALITY[this.quality].ms; }
  private slowWindows = 0;
  /** Nhịp trần của máy khi hạ tải không giúp gì (tiết kiệm pin khóa 30 hình, nghẽn CPU). 0 là chưa thấy trần nào. */
  private cap = 0;
  /** Đang thử vẽ nét lại ở nấc thấp nhất: nhịp lúc còn mờ, số cửa sổ đã đo, thời gian đã đợi và cần đợi. */
  private readonly probe = { fps: 0, n: 0, t: 0, wait: 1 };
  /** Số giây chạy tốt trước khi thử nâng lại; tăng gấp đôi sau mỗi lần phải hạ để không giật qua giật lại. */
  private retry = 10;
  private readonly window = { t: 0, n: 0, good: 0 };
  private readonly bloom: UnrealBloomPass;
  private readonly lite: LitePost | null;
  private readonly pmrem: THREE.PMREMGenerator;
  private envTarget: THREE.WebGLRenderTarget | null = null;
  private hooks: EngineHooks | null = null;
  private last = 0;
  private acc = 0;
  private freeze = 0;
  private slow = 0;
  private slowScale = 1;
  private hurt = 0;
  private odd = 0;
  private rush = 0;
  private flash = 0;
  private readonly flashColor = new THREE.Color();
  private baseHemi = 0.8;
  private readonly baseHemiColor = new THREE.Color();
  paused = false;
  fadeTarget = 0;
  bloodTarget = 0;
  fps = 60;
  simTime = 0;

  constructor(container: HTMLElement) {
    this.renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance', stencil: false });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.autoUpdate = !TOUCH;
    // three >= r182 đã gỡ PCFSoftShadowMap; PCFShadowMap hiện chính là bộ lọc PCF mềm thay thế nó.
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    container.appendChild(this.renderer.domElement);

    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    const sc = this.sun.shadow.camera;
    sc.left = sc.bottom = -26;
    sc.right = sc.top = 26;
    sc.near = 1;
    sc.far = 120;
    this.sun.shadow.bias = -0.001;
    this.sun.shadow.normalBias = 0.12;
    this.sun.shadow.radius = 1.6;
    this.scene.add(this.sun, this.sun.target, this.hemi);
    for (let i = 0; i < (TOUCH ? 3 : 5); i++) {
      const p = new THREE.PointLight(0xffaa55, 0, 16, 1.8);
      this.points.push(p);
      this.scene.add(p);
    }

    const target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType });
    this.composer = new EffectComposer(this.renderer, target);
    this.scenePass = new ScenePass(this.scene, this.camera);
    this.composer.addPass(this.scenePass);
    this.bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.55, 0.55, 1);
    // Quầng sáng vốn mờ nên tính ở độ phân giải thấp hơn mà mắt không thấy khác
    const bloomSize = this.bloom.setSize.bind(this.bloom);
    this.bloom.setSize = (w, h) => bloomSize(Math.round(w * BLOOM), Math.round(h * BLOOM));
    this.composer.addPass(this.bloom);
    this.grade = new ShaderPass(GradeShader);
    this.composer.addPass(this.grade);
    this.composer.addPass(new OutputPass());
    this.lite = TOUCH ? new LitePost(this.scene, this.camera, { uniforms: this.grade.uniforms, fragmentShader: GradeShader.fragmentShader }) : null;
    this.pmrem = new THREE.PMREMGenerator(this.renderer);
    window.addEventListener('resize', () => this.resize());
    // iOS báo kích thước cũ ngay lúc xoay máy, phải đo lại sau khi xoay xong
    window.addEventListener('orientationchange', () => { for (const t of [120, 500]) setTimeout(() => window.dispatchEvent(new Event('resize')), t); });
    // Điện thoại có thể thu hồi GPU khi chuyển ứng dụng: tiến trình đã lưu nên nạp lại là chắc nhất
    if (TOUCH) this.renderer.domElement.addEventListener('webglcontextrestored', () => location.reload());
    this.resize();
  }

  setQuality(q: Settings['quality']): void {
    const cfg = QUALITY[q];
    this.quality = q;
    this.loadStep = recallStep();
    this.cap = this.slowWindows = 0;
    Object.assign(this.probe, { fps: 0, n: 0, t: 0, wait: 1 });
    if (this.sun.shadow.mapSize.x !== cfg.sh) {
      this.sun.shadow.mapSize.set(cfg.sh, cfg.sh);
      this.sun.shadow.map?.dispose();
      this.sun.shadow.map = null;
    }
    this.resize();
  }
  /** Đo từng nửa giây: hụt khung hình thì hạ một nấc, dư sức lâu thì thử nâng lại một nấc. */
  private adapt(raw: number): void {
    const w = this.window;
    // Khung hình quá dài là do nạp cảnh hoặc chuyển tab, không phải do GPU yếu
    if (this.paused || raw > 0.2 || document.hidden) { w.t = w.n = 0; return; }
    w.t += raw;
    w.n++;
    if (w.t < 0.5) return;
    const fps = w.n / w.t;
    w.t = w.n = 0;
    const p = this.probe, last = LOAD_STEPS.length - 1, go = (step: number): void => { this.loadStep = step; this.resize(); rememberStep(step); };
    if (p.fps > 0) {
      // Bỏ cửa sổ đầu vì đổi độ phân giải tự nó gây khựng
      if (++p.n < 2) return;
      if (fps >= p.fps * 0.92) this.cap = fps;
      else { go(last); p.wait = Math.min(240, p.wait * 2); }
      p.fps = p.n = 0;
      return;
    }
    if (fps > this.cap * 1.25) this.cap = 0;
    const target = TOUCH ? 48 : 54;
    if (fps < (this.cap > 0 ? Math.min(target, this.cap * 0.8) : target)) {
      w.good = 0;
      if (this.loadStep < last) {
        if (++this.slowWindows >= 2) { this.slowWindows = 0; this.retry = Math.min(240, this.retry * 2); go(this.loadStep === 0 && this.maxSamples <= 2 ? 2 : this.loadStep + 1); }
      } else if ((p.t += 0.5) >= p.wait) { p.t = 0; p.fps = fps; go(this.maxSamples <= 2 ? 1 : 0); }
      return;
    }
    this.slowWindows = p.t = 0;
    if (this.loadStep > 0 && (w.good += 0.5) >= this.retry) { w.good = 0; go(this.loadStep - 1); }
  }
  resize(): void {
    const w = Math.max(1, window.innerWidth), h = Math.max(1, window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    const cfg = QUALITY[this.quality], step = LOAD_STEPS[this.loadStep];
    const pr = Math.min(this.quality === 'low' ? cfg.pr : window.devicePixelRatio, cfg.pr, Math.max(0.75, Math.sqrt(MAX_PIXELS / (w * h))));
    this.renderer.setPixelRatio(pr * step.scale);
    // Màn hình mật độ cao đã mịn sẵn nên khử răng cưa 2x là đủ
    const samples = Math.min(this.maxSamples, step.samples);
    this.scenePass.samples = samples;
    this.scenePass.nooks = this.quality !== 'low' && this.loadStep < 2;
    this.renderer.setSize(w, h);
    if (this.lite) { const b = this.renderer.getDrawingBufferSize(new THREE.Vector2()); this.lite.samples = samples; this.lite.setSize(b.x, b.y); return; }
    this.composer.setPixelRatio(this.renderer.getPixelRatio());
    this.composer.setSize(w, h);
    const b = this.renderer.getDrawingBufferSize(new THREE.Vector2()); (this.grade.uniforms.uPx.value as THREE.Vector2).set(1 / b.x, 1 / b.y);
  }

  setLighting(o: { tone?: Tone; sunColor: THREE.ColorRepresentation; sunIntensity: number; sunDir: THREE.Vector3; sky: THREE.ColorRepresentation; ground: THREE.ColorRepresentation; hemi: number; exposure: number; bloom: number; env: number }): void {
    this.sun.color.set(o.sunColor);
    this.sun.intensity = o.sunIntensity;
    U.uSunDir.value.copy(o.sunDir).normalize();
    this.hemi.color.set(o.sky);
    this.baseHemiColor.set(o.sky);
    this.hemi.groundColor.set(o.ground);
    this.baseHemi = o.hemi;
    this.renderer.toneMappingExposure = o.exposure;
    const tone = o.tone ?? { shade: 0xf4f7ff, lit: 0xfffaf0, contrast: 1.06 }, g = this.grade.uniforms;
    (g.uShade.value as THREE.Color).set(tone.shade); (g.uLit.value as THREE.Color).set(tone.lit); g.uContrast.value = tone.contrast;
    this.bloom.strength = o.bloom;
    if (this.lite) this.lite.strength = o.bloom;
    this.scene.environmentIntensity = o.env;
  }
  /** Tạo phản chiếu môi trường (IBL) từ chính bầu trời procedural của khu vực. */
  captureEnvironment(skyScene: THREE.Scene): void {
    this.envTarget?.dispose();
    this.envTarget = this.pmrem.fromScene(skyScene, 0.02, 0.1, 1000);
    this.scene.environment = this.envTarget.texture;
  }

  hitStop(seconds: number): void { this.freeze = Math.max(this.freeze, seconds); }
  /** Tỷ thí qua mạng: không làm chậm thời gian vì sẽ lệch nhịp với máy khác. */
  steady = false;
  slowMotion(seconds: number, scale: number): void { if (this.steady) return; this.slow = Math.max(this.slow, seconds); this.slowScale = scale; }
  hurtFlash(v: number): void { this.hurt = Math.min(1, this.hurt + v); }
  rushBlur(v: number): void { this.rush = Math.max(this.rush, v); }
  /** Chớp sáng toàn cảnh (sấm, tuyệt kỹ) bằng đèn hemisphere có sẵn. */
  lightFlash(color: THREE.ColorRepresentation, v: number): void { this.flashColor.set(color); this.flash = Math.max(this.flash, v); }
  clearEffects(): void {
    this.freeze = this.slow = this.hurt = this.rush = this.flash = 0;
  }

  /** Bóng đổ bám theo tâm nhìn, khóa theo texel để không rung. */
  focusShadow(x: number, y: number, z: number): void {
    const t = 52 / this.sun.shadow.mapSize.x * 4;
    const fx = Math.round(x / t) * t, fz = Math.round(z / t) * t;
    this.sun.target.position.set(fx, y, fz);
    this.sun.position.set(fx, y, fz).addScaledVector(U.uSunDir.value, 60);
  }

  /** Việc phải xong trước khi compile, Game nối vào để chờ mẫu nhân vật tải lẻ. */
  beforeWarm: () => Promise<void> = async () => {};
  /** Compile trước mọi shader trong cảnh để chiêu đầu tiên không khựng hình. */
  async warmUp(): Promise<void> {
    await this.beforeWarm();
    const hidden: THREE.Object3D[] = [], culled: THREE.Object3D[] = [];
    this.scene.traverse((o) => { if (!o.visible) { hidden.push(o); o.visible = true; } if (o.frustumCulled) { culled.push(o); o.frustumCulled = false; } });
    try {
      await this.renderer.compileAsync(this.scene, this.camera);
      // Trong lúc chờ compile, vòng lặp vẫn chạy và hiệu ứng đang tắt tự ẩn lại: bật lên lần nữa ngay trước khi vẽ
      for (const o of hidden) o.visible = true;
      // Vẽ thật một lần để hình học, bộ xương và pipeline đều nằm sẵn trên GPU
      this.renderer.shadowMap.needsUpdate = true;
      if (this.lite) this.lite.render(this.renderer); else this.composer.render(0);
    } finally { for (const o of hidden) o.visible = false; for (const o of culled) o.frustumCulled = true; }
  }

  start(hooks: EngineHooks): void {
    this.hooks = hooks;
    this.last = performance.now();
    this.renderer.setAnimationLoop((t) => this.tick(t));
  }
  private tick(now: number): void {
    // Màn 120 Hz: vẽ 60 là đủ mượt, vẽ hết thì máy nóng rồi tự giảm xung
    if (TOUCH && now - this.last < 10) return;
    const raw = Math.max(0, (now - this.last) / 1000);
    this.last = now;
    const dt = Math.min(raw, SIM.maxFrame);
    if (raw > 0) this.fps = damp(this.fps, 1 / raw, 2, dt);
    this.adapt(raw);
    this.advance(dt);
    this.render(dt);
  }
  /** Tab đang ẩn: chỉ chạy mô phỏng, không vẽ. */
  idle(dt: number): void { this.last = performance.now(); for (let left = Math.min(dt, 0.5); left > 0; left -= SIM.maxFrame) this.advance(Math.min(left, SIM.maxFrame)); }
  private advance(dt: number): void {
    if (this.paused) return;
    let sim = dt;
    if (this.freeze > 0 && this.hooks?.breakFreeze?.()) this.freeze = 0;
    if (this.freeze > 0) {
      const f = Math.min(this.freeze, sim);
      this.freeze -= f;
      sim -= f;
    }
    if (this.slow > 0) {
      this.slow -= dt;
      sim *= this.slowScale;
    }
    this.acc = Math.min(this.acc + sim, SIM.step * SIM.maxSteps);
    while (this.acc >= SIM.step) {
      this.acc -= SIM.step;
      this.simTime += SIM.step;
      this.hooks?.fixed(SIM.step);
      // Hit-stop phát sinh giữa chừng thì dừng ngay, không chạy nốt các tick còn lại.
      if (this.freeze > 0) break;
    }
  }
  private render(dt: number): void {
    if (!this.paused) U.uTime.value += dt;
    this.hurt = damp(this.hurt, 0, 3.2, dt);
    this.rush = damp(this.rush, 0, 6, dt);
    this.flash = damp(this.flash, 0, 7, dt);
    this.hemi.intensity = this.baseHemi + this.flash;
    this.hemi.color.copy(this.baseHemiColor).lerp(this.flashColor, Math.min(1, this.flash * 0.5));
    const g = this.grade.uniforms;
    g.uHurt.value = this.hurt;
    g.uRush.value = this.rush;
    g.uFade.value = damp(g.uFade.value as number, this.fadeTarget, 7, dt);
    g.uBlood.value = damp(g.uBlood.value as number, this.bloodTarget, 1.4, dt);
    this.hooks?.frame(dt, this.acc / SIM.step);
    // Điện thoại vẽ bóng đổ cách khung: đỡ gần nửa số tam giác mà mắt khó nhận ra
    if (this.lite) {
      this.renderer.shadowMap.needsUpdate = ++this.odd % (this.loadStep >= 3 ? 3 : 2) === 0;
      this.lite.render(this.renderer);
    } else this.composer.render(dt);
  }
}
