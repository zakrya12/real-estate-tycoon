import * as THREE from "three";
import { Sky } from "three/examples/jsm/objects/Sky.js";
import { BLOCKS, HALF, LOTS, PITCH, ZONE_LEVEL, blockCenter, type Design, type LotDef } from "../game/data";
import { level, type GameState } from "../game/economy";
import { disposeGroup } from "./builder";
import { setAnimatedMotion, updateAnimatedAssets, upgradeGroupWithRocketbox } from "./assets";
import { buildingHeight, constructionSite, finishedBuilding, footprint } from "./buildings";
import { person, type Person } from "./characters";
import { aabb, buildCity, vacantLot, type AABB } from "./city";
import { setNightFactor } from "./materials";
import { buildInterior } from "./interior";
import { playEnter, playExit, playEngine } from "./audio";
import { bulldozer, car, excavator, mixerTruck, towerCrane, type Vehicle } from "./vehicles";

export type TimeMode = "auto" | "day" | "sunset" | "night";
export type Near = { type: "lot"; id: string } | { type: "car" } | null;

export interface WorldEvents {
  onNear: (n: Near) => void;
  onPick: (lotId: string) => void;
}

interface SiteActor {
  person: Person;
  cx: number;
  cz: number;
  rx: number;
  rz: number;
  t: number;
  speed: number;
}

interface LotVisual {
  key: string;
  group: THREE.Group;
  colliders: AABB[];
  machines: Vehicle[];
  workers: SiteActor[];
}

const HQ = { x: blockCenter(2), z: blockCenter(1) };
const YARD = { x: blockCenter(1), z: blockCenter(2) };

export class World {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(58, 1, 0.3, 7000);
  private cameraTarget = new THREE.Vector3();
  private sun = new THREE.DirectionalLight(0xffffff, 2.5);
  private hemi = new THREE.HemisphereLight(0xd9e2e8, 0x786b5c, 0.72);
  private sky = new Sky();
  private pmrem: THREE.PMREMGenerator;
  private envTarget: THREE.WebGLRenderTarget | null = null;
  private city = buildCity();
  private rain: THREE.LineSegments | null = null;
  private player = person({ shirt: 0x1f3a5f, pants: 0x20242c, outfit: "suit" });
  private playerCar = car(0x0f4c5c, "sport");
  private visuals = new Map<string, LotVisual>();
  private yardMachines: Vehicle[] = [];
  private yardKey = "";
  private traffic: { v: Vehicle; path: THREE.Vector2[]; seg: number; d: number; speed: number; cur: number }[] = [];
  private peds: { p: Person; cx: number; cz: number; s: number; dir: number; speed: number }[] = [];
  private keys = new Set<string>();
  private joy = { x: 0, y: 0 };
  private yaw = -0.45;
  private pitch = 0.2;
  private dist = 11;
  private heading = Math.PI;
  private walkPhase = 0;
  private carSpeed = 0;
  private clock = 0;
  private last = performance.now();
  private raf = 0;
  private envElevation = 999;
  private envScene = new THREE.Scene();
  private near: Near = null;
  private focus: { lot: LotDef; height: number; angle: number } | null = null;
  private preview: { lotId: string; group: THREE.Group } | null = null;
  private interior: { lotId: string; group: THREE.Group; exterior: THREE.Group; exit: THREE.Vector3; facing: number } | null = null;
  private state: GameState | null = null;
  private pointers = new Map<number, { x: number; y: number; sx: number; sy: number }>();
  private cleanup: (() => void)[] = [];
  private resizeObserver: ResizeObserver;

  driving = false;
  overview = false;
  timeMode: TimeMode = "day";
  weatherMode: "clear" | "rain" = "clear";

  constructor(private container: HTMLElement, private events: WorldEvents, low: boolean) {
    this.renderer = new THREE.WebGLRenderer({ antialias: !low, powerPreference: "high-performance" });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.setQuality(low);
    container.appendChild(this.renderer.domElement);
    this.renderer.domElement.style.touchAction = "none";
    this.pmrem = new THREE.PMREMGenerator(this.renderer);

    this.sky.scale.setScalar(2000);
    const u = this.sky.material.uniforms;
    u.turbidity.value = 5.5;
    u.rayleigh.value = 1.15;
    u.mieCoefficient.value = 0.004;
    u.mieDirectionalG.value = 0.85;
    this.scene.add(this.sky);
    this.scene.fog = new THREE.Fog(0xb7c5d2, 1400, 7000);

    // reflections come from the real sky plus a simple ground plane
    const envSky = new Sky();
    envSky.material = this.sky.material;
    envSky.scale.setScalar(2000);
    const floor = new THREE.Mesh(new THREE.CircleGeometry(900, 24), new THREE.MeshBasicMaterial({ color: 0x4a4238 }));
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -20;
    this.envScene.add(envSky, floor);

    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(low ? 1024 : 2048, low ? 1024 : 2048);
    this.sun.shadow.radius = low ? 2 : 4;
    const sc = this.sun.shadow.camera;
    sc.left = sc.bottom = -80;
    sc.right = sc.top = 80;
    sc.far = 420;
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.05;
    this.scene.add(this.sun, this.sun.target, this.hemi, this.city.root);
    const rainPositions = new Float32Array(900 * 6);
    for (let i = 0; i < 900; i++) {
      const x = (Math.random() - 0.5) * 100, z = (Math.random() - 0.5) * 100, y = Math.random() * 55;
      const k = i * 6;
      rainPositions.set([x, y, z, x - 0.08, y - 1.1, z - 0.08], k);
    }
    const rainGeometry = new THREE.BufferGeometry();
    rainGeometry.setAttribute("position", new THREE.BufferAttribute(rainPositions, 3));
    const rainMaterial = new THREE.LineBasicMaterial({ color: 0xb9d8ee, transparent: true, opacity: 0.42 });
    this.rain = new THREE.LineSegments(rainGeometry, rainMaterial);
    this.rain.visible = false;
    this.scene.add(this.rain);

    this.player.group.position.set(HQ.x - 7, 0, HQ.z + 24);
    this.heading = Math.PI - 0.45;
    this.player.group.rotation.y = this.heading;
    this.playerCar.group.position.set(HQ.x - 14, 0.04, HQ.z + 17);
    this.playerCar.group.rotation.y = Math.PI;
    this.scene.add(this.player.group, this.playerCar.group);
    void upgradeGroupWithRocketbox(this.player.group, "Business_Male_01", "player");
    this.spawnTraffic(low ? 6 : 12);
    this.spawnPeds(low ? 10 : 26);
    this.bindInput();
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(container);
    this.resize();
    this.updateTime();
    this.loop();
  }

