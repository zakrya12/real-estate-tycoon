import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { clone as cloneSkeleton } from "three/examples/jsm/utils/SkeletonUtils.js";

type Fit = { height?: number; width?: number; depth?: number };
type LoadedGLTF = { scene: THREE.Group; animations: THREE.AnimationClip[] };
const loader = new GLTFLoader();
loader.setMeshoptDecoder(MeshoptDecoder);
const cache = new Map<string, Promise<LoadedGLTF>>();
const mixers = new Set<THREE.AnimationMixer>();
const activeActions = new WeakMap<THREE.Group, Map<string, THREE.AnimationAction>>();

const naturalTextures = new WeakMap<THREE.Texture, THREE.Texture>();

function naturalizeTexture(texture: THREE.Texture, saturation = 0.94) {
  const cached = naturalTextures.get(texture);
  if (cached) return cached;
  try {
    const image = texture.image as { width?: number; height?: number } & CanvasImageSource;
    const width = image.width ?? 0;
    const height = image.height ?? 0;
    if (!width || !height) return texture;
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d", { willReadFrequently: true });
    if (!context) return texture;
    context.drawImage(image, 0, 0, width, height);
    const pixels = context.getImageData(0, 0, width, height);
    const data = pixels.data;
    for (let i = 0; i < data.length; i += 4) {
      const luminance = data[i] * 0.2126 + data[i + 1] * 0.7152 + data[i + 2] * 0.0722;
      data[i] = luminance + (data[i] - luminance) * saturation;
      data[i + 1] = luminance + (data[i + 1] - luminance) * saturation;
      data[i + 2] = luminance + (data[i + 2] - luminance) * saturation;
    }
    context.putImageData(pixels, 0, 0);
    const graded = new THREE.CanvasTexture(canvas);
    graded.colorSpace = texture.colorSpace;
    graded.wrapS = texture.wrapS;
    graded.wrapT = texture.wrapT;
    graded.repeat.copy(texture.repeat);
    graded.offset.copy(texture.offset);
    graded.center.copy(texture.center);
    graded.rotation = texture.rotation;
    graded.flipY = texture.flipY;
    graded.magFilter = texture.magFilter;
    graded.minFilter = texture.minFilter;
    graded.anisotropy = texture.anisotropy;
    graded.generateMipmaps = texture.generateMipmaps;
    graded.needsUpdate = true;
    naturalTextures.set(texture, graded);
    return graded;
  } catch {
    // Keep the original texture on devices that cannot read its image pixels.
    return texture;
  }
}

function source(url: string): Promise<LoadedGLTF> {
  let pending = cache.get(url);
  if (!pending) {
    pending = MeshoptDecoder.ready.then(() => loader.loadAsync(url)).then((gltf) => {
      gltf.scene.traverse((node) => {
        if (!(node instanceof THREE.Mesh)) return;
        node.castShadow = true;
        node.receiveShadow = true;
        node.frustumCulled = true;
        const materials = Array.isArray(node.material) ? node.material : [node.material];
        for (const material of materials) {
          if (material instanceof THREE.MeshStandardMaterial) {
            // Keep downloaded character/building assets readable under the bright outdoor sky.
            material.envMapIntensity = Math.min(Math.max(material.envMapIntensity, 0.45), 1.0);
            material.roughness = Math.max(material.roughness, 0.38);
            const hsl = { h: 0, s: 0, l: 0 };
            material.color.getHSL(hsl);
            // Natural color grading: avoid the artificial saturation boost that made imported assets look toy-like.
            material.color.setHSL(hsl.h, Math.min(1, hsl.s * 0.96), THREE.MathUtils.clamp(hsl.l * 0.99, 0, 1));
            material.needsUpdate = true;
          }
        }
      });
      return { scene: gltf.scene, animations: gltf.animations };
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

function addWorkerSafetyGear(model: THREE.Group) {
  const findBone = (pattern: RegExp) => {
    let found: THREE.Bone | null = null;
    model.traverse((node) => { if (!found && (node as THREE.Bone).isBone && pattern.test(node.name)) found = node as THREE.Bone; });
    return found;
  };
  const spine = findBone(/spine2|spine_02|chest/i);
  const head = findBone(/head$/i);
  const vestMat = new THREE.MeshStandardMaterial({ color: 0xff6a16, roughness: 0.78, metalness: 0.02 });
  const stripeMat = new THREE.MeshStandardMaterial({ color: 0xe6e7e5, roughness: 0.42, metalness: 0.08 });
  const helmetMat = new THREE.MeshStandardMaterial({ color: 0xf4c928, roughness: 0.36 });
  if (spine) {
    const vest = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.58, 0.27), vestMat);
    vest.position.set(0, 0.12, 0.015);
    spine.add(vest);
    for (const y of [-0.02, 0.24]) {
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.49, 0.045, 0.278), stripeMat);
      stripe.position.set(0, y, 0.018);
      spine.add(stripe);
    }
  }
  if (head) {
    const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.145, 18, 12, 0, Math.PI * 2, 0, Math.PI / 2), helmetMat);
    helmet.scale.set(1.12, 0.62, 1.08);
    helmet.position.y = 0.105;
    head.add(helmet);
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.025, 24), helmetMat);
    brim.position.y = 0.045;
    head.add(brim);
  }
}

