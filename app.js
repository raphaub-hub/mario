"use strict";

const $ = id => document.getElementById(id);
const gameCanvas = $("game");
const gameContext = gameCanvas.getContext("2d", { alpha: false });
const found = new Set();
const params = new URLSearchParams(location.search);
const requestedRoom = params.get("salle");
const fixedRoom = Arcade.rooms.find((room, index) => requestedRoom === room.id || requestedRoom === String(index + 1));
const roomHelp = new Map([
  ["course", "Saute sur les monstres pour les écraser : les toucher de côté retire un cœur. Près du conduit vert, ↓ ouvre un passage secret. En kart, attrape les étoiles, évite bananes et bombes, Espace pour le turbo."],
  ["chateau", "Depuis l’entrée, longe le mur de gauche pour trouver la clé. La porte violette est en haut à droite du plan. Quand le viseur devient jaune sur une ombre, appuie sur Espace."],
  ["ville", "Suis les flèches jaunes. La bulle au-dessus des lieux dit ce que fait Espace. Le colis se livre en kart. Au poste, regarde les flèches puis refais-les."],
  ["arene", "Quand le « ! » rouge apparaît, maintiens ↓ pour te protéger. Quand la princesse a des étoiles autour de la tête, frappe-la avec Espace."]
]);
const keyMap = new Map([
  ["ArrowLeft", "left"], ["KeyA", "left"], ["KeyQ", "left"],
  ["ArrowRight", "right"], ["KeyD", "right"],
  ["ArrowUp", "up"], ["KeyW", "up"], ["KeyZ", "up"],
  ["ArrowDown", "down"], ["KeyS", "down"], ["Space", "action"], ["KeyL", "throw"]
]);
const keyboard = new Set();
let padWasActive = false;
// Touches enfoncées depuis la dernière image : un appui très bref n'est jamais perdu.
const tapped = new Set();
let oldInput = new Set();
let room, game, mode = "home", lastTime, lastHud = [];
let pauseHeld = false, readyTime = 0, lastCount = 0, confetti = [], overlayShownAt = 0;
// Chaque jeu tourne en boucle : écran titre → niveaux → fin → écran titre.
let level = 1, titleTime = 0, levelTime = 0, resultLeft = 0;
const LEVEL_PAUSE = 3;      // écran « Niveau 2 » entre deux niveaux
const CONTINUE_TIME = 10;   // « Continuer ? » après une défaite, puis retour au titre
const WIN_TIME = 14;        // texte de victoire, puis retour au titre
const TITLE_GUARD = 1.2;    // un enfant qui martèle Espace ne relance pas tout de suite
// Un enfant qui martèle Espace ne doit pas sauter le texte qui vient d'apparaître.
const OVERLAY_GUARD = 1500;
const READY = 2.2;
const audio = Arcade.audio;
const soundLabels = { all: "Son + musique", sfx: "Bruitages seuls", off: "Son coupé" };

function sound(name) {
  audio.play(name);
}

function setDevice(device) {
  if (Arcade.device === device) return;
  Arcade.device = device;
  document.body.dataset.device = device;
}

function showOverlay(label, title, copy, primaryText, onPrimary, secondaryText, onSecondary, focus = true) {
  $("panel-label").textContent = label;
  $("panel-title").textContent = title;
  $("panel-text").textContent = copy;
  $("primary").textContent = primaryText;
  // Seuls les écrans de fin de partie arrivent pendant qu'on joue (et qu'on martèle Espace).
  overlayShownAt = mode === "result" || mode === "complete" ? performance.now() : -Infinity;
  const guarded = action => action && (() => {
    // L'écran de victoire garde le texte d'histoire le temps de le lire.
    const guard = mode === "complete" ? 4000 : OVERLAY_GUARD;
    if (performance.now() - overlayShownAt >= guard) action();
  });
  $("primary").onclick = guarded(onPrimary);
  $("secondary").hidden = !secondaryText;
  $("secondary").textContent = secondaryText ?? "";
  $("secondary").onclick = guarded(onSecondary) ?? null;
  $("overlay").hidden = false;
  $("panel-keys").hidden = true;
  if (focus) $("primary").focus({preventScroll: true});
}

const levelCount = () => room?.levels?.length ?? 1;
const levelInfo = () => room?.levels?.[level - 1] ?? {};

