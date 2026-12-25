import * as THREE from 'three';
import { damp } from '../core/math';
import { NOISE_GLSL, NOISE_UNIFORMS, U } from '../engine/materials';

export interface SkyPreset {
  top: number; mid: number; horizon: number; sunColor: number;
  sunSize: number; stars: number; clouds: number; cloudLit: number; cloudDark: number;
}

/** Vòm trời procedural: chuyển màu, mây fbm, mặt trời/trăng, sao, và biến đổi sang huyết nguyệt (uBlood). */
export class Sky {
  readonly mesh: THREE.Mesh;
  private readonly u = {
    uTime: U.uTime, uSunDir: U.uSunDir,
    uTop: { value: new THREE.Color() }, uMid: { value: new THREE.Color() }, uHor: { value: new THREE.Color() }, uSunCol: { value: new THREE.Color() },
    uLit: { value: new THREE.Color() }, uDark: { value: new THREE.Color() }, uSunSize: { value: 0.0005 }, uStars: { value: 0 }, uClouds: { value: 0.5 },
    uBlood: { value: 0 }, uFlash: { value: 0 }, uMoonDir: { value: new THREE.Vector3(0.16, 0.3, 1).normalize() },
  };
  bloodTarget = 0;

  constructor() {
    const mat = new THREE.ShaderMaterial({
      uniforms: { ...this.u, ...NOISE_UNIFORMS }, side: THREE.BackSide, depthWrite: false, fog: false,
      vertexShader: 'varying vec3 vDir; void main(){ vDir=position; vec4 p=projectionMatrix*mat4(mat3(modelViewMatrix))*vec4(position,1.); gl_Position=p.xyww; }',
      fragmentShader: /* glsl */ `
        varying vec3 vDir; uniform float uTime,uSunSize,uStars,uClouds,uBlood,uFlash; uniform vec3 uSunDir,uMoonDir,uTop,uMid,uHor,uSunCol,uLit,uDark;
        ${NOISE_GLSL}
        void main(){
          vec3 d=normalize(vDir); float y=d.y;
          vec3 top=mix(uTop,vec3(.020,.002,.006),uBlood), mid=mix(uMid,vec3(.11,.008,.012),uBlood), hor=mix(uHor,vec3(.36,.045,.025),uBlood);
          vec3 c=mix(hor,mid,smoothstep(-.04,.24,y)); c=mix(c,top,smoothstep(.2,.8,y));
          float sd=max(dot(d,uSunDir),0.);
          c+=uSunCol*(pow(sd,900.*(.0006/uSunSize))*5.+pow(sd,60.)*.35+pow(sd,7.)*.22)*(1.-uBlood);
          if(uStars+uBlood>.01 && y>0.){ vec3 q=d*190.; vec3 id=floor(q); float r=h13(id); float s=smoothstep(.42,.0,length(fract(q)-.5))*step(.9935,r);
            c+=vec3(.8,.9,1.)*s*(.55+.45*sin(uTime*2.+r*900.))*max(uStars,uBlood*.6)*smoothstep(0.,.25,y); }
          float md=dot(d,uMoonDir);
          if(uBlood>.01){ float ang=acos(clamp(md,-1.,1.)); float R=.105; float disc=smoothstep(R,R-.004,ang);
            vec3 t=normalize(cross(uMoonDir,vec3(0,1,0))), b=cross(t,uMoonDir); vec2 mp=vec2(dot(d,t),dot(d,b))/R;
            float cr=fbm2(mp*2.6+4.), lim=sqrt(max(1.-dot(mp,mp),0.));
            vec3 mc=mix(vec3(.5,.03,.015),vec3(1.7,.32,.12),cr)*(.45+.75*lim);
            c=mix(c,mc,disc*uBlood); c+=vec3(1.,.10,.04)*(exp(-max(ang-R,0.)*9.)*.42+exp(-max(ang-R,0.)*38.)*.35)*uBlood*(1.-disc); }
          if(y>.01){ vec2 p=d.xz/(y+.13); float n=fbm2(p*.85+uTime*vec2(.008,.005)); float n2=fbm2(p*2.4-uTime*vec2(.011,.004)+n*2.);
            float cov=smoothstep(.62-.32*max(uClouds,uBlood*.75),.95,n*.72+n2*.42); vec3 lit=mix(uLit,vec3(.55,.07,.035),uBlood), dk=mix(uDark,vec3(.05,.004,.008),uBlood);
            vec3 cc=mix(lit,dk,smoothstep(.35,.85,n2)); cc+=uSunCol*pow(sd,12.)*.5*(1.-uBlood); c=mix(c,cc,cov*smoothstep(.01,.16,y)*.88); }
          c+=vec3(.55,.62,.9)*uFlash*(.25+fbm2(d.xz*3.+uTime)*.9);
          gl_FragColor=vec4(c,1.);
        }`,
    });
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = -10;
  }
  set(p: SkyPreset): void {
    this.u.uTop.value.set(p.top); this.u.uMid.value.set(p.mid); this.u.uHor.value.set(p.horizon); this.u.uSunCol.value.set(p.sunColor);
    this.u.uLit.value.set(p.cloudLit); this.u.uDark.value.set(p.cloudDark);
    this.u.uSunSize.value = p.sunSize; this.u.uStars.value = p.stars; this.u.uClouds.value = p.clouds;
    this.u.uBlood.value = this.bloodTarget = 0;
  }
  flash(v: number): void { this.u.uFlash.value = Math.max(this.u.uFlash.value, v); }
  get blood(): number { return this.u.uBlood.value; }
  update(dt: number): void {
    this.u.uBlood.value = damp(this.u.uBlood.value, this.bloodTarget, 1.1, dt);
    this.u.uFlash.value = damp(this.u.uFlash.value, 0, 6, dt);
  }
}
