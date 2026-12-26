import * as THREE from 'three';
import { FullScreenQuad, Pass } from 'three/examples/jsm/postprocessing/Pass.js';

const VERT = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }';
/** Độ sâu thật (m) của một điểm ảnh. */
const DEPTH = 'uniform highp sampler2D z; uniform vec2 uClip; float dep(vec2 u){ float d=texture2D(z,u).r; return uClip.x*uClip.y/(uClip.y-d*(uClip.y-uClip.x)); }';

/**
 * Vẽ cảnh vào bộ đệm khử răng cưa riêng rồi chép sang chuỗi hậu kỳ.
 * Nếu để cả chuỗi hậu kỳ khử răng cưa thì mỗi lượt vẽ toàn màn hình đều tốn gấp bốn mà hình không đẹp hơn.
 * Lúc chép thì nhân thêm bóng khe: chỗ chân cột, gốc cây, chân người chạm đất tối lại. Tính ở nửa kích thước.
 */
export class ScenePass extends Pass {
  private readonly depth = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType);
  private readonly target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4, depthTexture: this.depth });
  private readonly nook = new THREE.WebGLRenderTarget(4, 4, { type: THREE.UnsignedByteType, depthBuffer: false });
  private readonly shared = { z: { value: this.depth }, uClip: { value: new THREE.Vector2(0.1, 900) } };
  private readonly dark = new THREE.ShaderMaterial({
    uniforms: { ...this.shared, uView: { value: new THREE.Vector2(1, 1) }, uPx: { value: new THREE.Vector2(1, 1) } }, depthTest: false, depthWrite: false, vertexShader: VERT,
    fragmentShader: /* glsl */ `
      ${DEPTH} uniform vec2 uView,uPx; varying vec2 vUv;
      // Độ sâu lấy theo điểm gần nhất nên tọa độ cũng phải về đúng tâm điểm ảnh, lệch nửa điểm là mặt đất tự nổi sọc
      vec3 at(vec2 u){ vec2 q=vec2(textureSize(z,0)); u=(floor(u*q)+.5)/q; return vec3((u*2.-1.)*uView,-1.)*dep(u); }
      void main(){
        float d=dep(vUv); if(d>46.){ gl_FragColor=vec4(1.); return; }
        vec3 p=at(vUv), a=at(vUv+vec2(uPx.x,0.))-p, b=p-at(vUv-vec2(uPx.x,0.)), c=at(vUv+vec2(0.,uPx.y))-p, e=p-at(vUv-vec2(0.,uPx.y));
        vec3 n=normalize(cross(abs(a.z)<abs(b.z)?a:b,abs(c.z)<abs(e.z)?c:e));
        float R=min(.75,d*.09), turn=dot(mod(floor(gl_FragCoord.xy),3.),vec2(1.,3.))*.6981, o=0.; vec2 k=min(vec2(R/d)/uView*.5,vec2(.12));
        // Chín góc xoay lặp theo ô 3x3, đúng bằng ô làm mờ lúc chép nên không còn hạt
        for(int i=0;i<10;i++){ float t=(float(i)+.5)/10., w=turn+float(i)*2.4; vec3 v=at(vUv+vec2(cos(w),sin(w))*k*sqrt(t))-p; float l=length(v)+1e-4; o+=max(dot(v,n)/l-.1-.003*d/l,0.)*smoothstep(R*1.6,R*.4,l); }
        gl_FragColor=vec4(mix(clamp(1.-o*mix(.2,.46,smoothstep(3.,9.,d)),0.,1.),1.,smoothstep(26.,46.,d)));
      }`,
  });
  private readonly material = new THREE.ShaderMaterial({
    uniforms: { ...this.shared, t: { value: this.target.texture }, ao: { value: this.nook.texture }, uPx: { value: new THREE.Vector2(1, 1) }, uNook: { value: 1 } }, depthTest: false, depthWrite: false, vertexShader: VERT,
    fragmentShader: /* glsl */ `
      ${DEPTH} uniform sampler2D t,ao; uniform vec2 uPx; uniform float uNook; varying vec2 vUv;
      void main(){ vec4 c=texture2D(t,vUv);
        if(uNook>0.){ float d=dep(vUv), s=0., w=0.; for(int i=0;i<9;i++){ vec2 u=vUv+(vec2(i%3,i/3)-1.)*uPx; float k=exp(-abs(dep(u)-d)*6./(1.+d*.12)); s+=texture2D(ao,u).r*k; w+=k; }
          // Vật tự sáng và hiệu ứng thì giữ nguyên; vùng tối ngả lạnh một chút thay vì xám
          float l=dot(c.rgb,vec3(.2126,.7152,.0722)); c.rgb*=mix(vec3(1.),pow(vec3(s/w),vec3(1.15,1.05,.95)),uNook*(1.-smoothstep(.75,1.5,l))); }
        gl_FragColor=c; }`,
  });
  private readonly quad = new FullScreenQuad(this.material);
  /** Bóng khe chỉ bật khi máy đang ở nấc nét nhất. */
  nooks = true;
  constructor(private readonly scene: THREE.Scene, private readonly camera: THREE.PerspectiveCamera) { super(); this.needsSwap = false; }
  set samples(n: number) { if (this.target.samples !== n) { this.target.samples = n; this.target.dispose(); } }
  override setSize(w: number, h: number): void {
    this.target.setSize(w, h);
    const a = Math.max(1, w >> 1), b = Math.max(1, h >> 1); this.nook.setSize(a, b);
    for (const m of [this.dark, this.material]) (m.uniforms.uPx.value as THREE.Vector2).set(1 / a, 1 / b);
  }
  override render(renderer: THREE.WebGLRenderer, _write: THREE.WebGLRenderTarget, read: THREE.WebGLRenderTarget): void {
    renderer.setRenderTarget(this.target);
    renderer.clear();
    renderer.render(this.scene, this.camera);
    this.material.uniforms.uNook.value = this.nooks ? 1 : 0;
    if (this.nooks) {
      const tan = Math.tan(THREE.MathUtils.degToRad(this.camera.fov) / 2) / this.camera.zoom;
      (this.dark.uniforms.uView.value as THREE.Vector2).set(tan * this.camera.aspect, tan); this.shared.uClip.value.set(this.camera.near, this.camera.far);
      this.quad.material = this.dark; renderer.setRenderTarget(this.nook); this.quad.render(renderer);
      this.quad.material = this.material;
    }
    renderer.setRenderTarget(read);
    this.quad.render(renderer);
  }
}
