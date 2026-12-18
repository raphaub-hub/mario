"use strict";

Arcade.createStartPath = function createStartPath(api, onFinish) {
  const { box, circle, clamp, mushroom, polygon } = Arcade;
  const ground = 411;
  const gate = 1700;
  const pipeX = 790;
  const player = { x: 85, y: ground, vy: 0, facing: 1, grounded: true, running: false, stride: 0 };
  const platforms = [
    { x: 281, y: 337, w: 138 },
    { x: 483, y: 288, w: 120 },
    { x: 653, y: 333, w: 112 },
    { x: 1066, y: 342, w: 132 },
    { x: 1240, y: 291, w: 120 },
    { x: 1420, y: 335, w: 123 }
  ];
  const coins = [
    [205, 369], [322, 304], [380, 304], [550, 255], [702, 300],
    [960, 371], [1133, 309], [1295, 258], [1482, 302]
  ].map(([x, y]) => ({ x, y, found: false }));
  const bonus = [180, 254, 328, 402, 476, 550, 624, 698].map(x => ({ x, found: false }));
  const monsters = [
    { center: 416, base: ground, range: 37, pace: 2.45, phase: .8, width: 20, height: 33, species: "spore", coat: "#e19268" },
    { center: 961, base: ground, range: 55, pace: 2.4, phase: 0, width: 23, height: 37, species: "mote", coat: "#be78a2" },
    { center: 1130, base: platforms[3].y, range: 31, pace: 3.2, phase: 2.1, width: 16, height: 28, species: "spore", coat: "#7cc9a5" },
    { center: 1310, base: 258, range: 48, pace: 2.1, phase: 1.5, width: 20, height: 27, species: "glider", coat: "#e5ba69" },
    { center: 1495, base: ground, range: 54, pace: 1.83, phase: 1.7, width: 26, height: 41, species: "beetle", coat: "#738cc9" }
  ].map(monster => ({ ...monster, x: monster.center, y: monster.base, active: true, poof: 0, squash: 0 }));
  const flag = { x: 628, reached: false };
  const maxHearts = api.easy ? 5 : 3;
  const fx = Arcade.createFx();
  let elapsed = 0, secret = false, savedX = 0, count = 0;
  let hearts = maxHearts, hurt = 0, invulnerable = 0, knockback = 0, respawn = 0, lostHeart = 0;
  let coyote = 0, jumpBuffer = 0, checkpoint = 85, stomped = 0, wasGrounded = true, squash = 0, counterBump = 0;
  // Pièces qui s'envolent d'un monstre écrasé vers le compteur (coordonnées d'écran).
  const flyers = [];

  function collect(coin, x, y) {
    coin.found = true;
    count += 1;
    api.sound("coin");
    fx.burst(x, y, { count: 6, colors: ["#fff3a0", "#ffd367"], speed: 120, gravity: 0, size: 4, life: .35 });
    fx.popup(x, y - 18, "+1", { color: "#ffe27a", size: 22, life: .7, rise: 40 });
  }

  function hurtPlayer(monster) {
    hearts -= 1;
    lostHeart = .7;
    hurt = .45;
    invulnerable = 1.7;
    knockback = (Math.sign(player.x - monster.x) || -player.facing) * (api.easy ? 220 : 300);
    player.vy = -300;
    player.grounded = false;
    fx.hitstop(.1);
    fx.shake(9, .25);
    fx.flash("#ff2244", .18);
    fx.burst(player.x, player.y - 30, { count: 14, colors: ["#ff5470", "#ffffff", "#ffb3c0"], speed: 260, shape: "star", size: 6 });
    fx.popup(player.x, player.y - 78, "AÏE !", { key: "sacha", color: "#ff6b7f", size: 34 });
    api.sound("hurt");
    if (hearts <= 0) {
      respawn = 1.4;
      fx.banner("OUPS !", { sub: "On repart du drapeau", life: 1.4, color: "#ff9fb0" });
      api.sound("bigHurt");
    }
  }

  function revive() {
    player.x = checkpoint;
    player.y = ground;
    player.vy = 0;
    knockback = 0;
    hearts = maxHearts;
    invulnerable = 1.4;
    hurt = 0;
    fx.burst(player.x, ground - 30, { count: 16, colors: ["#fff3a0", "#ffffff", "#a8f0ff"], speed: 200, shape: "star", gravity: 0 });
    api.sound("power");
  }

  // Pièce qui tourne sur elle-même, avec un éclat qui passe.
  function drawCoin(ctx, x, y) {
    const turn = Math.cos(elapsed * 5 + x * .05);
    const w = Math.max(.18, Math.abs(turn));
    circle(ctx, x, y + 18, 9 * w + 3, 3, "#23495140");
    circle(ctx, x, y, 13 * w + 1.5, 16, "#a85a26");
    const face = ctx.createLinearGradient(x - 12 * w, y - 14, x + 12 * w, y + 14);
    face.addColorStop(0, "#fff3b0");
    face.addColorStop(.45, "#ffd23f");
    face.addColorStop(1, "#e08a1e");
    circle(ctx, x, y - 1, 11 * w, 14, face);
    if (w > .45) box(ctx, x - 2 * w, y - 9, 4 * w, 16, turn > 0 ? "#fff6c8" : "#c9731f", 2);
    if (Math.sin(elapsed * 3 + x) > .92) Arcade.star(ctx, x + 8, y - 12, 5, "#ffffff");
  }

  function drawHero(ctx) {
    const { x, y, facing, grounded, running, stride } = player;
    if (respawn > 0 && respawn < .35) return;
    circle(ctx, x, grounded ? y + 1 : Math.min(ground, y + 7), grounded ? 20 : 13, 4, "#23495160");
    if (invulnerable > 0 && hurt <= 0 && Math.floor(invulnerable * 12) % 2) return;
    const pose = hurt > 0 || respawn > 0 ? "hurt" : !grounded ? "jump" : running ? "run" : "idle";
    // Étiré en montant, tassé à l'atterrissage : le saut a du ressort.
    const sx = squash > 0 ? 1 + squash * 1.4 : !grounded && player.vy < -200 ? .9 : 1;
    const sy = squash > 0 ? 1 - squash * 1.4 : !grounded && player.vy < -200 ? 1.1 : 1;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(sx, sy);
    ctx.translate(-x, -y);
    Arcade.drawSacha(ctx, x, y, { facing, pose, stride, tint: hurt > 0 && Math.floor(hurt * 20) % 2 ? "#ffd0d6" : null });
    ctx.restore();
  }

  function drawMonster(ctx, monster) {
    const { x, width, height, species, coat, active, poof } = monster;
    const base = monster.y;
    const file = { spore: "monstre-spore.png", mote: "monstre-plumeau.png", glider: "monstre-planeur.png", beetle: "monstre-scarabee.png" }[species];
    const look = height * 1.45;
    if (!active && monster.squash > 0 && Arcade.spriteImage(file)) {
      // Écrasé : l'image s'aplatit d'un coup avant de disparaître.
      ctx.save();
      ctx.translate(x, base);
      ctx.scale(1.35, .32);
      Arcade.drawSprite(ctx, file, 0, 0, look);
      ctx.restore();
      return;
    }
    if (active && Arcade.spriteImage(file)) {
      // Image tournée vers la gauche : retournée quand le monstre part à droite.
      const heading = Math.cos(elapsed * monster.pace + monster.phase);
      const hop = Math.abs(Math.sin(elapsed * 13 + monster.phase)) * 2.5;
      if (species !== "glider") circle(ctx, x, base, width * 1.19, 5, "#25563e60");
      Arcade.drawSprite(ctx, file, x, base - hop, look, { flip: heading > 0 });
      return;
    }
    if (!active) {
      if (monster.squash > 0) {
        // Écrasé : tout plat, les yeux en croix, juste avant de disparaître.
        circle(ctx, x, base - 5, width * 1.35, 7, "#31405a");
        circle(ctx, x, base - 6, width * 1.25, 5.5, coat);
        ctx.strokeStyle = "#fff6d8";
        ctx.lineWidth = 2;
        for (const dx of [-6, 6]) {
          ctx.beginPath();
          ctx.moveTo(x + dx - 3, base - 9); ctx.lineTo(x + dx + 3, base - 3);
          ctx.moveTo(x + dx + 3, base - 9); ctx.lineTo(x + dx - 3, base - 3);
          ctx.stroke();
        }
        return;
      }
      if (poof > 0) {
        const rise = (1 - poof / .36) * 17;
        for (const [dx, dy] of [[-12, 3], [0, -7], [12, 2]]) {
          Arcade.star(ctx, x + dx, base - height + dy - rise, 3 + poof * 10, "#fff09a");
        }
      }
      return;
    }
    const step = Math.sin(elapsed * 13 + monster.phase) * 4;
    const bounce = Math.abs(step) * .55;
    const centerY = base - height * .48 - bounce;
    const ink = "#31405a";
    if (species === "glider") {
      const flap = Math.sin(elapsed * 17) * 7;
      circle(ctx, x - 16, centerY - 5 + flap, 13, 9, "#a2e3da");
      circle(ctx, x + 16, centerY - 5 + flap, 13, 9, "#a2e3da");
      circle(ctx, x, centerY, width * .77, height * .44, ink);
      circle(ctx, x, centerY - 2, width * .69, height * .4, coat);
    } else {
      circle(ctx, x, base, width * 1.19, 5, "#25563e60");
      box(ctx, x - width * .83 + step, base - 10, width * .62, 10, ink, 4);
      box(ctx, x + width * .17 - step, base - 10, width * .62, 10, ink, 4);
    }

    if (species === "beetle") {
      circle(ctx, x - 4, centerY - 5, width, height * .48, ink);
      circle(ctx, x - 6, centerY - 7, width * .91, height * .42, coat);
      circle(ctx, x + width * .51, centerY + 1, width * .5, height * .30, "#bdd6e8");
      box(ctx, x - width * .6, centerY - height * .44, width * .66, 3, "#b2cbf4", 2);
    } else if (species !== "glider") {
      circle(ctx, x, centerY, width, height * .47, ink);
      circle(ctx, x, centerY - 2, width - 2, height * .44, coat);
      if (species === "mote") {
        polygon(ctx, [[x-width*.78,centerY-9],[x-width*.62,centerY-height*.63],[x-width*.17,centerY-12]], coat);
        polygon(ctx, [[x+width*.78,centerY-9],[x+width*.62,centerY-height*.63],[x+width*.17,centerY-12]], coat);
      } else {
        circle(ctx, x - width * .24, centerY - height * .35, width * .41, 5, "#fff0bc");
        circle(ctx, x + width * .49, centerY - height * .22, width * .17, 3.5, "#fff0bc");
      }
    }

    const eyeShift = species === "beetle" ? 11 : 2;
    for (const dx of [-5, 6]) {
      circle(ctx, x + eyeShift + dx, centerY - 1, 3.6, 4.7, "#fff6d8");
      circle(ctx, x + eyeShift + dx + 1, centerY, 1.7, 2.7, ink);
    }
    // Sourcils froncés : ce sont des méchants, on les reconnaît tout de suite.
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2.4;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(x + eyeShift - 9, centerY - 9); ctx.lineTo(x + eyeShift - 2, centerY - 6);
    ctx.moveTo(x + eyeShift + 10, centerY - 9); ctx.lineTo(x + eyeShift + 3, centerY - 6);
    ctx.stroke();
  }

  function updateMonsters(dt, previousY) {
    for (const monster of monsters) {
      monster.poof = Math.max(0, monster.poof - dt);
      if (monster.squash > 0) {
        monster.squash = Math.max(0, monster.squash - dt);
        if (!monster.squash) monster.poof = .36;
      }
      if (!monster.active) continue;
      monster.x = monster.center + Math.sin(elapsed * monster.pace + monster.phase) * monster.range;
      monster.y = monster.base + (monster.species === "glider" ? Math.sin(elapsed * 3.4) * 12 : 0);
      const top = monster.y - monster.height;
      if (Math.abs(player.x - monster.x) >= monster.width + 9 || player.y < top || player.y - 36 >= monster.y) continue;
      // Écraser : on arrive par-dessus en tombant (avec un peu de marge pour les petites mains).
      if (previousY <= top + 12 && player.vy > 0) {
        monster.active = false;
        monster.squash = .28;
        player.y = top;
        player.vy = -360;
        player.grounded = false;
        stomped += 1;
        fx.hitstop(.06);
        fx.shake(4, .12);
        fx.burst(monster.x, top + 6, { count: 12, colors: ["#fff3a0", "#ffffff", monster.coat], speed: 220, size: 5 });
        fx.popup(monster.x, top - 22, stomped === 1 ? "BIEN JOUÉ !" : "POF !", { color: "#ffe27a", size: stomped === 1 ? 30 : 28 });
        const camera = clamp(player.x - 267, 0, gate - 855);
        flyers.push({ x: monster.x - camera, y: top - 10, sx: monster.x - camera, sy: top - 10, t: 0 });
        api.sound("stomp");
      } else if (invulnerable <= 0 && respawn <= 0) {
        hurtPlayer(monster);
      }
    }
  }

  function drawLandscape(ctx, camera) {
    const sky = ctx.createLinearGradient(0, 0, 0, 336);
    sky.addColorStop(0, "#2a6fd8");
    sky.addColorStop(.68, "#6cc4f2");
    sky.addColorStop(1, "#fff0c8");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, 960, 500);
    // Soleil et ses rayons qui tournent doucement.
    const sunX = 820 - camera * .05, sunY = 70;
    ctx.save();
    ctx.translate(sunX, sunY);
    ctx.rotate(elapsed * .15);
    ctx.fillStyle = "#fff6c01f";
    for (let i = 0; i < 12; i++) {
      ctx.rotate(Math.PI / 6);
      ctx.beginPath();
      ctx.moveTo(0, 0); ctx.lineTo(-22, -220); ctx.lineTo(22, -220);
      ctx.fill();
    }
    ctx.restore();
    const sun = ctx.createRadialGradient(sunX - 8, sunY - 8, 4, sunX, sunY, 46);
    sun.addColorStop(0, "#fffbe0");
    sun.addColorStop(.6, "#ffe27a");
    sun.addColorStop(1, "#ffe27a00");
    circle(ctx, sunX, sunY, 46, 46, sun);

    for (const [worldX, y, size] of [[115, 87, 67], [416, 59, 48], [761, 89, 84], [1088, 63, 54], [1220, 96, 43]]) {
      const x = worldX - camera * .27;
      const tint = ctx.createLinearGradient(0, y - size * .5, 0, y + size * .5);
      tint.addColorStop(0, "#fffef3");
      tint.addColorStop(.62, "#f5feff");
      tint.addColorStop(1, "#a4e0ef");
      circle(ctx, x + 5, y + size * .27, size * 1.02, size * .25, "#62bbe65e");
      ctx.fillStyle = tint;
      ctx.beginPath();
      for (const [dx, dy, rx, ry] of [[-.58,.12,.43,.27],[-.3,-.06,.40,.37],[.09,-.19,.43,.43],[.47,-.02,.37,.36],[.7,.16,.34,.25]]) {
        const cy = y + size * dy;
        ctx.moveTo(x + size * (dx + rx), cy);
        ctx.ellipse(x + size * dx, cy, size * rx, size * ry, 0, 0, Math.PI * 2);
      }
      ctx.fill();
    }

    for (const [worldX, width, height, crest, shade] of [
      [75,146,153,"#b3c0f4","#7a8ad2"], [291,139,200,"#a8b7f0","#6c7dcb"],
      [586,171,234,"#bcc6f6","#8090d6"], [849,151,206,"#aab8f0","#7083cd"],
      [1040,176,248,"#b6c2f4","#7888d2"], [1237,169,207,"#a6b5ef","#6b7cca"]
    ]) {
      const x = worldX - camera * .33;
      const y = 393;
      const tint = ctx.createLinearGradient(x - width * .62, y - height, x + width * .5, y);
      tint.addColorStop(0, crest);
      tint.addColorStop(1, shade);
      circle(ctx, x, y, width, height, tint);
      circle(ctx, x - width * .27, y - height * .73, width * .075, height * .03, "#d5fac254");
      circle(ctx, x - width * .10, y - height * .64, width * .045, height * .025, "#d5fac24a");
    }

    const banks = [
      {depth: .4, y: 312, reach: 461, phase: 205, color: "#78d46b"},
      {depth: .58, y: 351, reach: 376, phase: 37, color: "#a5eb65"},
      {depth: .75, y: 398, reach: 306, phase: 200, color: "#72c75e"}
    ];
    for (const bank of banks) {
      const offset = (camera * bank.depth + bank.phase) % bank.reach;
      ctx.beginPath();
      ctx.moveTo(-offset - bank.reach, bank.y);
      for (let x = -offset - bank.reach; x < 960; x += bank.reach) {
        ctx.bezierCurveTo(x + bank.reach * .2, bank.y - 64, x + bank.reach * .76, bank.y - 80, x + bank.reach, bank.y);
      }
      ctx.lineTo(960 + bank.reach, 500);
      ctx.lineTo(-2 * bank.reach, 500);
      ctx.closePath();
      ctx.fillStyle = bank.color;
      ctx.fill();
    }

    const bushes = [[25,379,28],[123,394,20],[248,366,24],[322,405,32],[443,377,23],[534,399,27],[674,370,32],[795,394,29],[894,360,29],[1007,399,26],[1119,375,33],[1254,389,38],[1397,373,22],[1535,393,31]];
    for (const [worldX, y, size] of bushes) {
      const x = worldX - camera * .77;
      circle(ctx, x, y + 6, size * 1.43, size * .73, "#308d5d");
      circle(ctx, x - size * .57, y, size * .61, size * .56, "#51aa65");
      circle(ctx, x + size * .10, y - size * .31, size * .84, size * .65, "#56b566");
      circle(ctx, x - size * .12, y - size * .63, size * .35, size * .14, "#b1ec7b64");
    }
  }

  function drawGround(ctx, left, width, cave = false) {
    const dirt = ctx.createLinearGradient(0, ground, 0, Arcade.height);
    dirt.addColorStop(0, cave ? "#695064" : "#b06a40");
    dirt.addColorStop(1, cave ? "#3d344e" : "#8a4734");
    box(ctx, left, ground, width, Arcade.height - ground, dirt, 0);
    for (let band = 0; band < 4; band++) {
      const y = ground + 19 + band * 19;
      const first = Math.floor(left / 84) * 84;
      ctx.beginPath();
      ctx.moveTo(first, y);
      for (let x = first; x < left + width; x += 84) {
        ctx.bezierCurveTo(x + 18, y - 10, x + 27, y + 9, x + 48, y + 4);
        ctx.bezierCurveTo(x + 65, y, x + 70, y - 7, x + 84, y);
      }
      ctx.lineWidth = band % 2 ? 5 : 6;
      ctx.strokeStyle = cave ? (band % 2 ? "#99728b" : "#543c57") : (band % 2 ? "#d28a53" : "#824a35");
      ctx.stroke();
    }
    const edge = cave ? "#3f8578" : "#3e9b4c";
    const tip = cave ? "#79c39f" : "#a8eb57";
    box(ctx, left, ground, width, 14, edge, 0);
    box(ctx, left, ground, width, 5, tip, 0);
    for (let x = Math.floor(left / 22) * 22; x < left + width + 15; x += 22) {
      circle(ctx, x, ground + 9, 12, 9 + Math.round(2 * Math.sin(x)), edge);
      circle(ctx, x - 1, ground + 5, 10, 4, tip);
    }
  }

  function drawPlatform(ctx, platform) {
    const {x, y, w} = platform;
    box(ctx, x, y + 1, w, 26, "#894d38", 5);
    for (let row = 0; row < 2; row++) {
      const shift = row * 11;
      for (let bx = x + shift; bx < x + w - 3; bx += 24) {
        box(ctx, bx + 2, y + 9 + row * 8, Math.min(20, x + w - bx - 3), 6, row ? "#bb7448" : "#df9a61", 1.5);
      }
    }
    box(ctx, x, y, w, 9, "#52ad4b", 4);
    for (let sx = x + 8; sx < x + w - 4; sx += 15) {
      circle(ctx, sx, y + 5, 7, 4, "#90dc51");
    }
    box(ctx, x + 4, y, w - 8, 3, "#c8f76d", 2);
  }

  function drawConduit(ctx, x, base, size) {
    const shade = ctx.createLinearGradient(x - size / 2, 0, x + size / 2, 0);
    shade.addColorStop(0, "#2c7853");
    shade.addColorStop(.31, "#8bdc47");
    shade.addColorStop(.47, "#c7f47b");
    shade.addColorStop(.61, "#72bd47");
    shade.addColorStop(1, "#2b6748");
    circle(ctx, x, base + 1, size * .66, size * .13, "#27674186");
    box(ctx, x - size * .45, base - size * .93, size * .9, size * .95, "#1c6346", 4);
    box(ctx, x - size * .37, base - size * .9, size * .74, size * .89, shade, 3);
    box(ctx, x - size * .58, base - size * 1.05, size * 1.16, size * .36, "#1c6346", 5);
    box(ctx, x - size * .51, base - size, size * 1.02, size * .23, shade, 3);
    circle(ctx, x, base - size * 1.02, size * .52, size * .14, "#9be863");
    circle(ctx, x, base - size * 1.02, size * .43, size * .083, "#265947");
  }

  function drawSign(ctx, text, x, y, width, size) {
    box(ctx, x - width / 2, y - size * .82, width, size * 1.64, "#214c49", 9);
    ctx.font = "bold " + size + "px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#fff9e2";
    ctx.fillText(text, x, y);
  }

  return {
    update(dt, input) {
      if (fx.step(dt)) return;
      elapsed += dt;
      lostHeart = Math.max(0, lostHeart - dt);
      if (respawn > 0) {
        respawn -= dt;
        if (respawn <= 0) revive();
        return;
      }
      hurt = Math.max(0, hurt - dt);
      invulnerable = Math.max(0, invulnerable - dt);
      const control = hurt <= 0;
      const travel = control ? input.x * dt * 244 : 0;
      player.running = travel !== 0;
      if (player.running) {
        player.facing = Math.sign(travel);
        player.stride += dt * 18;
      }
      if (secret) {
        player.x = clamp(player.x + travel, 42, 920);
        for (const coin of bonus) if (!coin.found && Math.abs(coin.x - player.x) < 22) collect(coin, coin.x, 376);
        if (input.pressed("action") || input.pressed("down") || player.x >= 915) {
          player.x = savedX;
          secret = false;
          api.sound("door");
        }
        return;
      }
      player.x = clamp(player.x + travel + knockback * dt, 18, gate + 60);
      knockback -= knockback * Math.min(1, dt * 5);
      // Saut tolérant : un appui juste avant d'atterrir ou juste après avoir quitté le bord compte.
      coyote = player.grounded ? .1 : Math.max(0, coyote - dt);
      jumpBuffer = control && (input.pressed("up") || input.pressed("action")) ? .14 : Math.max(0, jumpBuffer - dt);
      if (jumpBuffer > 0 && coyote > 0) {
        player.vy = -470;
        player.grounded = false;
        coyote = jumpBuffer = 0;
        api.sound("jump");
      }
      const previousY = player.y;
      const holding = input.down("up") || input.down("action");
      player.vy += 1030 * dt * (player.vy < 0 && !holding ? 2.4 : 1);
      player.y += player.vy * dt;
      const falling = player.vy;
      player.grounded = false;
      for (const platform of platforms) {
        if (player.x >= platform.x - 4 && player.x <= platform.x + platform.w + 4 && previousY <= platform.y && player.y >= platform.y) {
          player.y = platform.y;
          player.vy = 0;
          player.grounded = true;
        }
      }
      if (player.y >= ground) {
        player.y = ground;
        player.vy = 0;
        player.grounded = true;
      }
      if (player.grounded && !wasGrounded) squash = .16;
      squash = Math.max(0, squash - dt);
      counterBump = Math.max(0, counterBump - dt);
      for (const coin of flyers) {
        coin.t += dt / .7;
        if (coin.t >= 1 && !coin.done) {
          coin.done = true;
          count += 1;
          counterBump = .3;
          api.sound("coin");
        }
      }
      for (let i = flyers.length - 1; i >= 0; i--) if (flyers[i].done) flyers.splice(i, 1);
      if (player.grounded && !wasGrounded && falling > 250) {
        fx.burst(player.x, player.y, { count: 6, colors: ["#e9f6d0", "#c9e6a8"], speed: 90, angle: -Math.PI / 2, spread: Math.PI, gravity: 200, shape: "puff", size: 4, life: .35 });
      }
      wasGrounded = player.grounded;
      for (const coin of coins) {
        if (!coin.found && Math.hypot(coin.x - player.x, coin.y - player.y + 24) < 30) collect(coin, coin.x, coin.y);
      }
      updateMonsters(dt, previousY);
      if (!flag.reached && player.x >= flag.x) {
        flag.reached = true;
        checkpoint = flag.x;
        fx.popup(flag.x, ground - 150, "DRAPEAU !", { color: "#a8f0d0", size: 28 });
        fx.burst(flag.x + 18, ground - 120, { count: 12, colors: ["#a8f0d0", "#ffffff"], speed: 180, shape: "star" });
        api.sound("pickup");
      }
      if (Math.abs(player.x - pipeX) < 38 && player.grounded && input.pressed("down")) {
        savedX = pipeX + 46;
        player.x = 90;
        secret = true;
        api.sound("door");
      }
      if (player.x >= gate + 10) onFinish();
    },
    hud() {
      return [];
    },
    debug: { player, monsters, get hearts() { return hearts; }, get respawn() { return respawn; }, get secret() { return secret; }, get count() { return count; }, get invulnerable() { return invulnerable; } },
    draw(ctx) {
      fx.begin(ctx);
      if (secret) {
        const underground = ctx.createLinearGradient(0, 0, 0, 500);
        underground.addColorStop(0, "#203451");
        underground.addColorStop(1, "#47675d");
        ctx.fillStyle = underground;
        ctx.fillRect(0, 0, 960, 500);
        for (const [x, w, h] of [[205,195,270],[480,227,308],[772,195,250]]) {
          circle(ctx, x, 415, w, h, "#42736c");
          circle(ctx, x, 416, w * .89, h * .90, "#315d62");
        }
        for (let x = 56; x <= 890; x += 116) {
          const tint = x % 3 ? "#78c397" : "#a596ce";
          circle(ctx, x, ground - 58, 46, 37, "#a9fda220");
          mushroom(ctx, x, ground + 4, 2.2, tint);
        }
        drawSign(ctx, "Galerie des pièces", 480, 152, 306, 27);
        drawGround(ctx, 0, Arcade.width, true);
        for (const coin of bonus) if (!coin.found) drawCoin(ctx, coin.x, 376);
        drawConduit(ctx, 930, ground, 48);
        drawHero(ctx);
        fx.draw(ctx);
        if (bonus.every(coin => coin.found)) Arcade.prompt(ctx, 480, 230, "down", "Sortir", { pulse: elapsed });
        fx.end(ctx);
        drawHud(ctx);
        fx.drawScreen(ctx);
        return;
      }
      const camera = clamp(player.x - 267, 0, gate - 855);
      drawLandscape(ctx, camera);
      ctx.save();
      ctx.translate(-camera, 0);
      drawGround(ctx, camera - 24, Arcade.width + 48);
      for (const platform of platforms) drawPlatform(ctx, platform);
      for (const coin of coins) if (!coin.found) drawCoin(ctx, coin.x, coin.y + Math.sin(elapsed * 4 + coin.x) * 3);
      drawConduit(ctx, pipeX, ground, 48);
      drawFlag(ctx);
      monsters.forEach(monster => drawMonster(ctx, monster));
      for (const x of [gate - 57, gate + 35]) box(ctx, x, 268, 8, 143, "#43536b");
      drawSign(ctx, "DÉPART", gate - 9, 287, 130, 23);
      for (let tile = 0; tile < 8; tile++) {
        const x = gate - 59 + tile * 12;
        box(ctx, x, 315, 12, 10, tile % 2 ? "#283849" : "#fff3cb", 0);
        box(ctx, x, 325, 12, 10, tile % 2 ? "#fff3cb" : "#283849", 0);
      }
      drawHero(ctx);
      fx.draw(ctx);
      drawHints(ctx);
      ctx.restore();
      fx.end(ctx);
      drawHud(ctx);
      fx.drawScreen(ctx);
    }
  };

  function drawFlag(ctx) {
    const { x } = flag;
    box(ctx, x - 3, ground - 150, 6, 150, "#e8e2d0", 3);
    circle(ctx, x, ground - 152, 6, 6, "#ffd367");
    const wave = Math.sin(elapsed * 6) * 4;
    polygon(ctx, [[x + 3, ground - 146], [x + 50, ground - 132 + wave], [x + 3, ground - 116]], flag.reached ? "#5fd6a8" : "#c6c1b5");
    if (flag.reached) Arcade.star(ctx, x + 20, ground - 131 + wave / 2, 6, "#ffffff");
  }

  // Consignes dans le décor, seulement quand elles servent.
  function drawHints(ctx) {
    if (respawn > 0 || invulnerable > .9) return;
    if (player.x < 190 && !stomped) {
      Arcade.prompt(ctx, player.x + 10, player.y - 95, "right", "Avance !", { pulse: elapsed });
      return;
    }
    const first = monsters[0];
    if (!stomped && first.active && first.x > player.x - 10 && first.x - player.x < 320) {
      Arcade.prompt(ctx, first.x, first.y - first.height - 52, "up", "Saute dessus !", { pulse: elapsed });
    }
    if (Math.abs(player.x - pipeX) < 90) {
      Arcade.prompt(ctx, pipeX, ground - 100, "down", "Passage secret", { pulse: elapsed, color: "#a8f0d0" });
    }
  }

  function drawHud(ctx) {
    box(ctx, 14, 12, 52 + maxHearts * 40, 48, "#1b1d36dd", 12);
    for (let i = 0; i < maxHearts; i++) {
      const full = i < hearts;
      const popping = !full && i === hearts && lostHeart > 0;
      const grow = popping ? 1 + (1 - lostHeart / .7) * .8 : 1;
      if (popping) ctx.globalAlpha = lostHeart / .7;
      Arcade.heart(ctx, 44 + i * 40, 36, 13 * grow, full || popping ? "#ff5d73" : "#4a3c52");
      ctx.globalAlpha = 1;
    }
    const cx = 80 + maxHearts * 40;
    box(ctx, cx, 12, 112, 48, "#1b1d36dd", 12);
    drawCoin(ctx, cx + 28, 36);
    const bump = 1 + Math.sin(counterBump / .3 * Math.PI) * .35;
    ctx.save();
    ctx.translate(cx + 50, 37);
    ctx.scale(bump, bump);
    Arcade.outlined(ctx, "× " + count, 0, 0, 24, counterBump ? "#ffe27a" : "#fff4dc", "#1b1d36", "left");
    ctx.restore();
    for (const coin of flyers) {
      // Trajet en cloche : la pièce saute du monstre puis file vers le compteur.
      const t = Math.min(1, coin.t);
      const x = coin.sx + (cx + 28 - coin.sx) * t;
      const y = coin.sy + (36 - coin.sy) * t - Math.sin(t * Math.PI) * 90;
      drawCoin(ctx, x, y);
    }
    if (secret) {
      box(ctx, 650, 12, 296, 48, "#1b1d36dd", 12);
      Arcade.outlined(ctx, "Salle secrète !", 798, 37, 22, "#a8f0d0", "#1b1d36");
      return;
    }
    // Progression jusqu'au départ de la course.
    const left = 600, width = 300;
    box(ctx, left - 14, 12, width + 64, 48, "#1b1d36dd", 12);
    box(ctx, left, 32, width, 10, "#3b3552", 5);
    const progress = clamp(player.x / gate, 0, 1);
    box(ctx, left, 32, width * progress, 10, "#ffc35e", 5);
    {
      const fxp = left + width * flag.x / gate;
      box(ctx, fxp - 1, 26, 3, 22, flag.reached ? "#5fd6a8" : "#8d88a0", 1);
    }
    for (let i = 0; i < 4; i++) {
      box(ctx, left + width + 8 + (i % 2) * 8, 24 + Math.floor(i / 2) * 8, 8, 8, (i === 0 || i === 3) ? "#fff3cb" : "#283849", 0);
    }
    circle(ctx, left + width * progress, 37, 9, 9, "#ef9857");
    circle(ctx, left + width * progress, 37, 5, 5, "#4c3a70");
  }
};
