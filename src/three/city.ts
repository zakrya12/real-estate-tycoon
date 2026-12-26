import * as THREE from "three";
import { BLOCK, BLOCKS, HALF, PITCH, ROAD, blockCenter, type Design } from "../game/data";
import { Builder } from "./builder";
import { palm, sign, tower, tree, villa } from "./buildings";
import { mat } from "./materials";
import { car } from "./vehicles";
import { upgradeGroupWithGLB } from "./assets";

export interface AABB {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
}
export const aabb = (x: number, z: number, w: number, d: number): AABB => ({ x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2 });

function seeded(seed: number) {
  return () => {
    seed = (seed * 48271) % 2147483647;
    return seed / 2147483647;
  };
}

const design = (r: () => number, floors: number): Design => ({
  style: (["modern", "modern", "classic", "mediterranean"] as const)[Math.floor(r() * 4)],
  color: [0xf2efe8, 0xd9c4a0, 0xb98d66, 0x9aa7b2, 0xe8d8c8, 0x6f7f8f][Math.floor(r() * 6)],
  floors,
  quality: "standard",
  features: [],
});

export function buildCity() {
  const root = new THREE.Group();
  const colliders: AABB[] = [];
  const b = new Builder();
  const flat = new Builder(); // ground-level surfaces, no shadow casting
  const far = new Builder();
  const r = seeded(1234);
  const span = HALF * 2;
  const white = mat.color(0xe9e9e4, 0.7);
  const yellow = mat.color(0xe2b23a, 0.7);

  // terrain
  flat.box(mat.soil(), 1400, 0.2, 1400, 0, -0.26, 0);

  // roads
  for (let k = 0; k <= 4; k++) {
    const p = (k - 2) * PITCH;
    flat.box(mat.asphalt(), span, 0.05, ROAD, 0, -0.05, p);
    flat.box(mat.asphalt(), ROAD, 0.05, span, p, -0.049, 0);
    for (let s = 0; s < 4; s++) {
      const c = blockCenter(s);
      for (let t = -BLOCK / 2 + 6; t <= BLOCK / 2 - 6; t += 6) {
        flat.box(white, 3, 0.01, 0.18, c + t, 0.005, p);
        flat.box(white, 0.18, 0.01, 3, p, 0.006, c + t);
      }
      for (const e of [-1, 1]) {
        // solid edge lines + crosswalks
        flat.box(yellow, BLOCK - 8, 0.01, 0.14, c, 0.005, p + e * 6.4);
        flat.box(yellow, 0.14, 0.01, BLOCK - 8, p + e * 6.4, 0.006, c);
        for (let q = -5.5; q <= 5.5; q += 1.57) {
          flat.box(white, 2.4, 0.012, 0.7, c + e * (BLOCK / 2 - 2), 0.007, p + q);
          flat.box(white, 0.7, 0.012, 2.4, p + q, 0.008, c + e * (BLOCK / 2 - 2));
        }
      }
    }
  }

  const lampPost = (x: number, z: number, ry: number) => {
    const m = mat.color(0x3a3f45, 0.4, 0.7);
    b.cyl(m, 0.08, 0.15, 6, x, 0, z, 8);
    b.at(x, 0, z, ry, () => {
      b.box(m, 0.1, 0.1, 1.6, 0, 5.9, 0.7);
      b.box(m, 0.35, 0.16, 0.7, 0, 5.82, 1.4);
      b.box(mat.lamp(), 0.28, 0.05, 0.55, 0, 5.77, 1.4);
    });
  };

  const bench = (x: number, z: number, ry: number) =>
    b.at(x, 0, z, ry, () => {
      for (let i = 0; i < 3; i++) b.box(mat.wood(), 2.2, 0.08, 0.16, 0, 0.55, -0.2 + i * 0.2);
      b.box(mat.wood(), 2.2, 0.4, 0.08, 0, 0.85, -0.36);
      for (const s of [-0.95, 0.95]) b.box(mat.color(0x2b2f33, 0.4, 0.7), 0.1, 0.55, 0.6, s, 0, 0);
    });

  BLOCKS.forEach((row, j) =>
    row.forEach((kind, i) => {
      const cx = blockCenter(i), cz = blockCenter(j);
      // curb + sidewalk ring
      flat.box(mat.paving(), BLOCK, 0.1, BLOCK, cx, -0.06, cz);
      for (const e of [-1, 1]) {
        flat.box(mat.color(0x9d9a93), BLOCK + 0.4, 0.18, 0.35, cx, -0.06, cz + (e * BLOCK) / 2);
        flat.box(mat.color(0x9d9a93), 0.35, 0.18, BLOCK, cx + (e * BLOCK) / 2, -0.06, cz);
        for (const t of [-18, 0, 18]) {
          lampPost(cx + t + 4, cz + e * (BLOCK / 2 - 0.5), e > 0 ? 0 : Math.PI);
          lampPost(cx + e * (BLOCK / 2 - 0.5), cz + t - 4, (e * Math.PI) / 2);
        }
      }

      if (kind === "city") {
        flat.box(mat.paving(), BLOCK - 6, 0.04, BLOCK - 6, cx, 0.02, cz);
        for (const [ox, oz] of [[-13, -13], [13, -13], [-13, 13], [13, 13]]) {
          const floors = 8 + Math.floor(r() * 11);
          if (r() < 0.72) {
            const buildingBuilder = new Builder();
            tower(buildingBuilder, 0, 0, design(r, floors), false);
            const cityBuilding = buildingBuilder.build(true);
            cityBuilding.position.set(cx + ox, 0, cz + oz);
            root.add(cityBuilding);
            const roll = r();
            const asset = roll < 0.18
              ? "https://mint.gg/free-3d-models/download/hotel-building.glb"
              : roll < 0.58
                ? "https://mint.gg/free-3d-models/download/glass-office-building.glb"
                : "https://mint.gg/free-3d-models/download/glass-skyscraper-tower.glb";
            void upgradeGroupWithGLB(
              cityBuilding,
              asset,
              asset.includes("hotel")
                ? { width: 22, depth: 18, height: 30 }
                : asset.includes("office")
                  ? { width: 20, depth: 23 }
                  : { width: 20, depth: 23, height: Math.max(38, floors * 3.5) },
            );
            colliders.push(aabb(cx + ox, cz + oz, 20, 23));
          } else {
            b.at(cx + ox, 0, cz + oz, 0, () => {
              villa(b, 24, 24, { ...design(r, 2), features: r() < 0.5 ? ["garden", "parking"] : ["pool", "garden"] });
            });
            colliders.push(aabb(cx + ox, cz + oz - 2.5, 15, 11));
          }
        }
      } else if (kind === "park") {
        flat.box(mat.grass(), BLOCK - 6, 0.08, BLOCK - 6, cx, 0.02, cz);
        flat.box(mat.paving(), 4, 0.1, BLOCK - 6, cx + 15, 0.02, cz);
        flat.box(mat.paving(), BLOCK - 6, 0.1, 4, cx, 0.025, cz + 17);
        const lake = new THREE.CylinderGeometry(1, 1, 0.14, 48);
        lake.scale(15, 1, 12);
        flat.add(mat.water(), lake, cx - 5, 0.1, cz - 5);
        const rim = new THREE.TorusGeometry(1, 0.035, 6, 48);
        rim.scale(15, 12, 8);
        b.add(mat.stone(), rim, cx - 5, 0.2, cz - 5, Math.PI / 2);
        colliders.push(aabb(cx - 5, cz - 5, 25, 19));
        for (let t = 0; t < 26; t++) {
          const x = cx - 22 + r() * 44, z = cz - 22 + r() * 44;
          if (Math.hypot((x - cx + 5) / 17, (z - cz + 5) / 14) < 1 || Math.abs(x - cx - 15) < 3 || Math.abs(z - cz - 17) < 3) continue;
          if (t % 3 === 0) palm(b, x, z, 5 + r() * 2.5);
          else tree(b, x, z, 0.8 + r() * 0.5);
        }
        for (const t of [-14, 0, 12]) {
          bench(cx + 18, cz + t, -Math.PI / 2);
          bench(cx + t, cz + 20, Math.PI);
        }
      } else if (kind === "hq") {
        flat.box(mat.paving(), BLOCK - 6, 0.04, BLOCK - 6, cx, 0.02, cz);
        const hqBuilder = new Builder();
        tower(hqBuilder, 0, 0, { style: "modern", color: 0x39424c, floors: 9, quality: "elite", features: [] }, false);
        const hqBuilding = hqBuilder.build(true);
        hqBuilding.position.set(cx, 0, cz - 9);
        root.add(hqBuilding);
        void upgradeGroupWithGLB(hqBuilding, "https://mint.gg/free-3d-models/download/glass-office-building.glb", { width: 20, depth: 23 });
        colliders.push(aabb(cx, cz - 9, 20, 23));
        for (const x of [-19, 19]) for (const z of [-18, -6, 6, 18]) palm(b, cx + x, cz + z, 6.5);
        for (let x = -13; x <= 13; x += 4.5) flat.box(white, 0.12, 0.02, 5.5, cx + x, 0.06, cz + 17);
        const s = sign("REAL ESTATE TYCOON", 15, 2.8);
        s.position.set(cx, 7.6, cz - 9 + 11.6);
        root.add(s);
      } else if (kind === "yard") {
        flat.box(mat.asphalt(), BLOCK - 6, 0.04, BLOCK - 6, cx, 0.02, cz);
        b.box(mat.color(0x9aa0a6, 0.5, 0.6), 18, 6, 10, cx - 12, 0, cz - 17);
        for (let x = -20; x <= -4; x += 1) b.box(mat.color(0x7d848b, 0.5, 0.6), 0.25, 6, 0.15, cx + x, 0, cz - 11.9);
        b.box(mat.color(0x34383d), 7, 4.4, 0.2, cx - 12, 0, cz - 11.8);
        colliders.push(aabb(cx - 12, cz - 17, 18, 10));
        for (let t = 0; t < 7; t++) b.box(mat.color([0x1f6f8b, 0xb5522f, 0x517a3a][t % 3], 0.6, 0.4), 6, 2.5, 2.4, cx + 19, (t % 2) * 2.55, cz - 20 + Math.floor(t / 2) * 3);
        colliders.push(aabb(cx + 19, cz - 15.5, 6, 12));
        const s = sign("ساحة المعدات", 10, 1.9);
        s.position.set(cx - 12, 5.2, cz - 11.6);
        root.add(s);
      } else if (kind === "plaza") {
        flat.box(mat.paving(), BLOCK - 6, 0.06, BLOCK - 6, cx, 0.02, cz);
        b.cyl(mat.stone(), 7, 7.4, 0.7, cx, 0, cz, 32);
        flat.add(mat.water(), new THREE.CylinderGeometry(6.4, 6.4, 0.1, 32), cx, 0.74, cz);
        b.cyl(mat.stone(), 0.8, 1.2, 3, cx, 0, cz, 16);
        b.cyl(mat.stone(), 2.2, 0.4, 0.6, cx, 3, cz, 20);
        b.add(mat.glass(0xbfe6ff), new THREE.SphereGeometry(0.7, 16, 12), cx, 4.1, cz);
        colliders.push(aabb(cx, cz, 14, 14));
        for (let a = 0; a < 8; a++) {
          const ang = (a / 8) * Math.PI * 2;
          palm(b, cx + Math.cos(ang) * 16, cz + Math.sin(ang) * 16, 6);
          if (a % 2) bench(cx + Math.cos(ang) * 11, cz + Math.sin(ang) * 11, -ang - Math.PI / 2);
        }
        for (const [x, c] of [[-17, 0xc0392b], [0, 0x1f7a8c], [17, 0xd19a2a]]) {
          b.box(mat.wood(), 6, 1.1, 2.4, cx + x, 0, cz - 22);
          for (const s of [-2.8, 2.8]) b.cyl(mat.chrome(), 0.07, 0.07, 3, cx + x + s, 0, cz - 21, 6);
          b.add(mat.color(c, 0.9), new THREE.BoxGeometry(6.6, 0.15, 3.4), cx + x, 3.1, cz - 21.8, 0.16);
          colliders.push(aabb(cx + x, cz - 22, 6, 2.4));
        }
      }
    }),
  );

  // surrounding skyline
  for (let a = -4; a <= 4; a++) {
    for (const [x, z] of [[a * 46, -HALF - 40], [a * 46, HALF + 40], [-HALF - 40, a * 38], [HALF + 40, a * 38]]) {
      if (r() < 0.12) continue;
      const floors = 5 + Math.floor(r() * r() * 24);
      far.at(x + r() * 8, 0, z + r() * 8, 0, () => tower(far, 0, 0, design(r, floors), false));
    }
  }
  for (let t = 0; t < 130; t++) {
    const ang = r() * Math.PI * 2, rad = HALF + 12 + r() * 14;
    const x = Math.max(-HALF - 20, Math.min(HALF + 20, Math.cos(ang) * rad * 1.3));
    const z = Math.max(-HALF - 20, Math.min(HALF + 20, Math.sin(ang) * rad * 1.3));
    if (Math.max(Math.abs(x), Math.abs(z)) < HALF + 4) continue;
    if (t % 2) palm(far, x, z, 5 + r() * 3);
    else tree(far, x, z, 1 + r() * 0.6);
  }
  // mountains on the horizon
  for (let t = 0; t < 26; t++) {
    const ang = (t / 26) * Math.PI * 2;
    const h = 35 + r() * 70;
    const g = new THREE.ConeGeometry(h * 1.8, h, 7, 3);
    far.add(mat.color(0x9c7d62, 1), g, Math.cos(ang) * 620, h / 2 - 4, Math.sin(ang) * 620, 0, r() * 3);
  }

  // parked cars near buildings
  const parked: THREE.Object3D[] = [];
  const hq = { x: blockCenter(2), z: blockCenter(1) };
  [[-5.5, 0x9b1b22, "sport"], [2, 0xf2f2f2, "suv"], [9.5, 0x1b2a44, "sedan"]].forEach(([ox, color, kind]) => {
    const c = car(color as number, kind as "sedan");
    c.group.position.set(hq.x + (ox as number), 0.04, hq.z + 17);
    c.group.rotation.y = Math.PI;
    root.add(c.group);
    parked.push(c.group);
    colliders.push(aabb(hq.x + (ox as number), hq.z + 17, 2.4, 4.8));
  });

  const solid = b.build(true);
  const ground = flat.build(false);
  const skyline = far.build(false);
  root.add(ground, solid, skyline);
  return { root, colliders, parked };
}

