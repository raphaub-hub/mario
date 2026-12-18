import { chromium } from "playwright";
import { pathToFileURL } from "node:url";
import path from "node:path";
import fs from "node:fs";

export const indexUrl = pathToFileURL(path.resolve(import.meta.dirname, "../../index.html")).href;

export async function open(options = {}) {
  const browser = await chromium.launch({ args: ["--autoplay-policy=no-user-gesture-required"] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  page.on("console", m => m.type() === "error" && errors.push(m.text()));
  const out = path.resolve(options.out ?? "out/shots");
  fs.mkdirSync(out, { recursive: true });
  const helpers = {
    browser, page, errors,
    async room(n, query = "") {
      await page.goto(indexUrl + "?test&salle=" + n + query);
      await page.waitForTimeout(200);
    },
    // Depuis l'écran titre du jeu : Espace (après la courte protection anti-martèlement).
    async play() {
      await page.waitForFunction(() => window.mica.mode === "title", null, { timeout: 5000 });
      await page.waitForTimeout(1300);
      await page.keyboard.press("Space");
      await page.waitForFunction(() => window.mica.mode === "play", null, { timeout: 20000 });
    },
    async shot(name) {
      await page.locator("#game").screenshot({ path: path.join(out, name + ".png") });
    },
    async waitFor(fn, arg, timeout = 15000) {
      await page.waitForFunction(fn, arg, { timeout, polling: 16 });
    },
    eval: (fn, arg) => page.evaluate(fn, arg),
    async close() { await browser.close(); }
  };
  return helpers;
}
