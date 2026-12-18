"use strict";

Arcade.rooms.push({
  id: "arene", title: "Duel contre la princesse", color: "#ff9fbb", genre: "Duel d’arcade",
  briefing: "La princesse Élyre retient Mica dans une bulle. Quand elle lève son ruban, protège-toi ou saute. Juste après, frappe-la avec ta lampe ! Gagne deux manches.",
  goal: "Protège-toi, puis frappe !",
  keys: [["← →", "Se déplacer"], ["↓", "Se protéger (maintenir)"], ["↑", "Sauter"], ["Espace", "Frapper avec la lampe"]],
  controls: "← → Se déplacer · ↑ Sauter · ↓ Se protéger · Espace Frapper avec la lampe",
  success: "La bulle a éclaté. Sacha et Mica sont réunis !",
  music: "arene",
  create(api) {
    const { box, circle, polygon, clamp, outlined } = Arcade;
    const floor = 410, maxHealth = 100;
    const easy = api.easy;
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
    const spacing = 96;            // distance minimale entre les deux combattants
    let won = 0, lost = 0, round = 1, elapsed = 0, between = 0, ending = 0, outcome = "";
    const lessons = { guard: 0, hit: 0, blocked: 0, far: 0 };
    let player, rival;

    function newRound() {
      player = { x: 250, y: floor, vy: 0, kb: 0, hp: maxHealth, shown: maxHealth, facing: 1,
        guard: false, attack: 0, cooldown: 0, hurt: 0, stride: 0, moving: false };
      rival = { x: 710, kb: 0, hp: maxHealth, shown: maxHealth, facing: -1, state: "rest",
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
        rival.guarding = rival.shield > 0 && !rival.hurt || !easy && rival.pattern % 2 === 1 && rival.timer > .2 && gap < 170;
        if (gap > 135 && !rival.guarding && !rival.hurt) {
          rival.x += rival.facing * tune.walk * dt;
          rival.stride += dt * 9;
        }
        if (rival.timer <= 0 && gap < 175 && !rival.hurt && !rival.shield) {
          rival.state = "windup";
          rival.timer = tune.windup;
          rival.pattern += 1;
          rival.reach = rival.pattern % 3 === 0 ? tune.longRibbon : tune.shortRibbon;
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
        if (won >= 2) {
          ending = 1.8;
          outcome = "win";
          fx.banner("VICTOIRE !", { life: 1.8, size: 72 });
        } else {
          between = 2.4;
          fx.banner("MANCHE GAGNÉE !", { life: 1.6, size: 58 });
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
      if (state === "strike") {
        const length = ribbonLength();
        const sx = x + facing * 44, sy = y - 78;
        const tipX = x + facing * length, tipY = y - 66;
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
      if (state === "dizzy" || state === "ko") {
        for (let i = 0; i < 3; i++) {
          const a = elapsed * 5 + i * Math.PI * 2 / 3;
          Arcade.star(ctx, x + Math.cos(a) * 30, y - (state === "ko" ? 125 : 170) + Math.sin(a) * 9, 8, "#ffe27a");
        }
      }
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

    function drawStage(ctx) {
      ctx.save();
      ctx.scale(1, 1.36);
      Arcade.scenery.landscape(ctx);
      ctx.restore();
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
      }
      for (const x of [108, 854]) {
        Arcade.scenery.terrace(ctx, x, 369, 51);
        Arcade.mushroom(ctx, x - 26, 324, 1.38, "#c479a6");
        Arcade.mushroom(ctx, x + 26, 324, 1.15, "#e39773");
      }
      Arcade.scenery.conduit(ctx, 285, 332, 26);
      Arcade.scenery.conduit(ctx, 674, 332, 26);
      polygon(ctx, [[430, 80], [530, 80], [574, 342], [386, 342]], "#ffeb942b");
      const bob = Math.sin(elapsed * 2.4) * 5;
      box(ctx, 392, 322, 176, 21, "#aa6557");
      box(ctx, 392, 317, 176, 10, "#ffe0a2");
      box(ctx, 400, 332, 160, 5, "#dc9a71");
      const free = won >= 2 && outcome === "win";
      if (!free) {
        circle(ctx, 480, 262 + bob, 43, 49, "#e5f4edab");
        circle(ctx, 480, 262 + bob, 40, 46, "#579bc153");
        circle(ctx, 458, 242 + bob, 6, 9, "#fffce7c9");
      }
      const micaY = free ? 286 : 250 + bob;
      circle(ctx, 480, micaY + 14, 17, 22, "#92d9d4");
      circle(ctx, 480, micaY, 13, 14, "#ffdbb2");
      box(ctx, 464, micaY - 16, 32, 9, "#83d4c7");
      circle(ctx, 485, micaY, 2, 3, "#3f3c59");
      box(ctx, 0, 410, 960, 90, "#955f62", 0);
      box(ctx, 0, 408, 960, 5, "#eeb07e", 0);
      for (let i = 0; i < 17; i++) polygon(ctx, [[i * 59, 415], [i * 59 + 2, 415], [(i - 8) * 87 + 480, 500], [(i - 8) * 87 + 476, 500]], "#735361");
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
      const bar = (x, name, fighter, color, wins, right) => {
        box(ctx, x, 14, 400, 62, "#1b1d36e6", 14);
        outlined(ctx, name, right ? x + 386 : x + 14, 33, 20, "#fff4dc", "#1b1d36", right ? "right" : "left");
        const bx = x + 14, by = 48, bw = 372, bh = 18;
        box(ctx, bx, by, bw, bh, "#3b3552", 6);
        const ghost = bw * fighter.shown / maxHealth, fill = bw * fighter.hp / maxHealth;
        const low = fighter.hp > 0 && fighter.hp <= 30 && Math.floor(elapsed * 6) % 2 === 0;
        if (right) {
          box(ctx, bx + bw - ghost, by, ghost, bh, "#ffffff", 6);
          box(ctx, bx + bw - fill, by, fill, bh, low ? "#ff6b6b" : color, 6);
        } else {
          box(ctx, bx, by, ghost, bh, "#ffffff", 6);
          box(ctx, bx, by, fill, bh, low ? "#ff6b6b" : color, 6);
        }
        for (let i = 0; i < 2; i++) {
          const px = right ? x + 250 - i * 26 : x + 150 + i * 26;
          Arcade.star(ctx, px, 32, 10, i < wins ? "#ffd45e" : "#4a4466");
        }
      };
      bar(16, "SACHA", player, "#ffc35e", won, false);
      bar(544, "ÉLYRE", rival, "#f38fc6", lost, true);
      box(ctx, 430, 22, 100, 38, "#1b1d36e6", 10);
      outlined(ctx, "Manche " + Math.min(3, round), 480, 41, 17, "#ffe9a8", "#1b1d36");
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
      draw(ctx) {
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
      },
      debug: { get player() { return player; }, get rival() { return rival; }, get score() { return { won, lost, round }; }, fx, tune }
    };
  }
});
