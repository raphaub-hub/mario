import test from "node:test";
import assert from "node:assert/strict";
import { makeRoom } from "./harness.mjs";

function start() {
  const d = makeRoom("course");
  return { d, path: () => d.game.debug?.startPath ?? null };
}

test("la salle 1 commence à pied et se dessine sans erreur", () => {
  const d = makeRoom("course");
  d.hold("right").run(1.5);
  assert.ok(d.ctx.calls.count > 500);
});

test("toucher un monstre de côté fait perdre un cœur et repousse Sacha", () => {
  const d = makeRoom("course");
  const p = d.game.debug.startPath;
  const monster = p.monsters[0];
  d.hold("right");
  assert.ok(d.until(() => p.hearts < 3, 6), "un cœur perdu");
  assert.ok(d.events.sounds.includes("hurt"));
  assert.ok(p.invulnerable > 1, "invincible un moment après le coup");
  const x = p.player.x;
  d.release().run(.3);
  assert.ok(Math.abs(p.player.x - monster.x) > Math.abs(x - monster.x), "Sacha s'est éloigné du monstre");
});

test("sauter sur un monstre l'écrase et fait rebondir", () => {
  const d = makeRoom("course");
  const p = d.game.debug.startPath;
  const monster = p.monsters[0];
  // Place Sacha au-dessus du monstre, en train de tomber.
  d.run(1 / 60);
  p.player.x = monster.x;
  p.player.y = monster.y - monster.height - 30;
  p.player.vy = 200;
  p.player.grounded = false;
  assert.ok(d.until(() => !monster.active, 1), "monstre écrasé");
  assert.ok(p.player.vy < 0, "rebond");
  assert.equal(p.hearts, 3);
  assert.ok(d.events.sounds.includes("stomp"));
});

test("sans cœurs, Sacha repart du dernier point de passage avec tous ses cœurs", () => {
  const d = makeRoom("course");
  const p = d.game.debug.startPath;
  d.run(1 / 60);
  assert.ok(d.until(() => {
    if (p.invulnerable <= 0 && p.respawn <= 0) {
      p.player.x = p.monsters[0].x - 12;
      p.player.y = 411;
    }
    return p.respawn > 0;
  }, 10), "plus de cœurs");
  d.release();
  assert.ok(d.until(() => p.respawn <= 0, 3));
  assert.equal(p.hearts, 3);
  assert.ok(p.player.x < 200);
});

test("on rejoint la grille en sautant par-dessus les monstres, puis la course démarre", () => {
  const d = makeRoom("course");
  d.hold("right");
  d.run(40, () => {
    const p = d.game.debug.startPath;
    if (!p) return false;
    const near = p.monsters.some(m => m.active && m.x > p.player.x && m.x - p.player.x < 90);
    if (near) d.hold("up"); else d.release("up");
    return !d.game.debug.atGrid;
  });
  assert.ok(d.game.debug.atGrid, "arrivé à la grille");
});

test("le passage secret s'ouvre avec ↓ près du conduit", () => {
  const d = makeRoom("course");
  const p = d.game.debug.startPath;
  d.run(1 / 60);
  p.player.x = 790;
  d.run(.1).tap("down");
  assert.ok(p.secret);
  d.hold("right").run(4);
  assert.ok(p.count >= 8);
});

test("un monstre écrasé lâche une pièce qui file vers le compteur", () => {
  const d = makeRoom("course");
  const p = d.game.debug.startPath;
  const monster = p.monsters[0];
  d.run(1 / 60);
  const before = p.count;
  p.player.x = monster.x;
  p.player.y = monster.y - monster.height - 30;
  p.player.vy = 200;
  p.player.grounded = false;
  d.until(() => !monster.active, 1);
  assert.equal(p.count, before, "pas encore arrivée");
  d.run(.9);
  assert.equal(d.game.debug.startPath.count, before + 1, "la pièce est comptée en arrivant");
  assert.ok(d.events.sounds.filter(name => name === "coin").length >= 1);
});