export async function upgradeGroupWithGLB(target: THREE.Group, url: string, fit: Fit) {
  try {
    const loaded = await source(url);
    if (target.userData.assetUpgradeCancelled) return false;
    const model = loaded.scene.clone(true);
    fitModel(model, fit);
    target.add(model);
    for (const child of target.children) if (child !== model) child.visible = false;
    target.userData.loadedAsset = url;
    return true;
  } catch (error) {
    console.warn("Optional GLB failed; keeping built-in fallback.", url, error);
    return false;
  }
}

export async function upgradeGroupWithRocketbox(
  target: THREE.Group,
  avatarId: string,
  role: "player" | "pedestrian" | "worker" = "pedestrian",
) {
  const gender = avatarId.startsWith("Female_") ? "female" : "male";
  try {
    const [loaded, animationSet] = await Promise.all([
      source(`/3d-assets/rocketbox/${avatarId}.low.glb`),
      source(`/3d-assets/rocketbox-animations/rocketbox-anims-${gender}.glb`),
    ]);
    if (target.userData.assetUpgradeCancelled) return false;
    if (!loaded.scene || !animationSet.animations.length) {
      throw new Error(`Rocketbox avatar or animation clips missing: ${avatarId}`);
    }
    const model = cloneSkeleton(loaded.scene) as THREE.Group;
    fitModel(model, { height: role === "player" ? 1.78 : 1.74 });
    model.traverse((node) => {
      if (!(node instanceof THREE.Mesh)) return;
      node.castShadow = true;
      node.receiveShadow = true;
      node.frustumCulled = true;
      const sourceMaterials = Array.isArray(node.material) ? node.material : [node.material];
      const realisticMaterials = sourceMaterials.map((sourceMaterial) => {
        const material = sourceMaterial.clone();
        if (material instanceof THREE.MeshStandardMaterial) {
          if (material.map) material.map = naturalizeTexture(material.map, 0.94);
          const hsl = { h: 0, s: 0, l: 0 };
          material.color.getHSL(hsl);
          material.color.setHSL(hsl.h, Math.min(1, hsl.s * 0.94), THREE.MathUtils.clamp(hsl.l * 0.99, 0, 1));
          material.envMapIntensity = Math.min(Math.max(material.envMapIntensity, 0.42), 0.78);
          material.roughness = THREE.MathUtils.clamp(material.roughness, 0.52, 0.9);
          material.metalness = Math.min(material.metalness, 0.12);
          material.needsUpdate = true;
        }
        return material;
      });
      node.material = Array.isArray(node.material) ? realisticMaterials : realisticMaterials[0];
    });
    target.add(model);
    for (const child of target.children) if (child !== model) child.visible = false;
    const mixer = new THREE.AnimationMixer(model);
    mixers.add(mixer);
    const actions = new Map<string, THREE.AnimationAction>();
    for (const clip of animationSet.animations) {
      const key = clip.name.toLowerCase();
      actions.set(key, mixer.clipAction(clip));
    }
    activeActions.set(target, actions);
    target.userData.assetMixer = mixer;
    target.userData.loadedAsset = `rocketbox:${avatarId}`;
    const initial = [...actions.keys()].find((key) => /idle/.test(key))
      ?? actions.keys().next().value;
    if (initial) {
      actions.get(initial)!.reset().setLoop(THREE.LoopRepeat, Infinity).play();
      actions.get(initial)!.setEffectiveTimeScale(0.72);
    }
    target.userData.assetMotion = initial;
    return true;
  } catch (error) {
    console.warn("Rocketbox avatar failed; keeping procedural fallback.", avatarId, error);
    return false;
  }
}

