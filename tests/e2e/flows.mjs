// Vérifie les enchaînements de l'application (pause, compte à rebours, écrans de fin).
import { open } from "./lib.mjs";
import assert from "node:assert/strict";
const t = await open({ out: "out/flows" });
const mode = () => t.eval(() => window.mica.mode);

// Pause pendant le compte à rebours : il reprend du début, sans démarrer la partie.
await t.room(3);
await t.page.click("#primary");
await t.page.waitForTimeout(400);
assert.equal(await mode(), "ready");
await t.page.keyboard.press("Escape");
assert.equal(await mode(), "paused");
await t.page.waitForTimeout(900);
await t.page.click("#primary");
assert.equal(await mode(), "ready", "le compte à rebours reprend");
await t.waitFor(() => window.mica.mode === "play");

// Espace martelé au moment de la victoire : le texte de fin reste affiché.
await t.room(2);
await t.play();
await t.eval(() => { const d = window.mica.game.debug; d.player.x = d.key.x; d.player.y = d.key.y; });
await t.page.waitForTimeout(200);
await t.eval(() => { const d = window.mica.game.debug; d.player.x = d.door.x - .7; d.player.y = d.door.y + .3; });
await t.waitFor(() => window.mica.mode === "complete");
for (let i = 0; i < 4; i++) { await t.page.keyboard.press("Space"); await t.page.waitForTimeout(100); }
assert.equal(await mode(), "complete", "l'écran de victoire n'est pas sauté");
// En mode kiosque (?salle=), l'écran de réussite reste protégé 5 s.
await t.page.waitForTimeout(3000);
await t.page.keyboard.press("Space");
await t.page.waitForTimeout(100);
assert.equal(await mode(), "complete", "kiosque : toujours protégé à 3 s");
await t.page.waitForTimeout(2200);
await t.page.keyboard.press("Space");
await t.page.waitForTimeout(200);
assert.notEqual(await mode(), "complete", "après un instant, Espace valide le bouton");
console.log(t.errors.join("\n") || "flows ok");
await t.close();
