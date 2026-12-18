import test from "node:test";
import assert from "node:assert/strict";
import { makeRoom } from "./harness.mjs";

test("le château se dessine et tourne sans erreur", () => {
  const d = makeRoom("chateau");
  d.hold("up").run(1).release().hold("left").run(1);
  assert.ok(d.ctx.calls.count > 1000);
});

test("une ombre qui touche Sacha retire un cœur, sans téléportation", () => {
  const d = makeRoom("chateau");
  const { player, ghosts } = d.game.debug;
  d.run(1 / 60);
  ghosts[0].x = player.x + .3; ghosts[0].y = player.y;
  d.run(.1);
  assert.equal(d.game.debug.hearts, 2);
  assert.ok(d.events.sounds.includes("scare"));
  assert.ok(Math.abs(player.x - 1.5) < 1.2, "toujours près de l'entrée");
});

test("sans cœurs, retour à l'entrée avec tous les cœurs", () => {
  const d = makeRoom("chateau");
  const { player, ghosts } = d.game.debug;
  d.run(1 / 60);
  player.x = 7.5; player.y = 3.5;
  for (let i = 0; i < 3; i++) {
    d.run(3);
    ghosts[0].x = player.x + .2; ghosts[0].y = player.y;
    d.run(.05);
  }
  assert.ok(d.game.debug.fade > 0);
  d.run(2);
  assert.equal(d.game.debug.hearts, 3);
  assert.ok(Math.hypot(player.x - 1.5, player.y - 1.5) < .1);
});

test("viser une ombre puis allumer la lampe la dissipe", () => {
  const d = makeRoom("chateau");
  const { player, ghosts } = d.game.debug;
  d.run(1 / 60);
  ghosts[0].x = 3.2; ghosts[0].y = 1.5;
  player.angle = 0;
  d.run(1 / 60);
  assert.equal(d.game.debug.aimed, ghosts[0], "le viseur détecte l'ombre");
  d.tap("action");
  assert.ok(ghosts[0].dispersed);
  assert.ok(d.events.sounds.includes("dispel"));
});

test("clé puis porte : la salle est gagnée", () => {
  const d = makeRoom("chateau");
  const { player, key, door } = d.game.debug;
  d.run(1 / 60);
  player.x = key.x; player.y = key.y;
  d.run(.1);
  assert.ok(d.game.debug.gotKey);
  player.x = door.x - .7; player.y = door.y + .3;
  d.run(2);
  assert.ok(d.events.won);
});

test("la porte refuse sans clé", () => {
  const d = makeRoom("chateau");
  const { player, door } = d.game.debug;
  d.run(1 / 60);
  player.x = door.x - .7; player.y = door.y + .3;
  d.run(2);
  assert.ok(!d.events.won);
});

test("le tuyau est un vrai passage secret, sans aller-retour involontaire", () => {
  const d = makeRoom("chateau");
  const { player, pipes, ghosts } = d.game.debug;
  d.run(1 / 60);
  for (const ghost of ghosts) { ghost.x = 1.5; ghost.y = 1.5; ghost.dispersed = true; }
  Object.assign(player, { x: 10.5, y: 13.5, angle: 0 });
  d.hold("up").until(() => d.events.sounds.includes("pipe"), 2);
  d.release();
  assert.ok(d.events.sounds.includes("pipe"), "son du tuyau");
  assert.ok(Math.hypot(player.x - pipes[1].x, player.y - pipes[1].y) < 1, "ressort par l'autre tuyau");
  d.run(1);
  assert.ok(Math.hypot(player.x - pipes[1].x, player.y - pipes[1].y) < 1, "ne repart pas tout seul");
  // Reculer dans le tuyau d'arrivée ramène de l'autre côté.
  d.hold("up").run(.3).release();
  d.hold("down").until(() => d.events.sounds.filter(n => n === "pipe").length === 2, 2);
  d.release();
  assert.ok(Math.hypot(player.x - pipes[0].x, player.y - pipes[0].y) < 1, "le passage marche dans les deux sens");
});
