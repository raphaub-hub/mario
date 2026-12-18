// Mesure le temps de calcul d'une image par salle, processeur ralenti ×4 (≈ Raspberry Pi 4).
import { open } from "./lib.mjs";
const t = await open({ out: "out/perf" });
const cdp = await t.page.context().newCDPSession(t.page);
await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
const setups = {
  1: async () => { await t.page.keyboard.down("ArrowRight"); },
  "1k": async () => { await t.eval(() => { window.mica.game.debug.startPath.player.x = 1712; }); await t.page.waitForTimeout(2500); await t.page.keyboard.down("ArrowUp"); },
  2: async () => { await t.page.keyboard.down("ArrowLeft"); },
  3: async () => { await t.page.keyboard.down("ArrowRight"); },
  4: async () => { await t.page.keyboard.down("ArrowRight"); }
};
for (const [name, setup] of Object.entries(setups)) {
  await t.room(String(name).replace("k", ""));
  await t.play();
  await setup();
  const result = await t.eval(async () => {
    const game = window.mica.game, canvas = document.getElementById("game").getContext("2d");
    const times = [];
    for (let i = 0; i < 120; i++) {
      const start = performance.now();
      game.draw(canvas);
      times.push(performance.now() - start);
      await new Promise(r => requestAnimationFrame(r));
    }
    times.sort((a, b) => a - b);
    return { median: times[60].toFixed(2), p95: times[114].toFixed(2) };
  });
  await t.page.keyboard.up("ArrowRight"); await t.page.keyboard.up("ArrowLeft"); await t.page.keyboard.up("ArrowUp");
  console.log("salle", name, "dessin ms (médiane / 95 %) :", result.median, "/", result.p95);
}
console.log(t.errors.join("\n") || "ok");
await t.close();