function createGame() {
  game = room.create({
    easy: $("assistance").checked,
    level,
    sound,
    win: levelDone,
    lose(message) {
      if (mode !== "play") return;
      mode = "result";
      resultLeft = CONTINUE_TIME;
      audio.stopMusic();
      sound("lose");
      $("pause").disabled = true;
      showOverlay("Perdu !", "Continuer ?", message, continueLabel(), start,
        "Voir un indice", () => { $("panel-text").textContent = roomHelp.get(room.id); });
    }
  });
  lastHud = [];
  refreshHud();
  game.draw(gameContext);
}

function continueLabel() {
  return "Continuer · niveau " + level + " (" + Math.max(0, Math.ceil(resultLeft)) + ")";
}

function refreshHeading() {
  const levels = levelCount();
  $("room-number").textContent = "Salle " + (Arcade.rooms.indexOf(room) + 1) + " · " + room.genre
    + (levels > 1 && mode !== "title" ? " · Niveau " + level + " / " + levels : "");
  $("room-title").textContent = room.title;
}

// L'écran d'accueil du jeu : il reste affiché jusqu'à ce qu'un joueur appuie sur Espace.
function titleScreen(next) {
  room = next;
  mode = "title";
  level = 1;
  titleTime = 0;
  confetti = [];
  game = null;
  keyboard.clear();
  audio.stopMusic();
  $("home").hidden = true;
  $("station").hidden = false;
  $("controls").textContent = room.controls;
  $("pause").disabled = true;
  $("hud").hidden = true;
  $("overlay").hidden = true;
  $("games").hidden = false;
  refreshHeading();
  document.activeElement?.blur();
}

// Lance (ou relance, après « Continuer ») le niveau en cours.
function start() {
  keyboard.clear();
  audio.unlock();
  // Une salle ou un niveau qui a sa propre ouverture (écran « VS », feux de départ) saute le 3-2-1.
  const ownIntro = levelInfo().ownIntro ?? room.ownIntro;
  mode = ownIntro ? "play" : "ready";
  readyTime = ownIntro ? 0 : READY;
  lastCount = -1;
  confetti = [];
  $("overlay").hidden = true;
  $("games").hidden = true;
  $("hud").hidden = false;
  $("pause").disabled = false;
  $("pause").textContent = "Pause";
  document.activeElement?.blur();
  refreshHeading();
  createGame();
  playMusic();
}

// Niveau réussi : écran « Niveau suivant », ou victoire finale au dernier niveau.
function levelDone() {
  if (mode !== "play") return;
  if (level >= levelCount()) {
    completed();
    return;
  }
  mode = "levelup";
  levelTime = 0;
  $("overlay").hidden = true;
  $("pause").disabled = true;
  audio.stopMusic();
  sound("win");
  launchConfetti();
}

function drawLevelUp(ctx, dt) {
  levelTime += dt;
  drawConfetti(ctx, dt);
  const t = levelTime;
  ctx.fillStyle = "#0d1326" + (t < .3 ? "55" : "aa");
  ctx.fillRect(0, 0, Arcade.width, Arcade.height);
  const pop = Math.min(1, t / .35);
  ctx.save();
  ctx.translate(Arcade.width / 2, 200);
  ctx.scale(.5 + pop * .5, .5 + pop * .5);
  Arcade.outlined(ctx, "NIVEAU " + level + " RÉUSSI !", 0, -80, 34, "#9ff0b0", "#0d1326");
  Arcade.shiny(ctx, "NIVEAU " + (level + 1), 0, 10, 104, room.color, { shine: t * 1.2 - .4 });
  ctx.restore();
  const next = room.levels[level];
  if (next?.name && t > .4) Arcade.outlined(ctx, next.name, Arcade.width / 2, 300, 32, "#fff4dc", "#0d1326");
  if (t > .9) Arcade.outlined(ctx, "Prépare-toi…", Arcade.width / 2, 360, 22, "#ffe9a8", "#0d1326");
  if (t >= LEVEL_PAUSE) {
    level += 1;
    start();
  }
}

function playMusic() {
  if (audio.mode === "all") audio.music(room.music ?? room.id);
  else audio.stopMusic();
}

// Transition d'entrée façon années 90 : des bandes diagonales qui s'ouvrent sur le jeu.
function drawWipe(ctx, elapsed) {
  const t = elapsed / .45;
  if (t >= 1) return;
  const ease = t * t * (3 - 2 * t);
  ctx.save();
  ctx.fillStyle = "#120d24";
  const bands = 8, w = Arcade.width + Arcade.height;
  for (let i = 0; i < bands; i++) {
    const offset = (i % 2 ? 1 : -1) * ease * w;
    const y = i * Arcade.height / bands;
    ctx.beginPath();
    ctx.moveTo(offset - 60, y);
    ctx.lineTo(offset + Arcade.width + 60, y);
    ctx.lineTo(offset + Arcade.width, y + Arcade.height / bands + 1);
    ctx.lineTo(offset - 120, y + Arcade.height / bands + 1);
    ctx.fill();
  }
  ctx.restore();
}

