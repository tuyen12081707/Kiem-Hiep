import * as THREE from 'three';
import { fxMaterial } from '../engine/materials';

const CALM = new THREE.Color(0.2, 0.72, 0.6), WRATH = new THREE.Color(0.85, 0.13, 0.07);
const TALL = 3.4;

/** Kết giới quanh võ đài: vạch sáng ở chân và màn khí mỏng dần lên trên. Đứng sát camera thì trong suốt để không che người đang đánh. */
export class ArenaWall {
  private readonly col = { value: CALM.clone() };
  private readonly mesh: THREE.Mesh;
  private wrath = false;
  constructor(private readonly scene: THREE.Object3D, x: number, y: number, z: number, r: number) {
    this.mesh = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 96, 1, true).translate(0, 0.5, 0), fxMaterial(/* glsl */ `uniform vec3 uCol;
      void main(){ float h=clamp(vUv.y,0.,1.), near=smoothstep(2.5,9.,distance(cameraPosition,vWPos)), n=fbm3(vec3(vWPos.x*.8,vWPos.y*.75-uTime*.55,vWPos.z*.8));
        float a=(smoothstep(.07,.0,h)*.9+smoothstep(.46,.8,n)*pow(1.-h,1.7)*.75+pow(1.-h,3.)*.2)*near;
        gl_FragColor=vec4(uCol*a,a*.45); }`, { uCol: this.col }, { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }));
    this.mesh.position.set(x, y + 0.02, z);
    this.mesh.renderOrder = 3; this.mesh.frustumCulled = false;
    this.size(r);
    scene.add(this.mesh);
  }
  size(r: number): void { this.mesh.scale.set(r, TALL, r); }
  /** Hiệp Nhất Kiếm: kết giới chuyển đỏ. */
  rage(on: boolean): void { if (on !== this.wrath) { this.wrath = on; this.col.value.copy(on ? WRATH : CALM); } }
  dispose(): void { this.scene.remove(this.mesh); this.mesh.geometry.dispose(); (this.mesh.material as THREE.Material).dispose(); }
}
