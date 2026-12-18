import test from "node:test";
import assert from "node:assert/strict";
import { makeRoom } from "./harness.mjs";

test("chaque jeu a un écran titre qui se dessine, avec son accroche", () => {
  const d = makeRoom("course");
  for (const room of d.Arcade.rooms) {
    assert.ok(room.pitch, room.id + " : accroche");
    for (const t of [0, .3, 2, 7.5]) d.Arcade.drawTitle(d.ctx, room, t, { number: 1, levels: room.levels?.length ?? 1 });
  }
  assert.ok(d.ctx.calls.fillText.some(text => text.includes("pour jouer")));
});
