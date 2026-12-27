export type Zone = "villa" | "tower" | "hotel";
export type Style = "modern" | "classic" | "mediterranean";
export type Quality = "standard" | "luxury" | "elite";
export type FeatureId = "pool" | "garden" | "parking" | "solar" | "smart" | "gym" | "cinema" | "spa" | "restaurant" | "rooftop" | "security" | "evcharger" | "elevator";

export interface Design {
  style: Style;
  color: number;
  floors: number;
  quality: Quality;
  features: FeatureId[];
}

export const ZONE_NAMES: Record<Zone, string> = { villa: "فيلا", tower: "برج", hotel: "فندق" };
export const ZONE_LEVEL: Record<Zone, number> = { villa: 1, tower: 2, hotel: 3 };

export const STYLES: Record<Style, string> = { modern: "عصري", classic: "نجدي تراثي", mediterranean: "متوسطي" };
export const COLORS = [0xf2efe8, 0xd9c4a0, 0xb98d66, 0x9aa7b2, 0x6f7f8f, 0x3f4650, 0xe8d8c8, 0x8fa58c];
export const QUALITIES: Record<Quality, { name: string; cost: number; value: number; time: number }> = {
  standard: { name: "قياسي", cost: 1, value: 1, time: 1 },
  luxury: { name: "فاخر", cost: 1.35, value: 1.48, time: 1.15 },
  elite: { name: "نخبة", cost: 1.8, value: 2.08, time: 1.35 },
};
export const FEATURES: Record<FeatureId, { name: string; icon: string; cost: number; value: number }> = {
  pool: { name: "مسبح", icon: "🏊", cost: 0.07, value: 0.11 },
  garden: { name: "حديقة", icon: "🌴", cost: 0.04, value: 0.065 },
  parking: { name: "مواقف مظللة", icon: "🅿️", cost: 0.04, value: 0.055 },
  solar: { name: "طاقة شمسية", icon: "☀️", cost: 0.05, value: 0.065 },
  smart: { name: "منزل ذكي", icon: "📱", cost: 0.06, value: 0.09 },
  gym: { name: "نادي رياضي", icon: "🏋️", cost: 0.085, value: 0.12 },
  cinema: { name: "سينما منزلية", icon: "🎬", cost: 0.075, value: 0.105 },
  spa: { name: "سبا وساونا", icon: "🧖", cost: 0.09, value: 0.13 },
  restaurant: { name: "مطعم فاخر", icon: "🍽️", cost: 0.11, value: 0.16 },
  rooftop: { name: "سطح ترفيهي", icon: "🌇", cost: 0.08, value: 0.115 },
  security: { name: "أمن ومراقبة", icon: "🛡️", cost: 0.045, value: 0.075 },
  evcharger: { name: "شواحن سيارات كهربائية", icon: "🔌", cost: 0.055, value: 0.08 },
  elevator: { name: "مصاعد ذكية", icon: "🛗", cost: 0.12, value: 0.17 },
};

export const FLOOR_RANGE: Record<Zone, [number, number, number]> = {
  // min, max, default
  villa: [1, 3, 2],
  tower: [8, 30, 16],
  hotel: [5, 16, 9],
};

/** Base construction cost per floor, fixed cost, and build days */
export const BUILD_BASE: Record<Zone, { fixed: number; perFloor: number; days: number; daysPerFloor: number; margin: number }> = {
  villa: { fixed: 450_000, perFloor: 320_000, days: 12, daysPerFloor: 4, margin: 1.52 },
  tower: { fixed: 1_200_000, perFloor: 250_000, days: 22, daysPerFloor: 1.6, margin: 1.55 },
  hotel: { fixed: 1_800_000, perFloor: 480_000, days: 26, daysPerFloor: 2.4, margin: 1.55 },
};

export interface LotDef {
  id: string;
  zone: Zone;
  name: string;
  x: number;
  z: number;
  w: number;
  d: number;
  price: number;
  /** direction the front of the building faces (rotation around Y) */
  facing: number;
}

export const BLOCK = 56;
export const ROAD = 14;
export const PITCH = BLOCK + ROAD;
export const HALF = PITCH * 2 + ROAD / 2;
export const blockCenter = (i: number) => (i - 1.5) * PITCH;

