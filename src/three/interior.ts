import * as THREE from "three";
import type { Design, Zone } from "../game/data";

const material = (color: number, roughness = 0.72, metalness = 0) =>
  new THREE.MeshStandardMaterial({ color, roughness, metalness });
const box = (g: THREE.Group, m: THREE.Material, w: number, h: number, d: number, x: number, y: number, z: number) => {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  g.add(mesh);
  return mesh;
};

export function buildInterior(zone: Zone, design: Design) {
  const g = new THREE.Group();
  const floor = material(0xb9a58a), wall = material(design.style === "modern" ? 0xe8e7e1 : 0xd8c8ad);
  const dark = material(0x343b43, 0.35, 0.25), wood = material(0x765037, 0.48);
  const glass = new THREE.MeshStandardMaterial({ color: 0x83b8d1, roughness: 0.16, metalness: 0.35, transparent: true, opacity: 0.78 });
  const gold = material(0xc49a54, 0.28, 0.7), fabric = material(zone === "hotel" ? 0x173b52 : 0x526b70);
  const rug = material(0x9c744c), white = material(0xf2eee5);
  const width = zone === "hotel" ? 22 : zone === "tower" ? 18 : 16;
  const depth = zone === "hotel" ? 13 : 12;
  box(g, floor, width, 0.28, depth, 0, -0.16, 0);
  box(g, material(0xeee8dd), width + 0.2, 0.12, depth + 0.2, 0, -0.31, 0);
  // Three solid walls and a front wall with a wide entrance.
  box(g, wall, 0.28, 4.2, depth, -width / 2, 1.95, 0);
  box(g, wall, 0.28, 4.2, depth, width / 2, 1.95, 0);
  box(g, wall, width, 4.2, 0.28, 0, 1.95, -depth / 2);
  box(g, wall, (width - 2.8) / 2, 4.2, 0.28, -(width + 2.8) / 4, 1.95, depth / 2);
  box(g, wall, (width - 2.8) / 2, 4.2, 0.28, (width + 2.8) / 4, 1.95, depth / 2);
  box(g, wall, 2.8, 0.65, 0.28, 0, 3.72, depth / 2);
  // Ceiling perimeter and recessed light fixtures.
  box(g, dark, width, 0.18, 0.22, 0, 4.08, -depth / 2);
  box(g, dark, width, 0.18, 0.22, 0, 4.08, depth / 2);
  box(g, dark, 0.22, 0.18, depth, -width / 2, 4.08, 0);
  box(g, dark, 0.22, 0.18, depth, width / 2, 4.08, 0);
  for (const x of [-width / 3, 0, width / 3]) {
    const light = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.05, 0.24), new THREE.MeshStandardMaterial({ color: 0xfff1c9, emissive: 0xffd58a, emissiveIntensity: 1.1 }));
    light.position.set(x, 3.95, -1.2);
    g.add(light);
    const point = new THREE.PointLight(0xffdfad, 18, 10, 2);
    point.position.set(x, 3.5, -1.2);
    g.add(point);
  }
  // Large glazed side windows with mullions.
  for (const side of [-1, 1]) {
    box(g, glass, 0.06, 2.1, 5.6, side * (width / 2 - 0.16), 2.1, -0.3);
    for (const z of [-3.1, -0.3, 2.5]) box(g, gold, 0.09, 2.2, 0.08, side * (width / 2 - 0.1), 2.1, z);
    box(g, gold, 0.12, 0.1, 5.8, side * (width / 2 - 0.1), 3.18, -0.3);
    box(g, gold, 0.12, 0.1, 5.8, side * (width / 2 - 0.1), 1.02, -0.3);
  }
  // Entry portal and premium reception feature.
  box(g, dark, 3.2, 0.12, 0.35, 0, 3.65, depth / 2 + 0.05);
  box(g, gold, 0.1, 3.7, 0.14, -1.55, 1.82, depth / 2 + 0.08);
  box(g, gold, 0.1, 3.7, 0.14, 1.55, 1.82, depth / 2 + 0.08);
  box(g, rug, zone === "hotel" ? 10 : 7, 0.035, 4.4, 0, 0.015, -0.4);
  if (zone === "hotel" || zone === "tower") {
    box(g, dark, 5.2, 1.15, 1.2, 0, 0.58, -3.8);
    box(g, wood, 5.4, 0.12, 1.3, 0, 1.2, -3.8);
    box(g, gold, 0.08, 1.1, 0.08, -2.35, 0.6, -3.8);
    box(g, gold, 0.08, 1.1, 0.08, 2.35, 0.6, -3.8);
    for (const x of [-7, 7]) {
      box(g, fabric, 2.5, 0.8, 1.2, x, 0.42, -1.2);
      box(g, fabric, 2.5, 0.8, 0.24, x, 0.82, -1.72);
      box(g, wood, 1.4, 0.16, 1.1, x, 0.38, 1.2);
    }
  } else {
    // Living room, coffee table, TV wall and dining corner.
    box(g, fabric, 5.2, 0.78, 1.35, -3.8, 0.42, -3.1);
    box(g, fabric, 5.2, 0.82, 0.3, -3.8, 0.88, -3.75);
    box(g, fabric, 1.35, 0.72, 2.2, -6.1, 0.42, -2.9);
    box(g, wood, 2.8, 0.16, 1.55, -3.5, 0.48, -0.7);
    box(g, dark, 0.12, 1.55, 3.4, width / 2 - 0.5, 1.05, -3.5);
    box(g, white, 3.6, 0.08, 2.4, 4.3, 0.8, 2.2);
    for (const x of [3.1, 5.5]) for (const z of [1.4, 3]) box(g, wood, 0.12, 0.8, 0.12, x, 0.35, z);
    // Kitchen island and cabinetry.
    box(g, white, 5.2, 0.16, 1.35, 4.1, 1.05, -3.8);
    box(g, wood, 5, 0.9, 0.12, 4.1, 0.48, -4.4);
  }
  // Potted plants and decorative planters.
  for (const x of [-width / 2 + 1.1, width / 2 - 1.1]) {
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.24, 0.58, 16), wood);
    pot.position.set(x, 0.16, 4.3);
    g.add(pot);
    const plant = new THREE.Mesh(new THREE.IcosahedronGeometry(0.62, 1), material(0x3d7047));
    plant.position.set(x, 0.95, 4.3);
    plant.scale.set(0.8, 1.4, 0.8);
    g.add(plant);
  }
  // Feature-specific interior spaces and premium furnishings.
  const has = (id: string) => design.features.includes(id as never);
  if (has("gym")) {
    box(g, dark, 4.2, 0.12, 2.2, -5.2, 0.08, 2.1);
    for (const x of [-6.2, -4.2]) {
      box(g, dark, 0.16, 1.2, 0.16, x, 0.65, 2.1);
      box(g, gold, 0.7, 0.12, 0.12, x, 1.25, 2.1);
    }
    box(g, fabric, 1.2, 0.45, 0.6, -2.5, 0.3, 2.3);
    box(g, dark, 0.1, 0.9, 0.1, -2.9, 0.65, 2.3);
    box(g, dark, 0.1, 0.9, 0.1, -2.1, 0.65, 2.3);
  }
  if (has("cinema")) {
    box(g, dark, 5.8, 3.1, 0.12, 0, 1.9, -depth / 2 + 0.45);
    box(g, white, 5.2, 2.6, 0.04, 0, 2, -depth / 2 + 0.36);
    box(g, dark, 0.8, 0.4, 0.55, 0, 3.35, -2.2);
    box(g, fabric, 5.8, 0.8, 1.4, 0, 0.4, 1.8);
    box(g, fabric, 5.8, 0.8, 0.24, 0, 0.85, 1.2);
    const ambient = new THREE.PointLight(0x79a8d9, 8, 9, 2);
    ambient.position.set(0, 2.5, 0.5);
    g.add(ambient);
  }
  if (has("spa")) {
    box(g, glass, 3.8, 0.8, 2.8, 5.5, 0.25, 1.5);
    box(g, material(0x69b6c8, 0.16, 0.25), 3.5, 0.12, 2.5, 5.5, 0.68, 1.5);
    for (const x of [4.1, 6.9]) {
      const lamp = new THREE.PointLight(0x86d6dc, 5, 5, 2);
      lamp.position.set(x, 2.2, 1.5);
      g.add(lamp);
    }
    box(g, wood, 2.8, 0.22, 0.9, 5.5, 0.28, 4.1);
  }
  if (has("restaurant")) {
    for (const x of [-2.8, 2.8]) {
      box(g, wood, 1.5, 0.12, 1.1, x, 0.78, 3.5);
      for (const dx of [-0.5, 0.5]) for (const dz of [-0.35, 0.35]) box(g, dark, 0.08, 0.75, 0.08, x + dx, 0.35, 3.5 + dz);
      box(g, fabric, 0.55, 0.55, 0.55, x, 0.35, 2.55);
    }
    box(g, gold, 4.8, 0.16, 0.7, 0, 1.2, 4.8);
    box(g, wood, 4.6, 0.8, 0.12, 0, 0.45, 5.15);
  }
  if (has("rooftop")) {
    box(g, wood, 5.5, 0.14, 2.2, 0, 0.1, -1.8);
    box(g, fabric, 2.2, 0.62, 0.9, -1.3, 0.38, -1.8);
    box(g, fabric, 2.2, 0.62, 0.9, 1.3, 0.38, -1.8);
    for (const x of [-2.5, 2.5]) {
      const glow = new THREE.PointLight(0xffc879, 4, 6, 2);
      glow.position.set(x, 2.8, -1.8);
      g.add(glow);
    }
  }
  if (has("security")) {
    box(g, dark, 2.4, 1.3, 0.16, width / 2 - 1.3, 1.15, -depth / 2 + 0.4);
    for (let i = 0; i < 3; i++) {
      const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 0.38), new THREE.MeshStandardMaterial({ color: 0x59b7a8, emissive: 0x164e48, emissiveIntensity: 0.7 }));
      screen.position.set(width / 2 - 2.05 + i * 0.65, 1.45, -depth / 2 + 0.3);
      g.add(screen);
    }
  }
  if (has("elevator")) {
    box(g, dark, 2.1, 3.6, 0.18, width / 2 - 1.3, 1.65, depth / 2 - 1.4);
    box(g, glass, 0.8, 3.1, 0.05, width / 2 - 1.3, 1.65, depth / 2 - 1.28);
    box(g, gold, 0.08, 0.6, 0.08, width / 2 - 0.35, 1.8, depth / 2 - 1.1);
  }
  g.userData.interior = true;
  g.userData.features = [...design.features];
  return g;
}
