import * as THREE from "three";
import { Builder } from "./builder";
import { upgradeGroupWithGLB } from "./assets";
import { mat } from "./materials";

export type CarKind = "sedan" | "suv" | "sport";

export interface Vehicle {
  group: THREE.Group;
  wheels: THREE.Object3D[];
  update?: (t: number) => void;
}

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/** Side profile (x = length, y = height) extruded across the width; length ends up along +Z */
function profile(points: [number, number][], width: number, bevel: number, arches: number[] = [], archR = 0) {
  const s = new THREE.Shape();
  s.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) s.lineTo(points[i][0], points[i][1]);
  // bottom edge back to front with wheel arches
  const bottom = points[0][1];
  for (const ax of arches) {
    s.lineTo(ax + archR, bottom);
    s.absarc(ax, bottom, archR, 0, Math.PI, false);
  }
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: width - bevel * 2, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 4, curveSegments: 14 });
  g.translate(0, 0, -(width - bevel * 2) / 2);
  g.rotateY(-Math.PI / 2);
  return g;
}

function wheel(radius: number, width: number) {
  const b = new Builder();
  const tire = mat.color(0x141416, 0.9);
  b.add(tire, new THREE.TorusGeometry(radius - width * 0.32, width * 0.32, 10, 26), 0, 0, 0, 0, Math.PI / 2);
  const hub = new THREE.CylinderGeometry(radius * 0.62, radius * 0.62, width * 0.5, 24);
  b.add(mat.color(0x2a2d31, 0.4, 0.8), hub, 0, 0, 0, 0, 0, Math.PI / 2);
  for (const s of [-1, 1]) {
    for (let i = 0; i < 5; i++) b.add(mat.chrome(), new THREE.BoxGeometry(0.04, radius * 1.15, radius * 0.13), s * width * 0.27, 0, 0, (i / 5) * Math.PI);
    b.add(mat.chrome(), new THREE.TorusGeometry(radius * 0.6, 0.025, 6, 26), s * width * 0.27, 0, 0, 0, Math.PI / 2);
    b.add(mat.chrome(), new THREE.SphereGeometry(radius * 0.16, 10, 8), s * width * 0.28, 0, 0);
  }
  return b.build();
}

export function car(color: number, kind: CarKind = "sedan"): Vehicle {
  const b = new Builder();
  const paint = mat.paint(color);
  const trim = mat.color(0x17191c, 0.5, 0.4);
  const glass = mat.glass(0x23333f);
  const H = kind === "suv" ? 0.2 : kind === "sport" ? -0.1 : 0;
  const W = kind === "sport" ? 2 : 1.95;
  const axF = 1.45, axR = -1.4;
  // lower body
  b.add(paint, profile(
    [[-2.25, 0.36], [-2.32, 0.7], [-2.2, 1.02 + H], [-1.3, 1.08 + H], [0.9, 1.0 + H], [1.85, 0.88 + H * 0.5], [2.28, 0.68], [2.3, 0.36]],
    W, 0.12, [axF, axR], 0.47,
  ));
  // greenhouse
  const roofBack = kind === "suv" ? -1.95 : kind === "sport" ? -0.85 : -1.05;
  const tail = kind === "suv" ? -2.1 : -1.75;
  const roof = 1.55 + H * 1.6;
  b.add(glass, profile([[tail, 1.03 + H], [roofBack, roof], [0.25, roof + 0.02], [1.15, 1.0 + H]], W - 0.3, 0.07));
  b.add(paint, profile([[roofBack - 0.02, roof - 0.01], [roofBack + 0.12, roof + 0.09], [0.14, roof + 0.1], [0.34, roof - 0.01]], W - 0.34, 0.05));
  for (const s of [-1, 1]) {
    const x = s * (W / 2 - 0.12);
    b.beam(paint, V(x, 1.03 + H, -0.35), V(x * 0.97, roof + 0.03, -0.35), 0.055);
    b.beam(paint, V(x, 1.0 + H, 1.15), V(x * 0.97, roof + 0.02, 0.25), 0.05);
    b.beam(paint, V(x, 1.03 + H, tail), V(x * 0.97, roof, roofBack), 0.07);
    // mirrors, handles, side skirts
    b.add(paint, new THREE.SphereGeometry(0.14, 10, 8), s * (W / 2 + 0.12), 1.13 + H, 0.95);
    for (const z of [0.1, -0.9]) b.box(mat.chrome(), 0.04, 0.04, 0.22, s * (W / 2 + 0.01), 0.9 + H, z);
    b.box(trim, 0.08, 0.16, 1.9, s * (W / 2 - 0.02), 0.28, 0.02);
    b.box(mat.head(), 0.48, 0.14, 0.08, s * 0.6, 0.7, 2.37);
    b.box(mat.tail(), 0.5, 0.13, 0.08, s * 0.6, 0.83 + H, -2.39);
    b.add(mat.chrome(), new THREE.CylinderGeometry(0.08, 0.08, 0.14, 10), s * 0.55, 0.38, -2.36, Math.PI / 2);
  }
  b.box(trim, 0.8, 0.22, 0.08, 0, 0.5, 2.38);
  for (let i = 0; i < 3; i++) b.box(mat.chrome(), 0.72, 0.02, 0.04, 0, 0.54 + i * 0.065, 2.43);
  b.box(mat.color(0xf4f4f4), 0.5, 0.14, 0.04, 0, 0.62, -2.43);
  b.box(trim, W - 0.3, 0.2, 4.3, 0, 0.3, 0);
  if (kind === "sport") {
    b.box(trim, 1.7, 0.06, 0.4, 0, 1.2, -2.05);
    for (const s of [-1, 1]) b.box(trim, 0.08, 0.22, 0.16, s * 0.6, 0.98, -2.05);
  }
  if (kind === "suv") for (const s of [-1, 1]) b.box(mat.chrome(), 0.07, 0.07, 1.8, s * 0.6, roof + 0.2, -0.85);
  const group = new THREE.Group();
  const body = b.build();
  group.add(body);
  const wheels: THREE.Object3D[] = [];
  for (const z of [axF, axR]) for (const s of [-1, 1]) {
    const w = wheel(0.43, 0.3);
    w.position.set(s * (W / 2 - 0.13), 0.43, z);
    group.add(w);
    wheels.push(w);
  }
  void upgradeGroupWithGLB(body, "https://cdn.mint.gg/owned-artifacts/a60a5a2cef62fb81063937cdadca51d8dce06bd6f2336c466f22bbfd9282a922", { depth: 4.6 });
  return { group, wheels };
}

