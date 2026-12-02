import type * as THREE from 'three';
import type { QualityProfile } from './quality';
import type { GameScene, SceneLoader } from './scene';

/**
 * Sahneleri lazy yükler (dinamik import), init eder ve eskisini tamamen dispose eder.
 * Üst üste gelen yükleme isteklerinde yalnızca sonuncusu etkinleşir.
 */
export class SceneManager {
  current: GameScene | null = null;
  private token = 0;
  private listeners = new Set<(s: GameScene) => void>();

  constructor(
    private renderer: THREE.WebGLRenderer,
    private getQuality: () => QualityProfile,
    private getSize: () => { width: number; height: number },
  ) {}

  async load(loader: SceneLoader): Promise<GameScene | null> {
    const my = ++this.token;
    const next = await loader();
    await next.init({ renderer: this.renderer, quality: this.getQuality() });
    if (my !== this.token) {
      next.dispose(); // daha yeni bir istek geldi
      return null;
    }
    const { width, height } = this.getSize();
    next.applyQuality(this.getQuality());
    next.resize(width, height);
    // Shader'ları önceden derle: ilk karede takılma olmasın.
    this.renderer.compile(next.scene, next.camera);

    const prev = this.current;
    this.current = next;
    if (prev) {
      prev.dispose();
      this.renderer.renderLists.dispose();
    }
    for (const l of this.listeners) l(next);
    return next;
  }

  onChange(l: (s: GameScene) => void): () => void {
    this.listeners.add(l);
    return () => this.listeners.delete(l);
  }
}
