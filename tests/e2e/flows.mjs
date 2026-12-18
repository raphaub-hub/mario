// Vérifie les enchaînements : écran titre, niveaux, « Continuer ? », retour automatique, bouton discret.
import { open } from "./lib.mjs";
import assert from "node:assert/strict";
const t = await open({ out: "out/flows" });
const mode = () => t.eval(() => window.mica.mode);
const visible = id => t.eval(id => !document.getElementById(id).hidden, id);

// Écran titre : le bouton discret est là, Espace martelé tout de suite ne lance rien.
await t.room(3);
assert.equal(await mode(), "title");
assert.ok(await visible("games"), "bouton « Jeux » visible sur l'écran titre");
await t.page.keyboard.press("Space");
await t.page.waitForTimeout(100);
assert.equal(await mode(), "title", "protection anti-martèlement");
await t.shot("0-titre");

// Pause pendant le compte à rebours : il reprend du début, sans démarrer la partie.
await t.page.waitForTimeout(1300);
await t.page.keyboard.press("Space");
await t.page.waitForTimeout(400);
assert.equal(await mode(), "ready");
assert.ok(!(await visible("games")), "bouton caché pendant la partie");
await t.page.keyboard.press("Escape");
assert.equal(await mode(), "paused");
await t.page.waitForTimeout(900);
await t.page.click("#primary");
assert.equal(await mode(), "ready", "le compte à rebours reprend");
await t.waitFor(() => window.mica.mode === "play");

// Niveau validé par l'animateur : écran « Niveau 2 », puis le niveau 2 démarre.
await t.page.click("#room-admin");
await t.page.click("#skip");
assert.equal(await mode(), "levelup");
await t.page.waitForTimeout(1200);
await t.shot("1-niveau-suivant");
await t.waitFor(() => window.mica.mode === "ready" || window.mica.mode === "play", null, 5000);
assert.equal(await t.eval(() => window.mica.level), 2);
assert.match(await t.eval(() => document.getElementById("room-number").textContent), /Niveau 2 \/ 3/);

// Défaite au duel : « Continuer ? » relance le même niveau.
await t.room(4, "&niveau=2");
await t.play();
const knockOut = () => t.eval(() => { window.mica.game.debug.player.hp = 0; });
await knockOut();
await t.waitFor(() => window.mica.game.debug.score.round === 2, null, 8000);
await t.page.waitForTimeout(300);
await knockOut();
await t.waitFor(() => window.mica.mode === "result", null, 8000);
await t.shot("2-continuer");
assert.match(await t.eval(() => document.getElementById("primary").textContent), /Continuer · niveau 2/);
await t.page.waitForTimeout(1600);
await t.page.keyboard.press("Space");
await t.page.waitForTimeout(200);
assert.equal(await mode(), "play", "Continuer relance la partie");
assert.equal(await t.eval(() => window.mica.level), 2, "au même niveau");

// Sans réponse, « Continuer ? » revient seul à l'écran titre.
await knockOut();
await t.waitFor(() => window.mica.game.debug.score.round === 2, null, 8000);
await t.page.waitForTimeout(300);
await knockOut();
await t.waitFor(() => window.mica.mode === "result", null, 8000);
await t.waitFor(() => window.mica.mode === "title", null, 13000);

// Victoire finale (château, un seul niveau) : le texte résiste au martèlement, puis retour au titre.
await t.room(2);
await t.play();
await t.eval(() => { const d = window.mica.game.debug; d.player.x = d.key.x; d.player.y = d.key.y; });
await t.page.waitForTimeout(200);
await t.eval(() => { const d = window.mica.game.debug; d.player.x = d.door.x - .7; d.player.y = d.door.y + .3; });
await t.waitFor(() => window.mica.mode === "complete");
for (let i = 0; i < 4; i++) { await t.page.keyboard.press("Space"); await t.page.waitForTimeout(100); }
assert.equal(await mode(), "complete", "l'écran de victoire n'est pas sauté");
await t.shot("3-victoire");
await t.waitFor(() => window.mica.mode === "title", null, 16000);

// Le bouton discret ramène au choix des quatre jeux.
await t.page.click("#games");
assert.equal(await mode(), "home");
assert.ok(await visible("home"));
console.log(t.errors.join("\n") || "flows ok");
await t.close();