function track(b: Builder, x: number, len: number) {
  const s = new THREE.Shape();
  const r = 0.55;
  s.absarc(len / 2 - r, r, r, -Math.PI / 2, Math.PI / 2, false);
  s.absarc(-len / 2 + r, r, r, Math.PI / 2, Math.PI * 1.5, false);
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.55, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 2 });
  g.translate(0, 0, -0.275);
  g.rotateY(-Math.PI / 2);
  b.add(mat.color(0x222326, 0.9, 0.3), g, x, 0, 0);
  for (let z = -len / 2 + r; z <= len / 2 - r + 0.01; z += (len - 2 * r) / 3)
    for (const side of [-1, 1]) b.add(mat.color(0x6b6f75, 0.4, 0.8), new THREE.CylinderGeometry(0.36, 0.36, 0.06, 14), x + side * 0.34, 0.55, z, 0, 0, Math.PI / 2);
  for (let z = -len / 2 + 0.4; z < len / 2 - 0.3; z += 0.3) {
    b.box(mat.color(0x333539, 0.8, 0.4), 0.66, 0.06, 0.14, x, 1.11, z);
    b.box(mat.color(0x333539, 0.8, 0.4), 0.66, 0.06, 0.14, x, -0.02, z);
  }
}

const YELLOW = 0xe7a81b;

