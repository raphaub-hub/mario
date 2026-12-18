"use strict";

const Arcade = {
  width: 960,
  height: 500,
  rooms: [],
  clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  },
  circle(ctx, x, y, rx, ry, color) {
    if (rx <= 0 || ry <= 0) return;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
  },
  polygon(ctx, points, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    points.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
    ctx.closePath();
    ctx.fill();
  },
  label(ctx, value, x, y, size, color = "#fff4dc", align = "center") {
    ctx.font = "850 " + size + "px system-ui, sans-serif";
    ctx.textAlign = align;
    ctx.textBaseline = "middle";
    ctx.fillStyle = color;
    ctx.fillText(value, x, y);
  },
  box(ctx, x, y, w, h, color, radius = 6) {
    if (w <= 0 || h <= 0) return;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, Math.min(radius, w / 2, h / 2));
    ctx.fill();
  },
  star(ctx, x, y, radius, color) {
    const points = Array.from({length: 10}, (_, i) => {
      const angle = -Math.PI / 2 + i * Math.PI / 5;
      const r = i % 2 ? radius * .4 : radius;
      return [x + Math.cos(angle) * r, y + Math.sin(angle) * r];
    });
    this.polygon(ctx, points, color);
  },
  mushroom(ctx, x, base, scale, color) {
    const capY = base - 18 * scale;
    Arcade.box(ctx, x - 3 * scale, capY, 6 * scale, 18 * scale, "#ffdeb1", 3 * scale);
    Arcade.polygon(ctx, [[x - 16 * scale, capY], [x - 10 * scale, capY - 7 * scale],
      [x - 2 * scale, capY - 15 * scale], [x + 3 * scale, capY - 15 * scale],
      [x + 11 * scale, capY - 8 * scale], [x + 16 * scale, capY]], color);
    Arcade.box(ctx, x - 14 * scale, capY - 2 * scale, 28 * scale, 3 * scale, "#e9c5eb");
  },
  distance(a, b) {
    return Math.hypot(a.x - b.x, a.y - b.y);
  }
};

