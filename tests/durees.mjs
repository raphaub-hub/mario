// Durée d'une partie jouée par un joueur automatique.
// npm run durees             → joueur expert (connaît tout, ne rate rien)
// npm run durees -- debutant → joueur débutant simulé (hésite, rate, lit les bulles)
import { makeRoom } from "./unit/harness.mjs";

const NOVICE = process.argv.includes("debutant");
let seed = 12345;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const STEP = 1 / 60;
const CONTINUE = 3;   // temps pour appuyer sur « Continuer » après une défaite

function play(d, bot, max = 600) {
  let t = 0;
  while (!d.events.won && !d.events.lost && t < max) {
    d.release();
    d.hold(...(bot(t) || []));
    d.run(STEP);
    t += STEP;
  }
  return { t, won: d.events.won, lost: d.events.lost };
}
// Un niveau, rejoué avec « Continuer » tant qu'il est perdu.
function level(make, botFor, max) {
  let total = 0, tries = 0, d;
  do {
    d = make();
    const r = play(d, botFor(d), max);
    total += r.t + (r.won ? 0 : CONTINUE);
    tries++;
    if (r.won) break;
  } while (tries < 6);
  return { t: total, tries, d };
}
const fmt = s => Math.floor(s / 60) + " min " + String(Math.round(s % 60)).padStart(2, "0") + " s";
// Débutant : de temps en temps, il lâche tout une seconde (il regarde, il hésite).
function hesitate() {
  let pause = 0;
  return () => {
    if (!NOVICE) return false;
    if (pause > 0) { pause -= STEP; return true; }
    if (rnd() < STEP / 4) pause = .4 + rnd() * .8;
    return false;
  };
}

// --- Circuit ---------------------------------------------------------------
function raceBot(d) {
  let jumpCool = 0;
  const decided = new Map(), idle = hesitate();
  return () => {
    const g = d.game.debug;
    if (idle()) return [];
    if (!g.atGrid) {
      const p = g.startPath.player;
      const monster = g.startPath.monsters.find(m => m.active && m.x > p.x && m.x - p.x < 75);
      jumpCool -= STEP;
      const keys = ["right"];
      if (monster && !decided.has(monster)) decided.set(monster, !NOVICE || rnd() < .55);
      if (monster && decided.get(monster) && p.grounded && jumpCool <= 0) { keys.push("up"); jumpCool = .4; }
      return keys;
    }
    const s = g.state;
    const keys = ["up"];
    if (NOVICE) {
      if (rnd() < .002) keys.push("action");
      return keys;
    }
    const near = g.items.filter(i => !i.used && i.z > s.distance && i.z < s.distance + 70);
    const danger = near.find(i => i.kind !== "star" && Math.abs(i.x - s.lane) < .25);
    const star = near.find(i => i.kind === "star");
    let target = s.lane;
    if (danger) target = danger.x > -.2 ? danger.x - .4 : danger.x + .4;
    else if (star) target = star.x;
    if (target < s.lane - .05) keys.push("left");
    if (target > s.lane + .05) keys.push("right");
    if (s.turboTime <= 0 && rnd() < .01) keys.push("action");
    return keys;
  };
}

// --- Duel ------------------------------------------------------------------
function duelBot(d) {
  let attack = null, react = 0, guard = false, wait = 0;
  return () => {
    const { player, rival } = d.game.debug;
    const gap = Math.abs(player.x - rival.x);
    const toward = rival.x > player.x ? "right" : "left";
    if (rival.state === "windup" || rival.state === "strike") {
      if (attack !== rival.pattern) {
        // Nouvelle attaque : le débutant réagit en retard et ne pare qu'une fois sur deux.
        attack = rival.pattern;
        react = NOVICE ? .25 + rnd() * .3 : 0;
        guard = !NOVICE || rnd() < .5;
      }
      react -= STEP;
      return guard && react <= 0 ? ["down"] : [];
    }
    if (rival.state === "dizzy" || rival.state === "recover") {
      wait -= STEP;
      if (gap > 140) return [toward];
      if (player.cooldown || wait > 0) return [];
      wait = NOVICE ? .35 : 0;
      return ["action"];
    }
    wait = NOVICE ? .4 : 0;
    return gap > 170 ? [toward] : [];
  };
}