// « Prêt ? 3 2 1 Partez ! » dessiné par-dessus la première image du jeu.
function drawCountdown(ctx) {
  const elapsed = READY - readyTime;
  const index = Math.min(3, Math.floor(elapsed / .55));
  const phase = (elapsed - index * .55) / .55;
  const count = 3 - index;
  if (index !== lastCount) {
    lastCount = index;
    sound(count > 0 ? "tick" : "go");
  }
  ctx.fillStyle = count > 0 ? "#0d132666" : "#0d132622";
  ctx.fillRect(0, 0, Arcade.width, Arcade.height);
  const scale = count > 0 ? 1.45 - Math.min(1, phase * 4) * .45 : 1 + phase * .25;
  ctx.save();
  ctx.translate(Arcade.width / 2, Arcade.height / 2);
  ctx.scale(scale, scale);
  Arcade.shiny(ctx, count > 0 ? String(count) : "PARTEZ !", 0, 0, count > 0 ? 120 : 92, count > 0 ? ["#e8202a", "#ff7a00", "#ffc400"][3 - count] : "#ffd23f", { shine: elapsed * 2 });
  ctx.restore();
  drawWipe(ctx, elapsed);
  const goal = levelInfo().goal ?? room.goal;
  if (goal) {
    Arcade.box(ctx, 180, 322, 600, 60, "#141a33ee", 14);
    Arcade.outlined(ctx, goal, Arcade.width / 2, 352, 28, "#ffe9a8");
  }
}

function launchConfetti() {
  const colors = ["#ffd45e", "#ff7aa8", "#7fe3d0", "#a98bff", "#fff4dc", "#ff9d5c"];
  confetti = Array.from({ length: 90 }, (_, i) => ({
    x: Math.random() * Arcade.width, y: -20 - Math.random() * 260,
    vx: (Math.random() - .5) * 60, vy: 120 + Math.random() * 140,
    size: 6 + Math.random() * 7, spin: Math.random() * 6, color: colors[i % colors.length]
  }));
}

function drawConfetti(ctx, dt) {
  game.draw(ctx);
  for (const piece of confetti) {
    piece.x += piece.vx * dt;
    piece.y += piece.vy * dt;
    piece.spin += dt * 7;
    ctx.save();
    ctx.translate(piece.x, piece.y);
    ctx.rotate(piece.spin);
    ctx.fillStyle = piece.color;
    ctx.fillRect(-piece.size / 2, -piece.size / 4, piece.size, piece.size / 2);
    ctx.restore();
  }
  confetti = confetti.filter(piece => piece.y < Arcade.height + 20);
}

function completed() {
  if (mode === "complete") return;
  mode = "complete";
  resultLeft = WIN_TIME;
  found.add(room.id);
  document.querySelector('[data-room="' + room.id + '"] small').textContent = "Salle " + (Arcade.rooms.indexOf(room) + 1) + " · Réussie";
  $("pause").disabled = true;
  $("hud").hidden = true;
  audio.stopMusic();
  sound("win");
  launchConfetti();
  const last = Arcade.rooms.indexOf(room) === Arcade.rooms.length - 1;
  showOverlay(levelCount() > 1 ? "Tous les niveaux réussis !" : "Épreuve réussie", last ? "Mica est libre !" : "Bravo !", room.success,
    "Joueur suivant", () => titleScreen(room));
}

function home() {
  mode = "home";
  audio.stopMusic();
  room = null;
  game = null;
  keyboard.clear();
  $("games").hidden = true;
  $("overlay").hidden = true;
  $("station").hidden = true;
  $("home").hidden = false;
  const cards = [...document.querySelectorAll(".mission")];
  const next = cards.find(card => !found.has(card.dataset.room)) ?? cards[0];
  next.focus({preventScroll: true});
}