  setWeather(mode: "clear" | "rain") {
    this.weatherMode = mode;
    if (this.rain) this.rain.visible = mode === "rain";
    const fog = this.scene.fog as THREE.Fog;
    fog.near = mode === "rain" ? 140 : 900;
    fog.far = mode === "rain" ? 760 : 4200;
  }

  private updateWeather(dt: number) {
    if (!this.rain || this.weatherMode !== "rain") return;
    const center = this.driving ? this.playerCar.group.position : this.player.group.position;
    this.rain.position.set(center.x, 0, center.z);
    const positions = this.rain.geometry.getAttribute("position") as THREE.BufferAttribute;
    for (let i = 0; i < positions.count; i += 2) {
      const y = positions.getY(i) - 34 * dt;
      if (y < 0) {
        const x = (Math.random() - 0.5) * 100, z = (Math.random() - 0.5) * 100, nextY = 35 + Math.random() * 25;
        positions.setXYZ(i, x, nextY, z);
        positions.setXYZ(i + 1, x - 0.08, nextY - 1.1, z - 0.08);
      } else {
        positions.setY(i, y);
        positions.setY(i + 1, y - 1.1);
      }
    }
    positions.needsUpdate = true;
  }

  setQuality(low: boolean) {
    this.renderer.setPixelRatio(low ? Math.min(1.35, window.devicePixelRatio) : Math.min(1.9, window.devicePixelRatio));
    // Keep contact shadows on mobile too; a lower-resolution shadow map is cheaper than a flat, floating-looking city.
    this.renderer.shadowMap.enabled = true;
    this.sun.shadow.mapSize.set(low ? 1024 : 2048, low ? 1024 : 2048);
    this.sun.shadow.radius = low ? 2.5 : 3.5;
    this.sun.shadow.needsUpdate = true;
    this.scene.traverse((o) => {
      if (o instanceof THREE.Mesh) (o.material as THREE.Material).needsUpdate = true;
    });
    this.resize();
  }

  private resize() {
    const w = this.container.clientWidth || 1, h = this.container.clientHeight || 1;
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.fov = w < h ? 65 : 56;
    this.camera.updateProjectionMatrix();
  }

  // ---------- population ----------
  private spawnTraffic(count: number) {
    const colors = [0xffffff, 0x151515, 0x9b1b22, 0x1b3a6b, 0xb9bec4, 0x6b5b45, 0x2f5d50];
    // rectangular loops along road centre lines: [i0, j0, i1, j1] in road indices
    const loops = [[0, 0, 4, 4], [1, 1, 3, 3], [0, 0, 2, 2], [2, 2, 4, 4], [0, 2, 2, 4], [2, 0, 4, 2]];
    for (let n = 0; n < count; n++) {
      const [i0, j0, i1, j1] = loops[n % loops.length];
      const off = n % 2 === 0 ? 3.3 : -3.3;
      const x0 = (i0 - 2) * PITCH - off, x1 = (i1 - 2) * PITCH + off;
      const z0 = (j0 - 2) * PITCH - off, z1 = (j1 - 2) * PITCH + off;
      let path = [new THREE.Vector2(x0, z1), new THREE.Vector2(x1, z1), new THREE.Vector2(x1, z0), new THREE.Vector2(x0, z0)];
      if (off < 0) path = path.reverse();
      const v = car(colors[n % colors.length], n % 3 === 0 ? "suv" : n % 5 === 0 ? "sport" : "sedan");
      this.scene.add(v.group);
      const seg = n % 4;
      this.traffic.push({ v, path, seg, d: (n * 37) % 60, speed: 9 + (n % 4), cur: 0 });
    }
  }

