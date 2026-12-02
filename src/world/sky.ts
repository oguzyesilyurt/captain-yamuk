import * as THREE from 'three';

/** Gün batımı paleti. Gökyüzü, deniz ve ışıklar aynı uniform nesnelerini paylaşır. */
export interface Atmosphere {
  sunDir: THREE.Vector3;
  uniforms: {
    uSunDir: { value: THREE.Vector3 };
    uSunColor: { value: THREE.Color };
    uZenith: { value: THREE.Color };
    uMid: { value: THREE.Color };
    uHorizon: { value: THREE.Color };
    uTime: { value: number };
  };
}

export function sunsetAtmosphere(): Atmosphere {
  // Güneş: kıç-iskele yönünde, ufkun ~7° üstünde
  const sunDir = new THREE.Vector3(-0.93, 0.13, -0.34).normalize();
  return {
    sunDir,
    uniforms: {
      uSunDir: { value: sunDir },
      uSunColor: { value: new THREE.Color('#ffc27a') },
      uZenith: { value: new THREE.Color('#2e3f82') },
      uMid: { value: new THREE.Color('#c0739a') },
      uHorizon: { value: new THREE.Color('#ffae73') },
      uTime: { value: 0 },
    },
  };
}

/** Öğleden sonra paleti (DP operasyonu): okunaklı, sıcak tonlu gündüz. */
export function dayAtmosphere(): Atmosphere {
  // Güneş: varsayılan kamera (sancak-kıç omuzluğu) arkasında, ~38° yükseklikte
  const sunDir = new THREE.Vector3(-0.52, 0.62, 0.58).normalize();
  return {
    sunDir,
    uniforms: {
      uSunDir: { value: sunDir },
      uSunColor: { value: new THREE.Color('#ffeccc') },
      uZenith: { value: new THREE.Color('#2f6db0') },
      uMid: { value: new THREE.Color('#80b8e2') },
      uHorizon: { value: new THREE.Color('#e8e0cc') },
      uTime: { value: 0 },
    },
  };
}

/** Gökyüzü + deniz shader'larının ortak GLSL parçası. */
export const SKY_GLSL = /* glsl */ `
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uZenith;
uniform vec3 uMid;
uniform vec3 uHorizon;
uniform float uTime;

float cyHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float cyNoise(vec2 p) {
  vec2 i = floor(p); vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(cyHash(i), cyHash(i + vec2(1.0, 0.0)), u.x), mix(cyHash(i + vec2(0.0, 1.0)), cyHash(i + vec2(1.0, 1.0)), u.x), u.y);
}
float cyFbm(vec2 p) {
  float v = 0.0; float a = 0.5;
  for (int i = 0; i < 3; i++) { v += a * cyNoise(p); p = p * 2.03 + 11.7; a *= 0.5; }
  return v;
}

// Ufuk → orta → zenit gradyanı + güneş halesi (disk hariç)
vec3 skyColor(vec3 d) {
  float h = d.y;
  float s = max(dot(d, uSunDir), 0.0);
  // güneş tarafında ufuk daha sıcak ve geniş
  float warm = pow(s, 3.0);
  vec3 horizon = mix(uHorizon * vec3(0.95, 0.82, 0.86), uHorizon, 0.45 + 0.55 * warm);
  vec3 c = mix(horizon, uMid, smoothstep(0.0, 0.22 + 0.12 * warm, h));
  c = mix(c, uZenith, smoothstep(0.18, 0.75, h));
  c = mix(c, horizon * 0.92, smoothstep(0.0, -0.08, h)); // ufuk altı
  c += uSunColor * (pow(s, 6.0) * 0.28 + pow(s, 48.0) * 0.55);
  return c;
}
`;

export function createSky(atm: Atmosphere, clouds: boolean): THREE.Mesh {
  const mat = new THREE.ShaderMaterial({
    uniforms: atm.uniforms,
    defines: clouds ? { CLOUDS: 1 } : {},
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        gl_Position = p.xyww; // sonsuz uzaklık
      }
    `,
    fragmentShader: /* glsl */ `
      ${SKY_GLSL}
      varying vec3 vDir;
      void main() {
        vec3 d = normalize(vDir);
        vec3 c = skyColor(d);
        float s = max(dot(d, uSunDir), 0.0);
        // güneş diski (yumuşak kenar)
        c = mix(c, vec3(1.0, 0.93, 0.78) * 2.4, smoothstep(0.99935, 0.99965, s));
        #ifdef CLOUDS
        // stilize, ufka yakın uzun bulut şeritleri
        if (d.y > 0.0) {
          vec2 uv = d.xz / (d.y + 0.12);
          uv *= vec2(0.55, 1.6);
          float n = cyFbm(uv * 0.9 + vec2(uTime * 0.004, 0.0));
          float band = smoothstep(0.02, 0.1, d.y) * (1.0 - smoothstep(0.22, 0.5, d.y));
          float cl = smoothstep(0.55, 0.72, n) * band;
          vec3 lit = mix(uMid * 1.05, uSunColor * 1.25, pow(s, 2.0));
          vec3 cc = mix(lit, uHorizon * 1.1, 0.35);
          c = mix(c, cc, cl * 0.75);
        }
        #endif
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1000, 48, 24), mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = -10;
  return mesh;
}