Arcade.scenery = (() => {
  const { circle, box } = Arcade;

  // theme "sunset" : même paysage au coucher du soleil (niveau 2 de la course).
  function landscape(ctx, distance = 0, theme = "day") {
    const sunset = theme === "sunset";
    const sky = ctx.createLinearGradient(0, 0, 0, 211);
    sky.addColorStop(0, sunset ? "#2c2a7c" : "#1f5fc8");
    sky.addColorStop(.6, sunset ? "#e5607a" : "#4aa8ee");
    sky.addColorStop(1, sunset ? "#ffc070" : "#ffe2b0");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, 960, 500);
    if (sunset) {
      // Gros soleil orange posé sur l'horizon.
      const glow = ctx.createRadialGradient(700, 175, 20, 700, 175, 180);
      glow.addColorStop(0, "#fff0b0cc");
      glow.addColorStop(1, "#ffb06000");
      ctx.fillStyle = glow;
      ctx.fillRect(520, 0, 360, 360);
      circle(ctx, 700, 175, 62, 62, "#ffdc8a");
      circle(ctx, 700, 175, 52, 52, "#fff1c0");
    }

    const cloudFill = ctx.createLinearGradient(0, 21, 0, 115);
    cloudFill.addColorStop(0, sunset ? "#ffe6ee" : "#fffefa");
    cloudFill.addColorStop(.6, sunset ? "#ffc2cf" : "#f5feff");
    cloudFill.addColorStop(1, sunset ? "#d07ca8" : "#9edff0");
    const drift = Math.sin(distance / 570) * 29;
    for (const [x, y, width] of [[97, 60, 66], [412, 77, 41], [771, 46, 70], [955, 81, 31]]) {
      const cx = x + drift;
      circle(ctx, cx, y + 18, width, width * .23, sunset ? "#a0508877" : "#64bde377");
      ctx.beginPath();
      for (const [dx, dy, rx, ry] of [[-.61,.19,.39,.24],[-.29,.06,.36,.33],[.1,-.03,.41,.42],[.46,.11,.38,.30],[.68,.22,.35,.23]]) {
        const px = cx + width * (dx + rx);
        const py = y + width * dy;
        ctx.moveTo(px, py);
        ctx.ellipse(cx + width * dx, py, width * rx, width * ry, 0, 0, Math.PI * 2);
      }
      ctx.fillStyle = cloudFill;
      ctx.fill();
    }

    const shift = Math.sin(distance / 430) * 44;
    const hills = [
      [49, 201, 111, 79, "#a9b6f0", "#6f7fcc"],
      [251, 204, 132, 105, "#b4bff2", "#7584cf"],
      [547, 211, 165, 126, "#9fb0ec", "#6676c6"],
      [811, 204, 139, 103, "#b0bcf2", "#7383cf"],
      [996, 206, 145, 137, "#a3b2ee", "#6a7ac8"]
    ];
    for (const [x, y, w, h, light, shade] of hills) {
      const tint = ctx.createLinearGradient(x - w * .5, y - h, x + w * .45, y + 24);
      tint.addColorStop(0, sunset ? Arcade.mix(light, "#ff9a7a", .45) : light);
      tint.addColorStop(1, sunset ? Arcade.mix(shade, "#6a3a8a", .45) : shade);
      circle(ctx, x + shift, y, w, h, tint);
      circle(ctx, x + shift - w * .2, y - h * .58, w * .062, h * .045, "#e5ffbd42");
      circle(ctx, x + shift - w * .06, y - h * .46, w * .035, h * .032, "#e5ffbd33");
    }

    const meadow = ctx.createLinearGradient(0, 130, 0, 500);
    meadow.addColorStop(0, sunset ? "#d8d26a" : "#adf16b");
    meadow.addColorStop(.42, sunset ? "#9aae52" : "#77cd52");
    meadow.addColorStop(1, sunset ? "#5a8a57" : "#4aa457");
    ctx.fillStyle = meadow;
    ctx.beginPath();
    ctx.moveTo(0, 132);
    ctx.bezierCurveTo(195, 115, 260, 183, 471, 185);
    ctx.bezierCurveTo(646, 200, 768, 117, 960, 137);
    ctx.lineTo(960, 500);
    ctx.lineTo(0, 500);
    ctx.closePath();
    ctx.fill();

    for (let i = 0; i < 36; i++) {
      const x = i * 31 + Math.floor(shift * .33);
      const y = 172 + Math.sin(i * .21) * 20 + i % 4 * 3;
      const radius = 11 + i % 5 * 2.3;
      circle(ctx, x, y, radius, radius * .77, i % 3 ? "#389d69" : "#62bb67");
      circle(ctx, x - radius * .3, y - radius * .42, radius * .53, radius * .34, "#96e080");
    }
    const verge = ctx.createLinearGradient(0, 160, 0, 500);
    verge.addColorStop(0, sunset ? "#c8d060" : "#9fe660");
    verge.addColorStop(.74, sunset ? "#82a852" : "#65bd52");
    verge.addColorStop(1, sunset ? "#5a9057" : "#4aa557");
    ctx.fillStyle = verge;
    ctx.beginPath();
    ctx.moveTo(0, 196);
    ctx.bezierCurveTo(179, 160, 328, 203, 481, 191);
    ctx.bezierCurveTo(700, 191, 726, 158, 960, 199);
    ctx.lineTo(960, 500);
    ctx.lineTo(0, 500);
    ctx.closePath();
    ctx.fill();
  }

  function conduit(ctx, x, base, size) {
    const shell = ctx.createLinearGradient(x - size * .5, 0, x + size * .5, 0);
    shell.addColorStop(0, "#2c7556");
    shell.addColorStop(.25, "#93e650");
    shell.addColorStop(.44, "#c8f17b");
    shell.addColorStop(.65, "#64b54c");
    shell.addColorStop(1, "#245745");
    circle(ctx, x, base, size * .76, size * .16, "#2c713c75");
    box(ctx, x - size * .5, base - size * 1.15, size, size * 1.2, "#20563f", size * .11);
    box(ctx, x - size * .43, base - size * 1.10, size * .86, size * 1.08, shell, size * .07);
    box(ctx, x - size * .61, base - size * 1.26, size * 1.22, size * .37, "#20563f", size * .11);
    box(ctx, x - size * .55, base - size * 1.21, size * 1.10, size * .26, shell, size * .06);
    circle(ctx, x, base - size * 1.23, size * .55, size * .16, "#a7e667");
    circle(ctx, x, base - size * 1.225, size * .43, size * .10, "#22564c");
  }

  function terrace(ctx, x, base, size) {
    const width = size * 2.48, height = size * .88;
    const left = x - width / 2, top = base - height;
    circle(ctx, x, base, width * .59, height * .21, "#2c713c72");
    box(ctx, left, top, width, height, "#8d513c", height * .20);
    for (let row = 0; row < 3; row++) {
      for (let col = 0; col < 4; col++) {
        const rowOffset = row % 2 ? width * .09 : 0;
        const start = left + rowOffset + col * width / 4;
        const brick = Math.min(left + width - start - 1, width * .235);
        box(ctx, start, top + height * (.20 + row * .255), brick, height * .19, row % 2 ? "#bd7549" : "#d88b53", height * .055);
      }
    }
    box(ctx, left - size * .06, top - size * .13, width + size * .12, size * .31, "#398b4b", size * .11);
    for (let clump = 0; clump < 7; clump++) {
      const cx = left + width * (.065 + clump * .144);
      const cy = top + size * .025 + (clump % 3) * size * .042;
      circle(ctx, cx, cy, size * .195, size * .167, "#62bf48");
      circle(ctx, cx - size * .025, cy - size * .064, size * .15, size * .097, "#a5ec61");
    }
  }

  return { landscape, conduit, terrace };
})();

