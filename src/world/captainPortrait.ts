import * as THREE from 'three';
import { disposeObject } from '../core/dispose';
import { Captain } from './captain';

/** Menüdeki 3B portre, oynanabilir karakterle aynı model ve animasyonları kullanır. */
export class CaptainPortrait {
  readonly captain = new Captain();
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(30, 1, 0.2, 15);
  private viewport = new THREE.Vector4();
  private savedViewport = new THREE.Vector4();
  private savedScissor = new THREE.Vector4();

  constructor() {
    this.captain.group.rotation.y = -0.15;
    this.scene.add(this.captain.group);
    this.scene.add(new THREE.HemisphereLight(0xffffff, 0x5c657c, 2));
    const key = new THREE.DirectionalLight(0xfffaf2, 3);
    key.position.set(-2, 4, 4);
    this.scene.add(key);
    const shadow = new THREE.Mesh(
      new THREE.CircleGeometry(0.35, 32),
      new THREE.MeshBasicMaterial({ color: '#102737', transparent: true, opacity: 0.28, depthWrite: false }),
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = -0.012;
    shadow.scale.y = 0.8;
    this.scene.add(shadow);
    this.camera.position.set(1.4, 1.5, 3.7);
    this.camera.lookAt(0, 0.9, 0);
  }

  resize(width: number, height: number): void {
    const portrait = height > width;
    const w = portrait ? width * 0.36 : Math.min(380, Math.max(190, width * 0.22));
    const h = height * (portrait ? 0.27 : 0.5);
    this.viewport.set(width - w - 12, portrait ? height * 0.43 : 42, w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  update(dt: number): void { this.captain.update(dt, 0); }

  render(renderer: THREE.WebGLRenderer): void {
    renderer.getViewport(this.savedViewport);
    renderer.getScissor(this.savedScissor);
    const scissorTest = renderer.getScissorTest();
    const autoClear = renderer.autoClear;
    const stats = { ...renderer.info.render };
    try {
      renderer.setViewport(this.viewport);
      renderer.setScissor(this.viewport);
      renderer.setScissorTest(true);
      renderer.autoClear = false;
      renderer.clearDepth();
      renderer.render(this.scene, this.camera);
      // İkinci render FPS panelindeki ana sahne sayaçlarını silmesin.
      for (const key of ['calls', 'triangles', 'points', 'lines'] as const) renderer.info.render[key] += stats[key];
    } finally {
      renderer.autoClear = autoClear;
      renderer.setViewport(this.savedViewport);
      renderer.setScissor(this.savedScissor);
      renderer.setScissorTest(scissorTest);
    }
  }

  dispose(): void {
    this.scene.remove(this.captain.group);
    this.captain.dispose();
    disposeObject(this.scene);
    this.scene.clear();
  }
}