  private spawnPeds(count: number) {
    const avatars = [
      "Male_Adult_01", "Female_Adult_01", "Male_Adult_03", "Female_Adult_03",
      "Male_Adult_05", "Female_Adult_05", "Business_Male_01", "Business_Female_01",
      "Medical_Male_01", "Medical_Female_01", "Police_Male_01", "Police_Female_01",
      "Fire_Male_01", "Fire_Female_01", "Pilot_Male_01", "Pilot_Female_01",
      "Sports_Male_01", "Sports_Female_01", "Security_Male_01", "Delivery_Male_01",
      "Gardener_Male_01", "Chef_Male_01", "Male_Adult_08", "Female_Adult_08",
    ];
    const shirts = [0xe2ded4, 0x344b5b, 0x66514a, 0x59634f, 0xc5b9a4, 0x4b4d55, 0x8a6a4d];
    for (let n = 0; n < count; n++) {
      const thobe = n % 3 === 0;
      const p = person(
        thobe
          ? { shirt: 0xe9e5dc, pants: 0xe9e5dc, outfit: "thobe", hair: 0x292521 }
          : { shirt: shirts[n % shirts.length], pants: n % 2 ? 0x2b3140 : 0x6b5d4b, skin: [0xb98768, 0x8a624b, 0xd2a07f][n % 3] },
      );
      const i = (n * 7) % 4, j = (n * 5 + Math.floor(n / 4)) % 4;
      this.scene.add(p.group);
      void upgradeGroupWithRocketbox(p.group, avatars[n % avatars.length], "pedestrian");
      this.peds.push({ p, cx: blockCenter(i), cz: blockCenter(j), s: (n * 53) % 200, dir: n % 2 ? 1 : -1, speed: 1.2 + (n % 4) * 0.15 });
    }
  }

  // ---------- state sync ----------
  sync(state: GameState) {
    this.state = state;
    const lv = level(state.xp);
    for (const lot of LOTS) {
      const ls = state.lots[lot.id];
      const stage = ls?.status === "building" ? Math.floor(ls.progress * 24) : -1;
      const vacant = !ls ? (lv >= ZONE_LEVEL[lot.zone] ? "available" : "locked") : ls.status;
      // a sold property keeps its building, so the city records your history
      const key = `${vacant}|${stage}|${ls?.design ? JSON.stringify(ls.design) : ""}`;
      const old = this.visuals.get(lot.id);
      if (old?.key === key) continue;
      if (old) this.removeVisual(old);
      this.visuals.set(lot.id, this.makeVisual(lot, state, key));
    }
    const yardKey = JSON.stringify(state.equipment);
    if (yardKey !== this.yardKey) {
      this.yardKey = yardKey;
      this.yardMachines.forEach((m) => disposeGroup(m.group));
      this.yardMachines = [];
      const slots = [
        ["excavator", excavator, -16, 4],
        ["bulldozer", bulldozer, -5, 4],
        ["mixer", mixerTruck, 6, 4],
        ["crane", () => towerCrane(22, 15), 15, 17],
      ] as const;
      for (const [id, make, x, z] of slots) {
        if (!state.equipment[id]) continue;
        const m = make();
        m.group.position.set(YARD.x + x, 0.04, YARD.z + z);
        this.scene.add(m.group);
        this.yardMachines.push(m);
      }
    }
  }

  private removeVisual(v: LotVisual) {
    disposeGroup(v.group);
    v.machines.forEach((m) => disposeGroup(m.group));
    v.workers.forEach((w) => disposeGroup(w.person.group));
  }

  private makeVisual(lot: LotDef, state: GameState, key: string): LotVisual {
    const ls = state.lots[lot.id];
    const machines: Vehicle[] = [];
    const workers: SiteActor[] = [];
    const colliders: AABB[] = [];
    let group: THREE.Group;
    const fp = footprint(lot.zone);
    const rot = (x: number, z: number) => {
      const c = Math.cos(lot.facing), s = Math.sin(lot.facing);
      return { x: lot.x + x * c + z * s, z: lot.z - x * s + z * c };
    };
    if (!ls || ls.status === "owned" || !ls.design) {
      const st = ls ? "owned" : level(state.xp) >= ZONE_LEVEL[lot.zone] ? "available" : "locked";
      group = vacantLot(lot.w, lot.d, st);
    } else {
      const building = ls.status === "building";
      group = building
        ? constructionSite(lot.zone, lot.w, lot.d, ls.design, ls.progress)
        : finishedBuilding(lot.zone, lot.w, lot.d, ls.design);
      // Keep the detailed procedural facade and all purchased features (pool, garden, parking) visible.
      // City skyline buildings still use optimized GLB assets; player-owned properties retain their complete design.
      const c = rot(0, fp.z);
      colliders.push(aabb(c.x, c.z, fp.w + 0.4, fp.d + 0.4));
      if (building) {
        const put = (m: Vehicle, x: number, z: number, ry: number) => {
          const p = rot(x, z);
          m.group.position.set(p.x, 0.08, p.z);
          m.group.rotation.y = lot.facing + ry;
          this.scene.add(m.group);
          machines.push(m);
        };
        const front = fp.z + fp.d / 2 + 4;
        if (ls.progress < 0.3) put(excavator(), lot.zone === "villa" ? -4 : -6, front + 1, Math.PI);
        if (ls.progress < 0.16 && lot.zone !== "villa") put(bulldozer(), 6, front + 3, Math.PI / 2);
        if (ls.progress >= 0.16 && ls.progress < 0.75) put(mixerTruck(), lot.zone === "villa" ? 3 : 8, front + 2, -Math.PI / 2);
        if (lot.zone !== "villa" || state.equipment.crane > 0) {
          const h = lot.zone === "villa" ? 16 : buildingHeight(lot.zone, ls.design.floors) + 8;
          put(towerCrane(h, lot.zone === "villa" ? 10 : 18), lot.w / 2 - 2.8, fp.z, 0);
        }
        const n = Math.max(1, Math.min(lot.zone === "villa" ? 2 : 2, Math.round(state.workers / 3)));
        for (let k = 0; k < n; k++) {
          const p = person({ shirt: k % 2 ? 0x425665 : 0x555b5d, pants: 0x292d31, outfit: "worker", skin: [0xb98768, 0x8a624b][k % 2] });
          void upgradeGroupWithRocketbox(p.group, k % 2 ? "Construction_Female_01" : "Construction_Male_01", "worker");
          this.scene.add(p.group);
          workers.push({ person: p, cx: c.x, cz: c.z, rx: 0, rz: 0, t: (k / n) * Math.PI * 2, speed: 0.12 + (k % 3) * 0.03 });
          const a = workers[workers.length - 1];
          const swap = Math.abs(Math.sin(lot.facing)) > 0.5;
          a.rx = (swap ? fp.d : fp.w) / 2 + 1.8 + (k % 2) * 0.8;
          a.rz = (swap ? fp.w : fp.d) / 2 + 1.8 + (k % 2) * 0.8;
        }
      }
    }
    group.position.set(lot.x, 0.02, lot.z);
    group.rotation.y = lot.facing;
    group.userData.lotId = lot.id;
    this.scene.add(group);
    return { key, group, colliders, machines, workers };
  }