// Texte lisible sur n'importe quel fond : contour sombre épais puis remplissage.
Arcade.outlined = function outlined(ctx, value, x, y, size, color = "#fff4dc", outline = "#1d1830", align = "center") {
  ctx.font = "900 " + size + "px system-ui, sans-serif";
  ctx.textAlign = align;
  ctx.textBaseline = "middle";
  ctx.lineJoin = "round";
  ctx.lineWidth = Math.max(3, size * .2);
  ctx.strokeStyle = outline;
  ctx.strokeText(value, x, y);
  ctx.fillStyle = color;
  ctx.fillText(value, x, y);
};

Arcade.heart = function heart(ctx, x, y, size, color = "#ff5d73", outline = "#3a1830") {
  const draw = (s, fill) => {
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.moveTo(x, y + s * .9);
    ctx.bezierCurveTo(x - s * 1.25, y + s * .05, x - s * .9, y - s * .95, x, y - s * .38);
    ctx.bezierCurveTo(x + s * .9, y - s * .95, x + s * 1.25, y + s * .05, x, y + s * .9);
    ctx.fill();
  };
  draw(size * 1.18, outline);
  draw(size, color);
  if (color !== "#4a3c52") Arcade.circle(ctx, x - size * .42, y - size * .25, size * .18, size * .13, "#ffffffaa");
};

// Décalage horizontal de la caméra (jeu à défilement) pour garder textes et bulles dans l'écran.
Arcade.screenOffset = function screenOffset(ctx) {
  const matrix = typeof ctx.getTransform === "function" ? ctx.getTransform() : null;
  return matrix && typeof matrix.e === "number" ? matrix.e : 0;
};

// Le joueur utilise-t-il une manette ? app.js met à jour cette valeur.
Arcade.device = "keys";
Arcade.keyName = function keyName(action) {
  const pad = Arcade.device === "pad";
  return ({ action: pad ? "A" : "ESPACE", throw: pad ? "X" : "L", up: "↑", down: "↓", left: "←", right: "→" })[action] ?? action;
};

// Une touche dessinée, pour montrer quoi appuyer directement dans le jeu.
Arcade.keycap = function keycap(ctx, x, y, action, options = {}) {
  const { pressed = false, size = 26, glow = false } = options;
  const text = Arcade.keyName(action);
  const wide = text.length > 1;
  const w = wide ? size * (.62 * text.length + .8) : size * 1.45;
  const h = size * 1.45;
  const lift = pressed ? 0 : size * .18;
  if (glow) Arcade.box(ctx, x - w / 2 - 6, y - h / 2 - 6, w + 12, h + lift + 12, "#fff3a866", 12);
  Arcade.box(ctx, x - w / 2, y - h / 2 + size * .18, w, h, "#5c5a7a", 8);
  Arcade.box(ctx, x - w / 2, y - h / 2 + size * .18 - lift, w, h, "#fbf3df", 8);
  Arcade.box(ctx, x - w / 2 + 3, y - h / 2 + size * .18 - lift + 3, w - 6, h * .3, "#ffffff", 6);
  Arcade.label(ctx, text, x, y + size * .2 - lift, wide ? size * .62 : size * .95, "#2a2440");
  return w;
};

