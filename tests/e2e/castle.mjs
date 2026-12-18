import { open } from "./lib.mjs";
const t = await open({ out: "out/castle" });
await t.room(2);
await t.play();
await t.page.waitForTimeout(300);
await t.shot("0-start");
// Une ombre en face, à portée
await t.eval(() => { const d = window.mica.game.debug; d.ghosts[0].x = 3.3; d.ghosts[0].y = 1.5; d.player.angle = 0; });
await t.page.waitForTimeout(150);
await t.shot("1-aimed");
await t.page.keyboard.press("Space");
await t.page.waitForTimeout(150);
await t.shot("2-dispel");
// Ombre sur le côté
await t.eval(() => { const d = window.mica.game.debug; d.ghosts[1].x = 1.5; d.ghosts[1].y = 3.2; d.player.angle = 0; });
await t.page.waitForTimeout(250);
await t.shot("3-side-danger");
await t.eval(() => { const d = window.mica.game.debug; d.ghosts[1].x = d.player.x + .3; d.ghosts[1].y = d.player.y; });
await t.page.waitForTimeout(120);
await t.shot("4-bouh");
await t.eval(() => { const d = window.mica.game.debug; d.player.x = d.key.x; d.player.y = d.key.y - 1; d.player.angle = Math.PI / 2; });
await t.page.waitForTimeout(3500);
await t.shot("5-key-view");
console.log(t.errors.join("\n") || "ok");
await t.close();
