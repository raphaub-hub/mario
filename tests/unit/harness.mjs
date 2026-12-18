// Charge les jeux dans un contexte Node isolé, avec un faux canvas qui accepte tout.
import vm from "node:vm";
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "../..");

function fakeContext() {
  const calls = { fillText: [], count: 0 };
  const gradient = { addColorStop() {} };
  const target = {
    calls,
    measureText: text => ({ width: String(text).length * 10 }),
    createLinearGradient: () => gradient,
    createRadialGradient: () => gradient,
    fillText(text) { calls.fillText.push(String(text)); },
    strokeText() {}
  };
  return new Proxy(target, {
    get(obj, key) {
      if (key in obj) return obj[key];
      return () => { calls.count++; };
    },
    set(obj, key, value) { obj[key] = value; return true; }
  });
}

export function loadArcade() {
  const sandbox = { console, Math, Float32Array, Set, Map, Array, Object, Number, String, Boolean, JSON, Date };
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  for (const file of ["games/shared.js", "games/prologue.js", "games/race.js", "games/castle.js", "games/city.js", "games/arena.js", "games/titles.js"]) {
    vm.runInContext(fs.readFileSync(path.join(root, file), "utf8"), sandbox, { filename: file });
  }
  return vm.runInContext("Arcade", sandbox);
}

// Crée une salle et un pilote qui envoie des entrées image par image.
export function makeRoom(id, options = {}) {
  const Arcade = loadArcade();
  const room = Arcade.rooms.find(r => r.id === id);
  const events = { sounds: [], won: false, lost: null };
  const api = {
    easy: Boolean(options.easy),
    level: options.level ?? 1,
    sound: name => events.sounds.push(name),
    win: () => { events.won = true; },
    lose: message => { events.lost = message; }
  };
  const game = room.create(api);
  // Les écrans d'ouverture (« VS » du duel) sont passés, sauf si le test veut les voir.
  if (!options.intro) game.debug?.skipIntro?.();
  const ctx = fakeContext();
  let held = new Set(), previous = new Set();
  function input() {
    const current = new Set(held);
    const prev = previous;
    const axis = (a, b) => Number(current.has(b)) - Number(current.has(a));
    return { current, pressed: k => current.has(k) && !prev.has(k), down: k => current.has(k),
      x: axis("left", "right"), y: axis("up", "down"), pause: false };
  }
  const driver = {
    Arcade, room, game, events, ctx,
    hold(...keys) { keys.forEach(k => held.add(k)); return driver; },
    release(...keys) { keys.length ? keys.forEach(k => held.delete(k)) : held.clear(); return driver; },
    // Avance de `seconds` à 60 images/s ; `each` est appelé après chaque image.
    run(seconds, each) {
      const frames = Math.round(seconds * 60);
      for (let i = 0; i < frames; i++) {
        const state = input();
        game.update(1 / 60, state);
        previous = state.current;
        game.draw(ctx);
        if (each && each(i) === false) break;
      }
      return driver;
    },
    tap(key, seconds = 1 / 60) {
      held.add(key);
      driver.run(Math.max(1 / 60, seconds));
      held.delete(key);
      driver.run(1 / 60);
      return driver;
    },
    until(predicate, maxSeconds = 10) {
      let ok = false;
      driver.run(maxSeconds, () => !(ok = predicate()));
      return ok;
    }
  };
  return driver;
}