  // ---------- public controls ----------
  setPreview(lotId: string | null, design?: Design) {
    if (this.preview) {
      disposeGroup(this.preview.group);
      const v = this.visuals.get(this.preview.lotId);
      if (v) v.group.visible = true;
      this.preview = null;
    }
    if (!lotId || !design) return;
    const lot = LOTS.find((l) => l.id === lotId)!;
    const group = finishedBuilding(lot.zone, lot.w, lot.d, design);
    group.position.set(lot.x, 0.04, lot.z);
    group.rotation.y = lot.facing;
    this.scene.add(group);
    this.preview = { lotId, group };
    const v = this.visuals.get(lotId);
    if (v) v.group.visible = false;
    this.setFocus(lotId, buildingHeight(lot.zone, design.floors));
  }

  setFocus(lotId: string | null, height?: number) {
    if (!lotId) {
      this.focus = null;
      return;
    }
    if (height === undefined && this.preview?.lotId === lotId) return;
    const lot = LOTS.find((l) => l.id === lotId)!;
    const ls = this.state?.lots[lotId];
    const h = height ?? (ls?.design ? buildingHeight(lot.zone, ls.design.floors) : 6);
    const angle = this.focus?.lot.id === lotId ? this.focus.angle : lot.facing + 0.55;
    this.focus = { lot, height: h, angle };
  }

  get isInside() { return this.interior !== null; }

  enterBuilding(lotId: string) {
    if (this.interior || this.driving) return false;
    const lot = LOTS.find((item) => item.id === lotId);
    const ls = this.state?.lots[lotId];
    const exterior = this.visuals.get(lotId)?.group;
    if (!lot || !ls?.design || ls.status === "building" || !exterior) return false;
    const group = buildInterior(lot.zone, ls.design);
    group.position.set(lot.x, 0.04, lot.z);
    group.rotation.y = lot.facing;
    this.scene.add(group);
    exterior.visible = false;
    const fp = footprint(lot.zone);
    const exitZ = fp.z + fp.d / 2 + 2.2;
    const exit = new THREE.Vector3(lot.x + Math.sin(lot.facing) * exitZ, 0, lot.z + Math.cos(lot.facing) * exitZ);
    this.interior = { lotId, group, exterior, exit, facing: lot.facing };
    this.focus = null;
    this.overview = false;
    this.player.group.visible = true;
    const entryZ = (lot.zone === "hotel" ? 13 : lot.zone === "tower" ? 12 : 12) / 2 - 2.2;
    this.player.group.position.set(lot.x + Math.sin(lot.facing) * entryZ, 0, lot.z + Math.cos(lot.facing) * entryZ);
    this.heading = lot.facing + Math.PI;
    this.yaw = lot.facing;
    this.pitch = 0.08;
    this.dist = 6.5;
    this.near = null;
    this.events.onNear(null);
    playEnter();
    return true;
  }

  exitBuilding() {
    if (!this.interior) return false;
    const inside = this.interior;
    inside.exterior.visible = true;
    this.scene.remove(inside.group);
    disposeGroup(inside.group);
    this.interior = null;
    this.player.group.position.copy(inside.exit);
    this.heading = inside.facing + Math.PI;
    this.yaw = inside.facing;
    this.pitch = 0.2;
    this.dist = 9;
    this.updateNear();
    playExit();
    return true;
  }

