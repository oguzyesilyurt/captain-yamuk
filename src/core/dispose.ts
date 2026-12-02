import * as THREE from 'three';

/**
 * Bir nesne ağacındaki tüm geometry/material/texture kaynaklarını serbest bırakır.
 * Sahneler arası paylaşılan kaynaklar `userData.shared = true` ile işaretlenirse atlanır.
 */
export function disposeObject(root: THREE.Object3D): void {
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();
  const textures = new Set<THREE.Texture>();

  const collectTexture = (v: unknown) => {
    if (v instanceof THREE.Texture && !v.userData.shared) textures.add(v);
  };

  root.traverse((obj) => {
    const mesh = obj as Partial<THREE.Mesh> & THREE.Object3D;
    if (mesh.geometry instanceof THREE.BufferGeometry && !mesh.geometry.userData.shared) geometries.add(mesh.geometry);
    const mat = mesh.material;
    if (mat) {
      for (const m of Array.isArray(mat) ? mat : [mat]) {
        if (m.userData.shared) continue;
        materials.add(m);
        for (const value of Object.values(m)) collectTexture(value);
        const uniforms = (m as THREE.ShaderMaterial).uniforms;
        if (uniforms) for (const u of Object.values(uniforms)) collectTexture(u?.value);
      }
    }
    if (obj instanceof THREE.InstancedMesh) obj.dispose();
    if (obj instanceof THREE.Light) {
      const shadow = (obj as THREE.DirectionalLight).shadow;
      shadow?.map?.dispose();
    }
  });

  if (root instanceof THREE.Scene) {
    collectTexture(root.background);
    collectTexture(root.environment);
  }

  geometries.forEach((g) => g.dispose());
  materials.forEach((m) => m.dispose());
  textures.forEach((t) => t.dispose());
}
