import * as THREE from 'three';
import { FullScreenQuad, Pass } from 'three/examples/jsm/postprocessing/Pass.js';

/**
 * Vẽ cảnh vào bộ đệm khử răng cưa riêng rồi chép sang chuỗi hậu kỳ.
 * Nếu để cả chuỗi hậu kỳ khử răng cưa thì mỗi lượt vẽ toàn màn hình đều tốn gấp bốn mà hình không đẹp hơn.
 */
export class ScenePass extends Pass {
  private readonly target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
  private readonly material = new THREE.ShaderMaterial({
    uniforms: { t: { value: this.target.texture } }, depthTest: false, depthWrite: false,
    vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }',
    fragmentShader: 'uniform sampler2D t; varying vec2 vUv; void main(){ gl_FragColor=texture2D(t,vUv); }',
  });
  private readonly quad = new FullScreenQuad(this.material);
  constructor(private readonly scene: THREE.Scene, private readonly camera: THREE.Camera) { super(); this.needsSwap = false; }
  set samples(n: number) { if (this.target.samples !== n) { this.target.samples = n; this.target.dispose(); } }
  override setSize(w: number, h: number): void { this.target.setSize(w, h); }
  override render(renderer: THREE.WebGLRenderer, _write: THREE.WebGLRenderTarget, read: THREE.WebGLRenderTarget): void {
    renderer.setRenderTarget(this.target);
    renderer.clear();
    renderer.render(this.scene, this.camera);
    renderer.setRenderTarget(read);
    this.quad.render(renderer);
  }
}
