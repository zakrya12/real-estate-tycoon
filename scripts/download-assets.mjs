import { mkdir, writeFile, stat } from "node:fs/promises";
import { dirname, resolve } from "node:path";

const assets = [
  ["human-rigged.glb", "https://grab3d.com/dl/man-in-t-shirt-rigged/man-in-t-shirt-rigged.glb"],
  ["glass-office.glb", "https://mint.gg/free-3d-models/download/glass-office-building.glb"],
  ["glass-skyscraper.glb", "https://mint.gg/free-3d-models/download/glass-skyscraper-tower.glb"],
  ["hotel.glb", "https://mint.gg/free-3d-models/download/hotel-building.glb"],
  ["modern-car.glb", "https://cdn.mint.gg/owned-artifacts/a60a5a2cef62fb81063937cdadca51d8dce06bd6f2336c466f22bbfd9282a922"],
  ["modern-villa.glb", "https://cdn.mint.gg/owned-artifacts/21c351d134735c05c0e1778128b6f0133307e65de63b76575ed2e11d749f05e5"]
];

const outDir = resolve("public/3d-assets/models");
await mkdir(outDir, { recursive: true });
for (const [name, url] of assets) {
  const response = await fetch(url, { redirect: "follow" });
  if (!response.ok) throw new Error(`3D asset download failed: ${name} (${response.status})`);
  const bytes = new Uint8Array(await response.arrayBuffer());
  if (bytes.byteLength < 1024 || String.fromCharCode(...bytes.slice(0, 4)) !== "glTF") {
    throw new Error(`Invalid GLB payload for ${name}`);
  }
  const path = resolve(outDir, name);
  await writeFile(path, bytes);
  console.log(`Downloaded ${name}: ${(bytes.byteLength / 1024 / 1024).toFixed(2)} MiB`);
}