function togglePause() {
  if (mode === "play" || mode === "ready") {
    keyboard.clear();
    mode = "paused";
    audio.stopMusic();
    $("pause").textContent = "Reprendre";
    showOverlay("Partie en pause", "On reprend ?", "L’équipe peut changer de pilote avant de reprendre.", "Reprendre", togglePause,
      "Voir un indice", () => { $("panel-text").textContent = roomHelp.get(room.id); });
  } else if (mode === "paused") {
    // Une pause pendant le compte à rebours le reprend du début.
    if (readyTime > 0) {
      readyTime = READY;
      lastCount = -1;
      mode = "ready";
    } else mode = "play";
    playMusic();
    $("overlay").hidden = true;
    $("pause").textContent = "Pause";
    document.activeElement?.blur();
  }
}

function showAdmin() {
  if (mode === "play" || mode === "ready") togglePause();
  const playing = ["play", "ready", "paused"].includes(mode);
  $("restart").hidden = !room || mode === "home";
  $("skip").hidden = !playing;
  $("admin").showModal();
}

function refreshHud() {
  const values = game.hud();
  if (values.length === lastHud.length && values.every((value, i) => value === lastHud[i])) return;
  lastHud = values;
  $("hud").classList.toggle("empty", !values.length);
  $("hud").replaceChildren(...values.map(value => {
    const span = document.createElement("span");
    span.textContent = value;
    return span;
  }));
}

function readInput() {
  const controller = Array.from(navigator.getGamepads?.() ?? []).find(pad => pad?.connected);
  const current = new Set([...keyboard, ...tapped]);
  tapped.clear();
  const axis = (value = 0) => Math.abs(value) > .25 ? Math.sign(value) : 0;
  const leftRight = axis(controller?.axes[0]);
  const upDown = axis(controller?.axes[1]);
  if (leftRight < 0 || controller?.buttons[14]?.pressed) current.add("left");
  if (leftRight > 0 || controller?.buttons[15]?.pressed) current.add("right");
  if (upDown < 0 || controller?.buttons[12]?.pressed) current.add("up");
  if (upDown > 0 || controller?.buttons[13]?.pressed) current.add("down");
  if (controller?.buttons[0]?.pressed) current.add("action");
  if (room?.id === "course" && controller?.buttons[2]?.pressed) current.add("throw");
  // On bascule l'affichage sur la manette seulement quand on appuie vraiment dessus (pas si le stick dérive).
  const padActive = Boolean(controller && (Math.abs(controller.axes[0] ?? 0) > .6 || Math.abs(controller.axes[1] ?? 0) > .6
    || controller.buttons.some(button => button.pressed)));
  if (padActive && !padWasActive) {
    setDevice("pad");
    audio.unlock();
  }
  padWasActive = padActive;
  const pause = Boolean(controller?.buttons[9]?.pressed);
  const previous = oldInput;
  const pressed = key => current.has(key) && !previous.has(key);
  const axisFromKeys = (negative, positive) => Number(current.has(positive)) - Number(current.has(negative));
  return { current, pressed, pause, keyboardAction: current.has("action") && !controller?.buttons[0]?.pressed, x: axisFromKeys("left", "right"), y: axisFromKeys("up", "down"),
    down: key => current.has(key) };
}

function frame(now) {
  const dt = lastTime === undefined ? 0 : Math.min(.05, (now - lastTime) / 1000);
  lastTime = now;
  const input = readInput();
  if (!$("admin").open && input.pause && !pauseHeld) togglePause();
  pauseHeld = input.pause;
  const primaryController = input.pressed("action") && !keyboard.has("action") && !input.keyboardAction;
  oldInput = input.current;
  if (mode === "title" && !$("admin").open) {
    titleTime += dt;
    Arcade.drawTitle(gameContext, room, titleTime, { number: Arcade.rooms.indexOf(room) + 1, levels: levelCount() });
    if (titleTime > TITLE_GUARD && (input.pressed("action") || primaryController)) {
      // ?test&niveau=2 : les tests peuvent commencer directement à un niveau.
      level = params.has("test") ? Math.min(levelCount(), Math.max(1, Number(params.get("niveau")) || 1)) : 1;
      sound("select");
      start();
    }
  } else if (mode === "levelup" && !$("admin").open) {
    drawLevelUp(gameContext, dt);
  } else if (mode === "home" && !$("admin").open) {
    const cards = [...document.querySelectorAll(".mission")];
    const focused = cards.indexOf(document.activeElement);
    const step = Number(input.pressed("right") || input.pressed("down"))
      - Number(input.pressed("left") || input.pressed("up"));
    if (step) cards[focused < 0 ? 0 : (focused + step + cards.length) % cards.length].focus({preventScroll: true});
    if (primaryController) cards[focused < 0 ? 0 : focused].click();
  } else if (mode === "ready" && !$("admin").open) {
    readyTime -= dt;
    game.draw(gameContext);
    if (readyTime <= 0) mode = "play";
    else drawCountdown(gameContext);
  } else if (!$("admin").open && mode !== "play" && primaryController) {
    $("primary").click();
    oldInput = input.current;
  } else if (mode === "play" && !$("admin").open) {
    game.update(dt, input);
    game.draw(gameContext);
    if (mode === "play") refreshHud();
  }
  if (mode === "complete" && confetti.length) drawConfetti(gameContext, dt);
  // Fin de partie : sans personne aux commandes, la borne revient seule à l'écran titre.
  if ((mode === "result" || mode === "complete") && !$("admin").open) {
    resultLeft -= dt;
    if (mode === "result") $("primary").textContent = continueLabel();
    if (resultLeft <= 0) titleScreen(room);
  }
  requestAnimationFrame(frame);
}

