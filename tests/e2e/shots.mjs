// Prend des captures de chaque salle après quelques secondes de jeu scripté.
// Usage : node e2e/shots.mjs <dossier-de-sortie>
import { chromium } from "playwright";
import { pathToFileURL } from "node:url";
import path from "node:path";
import fs from "node:fs";

const out = path.resolve(process.argv[2] ?? "out/shots");
fs.mkdirSync(out, { recursive: true });
const index = pathToFileURL(path.resolve(import.meta.dirname, "../../index.html")).href;
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const errors = [];
page.on("pageerror", e => errors.push(e.message));
page.on("console", m => m.type() === "error" && errors.push(m.text()));

await page.goto(index);
await page.screenshot({ path: path.join(out, "0-accueil.png") });
const plans = {
  1: [["ArrowRight", 2500], ["Space", 100], ["ArrowRight", 1500]],
  2: [["ArrowUp", 1200], ["ArrowRight", 500], ["Space", 100]],
  3: [["ArrowRight", 1500], ["ArrowUp", 600]],
  4: [["ArrowRight", 900], ["Space", 100], ["ArrowDown", 1500], ["Space", 100]]
};
for (const salle of [1, 2, 3, 4]) {
  await page.goto(index + "?salle=" + salle);
  await page.waitForTimeout(1400);
  await page.screenshot({ path: path.join(out, salle + "-titre.png") });
  await page.keyboard.press("Space");
  for (const [key, ms] of plans[salle]) {
    await page.keyboard.down(key);
    await page.waitForTimeout(ms);
    await page.keyboard.up(key);
    await page.screenshot({ path: path.join(out, salle + "-jeu-" + key + "-" + ms + ".png") });
  }
}
await browser.close();
console.log(errors.length ? "ERREURS:\n" + errors.join("\n") : "Aucune erreur console");
