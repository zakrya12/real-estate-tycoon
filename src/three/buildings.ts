import * as THREE from "three";
import type { Design, Zone } from "../game/data";
import { Builder } from "./builder";
import { mat } from "./materials";

export const FLOOR_H: Record<Zone, number> = { villa: 3.4, tower: 3.5, hotel: 3.3 };

export function footprint(zone: Zone) {
  return zone === "villa" ? { w: 14, d: 10, z: -2.5 } : zone === "tower" ? { w: 17, d: 20, z: -6 } : { w: 38, d: 11, z: -4 };
}

export const buildingHeight = (zone: Zone, floors: number) =>
  floors * FLOOR_H[zone] + (zone === "tower" ? 4 : 1.5);

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const frameMat = () => mat.color(0x2b2f33, 0.4, 0.6);
const concrete = () => mat.plaster(0xb9b6ae);

function hash(a: number, b: number, c: number) {
  const s = Math.sin(a * 12.9898 + b * 78.233 + c * 37.719) * 43758.5453;
  return s - Math.floor(s);
}
const pane = (i: number, j: number, k: number, tint: number) => (hash(i, j, k) < 0.28 ? mat.litGlass() : mat.glass(tint));

/** Window on a wall facing +Z at local z=0 */
function windowUnit(b: Builder, x: number, y: number, w: number, h: number, glass: THREE.Material, frame: THREE.Material, arch = false) {
  b.box(glass, w, h, 0.08, x, y, 0.03);
  b.box(frame, w + 0.2, 0.1, 0.2, x, y + h, 0.08);
  b.box(mat.color(0xd8d2c6), w + 0.35, 0.12, 0.32, x, y - 0.12, 0.12);
  for (const s of [-1, 0, 1]) b.box(frame, 0.08, h, 0.14, x + (s * w) / 2, y, 0.06);
  if (arch) b.add(frame, new THREE.TorusGeometry(w / 2 + 0.04, 0.08, 6, 14, Math.PI), x, y + h + 0.02, 0.08);
}

export function palm(b: Builder, x: number, z: number, h = 6) {
  const trunk = mat.color(0x7a5a3a, 1);
  const segs = 7;
  for (let i = 0; i < segs; i++) b.cyl(trunk, 0.2 - i * 0.01, 0.27 - i * 0.012, h / segs + 0.03, x + Math.sin(i / 4) * 0.12, (i * h) / segs, z, 8);
  const leaf = mat.color(0x3d6b2c, 0.8);
  const top = V(x + Math.sin((segs - 1) / 4) * 0.12, h, z);
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2;
    const g = new THREE.SphereGeometry(1, 8, 6);
    g.scale(1.55, 0.07, 0.34);
    g.translate(1.45, 0, 0);
    g.rotateZ(i % 2 ? -0.32 : -0.55);
    g.rotateY(a);
    b.add(leaf, g, top.x, top.y + 0.15, top.z);
  }
  b.add(mat.color(0x9b6b22), new THREE.SphereGeometry(0.35, 8, 6), top.x, top.y - 0.15, top.z);
}

export function tree(b: Builder, x: number, z: number, s = 1) {
  b.cyl(mat.color(0x6b4a2f, 1), 0.14 * s, 0.22 * s, 2.2 * s, x, 0, z, 7);
  const leaves = [mat.color(0x4c7a34, 0.95), mat.color(0x5f8c3c, 0.95)];
  const blobs = [[0, 3.1, 0, 1.3], [0.8, 2.7, 0.2, 0.9], [-0.7, 2.8, -0.4, 0.95], [0.1, 3.9, -0.1, 0.85], [-0.2, 2.6, 0.8, 0.8]];
  blobs.forEach(([ox, oy, oz, r], i) => {
    const g = new THREE.IcosahedronGeometry(r * s, 2);
    const p = g.getAttribute("position");
    for (let k = 0; k < p.count; k++) {
      const n = 1 + (hash(Math.round(p.getX(k) * 9), Math.round(p.getY(k) * 9), Math.round(p.getZ(k) * 9)) - 0.5) * 0.28;
      p.setXYZ(k, p.getX(k) * n, p.getY(k) * n, p.getZ(k) * n);
    }
    g.computeVertexNormals();
    b.add(leaves[i % 2], g, x + ox * s, oy * s, z + oz * s);
  });
}

function railing(b: Builder, x0: number, x1: number, y: number, z: number) {
  const m = mat.chrome();
  b.box(m, x1 - x0, 0.06, 0.06, (x0 + x1) / 2, y + 1, z);
  b.box(mat.glass(0x9fc4d8), x1 - x0, 0.75, 0.03, (x0 + x1) / 2, y + 0.12, z);
  for (let x = x0; x <= x1 + 0.01; x += (x1 - x0) / Math.max(1, Math.round((x1 - x0) / 1.6))) b.cyl(m, 0.035, 0.035, 1, x, y, z, 6);
}