export function excavator(): Vehicle {
  const group = new THREE.Group();
  const base = new Builder();
  for (const x of [-1.15, 1.15]) track(base, x, 4.2);
  base.cyl(mat.color(0x333539, 0.6, 0.5), 0.9, 0.9, 0.5, 0, 0.8, 0, 20);
  group.add(base.build());
  const turret = new THREE.Group();
  turret.position.y = 1.3;
  const t = new Builder();
  const y = mat.paint(YELLOW);
  t.box(y, 2.6, 0.9, 3.2, 0, 0, -0.4);
  t.add(y, new THREE.CylinderGeometry(1.3, 1.3, 2.6, 18, 1, false, Math.PI / 2, Math.PI), 0, 0.45, -1.95, 0, 0, Math.PI / 2);
  t.box(mat.glass(0x2d4452), 1.05, 1.4, 1.5, -0.7, 0.9, 0.3);
  for (const x of [-1.22, -0.18]) for (const z of [-0.45, 1.05]) t.box(y, 0.09, 1.45, 0.09, x, 0.9, z);
  t.box(y, 1.2, 0.14, 1.65, -0.7, 2.3, 0.3);
  t.cyl(mat.color(0x333333, 0.5, 0.6), 0.1, 0.1, 1.2, 0.8, 0.9, -1.2);
  turret.add(t.build());
  const boom = new THREE.Group();
  boom.position.set(0.45, 0.7, 0.9);
  const bm = new Builder();
  bm.beam(y, V(0, 0, 0), V(0, 2.4, 1.8), 0.25);
  bm.beam(y, V(0, 2.4, 1.8), V(0, 1.6, 3.8), 0.2);
  bm.beam(mat.chrome(), V(0.25, -0.1, 0.5), V(0.25, 1.6, 1.3), 0.08);
  bm.beam(mat.chrome(), V(0.22, 2.55, 1.9), V(0.22, 2, 3.4), 0.06);
  bm.beam(y, V(0, 1.6, 3.8), V(0, -0.4, 4.2), 0.14);
  const bucket = new THREE.CylinderGeometry(0.6, 0.6, 1, 12, 1, true, Math.PI, Math.PI * 1.1);
  bm.add(mat.color(0x5b5e63, 0.6, 0.7), bucket, 0, -0.6, 4.1, 0, 0, Math.PI / 2);
  for (let i = -2; i <= 2; i++) bm.add(mat.chrome(), new THREE.ConeGeometry(0.07, 0.3, 5), i * 0.2, -1.2, 4.1, Math.PI);
  boom.add(bm.build());
  turret.add(boom);
  group.add(turret);
  return {
    group,
    wheels: [],
    update: (time) => {
      turret.rotation.y = Math.sin(time * 0.5) * 0.6;
      boom.rotation.x = 0.12 + Math.sin(time * 1.4) * 0.2;
    },
  };
}

export function bulldozer(): Vehicle {
  const b = new Builder();
  for (const x of [-1.2, 1.2]) track(b, x, 3.8);
  const y = mat.paint(YELLOW);
  b.box(y, 1.8, 0.9, 3.2, 0, 0.8, -0.1);
  b.box(y, 1.4, 0.55, 1.4, 0, 1.7, 0.8);
  b.box(mat.glass(0x2d4452), 1.5, 1.2, 1.3, 0, 1.7, -0.8);
  for (const x of [-0.74, 0.74]) for (const z of [-1.43, -0.17]) b.box(y, 0.09, 1.25, 0.09, x, 1.7, z);
  b.box(y, 1.7, 0.13, 1.5, 0, 2.9, -0.8);
  b.cyl(mat.color(0x333333, 0.5, 0.6), 0.1, 0.1, 1.1, 0.45, 2.2, 0.9);
  const blade = new THREE.CylinderGeometry(1, 1, 3.6, 20, 1, true, -0.7, 1.4);
  b.add(mat.color(0xc88d10, 0.5, 0.6), blade, 0, 0.95, 1.65, 0, 0, Math.PI / 2);
  b.box(mat.chrome(), 3.6, 0.12, 0.12, 0, 0.18, 2.42);
  for (const x of [-1.55, 1.55]) b.beam(y, V(x, 0.7, 0.4), V(x, 0.8, 2.5), 0.1);
  const group = b.build();
  const x0 = { v: 0 };
  return {
    group,
    wheels: [],
    update: (time) => {
      const off = Math.sin(time * 0.6) * 2;
      group.translateZ(off - x0.v);
      x0.v = off;
    },
  };
}