export async function upgradeGroupWithAnimatedGLB(
  target: THREE.Group,
  url: string,
  fit: Fit,
  role: "player" | "pedestrian" | "worker" = "pedestrian",
) {
  try {
    const loaded = await source(url);
    if (target.userData.assetUpgradeCancelled) return false;
    // A static GLB must never replace the articulated procedural fallback.
    if (!loaded.animations.length) {
      console.warn("Animated character asset has no animation clips; keeping procedural character.", url);
      return false;
    }
    const model = cloneSkeleton(loaded.scene) as THREE.Group;
    fitModel(model, fit);
    if (role === "worker") addWorkerSafetyGear(model);
    target.add(model);
    for (const child of target.children) if (child !== model) child.visible = false;
    const mixer = new THREE.AnimationMixer(model);
    mixers.add(mixer);
    const actions = new Map<string, THREE.AnimationAction>();
    for (const clip of loaded.animations) {
      const key = clip.name.toLowerCase();
      actions.set(key, mixer.clipAction(clip));
    }
    activeActions.set(target, actions);
    target.userData.assetMixer = mixer;
    target.userData.loadedAsset = url;
    const initial = [...actions.keys()].find((key) => /idle|stand/.test(key))
      ?? [...actions.keys()].find((key) => /walk|jog|run/.test(key))
      ?? actions.keys().next().value;
    if (initial) {
      const action = actions.get(initial)!;
      action.reset().setLoop(THREE.LoopRepeat, Infinity).play();
      action.setEffectiveTimeScale(/idle|stand/.test(initial) ? 0.35 : 1);
    }
    target.userData.assetMotion = initial;
    return true;
  } catch (error) {
    console.warn("Animated GLB failed; keeping built-in fallback.", url, error);
    return false;
  }
}

export function setAnimatedMotion(target: THREE.Group, motion: "idle" | "walk" | "run" | "work") {
  const actions = activeActions.get(target);
  if (!actions?.size) return;
  const terms = motion === "work" ? /work|carry|chop|idle/ : motion === "idle" ? /idle|stand/ : motion === "run" ? /run|sprint/ : /walk|jog/;
  // Many free humanoid GLBs contain a single clip named "mixamo.com" rather
  // than separate Idle/Walk/Run clips. Keep that clip alive instead of stopping
  // the whole character every frame when a semantic clip name is unavailable.
  const namedKey = [...actions.keys()].find((key) => terms.test(key));
  const currentKey = String(target.userData.assetMotion ?? "");
  const nextKey = namedKey ?? (actions.has(currentKey) ? currentKey : actions.keys().next().value);
  if (!nextKey) return;
  const next = actions.get(nextKey)!;
  const speed = motion === "idle" ? 0.28 : motion === "run" ? 1.22 : motion === "work" ? 0.68 : 1;
  if (currentKey === nextKey) {
    next.setEffectiveTimeScale(speed);
    return;
  }
  const current = actions.get(currentKey);
  next.reset().setLoop(THREE.LoopRepeat, Infinity).setEffectiveTimeScale(speed).fadeIn(0.22).play();
  current?.fadeOut(0.22);
  target.userData.assetMotion = nextKey;
}

export function updateAnimatedAssets(delta: number) {
  for (const mixer of mixers) mixer.update(delta);
}

export function cancelAssetUpgrade(target: THREE.Group) {
  target.userData.assetUpgradeCancelled = true;
  const mixer = target.userData.assetMixer as THREE.AnimationMixer | undefined;
  if (mixer) mixers.delete(mixer);
}