/** Marker shown on a lot that has no building */
export function vacantLot(w: number, d: number, state: "available" | "owned" | "sold" | "locked") {
  const b = new Builder();
  b.box(mat.soil(), w - 1, 0.07, d - 1, 0, 0, 0);
  const line = mat.color(state === "owned" ? 0xf2b233 : state === "available" ? 0x35d07f : 0x8b8f94, 0.6);
  for (const s of [-1, 1]) {
    b.box(line, w - 1, 0.1, 0.3, 0, 0.04, (s * (d - 1)) / 2);
    b.box(line, 0.3, 0.1, d - 1, (s * (w - 1)) / 2, 0.04, 0);
  }
  for (const x of [-1, 1]) for (const z of [-1, 1]) b.cyl(line, 0.1, 0.1, 1.2, (x * (w - 1.4)) / 2, 0, (z * (d - 1.4)) / 2, 8);
  for (const x of [-1.6, 1.6]) b.cyl(mat.wood(), 0.09, 0.09, 1.6, x, 0, d / 2 - 2, 8);
  for (let i = 0; i < 14; i++) {
    const g = new THREE.DodecahedronGeometry(0.14 + (i % 3) * 0.08);
    b.add(mat.color(0x8a7a66, 1), g, Math.sin(i * 7.1) * (w / 2 - 2), 0.12, Math.cos(i * 4.3) * (d / 2 - 3));
  }
  const group = b.build();
  const s = sign(state === "owned" ? "أرضك - جاهزة للبناء" : state === "available" ? "أرض للبيع" : state === "sold" ? "مُباعة" : "مغلقة 🔒", 4.6, 1);
  s.position.set(0, 1.9, d / 2 - 2);
  const back = s.clone();
  back.rotation.y = Math.PI;
  group.add(s, back);
  return group;
}
