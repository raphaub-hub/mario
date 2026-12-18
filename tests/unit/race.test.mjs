import test from "node:test";
import assert from "node:assert/strict";
import { makeRoom } from "./harness.mjs";

function atGrid() {
  const d = makeRoom("course");
  d.run(1 / 60);
  d.game.debug.startPath.player.x = 1712;
  d.run(.1);
  assert.ok(d.game.debug.atGrid);
  return d;
}

test("un compte à rebours bloque le départ puis la course démarre", () => {
  const d = atGrid();
  d.hold("up").run(1);
  assert.equal(d.game.debug.state.distance, 0, "personne ne bouge pendant le compte à rebours");
  d.run(3);
  assert.ok(d.game.debug.state.distance > 50, "distance " + d.game.debug.state.distance);
  assert.ok(d.events.sounds.includes("go"));
});

test("rouler sur une banane ralentit, fait tourner le kart et le dit", () => {
  const d = atGrid();
  d.run(2.6);
  const banana = d.game.debug.items.find(i => i.kind === "banana");
  d.game.debug.setLane(banana.x);
  assert.ok(d.until(() => banana.used, 10));
  assert.ok(d.game.debug.state.slowTime > 0);
  assert.ok(d.events.sounds.includes("slip"));
});

test("une étoile accélère", () => {
  const d = atGrid();
  d.run(2.5);
  const star = d.game.debug.items.find(i => i.kind === "star");
  d.game.debug.setLane(star.x);
  assert.ok(d.until(() => star.used, 5));
  assert.ok(d.game.debug.state.starTime > 0);
  assert.ok(d.events.sounds.includes("power"));
});

test("en accélérant, on termine la course et on gagne la salle", () => {
  const d = atGrid();
  d.hold("up");
  assert.ok(d.until(() => d.events.won, 80), "arrivée");
  assert.ok(d.game.debug.state.finished <= 0);
});

test("le turbo se déclenche avec Espace", () => {
  const d = atGrid();
  d.run(2.6).tap("action");
  assert.ok(d.game.debug.state.turboTime > 0);
  assert.ok(d.events.sounds.includes("turbo"));
});

test("niveau 2 de la course : directement sur la grille, course plus longue", () => {
  const one = makeRoom("course");
  const two = makeRoom("course", { level: 2 });
  assert.ok(!one.game.debug.atGrid, "niveau 1 : on commence à pied");
  assert.ok(two.game.debug.atGrid, "niveau 2 : directement en kart");
  assert.ok(two.game.debug.finish > one.game.debug.finish);
  two.run(1);
});
