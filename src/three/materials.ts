import * as THREE from "three";

function rand(seed: number) {
  return () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
}

function canvasTex(size: number, draw: (g: CanvasRenderingContext2D, r: () => number) => void, meters: number) {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const g = c.getContext("2d")!;
  draw(g, rand(size + meters * 97 + 11));
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(1 / meters, 1 / meters);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

function speckle(g: CanvasRenderingContext2D, r: () => number, size: number, base: string, spread: number, count: number) {
  g.fillStyle = base;
  g.fillRect(0, 0, size, size);
  for (let i = 0; i < count; i++) {
    const v = r() > 0.5 ? 255 : 0;
    g.fillStyle = `rgba(${v},${v},${v},${r() * spread})`;
    const s = 1 + r() * 2.5;
    g.fillRect(r() * size, r() * size, s, s);
  }
}

const textures: Record<string, THREE.Texture> = {};
function tex(name: "asphalt" | "grass" | "paving" | "plaster" | "roof" | "wood" | "soil" | "stone") {
  if (textures[name]) return textures[name];
  const S = 512;
  const t = {
    asphalt: () => canvasTex(S, (g, r) => speckle(g, r, S, "#41464b", 0.045, 1800), 8),
    grass: () =>
      canvasTex(S, (g, r) => {
        speckle(g, r, S, "#52733d", 0.035, 1500);
        for (let i = 0; i < 2800; i++) {
          g.strokeStyle = `hsla(${80 + r() * 30},${35 + r() * 25}%,${22 + r() * 25}%,.7)`;
          const x = r() * S, y = r() * S;
          g.beginPath();
          g.moveTo(x, y);
          g.lineTo(x + r() * 3 - 1.5, y - r() * 5);
          g.stroke();
        }
      }, 7),
    paving: () =>
      canvasTex(S, (g, r) => {
        speckle(g, r, S, "#b9b2a6", 0.035, 1600);
        g.strokeStyle = "rgba(60,55,50,.35)";
        g.lineWidth = 2;
        for (let i = 0; i <= S; i += 64) {
          g.beginPath();
          g.moveTo(i, 0);
          g.lineTo(i, S);
          g.moveTo(0, i);
          g.lineTo(S, i);
          g.stroke();
        }
      }, 4),
    plaster: () => canvasTex(S, (g, r) => speckle(g, r, S, "#e9e4d9", 0.025, 1300), 4),
    roof: () =>
      canvasTex(S, (g, r) => {
        g.fillStyle = "#8f3f2b";
        g.fillRect(0, 0, S, S);
        for (let y = 0; y < S; y += 32)
          for (let x = (y / 32) % 2 ? -16 : 0; x < S; x += 32) {
            g.fillStyle = `hsl(${10 + r() * 10},${50 + r() * 15}%,${34 + r() * 14}%)`;
            g.beginPath();
            g.roundRect(x + 1, y, 30, 30, [2, 2, 14, 14]);
            g.fill();
          }
      }, 2.4),
    wood: () =>
      canvasTex(S, (g, r) => {
        for (let x = 0; x < S; x += 32) {
          g.fillStyle = `hsl(25,${42 + r() * 12}%,${28 + r() * 12}%)`;
          g.fillRect(x, 0, 31, S);
          for (let i = 0; i < 14; i++) {
            g.fillStyle = "rgba(30,12,0,.18)";
            g.fillRect(x + r() * 30, r() * S, 1, 20 + r() * 80);
          }
        }
      }, 1.6),
    soil: () => canvasTex(S, (g, r) => speckle(g, r, S, "#98744e", 0.05, 2200), 6),
    stone: () =>
      canvasTex(S, (g, r) => {
        g.fillStyle = "#81715f";
        g.fillRect(0, 0, S, S);
        for (let y = 0; y < S; y += 32) {
          let x = -r() * 40;
          while (x < S) {
            const w = 30 + r() * 45;
            g.fillStyle = `hsl(32,${18 + r() * 12}%,${48 + r() * 16}%)`;
            g.fillRect(x + 1.5, y + 1.5, w - 3, 29);
            x += w;
          }
        }
      }, 3),
  }[name]();
  textures[name] = t;
  return t;
}

const cache = new Map<string, THREE.MeshStandardMaterial>();
function make(key: string, fn: () => THREE.MeshStandardMaterialParameters) {
  let m = cache.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial(fn());
    m.name = key;
    cache.set(key, m);
  }
  return m;
}

export const mat = {
  color: (c: number, rough = 0.75, metal = 0) => make(`c${c}-${rough}-${metal}`, () => ({ color: c, roughness: rough, metalness: metal })),
  paint: (c: number) => make(`paint${c}`, () => ({ color: c, roughness: 0.22, metalness: 0.55, envMapIntensity: 1.2 })),
  plaster: (c: number) => make(`pl${c}`, () => ({ color: c, map: tex("plaster"), roughness: 0.9 })),
  stone: () => make("stone", () => ({ map: tex("stone"), roughness: 0.92 })),
  asphalt: () => make("asphalt", () => ({ map: tex("asphalt"), roughness: 0.95 })),
  grass: () => make("grass", () => ({ map: tex("grass"), roughness: 1 })),
  paving: () => make("paving", () => ({ map: tex("paving"), roughness: 0.9 })),
  roof: () => make("roof", () => ({ map: tex("roof"), roughness: 0.7 })),
  wood: () => make("wood", () => ({ map: tex("wood"), roughness: 0.6 })),
  soil: () => make("soil", () => ({ map: tex("soil"), roughness: 1 })),
  chrome: () => make("chrome", () => ({ color: 0xdfe4ea, roughness: 0.18, metalness: 1 })),
  glass: (tint = 0x5f86a3) => make(`glass${tint}`, () => ({ color: tint, roughness: 0.2, metalness: 0.22, envMapIntensity: 0.82 })),
  litGlass: () => make("litGlass", () => ({ color: 0x6d8da6, roughness: 0.1, metalness: 0.7, emissive: 0xffc878, emissiveIntensity: 0 })),
  water: () => make("water", () => ({ color: 0x477f8b, roughness: 0.12, metalness: 0.12, envMapIntensity: 0.9 })),
  lamp: () => make("lamp", () => ({ color: 0xfff1cc, emissive: 0xffd58a, emissiveIntensity: 0 })),
  head: () => make("headlight", () => ({ color: 0xffffff, emissive: 0xfff4d0, emissiveIntensity: 0.3, roughness: 0.1 })),
  tail: () => make("taillight", () => ({ color: 0x9b0f12, emissive: 0xff1a1a, emissiveIntensity: 0.35, roughness: 0.2 })),
};

export function setNightFactor(n: number) {
  mat.litGlass().emissiveIntensity = n * 1.1;
  mat.lamp().emissiveIntensity = n * 2.2;
  mat.head().emissiveIntensity = 0.3 + n * 2;
}
