import * as THREE from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';

const VERT = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }';
const pass = (uniforms: Record<string, THREE.IUniform>, fragmentShader: string): THREE.ShaderMaterial => new THREE.ShaderMaterial({ uniforms, vertexShader: VERT, fragmentShader, depthTest: false, depthWrite: false });

/**
 * Hậu kỳ cho điện thoại. GPU điện thoại sợ nhất là vẽ đi vẽ lại cả màn hình, nên quầng sáng làm ở một phần tư
 * và một phần mười sáu kích thước, còn trộn quầng, chỉnh màu, ACES và sRGB gộp vào đúng một lượt vẽ thẳng ra màn hình.
 */
export class LitePost {
  private readonly target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 0 });
  private readonly half = [0, 1].map(() => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false }));
  private readonly small = [0, 1].map(() => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false }));
  private readonly quad = new FullScreenQuad();
  /** Lấy 4 điểm xen kẽ để sao băng hay tia lửa nhỏ không nhấp nháy khi thu nhỏ. */
  private readonly bright = pass({ t: { value: null }, px: { value: new THREE.Vector2() } }, `uniform sampler2D t; uniform vec2 px; varying vec2 vUv;
    void main(){ vec3 c=vec3(0.); for(int i=0;i<4;i++){ vec2 o=vec2(i<2?-1.:1.,(i==0||i==2)?-1.:1.)*px; vec3 s=min(texture2D(t,vUv+o).rgb,vec3(12.)); float l=dot(s,vec3(.2126,.7152,.0722)); c+=s*smoothstep(1.,1.01,l); } gl_FragColor=vec4(c*.25,1.); }`);
  private readonly blur = pass({ t: { value: null }, d: { value: new THREE.Vector2() } }, `uniform sampler2D t; uniform vec2 d; varying vec2 vUv;
    void main(){ gl_FragColor=vec4(texture2D(t,vUv).rgb*.227+(texture2D(t,vUv+d*1.3846).rgb+texture2D(t,vUv-d*1.3846).rgb)*.3162+(texture2D(t,vUv+d*3.2308).rgb+texture2D(t,vUv-d*3.2308).rgb)*.0703,1.); }`);
  private readonly final: THREE.ShaderMaterial;
  private readonly px = new THREE.Vector2();
  strength = 0.5;

  constructor(private readonly scene: THREE.Scene, private readonly camera: THREE.Camera, grade: { uniforms: Record<string, THREE.IUniform>; fragmentShader: string }) {
    // Mượn nguyên phép chỉnh màu của bản máy tính, chỉ đổi cách lấy mẫu và đầu ra
    const body = grade.fragmentShader.replace(/texture2D\(tDiffuse,/g, 'src(').replace('void main(){', 'vec3 graded(){').replace('gl_FragColor=vec4(c*(1.-uFade),1.);', 'return c*(1.-uFade);').replace('uniform sampler2D tDiffuse;', '').replace('uniform vec2 uPx;', '');
    const head = `uniform sampler2D tDiffuse,b1,b2; uniform float uBloom,uExposure; uniform vec2 uPx; vec4 src(vec2 u){ return texture2D(tDiffuse,u); }
      // Làm mượt răng cưa kiểu FXAA rút gọn: chỉ trộn dọc theo cạnh có chênh lệch sáng rõ
      float lm(vec3 v){ v/=1.+v; return dot(v,vec3(.299,.587,.114)); }
      vec3 smoothSrc(vec2 u){ vec3 m=src(u).rgb; float nw=lm(src(u-uPx*.5).rgb), se=lm(src(u+uPx*.5).rgb), ne=lm(src(u+uPx*vec2(.5,-.5)).rgb), sw=lm(src(u+uPx*vec2(-.5,.5)).rgb), l=lm(m);
        float lo=min(l,min(min(nw,ne),min(sw,se))), hi=max(l,max(max(nw,ne),max(sw,se))); if(hi-lo<max(.03,hi*.1)) return m;
        vec2 d=vec2(-((nw+ne)-(sw+se)),(nw+sw)-(ne+se)); d=clamp(d/(min(abs(d.x),abs(d.y))+.01),-5.,5.)*uPx;
        return .5*(src(u-d*.17).rgb+src(u+d*.17).rgb)*.6+.4*.5*(src(u-d*.5).rgb+src(u+d*.5).rgb); }`;
    this.final = pass({ ...grade.uniforms, tDiffuse: { value: this.target.texture }, b1: { value: this.half[0].texture }, b2: { value: this.small[0].texture }, uBloom: { value: 0.5 }, uExposure: { value: 1 }, uPx: { value: this.px } }, `${head}
      ${body.replace('else c=sharp(src(vUv).rgb);', 'else c=sharp(smoothSrc(vUv)); c+=(texture2D(b1,vUv).rgb*1.1+texture2D(b2,vUv).rgb*2.)*uBloom;')}
      vec3 fit(vec3 v){ vec3 a=v*(v+.0245786)-.000090537; vec3 b=v*(.983729*v+.4329510)+.238081; return a/b; }
      void main(){ vec3 c=graded()*uExposure/.6;
        c=mat3(.59719,.07600,.02840,.35458,.90834,.13383,.04823,.01566,.83777)*c; c=fit(c);
        c=clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*c,0.,1.);
        gl_FragColor=vec4(mix(pow(c,vec3(.41666))*1.055-.055,c*12.92,vec3(lessThanEqual(c,vec3(.0031308)))),1.); }`);
  }
  set samples(n: number) { if (this.target.samples !== n) { this.target.samples = n; this.target.dispose(); } }
  setSize(w: number, h: number): void {
    this.target.setSize(w, h);
    for (const t of this.half) t.setSize(Math.max(1, w >> 2), Math.max(1, h >> 2));
    for (const t of this.small) t.setSize(Math.max(1, w >> 4), Math.max(1, h >> 4));
    this.bright.uniforms.px.value.set(1 / w, 1 / h);
    this.px.set(1 / w, 1 / h);
  }
  private draw(r: THREE.WebGLRenderer, m: THREE.ShaderMaterial, to: THREE.WebGLRenderTarget | null): void { r.setRenderTarget(to); this.quad.material = m; this.quad.render(r); }
  render(r: THREE.WebGLRenderer): void {
    const tone = r.toneMapping, [a, b] = this.half, [c, d] = this.small;
    r.setRenderTarget(this.target);
    r.clear();
    r.render(this.scene, this.camera);
    r.toneMapping = THREE.NoToneMapping;
    this.bright.uniforms.t.value = this.target.texture;
    this.draw(r, this.bright, a);
    const soft = (from: THREE.WebGLRenderTarget, to: THREE.WebGLRenderTarget, x: number, y: number): void => { const u = this.blur.uniforms; u.t.value = from.texture; u.d.value.set(x / from.width, y / from.height); this.draw(r, this.blur, to); };
    soft(a, b, 1, 0); soft(b, a, 0, 1);
    soft(a, d, 0, 0); soft(d, c, 1.6, 0); soft(c, d, 0, 1.6); soft(d, c, 0, 0);
    this.final.uniforms.uBloom.value = this.strength;
    this.final.uniforms.uExposure.value = r.toneMappingExposure;
    this.draw(r, this.final, null);
    r.toneMapping = tone;
  }
}
