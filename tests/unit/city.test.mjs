import test from "node:test";
import assert from "node:assert/strict";
import { makeRoom } from "./harness.mjs";

function goTo(d, x, y) {
  d.game.debug.player.x = x;
  d.game.debug.player.y = y;
  d.run(1 / 60);
}

test("la ville se dessine et la bulle annonce l'action exacte", () => {
  const d = makeRoom("ville");
  d.run(.5);
  goTo(d, 115, 135);
  assert.equal(d.game.debug.available().label, "Prendre la batterie");
  assert.ok(d.ctx.calls.fillText.includes("Prendre la batterie"));
});

test("mission tour radio : batterie à l'atelier puis tour", () => {
  const d = makeRoom("ville");
  goTo(d, 115, 135);
  d.tap("action");
  assert.ok(d.game.debug.state.battery);
  goTo(d, 799, 135);
  assert.equal(d.game.debug.available().label, "Brancher la batterie");
  d.tap("action");
  assert.ok(d.game.debug.completion.has("radio"));
  assert.ok(d.events.sounds.includes("mission"));
});

test("mission livraison (niveau 2) : il faut un kart, sinon un message explique", () => {
  const d = makeRoom("ville", { level: 2 });
  goTo(d, 143, 365);
  d.tap("action");
  assert.ok(d.game.debug.state.packageHeld);
  goTo(d, 795, 365);
  d.tap("action");
  assert.ok(!d.game.debug.completion.has("delivery"), "à pied, refus");
  const kart = d.game.debug.cars[2];
  goTo(d, kart.x, kart.y);
  assert.equal(d.game.debug.available().label, "Monter dans le kart");
  d.tap("action");
  assert.ok(d.game.debug.state.car);
  d.game.debug.player.x = 795; d.game.debug.player.y = 360;
  d.run(1 / 60);
  d.tap("action");
  assert.ok(d.game.debug.completion.has("delivery"));
});

test("signal (niveau 3) : regarder la séquence, une erreur la rejoue, puis la bonne suite réussit", () => {
  const d = makeRoom("ville", { level: 3 });
  goTo(d, 498, 135);
  d.tap("action");
  assert.equal(d.game.debug.signal.phase, "show");
  d.run(3.9);
  assert.equal(d.game.debug.signal.phase, "input");
  d.tap("down");
  assert.equal(d.game.debug.signal.phase, "fail");
  assert.ok(d.events.sounds.includes("wrong"));
  d.run(5.2);
  assert.equal(d.game.debug.signal.phase, "input");
  for (const key of ["left", "up", "right", "down", "up"]) d.tap(key);
  assert.ok(d.game.debug.completion.has("signal"));
});

test("une mission par niveau : seule celle du niveau est proposée, la réussir gagne le niveau", () => {
  const d = makeRoom("ville");
  goTo(d, 498, 135);
  assert.equal(d.game.debug.available(), null, "niveau 1 : le poste attend le niveau 3");
  goTo(d, 143, 365);
  assert.equal(d.game.debug.available(), null, "niveau 1 : le colis attend le niveau 2");
  goTo(d, 115, 135); d.tap("action");
  goTo(d, 799, 135); d.tap("action");
  d.run(2.5);
  assert.ok(d.events.won);
  const last = makeRoom("ville", { level: 3 });
  assert.deepEqual([...last.game.debug.completion].sort(), ["delivery", "radio"], "niveau 3 : les deux premières missions sont faites");
});

test("le colis expire et revient au marché si on traîne", () => {
  const d = makeRoom("ville", { level: 2 });
  goTo(d, 143, 365); d.tap("action");
  assert.ok(d.game.debug.state.packageHeld);
  d.run(31);
  assert.ok(!d.game.debug.state.packageHeld);
});