export function mixerTruck(): Vehicle {
  const b = new Builder();
  const cab = mat.paint(0xd9d9d6);
  b.box(mat.color(0x2b2d31, 0.6, 0.5), 1.5, 0.35, 7, 0, 0.8, -0.3);
  b.add(cab, profile([[1.7, 0.9], [1.7, 2.9], [2.9, 2.9], [3.35, 2.1], [3.45, 0.9]], 2.4, 0.1));
  b.box(mat.glass(0x2d4452), 2.42, 0.8, 0.7, 0, 1.95, 2.35);
  b.add(mat.glass(0x2d4452), new THREE.BoxGeometry(2.1, 0.95, 0.06), 0, 2.48, 3.24, -0.51);
  b.box(mat.color(0x26282c), 2.45, 0.45, 0.4, 0, 0.7, 3.4);
  for (const s of [-1, 1]) b.box(mat.head(), 0.4, 0.2, 0.08, s * 0.8, 1.15, 3.57);
  b.beam(mat.chrome(), V(0, 1.6, -3.1), V(0, 1.1, -4.2), 0.18);
  const group = b.build();
  const drum = new THREE.Group();
  drum.position.set(0, 2.15, -1.1);
  drum.rotation.x = -0.18;
  const pts = [[0.45, -2.3], [1.15, -1.2], [1.3, 0], [1.05, 1.2], [0.55, 2.2]].map(([r, h]) => new THREE.Vector2(r, h));
  const spin = new THREE.Group();
  const d = new Builder();
  d.add(mat.paint(0xc8441f), new THREE.LatheGeometry(pts, 24), 0, 0, 0, Math.PI / 2);
  for (let i = 0; i < 26; i++) {
    const a = i * 0.55;
    d.add(mat.color(0xf1f1f1), new THREE.BoxGeometry(0.2, 0.06, 0.42), Math.cos(a) * 1.2, Math.sin(a) * 1.2, -1.3 + i * 0.1, 0, 0, a + Math.PI / 2);
  }
  spin.add(d.build());
  drum.add(spin);
  group.add(drum);
  const wheels: THREE.Object3D[] = [];
  for (const z of [2.5, -1.2, -2.6]) for (const s of [-1, 1]) {
    const w = wheel(0.6, 0.42);
    w.position.set(s * 1.05, 0.6, z);
    group.add(w);
    wheels.push(w);
  }
  return { group, wheels, update: (t) => (spin.rotation.z = t * 1.5) };
}

export function towerCrane(height: number, reach: number): Vehicle {
  const group = new THREE.Group();
  const m = mat.paint(YELLOW);
  const b = new Builder();
  b.box(mat.plaster(0xaaa79f), 3.4, 0.7, 3.4, 0, 0, 0);
  const s = 0.7;
  for (const x of [-s, s]) for (const z of [-s, s]) b.beam(m, V(x, 0.7, z), V(x, height, z), 0.09);
  for (let y = 0.7; y < height - 1.6; y += 1.6) {
    for (const k of [-s, s]) {
      b.beam(m, V(-s, y, k), V(s, y + 1.6, k), 0.04);
      b.beam(m, V(k, y, s), V(k, y + 1.6, -s), 0.04);
      b.beam(m, V(-s, y, k), V(s, y, k), 0.04);
      b.beam(m, V(k, y, -s), V(k, y, s), 0.04);
    }
  }
  group.add(b.build());
  const jib = new THREE.Group();
  jib.position.y = height;
  const j = new Builder();
  j.box(mat.glass(0x2d4452), 1.6, 1.3, 1.6, 0.9, -0.2, 0);
  for (const z of [-0.5, 0.5]) j.beam(m, V(-9, 1.2, z), V(reach, 1.2, z), 0.09);
  j.beam(m, V(-9, 2.4, 0), V(reach, 2.4, 0), 0.09);
  for (let x = -9; x < reach - 1.4; x += 1.4) for (const z of [-0.5, 0.5]) {
    j.beam(m, V(x, 1.2, z), V(x + 0.7, 2.4, 0), 0.035);
    j.beam(m, V(x + 0.7, 2.4, 0), V(x + 1.4, 1.2, z), 0.035);
  }
  j.beam(m, V(0, 1.2, 0), V(0, 6, 0), 0.16);
  j.beam(mat.color(0x333333), V(0, 6, 0), V(reach * 0.75, 2.4, 0), 0.03);
  j.beam(mat.color(0x333333), V(0, 6, 0), V(-8.5, 2.4, 0), 0.03);
  j.box(mat.plaster(0x8d8b85), 2.4, 1.4, 1.5, -8, -0.2, 0);
  jib.add(j.build());
  const hook = new THREE.Group();
  hook.position.set(reach * 0.65, 1.1, 0);
  const h = new Builder();
  const drop = Math.min(12, height * 0.55);
  h.beam(mat.color(0x222222), V(0, 0, 0), V(0, -drop, 0), 0.03);
  h.box(m, 0.4, 0.5, 0.4, 0, -drop - 0.5, 0);
  for (const x of [-1, 1]) h.beam(mat.color(0x222222), V(0, -drop - 0.5, 0), V(x, -drop - 1.6, 0), 0.02);
  h.box(mat.color(0x8a4b32, 0.6, 0.6), 2.6, 0.25, 0.7, 0, -drop - 1.85, 0);
  hook.add(h.build());
  jib.add(hook);
  group.add(jib);
  return {
    group,
    wheels: [],
    update: (t) => {
      jib.rotation.y = Math.sin(t * 0.18) * 2.2;
      hook.position.x = reach * (0.55 + Math.sin(t * 0.37) * 0.3);
    },
  };
}