// Bulle de consigne : une touche + quelques mots, au-dessus d'un point.
Arcade.prompt = function prompt(ctx, x, y, action, words, options = {}) {
  const { pulse = 0, color = "#fff4dc", size = 22, below = false } = options;
  ctx.font = "900 " + size + "px system-ui, sans-serif";
  const textWidth = words ? ctx.measureText(words).width : 0;
  const keyWidth = action ? (Arcade.keyName(action).length > 1 ? size * (.62 * Arcade.keyName(action).length + .8) : size * 1.45) : 0;
  const gap = action && words ? 12 : 0;
  const w = keyWidth + gap + textWidth + 28;
  const h = size * 2.3;
  const scale = 1 + Math.sin(pulse * 8) * .04;
  // La bulle reste toujours dans l'écran, même si son point d'ancrage est au bord.
  const offset = Arcade.screenOffset(ctx);
  const tail = x;
  x = Math.min(Math.max(x + offset, w / 2 + 6), Arcade.width - w / 2 - 6) - offset;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  Arcade.box(ctx, -w / 2, -h / 2, w, h, "#1b1d36e8", 12);
  const tip = Math.min(Math.max(tail - x, -w / 2 + 16), w / 2 - 16);
  if (below) Arcade.polygon(ctx, [[tip - 9, -h / 2 + 1], [tip + 9, -h / 2 + 1], [tip, -h / 2 - 10]], "#1b1d36e8");
  else Arcade.polygon(ctx, [[tip - 9, h / 2 - 1], [tip + 9, h / 2 - 1], [tip, h / 2 + 10]], "#1b1d36e8");
  let cursor = -w / 2 + 14;
  if (action) {
    Arcade.keycap(ctx, cursor + keyWidth / 2, -size * .14, action, { size, pressed: Math.sin(pulse * 6) > .6 });
    cursor += keyWidth + gap;
  }
  if (words) Arcade.label(ctx, words, cursor, 0, size, color, "left");
  ctx.restore();
};

