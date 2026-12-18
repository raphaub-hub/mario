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
let room, game, mode = "home", lastTime, lastHud = [], rotationEnd = 0;
let pauseHeld = false, readyTime = 0, lastCount = 0, confetti = [], overlayShownAt = 0;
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
    // En mode kiosque, l'écran de réussite garde le texte d'histoire plus longtemps.
    const guard = fixedRoom && mode === "complete" ? 5000 : OVERLAY_GUARD;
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

function createGame() {
  game = room.create({
    easy: $("assistance").checked,
    sound,
    win: completed,
    lose(message) {
      mode = "result";
      audio.stopMusic();
      sound("lose");
      $("pause").disabled = true;
      showOverlay("Fin de partie", "On réessaie ?", message, "Réessayer", start,
        "Voir un indice", () => { $("panel-text").textContent = roomHelp.get(room.id); });
    }
  });
  lastHud = [];
  refreshHud();
  game.draw(gameContext);
}

function briefing(next, focus = true) {
  room = next;
  mode = "brief";
  rotationEnd = 0;
  $("home").hidden = true;
  $("station").hidden = false;
  $("room-number").textContent = "Salle " + (Arcade.rooms.indexOf(room) + 1) + " / 4 · " + room.genre;
  $("room-title").textContent = room.title;
  $("controls").textContent = room.controls;
  $("back").hidden = Boolean(fixedRoom);
  $("pause").disabled = true;
  $("hud").hidden = true;
  createGame();
  showOverlay("Objectif", room.title, room.briefing, "Jouer", start, "Indice",
    () => { $("panel-text").textContent = roomHelp.get(room.id); }, focus);
  showKeys(room.keys);
  refreshTimer();
}

// Les commandes du briefing, dessinées comme de vraies touches.
function showKeys(list = []) {
  const holder = $("panel-keys");
  holder.replaceChildren(...list.map(([keys, words]) => {
    const row = document.createElement("span");
    row.className = "key-row";
    for (const key of keys.split(" ")) {
      const cap = document.createElement("kbd");
      cap.textContent = Arcade.device === "pad" ? ({ Espace: "A", L: "X" })[key] ?? key : key;
      if (key.length > 1) cap.className = "wide";
      row.append(cap);
    }
    const text = document.createElement("span");
    text.textContent = words;
    row.append(text);
    return row;
  }));
  holder.hidden = !list.length;
}

function start() {
  keyboard.clear();
  audio.unlock();
  // Une salle qui a sa propre ouverture (écran « VS » du duel) saute le 3-2-1.
  mode = room.ownIntro ? "play" : "ready";
  readyTime = room.ownIntro ? 0 : READY;
  lastCount = -1;
  confetti = [];
  if (!rotationEnd) rotationEnd = Date.now() + 12 * 60 * 1000;
  $("overlay").hidden = true;
  $("hud").hidden = false;
  $("pause").disabled = false;
  $("pause").textContent = "Pause";
  document.activeElement?.blur();
  createGame();
  playMusic();
  refreshTimer();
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
  Arcade.shiny(ctx, count > 0 ? String(count) : "PARTEZ !", 0, 0, count > 0 ? 120 : 92, count > 0 ? ["#ff5d5d", "#ffb23f", "#7fe36a"][3 - count] : "#ffd23f", { shine: elapsed * 2 });
  ctx.restore();
  drawWipe(ctx, elapsed);
  if (room.goal) {
    Arcade.box(ctx, 180, 322, 600, 60, "#141a33ee", 14);
    Arcade.outlined(ctx, room.goal, Arcade.width / 2, 352, 28, "#ffe9a8");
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
  found.add(room.id);
  document.querySelector('[data-room="' + room.id + '"] small').textContent = "Salle " + (Arcade.rooms.indexOf(room) + 1) + " · Réussie";
  $("pause").disabled = true;
  $("hud").hidden = true;
  audio.stopMusic();
  sound("win");
  launchConfetti();
  const next = Arcade.rooms[Arcade.rooms.indexOf(room) + 1];
  if (!fixedRoom && next) {
    showOverlay("Épreuve réussie", "Bravo, équipe !", room.success, "Salle suivante", () => briefing(next), "Rejouer", start);
  } else if (fixedRoom) {
    showOverlay("Épreuve réussie", next ? "Bravo, équipe !" : "Mica est libre !", room.success, "Équipe suivante", () => briefing(room), "Rejouer", start);
  } else {
    showOverlay("Mission terminée", "Mica est libre !", room.success, "Retour aux salles", home, "Rejouer", start);
  }
}

function home() {
  mode = "home";
  audio.stopMusic();
  room = null;
  game = null;
  rotationEnd = 0;
  keyboard.clear();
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
  $("restart").hidden = !room;
  $("skip").hidden = !room || mode === "complete";
  $("reset-timer").hidden = !room;
  $("admin").showModal();
}

function refreshTimer() {
  const remaining = Math.max(0, Math.ceil((rotationEnd - Date.now()) / 1000));
  const formatted = Math.floor(remaining / 60) + ":" + String(remaining % 60).padStart(2, "0");
  $("rotation").textContent = rotationEnd ? "Rotation · " + formatted : "";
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
  if (mode === "home" && !$("admin").open) {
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
  card.addEventListener("click", () => briefing(item));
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
  if (!action || (mode !== "play" && mode !== "ready") || event.target.closest("button, a")) return;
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
$("back").onclick = home;
$("home-admin").onclick = showAdmin;
$("room-admin").onclick = showAdmin;
$("restart").onclick = () => {
  $("admin").close();
  start();
};
$("skip").onclick = () => {
  $("admin").close();
  completed();
};
$("reset-timer").onclick = () => {
  rotationEnd = Date.now() + 12 * 60 * 1000;
  refreshTimer();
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
  briefing(fixedRoom);
}
if (params.has("test")) {
  window.mica = { get game() { return game; }, get room() { return room; }, get mode() { return mode; } };
}
setInterval(refreshTimer, 500);
requestAnimationFrame(frame);
