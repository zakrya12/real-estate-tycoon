import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { cancelAssetUpgrade } from "./assets";

/** Collects many primitives and merges them into one mesh per material (few draw calls). */
export class Builder {
  private parts = new Map<THREE.Material, THREE.BufferGeometry[]>();
  private stack: THREE.Matrix4[] = [new THREE.Matrix4()];

  private get top() {
    return this.stack[this.stack.length - 1];
  }

  at(x: number, y: number, z: number, ry: number, fn: () => void) {
    const m = new THREE.Matrix4().makeRotationY(ry).setPosition(x, y, z);
    this.stack.push(this.top.clone().multiply(m));
    fn();
    this.stack.pop();
  }

  add(material: THREE.Material, geo: THREE.BufferGeometry, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    geo.dispose();
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(x, y, z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
      new THREE.Vector3(1, 1, 1),
    );
    g.applyMatrix4(this.top.clone().multiply(m));
    // world-scale box projected UVs so textures keep a consistent size
    const p = g.getAttribute("position");
    const n = g.getAttribute("normal");
    const uv = new Float32Array(p.count * 2);
    for (let i = 0; i < p.count; i++) {
      const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
      if (ay >= ax && ay >= az) uv.set([p.getX(i), p.getZ(i)], i * 2);
      else if (ax >= az) uv.set([p.getZ(i), p.getY(i)], i * 2);
      else uv.set([p.getX(i), p.getY(i)], i * 2);
    }
    g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
    g.clearGroups();
    let list = this.parts.get(material);
    if (!list) this.parts.set(material, (list = []));
    list.push(g);
  }

  /** box positioned by its center x/z and BOTTOM y */
  box(m: THREE.Material, w: number, h: number, d: number, x: number, y: number, z: number, ry = 0) {
    this.add(m, new THREE.BoxGeometry(w, h, d), x, y + h / 2, z, 0, ry);
  }

  /** vertical cylinder positioned by BOTTOM y */
  cyl(m: THREE.Material, rt: number, rb: number, h: number, x: number, y: number, z: number, seg = 10) {
    this.add(m, new THREE.CylinderGeometry(rt, rb, h, seg), x, y + h / 2, z);
  }

  /** thin beam between two points */
  beam(m: THREE.Material, a: THREE.Vector3, b: THREE.Vector3, r: number) {
    const dir = b.clone().sub(a);
    const g = new THREE.CylinderGeometry(r, r, dir.length(), 6);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize()));
    this.add(m, g, (a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
  }

  build(castShadow = true) {
    const group = new THREE.Group();
    for (const [material, list] of this.parts) {
      const geo = mergeGeometries(list, false);
      list.forEach((g) => g.dispose());
      if (!geo) continue;
      const mesh = new THREE.Mesh(geo, material);
      mesh.castShadow = castShadow;
      mesh.receiveShadow = true;
      group.add(mesh);
    }
    this.parts.clear();
    return group;
  }
}

export function disposeGroup(g: THREE.Object3D) {
  cancelAssetUpgrade(g);
  g.traverse((o) => {
    if (o instanceof THREE.Mesh) o.geometry.dispose();
  });
  g.removeFromParent();
}