Arcade.createFx = function createFx() {
  const particles = [], popups = [], rings = [];
  let shakeTime = 0, shakeDuration = 1, shakePower = 0;
  let flashTime = 0, flashDuration = 1, flashColor = "#fff";
  let freeze = 0, banner = null, clock = 0;
  const fx = {
    burst(x, y, options = {}) {
      const { count = 12, colors = ["#fff4b0"], speed = 200, life = .55, size = 5, gravity = 420,
        angle = -Math.PI / 2, spread = Math.PI * 2, shape = "square" } = options;
      for (let i = 0; i < count && particles.length < 220; i++) {
        const direction = angle + (Math.random() - .5) * spread;
        const velocity = speed * (.45 + Math.random() * .75);
        particles.push({ x, y, vx: Math.cos(direction) * velocity, vy: Math.sin(direction) * velocity,
          life: life * (.7 + Math.random() * .5), max: life, size: size * (.7 + Math.random() * .6),
          color: colors[i % colors.length], gravity, shape, spin: Math.random() * 6 });
      }
    },
    ring(x, y, options = {}) {
      const { color = "#fff4b0", radius = 60, life = .3, width = 6 } = options;
      rings.push({ x, y, color, radius, life, max: life, width });
    },
    // `key` : un nouveau texte du même personnage remplace l'ancien au lieu de s'empiler.
    popup(x, y, text, options = {}) {
      const { color = "#fff4dc", size = 30, life = 1, rise = 70, outline = "#1d1830", key = null } = options;
      if (key) {
        for (let i = popups.length - 1; i >= 0; i--) if (popups[i].key === key) popups.splice(i, 1);
      }
      popups.push({ x, y, text, color, size, life, max: life, rise, outline, key });
    },
    // Un grand bandeau efface les petits textes : un seul message à lire à la fois.
    banner(text, options = {}) {
      const { color = "#ffe27a", life = 1.2, size = 64, sub = "" } = options;
      banner = { text, color, life, max: life, size, sub };
      popups.length = 0;
    },
    get bannerActive() { return Boolean(banner); },
    clearBanner() { banner = null; },
    shake(power = 8, duration = .25) {
      if (power >= shakePower * (shakeTime / shakeDuration)) {
        shakePower = power;
        shakeTime = shakeDuration = duration;
      }
    },
    flash(color = "#ffffff", duration = .18) {
      flashColor = color;
      flashTime = flashDuration = duration;
    },
    hitstop(duration = .08) { freeze = Math.max(freeze, duration); },
    get frozen() { return freeze > 0; },
    get busy() { return particles.length + popups.length + rings.length; },
    // Renvoie true pendant un gel d'impact : le jeu saute alors sa propre mise à jour.
    step(dt) {
      clock += dt;
      shakeTime = Math.max(0, shakeTime - dt);
      flashTime = Math.max(0, flashTime - dt);
      if (banner) {
        banner.life -= dt;
        if (banner.life <= 0) banner = null;
      }
      for (let i = popups.length - 1; i >= 0; i--) {
        popups[i].life -= dt;
        if (popups[i].life <= 0) popups.splice(i, 1);
      }
      if (freeze > 0) {
        freeze = Math.max(0, freeze - dt);
        return true;
      }
      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.life -= dt;
        if (p.life <= 0) { particles.splice(i, 1); continue; }
        p.vy += p.gravity * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.spin += dt * 8;
      }
      for (let i = rings.length - 1; i >= 0; i--) {
        rings[i].life -= dt;
        if (rings[i].life <= 0) rings.splice(i, 1);
      }
      return false;
    },
    // Décalage de caméra dû au tremblement, à appliquer avant de dessiner la scène.
    begin(ctx) {
      ctx.save();
      if (shakeTime > 0) {
        const power = shakePower * (shakeTime / shakeDuration);
        ctx.translate((Math.random() - .5) * 2 * power, (Math.random() - .5) * 2 * power);
      }
    },
    end(ctx) { ctx.restore(); },
    // Particules, anneaux et textes : coordonnées du monde du jeu.
    draw(ctx) {
      for (const ring of rings) {
        const t = 1 - ring.life / ring.max;
        ctx.globalAlpha = Math.max(0, 1 - t);
        ctx.strokeStyle = ring.color;
        ctx.lineWidth = ring.width * (1 - t * .6);
        ctx.beginPath();
        ctx.arc(ring.x, ring.y, ring.radius * (.25 + t * .85), 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      for (const p of particles) {
        ctx.globalAlpha = Math.min(1, p.life / p.max * 2);
        const s = p.size * (p.shape === "puff" ? 1 + (1 - p.life / p.max) * 2 : 1);
        if (p.shape === "star") Arcade.star(ctx, p.x, p.y, s, p.color);
        else if (p.shape === "puff" || p.shape === "dot") Arcade.circle(ctx, p.x, p.y, s, s, p.color);
        else {
          ctx.fillStyle = p.color;
          ctx.fillRect(p.x - s / 2, p.y - s / 2, s, s);
        }
      }
      ctx.globalAlpha = 1;
      for (const pop of popups) {
        const t = 1 - pop.life / pop.max;
        const grow = t < .12 ? .5 + t / .12 * .7 : t < .22 ? 1.2 - (t - .12) / .1 * .2 : 1;
        ctx.globalAlpha = Math.min(1, pop.life / pop.max * 3);
        ctx.font = "900 " + pop.size + "px system-ui, sans-serif";
        const half = ctx.measureText(pop.text).width * .6 + 8;
        const offset = Arcade.screenOffset(ctx);
        const px = Math.min(Math.max(pop.x + offset, half), Arcade.width - half) - offset;
        Arcade.outlined(ctx, pop.text, px, Math.max(pop.size * .7, pop.y - pop.rise * Math.sqrt(t)), pop.size * grow, pop.color, pop.outline);
      }
      ctx.globalAlpha = 1;
    },
    // Éclair plein écran et grand bandeau central : coordonnées de l'écran.
    drawScreen(ctx) {
      if (flashTime > 0) {
        ctx.globalAlpha = (flashTime / flashDuration) * .55;
        ctx.fillStyle = flashColor;
        ctx.fillRect(0, 0, Arcade.width, Arcade.height);
        ctx.globalAlpha = 1;
      }
      if (banner) {
        const t = 1 - banner.life / banner.max;
        const pop = t < .15 ? .3 + t / .15 * .9 : t < .25 ? 1.2 - (t - .15) : 1.1 - Math.max(0, t - .85) * 3;
        ctx.globalAlpha = Math.min(1, banner.life / banner.max * 5);
        ctx.save();
        ctx.translate(Arcade.width / 2, Arcade.height * .42);
        ctx.scale(pop, pop);
        ctx.rotate(Math.sin(clock * 3) * .02);
        Arcade.shiny(ctx, banner.text, 0, 0, banner.size, banner.color, { shine: clock });
        if (banner.sub) Arcade.outlined(ctx, banner.sub, 0, banner.size * .85, banner.size * .42, "#fff4dc");
        ctx.restore();
        ctx.globalAlpha = 1;
      }
    }
  };
  return fx;
};

// Sacha, le héros, dessiné de la même façon dans toutes les salles.
// pose : idle, run, jump, hurt, guard, attack, ko. Origine : entre les pieds.
Arcade.drawSacha = function drawSacha(ctx, x, y, options = {}) {
  const { facing = 1, pose = "idle", stride = 0, scale = 1, tint = null, lamp = false } = options;
  const poseFile = { idle: "sacha-repos.png", jump: "sacha-saut.png", hurt: "sacha-aie.png", guard: "sacha-garde.png",
    attack: "sacha-frappe.png", ko: "sacha-ko.png", run: Math.sin(stride) > 0 ? "sacha-course-1.png" : "sacha-course-2.png" }[pose];
  if (poseFile && Arcade.drawSprite(ctx, poseFile, x, y, 66 * scale, { flip: facing < 0, alpha: tint ? .45 : 1 })) return;
  const { box, circle, polygon } = Arcade;
  const running = pose === "run";
  const airborne = pose === "jump";
  const gait = running ? Math.sin(stride) : 0;
  const lift = airborne ? 2 : Math.abs(gait) * 2;
  const paint = color => tint ?? color;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(facing * scale, scale);
  if (pose === "hurt") ctx.rotate(-.28);
  else if (pose === "ko") { ctx.translate(-14, 0); ctx.rotate(-1.35); }
  else if (running) ctx.rotate(.11);
  else if (pose === "attack") ctx.rotate(.08);

  const backLeg = airborne ? -9 : pose === "guard" ? -6 : -gait * 8;
  const frontLeg = airborne ? 9 : pose === "guard" ? 7 : gait * 8;
  box(ctx, -8 + backLeg, -17 - lift, 8, 15, paint("#3b4566"), 3);
  box(ctx, 1 + frontLeg, -16 + (airborne ? 2 : -lift), 8, 14, paint("#586180"), 3);
  box(ctx, -9 + backLeg, -6 - lift, 11, 6, paint("#252f49"), 3);
  box(ctx, 1 + frontLeg, -6 - lift, 12, 6, paint("#343c56"), 3);
  box(ctx, -19, -36 - lift, 10, 20, paint("#5c4d83"), 4);
  box(ctx, -18, -33 - lift, 4, 10, paint("#9a84bd"), 2);
  box(ctx, -11, -34 - lift, 23, 21, paint("#ef9857"), 7);
  box(ctx, -9, -18 - lift, 19, 5, paint("#76546b"), 2);

  // Bras avant : il change selon la pose pour que l'action se lise.
  if (pose === "guard") {
    box(ctx, 6, -36 - lift, 14, 8, paint("#db794c"), 4);
    box(ctx, 15, -40 - lift, 8, 16, paint("#db794c"), 4);
    circle(ctx, 19, -41 - lift, 4.5, 4.5, paint("#ffdaac"));
  } else if (pose === "attack") {
    box(ctx, 6, -31 - lift, 22, 8, paint("#db794c"), 4);
    circle(ctx, 29, -27 - lift, 4.5, 4.5, paint("#ffdaac"));
  } else if (pose === "hurt" || pose === "ko") {
    box(ctx, 2, -44 - lift, 8, 15, paint("#db794c"), 4);
    circle(ctx, 6, -45 - lift, 4, 4, paint("#ffdaac"));
  } else {
    const wrist = airborne ? 6 : -gait * 5;
    box(ctx, 5 + wrist, -30 - lift, 8, 14, paint("#db794c"), 4);
    circle(ctx, 9 + wrist, -18 - lift, 4, 4, paint("#ffdaac"));
  }
  if (lamp) {
    const lx = pose === "attack" ? 33 : pose === "guard" ? 20 : 11;
    const ly = pose === "attack" ? -27 : pose === "guard" ? -47 : -15;
    box(ctx, lx - 3, ly - lift - 5, 9, 10, paint("#8a6a3e"), 2);
    box(ctx, lx + 4, ly - lift - 4, 4, 8, paint("#fff1a6"), 2);
  }

  const scarf = running ? 5 + Math.sin(stride) * 3 : pose === "hurt" ? 8 : 1;
  polygon(ctx, [[-7,-39-lift],[-18,-38-lift],[-24-scarf,-33-lift],[-16,-30-lift],[-5,-34-lift]], paint("#8b64ab"));
  box(ctx, -10, -38 - lift, 23, 6, paint("#aa77c1"), 3);
  circle(ctx, 1, -45 - lift, 13, 12, paint("#ffd8a6"));
  circle(ctx, 12, -43 - lift, 4, 3.3, paint("#eeb885"));
  circle(ctx, -8, -43 - lift, 4, 4, paint("#ebb686"));
  box(ctx, -14, -58 - lift, 27, 16, paint("#4c3a70"), 8);
  box(ctx, -13, -52 - lift, 32, 6, paint("#664d88"), 3);
  box(ctx, 1, -52 - lift, 14, 8, paint("#3f3c5a"), 3);
  box(ctx, 4, -51 - lift, 8, 5, paint("#ffcc7b"), 2);
  if (pose === "hurt" || pose === "ko") {
    // Yeux plissés « > < » : on voit tout de suite qu'il a mal.
    ctx.strokeStyle = "#343049";
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(4, -46 - lift); ctx.lineTo(8, -43.5 - lift); ctx.lineTo(4, -41 - lift);
    ctx.stroke();
    circle(ctx, 8, -37 - lift, 2.4, 2, "#8a3d4f");
  } else {
    circle(ctx, 7, -43 - lift, 1.7, 2, "#343049");
    if (pose === "attack" || pose === "guard") box(ctx, 3, -48 - lift, 7, 1.6, "#343049", 1);
  }
  ctx.restore();
};

// ——— Style « années 90 » : titres chromés et portraits ———

// Mélange deux couleurs #rrggbb (t = 0 → a, t = 1 → b).
Arcade.mix = function mix(a, b, t) {
  const pa = parseInt(a.slice(1, 7), 16), pb = parseInt(b.slice(1, 7), 16);
  const channel = shift => Math.round(((pa >> shift) & 255) * (1 - t) + ((pb >> shift) & 255) * t);
  return "#" + ((1 << 24) | (channel(16) << 16) | (channel(8) << 8) | channel(0)).toString(16).slice(1);
};

// Titre brillant façon boîte de jeu des années 90 : lettres grasses penchées, double contour,
// dégradé « chrome » coupé par une ligne d'horizon, reflet qui passe, ombre portée.
Arcade.shiny = function shiny(ctx, value, x, y, size, color = "#ffd23f", options = {}) {
  const { align = "center", shine = performance.now() / 1000, outline = "#1d1830" } = options;
  ctx.save();
  ctx.font = "italic 900 " + size + "px system-ui, sans-serif";
  ctx.textAlign = align;
  ctx.textBaseline = "middle";
  ctx.lineJoin = "round";
  const width = ctx.measureText(value).width;
  const left = align === "center" ? x - width / 2 : align === "right" ? x - width : x;
  // Ombre portée
  ctx.fillStyle = outline + "99";
  ctx.strokeStyle = outline + "99";
  ctx.lineWidth = size * .32;
  ctx.strokeText(value, x + size * .06, y + size * .09);
  // Contour sombre épais puis liseré clair
  ctx.strokeStyle = outline;
  ctx.lineWidth = size * .3;
  ctx.strokeText(value, x, y);
  ctx.strokeStyle = Arcade.mix(color, "#ffffff", .45);
  ctx.lineWidth = size * .055;
  ctx.strokeText(value, x, y);
  // Remplissage chromé
  const top = y - size * .5, bottom = y + size * .45;
  const fill = ctx.createLinearGradient(0, top, 0, bottom);
  fill.addColorStop(0, Arcade.mix(color, "#ffffff", .6));
  fill.addColorStop(.44, Arcade.mix(color, "#ffffff", .08));
  fill.addColorStop(.5, Arcade.mix(color, "#000000", .38));
  fill.addColorStop(.58, color);
  fill.addColorStop(1, Arcade.mix(color, "#ffffff", .25));
  ctx.fillStyle = fill;
  ctx.fillText(value, x, y);
  // Reflet qui balaie le titre
  const sweep = ((shine * .6) % 1.6) - .3;
  const sx = left + sweep * width;
  const band = ctx.createLinearGradient(sx - size * .3, top, sx + size * .3, bottom);
  band.addColorStop(0, "#ffffff00");
  band.addColorStop(.5, "#ffffff99");
  band.addColorStop(1, "#ffffff00");
  ctx.globalCompositeOperation = "source-atop";
  ctx.fillStyle = band;
  ctx.fillText(value, x, y);
  ctx.restore();
  return width;
};

// Portraits : images fournies dans assets/portraits/ si elles existent, sinon dessin de secours.
Arcade.portraits = {};
Arcade.portraitImage = function portraitImage(file) {
  if (typeof Image === "undefined" || !Arcade.portraitFiles?.includes(file)) return null;
  if (!(file in Arcade.portraits)) {
    const image = new Image();
    Arcade.portraits[file] = image;
    image.onerror = () => { Arcade.portraits[file] = null; };
    image.src = "assets/portraits/" + file;
  }
  const image = Arcade.portraits[file];
  return image && image.complete && image.naturalWidth ? image : null;
};

// Personnages en jeu (assets/sprites), même principe : null tant que l'image manque.
Arcade.sprites = {};
Arcade.spriteImage = function spriteImage(file) {
  if (typeof Image === "undefined" || !Arcade.spriteFiles?.includes(file)) return null;
  if (!(file in Arcade.sprites)) {
    const image = new Image();
    Arcade.sprites[file] = image;
    image.onerror = () => { Arcade.sprites[file] = null; };
    image.src = "assets/sprites/" + file;
  }
  const image = Arcade.sprites[file];
  return image && image.complete && image.naturalWidth ? image : null;
};

// Dessine une image de personnage, pieds en (x, y). unit = hauteur de référence du
// personnage à l'écran ; chaque pose a sa propre taille relative (Arcade.spriteInfo).
// Image tournée vers la droite par défaut ; flip la retourne. Renvoie false si elle manque.
Arcade.drawSprite = function drawSprite(ctx, file, x, y, unit, options = {}) {
  const image = Arcade.spriteImage(file);
  if (!image) return false;
  const [relative = 1, anchor = .5] = Arcade.spriteInfo?.[file] || [];
  const height = unit * relative, width = height * image.naturalWidth / image.naturalHeight;
  ctx.save();
  ctx.translate(x, y);
  if (options.rotate) ctx.rotate(options.rotate);
  ctx.scale(options.flip ? -1 : 1, 1);
  if (options.alpha !== undefined) ctx.globalAlpha *= options.alpha;
  ctx.drawImage(image, -width * anchor, -height, width, height);
  ctx.restore();
  return true;
};

// Médaillon biseauté (cadre doré, fond en dégradé) avec un portrait dedans.
// fallback(ctx, size) dessine le personnage centré en (0, 0) quand l'image manque.
Arcade.portrait = function portrait(ctx, file, x, y, size, options = {}) {
  const { color = "#7a5cc0", flip = false, fallback, frame = "#ffd23f", shape = "round" } = options;
  const r = size / 2;
  const path = () => {
    ctx.beginPath();
    if (shape === "round") ctx.arc(x, y, r, 0, Math.PI * 2);
    else ctx.roundRect(x - r, y - r, size, size, size * .14);
  };
  ctx.save();
  path();
  ctx.fillStyle = "#00000055";
  ctx.translate(size * .03, size * .05);
  ctx.fill();
  ctx.restore();
  ctx.save();
  path();
  ctx.clip();
  const back = ctx.createRadialGradient(x - r * .3, y - r * .4, r * .1, x, y, r * 1.2);
  back.addColorStop(0, Arcade.mix(color, "#ffffff", .45));
  back.addColorStop(.6, color);
  back.addColorStop(1, Arcade.mix(color, "#000000", .55));
  ctx.fillStyle = back;
  ctx.fillRect(x - r, y - r, size, size);
  const image = Arcade.portraitImage(file);
  ctx.translate(x, y);
  if (flip) ctx.scale(-1, 1);
  if (image) ctx.drawImage(image, -r, -r, size, size);
  else if (fallback) fallback(ctx, size);
  ctx.restore();
  // Cadre doré en relief
  ctx.save();
  path();
  const rim = ctx.createLinearGradient(x, y - r, x, y + r);
  rim.addColorStop(0, Arcade.mix(frame, "#ffffff", .6));
  rim.addColorStop(.5, frame);
  rim.addColorStop(1, Arcade.mix(frame, "#000000", .45));
  ctx.lineWidth = Math.max(4, size * .06);
  ctx.strokeStyle = "#1d1830";
  ctx.stroke();
  ctx.lineWidth = Math.max(2.5, size * .035);
  ctx.strokeStyle = rim;
  ctx.stroke();
  ctx.restore();
};

// Sacha en buste (secours quand 01-sacha.png manque) : le personnage du jeu, agrandi et cadré.
Arcade.sachaBust = function sachaBust(pose = "idle") {
  return (ctx, size) => {
    const k = size / 56;
    ctx.save();
    ctx.translate(-k, -size * .1 + 45 * k);
    Arcade.drawSacha(ctx, 0, 0, { pose, scale: k, lamp: true });
    ctx.restore();
  };
};