// --- Ville -----------------------------------------------------------------
function cityBot(d, steps) {
  let i = 0, wait = 0, mistake = -1;
  const idle = hesitate();
  return () => {
    const g = d.game.debug;
    if (g.signal) {
      if (g.signal.phase !== "input") return [];
      wait -= STEP;
      if (wait > 0) return [];
      wait = NOVICE ? .7 : .35;
      // Le débutant se trompe une fois par signal.
      if (NOVICE && mistake !== g.state.signalRound && g.signal.index === 2) { mistake = g.state.signalRound; return ["down"].includes(g.orders[2]) ? ["left"] : ["down"]; }
      return [g.orders[g.signal.index]];
    }
    if (wait > 0) { wait -= STEP; return []; }
    if (idle()) return [];
    const step = steps[i];
    if (!step) return [];
    if (step.act) {
      i++;
      wait = NOVICE ? 4 : .6;   // le temps de lire la bulle
      return ["action"];
    }
    const dx = step.x - g.player.x, dy = step.y - g.player.y;
    if (Math.hypot(dx, dy) < 8) { i++; return []; }
    const keys = [];
    if (Math.abs(dx) > 4) keys.push(dx > 0 ? "right" : "left");
    if (Math.abs(dy) > 4) keys.push(dy > 0 ? "down" : "up");
    return keys;
  };
}
const R = 242;   // la grande route horizontale (le kart passe plus bas, y 285)
const routes = {
  1: [{ x: 115, y: R }, { x: 115, y: 140 }, { act: 1 }, { x: 115, y: R }, { x: 143, y: R }, { x: 143, y: 360 }, { act: 1 },
      { x: 143, y: R }, { x: 795, y: R }, { x: 795, y: 362 }, { act: 1 }, { x: 795, y: R }, { x: 799, y: R }, { x: 799, y: 140 }, { act: 1 }],
  2: [{ x: 143, y: R }, { x: 143, y: 360 }, { act: 1 }, { x: 143, y: 300 }, { x: 209, y: 243 }, { act: 1 },
      { x: 209, y: 285 }, { x: 780, y: 285 }, { x: 790, y: 362 }, { act: 1 }, { x: 780, y: 285 }, { x: 143, y: 285 }, { x: 143, y: 360 }, { act: 1 },
      { x: 143, y: 285 }, { x: 490, y: 285 }, { x: 490, y: 140 }, { act: 1 }, { x: 490, y: 285 }, { x: 143, y: 285 }, { x: 143, y: 360 }, { act: 1 },
      { x: 143, y: 285 }, { x: 780, y: 285 }, { x: 780, y: 140 }, { act: 1 }],
  3: [{ x: 480, y: R }, { x: 490, y: 140 }, { act: 1 }]
};

// --- Mesures -----------------------------------------------------------------
console.log(NOVICE ? "JOUEUR DÉBUTANT SIMULÉ" : "JOUEUR EXPERT");
const results = {};
const report = (game, n, r, extra = "") => {
  (results[game] ??= []).push(r.t);
  console.log(`${game} niveau ${n} : ${fmt(r.t)}` + (r.tries > 1 ? ` (${r.tries} essais)` : "") + extra);
};
for (const n of [1, 2]) {
  const r = level(() => makeRoom("course", { level: n }), raceBot, 600);
  report("Circuit", n, r, `, place ${r.d.game.debug.state.rank}`);
}
for (const n of [1, 2, 3]) report("Duel", n, level(() => makeRoom("arene", { level: n, intro: true }), duelBot, 600));
for (const n of [1, 2, 3]) report("Ville", n, level(() => makeRoom("ville", { level: n }), d => cityBot(d, routes[n]), 400));

const COUNTDOWN = 2.2, LEVEL_SCREEN = 3, START = 2;
const countdowns = { Circuit: 1, Duel: 0, Ville: 3 };
console.log("\nPartie complète (3-2-1, écrans « Niveau suivant » et démarrage compris) :");
for (const [game, times] of Object.entries(results)) {
  const total = times.reduce((a, b) => a + b, 0) + countdowns[game] * COUNTDOWN + (times.length - 1) * LEVEL_SCREEN + START;
  console.log(`  ${game.padEnd(8)} ${fmt(total)}`);
}