  travelTo(lotId: string) {
    const lot = LOTS.find((l) => l.id === lotId)!;
    const off = lot.d / 2 + 3;
    const x = lot.x + Math.sin(lot.facing) * off, z = lot.z + Math.cos(lot.facing) * off;
    if (this.driving) this.toggleCar(true);
    this.player.group.position.set(x, 0, z);
    this.heading = lot.facing + Math.PI;
    this.yaw = lot.facing;
    this.overview = false;
  }

  toggleCar(force = false) {
    const c = this.playerCar.group;
    const p = this.player.group;
    if (this.driving) {
      this.driving = false;
      this.carSpeed = 0;
      const side = new THREE.Vector3(2, 0, 0).applyAxisAngle(THREE.Object3D.DEFAULT_UP, c.rotation.y);
      p.position.set(c.position.x + side.x, 0, c.position.z + side.z);
      this.collide(p.position, 0.45);
      p.visible = true;
      this.dist = 9;
      playEngine();
    } else if (force || p.position.distanceTo(c.position) < 5) {
      this.driving = true;
      p.visible = false;
      this.yaw = c.rotation.y + Math.PI;
      this.dist = 12;
      playEngine();
    }
  }

  summonCar() {
    const p = this.player.group.position;
    // park on the nearest road
    const roadX = Math.round(p.x / PITCH) * PITCH, roadZ = Math.round(p.z / PITCH) * PITCH;
    if (Math.abs(p.x - roadX) < Math.abs(p.z - roadZ)) {
      this.playerCar.group.position.set(roadX + 3, 0.02, p.z);
      this.playerCar.group.rotation.y = 0;
    } else {
      this.playerCar.group.position.set(p.x, 0.02, roadZ + 3);
      this.playerCar.group.rotation.y = Math.PI / 2;
    }
    this.toggleCar(true);
  }

  setJoystick(x: number, y: number) {
    this.joy = { x, y };
  }

  getMapInfo() {
    const p = this.driving ? this.playerCar.group.position : this.player.group.position;
    return { x: p.x, z: p.z, heading: this.driving ? this.playerCar.group.rotation.y : this.heading, speed: Math.abs(this.carSpeed) * 3.6 };
  }

