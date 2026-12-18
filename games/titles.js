"use strict";

// Écrans titres des jeux, façon borne d'arcade : un décor animé fait avec les images
// déjà dans le jeu, le titre brillant, et « Appuie sur Espace » qui clignote.
(() => {
  const { box, circle, polygon, outlined } = Arcade;
  const previews = {};

  // Image fixe du vrai jeu (même rendu que les cartes de l'accueil), calculée une fois.
  function preview(room) {
    if (!(room.id in previews)) {
      let canvas = null;
      if (typeof document !== "undefined") {
        canvas = document.createElement("canvas");
        canvas.width = 960;
        canvas.height = 500;
        room.create({ easy: false, level: 1, sound() {}, win() {}, lose() {} }).draw(canvas.getContext("2d"), true);
      }
      previews[room.id] = canvas;
    }
    return previews[room.id];
  }

  function image(ctx, file, x, y, size, options = {}) {
    const picture = Arcade.spriteImage(file);
    if (!picture) return;
    ctx.save();
    ctx.translate(x, y);
    if (options.flip) ctx.scale(-1, 1);
    ctx.drawImage(picture, -size / 2, -size / 2, size, size);
    ctx.restore();
  }

  function flame(ctx, x, y, k, t) {
    const flick = Math.sin(t * 17 + x) * .25;
    const halo = ctx.createRadialGradient(x, y, 4, x, y, 90 * k);
    halo.addColorStop(0, "#ffb85a66");
    halo.addColorStop(1, "#ffb85a00");
    ctx.fillStyle = halo;
    ctx.fillRect(x - 90 * k, y - 90 * k, 180 * k, 180 * k);
    box(ctx, x - 6 * k, y, 12 * k, 40 * k, "#4a3328", 3);
    box(ctx, x - 12 * k, y - 4 * k, 24 * k, 9 * k, "#6b4a35", 3);
    for (const [w, h, color] of [[14, 40, "#ff6a24"], [9, 26, "#ffc94a"], [4, 13, "#fff6d0"]]) {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(x - w * k, y - 4 * k);
      ctx.bezierCurveTo(x - w * k, y - h * .5 * k, x + flick * w * k, y - h * .7 * k, x + flick * w * 1.4 * k, y - h * k);
      ctx.bezierCurveTo(x + w * k, y - h * .6 * k, x + w * k, y - h * .3 * k, x + w * k, y - 4 * k);
      ctx.fill();
    }
  }

  const art = {
    course(ctx, t) {
      Arcade.scenery.landscape(ctx, t * 140);
      // Route en perspective qui défile vers nous.
      const horizon = 211;
      polygon(ctx, [[440, horizon], [520, horizon], [1010, 500], [-50, 500]], "#5b9d77");
      polygon(ctx, [[446, horizon], [514, horizon], [960, 500], [0, 500]], "#586582");
      for (let i = 0; i < 14; i++) {
        const a = ((i + t * 3) % 14) / 14, b = ((i + .5 + t * 3) % 14) / 14;
        if (b < a) continue;
        const ya = horizon + 289 * a * a, yb = horizon + 289 * b * b;
        const ha = 34 + 446 * a * a, hb = 34 + 446 * b * b;
        polygon(ctx, [[480 - ha, ya], [480 - ha * .9, ya], [480 - hb * .9, yb], [480 - hb, yb]], "#e7728a");
        polygon(ctx, [[480 + ha * .9, ya], [480 + ha, ya], [480 + hb, yb], [480 + hb * .9, yb]], "#e7728a");
        polygon(ctx, [[480 - ha * .02, ya], [480 + ha * .02, ya], [480 + hb * .02, yb], [480 - hb * .02, yb]], "#d5d9de");
      }
      const wobble = k => Math.sin(t * 2.2 + k) * 14;
      Arcade.drawSprite(ctx, "kart-41bfa4.png", 600 + wobble(2), 300, 84);
      Arcade.drawSprite(ctx, "kart-bf62b2.png", 330 + wobble(1), 350, 118);
      Arcade.drawSprite(ctx, "kart-f7bd4e.png", 700 + wobble(3), 385, 140);
      const bob = Math.abs(Math.sin(t * 9)) * 4;
      Arcade.drawSprite(ctx, "kart-sacha.png", 470 + Math.sin(t * 1.3) * 30, 505 - bob, 250);
      ctx.strokeStyle = "#ffffff88";
      ctx.lineWidth = 3;
      for (let i = 0; i < 10; i++) {
        const p = (t * 1.6 + i * .37) % 1, side = i % 2 ? 1 : -1;
        const x = 480 + side * (120 + p * 520), y = 230 + (i * 47) % 200 + p * 60;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + side * 50 * p, y + 14 * p);
        ctx.stroke();
      }
    },

    chateau(ctx, t) {
      const back = ctx.createLinearGradient(0, 0, 0, 500);
      back.addColorStop(0, "#0d0b20");
      back.addColorStop(1, "#2b2152");
      ctx.fillStyle = back;
      ctx.fillRect(0, 0, 960, 500);
      for (let row = 0; row < 13; row++) {
        for (let x = (row % 2) * -40; x < 960; x += 80) {
          box(ctx, x + 3, row * 40 + 3, 74, 34, ["#2a2440", "#2f2848", "#262038"][(row + x / 80) % 3 | 0], 4);
        }
      }
      // Lumière de la lanterne au centre, les bords restent dans le noir.
      const light = ctx.createRadialGradient(480, 330, 40, 480, 300, 560);
      light.addColorStop(0, "#ffd49830");
      light.addColorStop(.45, "#10132700");
      light.addColorStop(1, "#06050fee");
      ctx.fillStyle = light;
      ctx.fillRect(0, 0, 960, 500);
      flame(ctx, 120, 230, 1.2, t);
      flame(ctx, 840, 230, 1.2, t);
      image(ctx, "ombre.png", 250 + Math.sin(t * 1.1) * 30, 260 + Math.sin(t * 2.3) * 16, 190);
      image(ctx, "ombre-fachee.png", 720 + Math.sin(t * .9 + 1) * 30, 250 + Math.sin(t * 2 + 1) * 18, 210, { flip: true });
      const glow = ctx.createRadialGradient(530, 360, 10, 530, 360, 170);
      glow.addColorStop(0, "#ffe7a066");
      glow.addColorStop(1, "#ffe7a000");
      ctx.fillStyle = glow;
      ctx.fillRect(330, 180, 400, 320);
      Arcade.drawSprite(ctx, "sacha-garde.png", 470, 512, 230);
    },

    ville(ctx, t, room) {
      const picture = preview(room);
      if (picture) ctx.drawImage(picture, 0, 0);
      const dusk = ctx.createLinearGradient(0, 0, 0, 500);
      dusk.addColorStop(0, "#1a1440cc");
      dusk.addColorStop(.55, "#3a2a6a66");
      dusk.addColorStop(.8, "#1a1440dd");
      dusk.addColorStop(1, "#1a1440f4");
      ctx.fillStyle = dusk;
      ctx.fillRect(0, 0, 960, 500);
      for (let i = 0; i < 24; i++) {
        const x = (i * 173 + Math.sin(t * .7 + i) * 40) % 960, y = (i * 97) % 500 + Math.cos(t * .9 + i) * 20;
        const glow = .5 + .5 * Math.sin(t * 3 + i * 2);
        circle(ctx, x, y, 3 + glow * 3, 3 + glow * 3, "#fff3a0" + (glow > .5 ? "cc" : "66"));
      }
      // Les habitants qui donnent les missions, en rang, qui sautillent chacun leur tour.
      const people = [["10-nomi.png", "#bca4e5"], ["12-mecano.png", "#f2c46b"], ["01-sacha.png", "#ff8a3d"], ["13-marchande.png", "#fa9cbb"], ["14-postier.png", "#86dfd0"]];
      people.forEach(([file, color], i) => {
        const hop = Math.max(0, Math.sin(t * 3 - i * .8)) * 16;
        const size = i === 2 ? 112 : 88;
        Arcade.portrait(ctx, file, 160 + i * 160, 345 - hop - (i === 2 ? 8 : 0), size, { color, shape: "round", flip: i > 2 });
      });
    },

    arene(ctx, t) {
      const decor = Arcade.spriteImage("decor-duel.jpg");
      if (decor) ctx.drawImage(decor, 0, -30, 960, 537);
      else {
        ctx.fillStyle = "#2a1b52";
        ctx.fillRect(0, 0, 960, 500);
      }
      ctx.fillStyle = "#1a103855";
      ctx.fillRect(0, 0, 960, 500);
      const bob = Math.sin(t * 2.4) * 6;
      const mica = Arcade.portraitImage("08-mica-bulle.png");
      if (mica) ctx.drawImage(mica, 425, 318 + bob, 110, 110);
      const breathe = Math.sin(t * 3) * 3;
      Arcade.drawSprite(ctx, "sacha-garde.png", 230, 492, 190 + breathe);
      Arcade.drawSprite(ctx, "elyre-annonce.png", 740, 492, 250 + breathe);
    }
  };

  // Titre sur une ou deux lignes selon sa longueur.
  function lines(ctx, text, size) {
    ctx.font = "italic 900 " + size + "px system-ui, sans-serif";
    if (ctx.measureText(text).width < 800) return [text];
    const words = text.split(" ");
    let best = [text], score = Infinity;
    for (let i = 1; i < words.length; i++) {
      const a = words.slice(0, i).join(" "), b = words.slice(i).join(" ");
      const width = Math.max(ctx.measureText(a).width, ctx.measureText(b).width);
      if (width < score) { score = width; best = [a, b]; }
    }
    return best;
  }

  Arcade.drawTitle = function drawTitle(ctx, room, t, options = {}) {
    (art[room.id] ?? ((c, time, r) => { const p = preview(r); if (p) c.drawImage(p, 0, 0); }))(ctx, t, room);
    const top = ctx.createLinearGradient(0, 0, 0, 230);
    top.addColorStop(0, "#0b0a1ccc");
    top.addColorStop(1, "#0b0a1c00");
    ctx.fillStyle = top;
    ctx.fillRect(0, 0, 960, 230);
    const bottom = ctx.createLinearGradient(0, 380, 0, 500);
    bottom.addColorStop(0, "#0b0a1c00");
    bottom.addColorStop(1, "#0b0a1caa");
    ctx.fillStyle = bottom;
    ctx.fillRect(0, 380, 960, 120);

    outlined(ctx, (options.number ? "SALLE " + options.number + " · " : "") + room.genre.toUpperCase(), 480, 30, 17, room.color, "#120d24");
    // Le titre arrive en grossissant, puis un reflet passe dessus de temps en temps.
    const enter = Math.min(1, t / .5);
    const scale = enter < 1 ? .6 + enter * .4 + Math.sin(enter * Math.PI) * .12 : 1;
    const size = 70;
    const rows = lines(ctx, room.title, size);
    rows.forEach((row, i) => {
      ctx.save();
      ctx.globalAlpha = enter;
      ctx.translate(480, 88 + i * 70 - (rows.length - 1) * 12);
      ctx.scale(scale, scale);
      Arcade.shiny(ctx, row, 0, 0, size, room.color, { shine: (t * .45) % 2.2 - .6 });
      ctx.restore();
    });
    const below = 88 + rows.length * 70 - (rows.length - 1) * 12;
    if (room.pitch) outlined(ctx, room.pitch, 480, below + 4, 21, "#fff4dc", "#120d24");
    if (options.levels > 1) {
      const label = options.levels + " NIVEAUX";
      ctx.font = "900 15px system-ui, sans-serif";
      const text = ctx.measureText(label).width, stars = options.levels * 16;
      const width = 28 + stars + 8 + text, left = 480 - width / 2;
      box(ctx, left, below + 24, width, 30, "#120d24cc", 15);
      for (let i = 0; i < options.levels; i++) Arcade.star(ctx, left + 22 + i * 16, below + 39, 6, "#ffd23f");
      outlined(ctx, label, left + 14 + stars + 8 + text / 2, below + 40, 15, "#ffe9a8", "#120d24");
    }
    // « Appuie sur Espace » : la bulle grossit doucement et clignote.
    if (Math.sin(t * 5) > -.55) Arcade.prompt(ctx, 480, 452, "action", "pour jouer", { size: 30, pulse: t * .5 });
  };
})();