function pool(b: Builder, x: number, z: number, w: number, d: number) {
  const coping = mat.color(0xeee9df, 0.6);
  b.box(mat.color(0x1d8fb0, 0.3), w, 0.04, d, x, 0.06, z);
  b.box(mat.water(), w, 0.04, d, x, 0.2, z);
  for (const s of [-1, 1]) {
    b.box(coping, w + 0.8, 0.35, 0.4, x, 0, z + (s * (d + 0.4)) / 2);
    b.box(coping, 0.4, 0.35, d, x + (s * (w + 0.4)) / 2, 0, z);
  }
  b.beam(mat.chrome(), V(x + w / 2 - 0.4, 0, z - 0.4), V(x + w / 2 - 0.4, 1, z - 0.4), 0.04);
  b.beam(mat.chrome(), V(x + w / 2 - 0.4, 0, z + 0.4), V(x + w / 2 - 0.4, 1, z + 0.4), 0.04);
}

function solarPanels(b: Builder, y: number, w: number, d: number, z: number) {
  const panel = mat.color(0x14284a, 0.15, 0.8);
  for (let x = -w / 2 + 1.5; x < w / 2 - 1; x += 2.3)
    for (let zz = -d / 2 + 1.5; zz < d / 2 - 1; zz += 2.6) {
      b.add(panel, new THREE.BoxGeometry(2, 0.08, 1.5), x, y + 0.55, z + zz, 0.38);
      b.cyl(mat.chrome(), 0.05, 0.05, 0.55, x, y, z + zz, 6);
    }
}

function boundaryWall(b: Builder, w: number, d: number, color: number, gate: number) {
  const m = mat.plaster(color);
  const cap = mat.color(0x6d655a);
  const run = (cx: number, cz: number, len: number, alongX: boolean) => {
    b.box(m, alongX ? len : 0.3, 2, alongX ? 0.3 : len, cx, 0, cz);
    b.box(cap, alongX ? len : 0.42, 0.14, alongX ? 0.42 : len, cx, 2, cz);
  };
  const hw = w / 2 - 0.3, hd = d / 2 - 0.3;
  run(0, -hd, hw * 2, true);
  run(-hw, 0, hd * 2, false);
  run(hw, 0, hd * 2, false);
  const side = hw - gate / 2;
  run(-gate / 2 - side / 2, hd, side, true);
  run(gate / 2 + side / 2, hd, side, true);
  for (const s of [-1, 1]) {
    b.box(cap, 0.55, 2.5, 0.55, (s * gate) / 2, 0, hd);
    b.add(mat.lamp(), new THREE.SphereGeometry(0.18, 8, 8), (s * gate) / 2, 2.68, hd);
    // open gate leaves
    b.at((s * gate) / 2, 0, hd, (s * Math.PI) / 2, () => {
      for (let i = 0.15; i < gate / 2; i += 0.28) b.box(frameMat(), 0.07, 1.9, 0.05, -s * i, 0.1, 0);
      b.box(frameMat(), gate / 2, 0.09, 0.08, (-s * gate) / 4, 1.7, 0);
      b.box(frameMat(), gate / 2, 0.09, 0.08, (-s * gate) / 4, 0.3, 0);
    });
  }
}