export type BlockKind = "villa" | "tower" | "hotel" | "city" | "park" | "hq" | "yard" | "plaza";
// rows: j=0 (north) .. j=3 (south)
export const BLOCKS: BlockKind[][] = [
  ["tower", "tower", "city", "city"],
  ["city", "park", "hq", "hotel"],
  ["city", "yard", "plaza", "hotel"],
  ["villa", "villa", "villa", "city"],
];

function makeLots(): LotDef[] {
  const lots: LotDef[] = [];
  const counters: Record<Zone, number> = { villa: 0, tower: 0, hotel: 0 };
  const prices: Record<Zone, number[]> = {
    villa: [620_000, 650_000, 780_000, 700_000, 820_000, 760_000, 900_000, 950_000, 880_000, 1_050_000, 990_000, 1_200_000],
    tower: [1_800_000, 2_200_000, 2_700_000, 3_200_000],
    hotel: [2_400_000, 2_900_000, 3_400_000, 4_000_000],
  };
  const add = (zone: Zone, x: number, z: number, w: number, d: number, facing: number) => {
    const n = counters[zone]++;
    const prefix = zone === "villa" ? "أرض سكنية" : zone === "tower" ? "أرض تجارية" : "أرض فندقية";
    lots.push({ id: `${zone}-${n}`, zone, name: `${prefix} ${n + 1}`, x, z, w, d, facing, price: prices[zone][n] });
  };
  BLOCKS.forEach((row, j) =>
    row.forEach((kind, i) => {
      const cx = blockCenter(i);
      const cz = blockCenter(j);
      if (kind === "villa") {
        for (const [ox, oz] of [[-13, -13], [13, -13], [-13, 13], [13, 13]]) {
          add("villa", cx + ox, cz + oz, 24, 24, oz < 0 ? Math.PI : 0);
        }
      } else if (kind === "tower") {
        add("tower", cx - 13, cz, 24, 50, 0);
        add("tower", cx + 13, cz, 24, 50, 0);
      } else if (kind === "hotel") {
        add("hotel", cx, cz - 13, 50, 24, Math.PI);
        add("hotel", cx, cz + 13, 50, 24, 0);
      }
    }),
  );
  return lots;
}
export const LOTS = makeLots();
export const lotById = (id: string) => LOTS.find((l) => l.id === id)!;

export type EquipmentId = "excavator" | "mixer" | "crane" | "bulldozer";
export const EQUIPMENT: Record<EquipmentId, { name: string; icon: string; price: number; upkeep: number; speed: number; desc: string }> = {
  excavator: { name: "حفارة", icon: "🚜", price: 650_000, upkeep: 900, speed: 0.2, desc: "تسرّع الحفر والأساسات" },
  mixer: { name: "خلاطة خرسانة", icon: "🚛", price: 480_000, upkeep: 700, speed: 0.15, desc: "خرسانة أسرع للهيكل" },
  bulldozer: { name: "جرافة", icon: "🏗️", price: 560_000, upkeep: 800, speed: 0.12, desc: "تجهيز الموقع وتسويته" },
  crane: { name: "رافعة برجية", icon: "🏗", price: 1_400_000, upkeep: 1800, speed: 0.3, desc: "أساسية للأبراج والفنادق" },
};

export const WORKER_HIRE = 8_000;
export const WORKER_WAGE = 450;
export const MAX_WORKERS = 60;

export type UpgradeId = "architects" | "marketing" | "management" | "procurement";
export const UPGRADES: Record<UpgradeId, { name: string; desc: string; costs: number[] }> = {
  architects: { name: "مكتب هندسي", desc: "+4% قيمة المباني لكل مستوى", costs: [400_000, 1_200_000, 3_000_000] },
  marketing: { name: "قسم التسويق", desc: "بيع وتأجير أسرع", costs: [300_000, 900_000, 2_200_000] },
  management: { name: "إدارة العقارات", desc: "+6% دخل الإيجار لكل مستوى", costs: [350_000, 1_000_000, 2_500_000] },
  procurement: { name: "المشتريات", desc: "-4% تكلفة البناء لكل مستوى", costs: [500_000, 1_400_000, 3_200_000] },
};

export const LEVELS = [0, 100, 320, 700, 1300, 2200, 3500, 5200];
export const START_CASH = 3_500_000;
