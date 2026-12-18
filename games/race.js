"use strict";

Arcade.rooms.push({
  id: "course", title: "Circuit des comètes", color: "#ffd176", genre: "Course-poursuite",
  briefing: "Cours jusqu’à la ligne de départ en sautant sur les monstres, puis fais la course en kart contre sept pilotes. Attrape les étoiles, évite les bananes et les bombes !",
  goal: "Cours jusqu’au DÉPART →",
  pitch: "Saute sur les monstres, puis gagne la course de karts !",
  // Niveau 2 : directement sur la grille (les feux de départ servent de compte à rebours).
  levels: [
    { name: "Le grand départ", goal: "Cours jusqu’au DÉPART →" },
    { name: "Course au coucher du soleil", ownIntro: true }
  ],
  keys: [["← →", "Courir / tourner"], ["↑ Espace", "Sauter"], ["↓", "Passage secret"], ["Espace", "Turbo (en kart)"], ["L", "Carapace (en kart)"]],
  music: "course",
  controls: "← → Courir ou diriger · ↑ Sauter ou accélérer · ↓ Passage secret ou frein · Espace Sauter ou turbo · L Lancer une carapace",
  success: "Au bout du circuit, Sacha reconnaît le fanion de Mica. Il flotte à l’entrée du château.",
  create(api) {
    const { circle, box, polygon, label, clamp } = Arcade;
    const level = api.level ?? 1;
    const sunset = level >= 2;
    const finish = sunset ? 5000 : 3500;
    const lookahead = 340;
    const horizon = 168;
    const lanes = [-.78, -.39, 0, .39, .78];
    const player = { number: 1, paint: "#ef8b45", trim: "#ffe6ae", gear: "#59458d", shape: "visor" };
    const field = [
      { paint: "#bf62b2", trim: "#ffe087", gear: "#71448f", shape: "ears", x: -.65, z: 108, pace: 79 },
      { paint: "#41bfa4", trim: "#e9ffd5", gear: "#357a72", shape: "fin", x: .6, z: 112, pace: 82 },
      { paint: "#f7bd4e", trim: "#ee865f", gear: "#a3536d", shape: "visor", x: -.28, z: 166, pace: 84 },
      { paint: "#678cdd", trim: "#e6f4ff", gear: "#42657f", shape: "ears", x: .30, z: 168, pace: 88 },
      { paint: "#ee766f", trim: "#ffe6a5", gear: "#7e5266", shape: "fin", x: -.71, z: 227, pace: 91 },
      { paint: "#a8cc5a", trim: "#edffd3", gear: "#72629a", shape: "ears", x: .68, z: 229, pace: 94 },
      { paint: "#9870d2", trim: "#ffd3df", gear: "#6d549c", shape: "visor", x: .0, z: 270, pace: 96 }
    ].map((racer, index) => ({...racer, number: index + 2, baseLane: racer.x, slow: 0, pace: racer.pace + (sunset ? 9 : 0)}));
    const impacts = {
      banana: { label: "BANANE !", speed: 43, duration: 1.15, sound: "slip", color: "#ffe46a" },
      bomb: { label: "BOUM !", speed: 30, duration: 1.6, sound: "boom", color: "#ff9d5c" },
      pileup: { label: "CARAMBOLAGE !", speed: 26, duration: 1.8, sound: "crash", color: "#ff8a8a" },
      kart: { label: "ACCROCHAGE !", speed: 47, duration: .9, sound: "crash", color: "#ffb38a" }
    };
    const fx = Arcade.createFx();
    const ordinal = n => n === 1 ? "1er" : n + "e";
    const items = [
      { kind: "star", x: 0, z: 70 },
      { kind: "banana", x: .39, z: 192 },
      { kind: "bomb", x: -.78, z: 240 },
      { kind: "banana", x: -.39, z: 283 }
    ];
    for (let row = 0, z = 325; z < finish - 120; row++, z += api.easy ? 149 : 119) {
      const first = (row * 2 + 2) % lanes.length;
      const second = (first + 2 + row % 2) % lanes.length;
      const third = (first + 1) % lanes.length;
      items.push({kind: "star", x: lanes[first], z});
      items.push({kind: row % 3 === 1 ? "bomb" : "banana", x: lanes[second], z: z + 18});
      if (row % 4 === 3) {
        items.push({kind: "pileup", x: lanes[third] * .76, z: z + 64});
      } else if (!api.easy) {
        items.push({kind: row % 2 ? "banana" : "bomb", x: lanes[third], z: z + 58});
      }
    }

    let distance = 0, speed = 0, lane = 0, elapsed = 0;
    let turboCharge = 1, turboTime = 0, starTime = 0, slowTime = 0, impact;
    const shells = [];
    let shellCooldown = 0, shellHitTime = 0;
    let atGrid = false, countdown = 0, finished = 0, finalRank = 0;
    let spin = 0, spinTime = 0, spinTotal = 1, hop = 0, lastRank = 8, rankCooldown = 0, smoke = 0, sinceStart = 0, rankPulse = 0, rankUp = true;
    const taught = { star: false, banana: false };
    function toGrid() {
      atGrid = true;
      countdown = 1.8;
      fx.banner("3", { life: .6, size: 110, color: "#e8202a" });
      api.sound("tick");
    }
    const startPath = Arcade.createStartPath(api, toGrid);
    if (sunset) toGrid();

    function curve(z) {
      return Math.sin(z / 233) * 112 + Math.sin(z / 440) * 65;
    }

    function project(x, z) {
      const t = 1 - (z - distance) / lookahead;
      const scale = t * t;
      const half = 54 + scale * 365;
      return { x: 480 + (curve(z) - curve(distance)) * t * 1.8 + x * half, y: horizon + scale * 319, scale, half };
    }

    function drawRoadside(ctx) {
      const firstPatch = Math.ceil(distance / 47) * 47;
      for (let z = firstPatch + 282; z >= firstPatch; z -= 47) {
        const index = Math.floor(z / 47);
        for (const side of [-1, 1]) {
          const verge = project(side * (1.22 + index % 4 * .12), z);
          const s = .48 + verge.scale * 3;
          for (let clump = 0; clump < 3; clump++) {
            const x = verge.x + side * clump * s * 5;
            circle(ctx, x, verge.y - s * (clump % 2), s * 2.9, s * 1.1, "#3d9b4a85");
            circle(ctx, x + s, verge.y - s * 1.5, s * 1.4, s * .77, "#d5f780aa");
          }
        }
        const side = index % 2 === 0 ? 1 : -1;
        const distanceFromRoad = index % 3 === 1 ? 1.63 : 1.49;
        const prop = project(side * distanceFromRoad, z);
        const size = 9 + prop.scale * 35;
        if (index % 3 === 0) Arcade.scenery.conduit(ctx, prop.x, prop.y, size);
        else if (index % 3 === 1) Arcade.scenery.terrace(ctx, prop.x, prop.y, size);
        else Arcade.mushroom(ctx, prop.x, prop.y, size / 16, side === 1 ? "#be7bad" : "#e99b79");

        const flag = project(-side * 1.20, z);
        const height = 13 + flag.scale * 49;
        box(ctx, flag.x - 1, flag.y - height, 2 + flag.scale * 3, height, "#446052", 1);
        polygon(ctx, [[flag.x,flag.y-height],[flag.x+height*.48,flag.y-height*.85],[flag.x,flag.y-height*.66]], "#ffdf86");
      }
    }

    function drawKart(ctx, x, y, width, pilot, steering = 0, flash = false, turn = 1) {
      ctx.save();
      ctx.translate(x, y);
      const scale = width / 100;
      // turn < 1 écrase le kart horizontalement : il a l'air de tourner sur lui-même.
      ctx.scale(scale * (Math.sign(turn) || 1) * Math.max(.18, Math.abs(turn)), scale);
      ctx.rotate(steering);
      circle(ctx, 0, 15, 56, 13, "#24345078");
      // Kart dessiné (vu de dos) : celui de Sacha, ou celui de l'adversaire dans sa couleur.
      const file = pilot === player ? "kart-sacha.png" : "kart-" + pilot.paint.slice(1) + ".png";
      if (Arcade.drawSprite(ctx, file, 0, 24, 100, { alpha: flash ? .55 : 1 })) {
        ctx.restore();
        return;
      }
      for (const side of [-1, 1]) {
        box(ctx, side * 33 - 9, -38, 18, 30, "#273042", 7);
        box(ctx, side * 43 - 12, -9, 24, 34, "#1c2639", 8);
        box(ctx, side * 47 - 4, -1, 8, 15, "#8995ab", 4);
        box(ctx, side * 31 - 6, -30, 12, 24, "#3c4760", 5);
      }
      polygon(ctx, [[-19,-41],[19,-41],[41,5],[36,19],[-36,19],[-41,5]], "#384763");
      box(ctx, -42, -15, 84, 23, pilot.paint, 10);
      box(ctx, -28, -35, 56, 33, "#303951", 10);
      box(ctx, -20, -30, 40, 35, "#4a5775", 9);
      circle(ctx, 0, -31, 23, 16, pilot.gear);
      const helmet = flash ? "#fff4d2" : pilot.trim;
      if (pilot.shape === "ears") {
        circle(ctx, -14, -58, 6, 12, helmet);
        circle(ctx, 14, -58, 6, 12, helmet);
      } else if (pilot.shape === "fin") {
        polygon(ctx, [[-10,-50],[9,-70],[13,-50]], helmet);
      }
      circle(ctx, 0, -48, 18, 15, helmet);
      box(ctx, -15, -45, 30, 9, pilot.gear, 4);
      box(ctx, -26, -19, 52, 33, flash ? "#fff4d2" : pilot.paint, 10);
      box(ctx, -40, 4, 80, 14, pilot.trim, 6);
      box(ctx, -37, 6, 14, 7, "#b64f72", 3);
      box(ctx, 23, 6, 14, 7, "#b64f72", 3);
      circle(ctx, 0, 5, 10, 10, "#26364e");
      ctx.restore();
      if (width >= 29 && Math.abs(turn) > .6) {
        ctx.font = "bold " + Math.round(13 * scale) + "px sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillStyle = "#fff5db";
        ctx.fillText(String(pilot.number), x - Math.sin(steering) * 5 * scale, y + Math.cos(steering) * 5 * scale);
      }
    }

    function drawItem(ctx, item, point) {
      const {x, y, scale} = point;
      const size = 8 + 25 * scale;
      circle(ctx, x, y + size * .15, size * 1.1, size * .29, "#2a324f86");
      if (item.kind === "shell") {
        const spin = Math.sin(elapsed * 20);
        box(ctx, x - size * 1.35, y - size * .21, size * 1.52, size * .14, "#a9f6b6a0", 3);
        circle(ctx, x, y - size * .48, size * .61, size * .45, "#263e51");
        circle(ctx, x, y - size * .57, size * .52, size * .36, "#91e1a3");
        circle(ctx, x + spin * size * .24, y - size * .62, size * .16, size * .16, "#4e8688");
        return;
      }
      if (item.kind === "star") {
        const height = y - size * (.83 + Math.sin(elapsed * 6 + item.z) * .09);
        circle(ctx, x, height, size * 1.05, size * 1.05, "#ffe18d49");
        Arcade.star(ctx, x, height, size, "#ffaf48");
        Arcade.star(ctx, x, height - 1, size * .79, "#fff07c");
        return;
      }
      if (item.kind === "banana") {
        polygon(ctx, [[x-size,y],[x-size*.57,y+size*.12],[x-size*.18,y-size*.19],
          [x-size*.11,y-size*.86],[x+size*.12,y-size],[x+size*.30,y-size*.21],
          [x+size*.94,y-size*.08],[x+size*.54,y+size*.27],[x-size*.48,y+size*.31]], "#b96e3e");
        polygon(ctx, [[x-size*.91,y-size*.07],[x-size*.45,y],[x-size*.25,y-size*.26],
          [x-size*.08,y-size*.89],[x+size*.09,y-size*.9],[x+size*.23,y-size*.26],
          [x+size*.84,y-size*.13],[x+size*.53,y+size*.14],[x-size*.43,y+size*.20]], "#ffe46a");
        return;
      }
      if (item.kind === "bomb") {
        circle(ctx, x, y - size * .48, size * .65, size * .58, "#554a79");
        circle(ctx, x - size * .15, y - size * .64, size * .15, size * .13, "#c8aeeb");
        box(ctx, x-size*.16, y-size*1.13, size*.31, size*.32, "#e29c88", 2);
        Arcade.star(ctx, x + size * .15, y - size * 1.23, size * (.24 + Math.sin(elapsed * 8) * .09), "#ffdf80");
        return;
      }
      drawKart(ctx, x - size * .44, y, size * 1.24, field[0], -.27);
      drawKart(ctx, x + size * .45, y + size * .13, size * 1.3, field[2], .33);
      Arcade.star(ctx, x, y - size * .75, size * .31, "#ffeb89");
    }

    function slow(kind) {
      if (slowTime > (impact?.duration ?? 0) * .62) return;
      impact = impacts[kind];
      slowTime = impact.duration * (api.easy ? .72 : 1);
      const reduction = api.easy ? .66 : .48;
      speed = Math.min(speed, Math.max(impact.speed, speed * reduction));
      api.sound(impact.sound);
      const kart = project(lane, distance + 17);
      fx.hitstop(.07);
      fx.popup(kart.x, kart.y - 120, impact.label, { key: "kart", color: impact.color, size: 40, life: 1.2 });
      if (kind === "banana") {
        spin = Math.PI * 4;
        spinTime = spinTotal = slowTime;
        fx.burst(kart.x, kart.y - 10, { count: 10, colors: ["#ffe46a", "#fff7c2"], speed: 220, size: 6, gravity: 300 });
      } else if (kind === "bomb") {
        hop = 1;
        fx.shake(14, .4);
        fx.flash("#fff1c0", .25);
        fx.burst(kart.x, kart.y - 30, { count: 18, colors: ["#ff9d5c", "#ffd45e", "#7a6f8f", "#4a4560"], speed: 300, size: 12, shape: "puff", gravity: -60, life: .7 });
        fx.ring(kart.x, kart.y - 30, { color: "#ffd45e", radius: 120, width: 10 });
      } else {
        spin = Math.PI * 2;
        spinTime = spinTotal = .5;
        fx.shake(7, .25);
        fx.burst(kart.x, kart.y - 20, { count: 12, colors: ["#fff4b0", "#ffffff", "#ffb38a"], speed: 260, size: 5, shape: "star" });
      }
    }

    function updateRivals(dt, previousDistance, previousLane) {
      field.forEach((racer, index) => {
        racer.slow = Math.max(0, racer.slow - dt);
        if (racer.spin) racer.spin = Math.max(0, racer.spin - dt * 1.4);
        if (racer.shellHit) racer.shellHit = Math.max(0, racer.shellHit - dt);
        const previousGap = racer.z - previousDistance;
        const previousX = racer.x;
        racer.z += dt * (racer.slow ? racer.pace * .52 : racer.pace);
        const change = Math.sin(elapsed * (.72 + index * .062) + index * 1.48) * .26;
        racer.x = clamp(racer.baseLane + change, -.86, .86);
        const gap = racer.z - distance;
        const passed = gap * previousGap <= 0;
        const sideDistance = Math.min(Math.abs(racer.x - lane), Math.abs(previousX - previousLane));
        if ((passed || Math.abs(gap) < 11) && sideDistance < (api.easy ? .105 : .16)) {
          slow(racer.slow ? "pileup" : "kart");
          racer.slow = 1.15;
        }
      });
      field.forEach((racer, index) => {
        if (racer.slow) return;
        for (let otherIndex = index + 1; otherIndex < field.length; otherIndex++) {
          const other = field[otherIndex];
          if (other.slow || Math.abs(racer.z - other.z) > 10 || Math.abs(racer.x - other.x) > .15) continue;
          racer.slow = 1.15;
          other.slow = 1.25;
          break;
        }
      });
    }

    function updateShells(dt, input) {
      shellCooldown = Math.max(0, shellCooldown - dt);
      shellHitTime = Math.max(0, shellHitTime - dt);
      if (input.pressed("throw") && !shellCooldown) {
        shells.push({kind: "shell", x: lane, z: distance + 16, remaining: 1.7});
        shellCooldown = 1.15;
        api.sound("throw");
      }
      for (let i = shells.length - 1; i >= 0; i--) {
        const shell = shells[i];
        const from = shell.z;
        shell.z += dt * 268;
        shell.remaining -= dt;
        let target;
        for (const racer of field) {
          if (racer.z < from - 8 || racer.z > shell.z + 8 || Math.abs(racer.x - shell.x) >= .16) continue;
          if (!target || racer.z < target.z) target = racer;
        }
        if (target) {
          target.slow = Math.max(target.slow, 1.65);
          target.shellHit = .38;
          target.spin = 1;
          shellHitTime = 1.05;
          api.sound("bonk");
          const hit = project(target.x, Math.max(target.z, distance + 20));
          fx.popup(hit.x, hit.y - 30 - 60 * hit.scale, "TOUCHÉ !", { color: "#9ff0b0", size: 20 + 20 * hit.scale });
          fx.burst(hit.x, hit.y - 20 * hit.scale, { count: 10, colors: ["#9ff0b0", "#ffffff"], speed: 160, size: 4, shape: "star" });
        }
        if (target || shell.remaining <= 0 || shell.z > finish || shell.z < distance) shells.splice(i, 1);
      }
    }

    function currentRank() {
      return field.filter(racer => racer.z > distance).length + 1;
    }

    function drawSpeedLines(ctx, power, color) {
      // Les traits de vitesse restent sous l'affichage du haut.
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 84, 960, 416);
      ctx.clip();
      ctx.strokeStyle = color;
      ctx.lineWidth = 3;
      ctx.globalAlpha = Math.min(1, power);
      for (let i = 0; i < 14; i++) {
        const a = i / 14 * Math.PI * 2 + Math.floor(elapsed * 20) * .7;
        const r1 = 330 + (i * 53 + elapsed * 900) % 140, r2 = r1 + 70;
        const cx = 480, cy = 230;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1 * .62);
        ctx.lineTo(cx + Math.cos(a) * r2, cy + Math.sin(a) * r2 * .62);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      ctx.restore();
    }

    // Feu de départ suspendu : rouge, rouge, rouge… puis tout vert.
    function drawStartLights(ctx) {
      const lit = countdown > 0 ? 4 - Math.max(1, Math.ceil(countdown / .6)) : 4;
      const go = countdown <= 0;
      ctx.save();
      if (go) ctx.globalAlpha = Math.max(0, 1 - (sinceStart - .5) / .5);
      box(ctx, 360, 76, 8, 14, "#2a2440", 2);
      box(ctx, 592, 76, 8, 14, "#2a2440", 2);
      box(ctx, 352, 84, 256, 56, "#0b0a18", 16);
      box(ctx, 356, 88, 248, 48, "#2a2440", 13);
      for (let i = 0; i < 3; i++) {
        const x = 410 + i * 70, on = go || i < lit;
        const color = go ? "#4dff7a" : "#ff3b3b";
        circle(ctx, x, 112, 20, 20, "#0b0a18");
        if (on) {
          circle(ctx, x, 112, 30, 30, color + "40");
          const lamp = ctx.createRadialGradient(x - 5, 106, 2, x, 112, 18);
          lamp.addColorStop(0, "#ffffff");
          lamp.addColorStop(.35, color);
          lamp.addColorStop(1, Arcade.mix(color, "#000000", .5));
          circle(ctx, x, 112, 17, 17, lamp);
        } else circle(ctx, x, 112, 17, 17, "#3b2030");
      }
      ctx.restore();
    }

    function drawRaceHud(ctx) {
      const rank = finished ? finalRank : currentRank();
      box(ctx, 14, 12, 150, 64, "#1b1d36e0", 14);
      const pulse = 1 + Math.sin(rankPulse / .6 * Math.PI) * .45;
      ctx.save();
      ctx.translate(70, 44);
      ctx.scale(pulse, pulse);
      const flash = rankPulse > 0 ? (rankUp ? "#7fff9a" : "#ff7a7a") : rank === 1 ? "#ffd23f" : rank <= 3 ? "#ffa64a" : "#fff4dc";
      Arcade.outlined(ctx, ordinal(rank), 0, 0, 46, flash, "#0b0a18");
      ctx.restore();
      Arcade.outlined(ctx, "/ 8", 132, 54, 20, "#bdc9dc", "#1b1d36");
      // Barre de progression : tous les pilotes et l'arrivée.
      const left = 200, width = 520;
      box(ctx, left - 16, 12, width + 64, 64, "#1b1d36e0", 14);
      box(ctx, left, 40, width, 10, "#3b3552", 5);
      for (const racer of field) circle(ctx, left + width * clamp(racer.z / finish, 0, 1), 45, 6, 6, racer.paint);
      circle(ctx, left + width * clamp(distance / finish, 0, 1), 45, 10, 10, "#1b1d36");
      circle(ctx, left + width * clamp(distance / finish, 0, 1), 45, 8, 8, player.paint);
      for (let i = 0; i < 6; i++) box(ctx, left + width + 10 + (i % 2) * 7, 31 + Math.floor(i / 2) * 7, 7, 7, (i + Math.floor(i / 2)) % 2 ? "#283849" : "#fff3cb", 0);
      Arcade.outlined(ctx, "ARRIVÉE", left + width + 22, 64, 11, "#fff4dc", "#1b1d36");
      // Pouvoirs : touche à appuyer, nom du pouvoir, et jauge tant qu'il recharge.
      box(ctx, 772, 12, 174, 64, "#1b1d36e0", 14);
      const ready = turboCharge >= 1 && !slowTime;
      ctx.globalAlpha = ready ? 1 : .45;
      Arcade.keycap(ctx, 815, 34, "action", { size: 14, glow: ready && Math.sin(elapsed * 8) > 0 });
      ctx.globalAlpha = 1;
      if (ready) Arcade.outlined(ctx, "TURBO", 815, 62, 14, "#7fe3d0", "#1b1d36");
      else {
        box(ctx, 790, 57, 50, 8, "#3b3552", 4);
        box(ctx, 790, 57, 50 * turboCharge, 8, "#5aa59a", 4);
      }
      const shellReady = !shellCooldown;
      ctx.globalAlpha = shellReady ? 1 : .45;
      Arcade.keycap(ctx, 902, 34, "throw", { size: 14, glow: shellReady && Math.sin(elapsed * 8 + 1) > 0 });
      ctx.globalAlpha = 1;
      Arcade.outlined(ctx, "CARAPACE", 902, 62, 13, shellReady ? "#9ff0b0" : "#6d7f78", "#1b1d36");
    }

    return {
      update(dt, input) {
        if (!atGrid) {
          startPath.update(dt, input);
          return;
        }
        if (fx.step(dt)) return;
        elapsed += dt;
        if (countdown > 0) {
          const before = Math.ceil(countdown / .6);
          countdown = Math.max(0, countdown - dt);
          const after = Math.max(0, Math.ceil(countdown / .6));
          if (after !== before) {
            if (after > 0) {
              fx.banner(String(after), { life: .6, size: 110, color: ["#e8202a", "#ff7a00", "#ffc400"][3 - after] });
              api.sound("tick");
            } else {
              fx.banner("PARTEZ !", { life: .8, size: 90 });
              api.sound("go");
            }
          }
          return;
        }
        turboTime = Math.max(0, turboTime - dt);
        starTime = Math.max(0, starTime - dt);
        slowTime = Math.max(0, slowTime - dt);
        spinTime = Math.max(0, spinTime - dt);
        hop = Math.max(0, hop - dt * 1.6);
        rankCooldown = Math.max(0, rankCooldown - dt);
        if (!finished && input.pressed("action") && turboCharge >= 1 && !slowTime) {
          turboCharge = 0;
          turboTime = 2.5;
          api.sound("turbo");
          const kart = project(lane, distance + 17);
          fx.popup(kart.x, kart.y - 120, "TURBO !", { key: "kart", color: "#7fe3d0", size: 40 });
        }
        turboCharge = Math.min(1, turboCharge + dt / 9);
        let target = finished ? 60 : input.down("up") ? 104 : input.down("down") ? 30 : 73;
        if (slowTime) target = api.easy ? Math.min(target, impact.speed + 14) : Math.min(target, impact.speed);
        else if (starTime) target = Math.max(target, 166);
        else if (turboTime) target = Math.max(target, 148);
        speed += (target - speed) * Math.min(1, dt * 4);
        const previousLane = lane, previousDistance = distance;
        if (!finished) lane = clamp(lane + input.x * dt * 1.58, -.93, .93);
        sinceStart += dt;
        // Fumée des pneus dans les virages, étincelles en turbo ou avec l'étoile.
        smoke -= dt;
        if (smoke <= 0 && speed > 60 && (input.x || turboTime || starTime)) {
          smoke = .05;
          const kart = project(lane, distance + 17);
          const side = input.x ? -input.x : (Math.random() < .5 ? -1 : 1);
          if (input.x) fx.burst(kart.x + side * 26, kart.y + 10, { count: 1, colors: ["#eef0f6aa"], speed: 50, size: 7, gravity: -60, shape: "puff", life: .5, angle: Math.PI / 2 });
          if (turboTime || starTime) fx.burst(kart.x + side * 20, kart.y + 14, { count: 2, colors: ["#fff07c", "#ffb347"], speed: 160, size: 3, gravity: 200, angle: Math.PI / 2, spread: 1.4, shape: "dot", life: .35 });
        }
        distance += speed * dt;
        updateRivals(dt, previousDistance, previousLane);
        if (!finished) updateShells(dt, input);

        for (const item of items) {
          if (finished || item.used || item.z < previousDistance - 11 || item.z > distance + 11) continue;
          if (item.kind === "star") taught.star = true;
          if (item.kind === "banana") taught.banana = true;
          const radius = item.kind === "star" ? .2 : item.kind === "pileup" ? .28 : item.kind === "bomb" ? .19 : .15;
          const lateral = api.easy && item.kind !== "star" ? radius * .7 : radius;
          if (Math.abs(item.x - lane) >= lateral) continue;
          item.used = true;
          if (item.kind === "star") {
            slowTime = 0;
            starTime = 2.8;
            speed = Math.max(speed, 127);
            api.sound("power");
            const kart = project(lane, distance + 17);
            fx.popup(kart.x, kart.y - 120, "ÉTOILE !", { key: "kart", color: "#ffd45e", size: 40 });
            fx.burst(kart.x, kart.y - 40, { count: 14, colors: ["#fff07c", "#ffaf48", "#ffffff"], speed: 260, shape: "star", size: 7, gravity: 100 });
          } else {
            slow(item.kind);
          }
        }
        const rank = currentRank();
        if (!finished && rank < lastRank) {
          const kart = project(lane, distance + 17);
          fx.popup(kart.x + 90, kart.y - 70, "Dépassé ! " + ordinal(rank), { key: "kart", color: "#9ff0b0", size: 24, life: .9 });
          api.sound("blip");
          rankCooldown = .5;
        }
        // La place grossit et change de couleur à chaque changement, comme sur les bornes.
        if (rank !== lastRank) { rankPulse = .6; rankUp = rank < lastRank; }
        rankPulse = Math.max(0, rankPulse - dt);
        lastRank = rank;
        if (!finished && distance >= finish) {
          finished = 2;
          finalRank = rank;
          fx.banner("ARRIVÉE !", { sub: "Tu termines " + ordinal(finalRank) + (finalRank <= 3 ? " : bravo !" : " !"), life: 2 });
          api.sound("round");
        } else if (finished) {
          finished -= dt;
          if (finished <= 0) api.win();
        }
      },
      debug: { get atGrid() { return atGrid; }, finish, startPath: startPath.debug, get state() { return { distance, speed, lane, slowTime, starTime, turboTime, countdown, finished, rank: currentRank() }; }, items, field, setLane(v) { lane = v; } },
      hud() {
        return [];
      },
      draw(ctx, preview = false) {
        if (!atGrid && !preview) {
          startPath.draw(ctx);
          return;
        }
        fx.begin(ctx);
        Arcade.scenery.landscape(ctx, distance, sunset ? "sunset" : "day");
        const edges = [];
        for (let z = distance + lookahead; z > distance; z -= 5) edges.push(project(0, z));
        edges.push(project(0, distance));
        for (const [width, color] of [[1.14, "#5b9d77"], [1.09, "#fff0cb"], [1, "#586582"]]) {
          const left = edges.map(({x,y,half}) => [x - half * width, y]);
          const right = edges.map(({x,y,half}) => [x + half * width, y]).reverse();
          polygon(ctx, [...left, ...right], color);
        }
        const firstStripe = Math.floor(distance / 40) * 40;
        for (let z = firstStripe; z < distance + lookahead; z += 40) {
          const a = project(0, Math.min(distance + lookahead, z + 20));
          const b = project(0, Math.max(z, distance));
          if (a.y > b.y) continue;
          for (const [left, right, color] of [
            [-1.09, -1, "#e7728a"], [1, 1.09, "#e7728a"],
            [-.61, -.59, "#d5d9de"], [-.21, -.19, "#d5d9de"],
            [.19, .21, "#d5d9de"], [.59, .61, "#d5d9de"]
          ]) {
            polygon(ctx, [[a.x + a.half * left, a.y], [a.x + a.half * right, a.y],
              [b.x + b.half * right, b.y], [b.x + b.half * left, b.y]], color);
          }
        }
        drawRoadside(ctx);
        const gate = distance < 35 ? 38 : finish;
        if (gate - distance < lookahead) {
          const p = project(0, gate);
          const cell = p.half / 6;
          const height = Math.max(2, 14 * p.scale);
          for (let i = 0; i < 12; i++) {
            ctx.fillStyle = i % 2 ? "#354463" : "#fff3c9";
            ctx.fillRect(p.x - p.half + i * cell, p.y, cell, height);
            ctx.fillStyle = i % 2 ? "#fff3c9" : "#354463";
            ctx.fillRect(p.x - p.half + i * cell, p.y - height, cell, height);
          }
          if (gate === finish) Arcade.outlined(ctx, "ARRIVÉE", p.x, p.y - 27, Math.max(12, 30 * p.scale));
        }

        const visible = [...field, ...items, ...shells].filter(item => !item.used && item.z > distance && item.z < distance + lookahead)
          .sort((a, b) => b.z - a.z);
        for (const item of visible) {
          const point = project(item.x, item.z);
          if (item.kind) drawItem(ctx, item, point);
          else drawKart(ctx, point.x, point.y, 13 + 80 * point.scale, item, item.slow ? .17 : 0, Boolean(item.shellHit), item.spin ? Math.cos(item.spin * Math.PI * 4) : 1);
        }
        // Premières rencontres : une petite bulle explique quoi faire.
        if (!preview && countdown <= 0 && !fx.bannerActive) {
          const firstStar = items.find(item => item.kind === "star");
          const firstBanana = items.find(item => item.kind === "banana");
          for (const [item, words, done] of [[firstStar, "Attrape l’étoile !", taught.star], [firstBanana, "Évite la banane !", taught.banana]]) {
            if (done || item.used || item.z > distance + lookahead * .85) continue;
            const point = project(item.x, item.z);
            Arcade.prompt(ctx, point.x, point.y - 30 - 60 * point.scale, null, words, { size: 20, pulse: elapsed });
          }
        }
        const point = project(lane, distance + 17);
        const hopY = hop > 0 ? -Math.sin((1 - hop) * Math.PI) * 46 : 0;
        if (starTime || turboTime) {
          drawSpeedLines(ctx, starTime ? 1 : .8, starTime ? "#fff7c2" : "#c9fff6");
          circle(ctx, point.x, point.y - 16 + hopY, 54, 51, starTime ? "#ffe88f58" : "#b3fff254");
          for (const [x,y] of [[-45, -32], [43, -15], [-28, 12], [30, 15]]) {
            Arcade.star(ctx, point.x + x, point.y + y + hopY, 5 + Math.sin(elapsed * 15 + x) * 2, starTime ? "#fff2a1" : "#a8fff3");
          }
          if (turboTime) {
            for (const side of [-1, 1]) {
              const flame = 18 + Math.sin(elapsed * 40 + side) * 6;
              Arcade.polygon(ctx, [[point.x + side * 22 - 8, point.y + 12], [point.x + side * 22 + 8, point.y + 12], [point.x + side * 22, point.y + 12 + flame]], "#ffb347");
            }
          }
        }
        if (slowTime) {
          for (let i = 0; i < 3; i++) {
            const t = (elapsed * 1.5 + i / 3) % 1;
            circle(ctx, point.x - 30 + i * 30, point.y - 20 - t * 50 + hopY, 8 + t * 14, 6 + t * 10, "#cfc8d8" + Math.floor((1 - t) * 160 + 16).toString(16).padStart(2, "0"));
          }
        }
        const turn = spinTime > 0 ? Math.cos(spin * (1 - spinTime / spinTotal)) : 1;
        drawKart(ctx, point.x, point.y + hopY, 93, player, slowTime && !spinTime ? Math.sin(elapsed * 16) * .11 : 0, Boolean(starTime) && Math.floor(elapsed * 12) % 2 === 0, turn);
        fx.draw(ctx);
        if (sunset) {
          // Lumière chaude du soir sur toute la scène.
          ctx.fillStyle = "#ff7a3a1c";
          ctx.fillRect(0, 0, 960, 500);
        }
        fx.end(ctx);
        if (!preview) drawRaceHud(ctx);
        if (!preview && (countdown > 0 || sinceStart < 1)) drawStartLights(ctx);
        fx.drawScreen(ctx);
      }
    };
  }
});