export function villa(b: Builder, lw: number, ld: number, d: Design) {
  const fp = footprint("villa");
  const H = FLOOR_H.villa;
  const wall = mat.plaster(d.color);
  const trim = d.style === "classic" ? mat.wood() : d.style === "modern" ? frameMat() : mat.color(0xf7f2e8);
  b.box(mat.paving(), lw - 0.6, 0.12, ld - 0.6, 0, 0, 0);
  boundaryWall(b, lw, ld, d.style === "classic" ? d.color : 0xe6e0d4, 6);
  const fz = fp.z;
  for (let f = 0; f < d.floors; f++) {
    const inset = f === 0 ? 0 : d.style === "modern" ? 1.6 * (f % 2 ? 1 : -0.4) : d.style === "classic" ? f * 0.5 : 0;
    const w = fp.w - Math.abs(inset) - (d.style === "classic" ? f * 0.6 : 0);
    const depth = fp.d - (d.style === "classic" ? f * 0.6 : 0.2 * f);
    const ox = d.style === "modern" ? inset / 2 : 0;
    const y = f * H + 0.12;
    b.box(f === 0 && d.style !== "modern" ? mat.stone() : wall, w, H, depth, ox, y, fz);
    b.box(trim, w + 0.3, 0.18, depth + 0.3, ox, y + H - 0.1, fz);
    // front facade
    b.at(ox, 0, fz + depth / 2, 0, () => {
      const cols = d.style === "modern" ? 3 : 4;
      for (let c = 0; c < cols; c++) {
        const x = -w / 2 + (w / cols) * (c + 0.5);
        if (f === 0 && c === 1) {
          b.box(mat.wood(), 1.7, 2.6, 0.14, x, y, 0.06);
          b.box(mat.chrome(), 0.06, 0.6, 0.1, x + 0.55, y + 1, 0.18);
          b.box(trim, 3, 0.16, 1.5, x, y + 2.75, 0.7);
          b.box(mat.color(0xcfc8bb), 2.6, 0.14, 1.2, x, 0.12, 0.6);
          continue;
        }
        const ww = d.style === "modern" ? w / cols - 0.8 : d.style === "classic" ? 1.1 : 1.5;
        const wh = d.style === "modern" ? 2.3 : d.style === "classic" ? 1.4 : 1.7;
        windowUnit(b, x, y + (d.style === "modern" ? 0.45 : 0.9), ww, wh, pane(c, f, d.floors, 0x5f86a3), trim, d.style === "mediterranean");
      }
      if (f > 0 && d.style !== "classic") {
        b.box(trim, w * 0.55, 0.16, 1.4, 0, y - 0.08, 0.7);
        railing(b, -w * 0.27, w * 0.27, y + 0.08, 1.35);
      }
      if (d.style === "modern") for (let i = 0; i < 9; i++) b.box(mat.wood(), 0.12, H - 0.3, 0.14, w / 2 - 0.2 - i * 0.24, y + 0.1, 0.22);
    });
    // side and back windows
    for (const [ry, len, off] of [[Math.PI / 2, depth, w / 2], [-Math.PI / 2, depth, w / 2], [Math.PI, w, depth / 2]]) {
      b.at(ox + Math.sin(ry) * off, 0, fz + Math.cos(ry) * off, ry, () => {
        for (const c of [-1, 1]) windowUnit(b, (c * len) / 4, y + 0.9, 1.4, 1.5, pane(c, f, ry, 0x5f86a3), trim);
      });
    }
  }
  const top = d.floors * H + 0.12;
  const tw = fp.w - (d.style === "classic" ? (d.floors - 1) * 1.1 : d.floors > 1 ? 1.6 : 0);
  const td = fp.d - (d.style === "classic" ? (d.floors - 1) * 0.6 : 0.2 * (d.floors - 1));
  if (d.style === "mediterranean") {
    const g = new THREE.ConeGeometry(Math.SQRT1_2, 1, 4, 1);
    g.rotateY(Math.PI / 4);
    g.scale(fp.w + 1.2, 2.8, td + 1.4);
    b.add(mat.roof(), g, 0, top + 1.45, fz);
    b.box(wall, 0.8, 1.8, 0.8, 3.5, top + 0.9, fz - 1.5);
  } else {
    for (const s of [-1, 1]) {
      b.box(wall, tw, 0.8, 0.22, 0, top, fz + (s * (td - 0.2)) / 2);
      b.box(wall, 0.22, 0.8, td, (s * (tw - 0.2)) / 2, top, fz);
    }
    if (d.style === "classic") {
      const merlon = (x: number, z: number) => {
        const g = new THREE.ConeGeometry(0.34, 0.65, 4);
        b.add(mat.color(0xf4ead8), g, x, top + 1.12, z, 0, Math.PI / 4);
      };
      for (let x = -tw / 2 + 0.4; x <= tw / 2 - 0.3; x += 1.1) for (const s of [-1, 1]) merlon(x, fz + (s * (td - 0.2)) / 2);
      for (let z = -td / 2 + 0.9; z <= td / 2 - 0.8; z += 1.1) for (const s of [-1, 1]) merlon((s * (tw - 0.2)) / 2, fz + z);
    }
    b.box(mat.color(0xbfc3c7, 0.5, 0.4), 1.6, 0.9, 1.2, tw / 4, top, fz - td / 4);
  }
  const has = (f: string) => d.features.includes(f as never);
  if (has("solar") && d.style !== "mediterranean") solarPanels(b, top, tw * 0.7, td, fz);
  if (has("solar") && d.style === "mediterranean") solarPanels(b, 0.1, 6, 6, fz - 1); // hidden in rear yard under roof line
  if (has("pool")) {
    pool(b, -5.6, 6.8, 6, 3.6);
    for (const x of [-7.2, -5.4]) {
      b.box(mat.color(0xffffff, 0.5), 0.7, 0.2, 1.7, x, 0.3, 9.7);
      b.add(mat.color(0x2f7f8f), new THREE.BoxGeometry(0.7, 0.1, 0.8), x, 0.75, 10.4, -0.8);
    }
  }
  if (has("garden")) {
    b.box(mat.grass(), 5.5, 0.08, 6, 7.8, 0.1, 6.5);
    palm(b, 9.8, 9, 5.5);
    palm(b, -10, -9, 6.5);
    palm(b, 10, -9, 6);
    for (let z = 3.8; z < 9.5; z += 1.1) b.add(mat.color(0x4f8a3b, 1), new THREE.IcosahedronGeometry(0.55, 1), 10.5, 0.5, z);
  }
  if (has("parking")) {
    for (const x of [3.6, 9]) for (const z of [4, 8.5]) b.cyl(frameMat(), 0.09, 0.09, 2.7, x, 0, z, 8);
    for (let z = 3.8; z <= 8.8; z += 0.55) b.box(mat.wood(), 6, 0.1, 0.22, 6.3, 2.8, z);
    for (const x of [3.6, 9]) b.box(frameMat(), 0.15, 0.15, 5.2, x, 2.65, 6.25);
  }
  if (has("smart")) {
    b.cyl(mat.chrome(), 0.05, 0.05, 1.8, -tw / 3, top, fz - 2, 6);
    b.add(mat.chrome(), new THREE.SphereGeometry(0.6, 12, 8, 0, Math.PI * 2, 0, 1.1), -tw / 3, top + 2.2, fz - 2, Math.PI * 0.8);
    for (const x of [-3, 3]) {
      b.cyl(frameMat(), 0.07, 0.07, 1.2, x, 0, 9, 6);
      b.add(mat.lamp(), new THREE.SphereGeometry(0.16, 8, 8), x, 1.28, 9);
    }
  }
  if (has("security")) {
    for (const x of [-tw / 2 + 0.5, tw / 2 - 0.5]) {
      b.cyl(frameMat(), 0.055, 0.075, 2.8, x, 0, fz + fp.d / 2 + 1.1, 8);
      b.box(mat.color(0x263746, 0.3, 0.6), 0.28, 0.18, 0.42, x, 2.7, fz + fp.d / 2 + 1.1);
      b.add(mat.lamp(), new THREE.SphereGeometry(0.07, 8, 8), x, 2.62, fz + fp.d / 2 + 1.3);
    }
  }
  if (has("evcharger")) {
    b.box(mat.color(0x243c48, 0.35, 0.5), 0.42, 1.35, 0.28, 10.4, 0.15, 1.2);
    b.box(mat.lamp(), 0.24, 0.12, 0.04, 10.4, 1.22, 1.36);
    b.beam(mat.color(0x252b31), V(10.2, 1.25, 1.2), V(9.5, 0.75, 0.6), 0.045);
  }
  if (has("rooftop")) {
    const y = top + 0.35;
    for (const x of [-4.2, 4.2]) for (const z of [fz - 5.5, fz + 0.2]) b.cyl(frameMat(), 0.09, 0.09, 2.5, x, y, z, 8);
    b.box(mat.wood(), 9, 0.16, 6.4, 0, y + 2.4, fz - 2.7);
    for (const x of [-2.8, 0, 2.8]) b.box(mat.color(0xe7dfd1), 2.1, 0.65, 0.8, x, y, fz - 1.4);
  }
}

