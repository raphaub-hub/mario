import test from "node:test";
import assert from "node:assert/strict";
import { makeRoom } from "./harness.mjs";

test("le duel se dessine et tourne sans erreur", () => {
  const d = makeRoom("arene");
  d.run(5);
  assert.ok(d.ctx.calls.count > 1000);
});

test("un coup de ruban non paré fait perdre des PV, recule Sacha et déclenche un effet", () => {
  const d = makeRoom("arene");
  const { player, rival } = d.game.debug;
  d.hold("right");
  assert.ok(d.until(() => d.game.debug.rival.state === "windup", 8), "la princesse annonce son attaque");
  d.release();
  const before = d.game.debug.player.hp;
  const x0 = d.game.debug.player.x;
  assert.ok(d.until(() => d.game.debug.player.hp < before, 3), "Sacha est touché");
  assert.ok(d.events.sounds.includes("hurt"));
  d.run(.4);
  assert.ok(d.game.debug.player.x < x0 - 20, "Sacha est repoussé en arrière");
});

test("parer met la princesse étourdie, et la frapper alors fait de gros dégâts", () => {
  const d = makeRoom("arene");
  d.hold("right");
  assert.ok(d.until(() => d.game.debug.rival.state === "windup", 8));
  d.release().hold("down");
  const hp = d.game.debug.player.hp;
  assert.ok(d.until(() => d.game.debug.rival.state === "dizzy", 3), "parade réussie");
  assert.equal(d.game.debug.player.hp, hp, "aucun dégât en parant");
  assert.ok(d.events.sounds.includes("parry"));
  d.release();
  const rivalHp = d.game.debug.rival.hp;
  d.tap("action");
  d.run(.3);
  assert.equal(d.game.debug.rival.hp, rivalHp - d.game.debug.tune.hitDizzy);
});

test("frapper pendant l'annonce est bloqué", () => {
  const d = makeRoom("arene");
  d.hold("right");
  assert.ok(d.until(() => d.game.debug.rival.state === "windup", 8));
  d.release();
  const hp = d.game.debug.rival.hp;
  d.tap("action");
  assert.equal(d.game.debug.rival.hp, hp);
  assert.ok(d.events.sounds.includes("block"));
});

test("un joueur qui pare et riposte gagne le duel", () => {
  const d = makeRoom("arene");
  d.run(10, () => {
    const { rival, player } = d.game.debug;
    d.release();
    if (rival.state === "windup" || rival.state === "strike") d.hold("down");
    else if (rival.state === "dizzy" || rival.state === "recover") d.hold("action");
    else if (Math.abs(rival.x - player.x) > 115) d.hold("right");
    return !d.events.won;
  });
  d.run(60, () => {
    const { rival, player } = d.game.debug;
    d.release();
    if (rival.state === "windup" || rival.state === "strike") d.hold("down");
    else if ((rival.state === "dizzy" || rival.state === "recover") && Math.floor(Math.random() * 3)) d.hold("action");
    else if (Math.abs(rival.x - player.x) > 115) d.hold(rival.x > player.x ? "right" : "left");
    return !d.events.won;
  });
  assert.ok(d.events.won, "victoire en moins d'une minute");
});

test("un joueur passif finit par perdre (avec un message d'aide)", () => {
  const d = makeRoom("arene");
  d.run(90, () => d.events.lost === null);
  assert.match(d.events.lost ?? "", /↓/);
});

test("marteler Espace ne suffit pas : la princesse finit par attaquer", () => {
  const d = makeRoom("arene");
  let attacked = false, frame = 0;
  d.run(15, () => {
    const { rival, player } = d.game.debug;
    d.release();
    d.hold(rival.x > player.x ? "right" : "left");
    if (frame++ % 4 === 0) d.hold("action");
    if (rival.state === "windup") attacked = true;
    return !d.events.won;
  });
  assert.ok(attacked, "elle a levé son ruban au moins une fois");
  assert.ok(d.events.sounds.includes("block"), "certains coups sont bloqués");
});

test("le duel s'ouvre sur l'écran VS, puis « MANCHE 1 » ; Espace l'abrège", () => {
  const d = makeRoom("arene", { intro: true });
  d.run(.5);
  assert.ok(d.game.debug.intro > 0, "écran VS affiché");
  assert.equal(d.game.debug.rival.state, "rest", "personne ne se bat pendant l'écran VS");
  d.run(.7);
  d.tap("action");
  d.run(.5);
  assert.equal(d.game.debug.intro, 0, "Espace abrège l'écran VS");
  assert.ok(d.events.sounds.includes("go"));
});

test("niveaux du duel : une manche suffit au niveau 1, la bulle n'éclate qu'au niveau 3", () => {
  const first = makeRoom("arene", { level: 1 });
  first.game.debug.rival.hp = 0;
  first.run(3);
  assert.ok(first.events.won, "niveau 1 gagné en une manche");
  const second = makeRoom("arene", { level: 2 });
  second.game.debug.rival.hp = 0;
  second.run(3);
  assert.ok(!second.events.won, "niveau 2 : il faut une deuxième manche");
  assert.equal(second.game.debug.score.won, 1);
  const third = makeRoom("arene", { level: 3 });
  assert.ok(third.game.debug.tune.windup < second.game.debug.tune.windup, "niveau 3 plus rapide");
});
