"use strict";

Arcade.rooms.push({
  id: "chateau", title: "Château des ombres", color: "#cdb4ff", genre: "Labyrinthe à la lampe",
  briefing: "Explore les souterrains du château. Trouve la clé dorée, puis la porte violette. Des ombres rôdent : vise-les et allume ta lampe pour les faire disparaître !",
  goal: "Trouve la clé dorée !",
  pitch: "Trouve la clé dorée et chasse les ombres avec ta lampe !",
  keys: [["↑ ↓", "Avancer / reculer"], ["← →", "Tourner"], ["Espace", "Allumer la lampe"]],
  music: "chateau",
  controls: "↑ ↓ Avancer et reculer · ← → Tourner · Espace Éclairer les ombres",
  success: "Derrière la porte violette, Sacha trouve un plan du bourg. Quelqu’un y a indiqué le chemin du palais.",
  create(api) {
    const { circle, box, polygon, distance } = Arcade;
    const map = [
      "###############",
      "#...#.....#..D#",
      "#.#.#.###.#.#.#",
      "#.#...#...#.#.#",
      "#.#####.###.#.#",
      "#.....#.....#.#",
      "###.#.#####.#.#",
      "#...#...#...#.#",
      "#.#####.#.###.#",
      "#.....#.#...#.#",
      "#.###.#.###.#.#",
      "#...#.....#...#",
      "#.#.#####.###.#",
      "#K#.........#.#",
      "###############"
    ];
    const start = { x: 1.5, y: 1.5 };
    const player = { ...start, angle: .13 };
    const key = { x: 1.5, y: 13.5, type: "key" };
    const door = { x: 13.5, y: 1.5 };
    const patrols = [
      { x: 7.5, y: 5.5, direction: 1 },
      { x: 9.5, y: 11.5, direction: -1 },
      { x: 3.5, y: 5.5, direction: -1 },
      { x: 9.5, y: 1.5, direction: -1 }
    ];
    if (!api.easy) {
      patrols.push({ x: 13.5, y: 4.5, direction: 1 });
    }
    const ghosts = patrols.map(ghost => ({ ...ghost, type: "ghost", dispersed: false, fade: 0 }));
    const fungi = [
      { x: 2.6, y: 1.22, type: "fungus" },
      { x: 1.2, y: 4.55, type: "fungus" },
      { x: 2.3, y: 7.24, type: "fungus" },
      { x: 1.25, y: 10.1, type: "fungus" },
      { x: 5.7, y: 1.2, type: "fungus" },
      { x: 9.3, y: 5.26, type: "fungus" },
      { x: 11.28, y: 2.4, type: "fungus" },
      { x: 9.35, y: 11.26, type: "fungus" }
    ];
    // Passage secret : deux tuyaux au fond de deux culs-de-sac voisins, reliés sous le mur.
    // On marche dedans et on ressort par l'autre (raccourci entre la clé et la porte).
    const pipes = [
      { x: 11.5, y: 13.5, type: "conduit", exit: { x: 10.9, y: 13.5, angle: Math.PI } },
      { x: 13.5, y: 13.5, type: "conduit", exit: { x: 13.5, y: 12.9, angle: -Math.PI / 2 } }
    ];
    // Torches accrochées aux murs : elles vacillent et éclairent les briques autour d'elles.
    const torches = [];
    map.forEach((row, y) => [...row].forEach((value, x) => {
      if (value !== "." || (x * 7 + y * 13) % 6 !== 0) return;
      const side = [[0, -1], [-1, 0], [1, 0], [0, 1]].find(([dx, dy]) => map[y + dy][x + dx] === "#");
      if (side) torches.push({ x: x + .5 + side[0] * .42, y: y + .5 + side[1] * .42, type: "torch", phase: x * 1.3 + y });
    }));
    pipes[0].to = pipes[1];
    pipes[1].to = pipes[0];
    let pipeArmed = true, pipeTold = false;
    let gotKey = false, hint = "", hintTime = 0, lamp = 0, cooldown = 0, time = 0, safety = 0;
    const fx = Arcade.createFx();
    const maxHearts = api.easy ? 5 : 3;
    let hearts = maxHearts, lostHeart = 0, scare = 0, fade = 0, faded = false, stuck = 0, dispelled = 0;
    let aimed = null, ghostSound = 0, doorOpen = 0, bump = 0, wallTime = 0;
    const seen = new Set();
    const beamAngle = api.easy ? .41 : .32;
    const beamRange = api.easy ? 4.5 : 3.8;
    const fadeDuration = .45;
    const lampRecharge = api.easy ? 2 : 2.5;
    const rayWidth = 4;
    const rayCount = 960 / rayWidth;
    const depths = new Float32Array(rayCount);
    // Couleurs des murs calculées une seule fois (le Raspberry Pi n'a pas à refabriquer 1 200 chaînes par image).
    const wallColors = Array.from({ length: 101 }, (_, l) => "hsl(25 37% " + l + "%)");
    const doorColors = Array.from({ length: 101 }, (_, l) => "hsl(278 57% " + l + "%)");
    const flagColors = [
      Array.from({ length: 101 }, (_, l) => "hsl(352 62% " + l + "%)"),
      Array.from({ length: 101 }, (_, l) => "hsl(222 55% " + l + "%)")
    ];
    function cell(x, y) {
      return map[Math.floor(y)]?.[Math.floor(x)] ?? "#";
    }
    function solid(x, y) {
      return "#D".includes(cell(x, y));
    }
    function ray(angle) {
      const vx = Math.cos(angle), vy = Math.sin(angle);
      const dx = Math.abs(1 / vx), dy = Math.abs(1 / vy);
      let x = Math.floor(player.x), y = Math.floor(player.y);
      let sx = (vx < 0 ? player.x - x : x + 1 - player.x) * dx;
      let sy = (vy < 0 ? player.y - y : y + 1 - player.y) * dy;
      let length = 0, column = false;
      while (!solid(x, y)) {
        column = sx < sy;
        if (column) {
          x += Math.sign(vx);
          length = sx;
          sx += dx;
        } else {
          y += Math.sign(vy);
          length = sy;
          sy += dy;
        }
      }
      return { x, y, length, column, edge: column ? player.y + length * vy : player.x + length * vx };
    }
    function beamReaches(ghost) {
      const length = distance(ghost, player);
      if (length > beamRange) return false;
      const bearing = Math.atan2(ghost.y - player.y, ghost.x - player.x);
      return Math.cos(bearing - player.angle) >= Math.cos(beamAngle) && ray(bearing).length >= length;
    }
    function inSight(ghost) {
      const gap = distance(ghost, player);
      return ray(Math.atan2(ghost.y - player.y, ghost.x - player.x)).length >= gap;
    }
    function message(text) {
      hint = text;
      hintTime = 3.8;
    }
    // Sacha garde un peu de distance avec les murs : l'écran ne se remplit jamais de brique.
    function move(person, dx, dy, margin = .17) {
      if (dx && !solid(person.x + dx + Math.sign(dx) * margin, person.y - margin)
             && !solid(person.x + dx + Math.sign(dx) * margin, person.y + margin)) person.x += dx;
      if (dy && !solid(person.x - margin, person.y + dy + Math.sign(dy) * margin)
             && !solid(person.x + margin, person.y + dy + Math.sign(dy) * margin)) person.y += dy;
    }
    // Prochaine case vers la cible (parcours en largeur dans le labyrinthe).
    function guide(target) {
      const start = Math.floor(player.x) + "," + Math.floor(player.y);
      const goal = Math.floor(target.x) + "," + Math.floor(target.y);
      const previous = new Map([[start, null]]);
      const queue = [start];
      while (queue.length) {
        const current = queue.shift();
        if (current === goal) break;
        const [cx, cy] = current.split(",").map(Number);
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const next = (cx + dx) + "," + (cy + dy);
          if (previous.has(next) || ("#".includes(cell(cx + dx, cy + dy)) && next !== goal)) continue;
          previous.set(next, current);
          queue.push(next);
        }
      }
      if (!previous.has(goal)) return null;
      let step = goal;
      while (previous.get(step) && previous.get(step) !== start) step = previous.get(step);
      const [sx, sy] = step.split(",").map(Number);
      return { x: sx + .5, y: sy + .5 };
    }

    function caught(ghost) {
      hearts -= 1;
      lostHeart = .7;
      safety = 2.6;
      scare = .55;
      fx.flash("#7a3cff", .4);
      fx.shake(14, .4);
      api.sound("scare");
      const away = Math.atan2(player.y - ghost.y, player.x - ghost.x);
      for (let i = 0; i < 8; i++) move(player, Math.cos(away) * .1, Math.sin(away) * .1, .36);
      if (hearts <= 0) {
        fade = 1.6;
        faded = false;
        message(gotKey ? "Plus de cœurs : retour à l’endroit de la clé" : "Plus de cœurs : retour à l’entrée");
      } else {
        message("Une ombre t’a touché ! Allume ta lampe face à elle.");
      }
    }

    return {
      update(dt, input) {
        if (fx.step(dt)) return;
        time += dt;
        lostHeart = Math.max(0, lostHeart - dt);
        scare = Math.max(0, scare - dt);
        hintTime = Math.max(0, hintTime - dt);
        bump = Math.max(0, bump - dt);
        if (doorOpen > 0) {
          doorOpen -= dt;
          if (doorOpen <= 0) api.win();
          return;
        }
        if (fade > 0) {
          fade -= dt;
          if (!faded && fade < .8) {
            faded = true;
            Object.assign(player, gotKey ? { x: key.x, y: key.y, angle: -Math.PI / 2 } : { ...start, angle: .13 });
            hearts = maxHearts;
            safety = 3;
            fx.banner(gotKey ? "RETOUR À LA CLÉ" : "RETOUR À L’ENTRÉE", { life: 1.4, size: 46, color: "#d9c2ff" });
          }
          return;
        }
        lamp = Math.max(0, lamp - dt);
        const wasCooling = cooldown > 0;
        cooldown = Math.max(0, cooldown - dt);
        if (wasCooling && !cooldown) api.sound("blip");
        safety = Math.max(0, safety - dt);
        stuck += dt;
        player.angle += input.x * dt * 2.42;
        const pace = -input.y * dt * 2.72;
        const before = player.x + player.y;
        move(player, Math.cos(player.angle) * pace, Math.sin(player.angle) * pace, .36);
        const blocked = pace && Math.abs(player.x + player.y - before) < Math.abs(pace) * .2;
        if (blocked && !bump) bump = .25;
        wallTime = blocked ? wallTime + dt : 0;
        if (wallTime > 1 && hintTime <= 0) message("Un mur ! Tourne avec ← ou →");
        const nearPipe = pipes.find(pipe => distance(pipe, player) < .45);
        if (nearPipe && pipeArmed) {
          const exit = nearPipe.to.exit;
          Object.assign(player, { x: exit.x, y: exit.y, angle: exit.angle });
          pipeArmed = false;
          api.sound("pipe");
          hintTime = 0;
          fx.flash("#7fe36a", .35);
          fx.banner("PASSAGE SECRET !", { life: 1.2, size: 44, color: "#b6ff8a" });
          for (const pipe of pipes) seen.add(Math.floor(pipe.x) + ":" + Math.floor(pipe.y));
        } else if (!pipes.some(pipe => distance(pipe, player) < .7)) pipeArmed = true;
        if (!pipeTold && pipes.some(pipe => distance(pipe, player) < 2.6 && inSight(pipe))) {
          pipeTold = true;
          message("Un tuyau ! Marche dedans pour passer de l’autre côté");
        }
        // La mini-carte dévoile les couloirs que Sacha voit devant lui, pas seulement ceux où il marche.
        for (let i = -4; i <= 4; i++) {
          const angle = player.angle + i * .16;
          for (let step = 0; step < 4.5; step += .35) {
            const x = player.x + Math.cos(angle) * step, y = player.y + Math.sin(angle) * step;
            if (solid(x, y)) {
              if (cell(x, y) === "D") seen.add(Math.floor(x) + ":" + Math.floor(y));
              break;
            }
            seen.add(Math.floor(x) + ":" + Math.floor(y));
          }
        }
        if (input.pressed("action")) {
          if (!cooldown) {
            lamp = api.easy ? 2.3 : 1.55;
            cooldown = lampRecharge;
            api.sound("lamp");
          } else {
            api.sound("miss");
            message("La lampe recharge… attends que le cercle soit plein.");
          }
        }
        aimed = null;
        let closest = Infinity;
        for (const ghost of ghosts) {
          if (ghost.dispersed) {
            ghost.fade = Math.max(0, ghost.fade - dt);
            continue;
          }
          const reach = beamReaches(ghost);
          if (reach && !aimed) aimed = ghost;
          if (lamp && reach) {
            ghost.dispersed = true;
            ghost.fade = fadeDuration;
            dispelled += 1;
            hintTime = 0;
            fx.popup(480, 170, dispelled === 1 ? "BRAVO, OMBRE DISSIPÉE !" : "OMBRE DISSIPÉE !", { color: "#fff3a0", size: 34 });
            api.sound("dispel");
            continue;
          }
          const gap = distance(ghost, player);
          if (inSight(ghost)) closest = Math.min(closest, gap);
          ghost.chasing = gap < 3.1;
          if (ghost.chasing) {
            const angle = Math.atan2(player.y - ghost.y, player.x - ghost.x);
            const retreat = lamp > 0 || safety > 0;
            const walk = dt * (retreat ? -1.65 : api.easy ? .42 : .86);
            move(ghost, Math.cos(angle) * walk, Math.sin(angle) * walk);
          } else {
            const previous = ghost.x;
            move(ghost, dt * .43 * ghost.direction, 0);
            if (previous === ghost.x) ghost.direction *= -1;
          }
          if (distance(ghost, player) < .57 && !lamp && !safety) caught(ghost);
        }
        ghostSound -= dt;
        if (closest < 3.1 && ghostSound <= 0 && !safety) {
          api.sound("ghost");
          ghostSound = .6 + closest * .4;
        }
        if (!gotKey && distance(key, player) < .62) {
          gotKey = true;
          stuck = 0;
          hintTime = 0;
          fx.banner("CLÉ TROUVÉE !", { sub: "Maintenant, la porte violette", life: 2 });
          fx.flash("#ffe27a", .25);
          api.sound("key");
        }
        if (distance(door, player) < 1) {
          if (gotKey) {
            doorOpen = 1.2;
            fx.banner("LA PORTE S’OUVRE !", { life: 1.2, size: 52, color: "#d9b8ff" });
            api.sound("door");
          } else if (hintTime <= 0) {
            message("La porte est fermée : il faut la clé dorée !");
            api.sound("door");
          }
        }
      },
      hud() {
        return [];
      },
      debug: { player, ghosts, key, door, pipes, torches, get hearts() { return hearts; }, get gotKey() { return gotKey; }, get lamp() { return lamp; }, get cooldown() { return cooldown; }, get fade() { return fade; }, get aimed() { return aimed; } },
      draw(ctx, preview = false) {
        fx.begin(ctx);
        // Plafond de pierre : on est sous terre, pas de ciel.
        const ceiling = ctx.createLinearGradient(0, 0, 0, 250);
        ceiling.addColorStop(0, "#120f1c");
        ceiling.addColorStop(1, "#2e2638");
        ctx.fillStyle = ceiling;
        ctx.fillRect(0, 0, 960, 250);
        const floor = ctx.createLinearGradient(0, 250, 0, 500);
        floor.addColorStop(0, "#2a2226");
        floor.addColorStop(1, "#5a4a44");
        ctx.fillStyle = floor;
        ctx.fillRect(0, 250, 960, 250);
        const nearTorches = torches.filter(torch => Math.abs(torch.x - player.x) + Math.abs(torch.y - player.y) < 7);
        for (let i = 0; i < rayCount; i++) {
          const offset = Math.atan((i * rayWidth + rayWidth / 2 - 480) / 610);
          const hit = ray(player.angle + offset);
          const depth = Math.max(.12, hit.length * Math.cos(offset));
          depths[i] = depth;
          const wallHeight = Math.min(1920, 380 / depth);
          const doorWall = cell(hit.x, hit.y) === "D";
          const wallTop = 250 - wallHeight / 2;
          const screenX = i * rayWidth;
          const edge = hit.edge - Math.floor(hit.edge);
          const lit = lamp && Math.abs(offset) <= beamAngle && hit.length <= beamRange;
          const glow = doorWall && gotKey ? Math.sin(time * 5) * 6 + 8 : 0;
          const hx = player.x + Math.cos(player.angle + offset) * hit.length;
          const hy = player.y + Math.sin(player.angle + offset) * hit.length;
          let torchLight = 0;
          for (const torch of nearTorches) {
            const d = Math.abs(torch.x - hx) + Math.abs(torch.y - hy);
            if (d < 1.8) torchLight += (1 - d / 1.8) * (13 + Math.sin(time * 9 + torch.phase) * 2.5);
          }
          const light = Math.max(19, (doorWall ? 54 : 51) - depth * 4.2 + (lit ? 15 : 0) - (hit.column ? 6 : 0) + glow + torchLight);
          const arch = (hit.x === 4 && hit.y === 1) || (hit.x + hit.y) % 7 === 0;
          const hasOpening = arch && !doorWall && edge > .18 && edge < .82;
          const windowTop = wallTop + wallHeight * (.15 + Math.pow((edge - .5) / .32, 2) * .15);
          const windowBottom = wallTop + wallHeight * .54;
          for (let course = 0; course < 5; course++) {
            const start = wallTop + wallHeight * course / 5;
            const end = start + wallHeight / 5;
            const joint = (edge * 4 + course * .5) % 1;
            const shade = light - (joint < .075 ? 9 : (Math.floor(edge * 4 + course * .5) % 3) * 3);
            ctx.fillStyle = (doorWall ? doorColors : wallColors)[Math.max(0, Math.min(100, Math.round(shade)))];
            if (!hasOpening || end <= windowTop || start >= windowBottom) {
              ctx.fillRect(screenX, start, rayWidth, end - start + .4);
            } else {
              if (start < windowTop) ctx.fillRect(screenX, start, rayWidth, windowTop - start);
              if (end > windowBottom) ctx.fillRect(screenX, windowBottom, rayWidth, end - windowBottom);
            }
            if (course > 0 && (!hasOpening || start <= windowTop || start >= windowBottom)) {
              ctx.fillStyle = "#291e275a";
              ctx.fillRect(screenX, start, rayWidth, Math.max(1, wallHeight / 116));
            }
          }
          if (hasOpening) {
            ctx.fillStyle = "#493c34";
            const bar = Math.abs(edge - .38) < .024 || Math.abs(edge - .62) < .024;
            if (bar) ctx.fillRect(screenX, windowTop, rayWidth, windowBottom - windowTop);
            const trim = Math.max(1, wallHeight * .025);
            ctx.fillRect(screenX, windowTop - trim, rayWidth, trim);
            ctx.fillRect(screenX, windowBottom, rayWidth, trim);
          }
          // Bannières royales sur certains murs (rouge ou bleue, bord doré, pointe en bas).
          const flag = !doorWall && !hasOpening && (hit.x * 5 + hit.y * 3) % 7 === 0 && edge > .32 && edge < .68;
          if (flag) {
            const colors = flagColors[(hit.x + hit.y) % 2];
            const tip = .62 + .1 * (1 - Math.abs(edge - .5) / .18);
            const trim = edge < .345 || edge > .655;
            ctx.fillStyle = trim ? "#e8b84a" : colors[Math.max(0, Math.min(100, Math.round(light - 8)))];
            ctx.fillRect(screenX, wallTop + wallHeight * .14, rayWidth, wallHeight * (tip - .14));
            if (!trim && Math.abs(edge - .5) < .05) {
              ctx.fillStyle = "#f2cf6a";
              ctx.fillRect(screenX, wallTop + wallHeight * .3, rayWidth, wallHeight * .12);
            }
          }
          if (!doorWall) {
            ctx.fillStyle = (Math.floor(edge * 16) % 3 ? "#68984b" : "#8ab158");
            ctx.fillRect(screenX, wallTop, rayWidth, wallHeight * (.048 + Math.sin(edge * 37) * .012));
          } else if (edge > .3 && edge < .7) {
            // Serrure dorée sur la porte violette.
            ctx.fillStyle = "#ffd071";
            ctx.fillRect(screenX, 250 - wallHeight * .06, rayWidth, wallHeight * .12);
          }
        }
        const items = [...ghosts.filter(ghost => !ghost.dispersed || ghost.fade > 0), ...fungi, ...pipes, ...torches];
        if (!gotKey) items.push(key);
        for (const item of items.sort((a, b) => distance(b, player) - distance(a, player))) {
          const angle = Math.atan2(item.y - player.y, item.x - player.x) - player.angle;
          const depth = distance(item, player) * Math.cos(angle);
          if (depth < .13) continue;
          const cx = 480 + Math.tan(angle) * 610;
          const size = Math.min(245, 204 / depth);
          if (cx + size < 0 || cx - size >= 960) continue;
          const cy = item.type === "key" ? 250 + size * .35 + Math.sin(time * 3) * size * .05 : 250 + Math.sin(time * 4 + item.x) * 6;
          ctx.save();
          ctx.beginPath();
          for (let i = Math.max(0, Math.floor((cx - size) / rayWidth)); i < Math.min(rayCount, Math.ceil((cx + size) / rayWidth)); i++) {
            if (depth < depths[i]) ctx.rect(i * rayWidth, 0, rayWidth, 500);
          }
          ctx.clip();
          if (item.type === "torch") {
            const wall = 380 / depth;
            const ty = 250 - wall * .12;
            const k = wall / 100;
            const flick = Math.sin(time * 11 + item.phase) * .12 + Math.sin(time * 17 + item.phase * 2) * .08;
            ctx.save();
            ctx.globalCompositeOperation = "lighter";
            const halo = ctx.createRadialGradient(cx, ty - 12 * k, 0, cx, ty - 12 * k, 42 * k * (1 + flick * .3));
            halo.addColorStop(0, "#ffb85a66");
            halo.addColorStop(.4, "#ff8a3a26");
            halo.addColorStop(1, "#ff8a3a00");
            ctx.fillStyle = halo;
            ctx.fillRect(cx - 50 * k, ty - 62 * k, 100 * k, 100 * k);
            ctx.restore();
            box(ctx, cx - 3 * k, ty, 6 * k, 18 * k, "#4a3324", 2 * k);
            box(ctx, cx - 6 * k, ty - 3 * k, 12 * k, 6 * k, "#6b4a30", 2 * k);
            const flame = (w, h, color) => {
              const top = ty - 3 * k - h * (1 + flick);
              ctx.fillStyle = color;
              ctx.beginPath();
              ctx.moveTo(cx + flick * w * 1.5, top);
              ctx.bezierCurveTo(cx + w, top + h * .45, cx + w, ty - 3 * k, cx, ty - 2 * k);
              ctx.bezierCurveTo(cx - w, ty - 3 * k, cx - w, top + h * .45, cx + flick * w * 1.5, top);
              ctx.fill();
            };
            flame(7 * k, 22 * k, "#ff6a24");
            flame(4.5 * k, 14 * k, "#ffc94a");
            flame(2.2 * k, 7 * k, "#fff6d0");
          } else if (item.type === "conduit") {
            // Posé exactement sur le sol (même projection que le bas des murs : 190 / distance).
            const floorY = 250 + 190 / depth;
            const pipeSize = Math.min(110, 190 / depth * .5);
            circle(ctx, cx, floorY - pipeSize * .6, pipeSize * 1.1, pipeSize * .9, "#9dff7a" + (pipeArmed ? "26" : "10"));
            Arcade.scenery.conduit(ctx, cx, floorY, pipeSize);
          } else if (item.type === "fungus") {
            const base = 250 + size * .85;
            circle(ctx, cx, base - size * .26, size * .52, size * .43, "#8de1c62b");
            Arcade.mushroom(ctx, cx, base, size / 52, "#7cd3ae");
          } else if (item.type === "key") {
            drawKey(ctx, cx, cy, size);
          } else if (item.dispersed) {
            const bloom = 1 - item.fade / fadeDuration;
            ctx.globalAlpha = item.fade / fadeDuration;
            circle(ctx, cx, cy, size * (.27 + bloom * .36), size * (.31 + bloom * .4), "#ffe5a45c");
            for (let i = 0; i < 6; i++) {
              const direction = i * Math.PI / 3;
              const spread = size * (.21 + .42 * bloom);
              Arcade.star(ctx, cx + Math.cos(direction) * spread, cy + Math.sin(direction) * spread, size * .077, "#fff3ad");
            }
            ctx.globalAlpha = 1;
          } else {
            drawGhost(ctx, cx, cy, size, item.chasing, item === aimed && !cooldown);
          }
          ctx.restore();
        }
        if (lamp) {
          const reach = 610 * Math.tan(beamAngle);
          const beam = ctx.createRadialGradient(480, 250, 22, 480, 250, reach);
          beam.addColorStop(0, "#ffe6ab66");
          beam.addColorStop(.55, "#ffe6ab2a");
          beam.addColorStop(1, "#ffe6ab00");
          ctx.fillStyle = beam;
          ctx.fillRect(0, 0, 960, 500);
          polygon(ctx, [[790, 470], [820, 470], [480 + reach, 250 - reach * .6], [480 - reach, 250 - reach * .6]], "#fff1b022");
        }
        const shade = ctx.createRadialGradient(480, 246, 78, 480, 246, 545);
        shade.addColorStop(0, "#ffd49812");
        shade.addColorStop(1, "#101327ab");
        ctx.fillStyle = shade;
        ctx.fillRect(0, 0, 960, 500);
        if (preview) {
          drawGhost(ctx, 778, 226, 150, true, false);
          circle(ctx, 388, 371, 98, 70, "#8de1c63b");
          Arcade.mushroom(ctx, 366, 417, 2.8, "#7cd3ae");
          Arcade.mushroom(ctx, 428, 416, 1.6, "#a18fcb");
          fx.end(ctx);
          return;
        }
        drawDanger(ctx);
        if (!fx.bannerActive) drawCrosshair(ctx);
        drawLamp(ctx);
        if (scare > 0) {
          ctx.globalAlpha = scare / .55 * .6;
          drawGhost(ctx, 480, 270, 430 + (1 - scare / .55) * 120, true, false);
          ctx.globalAlpha = 1;
          Arcade.outlined(ctx, "BOUH !", 480, 165, 64, "#e2ccff", "#2a1450");
        }
        fx.draw(ctx);
        fx.end(ctx);
        drawHud(ctx);
        if (fade > 0) {
          ctx.globalAlpha = Math.min(1, fade > .8 ? (1.6 - fade) / .5 : fade / .6);
          ctx.fillStyle = "#06040c";
          ctx.fillRect(0, 0, 960, 500);
          ctx.globalAlpha = 1;
        }
        if (doorOpen > 0) {
          ctx.globalAlpha = Math.min(1, (1.2 - doorOpen) / 1.2);
          ctx.fillStyle = "#f4e8ff";
          ctx.fillRect(0, 0, 960, 500);
          ctx.globalAlpha = 1;
        }
        fx.drawScreen(ctx);
      }
    };

    // Une ombre : l'image assets/sprites/ombre*.png si elle est là, sinon un drap violet
    // dessiné en code (yeux jaunes, sourcils froncés quand elle te suit).
    function drawGhost(ctx, cx, cy, size, chasing, targeted) {
      const r = size * .4;
      const image = Arcade.spriteImage(chasing ? "ombre-fachee.png" : "ombre.png") || Arcade.spriteImage("ombre-fachee.png");
      if (image) {
        // Image dessinée : elle flotte et ondule ; halo jaune quand la lampe la vise.
        circle(ctx, cx, cy, r * 1.6, r * 1.7, targeted ? "#fff1a055" : chasing ? "#ff5a8a26" : "#a070ff26");
        const side = size * 1.08;
        ctx.save();
        ctx.translate(cx, cy + Math.sin(time * 3 + cx * .01) * size * .03);
        ctx.scale(1 + Math.sin(time * 5) * .025, 1 - Math.sin(time * 5) * .02);
        ctx.drawImage(image, -side / 2, -side * .52, side, side);
        ctx.restore();
        if (chasing && size > 40 && size < 300) Arcade.outlined(ctx, "!", cx, cy - side * .62, Math.min(60, size * .3), "#ff8fa8", "#3a1030");
        return;
      }
      circle(ctx, cx, cy, r * 1.6, r * 1.7, targeted ? "#fff1a033" : "#a070ff26");
      ctx.beginPath();
      ctx.arc(cx, cy - r * .15, r, Math.PI, 0);
      ctx.lineTo(cx + r, cy + r * .85);
      const bumps = 4;
      for (let i = 0; i < bumps; i++) {
        const x0 = cx + r - (i + .5) * (2 * r / bumps);
        const x1 = cx + r - (i + 1) * (2 * r / bumps);
        ctx.quadraticCurveTo(x0, cy + r * (1.15 + Math.sin(time * 8 + i) * .08), x1, cy + r * .85);
      }
      ctx.closePath();
      ctx.fillStyle = "#4b3480";
      ctx.fill();
      ctx.lineWidth = Math.max(2, size * .025);
      ctx.strokeStyle = targeted ? "#fff1a0" : "#c9a8ff";
      ctx.stroke();
      for (const side of [-1, 1]) {
        circle(ctx, cx + side * r * .36, cy - r * .2, r * .2, r * .26, "#ffe36e");
        circle(ctx, cx + side * r * .32, cy - r * .14, r * .09, r * .12, "#2a1a40");
      }
      if (chasing) {
        ctx.strokeStyle = "#1a1030";
        ctx.lineWidth = Math.max(2, r * .09);
        ctx.beginPath();
        ctx.moveTo(cx - r * .6, cy - r * .58); ctx.lineTo(cx - r * .16, cy - r * .42);
        ctx.moveTo(cx + r * .6, cy - r * .58); ctx.lineTo(cx + r * .16, cy - r * .42);
        ctx.stroke();
        circle(ctx, cx, cy + r * .32, r * .2, r * .14, "#1a1030");
        if (size > 40 && size < 300) Arcade.outlined(ctx, "!", cx, cy - r * 1.55, Math.min(60, size * .3), "#ff8fa8", "#3a1030");
      }
    }

    function drawKey(ctx, cx, cy, size) {
      const k = size * 1.25;
      circle(ctx, cx, cy, k * .5, k * .5, "#ffe58a2e");
      circle(ctx, cx - k * .23, cy, k * .24, k * .24, "#b8862e");
      circle(ctx, cx - k * .23, cy, k * .21, k * .21, "#ffd071");
      circle(ctx, cx - k * .23, cy, k * .09, k * .09, "#5e4d59");
      box(ctx, cx - k * .04, cy - k * .06, k * .53, k * .13, "#ffd071");
      box(ctx, cx + k * .32, cy, k * .11, k * .19, "#ffd071");
      box(ctx, cx + k * .16, cy, k * .08, k * .14, "#ffd071");
      const twinkle = (Math.sin(time * 5) + 1) / 2;
      Arcade.star(ctx, cx - k * .35, cy - k * .2, k * (.04 + twinkle * .07), "#ffffff");
      Arcade.star(ctx, cx + k * .4, cy - k * .12, k * (.03 + (1 - twinkle) * .06), "#ffffff");
    }

    // Ombres proches mais hors de vue : halo violet et flèche au bord de l'écran.
    function drawDanger(ctx) {
      let near = Infinity;
      for (const ghost of ghosts) {
        if (ghost.dispersed) continue;
        const gap = distance(ghost, player);
        if (gap > 3.1 || !inSight(ghost)) continue;
        near = Math.min(near, gap);
        let rel = Math.atan2(ghost.y - player.y, ghost.x - player.x) - player.angle;
        rel = Math.atan2(Math.sin(rel), Math.cos(rel));
        if (Math.abs(rel) < .62) continue;
        const side = Math.sign(rel);
        const x = side > 0 ? 920 : 40;
        const pulse = 1 + Math.sin(time * 10) * .12;
        ctx.save();
        ctx.translate(x, 250);
        ctx.scale(side * pulse, pulse);
        polygon(ctx, [[-18, -30], [18, 0], [-18, 30]], "#b48cff");
        ctx.restore();
        Arcade.outlined(ctx, "!", x - side * 4, 300, 30, "#ff8fa8", "#3a1030");
      }
      if (near < 3.1 && !safety) {
        const strength = (1 - near / 3.1) * (.55 + Math.sin(time * 9) * .25);
        const edge = ctx.createRadialGradient(480, 250, 220, 480, 250, 560);
        edge.addColorStop(0, "#6a2cff00");
        edge.addColorStop(1, "#6a2cff");
        ctx.globalAlpha = Math.max(0, strength);
        ctx.fillStyle = edge;
        ctx.fillRect(0, 0, 960, 500);
        ctx.globalAlpha = 1;
      }
    }

    function drawCrosshair(ctx) {
      const total = lampRecharge;
      const ready = !cooldown;
      const locked = ready && aimed;
      const r = locked ? 26 + Math.sin(time * 12) * 3 : 18;
      ctx.lineWidth = locked ? 5 : 3;
      ctx.strokeStyle = "#00000066";
      ctx.beginPath();
      ctx.arc(480, 250, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = locked ? "#ffe36e" : ready ? "#fff4dc" : "#7fe3d0";
      ctx.beginPath();
      ctx.arc(480, 250, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (ready ? 1 : 1 - cooldown / total));
      ctx.stroke();
      if (locked) {
        for (let i = 0; i < 4; i++) {
          const a = i * Math.PI / 2;
          box(ctx, 480 + Math.cos(a) * (r + 10) - 4, 250 + Math.sin(a) * (r + 10) - 4, 8, 8, "#ffe36e", 2);
        }
        if (dispelled < 2) Arcade.prompt(ctx, 480, 330, "action", "Éclaire-la !", { pulse: time, color: "#ffe36e" });
      } else {
        circle(ctx, 480, 250, 3, 3, "#fff4dc");
      }
    }

    // La lampe tenue en main, en bas à droite : elle brille quand on l'allume.
    function drawLamp(ctx) {
      const sway = Math.sin(time * 2) * 4;
      const x = 805, y = 440 + sway + bump * 20;
      if (lamp) circle(ctx, x + 2, y - 52, 70, 60, "#fff1b044");
      box(ctx, x - 40, y + 12, 80, 80, "#e0a77a", 26);
      box(ctx, x - 22, y - 30, 44, 58, "#6b4f35", 8);
      box(ctx, x - 26, y - 62, 52, 36, "#8a6a3e", 10);
      box(ctx, x - 18, y - 56, 36, 24, lamp ? "#fffbe0" : cooldown ? "#6f6a5a" : "#ffe9a0", 8);
      box(ctx, x - 30, y - 68, 60, 10, "#4b3a2a", 4);
    }

    function drawHud(ctx) {
      // Portrait de Sacha qui réagit : content, inquiet quand une ombre approche, « aïe » quand elle touche.
      const hurt = lostHeart > 0 || scare > 0;
      const worried = !hurt && ghosts.some(ghost => !ghost.dispersed && distance(ghost, player) < 3 && inSight(ghost));
      const mood = hurt ? ["02-sacha-aie.png", "hurt"] : worried ? ["03-sacha-peur.png", "guard"] : ["01-sacha.png", "idle"];
      const shake = hurt ? Math.sin(time * 60) * 3 : 0;
      Arcade.portrait(ctx, mood[0], 66 + shake, 434, 92, {
        color: hurt ? "#c0304a" : worried ? "#7a3cff" : "#ff8a3d",
        frame: hurt ? "#ff8a9a" : "#ffd23f",
        fallback: Arcade.sachaBust(mood[1])
      });
      box(ctx, 14, 12, 52 + maxHearts * 40, 48, "#1b1d36dd", 12);
      for (let i = 0; i < maxHearts; i++) {
        const full = i < hearts;
        const popping = !full && i === hearts && lostHeart > 0;
        if (popping) ctx.globalAlpha = lostHeart / .7;
        Arcade.heart(ctx, 44 + i * 40, 36, 13 * (popping ? 1 + (1 - lostHeart / .7) * .8 : 1), full || popping ? "#ff5d73" : "#4a3c52");
        ctx.globalAlpha = 1;
      }
      const kx = 80 + maxHearts * 40;
      box(ctx, kx, 12, 60, 48, "#1b1d36dd", 12);
      if (gotKey) drawKey(ctx, kx + 30, 36, 34);
      else {
        ctx.globalAlpha = .35;
        drawKey(ctx, kx + 30, 36, 34);
        ctx.globalAlpha = 1;
      }
      // Boussole vers la clé puis la porte (toujours en découverte, sinon si l'équipe tourne en rond).
      if (api.easy || stuck > 25) {
        const target = gotKey ? door : key;
        const next = guide(target);
        if (next) {
          const rel = Math.atan2(next.y - player.y, next.x - player.x) - player.angle;
          box(ctx, 420, 10, 120, 84, "#1b1d36dd", 14);
          ctx.save();
          ctx.translate(480, 44);
          ctx.rotate(rel);
          polygon(ctx, [[0, -24], [16, 6], [5, 2], [5, 20], [-5, 20], [-5, 2], [-16, 6]], gotKey ? "#d9b8ff" : "#ffd071");
          ctx.restore();
          Arcade.outlined(ctx, gotKey ? "Porte" : "Clé", 480, 80, 15, "#fff4dc", "#1b1d36");
        }
      } else {
        const goal = gotKey ? "Va à la porte violette" : "Cherche la clé dorée";
        box(ctx, 360, 14, 240, 38, "#1b1d36dd", 12);
        Arcade.outlined(ctx, goal, 480, 33, 18, gotKey ? "#d9b8ff" : "#ffd071", "#1b1d36");
      }
      if (hintTime > 0) {
        ctx.font = "900 20px system-ui, sans-serif";
        const w = ctx.measureText(hint).width + 36;
        ctx.globalAlpha = Math.min(1, hintTime * 2);
        box(ctx, 480 - w / 2, 410, w, 44, "#1b1d36ee", 12);
        Arcade.outlined(ctx, hint, 480, 433, 20, "#fff4dc", "#1b1d36");
        ctx.globalAlpha = 1;
      }
      const s = 9, mx = 803, my = 14;
      box(ctx, mx - 6, my - 6, 147, 147, "#0b1322ed", 10);
      map.forEach((row, y) => [...row].forEach((value, x) => {
        if (value === "#" || (!api.easy && !seen.has(x + ":" + y))) return;
        box(ctx, mx + x * s, my + y * s, s - 1, s - 1, value === "K" && !gotKey ? "#ffd16f" : value === "D" ? "#bf99ec" : "#566783", 1);
      }));
      for (const pipe of pipes) {
        if (api.easy || seen.has(Math.floor(pipe.x) + ":" + Math.floor(pipe.y))) circle(ctx, mx + pipe.x * s, my + pipe.y * s, 3.5, 3.5, "#7fe36a");
      }
      const pulse = gotKey ? 3.5 + Math.sin(time * 6) * 1.5 : 3.5;
      circle(ctx, mx + door.x * s, my + door.y * s, pulse, pulse, "#d9b8ff");
      for (const ghost of ghosts) {
        if (!ghost.dispersed && distance(ghost, player) < 4) circle(ctx, mx + ghost.x * s, my + ghost.y * s, 3, 3, "#ff8fd8");
      }
      circle(ctx, mx + player.x * s, my + player.y * s, 3.5, 3.5, "#8ae8df");
      circle(ctx, mx + (player.x + Math.cos(player.angle) * .57) * s, my + (player.y + Math.sin(player.angle) * .57) * s, 2, 2, "#8ae8df");
    }
  }
});