export function tower(b: Builder, lw: number, ld: number, d: Design, detail = true) {
  const fp = footprint("tower");
  const H = FLOOR_H.tower;
  const wall = mat.plaster(d.color);
  const accent = mat.color(d.color, 0.35, 0.55);
  const tint = d.style === "modern" ? 0x4d7fa6 : d.style === "classic" ? 0x506878 : 0x5f94a0;
  if (detail) b.box(mat.paving(), lw - 0.6, 0.14, ld - 0.6, 0, 0, 0);
  const fz = detail ? fp.z : 0;
  // podium / lobby
  b.box(mat.glass(0x7aa0b8), fp.w + 2, 5.2, fp.d + 2, 0, 0.1, fz);
  for (let x = -fp.w / 2 - 1; x <= fp.w / 2 + 1; x += (fp.w + 2) / 6) for (const s of [-1, 1]) b.box(wall, 0.45, 5.4, 0.45, x, 0.1, fz + s * (fp.d / 2 + 1.05));
  for (let z = -fp.d / 2 - 1; z <= fp.d / 2 + 1; z += (fp.d + 2) / 6) for (const s of [-1, 1]) b.box(wall, 0.45, 5.4, 0.45, s * (fp.w / 2 + 1.05), 0.1, fz + z);
  b.box(accent, fp.w + 3, 0.7, fp.d + 3, 0, 5.3, fz);
  b.box(frameMat(), 7, 0.25, 3, 0, 3.8, fz + fp.d / 2 + 2.4);
  for (const x of [-3.2, 3.2]) b.cyl(mat.chrome(), 0.1, 0.1, 3.8, x, 0, fz + fp.d / 2 + 3.6);
  b.box(mat.wood(), 2.6, 3, 0.2, 0, 0.1, fz + fp.d / 2 + 1.05);

  const floors = Math.max(1, d.floors - 2);
  const base = 6;
  for (let f = 0; f < floors; f++) {
    const y = base + f * H;
    const twist = d.style === "modern" && f > floors * 0.66 ? 0.86 : 1;
    const w = fp.w * twist, dp = fp.d * twist;
    // glazing split in bays so some windows glow at night
    const nx = 5, nz = 6;
    for (let i = 0; i < nx; i++) for (const s of [-1, 1]) b.box(pane(i, f, s, tint), w / nx, H - 0.3, 0.1, -w / 2 + (w / nx) * (i + 0.5), y, fz + (s * dp) / 2);
    for (let i = 0; i < nz; i++) for (const s of [-1, 1]) b.box(pane(i + 9, f, s, tint), 0.1, H - 0.3, dp / nz, (s * w) / 2, y, fz - dp / 2 + (dp / nz) * (i + 0.5));
    b.box(d.style === "modern" ? accent : wall, w + 0.35, 0.3, dp + 0.35, 0, y + H - 0.3, fz);
    if (d.style === "classic") {
      for (let i = 0; i <= nx; i++) for (const s of [-1, 1]) b.box(wall, 0.9, H - 0.3, 0.3, -w / 2 + (w / nx) * i, y, fz + (s * dp) / 2);
      for (let i = 0; i <= nz; i++) for (const s of [-1, 1]) b.box(wall, 0.3, H - 0.3, 0.9, (s * w) / 2, y, fz - dp / 2 + (dp / nz) * i);
      for (const s of [-1, 1]) b.box(wall, w, 0.8, 0.14, 0, y, fz + (s * dp) / 2);
    } else {
      for (let i = 0; i <= nx; i++) for (const s of [-1, 1]) b.box(frameMat(), 0.09, H - 0.3, 0.2, -w / 2 + (w / nx) * i, y, fz + (s * dp) / 2);
      for (let i = 0; i <= nz; i++) for (const s of [-1, 1]) b.box(frameMat(), 0.2, H - 0.3, 0.09, (s * w) / 2, y, fz - dp / 2 + (dp / nz) * i);
    }
    if (d.style === "mediterranean") {
      for (const s of [-1, 1]) {
        const x = f % 2 ? 3.5 : -3.5;
        b.box(wall, 6, 0.2, 1.5, s * x, y - 0.2, fz + (s * (dp + 1.4)) / 2);
        if (detail) railing(b, s * x - 2.9, s * x + 2.9, y, fz + s * (dp / 2 + 1.35));
      }
    }
  }
  const top = base + floors * H;
  const scale = d.style === "modern" && floors > 2 ? 0.86 : 1;
  b.box(accent, fp.w * scale + 0.5, 1.4, fp.d * scale + 0.5, 0, top, fz);
  b.box(wall, fp.w * 0.45, 2.2, fp.d * 0.4, 0, top + 1.4, fz - 2);
  if (d.features.includes("solar")) solarPanels(b, top + 1.4, fp.w * scale, fp.d * 0.45, fz + 4);
  if (d.quality === "elite") {
    b.cyl(mat.color(0x34383d), 4, 4, 0.3, 0, top + 3.6, fz - 2, 28);
    b.add(mat.color(0xffffff), new THREE.TorusGeometry(3, 0.12, 6, 36), 0, top + 3.95, fz - 2, Math.PI / 2);
    for (const x of [-1, 1]) b.box(mat.color(0xffffff), 0.35, 0.05, 2.6, x, top + 3.9, fz - 2);
    b.box(mat.color(0xffffff), 2, 0.05, 0.35, 0, top + 3.9, fz - 2);
  }
  b.cyl(mat.chrome(), 0.06, 0.2, d.quality === "standard" ? 4 : 9, fp.w * 0.3, top + 1.4, fz + 3, 8);
  b.add(mat.tail(), new THREE.SphereGeometry(0.2, 8, 8), fp.w * 0.3, top + 1.5 + (d.quality === "standard" ? 4 : 9), fz + 3);
  if (!detail) return;
  if (d.features.includes("pool")) pool(b, 0, 12, 9, 5);
  if (d.features.includes("garden")) for (const x of [-10, 10]) for (const z of [8, 16, 22]) palm(b, x, z, 6);
  if (d.features.includes("parking")) {
    b.box(mat.asphalt(), 16, 0.05, 6, 0, 0.14, 20);
    for (let x = -7; x <= 7; x += 3.5) b.box(mat.color(0xffffff), 0.12, 0.02, 5, x, 0.18, 20);
    for (let x = -7; x <= 7; x += 7) b.cyl(frameMat(), 0.08, 0.08, 2.6, x, 0, 22.8, 6);
    b.box(mat.color(0x2e6f88, 0.4, 0.3), 15, 0.12, 4, 0, 2.6, 21.3);
  }
  if (d.features.includes("smart")) for (const x of [-5, 5]) {
    b.cyl(frameMat(), 0.1, 0.1, 2.2, x, 0, 9, 8);
    b.box(mat.lamp(), 0.7, 1, 0.12, x, 1.4, 9);
  }
  if (d.features.includes("gym") || d.features.includes("spa") || d.features.includes("restaurant")) {
    const amenity = mat.glass(0x8eb4c8);
    const baseZ = d.features.includes("restaurant") ? 16 : 10;
    b.box(amenity, 10, 2.8, 5.5, 0, 0.18, baseZ);
    b.box(mat.color(0xc49a54, 0.4, 0.5), 10.4, 0.16, 5.9, 0, 3, baseZ);
    for (const x of [-4, 4]) b.cyl(frameMat(), 0.12, 0.12, 3, x, 0, baseZ, 10);
  }
  if (d.features.includes("rooftop")) {
    b.box(mat.wood(), 12, 0.16, 8, 0, 0.3, 20);
    for (const x of [-5, 5]) for (const z of [17, 23]) b.cyl(frameMat(), 0.1, 0.1, 2.5, x, 0.35, z, 8);
    b.box(mat.color(0xf0e8da), 8, 0.55, 1.1, 0, 0.35, 17);
  }
  if (d.features.includes("elevator")) {
    b.box(mat.color(0x263b4a, 0.25, 0.65), 2.1, top + 5, 2.1, fp.w / 2 + 1.2, (top + 5) / 2, fz - 2);
    for (let y = 6; y < top + 4; y += 3.5) b.box(mat.color(0xb8d5e3, 0.2, 0.7), 2.15, 0.12, 2.15, fp.w / 2 + 1.2, y, fz - 2);
  }
  if (d.features.includes("security")) {
    for (const x of [-fp.w / 2 - 1.2, fp.w / 2 + 1.2]) {
      b.cyl(frameMat(), 0.06, 0.08, 3.4, x, 0, 18, 8);
      b.box(mat.color(0x263746), 0.3, 0.2, 0.4, x, 3.35, 18);
    }
  }
  if (d.features.includes("evcharger")) {
    for (const x of [-5, 0, 5]) {
      b.box(mat.color(0x243c48), 0.38, 1.25, 0.3, x, 0.2, 24);
      b.box(mat.lamp(), 0.2, 0.1, 0.04, x, 1.25, 24.17);
    }
  }
}

