// Browser smoke test: npm run build && node tests/e2e.mjs
import { chromium } from "playwright";
import path from "node:path";

const url = process.env.BASE_URL || ("file://" + path.resolve("dist/index.html"));
const shots = process.env.SHOTS || "/tmp/shots";
const browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const errors = [];

async function open(viewport, extra = {}) {
  const page = await browser.newPage({ viewport, ...extra });
  page.setDefaultTimeout(90_000);
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  await page.goto(url);
  await page.getByRole("button", { name: /لعبة جديدة/ }).click();
  return page;
}
const shot = async (page, name, wait = 2500) => {
  await page.waitForTimeout(wait);
  await page.screenshot({ path: `${shots}/${name}.png` });
  console.log("shot", name);
};
const check = (cond, msg) => {
  if (!cond) errors.push("CHECK FAILED: " + msg);
  console.log(cond ? "ok  " : "FAIL", msg);
};

const page = await open({ width: 1280, height: 720 });
await shot(page, "01-start", 4000);

// Company expansion, auction and specialist departments are accessible.
await page.getByRole("button", { name: "الشركة" }).first().click();
await page.getByRole("button", { name: "التوسع" }).last().click();
check(await page.getByText("شبكة الفروع").isVisible(), "international branch management panel opens");
await page.getByRole("button", { name: "المزاد" }).last().click();
check(await page.getByText("مزاد الأراضي الأسبوعي").isVisible(), "land auction panel opens");
await page.getByTitle("إغلاق").click();

// walking moves the character
const pos = () => page.evaluate(() => window.__ret.getMapInfo());
const a = await pos();
await page.keyboard.down("KeyW");
await page.waitForFunction((p) => Math.hypot(window.__ret.getMapInfo().x - p.x, window.__ret.getMapInfo().z - p.z) > 1.2, a, { timeout: 60_000 }).catch(() => {});
await page.keyboard.up("KeyW");
const b = await pos();
check(Math.hypot(a.x - b.x, a.z - b.z) > 1, "player walks with W");

// driving
await page.evaluate(() => window.__ret.summonCar());
await page.keyboard.down("KeyW");
await page.waitForTimeout(3000);
await shot(page, "02-drive", 100);
await page.keyboard.up("KeyW");
const c = await pos();
check(Math.hypot(c.x - b.x, c.z - b.z) > 3, "car drives");
await page.keyboard.press("KeyF");

// buy, design, build through the UI (re-opening an owned lot must keep the live preview)
await page.getByRole("button", { name: /العقارات/ }).first().click();
await page.getByRole("button", { name: /أرض سكنية 9/ }).click();
await page.getByRole("button", { name: "شراء الأرض" }).click();
await page.getByTitle("إغلاق").click();
await page.getByRole("button", { name: /العقارات/ }).first().click();
await page.getByRole("button", { name: /أرض سكنية 9/ }).click();
const previewed = await page.waitForFunction(() => window.__ret.preview?.lotId === "villa-8", null, { timeout: 20_000 }).then(() => true, () => false);
if (!previewed) console.log(await page.evaluate(() => ({ preview: window.__ret.preview?.lotId, text: document.body.innerText.slice(0, 600) })));
check(previewed, "preview shown when re-opening owned lot");
await page.getByRole("button", { name: /مسبح/ }).click();
await page.getByRole("button", { name: /حديقة/ }).click();
await page.getByRole("button", { name: /مواقف/ }).click();
for (const amenity of ["نادي رياضي", "سينما منزلية", "سبا وساونا", "مطعم فاخر", "سطح ترفيهي", "أمن ومراقبة", "شواحن سيارات كهربائية", "مصاعد ذكية"]) {
  await page.getByRole("button", { name: new RegExp(amenity) }).click();
}
await shot(page, "03-design-villa");
await page.getByRole("button", { name: "متوسطي" }).click();
check((await page.getByRole("button", { name: "متوسطي" }).getAttribute("aria-pressed")) === "true", "selected style is highlighted");
await shot(page, "04-design-villa-med", 1500);
await page.getByRole("button", { name: /ابدأ البناء/ }).click();
await shot(page, "05-construction", 6000);
check(await page.getByText("نسبة الإنجاز").isVisible(), "construction started");
await page.getByTitle("سرعة ×3").click();
await page.getByText("القيمة السوقية").waitFor({ timeout: 90_000 });
await shot(page, "06-finished", 1500);
await page.getByRole("button", { name: "السوق", exact: true }).click();
await page.waitForTimeout(6000);
check(await page.getByText("الدخل اليومي").isVisible(), "property rented");
const entered = await page.evaluate(() => window.__ret.enterBuilding("villa-8"));
check(entered && await page.evaluate(() => window.__ret.isInside), "player enters furnished building interior");
await shot(page, "06b-building-interior", 1200);
await page.evaluate(() => window.__ret.exitBuilding());
check(!(await page.evaluate(() => window.__ret.isInside)), "player exits building interior");

