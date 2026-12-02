import * as THREE from 'three';
import { disposeObject } from './dispose';
import type { QualityProfile } from './quality';

export interface SceneContext {
  renderer: THREE.WebGLRenderer;
  quality: QualityProfile;
}

/** Tüm oyun sahnelerinin temel sınıfı. */
export abstract class GameScene {
  abstract readonly id: string;
  /** true ise dikey ekranda "telefonu çevir" uyarısı gösterilir. */
  readonly requiresLandscape: boolean = false;
  /** 'menu': oyun HUD'u ve duraklatma menüsü gösterilmez, arka plan animasyonu sürer. */
  readonly hud: 'game' | 'menu' = 'game';
  readonly scene = new THREE.Scene();
  abstract readonly camera: THREE.Camera;

  /** Asset yükleme / kurulum. Sahne görünmeden önce tamamlanır. */
  async init(_ctx: SceneContext): Promise<void> {}

  abstract update(dt: number, elapsed: number): void;

  /** Ana sahneden sonra aynı renderer ile çizilen isteğe bağlı 3B ön plan. */
  renderOverlay(_renderer: THREE.WebGLRenderer): void {}

  resize(width: number, height: number): void {
    const cam = this.camera;
    if (cam instanceof THREE.PerspectiveCamera) {
      cam.aspect = width / Math.max(1, height);
      cam.updateProjectionMatrix();
    }
  }

  applyQuality(_q: QualityProfile): void {}

  onPause(): void {}
  onResume(): void {}

  /** Alt sınıflar ek kaynakları (event listener, ses vb.) temizleyip super.dispose() çağırmalı. */
  dispose(): void {
    disposeObject(this.scene);
    this.scene.clear();
  }
}

export type SceneLoader = () => Promise<GameScene>;