function signTexture(text: string) {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 96;
  const g = c.getContext("2d")!;
  g.fillStyle = "#14202e";
  g.fillRect(0, 0, 512, 96);
  g.fillStyle = "#ffd98a";
  g.font = "bold 58px sans-serif";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText(text, 256, 52, 488);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshStandardMaterial({ map: t, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.5 });
}
const signs = new Map<string, THREE.Material>();
export function sign(text: string, w: number, h: number) {
  let m = signs.get(text);
  if (!m) signs.set(text, (m = signTexture(text)));
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), m);
}

export function hotel(b: Builder, lw: number, ld: number, d: Design) {
  const fp = footprint("hotel");
  const H = FLOOR_H.hotel;
  const wall = mat.plaster(d.color);
  const trim = d.style === "classic" ? mat.wood() : d.style === "modern" ? mat.color(0x39424c, 0.35, 0.6) : mat.color(0xf7f2e8);
  b.box(mat.paving(), lw - 0.6, 0.14, ld - 0.6, 0, 0, 0);
  const fz = fp.z;
  b.box(mat.glass(0x8fb2c4), fp.w, 4.4, fp.d, 0, 0.1, fz);
  for (let x = -fp.w / 2; x <= fp.w / 2; x += fp.w / 10) b.box(d.style === "classic" ? mat.stone() : trim, 0.5, 4.5, 0.5, x, 0.1, fz + fp.d / 2);
  b.box(trim, fp.w + 0.8, 0.5, fp.d + 0.8, 0, 4.4, fz);
  const rooms = 10, rw = fp.w / rooms;
  for (let f = 1; f < d.floors; f++) {
    const y = 4.9 + (f - 1) * H;
    b.box(wall, fp.w, H, fp.d - 0.3, 0, y, fz - 0.15);
    b.box(trim, fp.w + 0.2, 0.2, fp.d + (d.style === "classic" ? 0.2 : 1.2), 0, y - 0.05, fz + (d.style === "classic" ? 0 : 0.4));
    b.at(0, 0, fz + fp.d / 2 - 0.3, 0, () => {
      for (let i = 0; i < rooms; i++) {
        const x = -fp.w / 2 + rw * (i + 0.5);
        windowUnit(b, x, y + 0.35, d.style === "classic" ? 1.5 : rw - 0.9, d.style === "classic" ? 1.9 : 2.4, pane(i, f, 1, 0x5f86a3), trim, d.style !== "modern");
        b.box(wall, 0.18, H, 1, x - rw / 2, y, 0.45);
      }
      if (d.style !== "classic") railing(b, -fp.w / 2, fp.w / 2, y + 0.15, 1.2);
    });
    b.at(0, 0, fz - fp.d / 2, Math.PI, () => {
      for (let i = 0; i < rooms; i++) windowUnit(b, -fp.w / 2 + rw * (i + 0.5), y + 0.8, 1.6, 1.7, pane(i, f, 2, 0x5f86a3), trim);
    });
    for (const s of [-1, 1]) b.at((s * fp.w) / 2, 0, fz, (s * Math.PI) / 2, () => {
      for (const c of [-2.8, 0, 2.8]) windowUnit(b, c, y + 0.8, 1.5, 1.7, pane(c, f, s, 0x5f86a3), trim);
    });
  }
  const top = 4.9 + (d.floors - 1) * H;
  b.box(trim, fp.w + 0.8, 0.9, fp.d + 0.8, 0, top, fz);
  if (d.style === "mediterranean") for (const x of [-fp.w / 2 + 3, fp.w / 2 - 3]) {
    b.box(wall, 5.5, 2.6, 7, x, top + 0.9, fz);
    const g = new THREE.ConeGeometry(Math.SQRT1_2, 1, 4);
    g.rotateY(Math.PI / 4);
    g.scale(6.5, 2.2, 8);
    b.add(mat.roof(), g, x, top + 4.6, fz);
  }
  if (d.style === "classic") for (let x = -fp.w / 2; x <= fp.w / 2; x += 1.6) b.add(mat.color(0xf4ead8), new THREE.ConeGeometry(0.45, 0.9, 4), x, top + 1.35, fz + fp.d / 2, 0, Math.PI / 4);
  b.box(wall, 12, 2, 5, 0, top + 0.9, fz - 1);
  if (d.features.includes("solar")) solarPanels(b, top + 2.9, 11, 5, fz - 1);
  // porte-cochère
  const pz = fz + fp.d / 2;
  b.box(trim, 11, 0.5, 7, 0, 3.6, pz + 3.3);
  b.box(mat.lamp(), 9, 0.06, 0.25, 0, 3.55, pz + 6);
  for (const x of [-4.8, 4.8]) b.cyl(mat.chrome(), 0.22, 0.28, 3.6, x, 0, pz + 6.2, 12);
  b.box(mat.color(0x8c1d2c, 0.95), 2.8, 0.04, 6, 0, 0.14, pz + 3);
  b.box(mat.wood(), 3.4, 3.1, 0.25, 0, 0.1, pz + 0.05);
  if (d.features.includes("pool")) {
    pool(b, -16, 7, 10, 5);
    for (let x = -20; x <= -12; x += 2.6) {
      b.cyl(mat.chrome(), 0.04, 0.04, 2.2, x, 0, 10.8, 6);
      b.add(mat.color(x % 2 ? 0xd9534f : 0xf0ead8), new THREE.ConeGeometry(1.1, 0.5, 10), x, 2.3, 10.8);
    }
  }
  if (d.features.includes("garden")) {
    b.box(mat.grass(), 12, 0.06, 8, 17, 0.13, 7);
    for (const x of [13, 18, 22.5]) palm(b, x, 8.5, 6.5);
  }
  if (d.features.includes("parking")) {
    b.box(mat.asphalt(), 8, 0.05, 6, 8.5, 0.14, 8);
    for (let x = 5.5; x <= 12; x += 2.4) b.box(mat.color(0xffffff), 0.1, 0.02, 5, x, 0.18, 8);
  }
  if (d.features.includes("smart")) for (const x of [-7, 7]) b.box(mat.lamp(), 0.5, 1.8, 0.12, x, 0.1, 9);
  if (d.features.includes("gym") || d.features.includes("spa") || d.features.includes("restaurant")) {
    const amenityMat = mat.glass(0x9bb8c7);
    const z = d.features.includes("restaurant") ? 15 : 9;
    b.box(amenityMat, 11, 3.1, 6, 18, 0.18, z);
    b.box(trim, 11.5, 0.18, 6.5, 18, 3.25, z);
    for (const x of [13, 18, 23]) b.cyl(frameMat(), 0.1, 0.1, 3.1, x, 0, z, 8);
  }
  if (d.features.includes("rooftop")) {
    b.box(mat.wood(), 15, 0.18, 7, 0, 0.25, 9);
    for (const x of [-6, 6]) for (const z of [6, 12]) b.cyl(frameMat(), 0.1, 0.1, 2.8, x, 0.3, z, 8);
    b.box(mat.color(0xe9e1d5), 10, 0.55, 1.1, 0, 0.3, 6.5);
  }
  if (d.features.includes("elevator")) {
    b.box(mat.color(0x263b4a, 0.25, 0.65), 2.4, top + 4, 2.4, fp.w / 2 + 1.2, (top + 4) / 2, fz - 1);
    for (let y = 5; y < top + 3; y += 3.3) b.box(mat.color(0xb8d5e3, 0.2, 0.7), 2.45, 0.12, 2.45, fp.w / 2 + 1.2, y, fz - 1);
  }
  if (d.features.includes("security")) {
    for (const x of [-fp.w / 2 + 1, fp.w / 2 - 1]) {
      b.cyl(frameMat(), 0.06, 0.08, 3.2, x, 0, pz + 1, 8);
      b.box(mat.color(0x263746), 0.3, 0.2, 0.4, x, 3.2, pz + 1);
    }
  }
  if (d.features.includes("evcharger")) {
    for (const x of [5.5, 8, 10.5]) {
      b.box(mat.color(0x243c48), 0.38, 1.25, 0.3, x, 0.2, 12);
      b.box(mat.lamp(), 0.2, 0.1, 0.04, x, 1.25, 12.17);
    }
  }
}

