"use strict";

Arcade.rooms.push({
  id: "arene", title: "Duel contre la princesse", color: "#ff9fbb", genre: "Duel d’arcade",
  briefing: "La princesse Élyre retient Mica dans une bulle. Quand elle lève son ruban, protège-toi ou saute. Juste après, frappe-la avec ta lampe ! Trois niveaux, de plus en plus durs.",
  pitch: "Pare le ruban de la princesse, frappe, et libère Mica !",
  levels: [
    { name: "L’échauffement" },
    { name: "Le vrai duel" },
    { name: "La colère d’Élyre" }
  ],
  goal: "Protège-toi, puis frappe !",
  keys: [["← →", "Se déplacer"], ["↓", "Se protéger (maintenir)"], ["↑", "Sauter"], ["Espace", "Frapper avec la lampe"]],
  controls: "← → Se déplacer · ↑ Sauter · ↓ Se protéger · Espace Frapper avec la lampe",
  success: "La bulle a éclaté. Sacha et Mica sont réunis !",
  music: "arene",
  ownIntro: true,
  create(api) {
    const { box, circle, polygon, clamp, outlined } = Arcade;
    const floor = 410, maxHealth = 100;
    const easy = api.easy;
    // Niveau 1 : plus lente, une seule manche à gagner. Niveau 3 : plus rapide, ruban long plus souvent.
    const level = api.level ?? 1;
    const lastLevel = level >= 3;
    const winsNeeded = level === 1 ? 1 : 2;
    // Élyre encaisse un peu plus à chaque niveau.
    const rivalHealth = [120, 150, 170][Math.min(2, level - 1)];
    const fx = Arcade.createFx();
    const tune = {
      windup: easy ? 1.1 : .8,      // temps d'annonce avant le coup du ruban
      strike: .34,                 // durée du coup
      recover: easy ? 1.1 : .8,     // ouverture après une attaque esquivée
      dizzy: easy ? 1.9 : 1.45,     // étourdie après une parade
      rest: easy ? 1.2 : .8,
      walk: easy ? 78 : 112,
      hurtShort: easy ? 9 : 15,
      hurtLong: easy ? 12 : 21,
      hit: easy ? 25 : 20,
      hitDizzy: easy ? 36 : 30,
      reach: easy ? 180 : 165,      // portée de la lampe de Sacha (= longueur du faisceau dessiné)
      shortRibbon: 140,
      longRibbon: 200
    };
    const pace = [1.3, 1, .8][Math.min(2, level - 1)];
    for (const key of ["windup", "rest", "recover"]) tune[key] *= pace;
    tune.walk /= pace;
    const harm = [.75, 1, 1.15][Math.min(2, level - 1)];
    tune.hurtShort = Math.round(tune.hurtShort * harm);
    tune.hurtLong = Math.round(tune.hurtLong * harm);
    const spacing = 96;            // distance minimale entre les deux combattants
    let won = 0, lost = 0, round = 1, elapsed = 0, between = 0, ending = 0, outcome = "";
    // Écran d'ouverture façon jeu de combat d'arcade : les deux portraits face à face.
    const INTRO = 3;
    let intro = INTRO, slammed = false, cheer = 0;
    const stars = Array.from({ length: 46 }, (_, i) => [(i * 211) % 960, (i * 97) % 230 + 6, i * 1.7]);
    // Public du palais : des habitants-champignons qui sautent à chaque beau coup.
    const crowd = Array.from({ length: 22 }, (_, i) => {
      const x = 40 + i * 41 + (i % 3) * 6;
      return { x, phase: i * 1.7, color: ["#c479a6", "#e39773", "#8fc7e8", "#b9a2e6", "#f2c46b", "#9fd88a"][i % 6], row: i % 2 };
    }).filter(person => person.x < 380 || person.x > 580);
    const lessons = { guard: 0, hit: 0, blocked: 0, far: 0 };
    let player, rival;

    function newRound() {
      player = { x: 250, y: floor, vy: 0, kb: 0, hp: maxHealth, shown: maxHealth, max: maxHealth, facing: 1,
        guard: false, attack: 0, cooldown: 0, hurt: 0, stride: 0, moving: false };
      rival = { x: 710, kb: 0, hp: rivalHealth, shown: rivalHealth, max: rivalHealth, facing: -1, state: "rest",
        timer: round === 1 ? 1.2 : 1.6, pattern: 0, reach: tune.shortRibbon, hurt: 0, guarding: false,
        struck: false, result: "recover", stride: 0 };
      if (round > 1) fx.banner("MANCHE " + round, { sub: "Combat !", life: 1.5, size: 60 });
    }

    function hurtPlayer(amount) {
      player.hp = Math.max(0, player.hp - amount);
      player.hurt = .55;
      player.kb = -player.facing * 430;
      player.vy = -230;
      player.y = Math.min(player.y, floor - 1);
      const cx = player.x + player.facing * 10, cy = floor - 80;
      fx.hitstop(.13);
      fx.shake(13, .32);
      fx.flash("#ff2244", .22);
      fx.burst(cx, cy, { count: 18, colors: ["#ff5470", "#ffffff", "#ffb3c0"], speed: 330, shape: "star", size: 7 });
      fx.ring(cx, cy, { color: "#ff6b81", radius: 90, width: 8 });
      fx.popup(player.x, floor - 175, "AÏE ! -" + amount, { key: "sacha", color: "#ff6b7f", size: 38 });
      api.sound("hurt");
    }

    function hurtRival() {
      const contactX = rival.x - rival.facing * 26, contactY = floor - 82;
      if (rival.state === "windup" || rival.guarding) {
        api.sound("block");
        rival.kb = -rival.facing * 120;
        fx.burst(contactX, contactY, { count: 10, colors: ["#bfe9ff", "#ffffff"], speed: 220, size: 5 });
        fx.popup(rival.x, floor - 190, "BLOQUÉ !", { key: "elyre", color: "#a9ddff", size: 30 });
        if (lessons.blocked++ < 1) {
          fx.popup(player.x, floor - 200, rival.state === "windup" ? "Pare d’abord son ruban !" : "Attends qu’elle attaque !",
            { key: "sacha", size: 22, life: 1.8, rise: 30 });
        }
        return;
      }
      const dizzy = rival.state === "dizzy";
      const amount = dizzy ? tune.hitDizzy : tune.hit;
      rival.hp = Math.max(0, rival.hp - amount);
      rival.hurt = .4;
      rival.kb = -rival.facing * (dizzy ? 420 : 300);
      rival.state = "rest";
      // Un seul coup par ouverture : ensuite elle se protège, puis contre-attaque vite.
      // Marteler Espace ne suffit donc pas, il faut parer son ruban.
      rival.timer = .55;
      rival.shield = dizzy ? .7 : 1.1;
      lessons.hit += 1;
      fx.hitstop(dizzy ? .15 : .1);
      fx.shake(dizzy ? 11 : 7, .25);
      fx.burst(contactX, contactY, { count: dizzy ? 22 : 14, colors: ["#fff6b0", "#ffd45e", "#ffffff"], speed: 340, shape: "star", size: 7 });
      fx.ring(contactX, contactY, { color: "#ffe680", radius: dizzy ? 110 : 80, width: 8 });
      fx.popup(rival.x, floor - 190, (dizzy ? "SUPER ! -" : "-") + amount, { key: "elyre", color: "#ffd45e", size: dizzy ? 42 : 34 });
      api.sound("hit");
      cheer = dizzy ? 1.2 : .7;
    }

    function updatePlayer(dt, input) {
      player.cooldown = Math.max(0, player.cooldown - dt);
      player.attack = Math.max(0, player.attack - dt);
      player.hurt = Math.max(0, player.hurt - dt);
      const grounded = player.y >= floor;
      const free = player.hurt <= 0;
      player.guard = free && grounded && input.down("down");
      if (free && grounded && !player.guard && input.pressed("up")) {
        player.vy = -500;
        api.sound("jump");
      }
      const walk = free ? input.x * (player.guard ? 60 : 245) : 0;
      player.moving = walk !== 0;
      if (player.moving) player.stride += dt * 16;
      player.x += (walk + player.kb) * dt;
      player.kb -= player.kb * Math.min(1, dt * 7);
      player.vy += 1350 * dt;
      player.y = Math.min(floor, player.y + player.vy * dt);
      if (player.y >= floor) player.vy = 0;
      player.facing = Math.sign(rival.x - player.x) || 1;
      if (free && input.pressed("action") && !player.cooldown && !player.guard) {
        player.attack = .22;
        player.cooldown = .36;
        api.sound("lamp");
        if (Math.abs(rival.x - player.x) <= tune.reach && player.y > floor - 95) hurtRival();
        else if (lessons.far++ < 2) fx.popup(player.x, floor - 175, "Trop loin !", { key: "sacha", size: 26, color: "#fff4dc" });
      }
    }

    function updateRival(dt) {
      rival.hurt = Math.max(0, rival.hurt - dt);
      rival.x += rival.kb * dt;
      rival.kb -= rival.kb * Math.min(1, dt * 7);
      rival.facing = Math.sign(player.x - rival.x) || -1;
      const gap = Math.abs(player.x - rival.x);
      rival.timer -= dt;
      rival.shield = Math.max(0, (rival.shield ?? 0) - dt);
      if (rival.state === "rest") {
        // Une fois sur deux, elle se protège pendant qu'elle s'approche.
        rival.guarding = rival.shield > 0 && !rival.hurt || !easy && level > 1 && rival.pattern % 2 === 1 && rival.timer > .2 && gap < 170;
        if (gap > 135 && !rival.guarding && !rival.hurt) {
          rival.x += rival.facing * tune.walk * dt;
          rival.stride += dt * 9;
        }
        if (rival.timer <= 0 && gap < 175 && !rival.hurt && !rival.shield) {
          rival.state = "windup";
          rival.timer = tune.windup;
          rival.pattern += 1;
          rival.reach = level > 1 && rival.pattern % (lastLevel ? 2 : 3) === 0 ? tune.longRibbon : tune.shortRibbon;
          rival.guarding = false;
          api.sound("warn");
        }
      } else if (rival.state === "windup") {
        if (rival.timer <= 0) {
          rival.state = "strike";
          rival.timer = tune.strike;
          rival.struck = false;
          rival.result = "recover";
          api.sound("swing");
        }
      } else if (rival.state === "strike") {
        const length = ribbonLength();
        if (!rival.struck && length >= gap - 22) {
          rival.struck = true;
          if (player.y < floor - 62) {
            fx.popup(player.x, floor - 200, "ESQUIVÉ !", { key: "sacha", color: "#a8f0ff", size: 34 });
            api.sound("select");
            lessons.guard += 1;
          } else if (player.guard) {
            rival.result = "dizzy";
            player.kb = -player.facing * 90;
            lessons.guard += 1;
            const sx = player.x + player.facing * 34;
            fx.hitstop(.08);
            fx.ring(sx, floor - 75, { color: "#9fe6ff", radius: 95, width: 9 });
            fx.burst(sx, floor - 75, { count: 14, colors: ["#bff1ff", "#ffffff", "#7fd6ff"], speed: 300, size: 6 });
            fx.popup(player.x, floor - 195, "PARÉ !", { key: "sacha", color: "#9fe6ff", size: 42 });
            api.sound("parry");
          } else {
            hurtPlayer(rival.reach > 150 ? tune.hurtLong : tune.hurtShort);
          }
        }
        if (rival.timer <= 0) {
          rival.state = rival.result;
          rival.timer = rival.result === "dizzy" ? tune.dizzy : tune.recover;
          if (rival.result === "dizzy") api.sound("ghost");
        }
      } else if (rival.timer <= 0) {
        rival.state = "rest";
        rival.timer = tune.rest;
      }
      // Les deux combattants ne se traversent pas.
      if (Math.abs(player.x - rival.x) < spacing && player.y > floor - 60) {
        const push = (spacing - Math.abs(player.x - rival.x)) / 2;
        const side = Math.sign(player.x - rival.x) || -1;
        player.x += side * push;
        rival.x -= side * push;
      }
      // Le combat reste loin des bords : personnages et textes toujours visibles.
      player.x = clamp(player.x, 110, 850);
      rival.x = clamp(rival.x, 110, 850);
    }

    function ribbonLength() {
      if (rival.state !== "strike") return 0;
      const progress = 1 - rival.timer / tune.strike;
      return rival.reach * Math.min(1, progress / .35);
    }

    function checkRound() {
      if (rival.hp <= 0) {
        won += 1;
        rival.state = "ko";
        fx.hitstop(.3);
        fx.burst(rival.x, floor - 90, { count: 30, colors: ["#ffd45e", "#ff9fbb", "#ffffff"], speed: 380, shape: "star", size: 8 });
        api.sound("round");
        cheer = 2.4;
        if (won >= winsNeeded) {
          ending = 2.2;
          outcome = "win";
          fx.banner("K.O. !", { sub: lastLevel ? "VICTOIRE !" : "NIVEAU RÉUSSI !", life: 2.1, size: 120, color: "#ffd23f" });
        } else {
          between = 2.4;
          fx.banner("K.O. !", { sub: "Manche gagnée !", life: 1.8, size: 120, color: "#ffd23f" });
        }
      } else if (player.hp <= 0) {
        lost += 1;
        fx.hitstop(.3);
        api.sound("bigHurt");
        if (lost >= 2) {
          ending = 1.8;
          outcome = "lose";
          fx.banner("PERDU…", { life: 1.8, color: "#ff9fb0", size: 66 });
        } else {
          between = 2.6;
          fx.banner("ÉLYRE GAGNE LA MANCHE", { life: 1.8, color: "#ff9fb0", size: 46, sub: "Pas grave, on continue !" });
        }
      }
    }

    function drawElyre(ctx) {
      const { x, facing, state } = rival;
      const y = floor;
      const flash = rival.hurt > 0 && Math.floor(rival.hurt * 20) % 2 === 0;
      const robe = flash ? "#ffffff" : "#796cb7";
      const robeLight = flash ? "#ffffff" : "#9a8ed6";
      const sway = state === "dizzy" ? Math.sin(elapsed * 7) * .12 : state === "rest" ? Math.sin(rival.stride) * .03 : 0;
      circle(ctx, x, floor + 4, 46, 10, "#15233caa");
      if (lastLevel && state !== "ko") {
        // Niveau 3 : Élyre est en colère, une aura rouge palpite autour d'elle.
        const pulse = .8 + Math.sin(elapsed * 6) * .2;
        circle(ctx, x, y - 105, 78 * pulse, 118 * pulse, "#ff3c5a5c");
        circle(ctx, x, y - 105, 58 * pulse, 98 * pulse, "#ff7a5a44");
      }
      const file = rival.guarding && state === "rest" ? "elyre-garde.png" : { rest: "elyre-repos.png", windup: "elyre-annonce.png",
        strike: "elyre-coup.png", dizzy: "elyre-etourdie.png", ko: "elyre-ko.png" }[state] || "elyre-repos.png";
      const tilt = state === "ko" ? 0 : rival.hurt > 0 ? -facing * .16 : sway;
      // Image tournée vers la gauche : on la retourne quand Élyre regarde à droite.
      if (file && Arcade.drawSprite(ctx, file, x, y, 205, { flip: facing > 0, rotate: tilt, alpha: flash ? .5 : 1 })) {
        if (state === "strike") drawRibbon(ctx, x - facing * 6, y - 128);
        drawShield(ctx);
        return;
      }
      ctx.save();
      ctx.translate(x, y);
      if (state === "ko") { ctx.scale(1.08, .7); ctx.rotate(-facing * .18); }
      else if (rival.hurt > 0) ctx.rotate(-facing * .22);
      else ctx.rotate(sway);
      ctx.scale(facing, 1);
      polygon(ctx, [[-22, -84], [22, -84], [42, 0], [-42, 0]], robe);
      polygon(ctx, [[-8, -84], [8, -84], [14, 0], [-14, 0]], robeLight);
      box(ctx, -26, -96, 52, 22, robe, 10);
      // Bras : levé pendant l'annonce, tendu pendant le coup.
      const hand = state === "windup" ? [6, -150] : state === "strike" ? [44, -78] : [18, -50];
      ctx.strokeStyle = flash ? "#ffffff" : "#6a5ea6";
      ctx.lineWidth = 11;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(10, -88);
      ctx.lineTo(hand[0], hand[1]);
      ctx.stroke();
      circle(ctx, hand[0], hand[1], 6, 6, "#ffdab0");
      circle(ctx, 0, -110, 25, 26, "#ffdab0");
      box(ctx, -26, -136, 52, 16, "#f0bf6f", 6);
      polygon(ctx, [[-24, -128], [-25, -152], [-12, -143], [0, -158], [12, -143], [25, -152], [24, -128]], "#ffdc78");
      circle(ctx, 0, -146, 4, 4, "#ff7aa8");
      if (state === "dizzy" || state === "ko") {
        ctx.strokeStyle = "#3d2c49";
        ctx.lineWidth = 2.4;
        for (const ex of [3, 14]) {
          ctx.beginPath();
          ctx.arc(ex, -111, 4, 0, Math.PI * 1.6);
          ctx.stroke();
        }
      } else if (rival.hurt > 0) {
        ctx.strokeStyle = "#3d2c49";
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(5, -115); ctx.lineTo(10, -111); ctx.lineTo(5, -107);
        ctx.stroke();
      } else {
        circle(ctx, 9, -111, 3, 4, "#3d2c49");
        const angry = state === "windup" || state === "strike";
        ctx.strokeStyle = "#3d2c49";
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.moveTo(2, angry ? -123 : -121);
        ctx.lineTo(15, angry ? -117 : -121);
        ctx.stroke();
      }
      ctx.restore();

      if (state === "windup") {
        // Le ruban s'enroule au-dessus de sa tête et grossit pendant l'annonce.
        const t = 1 - rival.timer / tune.windup;
        const hx = x + facing * 6, hy = y - 150;
        ctx.strokeStyle = "#ffacd9";
        ctx.lineWidth = 6;
        ctx.beginPath();
        for (let i = 0; i <= 24; i++) {
          const a = elapsed * 14 + i * .5;
          const r = 8 + i * (1 + t * 1.2);
          const px = hx + Math.cos(a) * r, py = hy - 8 + Math.sin(a) * r * .45;
          i ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
        }
        ctx.stroke();
        Arcade.star(ctx, hx, hy - 8, 10 + t * 8 + Math.sin(elapsed * 30) * 3, "#ffe4ab");
      }
      if (state === "strike") drawRibbon(ctx, x + facing * 44, y - 78);
      if (state === "dizzy" || state === "ko") {
        for (let i = 0; i < 3; i++) {
          const a = elapsed * 5 + i * Math.PI * 2 / 3;
          Arcade.star(ctx, x + Math.cos(a) * 30, y - (state === "ko" ? 125 : 170) + Math.sin(a) * 9, 8, "#ffe27a");
        }
      }
      drawShield(ctx);
    }

    // Le ruban pendant le coup : sa longueur est la vraie portée de l'attaque.
    function drawRibbon(ctx, sx, sy) {
      const { x, facing } = rival;
      {
        const length = ribbonLength();
        const tipX = x + facing * length, tipY = floor - 66;
        ctx.lineCap = "round";
        for (const [width, color] of [[12, "#d6589c"], [6, "#ffc2e4"]]) {
          ctx.strokeStyle = color;
          ctx.lineWidth = width;
          ctx.beginPath();
          ctx.moveTo(sx, sy);
          ctx.bezierCurveTo(sx + (tipX - sx) * .35, sy - 34, sx + (tipX - sx) * .7, tipY + 26, tipX, tipY);
          ctx.stroke();
        }
        Arcade.star(ctx, tipX, tipY, 14, "#ffe4ab");
      }
    }

    // Bouclier rose : elle se protège, inutile de frapper.
    function drawShield(ctx) {
      const { x, facing } = rival;
      const y = floor;
      if (rival.guarding) {
        circle(ctx, x + facing * 34, y - 80, 30, 62, "#ffb6dc55");
        circle(ctx, x + facing * 34, y - 80, 20, 48, "#ffe0f066");
        ctx.strokeStyle = "#ffd1ea";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.ellipse(x + facing * 34, y - 80, 30, 62, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    function drawDangerZone(ctx) {
      if (rival.state !== "windup" && rival.state !== "strike") return;
      const { x, facing, reach } = rival;
      const end = x + facing * reach;
      const t = rival.state === "strike" ? 1 : 1 - rival.timer / tune.windup;
      const pulse = .5 + Math.sin(elapsed * 22) * .5;
      const left = Math.min(x, end), width = Math.abs(end - x);
      box(ctx, left - 2, floor - 10, width + 4, 26, "#5a0b1e", 9);
      box(ctx, left, floor - 8, width, 22, "#ff3b5c" + (rival.state === "strike" ? "ee" : "66"), 8);
      const filled = width * t;
      box(ctx, facing > 0 ? x : x - filled, floor - 8, filled, 22, pulse > .5 ? "#ff8a9a" : "#ff5c74", 8);
      // Bord de la zone : jusqu'où le ruban va frapper.
      box(ctx, end - 4, floor - 34, 8, 52, "#fff0f2", 4);
      if (rival.state === "windup") {
        // Trajet du ruban en pointillés : on voit où il va passer.
        ctx.setLineDash([10, 10]);
        ctx.lineDashOffset = -elapsed * 60;
        ctx.strokeStyle = "#ffffffaa";
        ctx.lineWidth = 4;
        const sx = x + facing * 44, sy = floor - 78, tipY = floor - 66;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.bezierCurveTo(sx + (end - sx) * .35, sy - 34, sx + (end - sx) * .7, tipY + 26, end, tipY);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }

    // Élyre en buste (secours quand 05-elyre.png manque) : le personnage du duel, cadré sur le haut.
    function elyreBust(ctx, size) {
      const saved = rival;
      rival = { ...rival, x: 0, facing: -1, state: "rest", hurt: 0, stride: 0 };
      const k = size / 150;
      ctx.save();
      ctx.scale(k, k);
      ctx.translate(0, -floor + 105);
      drawElyre(ctx);
      ctx.restore();
      rival = saved;
    }

    function drawIntro(ctx) {
      const t = INTRO - intro;
      const fade = intro < .35 ? intro / .35 : 1;
      const ease = v => { const c = Math.min(1, Math.max(0, v)); return 1 + 2.7 * Math.pow(c - 1, 3) + 1.7 * Math.pow(c - 1, 2); };
      const slide = ease((t - .15) / .55);
      ctx.save();
      ctx.globalAlpha = fade;
      // Fond coupé en diagonale : orange pour Sacha, violet pour Élyre, rayons de vitesse.
      const left = ctx.createLinearGradient(0, 0, 480, 500);
      left.addColorStop(0, "#ffb347");
      left.addColorStop(1, "#d9531e");
      ctx.fillStyle = left;
      ctx.fillRect(0, 0, 960, 500);
      const right = ctx.createLinearGradient(960, 0, 480, 500);
      right.addColorStop(0, "#e27ad8");
      right.addColorStop(1, "#5b2c9e");
      ctx.fillStyle = right;
      ctx.beginPath();
      ctx.moveTo(560, 0); ctx.lineTo(960, 0); ctx.lineTo(960, 500); ctx.lineTo(400, 500);
      ctx.fill();
      ctx.strokeStyle = "#ffffff22";
      ctx.lineWidth = 3;
      for (let i = 0; i < 26; i++) {
        const a = i / 26 * Math.PI * 2 + t * .4, r1 = 90 + (t * 600 + i * 70) % 420;
        ctx.beginPath();
        ctx.moveTo(480 + Math.cos(a) * r1, 250 + Math.sin(a) * r1);
        ctx.lineTo(480 + Math.cos(a) * (r1 + 60), 250 + Math.sin(a) * (r1 + 60));
        ctx.stroke();
      }
      // Éclair le long de la diagonale
      ctx.strokeStyle = "#fff6c8";
      ctx.lineWidth = 6;
      ctx.beginPath();
      for (let i = 0; i <= 10; i++) {
        const k = i / 10, jitter = i % 2 ? 14 : -14;
        ctx.lineTo(560 - k * 160 + (i && i < 10 ? jitter * Math.sin(t * 30 + i) : 0), k * 500);
      }
      ctx.stroke();
      const sx = -220 + slide * 470, ex = 1180 - slide * 470;
      Arcade.portrait(ctx, "01-sacha.png", sx, 215, 250, { color: "#ff8a3d", fallback: Arcade.sachaBust("idle") });
      Arcade.portrait(ctx, "05-elyre.png", ex, 215, 250, { color: "#9a5ad8", frame: "#ff9fd8", fallback: elyreBust });
      if (t > .5) {
        Arcade.shiny(ctx, "SACHA", sx, 380, 44, "#ffd23f", { shine: t });
        Arcade.shiny(ctx, "ÉLYRE", ex, 380, 44, "#ff8fd0", { shine: t });
      }
      if (t > .7) {
        const pop = Math.max(1, 2.2 - (t - .7) * 8);
        ctx.save();
        ctx.translate(480, 222);
        ctx.scale(pop, pop);
        Arcade.shiny(ctx, "VS", 0, 0, 110, "#ff4a3d", { shine: t });
        ctx.restore();
      }
      if (t > 1) {
        box(ctx, 250, 432, 460, 46, "#1b1d36dd", 14);
        outlined(ctx, (level > 1 ? "NIVEAU " + level + " · " : "") + (winsNeeded > 1 ? "Gagne deux manches !" : "Gagne une manche !"), 480, 455, 24, "#fff4dc", "#1b1d36");
      }
      ctx.restore();
    }

    function drawCrowd(ctx, lift = 0) {
      for (const person of crowd) {
        const hop = Math.abs(Math.sin(elapsed * (cheer ? 12 : 2.2) + person.phase)) * (cheer ? 12 : 2.5);
        const y = 306 - lift - person.row * 12 - hop;
        if (cheer) {
          ctx.strokeStyle = "#ffdeb1";
          ctx.lineWidth = 4;
          ctx.lineCap = "round";
          ctx.beginPath();
          ctx.moveTo(person.x - 9, y + 4); ctx.lineTo(person.x - 15, y - 12);
          ctx.moveTo(person.x + 9, y + 4); ctx.lineTo(person.x + 15, y - 12);
          ctx.stroke();
        }
        circle(ctx, person.x, y + 2, 11, 12, "#ffdeb1");
        circle(ctx, person.x + 3, y + 2, 1.6, 2, "#3d2c49");
        polygon(ctx, [[person.x - 17, y - 3], [person.x - 10, y - 19], [person.x, y - 23], [person.x + 10, y - 19], [person.x + 17, y - 3]], person.color);
        circle(ctx, person.x - 5, y - 13, 2.5, 2.5, "#ffffff88");
      }
    }

    function drawStage(ctx) {
      const decor = Arcade.spriteImage("decor-duel.jpg");
      if (decor) {
        // Décor dessiné : la cour du palais de nuit. La balustrade repasse devant la foule,
        // dont on ne voit que les chapeaux qui sautent.
        ctx.drawImage(decor, 0, -30, 960, 537);
        drawCrowd(ctx, 14);
        ctx.drawImage(decor, 0, 316, 960, 66, 0, 286, 960, 66);
      } else {
        // Duel de nuit dans la cour du palais : ciel violet, étoiles, lune, palais illuminé.
        const sky = ctx.createLinearGradient(0, 0, 0, 340);
        sky.addColorStop(0, "#120d36");
        sky.addColorStop(.55, "#3a2272");
        sky.addColorStop(1, "#c8587e");
        ctx.fillStyle = sky;
        ctx.fillRect(0, 0, 960, 500);
        for (const [x, y, phase] of stars) {
          const twinkle = .5 + .5 * Math.sin(elapsed * 2.5 + phase);
          circle(ctx, x, y, 1.2 + twinkle, 1.2 + twinkle, "#fff6dc" + (twinkle > .5 ? "ee" : "88"));
        }
        circle(ctx, 800, 150, 60, 60, "#fff3c41a");
        circle(ctx, 800, 150, 36, 36, "#fff6d8");
        circle(ctx, 812, 142, 30, 30, "#f1e6c0");
        circle(ctx, 790, 160, 6, 6, "#e2d4a8");
        circle(ctx, 806, 138, 4, 4, "#e2d4a8");
        // Silhouette du palais, fenêtres allumées
        ctx.fillStyle = "#2a1b52";
        ctx.fillRect(300, 190, 360, 140);
        for (const [x, w, h] of [[300, 50, 190], [610, 50, 190], [455, 50, 230]]) {
          ctx.fillRect(x, 330 - h, w, h);
          polygon(ctx, [[x - 8, 330 - h], [x + w + 8, 330 - h], [x + w / 2, 330 - h - 46]], "#2a1b52");
        }
        for (let i = 0; i < 14; i++) {
          const x = 318 + (i % 7) * 48, y = 214 + Math.floor(i / 7) * 46;
          box(ctx, x, y, 14, 22, (i * 7) % 5 ? "#ffd27a" : "#ff9f5a", 6);
        }
        for (const [x, y, w, h] of [[-40, 330, 260, 90], [180, 336, 200, 70], [620, 334, 220, 80], [860, 330, 220, 100]]) {
          circle(ctx, x, y, w, h, "#24194a");
        }
        drawCrowd(ctx);
        box(ctx, 0, 337, 960, 73, "#bc7953", 0);
        for (let row = 0; row < 3; row++) {
          for (let x = -17 + row % 2 * 20; x < 960; x += 40) {
            box(ctx, x, 342 + row * 23, 36, 18, row === 1 ? "#d59267" : "#e4a77b", 3);
          }
        }
        box(ctx, 0, 331, 960, 12, "#588e4d", 3);
        box(ctx, 0, 327, 960, 9, "#a7d668", 3);
        for (const x of [25, 201, 358, 602, 759, 935]) {
          box(ctx, x - 15, 100, 30, 309, "#ae6b53", 5);
          box(ctx, x - 11, 107, 20, 290, "#e0a57b", 4);
          for (let y = 122; y < 337; y += 23) box(ctx, x - 12, y, 24, 3, "#915e4f", 0);
          box(ctx, x - 23, 92, 46, 27, "#d4936d", 5);
          box(ctx, x - 23, 92, 46, 8, "#85b461", 5);
          box(ctx, x - 20, 393, 40, 17, "#9b614d", 4);
          const flicker = 1 + Math.sin(elapsed * 9 + x) * .08;
          circle(ctx, x, 80, 30 * flicker, 30 * flicker, "#ffb85a2e");
          box(ctx, x - 8, 70, 16, 20, "#ffd27a", 5);
          box(ctx, x - 10, 66, 20, 6, "#6b3d2e", 3);
        }
        for (const x of [108, 854]) {
          Arcade.scenery.terrace(ctx, x, 369, 51);
          Arcade.mushroom(ctx, x - 26, 324, 1.38, "#c479a6");
          Arcade.mushroom(ctx, x + 26, 324, 1.15, "#e39773");
        }
        Arcade.scenery.conduit(ctx, 285, 332, 26);
        Arcade.scenery.conduit(ctx, 674, 332, 26);
      }
      polygon(ctx, [[430, 80], [530, 80], [574, 342], [386, 342]], "#ffeb942b");
      const bob = Math.sin(elapsed * 2.4) * 5;
      box(ctx, 392, 322, 176, 21, "#aa6557");
      box(ctx, 392, 317, 176, 10, "#ffe0a2");
      box(ctx, 400, 332, 160, 5, "#dc9a71");
      // La bulle n'éclate qu'à la victoire du dernier niveau.
      const free = lastLevel && outcome === "win";
      if (!free && !Arcade.portraitImage("08-mica-bulle.png")) {
        circle(ctx, 480, 262 + bob, 43, 49, "#e5f4edab");
        circle(ctx, 480, 262 + bob, 40, 46, "#579bc153");
        circle(ctx, 458, 242 + bob, 6, 9, "#fffce7c9");
      }
      const micaY = free ? 286 : 250 + bob;
      const micaImage = Arcade.portraitImage(free ? "09-mica-libre.png" : "08-mica-bulle.png");
      if (micaImage) {
        // Mica dessiné d'après son portrait : dans la bulle, puis libre et sautant de joie.
        const size = free ? 110 + Math.abs(Math.sin(elapsed * 6)) * 6 : 100;
        ctx.drawImage(micaImage, 480 - size / 2, (free ? 282 - Math.abs(Math.sin(elapsed * 6)) * 14 : 262 + bob) - size / 2, size, size);
      } else {
        circle(ctx, 480, micaY + 14, 17, 22, "#92d9d4");
        circle(ctx, 480, micaY, 13, 14, "#ffdbb2");
        box(ctx, 464, micaY - 16, 32, 9, "#83d4c7");
        circle(ctx, 485, micaY, 2, 3, "#3f3c59");
      }
      if (!decor) {
        box(ctx, 0, 410, 960, 90, "#955f62", 0);
        box(ctx, 0, 408, 960, 5, "#eeb07e", 0);
        for (let i = 0; i < 17; i++) polygon(ctx, [[i * 59, 415], [i * 59 + 2, 415], [(i - 8) * 87 + 480, 500], [(i - 8) * 87 + 476, 500]], "#735361");
      }
    }

    function drawPlayer(ctx) {
      const { x, y, facing } = player;
      const height = floor - y;
      circle(ctx, x, floor + 4, Math.max(18, 40 - height * .08), 9, "#15233caa");
      let pose = "idle";
      if (player.hp <= 0 && (between || ending)) pose = "ko";
      else if (player.hurt > 0) pose = "hurt";
      else if (player.guard) pose = "guard";
      else if (player.attack > 0) pose = "attack";
      else if (y < floor) pose = "jump";
      else if (player.moving) pose = "run";
      const blink = player.hurt > 0 && Math.floor(player.hurt * 24) % 2 === 0;
      Arcade.drawSacha(ctx, x, y, { facing, pose, stride: player.stride, scale: 2.35, lamp: true, tint: blink ? "#ffd0d6" : null });
      if (player.guard) {
        const sx = x + facing * 46;
        circle(ctx, sx, y - 78, 26, 58, "#92d6ef77");
        circle(ctx, sx, y - 78, 15, 42, "#d8f6ff88");
        ctx.strokeStyle = "#e3f8ff";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.ellipse(sx, y - 78, 26, 58, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      if (player.attack > 0) {
        // Le faisceau de la lampe montre la portée exacte du coup.
        const t = player.attack / .22;
        const lx = x + facing * 78, ly = y - 64;
        // Le bout du faisceau s'arrête là où le coup porte encore : le bord de la robe d'Élyre.
        const end = x + facing * (tune.reach - 12);
        ctx.globalAlpha = Math.min(1, t * 1.6);
        polygon(ctx, [[lx, ly - 6], [end, ly - 34], [end, ly + 30], [lx, ly + 6]], "#fff3a0aa");
        polygon(ctx, [[lx, ly - 3], [end - facing * 8, ly - 14], [end - facing * 8, ly + 12], [lx, ly + 3]], "#ffffffcc");
        ctx.globalAlpha = 1;
      }
    }

    function drawBars(ctx) {
      // Barres de vie façon borne d'arcade : cadre en relief, jauge brillante,
      // traînée rouge des dégâts, et la jauge vire au rouge quand il reste peu de vie.
      const bar = (x, name, fighter, color, wins, right) => {
        const frame = ctx.createLinearGradient(0, 14, 0, 76);
        frame.addColorStop(0, "#3a3466");
        frame.addColorStop(1, "#14122a");
        box(ctx, x, 14, 400, 62, "#0b0a18", 14);
        box(ctx, x + 2, 16, 396, 58, frame, 13);
        Arcade.shiny(ctx, name, right ? x + 318 : x + 82, 33, 22, right ? "#ff8fd0" : "#ffd23f", { align: right ? "right" : "left", shine: elapsed + (right ? .8 : 0) });
        const bx = right ? x + 14 : x + 78, by = 47, bw = 308, bh = 20;
        box(ctx, bx - 3, by - 3, bw + 6, bh + 6, "#0b0a18", 8);
        box(ctx, bx, by, bw, bh, "#2a2440", 6);
        const ghost = bw * fighter.shown / fighter.max, fill = bw * fighter.hp / fighter.max;
        const low = fighter.hp > 0 && fighter.hp <= 30;
        const blink = low && Math.floor(elapsed * 6) % 2 === 0;
        const base = low ? "#ff4a3d" : color;
        const gauge = ctx.createLinearGradient(0, by, 0, by + bh);
        gauge.addColorStop(0, Arcade.mix(base, "#ffffff", blink ? .7 : .55));
        gauge.addColorStop(.45, base);
        gauge.addColorStop(1, Arcade.mix(base, "#000000", .3));
        const gx = right ? bx + bw - fill : bx, tx = right ? bx + bw - ghost : bx;
        if (ghost > 0) box(ctx, tx, by, ghost, bh, "#e0263e", 6);
        if (fill > 0) {
          box(ctx, gx, by, fill, bh, gauge, 6);
          box(ctx, gx + 4, by + 3, Math.max(0, fill - 8), 4, "#ffffff66", 2);
        }
        for (let i = 0; i < 2; i++) {
          const px = right ? x + 190 - i * 26 : x + 210 + i * 26;
          Arcade.star(ctx, px, 32, 10, i < wins ? "#ffd45e" : "#4a4466");
        }
      };
      bar(16, "SACHA", player, "#ffc35e", won, false);
      bar(544, "ÉLYRE", rival, "#f38fc6", lost, true);
      // Portraits qui réagissent, comme sur les bornes de combat : aïe, attaque, étourdie, victoire.
      const sachaMood = outcome === "win" ? "04-sacha-victoire.png" : player.hurt > 0 || player.hp <= 0 ? "02-sacha-aie.png" : "01-sacha.png";
      const elyreMood = ["dizzy", "ko"].includes(rival.state) ? "07-elyre-ko.png" : ["windup", "strike"].includes(rival.state) ? "06-elyre-attaque.png" : "05-elyre.png";
      Arcade.portrait(ctx, sachaMood, 50 + (player.hurt > 0 ? Math.sin(elapsed * 60) * 3 : 0), 45, 70, { color: player.hurt > 0 ? "#c0304a" : "#ff8a3d", fallback: Arcade.sachaBust(player.hurt > 0 ? "hurt" : "idle") });
      Arcade.portrait(ctx, elyreMood, 910 + (rival.hurt > 0 ? Math.sin(elapsed * 60) * 3 : 0), 45, 70, { color: rival.hurt > 0 ? "#c0304a" : "#9a5ad8", frame: "#ff9fd8", fallback: elyreBust });
      circle(ctx, 480, 44, 40, 40, "#0b0a18");
      const medal = ctx.createRadialGradient(470, 30, 4, 480, 44, 38);
      medal.addColorStop(0, "#5a4f9a");
      medal.addColorStop(1, "#1b1636");
      circle(ctx, 480, 44, 36, 36, medal);
      outlined(ctx, "MANCHE", 480, 30, 12, "#fff4dc", "#1b1d36");
      Arcade.shiny(ctx, String(Math.min(3, round)), 480, 54, 34, "#7fe3ff", { shine: elapsed });
    }

    function drawHints(ctx) {
      if (between || ending) return;
      if (rival.state === "windup") {
        const t = elapsed;
        const bounce = Math.abs(Math.sin(t * 9)) * 8;
        Arcade.box(ctx, rival.x - 24, floor - 290 - bounce, 48, 52, "#ff3b5c", 12);
        Arcade.polygon(ctx, [[rival.x - 8, floor - 239 - bounce], [rival.x + 8, floor - 239 - bounce], [rival.x, floor - 228 - bounce]], "#ff3b5c");
        outlined(ctx, "!", rival.x, floor - 263 - bounce, 42, "#ffffff", "#7a1028");
        if (lessons.guard < 3) Arcade.prompt(ctx, player.x, floor - 205 - (player.y < floor ? floor - player.y : 0), "down", "Protège-toi !", { pulse: t });
      } else if ((rival.state === "dizzy" && rival.timer < tune.dizzy - .45 || rival.state === "recover" && rival.timer < tune.recover - .45) && lessons.hit < 3) {
        Arcade.prompt(ctx, rival.x, floor - 245, "action", "À toi, frappe !", { pulse: elapsed, color: "#ffe27a" });
      } else if (rival.state === "dizzy") {
        outlined(ctx, "À toi !", rival.x, floor - 215, 26, "#ffe27a");
      }
    }

    newRound();
    return {
      update(dt, input) {
        if (fx.step(dt)) return;
        elapsed += dt;
        cheer = Math.max(0, cheer - dt);
        if (intro > 0) {
          const before = intro;
          intro -= dt;
          if (input.pressed("action") && INTRO - intro > 1) intro = Math.min(intro, .3);
          if (!slammed && INTRO - intro > .7) {
            slammed = true;
            api.sound("boom");
            fx.shake(10, .3);
          }
          if (before > 0 && intro <= 0) {
            intro = 0;
            rival.timer = 2;
            api.sound("go");
            fx.banner("MANCHE 1", { sub: "En garde !", life: 1.5, size: 64 });
          }
          return;
        }
        for (const fighter of [player, rival]) fighter.shown = Math.max(fighter.hp, fighter.shown - dt * 45);
        if (ending) {
          ending -= dt;
          if (ending <= 0) {
            if (outcome === "win") api.win();
            else api.lose("La princesse a gagné deux manches. Quand le « ! » rouge apparaît, maintiens ↓. Dès qu’elle a les étoiles autour de la tête, frappe avec Espace.");
          }
          return;
        }
        if (between) {
          between -= dt;
          if (between <= 0) {
            between = 0;
            round += 1;
            newRound();
          }
          return;
        }
        updatePlayer(dt, input);
        updateRival(dt);
        checkRound();
      },
      hud() {
        return [];
      },
      draw(ctx, preview = false) {
        fx.begin(ctx);
        drawStage(ctx);
        drawDangerZone(ctx);
        drawElyre(ctx);
        drawPlayer(ctx);
        fx.draw(ctx);
        drawHints(ctx);
        fx.end(ctx);
        drawBars(ctx);
        fx.drawScreen(ctx);
        if (intro > 0 && !preview) drawIntro(ctx);
        if (ending && outcome === "win" && lastLevel) {
          // Victoire : Sacha et Mica réunis montent depuis le bas de l'écran.
          const rise = Math.min(1, (2.2 - ending) / .5);
          const lift = (1 - rise) * 200;
          Arcade.portrait(ctx, "04-sacha-victoire.png", 140, 400 + lift, 190, { color: "#ff8a3d", fallback: Arcade.sachaBust("attack") });
          Arcade.portrait(ctx, "09-mica-libre.png", 820, 400 + lift, 190, { color: "#3fbfb0", frame: "#7fe3d0" });
        }
      },
      debug: { skipIntro() { intro = 0; rival.timer = 1.2; }, get intro() { return intro; }, get player() { return player; }, get rival() { return rival; }, get score() { return { won, lost, round }; }, fx, tune }
    };
  }
});
