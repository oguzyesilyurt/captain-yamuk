import * as THREE from 'three';
import type { QualityProfile } from '../core/quality';
import { SKY_GLSL, type Atmosphere } from './sky';

/** Gerstner dalgası: yön (x,z), diklik, dalga boyu (m). */
interface Wave {
  dx: number;
  dz: number;
  steep: number;
  length: number;
}

const WAVES: Wave[] = [
  { dx: 1.0, dz: 0.35, steep: 0.16, length: 26 },
  { dx: 0.6, dz: -0.8, steep: 0.12, length: 14 },
  { dx: -0.3, dz: 1.0, steep: 0.07, length: 8.5 },
  { dx: 0.9, dz: -0.15, steep: 0.045, length: 4.6 },
];
const TIME_SCALE = 0.55; // stilize: biraz daha sakin hareket
const FADE_START = 140;
const FADE_END = 420;

export interface ShipFoamSource {
  x: number;
  z: number;
  heading: number; // radyan, +x yönünden saat yönü tersine (y ekseni)
  halfLength: number;
  halfBeam: number;
  /** 0..1: ilerleme izi uzunluğu/şiddeti */
  wake: number;
  /** 0..1: itici çalkantısı (DP'de sabit dururken) */
  wash: number;
}

/**
 * Stilize hareketli deniz: Gerstner dalgaları, sırt köpüğü, gövde köpüğü, gemi izi,
 * güneş parıltısı ve gökyüzü yansıması. Merkezde sık, uzakta seyrek polar ızgara.
 */
export class Sea {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private uniforms: Record<string, THREE.IUniform>;
  private level: string | null = null;
  /** Dalga genliği çarpanı (1 = menüdeki sakin deniz). */
  private amp = 1;

  /** @param markers DP hedef alanı ve yön çizgilerini su yüzeyine çizer. */
  constructor(atm: Atmosphere, private markers = false) {
    this.uniforms = {
      ...atm.uniforms,
      uWaves: { value: WAVES.map((w) => new THREE.Vector4(w.dx, w.dz, w.steep, w.length)) },
      uTimeScale: { value: TIME_SCALE },
      uFade: { value: new THREE.Vector2(FADE_START, FADE_END) },
      uDeep: { value: new THREE.Color('#0a2c4c') },
      uShallow: { value: new THREE.Color('#1d6a86') },
      uFoam: { value: new THREE.Color('#fff4ea') },
      uShip: { value: new THREE.Vector4(0, 0, 1, 0) },
      uHull: { value: new THREE.Vector4(20, 4.6, 0, 0) },
      uFogRange: { value: new THREE.Vector2(160, 560) },
      uAmp: { value: 1 },
      uMarkTarget: { value: new THREE.Vector4(0, 0, 1, 0) },
      uMarkColor: { value: new THREE.Color('#5dffa0') },
      uMarkZone: { value: 4 },
      uSpec: { value: 1 },
    };
    const mat = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      vertexShader: VERT,
      fragmentShader: FRAG,
    });
    this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), mat);
    this.mesh.frustumCulled = false;
  }

  applyQuality(q: QualityProfile): void {
    if (this.level === q.level) return;
    this.level = q.level;
    const rings = q.level === 'high' ? 110 : q.level === 'medium' ? 84 : 60;
    const segs = q.level === 'high' ? 180 : q.level === 'medium' ? 136 : 96;
    this.mesh.geometry.dispose();
    this.mesh.geometry = polarGrid(rings, segs, 0.6, 620);
    const m = this.mesh.material;
    const defines: Record<string, number> = {};
    if (q.effects) defines.HQ = 1;
    if (this.markers) defines.DP_MARKERS = 1;
    m.defines = defines;
    m.needsUpdate = true;
  }

  setShip(s: ShipFoamSource): void {
    (this.uniforms.uShip.value as THREE.Vector4).set(s.x, s.z, Math.cos(s.heading), Math.sin(s.heading));
    (this.uniforms.uHull.value as THREE.Vector4).set(s.halfLength, s.halfBeam, s.wake, s.wash);
  }

  /** Güneş parıltısı şiddeti (gündüz yüksek güneşte azaltılır). */
  setSpecular(k: number): void {
    this.uniforms.uSpec.value = k;
  }

  /** Dalga şiddeti: genlik çarpanı (0.5 sakin … 2.2 fırtına). */
  setAmplitude(a: number): void {
    this.amp = a;
    this.uniforms.uAmp.value = a;
  }

  /**
   * DP işaretleri: hedef konum/yön (gemi ayak izi + kesikli yön çizgisi) ve durum rengi.
   * heading: setShip ile aynı kural. zone: ayak izi çevresindeki tolerans payı (m).
   */
  setMarkers(x: number, z: number, heading: number, color: THREE.ColorRepresentation, zone: number): void {
    (this.uniforms.uMarkTarget.value as THREE.Vector4).set(x, z, Math.cos(heading), Math.sin(heading));
    (this.uniforms.uMarkColor.value as THREE.Color).set(color);
    this.uniforms.uMarkZone.value = zone;
  }

  /** Yaklaşık su yüksekliği (yatay Gerstner kayması ihmal). Gemi salınımı için. */
  heightAt(x: number, z: number, t: number): number {
    const r = Math.hypot(x - this.mesh.position.x, z - this.mesh.position.z);
    const fade = 1 - smooth(FADE_START, FADE_END, r);
    let y = 0;
    for (const w of WAVES) {
      const k = (Math.PI * 2) / w.length;
      const c = Math.sqrt(9.8 / k);
      const len = Math.hypot(w.dx, w.dz);
      const f = k * ((w.dx / len) * x + (w.dz / len) * z - c * t * TIME_SCALE);
      y += ((w.steep * this.amp * fade) / k) * Math.sin(f);
    }
    return y;
  }
}