export function hotelSignHeight(floors: number) {
  return 4.9 + (floors - 1) * FLOOR_H.hotel + 3.8;
}

export function finishedBuilding(zone: Zone, lw: number, ld: number, d: Design) {
  const b = new Builder();
  if (zone === "villa") villa(b, lw, ld, d);
  else if (zone === "tower") tower(b, lw, ld, d);
  else hotel(b, lw, ld, d);
  const g = b.build();
  if (zone === "hotel") {
    const s = sign("فندق الواحة ★★★★★", 11, 2.1);
    s.position.set(0, hotelSignHeight(d.floors), footprint("hotel").z + 1.6);
    g.add(s);
  }
  return g;
}

/** Stage geometry for a site under construction */
export function constructionSite(zone: Zone, lw: number, ld: number, d: Design, progress: number) {
  const b = new Builder();
  const fp = footprint(zone);
  const H = FLOOR_H[zone];
  // hoarding fence with front gate
  const fence = mat.color(0x2f6f8f, 0.6, 0.3);
  const stripe = mat.color(0xf2b233, 0.6);
  const seg = (x: number, z: number, len: number, alongX: boolean) => {
    b.box(fence, alongX ? len : 0.1, 1.8, alongX ? 0.1 : len, x, 0, z);
    b.box(stripe, alongX ? len : 0.14, 0.2, alongX ? 0.14 : len, x, 1.55, z);
  };
  const hw = lw / 2 - 0.4, hd = ld / 2 - 0.4;
  seg(0, -hd, hw * 2, true);
  seg(-hw, 0, hd * 2, false);
  seg(hw, 0, hd * 2, false);
  for (const s of [-1, 1]) seg(s * (hw / 2 + 1.75), hd, hw - 3.5, true);
  b.box(mat.soil(), lw - 1, 0.08, ld - 1, 0, 0, 0);
  // material stacks and site office
  for (let i = 0; i < 3; i++) for (let j = 0; j < 4; j++) b.box(mat.color(0xb5522f, 0.95), 1.4, 0.28, 0.7, -lw / 2 + 2.2 + i * 0.05, 0.08 + j * 0.29, ld / 2 - 2.5);
  for (let i = 0; i < 5; i++) b.beam(mat.color(0x8a4b32, 0.6, 0.6), V(lw / 2 - 2.5 - i * 0.18, 0.2, ld / 2 - 7), V(lw / 2 - 2.5 - i * 0.18, 0.2, ld / 2 - 2), 0.07);
  b.box(mat.color(0xe8e4da), 3.2, 2.2, 1.8, lw / 2 - 2.6, 0.08, -ld / 2 + 1.8);
  b.box(mat.glass(), 1.2, 0.8, 0.1, lw / 2 - 2.6, 1, -ld / 2 + 2.73);

  if (progress < 0.16) {
    b.box(mat.color(0x6e5136, 1), fp.w + 1, 0.04, fp.d + 1, 0, 0.09, fp.z);
    for (let i = 0; i < 4; i++) {
      const s = 0.8 + progress * 8 + (i % 2) * 0.4;
      b.add(mat.soil(), new THREE.ConeGeometry(s * 1.2, s, 11), (i - 1.5) * 3.2, s / 2, fp.z + fp.d / 2 + 2.5);
    }
    for (const x of [-1, 1]) for (const z of [-1, 1]) b.cyl(stripe, 0.06, 0.06, 1, (x * fp.w) / 2, 0, fp.z + (z * fp.d) / 2);
  } else {
    b.box(concrete(), fp.w + 0.6, 0.4, fp.d + 0.6, 0, 0.05, fp.z);
    const nx = zone === "hotel" ? 7 : 4, nz = zone === "tower" ? 4 : 3;
    const colX = (i: number) => -fp.w / 2 + 0.3 + ((fp.w - 0.6) / (nx - 1)) * i;
    const colZ = (j: number) => fp.z - fp.d / 2 + 0.3 + ((fp.d - 0.6) / (nz - 1)) * j;
    const rebar = mat.color(0x8a4b32, 0.6, 0.6);
    const fl = Math.max(0, Math.min(d.floors, ((progress - 0.3) / 0.45) * d.floors));
    const done = Math.floor(fl);
    for (let f = 0; f <= Math.min(done, d.floors - 1); f++) {
      const y = 0.45 + f * H;
      for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
        b.box(concrete(), 0.45, H - 0.25, 0.45, colX(i), y, colZ(j));
        if (f === Math.min(done, d.floors - 1)) b.cyl(rebar, 0.04, 0.04, 0.9, colX(i), y + H - 0.25, colZ(j), 5);
      }
      if (f < done) b.box(concrete(), fp.w, 0.25, fp.d, 0, y + H - 0.25, fp.z);
    }
    if (progress >= 0.75) {
      // façade cladding climbing up
      const clad = Math.max(1, Math.floor(((progress - 0.75) / 0.25) * d.floors));
      for (let f = 0; f < clad; f++) {
        const y = 0.45 + f * H;
        for (const s of [-1, 1]) {
          b.box(mat.plaster(d.color), fp.w + 0.1, 1, 0.18, 0, y, fp.z + (s * fp.d) / 2);
          b.box(mat.glass(), fp.w + 0.05, H - 1.25, 0.1, 0, y + 1, fp.z + (s * fp.d) / 2);
          b.box(mat.plaster(d.color), 0.18, 1, fp.d, (s * fp.w) / 2, y, fp.z);
          b.box(mat.glass(), 0.1, H - 1.25, fp.d, (s * fp.w) / 2, y + 1, fp.z);
        }
      }
    }
    // scaffolding on front face
    const tube = mat.chrome();
    const levels = Math.min(d.floors, done + 1);
    const z = fp.z + fp.d / 2 + 1;
    for (let x = -fp.w / 2; x <= fp.w / 2 + 0.01; x += fp.w / Math.ceil(fp.w / 3.5)) {
      b.cyl(tube, 0.05, 0.05, levels * H, x, 0, z, 6);
      b.cyl(tube, 0.05, 0.05, levels * H, x, 0, z - 0.7, 6);
    }
    for (let f = 1; f <= levels; f++) {
      b.box(mat.wood(), fp.w, 0.07, 0.75, 0, f * H - 0.4, z - 0.35);
      b.box(tube, fp.w, 0.05, 0.05, 0, f * H + 0.6, z);
      for (let x = -fp.w / 2; x < fp.w / 2 - 1; x += 7) b.beam(tube, V(x, (f - 1) * H, z), V(x + 3.5, f * H - 0.4, z), 0.03);
    }
  }
  return b.build();
}
