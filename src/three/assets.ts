import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";

type Fit = { height?: number; width?: number; depth?: number };

const loader = new GLTFLoader();
const cache = new Map<string, Promise<THREE.Group>>();

/**
 * Loads a real glTF/GLB asset once and shares its GPU geometry/materials
 * between cloned scene instances. The procedural model remains as a fallback
 * until the network asset has loaded successfully.
 */
function source(url: string): Promise<THREE.Group> {
  let pending = cache.get(url);
  if (!pending) {
    pending = loader.loadAsync(url).then(({ scene }) => {
      scene.traverse((node) => {
        if (!(node instanceof THREE.Mesh)) return;
        node.castShadow = true;
        node.receiveShadow = true;
        node.frustumCulled = true;
        const materials = Array.isArray(node.material) ? node.material : [node.material];
        for (const material of materials) {
          if (material instanceof THREE.MeshStandardMaterial) {
            material.envMapIntensity = Math.max(material.envMapIntensity, 0.8);
            material.needsUpdate = true;
          }
        }
      });
      return scene;
    });
    cache.set(url, pending);
    pending.catch(() => cache.delete(url));
  }
  return pending;
}

function fitModel(model: THREE.Group, fit: Fit) {
  model.updateMatrixWorld(true);
  const bounds = new THREE.Box3().setFromObject(model);
  const size = bounds.getSize(new THREE.Vector3());
  const factors = [
    fit.height ? fit.height / Math.max(size.y, 0.001) : Infinity,
    fit.width ? fit.width / Math.max(size.x, 0.001) : Infinity,
    fit.depth ? fit.depth / Math.max(size.z, 0.001) : Infinity,
  ].filter(Number.isFinite);
  const scale = factors.length ? Math.min(...factors) : 1;
  model.scale.setScalar(scale);
  model.updateMatrixWorld(true);
  const scaled = new THREE.Box3().setFromObject(model);
  const center = scaled.getCenter(new THREE.Vector3());
  model.position.x -= center.x;
  model.position.y -= scaled.min.y;
  model.position.z -= center.z;
}

/** Replace the visible procedural placeholder only after the GLB is ready. */
export async function upgradeGroupWithGLB(target: THREE.Group, url: string, fit: Fit) {
  try {
    const original = await source(url);
    if (target.userData.assetUpgradeCancelled) return false;
    const model = original.clone(true);
    fitModel(model, fit);
    target.add(model);
    for (const child of target.children) {
      if (child !== model) child.visible = false;
    }
    target.userData.loadedAsset = url;
    return true;
  } catch (error) {
    console.warn("Optional 3D asset could not be loaded; keeping the built-in fallback.", url, error);
    return false;
  }
}

export function cancelAssetUpgrade(target: THREE.Group) {
  target.userData.assetUpgradeCancelled = true;
}