function smooth(a: number, b: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

/** Merkezde yoğun, dışarı doğru üstel aralıklı halkalar. */
function polarGrid(rings: number, segs: number, r0: number, r1: number): THREE.BufferGeometry {
  const verts = 1 + rings * segs;
  const pos = new Float32Array(verts * 3);
  const idx: number[] = [];
  const k = Math.pow(r1 / r0, 1 / (rings - 1));
  let p = 3; // 0 = merkez
  for (let i = 0; i < rings; i++) {
    const r = r0 * Math.pow(k, i);
    const off = (i % 2) * 0.5; // tuğla deseni: daha düzgün üçgenler
    for (let j = 0; j < segs; j++) {
      const a = ((j + off) / segs) * Math.PI * 2;
      pos[p++] = Math.cos(a) * r;
      pos[p++] = 0;
      pos[p++] = Math.sin(a) * r;
    }
  }
  for (let j = 0; j < segs; j++) idx.push(0, 1 + ((j + 1) % segs), 1 + j);
  for (let i = 0; i < rings - 1; i++) {
    const a = 1 + i * segs;
    const b = a + segs;
    for (let j = 0; j < segs; j++) {
      const j1 = (j + 1) % segs;
      idx.push(a + j, a + j1, b + j);
      idx.push(a + j1, b + j1, b + j);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setIndex(idx);
  return g;
}

const VERT = /* glsl */ `
uniform float uTime;
uniform float uTimeScale;
uniform vec4 uWaves[4];
uniform vec2 uFade;
uniform float uAmp;
varying vec3 vWorld;
varying vec3 vNormal;
varying float vCrest;

void main() {
  vec3 p = (modelMatrix * vec4(position, 1.0)).xyz;
  vec3 base = p;
  float fade = 1.0 - smoothstep(uFade.x, uFade.y, length(base.xz - modelMatrix[3].xz));
  vec3 tangent = vec3(1.0, 0.0, 0.0);
  vec3 binormal = vec3(0.0, 0.0, 1.0);
  float t = uTime * uTimeScale;
  float crest = 0.0;
  for (int i = 0; i < 4; i++) {
    vec4 w = uWaves[i];
    float k = 6.2831853 / w.w;
    float c = sqrt(9.8 / k);
    vec2 d = normalize(w.xy);
    float st = w.z * uAmp * fade;
    float f = k * (dot(d, base.xz) - c * t);
    float a = st / k;
    float sf = sin(f); float cf = cos(f);
    tangent += vec3(-d.x * d.x * st * sf, d.x * st * cf, -d.x * d.y * st * sf);
    binormal += vec3(-d.x * d.y * st * sf, d.y * st * cf, -d.y * d.y * st * sf);
    p += vec3(d.x * a * cf, a * sf, d.y * a * cf);
    crest += st * sf;
  }
  vNormal = normalize(cross(binormal, tangent));
  vWorld = p;
  vCrest = crest;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}
`;

const FRAG = /* glsl */ `
${SKY_GLSL}
uniform vec3 uDeep;
uniform vec3 uShallow;
uniform vec3 uFoam;
uniform vec4 uShip;   // x, z, cos(h), sin(h)
uniform vec4 uHull;   // yarı boy, yarı en, iz, itici çalkantısı
uniform vec2 uFogRange;
uniform float uAmp;
uniform vec4 uMarkTarget; // x, z, cos(h), sin(h)
uniform vec3 uMarkColor;
uniform float uMarkZone;
uniform float uSpec;
varying vec3 vWorld;
varying vec3 vNormal;
varying float vCrest;

// gövde planına yaklaşık mesafe (m): baş tarafta daralan en. lp.x = baş yönü
float hullDist(vec2 lp) {
  float bx = clamp((lp.x - uHull.x * 0.25) / (uHull.x * 0.75), 0.0, 1.0);
  float hw = uHull.y * pow(max(1.0 - pow(bx, 2.2), 0.0), 0.55);
  return max(abs(lp.y) - hw, max(lp.x - uHull.x, -uHull.x - lp.x));
}
vec2 toLocal(vec2 p, vec4 frame) {
  vec2 r = p - frame.xy;
  return vec2(r.x * frame.z + r.y * frame.w, -r.x * frame.w + r.y * frame.z);
}
// kenar yumuşatmalı çizgi: d = çizgiye mesafe, w = yarı kalınlık
float lineAA(float d, float w) {
  float fw = fwidth(d) + 1e-4;
  return 1.0 - smoothstep(w - fw, w + fw, d);
}

void main() {
  vec3 N = normalize(vNormal);
  float dist = length(vWorld - cameraPosition);
  float detailFade = 1.0 - smoothstep(30.0, 140.0, dist);

  #ifdef HQ
  // küçük ölçekli kıpırtı: kayan iki gürültüden normal sapması
  vec2 q = vWorld.xz * 0.3;
  float n1 = cyNoise(q + vec2(uTime * 0.35, uTime * 0.12));
  float n2 = cyNoise(q * 1.7 - vec2(uTime * 0.2, -uTime * 0.31));
  N = normalize(N + vec3(n1 - 0.5, 0.0, n2 - 0.5) * 0.14 * detailFade);
  #endif

  vec3 V = normalize(cameraPosition - vWorld);
  float ndv = max(dot(N, V), 0.0);
  float fres = 0.04 + 0.96 * pow(1.0 - ndv, 5.0);
  vec3 R = reflect(-V, N);
  R.y = abs(R.y);
  vec3 refl = mix(skyColor(R), uHorizon * 0.85, 0.3);

  // gövde rengi: dalga sırtı daha açık + güneşe karşı hafif ışık geçirgenliği
  float h = clamp(vCrest * 1.6 + 0.5, 0.0, 1.0);
  vec3 body = mix(uDeep, uShallow, h * 0.75);
  float sss = pow(max(dot(-V, uSunDir) * 0.5 + 0.5, 0.0), 4.0) * h;
  body += uSunColor * vec3(0.25, 0.55, 0.45) * sss * 0.5;
  float diff = max(dot(N, uSunDir), 0.0);
  body *= 0.55 + 0.6 * diff;
  vec3 col = mix(body, refl, clamp(fres * 0.62, 0.0, 1.0));

  // güneş yolu: stilize parıltı
  float sd = max(dot(R, uSunDir), 0.0);
  float spec = pow(sd, 320.0) * 5.0 + pow(sd, 40.0) * 0.18;
  #ifdef HQ
  float glit = cyNoise(vWorld.xz * 2.2 + uTime * 0.8);
  spec += smoothstep(0.985, 0.997, sd) * smoothstep(0.6, 0.85, glit) * 2.5;
  #endif
  col += uSunColor * spec * uSpec;

  // ---- köpük ----
  float fn = cyFbm(vWorld.xz * 0.35 + vec2(uTime * 0.05, -uTime * 0.03));
  float crestFoam = smoothstep(0.8, 1.15, vCrest * 1.7 + fn * 0.55) * detailFade;

  // gemi yerel koordinatı (x = baş yönü)
  vec2 lp = toLocal(vWorld.xz, uShip);
  float hd = hullDist(lp);
  // gövde içinde su çizilmez: büyük dalgada güverteye taşma / iç içe geçme olmasın
  if (hd < -0.35) discard;
  float fl = cyFbm(lp * 0.6 + vec2(uTime * 0.6, uTime * 0.25));
  float hullFoam = (1.0 - smoothstep(0.0, 0.9 + 1.6 * fl, hd)) * 0.9;
  // pruva dalgası: başın iki yanında
  float bow = smoothstep(uHull.x * 0.6, uHull.x, lp.x) * (1.0 - smoothstep(0.0, 1.8 + 1.8 * fl, hd)) * 0.75;

  // kıç arkası: iz + itici çalkantısı
  float s = -uHull.x - lp.x; // kıçtan geriye mesafe
  float wakeLen = 8.0 + 90.0 * uHull.z;
  float behind = smoothstep(-2.0, 1.0, s);
  float width = uHull.y * 0.75 + max(s, 0.0) * 0.12;
  float lat = abs(lp.y);
  float streak = cyFbm(vec2(lp.x * 0.25 + uTime * (0.8 + 2.0 * uHull.z), lp.y * 1.3));
  float trail = behind * (1.0 - smoothstep(width * 0.4, width, lat)) * exp(-max(s, 0.0) / wakeLen);
  trail *= 0.55 + 0.7 * streak;
  float arms = behind * exp(-abs(lat - (uHull.y + max(s, 0.0) * 0.36)) / 0.9) * exp(-max(s, 0.0) / (wakeLen * 1.4)) * uHull.z;
  float washR = length(vec2(s - 3.5, lp.y * 1.25));
  float wash = uHull.w * (1.0 - smoothstep(1.0, 9.0 + 3.0 * fl, washR)) * behind;
  float boil = cyFbm(lp * 0.9 + vec2(uTime * 1.4, -uTime * 0.9));

  float foam = max(max(crestFoam, hullFoam), max(bow, max(trail, arms * 0.9)));
  foam = max(foam, wash * (0.45 + 0.75 * boil));
  // stilize: yumuşak kenarlı lekeler
  float pattern = cyNoise(vWorld.xz * 1.1 + vec2(uTime * 0.4, 0.0));
  float f = smoothstep(0.35, 0.6, foam * (0.55 + 0.75 * pattern));
  vec3 foamCol = uFoam * (0.6 + 0.45 * diff) + uSunColor * 0.12;
  col = mix(col, foamCol, f * 0.92);
  // çalkantı altı turkuaz parlaklık
  col += vec3(0.05, 0.22, 0.22) * wash * 0.35;

  #ifdef DP_MARKERS
  {
    // Hedef: gemi ayak izi (tolerans payı kadar büyük), hafif dolgu ve kesikli hedef yön çizgisi
    vec2 lt = toLocal(vWorld.xz, uMarkTarget);
    float hdT = hullDist(lt);
    float zone = uMarkZone;
    float pulse = 0.8 + 0.2 * sin(uTime * 3.0);
    float outlineT = lineAA(abs(hdT - zone), 0.28);
    float inner = lineAA(abs(hdT - zone * 0.45), 0.08) * step(0.5, fract(lt.x / 2.0 + 0.25)) * 0.5;
    float fill = (1.0 - smoothstep(zone - 0.6, zone, hdT)) * 0.14;
    float a0 = uHull.x + zone + 1.0;
    float ahead = step(a0, lt.x) * (1.0 - smoothstep(a0 + 48.0, a0 + 58.0, lt.x));
    float astern = step(lt.x, -a0) * (1.0 - smoothstep(a0 + 16.0, a0 + 26.0, -lt.x));
    float dash = step(0.42, fract(lt.x / 3.2));
    float hline = lineAA(abs(lt.y), 0.2) * max(ahead, astern * 0.65) * dash;
    float mk = max(max(outlineT * pulse, inner), max(fill, hline));
    col = mix(col, uMarkColor * 1.15, clamp(mk, 0.0, 1.0) * 0.9);

    // Mevcut yön: pruvadan çıkan düz çizgi + ok ucu
    float c0 = uHull.x + 1.0;
    float tip = uHull.x + 44.0;
    float curLine = lineAA(abs(lp.y), 0.17) * step(c0, lp.x) * step(lp.x, tip - 3.0);
    float back = tip - lp.x;
    float arrow = step(0.0, back) * step(back, 4.2) * (1.0 - smoothstep(back * 0.42 - 0.08, back * 0.42 + 0.08, abs(lp.y)));
    float cur = max(curLine, arrow);
    col = mix(col, vec3(1.0, 0.9, 0.5) * 1.1, cur * 0.95);
  }
  #endif

  // ufka sis: aynı azimuttaki ufuk rengi
  vec3 hdir = normalize(vec3(-V.x, 0.0, -V.z) + vec3(0.0, 0.015, 0.0));
  float fog = smoothstep(uFogRange.x, uFogRange.y, dist);
  col = mix(col, skyColor(hdir), fog);

  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;
