import { mkdir, writeFile, stat, readdir } from "node:fs/promises";
import { resolve } from "node:path";
import { execFileSync } from "node:child_process";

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


// Microsoft Rocketbox: 115 rigged human avatars, converted to compact GLB.
const rocketboxRoot = resolve("public/3d-assets");
const rocketboxDir = resolve(rocketboxRoot, "rocketbox");
const animationDir = resolve(rocketboxRoot, "rocketbox-animations");
await mkdir(rocketboxDir, { recursive: true });
await mkdir(animationDir, { recursive: true });

async function downloadAndExtract(name, url, destination, expectedFile) {
  const expectedPath = resolve(destination, expectedFile);
  try {
    await stat(expectedPath);
    console.log(`Using cached Rocketbox asset: ${expectedFile}`);
    return;
  } catch {}
  const archivePath = resolve("/tmp", name);
  const response = await fetch(url, { redirect: "follow" });
  if (!response.ok) throw new Error(`Rocketbox download failed: ${name} (${response.status})`);
  const bytes = new Uint8Array(await response.arrayBuffer());
  if (bytes.length < 10000 || String.fromCharCode(...bytes.slice(0, 2)) !== "PK") {
    throw new Error(`Invalid Rocketbox archive: ${name}`);
  }
  await writeFile(archivePath, bytes);
  execFileSync("unzip", ["-oq", archivePath, "-d", destination], { stdio: "inherit" });
  await stat(expectedPath);
  console.log(`Installed ${name}: ${(bytes.byteLength / 1024 / 1024).toFixed(1)} MiB`);
}

const release = "https://github.com/ch-bas/rocketbox-threejs/releases/download/v0.3.0";
await downloadAndExtract(
  "rocketbox-threejs-low.zip",
  `${release}/rocketbox-threejs-low.zip`,
  rocketboxDir,
  "Male_Adult_01.low.glb",
);
await downloadAndExtract(
  "rocketbox-threejs-animations.zip",
  `${release}/rocketbox-threejs-animations.zip`,
  animationDir,
  "rocketbox-anims-male.glb",
);
const avatarFiles = (await readdir(rocketboxDir)).filter((file) => file.endsWith(".low.glb"));
if (avatarFiles.length < 100) throw new Error(`Expected 115 Rocketbox avatars, found ${avatarFiles.length}`);
console.log(`Rocketbox ready: ${avatarFiles.length} rigged avatars`);
