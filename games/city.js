"use strict";

Arcade.rooms.push({
  id: "ville", title: "Le bourg des lucioles", color: "#85e0d0", genre: "Missions en ville",
  briefing: "Une mission par niveau : trouver trois batteries pour la tour radio, livrer trois colis en kart, puis envoyer trois signaux depuis le poste. Suis les flèches jaunes !",
  goal: "Suis les flèches jaunes !",
  pitch: "Aide les habitants du bourg : une mission par niveau !",
  levels: [
    { name: "Les trois batteries", goal: "Trouve 3 batteries pour la tour radio !" },
    { name: "Les colis express", goal: "Livre 3 colis en kart !" },
    { name: "Les signaux du poste", goal: "Envoie les 3 signaux du poste !" }
  ],
  keys: [["← ↑ → ↓", "Se déplacer"], ["Espace", "Faire l’action affichée"]],
  controls: "Flèches Se déplacer · Espace Faire l’action affichée (prendre, parler, monter dans un kart…)",
  music: "ville",
  success: "Le laissez-passer ouvre le palais. Du balcon, Mica appelle Sacha. La princesse Élyre l’a enfermé dans une bulle.",
  create(api) {
    const { box, circle, polygon, distance, clamp, outlined } = Arcade;
    const fx = Arcade.createFx();
    const player = { x: 122, y: 242, dx: 1, dy: 0 };
    // Une mission par niveau ; celles des niveaux précédents sont déjà faites.
    const missionOrder = ["radio", "delivery", "signal"];
    const mission = missionOrder[Math.min(2, (api.level ?? 1) - 1)];
    const tips = {
      radio: "Il y a des batteries à l’atelier, au marché et au quai !",
      delivery: "Les colis partent du marché, en bas à gauche. Prends un kart !",
      signal: "Au poste, regarde bien les flèches, puis refais-les !"
    };
    const cars = [
      { x: 209, y: 243, color: "#96cbf6" },
      { x: 434, y: 405, color: "#f4a16d" },
      { x: 834, y: 328, color: "#d0affd" }
    ];
    const sites = [
      { id: "atelier", name: "Atelier", x: 115, y: 96, color: "#ffc166", icon: "battery" },
      { id: "tour", name: "Tour radio", x: 799, y: 96, color: "#ffc166", icon: "tower" },
      { id: "marche", name: "Marché", x: 143, y: 399, color: "#fa9cbb", icon: "package" },
      { id: "quai", name: "Quai", x: 795, y: 400, color: "#fa9cbb", icon: "boat" },
      { id: "poste", name: "Poste", x: 498, y: 94, color: "#86dfd0", icon: "signal" }
    ];
    const blocks = [
      { x: 173, y: 63, w: 122, h: 116 },
      { x: 313, y: 115, w: 95, h: 61 },
      { x: 558, y: 55, w: 163, h: 119 },
      { x: 240, y: 313, w: 125, h: 135 },
      { x: 518, y: 327, w: 175, h: 103 },
      { x: 803, y: 173, w: 119, h: 76 }
    ];
    const residents = [
      { x: 69, y: 191, name: "Nomi", tip: tips[mission], color: "#bca4e5", talk: 0, speaker: "nomi" },
      { x: 734, y: 94, name: "Pollen", tip: tips[mission], color: "#e5aa80", talk: 0, speaker: "pollen" }
    ];
    // Qui parle dans la boîte de dialogue : portrait fourni (assets/portraits) ou dessiné.
    const speakers = {
      sacha: { name: "Sacha", file: "01-sacha.png", color: "#ff8a3d" },
      nomi: { name: "Nomi", file: "10-nomi.png", color: "#bca4e5" },
      pollen: { name: "Pollen", file: "11-pollen.png", color: "#e5aa80" },
      mecano: { name: "Mécano", file: "12-mecano.png", color: "#f2c46b" },
      marchande: { name: "Marchande", file: "13-marchande.png", color: "#fa9cbb" },
      postier: { name: "Postier", file: "14-postier.png", color: "#86dfd0" }
    };
    let dialog = null;   // { speaker, text, shown }
    // Décor fixe tiré une fois pour toutes (toujours le même d'une partie à l'autre).
    let seed = 7;
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const onGrass = (x, y) => !(y > 180 && y < 306) && !(x > 428 && x < 550)
      && !blocks.some(b => x > b.x - 12 && x < b.x + b.w + 12 && y > b.y - 12 && y < b.y + b.h + 16);
    const tufts = [], flowers = [];
    while (tufts.length < 70) { const x = random() * 960, y = random() * 500; if (onGrass(x, y)) tufts.push([x, y]); }
    while (flowers.length < 26) {
      const x = random() * 960, y = random() * 500;
      if (onGrass(x, y)) flowers.push([x, y, ["#ffffff", "#ff9fbb", "#b9a2ff", "#ffb35c"][flowers.length % 4], random() * 6]);
    }
    const fireflies = Array.from({ length: 14 }, () => ({ x: random() * 960, y: random() * 500, phase: random() * 6 }));
    const ladder = { x: 384, y: 193, name: "Toit-terrasse" };
    const planters = [327, 353, 381].map(x => ({ x, y: 134 }));
    // Niveau 3 : trois signaux de plus en plus longs.
    const signals = [["left", "up", "right", "up"], ["left", "up", "right", "down", "up"], ["up", "left", "down", "right", "up", "down"]];
    let signalRound = 0, orders = signals[0];
    // Niveau 1 : trois batteries à trouver. Niveau 2 : trois colis, chacun à une adresse.
    const batterySites = ["atelier", "marche", "quai"];
    const taken = new Set();
    const addresses = [{ site: 3, words: "au quai" }, { site: 4, words: "au poste" }, { site: 1, words: "à la tour radio" }];
    let delivered = 0;
    const address = () => addresses[Math.min(2, delivered)];
    const tones = { left: 523, up: 659, right: 784, down: 440 };
    const completion = new Set(missionOrder.slice(0, missionOrder.indexOf(mission)));
    let onRoof = false, car = null, battery = 0, packageHeld = false, delivery = 0, lastTick = 0;
    let timeLeft = 0, time = 0, still = 0;
    let signal = null;   // { phase: "show" | "input" | "fail", t, index }

    function near(range, items) {
      return items.filter(item => distance(player, item) <= range).sort((a, b) => distance(a, player) - distance(b, player))[0];
    }
    function covered(x, y) {
      const margin = car ? 13 : 9;
      return blocks.some(b => x + margin > b.x && x - margin < b.x + b.w && y + margin > b.y && y - margin < b.y + b.h);
    }
    function say(text, speaker = "sacha") {
      timeLeft = Math.max(4, text.length / 40 + 2.6);
      dialog = { speaker, text, shown: 0 };
    }
    function finish(id, text) {
      completion.add(id);
      timeLeft = 0;
      api.sound("mission");
      fx.banner("MISSION RÉUSSIE !", { sub: text + " · " + completion.size + " / 3", life: 2, size: 56 });
      fx.burst(player.x, player.y - 20, { count: 24, colors: ["#ffd45e", "#7fe3d0", "#ff9fbb", "#ffffff"], speed: 280, shape: "star", size: 7 });
      if (id === mission) win = 2;
    }
    let win = 0;
    function startSignal() {
      signal = { phase: "show", t: 0, index: 0, played: -1 };
    }

    // Ce que fait Espace ici : la même fonction sert au jeu et à la bulle affichée.
    function available() {
      if (onRoof) return { label: "Redescendre", x: player.x, y: player.y - 26, run() {
        onRoof = false;
        Object.assign(player, { x: ladder.x, y: ladder.y });
      } };
      const site = near(56, sites);
      const resident = !car && near(34, residents);
      if (resident) return { label: "Parler à " + resident.name, x: resident.x, y: resident.y - 30, run() {
        resident.talk = 4.5;
        say(resident.tip, resident.speaker);
        api.sound("talk");
      } };
      if (!car && distance(player, ladder) < 18) return { label: "Monter sur le toit", x: ladder.x, y: ladder.y - 26, run() {
        onRoof = true;
        Object.assign(player, { x: 384, y: 163 });
        say("Du toit, on voit tout le bourg !");
      } };
      if (site) {
        const at = { x: site.x, y: site.y - 36 };
        if (batterySites.includes(site.id) && mission === "radio" && !taken.has(site.id)) return { ...at, label: "Prendre la batterie", run() {
          taken.add(site.id);
          battery += 1;
          timeLeft = 0;
          api.sound("pickup");
          fx.popup(player.x, player.y - 40, "Batterie " + battery + " / 3 !", { color: "#ffd45e", size: 26 });
          say(battery < 3 ? "Une batterie ! Il en reste " + (3 - battery) + " à trouver." : "Les trois batteries ! Branche-les à la tour radio.",
            { atelier: "mecano", marche: "marchande", quai: "postier" }[site.id]);
        } };
        if (site.id === "tour" && mission === "radio" && !completion.has("radio")) return battery >= 3
          ? { ...at, label: "Brancher les batteries", run() { battery = 0; finish("radio", "La tour radio est rallumée"); } }
          : { ...at, label: "Regarder", run() { say("Il faut 3 batteries : tu en as " + battery + ".", "pollen"); api.sound("door"); } };
        if (site.id === "marche" && mission === "delivery" && !completion.has("delivery") && !packageHeld) return { ...at, label: "Prendre le colis " + (delivered + 1), run() {
          packageHeld = true;
          delivery = api.easy ? 45 : 30;
          lastTick = Math.ceil(delivery);
          api.sound("pickup");
          fx.popup(player.x, player.y - 40, "Colis !", { color: "#ff9fbb", size: 26 });
          say((car ? "Vite ! Livre ce colis " : "Vite ! Monte dans un kart et livre ce colis ") + address().words + ".", "marchande");
        } };
        if (packageHeld && site === sites[address().site]) return car
          ? { ...at, label: "Livrer le colis", run() {
            packageHeld = false;
            delivery = 0;
            delivered += 1;
            if (delivered >= 3) finish("delivery", "Trois colis livrés");
            else {
              api.sound("pickup");
              fx.popup(player.x, player.y - 40, "Livré ! " + delivered + " / 3", { color: "#ff9fbb", size: 28 });
              say("Merci ! Il reste " + (3 - delivered) + " colis au marché.", "marchande");
            }
          } }
          : { ...at, label: "Il faut un kart !", run() { say("Le colis se livre en kart : va chercher un kart garé."); api.sound("door"); } };
        if (site.id === "quai" && mission === "delivery" && !packageHeld && !completion.has("delivery")) return { ...at, label: "Regarder", run() { say("Les colis sont au marché.", "marchande"); } };
        if (site.id === "poste" && mission === "signal" && !completion.has("signal")) return { ...at, label: "Envoyer le signal", run: startSignal };
      }
      if (car) return { label: "Descendre du kart", x: player.x, y: player.y - 30, run() {
        car = null;
        api.sound("door");
      } };
      const vehicle = near(37, cars);
      if (vehicle) return { label: "Monter dans le kart", x: vehicle.x, y: vehicle.y - 28, run() {
        car = vehicle;
        timeLeft = 0;
        Object.assign(player, { x: vehicle.x, y: vehicle.y });
        api.sound("vroom");
      } };
      return null;
    }

    // Les endroits où aller maintenant, signalés par une flèche jaune.
    function targets() {
      if (packageHeld) return car ? [sites[address().site]] : [sites[address().site], ...cars];
      if (mission === "radio" && !completion.has("radio")) return battery >= 3 ? [sites[1]] : sites.filter(site => batterySites.includes(site.id) && !taken.has(site.id));
      if (completion.has(mission)) return [];
      return [{ radio: sites[0], delivery: sites[2], signal: sites[4] }[mission]];
    }

    function objective() {
      if (completion.has(mission)) return "Bravo ! Mission réussie";
      if (packageHeld) return car ? "Livre le colis " + address().words + " ! (" + (delivered + 1) + " / 3)" : "Monte dans un kart pour livrer le colis";
      return { radio: battery >= 3 ? "Apporte les batteries à la tour radio" : "Trouve les batteries (" + battery + " / 3)",
        delivery: "Va chercher le colis au marché (" + delivered + " / 3 livrés)", signal: "Va au poste envoyer les signaux (" + signalRound + " / 3)" }[mission];
    }

    function updateSignal(dt, input) {
      signal.t += dt;
      if (signal.phase === "show") {
        const step = Math.floor(signal.t / .65);
        if (step !== signal.played && step < orders.length) {
          signal.played = step;
          api.sound(tones[orders[step]]);
        }
        if (signal.t > orders.length * .65 + .3) {
          signal.phase = "input";
          signal.t = 0;
          signal.index = 0;
        }
        return;
      }
      if (signal.phase === "fail" || signal.phase === "next") {
        if (signal.t > 1.2) startSignal();
        return;
      }
      const pressed = ["left", "up", "right", "down"].find(key => input.pressed(key));
      if (!pressed) return;
      if (pressed !== orders[signal.index]) {
        signal.phase = "fail";
        signal.t = 0;
        api.sound("wrong");
        fx.shake(8, .3);
        return;
      }
      signal.index += 1;
      signal.flash = .25;
      api.sound(tones[pressed]);
      if (signal.index === orders.length) {
        if (mission === "signal" && signalRound < 2) {
          // Signal réussi : le suivant, plus long, arrive après un court instant.
          signalRound += 1;
          orders = signals[signalRound];
          signal = { phase: "next", t: 0, index: 0, played: -1 };
          api.sound("pickup");
          return;
        }
        signal = null;
        signalRound = 3;
        finish("signal", "Le poste a envoyé les signaux");
      }
    }

    function drawIcon(ctx, kind, x, y, s, color = "#1e2942") {
      if (kind === "battery" || kind === "battery-gold") {
        box(ctx, x - s * .55, y - s * .3, s * 1.1, s * .6, kind === "battery-gold" ? "#ffd45e" : color, s * .1);
        box(ctx, x + s * .55, y - s * .14, s * .14, s * .28, kind === "battery-gold" ? "#ffd45e" : color, 2);
        box(ctx, x - s * .45, y - s * .2, s * .4, s * .4, kind === "battery-gold" ? "#7fd36e" : "#ffffff55", s * .06);
      } else if (kind === "package") {
        box(ctx, x - s * .5, y - s * .42, s, s * .84, "#c98a55", s * .08);
        box(ctx, x - s * .08, y - s * .42, s * .16, s * .84, "#f3dca5", 1);
        box(ctx, x - s * .5, y - s * .08, s, s * .16, "#f3dca5", 1);
      } else if (kind === "tower") {
        polygon(ctx, [[x - s * .35, y + s * .5], [x, y - s * .45], [x + s * .35, y + s * .5]], color);
        circle(ctx, x, y - s * .5, s * .12, s * .12, color);
        ctx.strokeStyle = color;
        ctx.lineWidth = Math.max(2, s * .1);
        ctx.beginPath();
        ctx.arc(x, y - s * .5, s * .32, -Math.PI * .8, -Math.PI * .2);
        ctx.stroke();
      } else if (kind === "boat") {
        polygon(ctx, [[x - s * .55, y], [x + s * .55, y], [x + s * .35, y + s * .35], [x - s * .35, y + s * .35]], color);
        box(ctx, x - s * .05, y - s * .5, s * .1, s * .5, color, 1);
        polygon(ctx, [[x + s * .05, y - s * .5], [x + s * .4, y - s * .1], [x + s * .05, y - s * .1]], color);
      } else if (kind === "signal") {
        for (const [dx, dy, r] of [[-.36, 0, .16], [0, -.34, .16], [.36, 0, .16], [0, .3, .16]]) {
          circle(ctx, x + dx * s, y + dy * s, r * s, r * s, color);
        }
      }
    }

    function vehicle(ctx, item, occupied) {
      const { x, y, color } = item;
      box(ctx, x - 24, y - 9, 48, 23, "#101c2c75");
      for (const wheel of [-17, 12]) box(ctx, x + wheel, y - 13, 7, 26, "#1a243a");
      box(ctx, x - 22, y - 10, 44, 20, color);
      box(ctx, x - 8, y - 8, 15, 16, "#364858");
      box(ctx, x + 17, y - 7, 4, 5, "#fff0bc");
      box(ctx, x + 17, y + 2, 4, 5, "#fff0bc");
      if (occupied) drawSachaTop(ctx, x - 1, y, .8);
    }

    // Sacha vu de dessus : casquette violette, veste orange.
    function drawSachaTop(ctx, x, y, scale = 1) {
      const angle = Math.atan2(player.dy, player.dx || (player.dy ? 0 : 1));
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(scale, scale);
      circle(ctx, 0, 10, 13, 6, "#19283d55");
      ctx.rotate(angle);
      box(ctx, -10, -12, 18, 24, "#ef9857", 8);
      box(ctx, -12, -4, 6, 8, "#8b64ab", 3);
      circle(ctx, 2, 0, 9, 9, "#4c3a70");
      box(ctx, 6, -6, 8, 12, "#664d88", 4);
      ctx.restore();
    }

    // Habitant-champignon en buste, quand son portrait n'a pas encore été fourni.
    function villagerBust(color) {
      return (ctx, size) => {
        const k = size / 100;
        ctx.save();
        ctx.scale(k, k);
        box(ctx, -30, 18, 60, 50, Arcade.mix(color, "#ffffff", .35), 22);
        circle(ctx, 0, 8, 30, 28, "#ffe2bd");
        circle(ctx, -10, 10, 4, 5, "#3d2c49");
        circle(ctx, 10, 10, 4, 5, "#3d2c49");
        circle(ctx, -9, 8, 1.4, 1.6, "#ffffff");
        circle(ctx, 11, 8, 1.4, 1.6, "#ffffff");
        circle(ctx, -19, 20, 6, 4, "#ff9fae88");
        circle(ctx, 19, 20, 6, 4, "#ff9fae88");
        ctx.strokeStyle = "#3d2c49";
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(0, 18, 7, .2, Math.PI - .2);
        ctx.stroke();
        const cap = ctx.createLinearGradient(0, -48, 0, -2);
        cap.addColorStop(0, Arcade.mix(color, "#ffffff", .4));
        cap.addColorStop(1, Arcade.mix(color, "#000000", .15));
        ctx.fillStyle = cap;
        ctx.beginPath();
        ctx.moveTo(-46, -2);
        ctx.bezierCurveTo(-44, -40, -22, -50, 0, -50);
        ctx.bezierCurveTo(22, -50, 44, -40, 46, -2);
        ctx.quadraticCurveTo(0, 8, -46, -2);
        ctx.fill();
        circle(ctx, -20, -26, 7, 6, "#ffffffaa");
        circle(ctx, 14, -34, 5, 4, "#ffffffaa");
        circle(ctx, 28, -14, 4, 4, "#ffffffaa");
        ctx.restore();
      };
    }

    // Boîte de dialogue façon jeu d'aventure : portrait, nom, texte qui s'écrit lettre par lettre.
    function drawDialog(ctx) {
      const who = speakers[dialog.speaker] ?? speakers.sacha;
      const top = player.y > 330 ? 70 : 386;
      const alpha = Math.min(1, timeLeft * 3);
      ctx.save();
      ctx.globalAlpha = alpha;
      const back = ctx.createLinearGradient(0, top, 0, top + 104);
      back.addColorStop(0, "#2b3a9ef2");
      back.addColorStop(1, "#141a5af2");
      box(ctx, 200, top, 560, 104, "#0b0a18", 16);
      box(ctx, 204, top + 4, 552, 96, "#f3f0ff", 13);
      box(ctx, 208, top + 8, 544, 88, back, 11);
      Arcade.portrait(ctx, who.file, 258, top + 52, 78, {
        color: who.color, shape: "square", flip: dialog.speaker !== "sacha",
        fallback: dialog.speaker === "sacha" ? Arcade.sachaBust("idle") : villagerBust(who.color)
      });
      outlined(ctx, who.name, 310, top + 24, 19, "#ffd23f", "#0b0a18", "left");
      const visible = dialog.text.slice(0, Math.floor(dialog.shown));
      ctx.font = "800 19px system-ui, sans-serif";
      const lines = [""];
      for (const word of visible.split(" ")) {
        const test = (lines[lines.length - 1] + " " + word).trim();
        if (ctx.measureText(test).width > 420 && lines[lines.length - 1]) lines.push(word);
        else lines[lines.length - 1] = test;
      }
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      lines.slice(0, 3).forEach((line, i) => {
        ctx.fillStyle = "#0b0a18";
        ctx.fillText(line, 311, top + 50 + i * 22);
        ctx.fillStyle = "#ffffff";
        ctx.fillText(line, 310, top + 48 + i * 22);
      });
      if (dialog.shown >= dialog.text.length && Math.floor(time * 3) % 2 === 0) {
        polygon(ctx, [[728, top + 80], [742, top + 80], [735, top + 89]], "#ffd23f");
      }
      ctx.restore();
    }

    function drawSignal(ctx) {
      box(ctx, 190, 120, 580, 260, "#182539f4", 18);
      const title = signal.phase === "next" ? "Bravo ! Signal " + (signalRound + 1) + " / 3…" : signal.phase === "show" ? "Regarde bien…" : signal.phase === "fail" ? "Raté ! Regarde encore" : "À toi : refais le signal !";
      outlined(ctx, title, 480, 162, 30, signal.phase === "fail" ? "#ff8a9a" : "#fff4dc", "#182539");
      const lit = signal.phase === "show" ? Math.floor(signal.t / .65) : -1;
      const litOn = signal.phase === "show" && signal.t % .65 < .5;
      for (let i = 0; i < orders.length; i++) {
        const x = 480 - (orders.length - 1) * 40 + i * 80, y = 250;
        let fill = "#33415e", text = "#55627e", glyph = "?";
        if (signal.phase === "show") {
          if (i === lit && litOn) { fill = "#ffd45e"; text = "#2a2440"; glyph = Arcade.keyName(orders[i]); }
          else if (i < lit || (i === lit && !litOn)) { glyph = "·"; }
        } else if (signal.phase === "input") {
          if (i < signal.index) { fill = "#7fe3a8"; text = "#163a2a"; glyph = Arcade.keyName(orders[i]); }
          else if (api.easy) { glyph = Arcade.keyName(orders[i]); text = "#8b97b4"; }
          if (i === signal.index) fill = "#45577d";
        } else if (signal.phase === "fail") {
          fill = "#a8394f"; text = "#ffd6dc"; glyph = "✕";
        }
        box(ctx, x - 32, y - 34, 64, 68, fill, 12);
        Arcade.label(ctx, glyph, x, y, 38, text);
      }
      if (signal.phase === "input") Arcade.label(ctx, "Utilise les flèches ← ↑ → ↓", 480, 320, 18, "#bdc9dc");
    }

    function drawHud(ctx) {
      // Trois pastilles de mission, cochées une fois réussies.
      const chips = [["radio", "tower"], ["delivery", "package"], ["signal", "signal"]];
      box(ctx, 300, 8, 168, 52, "#1b1d36dd", 14);
      chips.forEach(([id, icon], i) => {
        const x = 330 + i * 54;
        const done = completion.has(id);
        circle(ctx, x, 34, 20, 20, done ? "#7fe3a8" : "#33415e");
        drawIcon(ctx, icon, x, 34, 22, done ? "#163a2a" : "#bdc9dc");
        if (done) outlined(ctx, "✓", x + 13, 20, 18, "#ffffff", "#163a2a");
      });
      if (signal) return;
      if (dialog && timeLeft > 0) {
        drawDialog(ctx);
        return;
      }
      const text = objective();
      ctx.font = "900 20px system-ui, sans-serif";
      const w = ctx.measureText(text).width + 40;
      const y = player.y > 380 ? 84 : 458;
      box(ctx, 480 - w / 2, y - 22, w, 44, timeLeft > 0 ? "#2d2150ee" : "#1b1d36dd", 12);
      outlined(ctx, text, 480, y, 20, timeLeft > 0 ? "#ffe9a8" : "#fff4dc", "#1b1d36");
    }

    // Le décor fixe (herbe, routes, maisons) est dessiné une fois dans une image en mémoire.
    let groundCache = null;
    function drawGround(ctx) {
      const lawn = ctx.createLinearGradient(0, 0, 960, 500);
      lawn.addColorStop(0, "#9bd86a");
      lawn.addColorStop(.52, "#76c05e");
      lawn.addColorStop(1, "#5aa65e");
      ctx.fillStyle = lawn;
      ctx.fillRect(0, 0, 960, 500);
      for (const [x, y, w, h] of [[15,88,102,60],[420,51,121,63],[939,97,135,90],[42,421,120,87],[416,464,139,72],[908,374,130,86]]) {
        circle(ctx, x, y, w, h, "#d4f87a4d");
      }
      // Touffes d'herbe (un seul tracé pour toutes : léger pour le Raspberry Pi).
      ctx.strokeStyle = "#4f9a4a";
      ctx.lineWidth = 2;
      ctx.lineCap = "round";
      ctx.beginPath();
      for (const [x, y] of tufts) {
        ctx.moveTo(x - 4, y); ctx.lineTo(x - 6, y - 7);
        ctx.moveTo(x, y); ctx.lineTo(x, y - 9);
        ctx.moveTo(x + 4, y); ctx.lineTo(x + 6, y - 7);
      }
      ctx.stroke();
      ctx.fillStyle = "#f5d795";
      ctx.fillRect(0, 187, 960, 112);
      ctx.fillRect(436, 0, 106, 500);
      // Trottoirs pavés
      ctx.strokeStyle = "#e3c37f";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      for (let x = 0; x < 960; x += 16) { ctx.moveTo(x, 187); ctx.lineTo(x, 195); ctx.moveTo(x + 8, 291); ctx.lineTo(x + 8, 299); }
      for (let y = 0; y < 500; y += 16) { ctx.moveTo(436, y); ctx.lineTo(444, y); ctx.moveTo(534, y + 8); ctx.lineTo(542, y + 8); }
      ctx.stroke();
      const asphalt = ctx.createLinearGradient(0, 195, 0, 291);
      asphalt.addColorStop(0, "#4d5c76");
      asphalt.addColorStop(.5, "#5f6f8a");
      asphalt.addColorStop(1, "#4d5c76");
      ctx.fillStyle = asphalt;
      ctx.fillRect(0, 195, 960, 96);
      const asphaltV = ctx.createLinearGradient(444, 0, 534, 0);
      asphaltV.addColorStop(0, "#4d5c76");
      asphaltV.addColorStop(.5, "#5f6f8a");
      asphaltV.addColorStop(1, "#4d5c76");
      ctx.fillStyle = asphaltV;
      ctx.fillRect(444, 0, 90, 500);
      ctx.fillStyle = "#f7e6bc";
      for (let x = 9; x < 960; x += 57) if (x < 421 || x > 537) ctx.fillRect(x, 242, 25, 3);
      for (let y = 12; y < 500; y += 52) if (y < 178 || y > 297) ctx.fillRect(486, y, 3, 21);
      for (let stripe = 0; stripe < 6; stripe++) {
        const y = 203 + stripe * 12;
        box(ctx, 420, y, 12, 6, "#fff3c9", 1);
        box(ctx, 547, y, 12, 6, "#fff3c9", 1);
      }
      for (const b of blocks) {
        box(ctx, b.x - 7, b.y - 7, b.w + 14, b.h + 14, "#d3b57e");
        box(ctx, b.x + 5, b.y + 8, b.w, b.h, "#32684e");
        box(ctx, b.x, b.y, b.w, b.h, "#9d5940");
        box(ctx, b.x + 5, b.y + 5, b.w - 10, b.h - 18, "#bf744d");
        for (let row = 0; row < Math.floor((b.h - 17) / 12); row++) {
          for (let xx = b.x + 8 + row % 2 * 11; xx <= b.x + b.w - 12; xx += 23) {
            box(ctx, xx, b.y + 8 + row * 12, Math.min(20, b.x + b.w - xx - 7), 8, (row + xx) % 3 ? "#d48b5e" : "#df9c69", 2);
          }
        }
        // Toit à deux pans, en tuiles arrondies, une couleur par maison.
        const roofColor = ["#d8644c", "#5c8fd6", "#4fa36a", "#9a6ed0", "#e0954a"][blocks.indexOf(b) % 5];
        const rx = b.x + 10, ry = b.y + 10, rw = b.w - 20, rh = b.h - 34;
        box(ctx, rx - 2, ry - 2, rw + 4, rh + 4, Arcade.mix(roofColor, "#000000", .55), 10);
        box(ctx, rx, ry, rw, rh / 2, Arcade.mix(roofColor, "#ffffff", .18), 8);
        box(ctx, rx, ry + rh / 2, rw, rh / 2, Arcade.mix(roofColor, "#000000", .12), 8);
        ctx.strokeStyle = Arcade.mix(roofColor, "#000000", .35);
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        for (let ty = ry + 7; ty < ry + rh - 3; ty += 8) {
          for (let tx = rx + 4 + ((ty - ry) % 16 ? 6 : 0); tx < rx + rw - 6; tx += 12) {
            ctx.moveTo(tx, ty); ctx.arc(tx + 6, ty, 6, Math.PI, 0, true);
          }
        }
        ctx.stroke();
        box(ctx, rx + 2, ry + rh / 2 - 3, rw - 4, 6, Arcade.mix(roofColor, "#ffffff", .45), 3);
        box(ctx, rx + 4, ry + 3, rw - 8, 3, "#ffffff44", 2);
        for (let xx = b.x + 15; xx < b.x + b.w - 15; xx += 23) {
          box(ctx, xx, b.y + b.h - 18, 12, 8, xx % 3 ? "#ffdfa0" : "#b7d6e0", 2);
        }
      }
    }

    function drawCity(ctx) {
      if (!groundCache && typeof document !== "undefined") {
        groundCache = document.createElement("canvas");
        groundCache.width = 960;
        groundCache.height = 500;
        drawGround(groundCache.getContext("2d"));
      }
      if (groundCache) ctx.drawImage(groundCache, 0, 0);
      else drawGround(ctx);
      // Fleurs qui se balancent
      for (const [x, y, color, phase] of flowers) {
        const sway = Math.sin(time * 2 + phase) * 2;
        ctx.strokeStyle = "#3f8a45";
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + sway, y - 9); ctx.stroke();
        for (let i = 0; i < 5; i++) {
          const a = i / 5 * Math.PI * 2;
          circle(ctx, x + sway + Math.cos(a) * 3.4, y - 10 + Math.sin(a) * 3.4, 2.6, 2.6, color);
        }
        circle(ctx, x + sway, y - 10, 2, 2, "#ffe27a");
      }
      for (const [x, y, shade] of [[37,139,"#d279a4"],[56,149,"#9472ad"],[371,67,"#e68c75"],[389,58,"#ecae75"],[80,358,"#d782ad"],[198,342,"#886eb9"],[733,438,"#e89b70"],[717,462,"#bd7baa"],[905,382,"#bb72a0"],[888,405,"#e99b79"]]) {
        circle(ctx, x + 2, y + 3, 12, 6, "#39694e");
        Arcade.mushroom(ctx, x, y, .72, shade);
      }
      Arcade.scenery.conduit(ctx, 94, 332, 20);
      Arcade.scenery.conduit(ctx, 902, 134, 20);
      Arcade.scenery.terrace(ctx, 389, 346, 21);
      Arcade.scenery.terrace(ctx, 809, 459, 21);
      for (const planter of planters) {
        box(ctx, planter.x - 7, planter.y - 7, 14, 14, "#345b62");
        Arcade.mushroom(ctx, planter.x, planter.y, .46, "#deb0a7");
      }
      for (const x of [ladder.x - 5, ladder.x + 5]) box(ctx, x, ladder.y - 17, 3, 27, "#f1c57b", 1);
      for (const dy of [-13, -7, -1, 5]) box(ctx, ladder.x - 5, ladder.y + dy, 13, 2, "#f1c57b", 1);
      for (const npc of residents) {
        circle(ctx, npc.x, npc.y + 2, 10, 5, "#273f54");
        Arcade.mushroom(ctx, npc.x, npc.y + Math.abs(Math.sin(time * (npc.talk ? 10 : 2))) * -3, .83, npc.color);
        outlined(ctx, npc.name, npc.x, npc.y + 13, 12, "#fff4dc", "#273f54");
      }
      for (const site of sites) {
        const done = (mission === "radio" && taken.has(site.id)) || (site.id === "atelier" && completion.has("radio")) || (site.id === "tour" && completion.has("radio"))
          || (["marche", "quai"].includes(site.id) && completion.has("delivery")) || (site.id === "poste" && completion.has("signal"));
        circle(ctx, site.x, site.y, 25, 25, "#1b2b40");
        circle(ctx, site.x, site.y, 20, 20, done ? "#46596e" : site.color);
        if (done) Arcade.label(ctx, "✓", site.x, site.y, 22, "#fff2d6");
        // Niveau 1 : le marché et le quai donnent aussi des batteries, leur pastille le montre.
        else drawIcon(ctx, mission === "radio" && batterySites.includes(site.id) ? "battery" : site.icon, site.x, site.y, 24);
        box(ctx, site.x - 44, site.y + 27, 88, 23, "#19283d", 6);
        Arcade.label(ctx, site.name, site.x, site.y + 38, 13);
      }
    }

    return {
      update(dt, input) {
        if (fx.step(dt)) return;
        time += dt;
        timeLeft = Math.max(0, timeLeft - dt);
        if (dialog && timeLeft > 0 && dialog.shown < dialog.text.length) {
          const before = Math.floor(dialog.shown);
          dialog.shown = Math.min(dialog.text.length, dialog.shown + dt * 45);
          if (Math.floor(dialog.shown) !== before && before % 3 === 0) api.sound("type");
        }
        for (const npc of residents) npc.talk = Math.max(0, npc.talk - dt);
        if (win) {
          win -= dt;
          if (win <= 0) api.win();
          return;
        }
        if (delivery > 0) {
          delivery = Math.max(0, delivery - dt);
          const second = Math.ceil(delivery);
          if (second !== lastTick && second <= 5 && second > 0) api.sound("tick");
          lastTick = second;
          if (!delivery && packageHeld) {
            packageHeld = false;
            fx.popup(player.x, player.y - 40, "Trop tard !", { color: "#ff8a9a", size: 28 });
            api.sound("wrong");
            say("Trop tard : le colis est retourné au marché. Réessaie !");
          }
        }
        if (signal) {
          signal.flash = Math.max(0, (signal.flash ?? 0) - dt);
          updateSignal(dt, input);
          return;
        }
        const magnitude = Math.max(1, Math.hypot(input.x, input.y));
        if (onRoof) {
          player.x = clamp(player.x + input.x / magnitude * dt * 150, 320, 400);
          player.y = clamp(player.y + input.y / magnitude * dt * 150, 122, 169);
        } else {
          const maxSpeed = car ? 251 : 150;
          const dx = input.x / magnitude * dt * maxSpeed, dy = input.y / magnitude * dt * maxSpeed;
          const x = clamp(player.x + dx, 27, 933);
          const y = clamp(player.y + dy, 43, 474);
          if (!covered(x, player.y)) player.x = x;
          if (!covered(player.x, y)) player.y = y;
          if (car) Object.assign(car, { x: player.x, y: player.y });
        }
        if (input.x || input.y) {
          player.dx = input.x;
          player.dy = input.y;
          still = 0;
        } else still += dt;
        if (input.pressed("action")) {
          const option = available();
          if (option) option.run();
        }
      },
      hud() {
        return [];
      },
      debug: { player, cars, sites, completion, residents, available, get signal() { return signal; }, get state() { return { battery, packageHeld, delivery, car, onRoof, delivered, signalRound }; }, get orders() { return orders; } },
      draw(ctx) {
        fx.begin(ctx);
        drawCity(ctx);
        cars.forEach(item => vehicle(ctx, item, item === car));
        // Repère sous le héros pour le retrouver d'un coup d'œil.
        const ring = 20 + Math.sin(time * 5) * 3;
        ctx.strokeStyle = "#ffe27a";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.ellipse(player.x, player.y + 6, ring * 1.2, ring * .6, 0, 0, Math.PI * 2);
        ctx.stroke();
        if (time < 6 && !signal) {
          const lift = Math.abs(Math.sin(time * 4)) * 6;
          Arcade.outlined(ctx, "TOI", player.x, player.y - 70 - lift, 20, "#ffe27a", "#1b1d36");
          polygon(ctx, [[player.x - 8, player.y - 56 - lift], [player.x + 8, player.y - 56 - lift], [player.x, player.y - 46 - lift]], "#ffe27a");
        }
        if (!car) {
          drawSachaTop(ctx, player.x, player.y, 1.3);
          if (battery) drawIcon(ctx, "battery-gold", player.x, player.y - 26, 20);
          if (packageHeld) drawIcon(ctx, "package", player.x, player.y - 28, 20);
        } else if (packageHeld) drawIcon(ctx, "package", player.x, player.y - 28, 18);
        if (packageHeld) {
          const share = delivery / (api.easy ? 45 : 30);
          const hurry = delivery <= 8 && Math.floor(time * 6) % 2 === 0;
          box(ctx, player.x - 26, player.y - 52, 52, 9, "#1b1d36", 4);
          box(ctx, player.x - 25, player.y - 51, 50 * share, 7, hurry ? "#ff6b6b" : "#7fe3a8", 3);
          outlined(ctx, Math.ceil(delivery) + " s", player.x + 46, player.y - 48, 16, hurry ? "#ff8a8a" : "#fff4dc", "#1b1d36");
        }
        if (!signal && !win) {
          for (const target of targets()) {
            const bounce = Math.abs(Math.sin(time * 4)) * 10;
            const ty = target.y - (target.name ? 34 : 22) - bounce;
            polygon(ctx, [[target.x - 19, ty - 20], [target.x + 19, ty - 20], [target.x, ty + 5]], "#3a2a10");
            polygon(ctx, [[target.x - 15, ty - 17], [target.x + 15, ty - 17], [target.x, ty + 1]], "#ffd45e");
          }
        }
        // Lumière de fin d'après-midi : chaude en haut, un peu violette en bas.
        const dusk = ctx.createLinearGradient(0, 0, 0, 500);
        dusk.addColorStop(0, "#ffb25a1c");
        dusk.addColorStop(1, "#6a3cc026");
        ctx.fillStyle = dusk;
        ctx.fillRect(0, 0, 960, 500);
        // Les lucioles du bourg
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        for (const fly of fireflies) {
          const x = (fly.x + Math.sin(time * .5 + fly.phase) * 40 + 960) % 960;
          const y = fly.y + Math.cos(time * .7 + fly.phase * 2) * 22;
          const glow = .35 + .35 * Math.sin(time * 3 + fly.phase * 5);
          if (glow < .1) continue;
          ctx.globalAlpha = glow;
          circle(ctx, x, y, 13, 13, "#fff59a40");
          circle(ctx, x, y, 3.5, 3.5, "#fffbd0");
        }
        ctx.restore();
        fx.draw(ctx);
        if (!signal && !win) {
          const option = available();
          // La bulle est toujours au-dessus de Sacha : « ce que fait Espace, là où je suis ».
          // En kart, « Descendre » n'apparaît qu'à l'arrêt, pour ne pas cacher le chrono du colis.
          const driving = car && option?.label === "Descendre du kart" && still < 1;
          if (option && !driving) {
            const above = packageHeld ? 92 : battery ? 74 : 50;
            // Près du haut de l'écran, la bulle passe sous Sacha pour ne pas cacher le lieu.
            const below = player.y - above < 120;
            Arcade.prompt(ctx, player.x, below ? player.y + 52 : player.y - above, "action", option.label, { pulse: time, size: 18, below });
          }
        }
        if (signal) drawSignal(ctx);
        fx.end(ctx);
        drawHud(ctx);
        fx.drawScreen(ctx);
      }
    };
  }
});