for (const [index, item] of Arcade.rooms.entries()) {
  const card = document.createElement("button");
  card.type = "button";
  card.className = "mission";
  card.dataset.room = item.id;
  card.style.setProperty("--card", item.color);
  const preview = document.createElement("canvas");
  preview.width = 480;
  preview.height = 250;
  preview.setAttribute("aria-hidden", "true");
  const context = preview.getContext("2d", { alpha: false });
  context.scale(.5, .5);
  item.create({easy: false, sound() {}, win() {}, lose() {}}).draw(context, true);
  const copy = document.createElement("span");
  copy.className = "mission-copy";
  const meta = document.createElement("small");
  meta.textContent = "Salle " + (index + 1) + " · " + item.genre;
  const title = document.createElement("strong");
  title.textContent = item.title;
  copy.append(meta, title);
  card.append(preview, copy);
  card.addEventListener("click", () => titleScreen(item));
  $("missions").append(card);
}

window.addEventListener("keydown", event => {
  setDevice("keys");
  audio.unlock();
  if (mode === "home" || $("admin").open) return;
  if (event.code === "Escape" || event.code === "KeyP") {
    if (!event.repeat) togglePause();
    return;
  }
  const action = keyMap.get(event.code);
  if (!action || !["play", "ready", "title"].includes(mode) || event.target.closest("button, a")) return;
  if (action === "throw" && room.id !== "course") return;
  event.preventDefault();
  keyboard.add(action);
  tapped.add(action);
});
window.addEventListener("keyup", event => keyboard.delete(keyMap.get(event.code)));
window.addEventListener("blur", () => {
  keyboard.clear();
  if (mode === "play" || mode === "ready") togglePause();
});
window.addEventListener("pointerdown", () => audio.unlock());
$("pause").onclick = togglePause;
$("games").onclick = home;
$("home-admin").onclick = showAdmin;
$("room-admin").onclick = showAdmin;
$("restart").onclick = () => {
  $("admin").close();
  if (room) titleScreen(room);
};
$("skip").onclick = () => {
  $("admin").close();
  if (mode === "paused" || mode === "ready") mode = "play";
  levelDone();
};
function refreshSoundButton() {
  $("sound").textContent = soundLabels[audio.mode];
  $("sound").setAttribute("aria-pressed", String(audio.mode !== "off"));
}
$("sound").onclick = () => {
  const order = ["all", "sfx", "off"];
  audio.unlock();
  audio.setMode(order[(order.indexOf(audio.mode) + 1) % order.length]);
  if (mode === "play" || mode === "ready") playMusic();
  else audio.stopMusic();
  refreshSoundButton();
  sound("select");
  $("sound").blur();
};
refreshSoundButton();
$("fullscreen").hidden = !document.fullscreenEnabled;
$("fullscreen").onclick = async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  } catch {
    $("fullscreen").textContent = "Plein écran indisponible";
  } finally {
    $("fullscreen").blur();
  }
};
function refreshSize() {
  document.body.classList.toggle("big", Boolean(fixedRoom || document.fullscreenElement));
}
refreshSize();
document.addEventListener("fullscreenchange", () => {
  refreshSize();
  $("fullscreen").textContent = document.fullscreenElement ? "Quitter le plein écran" : "Plein écran";
});
if (fixedRoom) {
  document.querySelector(".brand").removeAttribute("href");
  titleScreen(fixedRoom);
}
if (params.has("test")) {
  window.mica = { get game() { return game; }, get room() { return room; }, get mode() { return mode; }, get level() { return level; } };
}
requestAnimationFrame(frame);