// save survives reload
await page.getByTitle("إيقاف").click();
await page.getByTitle("الإعدادات").click();
await page.getByRole("button", { name: /أمطار/ }).click();
check(await page.evaluate(() => window.__ret.debugInfo().weather === "rain"), "dynamic rain weather toggles on");
await page.getByRole("button", { name: /صحو/ }).click();
check(await page.evaluate(() => window.__ret.debugInfo().weather === "clear"), "clear weather toggles off");
await page.getByRole("button", { name: /حفظ الآن/ }).click();
await page.reload();
await page.getByRole("button", { name: /متابعة/ }).click();
const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("ret-save-v1")));
check(saved.lots["villa-8"]?.status === "rented", "save restored after reload");

// showcase: inject a developed city
await page.evaluate(() => {
  const s = JSON.parse(localStorage.getItem("ret-save-v1"));
  const d = (style, color, floors, quality = "elite") => ({ style, color, floors, quality, features: ["pool", "garden", "parking", "solar", "smart"] });
  const L = (status, design, progress = 1) => ({ status, design, progress, buildDays: 4000, invested: 1, earned: 0, occupancy: 0.5, rentFactor: 1 });
  Object.assign(s, { cash: 50_000_000, xp: 6000, equipment: { excavator: 1, mixer: 1, crane: 1, bulldozer: 1 } });
  s.lots = {
    "villa-8": L("ready", d("classic", 0xd9c4a0, 2)),
    "villa-9": L("ready", d("modern", 0xf2efe8, 2)),
    "tower-0": L("ready", d("modern", 0x9aa7b2, 18)),
    "tower-1": L("building", d("modern", 0xf2efe8, 14), 0.55),
    "hotel-1": L("ready", d("mediterranean", 0xe8d8c8, 9)),
    "hotel-0": L("building", d("modern", 0xf2efe8, 9), 0.1),
  };
  localStorage.setItem("ret-save-v1", JSON.stringify(s));
  // stop the page from overwriting the injected save while unloading
  Storage.prototype.setItem = () => {};
});
await page.reload();
await page.getByRole("button", { name: /متابعة/ }).click();
await page.getByTitle("إيقاف").click();
for (const [id, name] of [["villa-8", "07-villa-najdi"], ["tower-0", "08-tower"], ["tower-1", "09-tower-site"], ["hotel-1", "10-hotel"]]) {
  await page.evaluate((i) => window.__ret.setFocus(i), id);
  await shot(page, name, 3000);
}
await page.evaluate(() => { window.__ret.setFocus(null); window.__ret.overview = true; });
await shot(page, "11-overview", 4000);
await page.evaluate(() => { window.__ret.overview = false; window.__ret.travelTo("villa-9"); });
await shot(page, "12-street", 3000);
await page.evaluate(() => { window.__ret.timeMode = "night"; });
await shot(page, "13-night", 3000);
console.log("render", await page.evaluate(() => window.__ret.debugInfo()));
await page.close();

const phone = await open({ width: 390, height: 844 }, { hasTouch: true, isMobile: true, deviceScaleFactor: 1 });
await shot(phone, "14-mobile", 5000);
await phone.getByRole("button", { name: /العقارات/ }).first().click();
await phone.getByRole("button", { name: /أرض سكنية 9/ }).click();
await phone.getByRole("button", { name: "شراء الأرض" }).click();
await shot(phone, "15-mobile-design", 5000);
await phone.close();

await browser.close();
console.log(errors.length ? "ERRORS:\n" + [...new Set(errors)].join("\n") : "no errors");
process.exit(errors.length ? 1 : 0);