  // ---------- input ----------
  private bindInput() {
    const on = <K extends keyof WindowEventMap>(t: Window | HTMLElement, type: K, fn: (e: WindowEventMap[K]) => void, opt?: AddEventListenerOptions) => {
      t.addEventListener(type, fn as EventListener, opt);
      this.cleanup.push(() => t.removeEventListener(type, fn as EventListener, opt));
    };
    const el = this.renderer.domElement;
    on(window, "keydown", (e) => {
      if (e.target instanceof HTMLInputElement) return;
      this.keys.add(e.code);
      if (e.code === "KeyF" && !e.repeat) this.toggleCar();
      if (e.code === "KeyM" && !e.repeat) this.overview = !this.overview;
      if (e.code.startsWith("Arrow") || e.code === "Space") e.preventDefault();
    });
    on(window, "keyup", (e) => void this.keys.delete(e.code));
    on(window, "blur", () => this.keys.clear());
    on(el, "pointerdown", (e) => {
      el.setPointerCapture(e.pointerId);
      this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY });
    });
    on(el, "pointermove", (e) => {
      const p = this.pointers.get(e.pointerId);
      if (!p) return;
      const dx = e.clientX - p.x, dy = e.clientY - p.y;
      if (this.pointers.size === 2) {
        const other = [...this.pointers.entries()].find(([id]) => id !== e.pointerId)![1];
        const before = Math.hypot(p.x - other.x, p.y - other.y);
        const after = Math.hypot(e.clientX - other.x, e.clientY - other.y);
        this.dist = THREE.MathUtils.clamp(this.dist * (before / Math.max(1, after)), 4, 40);
      } else if (this.focus) this.focus.angle -= dx * 0.008;
      else {
        this.yaw -= dx * 0.006;
        this.pitch = THREE.MathUtils.clamp(this.pitch + dy * 0.004, -0.08, 1.35);
      }
      p.x = e.clientX;
      p.y = e.clientY;
    });
    const up = (e: PointerEvent) => {
      const p = this.pointers.get(e.pointerId);
      this.pointers.delete(e.pointerId);
      if (p && e.type === "pointerup" && Math.hypot(e.clientX - p.sx, e.clientY - p.sy) < 6) this.pick(e.clientX, e.clientY);
    };
    on(el, "pointerup", up);
    on(el, "pointercancel", up);
    on(el, "wheel", (e) => {
      e.preventDefault();
      this.dist = THREE.MathUtils.clamp(this.dist * (1 + e.deltaY * 0.001), 4, 40);
    }, { passive: false });
  }

  private pick(cx: number, cy: number) {
    const rect = this.renderer.domElement.getBoundingClientRect();
    const ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2(((cx - rect.left) / rect.width) * 2 - 1, -((cy - rect.top) / rect.height) * 2 + 1), this.camera);
    const hits = ray.intersectObjects([...this.visuals.values()].map((v) => v.group), true);
    if (!hits.length) return;
    let o: THREE.Object3D | null = hits[0].object;
    while (o && !o.userData.lotId) o = o.parent;
    if (o) this.events.onPick(o.userData.lotId);
  }

  // ---------- simulation ----------
  private collide(pos: THREE.Vector3, r: number) {
    let hit = false;
    const test = (b: AABB) => {
      if (pos.x <= b.x0 - r || pos.x >= b.x1 + r || pos.z <= b.z0 - r || pos.z >= b.z1 + r) return;
      const pen = [pos.x - (b.x0 - r), b.x1 + r - pos.x, pos.z - (b.z0 - r), b.z1 + r - pos.z];
      const m = Math.min(...pen);
      if (m === pen[0]) pos.x = b.x0 - r;
      else if (m === pen[1]) pos.x = b.x1 + r;
      else if (m === pen[2]) pos.z = b.z0 - r;
      else pos.z = b.z1 + r;
      hit = true;
    };
    if (!this.interior) this.city.colliders.forEach(test);
    this.visuals.forEach((v, id) => { if (id !== this.interior?.lotId) v.colliders.forEach(test); });
    // Give the player a little breathing room at the city perimeter instead of an abrupt invisible wall.\n    const lim = HALF + 30;
    pos.x = THREE.MathUtils.clamp(pos.x, -lim, lim);
    pos.z = THREE.MathUtils.clamp(pos.z, -lim, lim);
    return hit;
  }

  private movePlayer(dt: number) {
    const k = (a: string, b: string) => (this.keys.has(a) || this.keys.has(b) ? 1 : 0);
    let fwd = k("KeyW", "ArrowUp") - k("KeyS", "ArrowDown") - this.joy.y;
    let side = k("KeyD", "ArrowRight") - k("KeyA", "ArrowLeft") + this.joy.x;
    if (this.focus) fwd = side = 0;

    if (this.driving) {
      const c = this.playerCar.group;
      const throttle = THREE.MathUtils.clamp(fwd, -1, 1);
      if (throttle > 0) this.carSpeed += (this.carSpeed < 0 ? 24 : 11) * throttle * dt;
      else if (throttle < 0) this.carSpeed += (this.carSpeed > 0 ? 24 : 7) * throttle * dt;
      else this.carSpeed -= Math.sign(this.carSpeed) * Math.min(Math.abs(this.carSpeed), 5 * dt);
      if (this.keys.has("Space")) this.carSpeed -= Math.sign(this.carSpeed) * Math.min(Math.abs(this.carSpeed), 30 * dt);
      this.carSpeed = THREE.MathUtils.clamp(this.carSpeed, -8, 28);
      const turn = THREE.MathUtils.clamp(side, -1, 1) * Math.min(1, Math.abs(this.carSpeed) / 7) * Math.sign(this.carSpeed) * 1.8 * dt;
      c.rotation.y -= turn;
      this.yaw -= turn;
      c.position.x += Math.sin(c.rotation.y) * this.carSpeed * dt;
      c.position.z += Math.cos(c.rotation.y) * this.carSpeed * dt;
      if (this.collide(c.position, 1.6)) this.carSpeed *= 0.4;
      this.playerCar.wheels.forEach((w) => (w.rotation.x += (this.carSpeed * dt) / 0.43));
      // camera drifts back behind the car
      if (!this.pointers.size && Math.abs(this.carSpeed) > 2) {
        const want = c.rotation.y + Math.PI;
        this.yaw += Math.atan2(Math.sin(want - this.yaw), Math.cos(want - this.yaw)) * Math.min(1, dt * 2);
      }
      this.player.group.position.copy(c.position);
    } else {
      const len = Math.hypot(fwd, side);
      let moving = 0;
      if (len > 0.08) {
        const run = this.keys.has("ShiftLeft") || this.keys.has("ShiftRight") || Math.hypot(this.joy.x, this.joy.y) > 0.92;
        const speed = (run ? 11 : 4.5) * Math.min(1, len);
        const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw);
        const dx = (fx * fwd - fz * side) / len, dz = (fz * fwd + fx * side) / len;
        const p = this.player.group.position;
        const px = p.x, pz = p.z;
        p.x += dx * speed * dt;
        p.z += dz * speed * dt;
        this.collide(p, 0.45);
        const target = Math.atan2(dx, dz);
        this.heading += Math.atan2(Math.sin(target - this.heading), Math.cos(target - this.heading)) * Math.min(1, dt * 12);
        this.walkPhase += Math.hypot(p.x - px, p.z - pz) * (run ? 1.6 : 2.6);
        moving = run ? 1.2 : 0.85;
      }
      this.player.animate(this.walkPhase, moving);
      setAnimatedMotion(this.player.group, moving <= 0.05 ? "idle" : moving > 1 ? "run" : "walk");
      this.player.group.rotation.y = this.heading;
    }
  }

  private moveOthers(dt: number) {
    const me = this.driving ? this.playerCar.group.position : this.player.group.position;
    for (const t of this.traffic) {
      const a = t.path[t.seg], b = t.path[(t.seg + 1) % t.path.length];
      const len = a.distanceTo(b);
      const dx = (b.x - a.x) / len, dz = (b.y - a.y) / len;
      const x = a.x + dx * t.d, z = a.y + dz * t.d;
      // brake for anything just ahead
      const ahead = (ox: number, oz: number) => {
        const f = (ox - x) * dx + (oz - z) * dz;
        const s = Math.abs((ox - x) * dz - (oz - z) * dx);
        return f > 0.5 && f < 9 && s < 2;
      };
      const blocked = ahead(me.x, me.z) || this.traffic.some((o) => o !== t && ahead(o.v.group.position.x, o.v.group.position.z));
      const target = blocked ? 0 : len - t.d < 9 ? t.speed * 0.55 : t.speed;
      t.cur += THREE.MathUtils.clamp(target - t.cur, -22 * dt, 6 * dt);
      t.d += t.cur * dt;
      if (t.d >= len) {
        t.d -= len;
        t.seg = (t.seg + 1) % t.path.length;
      }
      t.v.group.position.set(x, 0.02, z);
      const want = Math.atan2(dx, dz);
      const cur = t.v.group.rotation.y;
      t.v.group.rotation.y = cur + Math.atan2(Math.sin(want - cur), Math.cos(want - cur)) * Math.min(1, dt * 9);
      t.v.wheels.forEach((w) => (w.rotation.x += (t.cur * dt) / 0.43));
    }
    const side = 25.6;
    for (const p of this.peds) {
      p.s = (p.s + p.speed * dt * p.dir + side * 8) % (side * 8);
      const k = Math.floor(p.s / (side * 2)), f = (p.s % (side * 2)) - side;
      const [x, z, hx, hz] = [[f, side, 1, 0], [side, -f, 0, -1], [-f, -side, -1, 0], [-side, f, 0, 1]][k];
      p.p.group.position.x = p.cx + x;
      p.p.group.position.z = p.cz + z;
      p.p.group.rotation.y = Math.atan2(hx * p.dir, hz * p.dir);
      const visible = Math.abs(p.p.group.position.x - me.x) < 130 && Math.abs(p.p.group.position.z - me.z) < 130;
      p.p.group.visible = visible;
      if (visible) {
        p.p.animate(p.s * 2.6, 0.75);
        setAnimatedMotion(p.p.group, "walk");
      }
    }
    this.visuals.forEach((v) => {
      v.machines.forEach((m) => m.update?.(this.clock));
      for (const w of v.workers) {
        // Alternate between purposeful walking and short work pauses.
        const working = Math.sin(w.t * 1.8 + w.rx * 0.07) > 0.62;
        w.t += w.speed * dt * (working ? 0.12 : 1);
        // Walk a rounded-rectangle patrol around the structure.
        const c = Math.cos(w.t), s = Math.sin(w.t);
        const scale = 1 / Math.max(Math.abs(c), Math.abs(s));
        const x = w.cx + c * scale * w.rx, z = w.cz + s * scale * w.rz;
        const g = w.person.group;
        if (!working) g.rotation.y = Math.atan2(x - g.position.x, z - g.position.z);
        g.position.x = x;
        g.position.z = z;
        w.person.animate(this.clock * (working ? 7 : 4), working ? 0.3 : 0.6);
        setAnimatedMotion(g, working ? "work" : "walk");
      }
    });
  }

  private updateNear() {
    let near: Near = null;
    if (this.interior) {
      if (this.near !== null) { this.near = null; this.events.onNear(null); }
      return;
    }
    if (!this.driving) {
      const p = this.player.group.position;
      if (p.distanceTo(this.playerCar.group.position) < 4) near = { type: "car" };
    }
    if (!near) {
      const p = this.player.group.position;
      const lot = LOTS.find((l) => Math.abs(p.x - l.x) < l.w / 2 + 2 && Math.abs(p.z - l.z) < l.d / 2 + 2);
      if (lot) near = { type: "lot", id: lot.id };
    }
    if (JSON.stringify(near) !== JSON.stringify(this.near)) {
      this.near = near;
      this.events.onNear(near);
    }
  }

  private updateTime() {
    let hour: number;
    if (this.timeMode === "day") hour = 10.5;
    else if (this.timeMode === "sunset") hour = 17.6;
    else if (this.timeMode === "night") hour = 21;
    else hour = (8 + this.clock / 15) % 24; // full day in 6 minutes
    const a = ((hour - 6) / 12) * Math.PI;
    const elevation = Math.sin(a) * 62; // degrees
    const dir = new THREE.Vector3().setFromSphericalCoords(1, THREE.MathUtils.degToRad(90 - elevation), THREE.MathUtils.degToRad(115 - ((hour - 6) / 12) * 180));
    const day = THREE.MathUtils.clamp((elevation + 4) / 20, 0, 1);
    const warm = 1 - THREE.MathUtils.clamp(elevation / 35, 0, 1);
    this.sky.material.uniforms.sunPosition.value.copy(dir);
    const center = this.driving ? this.playerCar.group.position : this.player.group.position;
    const look = this.focus ? new THREE.Vector3(this.focus.lot.x, 0, this.focus.lot.z) : center;
    const lightDir = day > 0.02 ? dir : new THREE.Vector3(0.3, 0.8, 0.4).normalize();
    this.sun.position.copy(look).addScaledVector(lightDir, 180);
    this.sun.target.position.copy(look);
    this.sun.color.set(0xfff6eb).lerp(new THREE.Color(0xe9ad82), warm * day);
    this.sun.intensity = day * 2.8;
    if (day <= 0.02) {
      this.sun.color.set(0x7f9bd6);
      this.sun.intensity = 1.1;
    }
    this.hemi.intensity = 0.78 + day * 0.2;
    this.hemi.color.set(0x8792a0).lerp(new THREE.Color(0xd9e2e8), day);
    this.scene.environmentIntensity = 0.5 + day * 0.24;
    this.renderer.toneMappingExposure = 1.02 + day * 0.06;
    const fog = (this.scene.fog as THREE.Fog).color;
    fog.set(0x101a2e).lerp(new THREE.Color(0xb7c5d2), day).lerp(new THREE.Color(0xc58b70), warm * day * 0.55);
    this.sky.visible = day > 0.02;
    this.scene.background = this.sky.visible ? null : new THREE.Color(0x0b1326);
    setNightFactor(1 - THREE.MathUtils.clamp((elevation - 2) / 14, 0, 1));
    if (Math.abs(elevation - this.envElevation) > 6) {
      this.envElevation = elevation;
      this.envTarget?.dispose();
      this.envTarget = this.pmrem.fromScene(this.envScene, 0.02, 1, 3000);
      this.scene.environment = this.envTarget.texture;
    }
  }

  private updateCamera(dt: number) {
    const target = new THREE.Vector3();
    const pos = new THREE.Vector3();
    if (this.focus) {
      const { lot, height } = this.focus;
      const wide = lot.zone === "hotel" ? 1.35 : 1;
      const portrait = this.camera.aspect < 1 ? 1.5 : 1;
      const d = Math.max(28, height * 1.35 + 12) * wide * portrait;
      target.set(lot.x, height * 0.42, lot.z);
      pos.set(lot.x + Math.sin(this.focus.angle) * d, height * 0.55 + 14, lot.z + Math.cos(this.focus.angle) * d);
      // keep the building clear of the side panel
      const right = new THREE.Vector3(Math.cos(this.focus.angle), 0, -Math.sin(this.focus.angle));
      if (this.camera.aspect > 1) {
        // the side panel is on the right: aim right of the building so it sits left of centre
        const shift = right.multiplyScalar(d * 0.2);
        target.add(shift);
        pos.add(shift);
      } else target.y -= d * 0.28; // bottom sheet on phones
    } else if (this.overview) {
      target.set(0, 0, 0);
      const h = this.camera.aspect < 1 ? 620 : 330;
      pos.set(0, h, h * 0.55);
    } else {
      const c = this.driving ? this.playerCar.group.position : this.player.group.position;
      target.set(c.x, c.y + 1.7, c.z);
      const d = this.dist;
      pos.set(
        c.x + Math.sin(this.yaw) * Math.cos(this.pitch) * d,
        Math.max(0.6, c.y + 1.7 + Math.sin(this.pitch) * d),
        c.z + Math.cos(this.yaw) * Math.cos(this.pitch) * d,
      );
      // pull the camera in front of walls
      const walls = this.interior ? [] : [...this.city.colliders, ...[...this.visuals.values()].flatMap((v) => v.colliders)];
      for (let t = 0.2; t <= 1; t += 0.05) {
        const x = target.x + (pos.x - target.x) * t, z = target.z + (pos.z - target.z) * t, y = target.y + (pos.y - target.y) * t;
        const blocked = y < 9 && walls
          .some((b) => x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1);
        if (blocked) {
          pos.lerpVectors(target, pos, Math.max(0.15, t - 0.08));
          break;
        }
      }
    }
    const k = this.focus || this.overview ? Math.min(1, dt * 3.2) : Math.min(1, dt * 8);
    if (this.clock < 0.3) {
      this.camera.position.copy(pos);
      this.cameraTarget.copy(target);
    } else {
      this.camera.position.lerp(pos, k);
      this.cameraTarget.lerp(target, k);
    }
    this.camera.lookAt(this.cameraTarget);
    const fog = this.scene.fog as THREE.Fog;
    // Keep distant architecture crisp; only rain adds a modest atmospheric veil.
    fog.near = this.weatherMode === "rain" ? (this.overview ? 900 : 320) : (this.overview ? 2200 : 1200);
    fog.far = this.weatherMode === "rain" ? (this.overview ? 4200 : 1800) : (this.overview ? 9000 : 6200);
  }

  private loop = () => {
    this.raf = requestAnimationFrame(this.loop);
    const now = performance.now();
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    this.step(dt);
    this.renderer.render(this.scene, this.camera);
  };

  step(dt: number) {
    this.clock += dt;
    this.movePlayer(dt);
    this.moveOthers(dt);
    updateAnimatedAssets(dt);
    this.updateCamera(dt);
    this.updateTime();
    this.updateWeather(dt);
    this.updateNear();
  }

  /** used by automated tests */
  debugInfo() {
    let meshes = 0;
    this.scene.traverse((o) => void (o instanceof THREE.Mesh && meshes++));
    return { meshes, blocks: BLOCKS.length, triangles: this.renderer.info.render.triangles, calls: this.renderer.info.render.calls, weather: this.weatherMode };
  }

  dispose() {
    cancelAnimationFrame(this.raf);
    this.cleanup.forEach((f) => f());
    this.resizeObserver.disconnect();
    this.scene.traverse((o) => {
      if (o instanceof THREE.Mesh) o.geometry.dispose();
    });
    this.envTarget?.dispose();
    this.pmrem.dispose();
    this.rain?.geometry.dispose();
    (this.rain?.material as THREE.Material | undefined)?.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
