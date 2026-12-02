import * as THREE from 'three';
import type { QualityProfile } from './quality';
import { SceneManager } from './sceneManager';

export type PauseReason = 'background' | 'user' | 'orientation';

export interface FrameStats {
  fps: number;
  /** Dinamik çözünürlük ölçeği (1 = tam) */
  scale: number;
  pixelRatio: number;
  drawCalls: number;
  triangles: number;
  geometries: number;
  textures: number;
}

/** Renderer, oyun döngüsü, duraklatma, dinamik çözünürlük ve FPS ölçümü. */
export class Engine {
  readonly renderer: THREE.WebGLRenderer;
  readonly scenes: SceneManager;
  quality: QualityProfile;
  stats: FrameStats = { fps: 0, scale: 1, pixelRatio: 1, drawCalls: 0, triangles: 0, geometries: 0, textures: 0 };

  private scale = 1;
  private pauses = new Set<PauseReason>();
  private running = false;
  private lastTime = 0;
  private elapsed = 0;
  private frames = 0;
  private sampleStart = 0;
  private goodSeconds = 0;
  private secondListeners = new Set<(s: FrameStats) => void>();
  private pauseListeners = new Set<(paused: boolean) => void>();
  /** Duraklatılmamış toplam oyun süresi (sn) — istatistik için. */
  activeTime = 0;

  constructor(
    private canvas: HTMLCanvasElement,
    quality: QualityProfile,
  ) {
    this.quality = quality;
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: quality.level !== 'low', // yalnızca açılışta seçilebilir
      powerPreference: 'high-performance',
      alpha: false,
      stencil: false,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    // Gölge + ana + kaplama geçişlerinin toplamını ölçmek için kare başında elle sıfırlanır.
    this.renderer.info.autoReset = false;

    this.scenes = new SceneManager(this.renderer, () => this.quality, () => this.size());
    this.scenes.onChange(() => this.applyQuality(this.quality));

    window.addEventListener('resize', this.onResize);
    window.visualViewport?.addEventListener('resize', this.onResize);
    this.canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      this.pause('background');
    });
    this.canvas.addEventListener('webglcontextrestored', () => this.resume('background'));
    this.applyQuality(quality);
  }

  get isPaused(): boolean {
    return this.pauses.size > 0;
  }

  size(): { width: number; height: number } {
    return { width: Math.max(1, window.innerWidth), height: Math.max(1, window.innerHeight) };
  }

  applyQuality(q: QualityProfile): void {
    const shadowChanged = this.renderer.shadowMap.enabled !== q.shadows;
    this.quality = q;
    this.scale = Math.min(q.maxScale, Math.max(q.minScale, this.scale));
    this.renderer.shadowMap.enabled = q.shadows;
    const scene = this.scenes.current;
    if (scene) {
      scene.applyQuality(q);
      if (shadowChanged) {
        scene.scene.traverse((o) => {
          const mat = (o as THREE.Mesh).material;
          if (mat) for (const m of Array.isArray(mat) ? mat : [mat]) m.needsUpdate = true;
        });
      }
    }
    this.onResize();
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    this.lastTime = performance.now();
    this.sampleStart = this.lastTime;
    this.frames = 0;
    this.renderer.setAnimationLoop(this.frame);
  }

  pause(reason: PauseReason): void {
    const was = this.isPaused;
    this.pauses.add(reason);
    if (was) return;
    this.renderer.setAnimationLoop(null);
    this.running = false;
    this.scenes.current?.onPause();
    for (const l of this.pauseListeners) l(true);
  }

  resume(reason: PauseReason): void {
    this.pauses.delete(reason);
    if (this.isPaused) return;
    this.scenes.current?.onResume();
    this.start(); // lastTime sıfırlanır → dönüşte dev dt sıçraması olmaz
    for (const l of this.pauseListeners) l(false);
  }

  onSecond(l: (s: FrameStats) => void): () => void {
    this.secondListeners.add(l);
    return () => this.secondListeners.delete(l);
  }

  onPauseChange(l: (paused: boolean) => void): () => void {
    this.pauseListeners.add(l);
    return () => this.pauseListeners.delete(l);
  }

  private onResize = (): void => {
    const { width, height } = this.size();
    const pr = Math.min(window.devicePixelRatio || 1, this.quality.maxPixelRatio) * this.scale;
    this.renderer.setPixelRatio(pr);
    this.renderer.setSize(width, height, false);
    this.stats.pixelRatio = pr;
    this.scenes.current?.resize(width, height);
  };

  private frame = (now: number): void => {
    const dt = Math.min(0.1, Math.max(0, (now - this.lastTime) / 1000));
    this.lastTime = now;
    this.elapsed += dt;
    this.activeTime += dt;

    this.frames++;
    const span = now - this.sampleStart;
    if (span >= 1000) {
      this.stats.fps = (this.frames * 1000) / span;
      this.stats.drawCalls = this.renderer.info.render.calls;
      this.stats.triangles = this.renderer.info.render.triangles;
      this.stats.geometries = this.renderer.info.memory.geometries;
      this.stats.textures = this.renderer.info.memory.textures;
      this.frames = 0;
      this.sampleStart = now;
      this.adaptResolution(this.stats.fps);
      this.stats.scale = this.scale;
      for (const l of this.secondListeners) l(this.stats);
    }

    // setSize çizim tamponunu temizler. Dinamik ölçek güncellemesinden SONRA çiz;
    // aksi halde düşük FPS'de ve ekran görüntülerinde boş bir kare görünür.
    const s = this.scenes.current;
    if (s) {
      this.renderer.info.reset();
      s.update(dt, this.elapsed);
      this.renderer.render(s.scene, s.camera);
      s.renderOverlay(this.renderer);
      if (this.canvas.dataset.scene !== s.id) this.canvas.dataset.scene = s.id;
    }
  };

  /** Dinamik çözünürlük: FPS düşerse ölçeği indir, uzun süre iyi giderse yavaşça yükselt. */
  private adaptResolution(fps: number): void {
    const q = this.quality;
    let next = this.scale;
    if (fps < 45) {
      next = Math.max(q.minScale, this.scale - 0.1);
      this.goodSeconds = 0;
    } else if (fps > 56) {
      if (++this.goodSeconds >= 3) {
        next = Math.min(q.maxScale, this.scale + 0.05);
        this.goodSeconds = 0;
      }
    } else {
      this.goodSeconds = 0;
    }
    if (Math.abs(next - this.scale) > 1e-3) {
      this.scale = next;
      this.onResize();
    }
  }
}
