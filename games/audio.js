"use strict";

// Sons synthétisés avec Web Audio : aucun fichier à charger, tout fonctionne hors ligne.
// Arcade.audio.play("nom") joue un bruitage, Arcade.audio.music("piste") lance une boucle.
Arcade.audio = (() => {
  let context = null, master, effects, musicBus, noiseBuffer;
  let mode = "all";
  try {
    const saved = localStorage.getItem("mica-son");
    if (["all", "sfx", "off"].includes(saved)) mode = saved;
  } catch {}

  const NOTE = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  function frequency(note) {
    const match = /^([A-G])([#b]?)(\d)$/.exec(note);
    if (!match) return 0;
    const semitone = NOTE[match[1]] + (match[2] === "#" ? 1 : match[2] === "b" ? -1 : 0);
    return 440 * Math.pow(2, (semitone - 9) / 12 + (Number(match[3]) - 4));
  }

  function ensure() {
    if (context || !window.AudioContext) return context;
    context = new AudioContext();
    master = context.createGain();
    master.gain.value = .9;
    const limiter = context.createDynamicsCompressor();
    limiter.threshold.value = -10;
    limiter.ratio.value = 6;
    master.connect(limiter).connect(context.destination);
    effects = context.createGain();
    effects.connect(master);
    musicBus = context.createGain();
    musicBus.gain.value = mode === "all" ? 1 : 0;
    musicBus.connect(master);
    noiseBuffer = context.createBuffer(1, context.sampleRate, context.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    return context;
  }

  function unlock() {
    if (!ensure()) return;
    if (context.state !== "running") context.resume().catch(() => {});
  }

  function ready() {
    return context && context.state === "running";
  }

  // Une note simple avec enveloppe. freq peut glisser vers `to`.
  function tone({ wave = "square", freq, to, at = 0, dur = .12, vol = .08, attack = .005, vibrato = 0, bus }) {
    const start = context.currentTime + at;
    const osc = context.createOscillator();
    const gain = context.createGain();
    osc.type = wave;
    osc.frequency.setValueAtTime(freq, start);
    if (to) osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), start + dur);
    if (vibrato) {
      const lfo = context.createOscillator();
      const depth = context.createGain();
      lfo.frequency.value = vibrato;
      depth.gain.value = freq * .06;
      lfo.connect(depth).connect(osc.frequency);
      lfo.start(start);
      lfo.stop(start + dur + .05);
    }
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(vol, start + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    osc.connect(gain).connect(bus ?? effects);
    osc.start(start);
    osc.stop(start + dur + .02);
  }

  function noise({ at = 0, dur = .2, vol = .1, filter = "lowpass", freq = 2000, to, q = 1, bus }) {
    const start = context.currentTime + at;
    const source = context.createBufferSource();
    source.buffer = noiseBuffer;
    const shape = context.createBiquadFilter();
    shape.type = filter;
    shape.frequency.setValueAtTime(freq, start);
    if (to) shape.frequency.exponentialRampToValueAtTime(to, start + dur);
    shape.Q.value = q;
    const gain = context.createGain();
    gain.gain.setValueAtTime(vol, start);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    source.connect(shape).connect(gain).connect(bus ?? effects);
    source.start(start, Math.random() * .5);
    source.stop(start + dur + .02);
  }

  function arpeggio(notes, step, options = {}) {
    notes.forEach((note, i) => tone({ freq: frequency(note), at: i * step, dur: step * 1.6, ...options }));
  }

  const effectsBook = {
    blip: () => tone({ freq: 880, dur: .06, vol: .05 }),
    select: () => { tone({ freq: 660, dur: .06, vol: .05 }); tone({ freq: 990, at: .06, dur: .08, vol: .05 }); },
    jump: () => tone({ freq: 280, to: 620, dur: .16, vol: .06 }),
    coin: () => arpeggio(["A5", "E6", "A6"], .045, { wave: "triangle", vol: .09 }),
    stomp: () => { noise({ dur: .12, vol: .16, freq: 900 }); tone({ freq: 330, to: 90, dur: .16, vol: .09 }); },
    hurt: () => {
      tone({ wave: "sawtooth", freq: 520, to: 90, dur: .38, vol: .09 });
      tone({ wave: "square", freq: 260, to: 60, dur: .3, vol: .05, at: .03 });
      noise({ dur: .16, vol: .14, freq: 1400 });
    },
    bigHurt: () => {
      tone({ wave: "sawtooth", freq: 600, to: 70, dur: .5, vol: .1 });
      noise({ dur: .3, vol: .2, freq: 1100, to: 200 });
    },
    hit: () => { noise({ dur: .1, vol: .2, freq: 3000, to: 400 }); tone({ freq: 200, to: 70, dur: .14, vol: .1 }); },
    parry: () => {
      tone({ wave: "square", freq: 1560, dur: .2, vol: .05 });
      tone({ wave: "triangle", freq: 2340, dur: .3, vol: .06 });
      tone({ wave: "triangle", freq: 780, dur: .12, vol: .08 });
      noise({ dur: .06, vol: .1, filter: "highpass", freq: 4000 });
    },
    block: () => { tone({ wave: "square", freq: 420, dur: .08, vol: .06 }); noise({ dur: .05, vol: .08, filter: "highpass", freq: 3000 }); },
    swing: () => noise({ dur: .14, vol: .09, filter: "bandpass", freq: 600, to: 3500, q: 2 }),
    lamp: () => { noise({ dur: .22, vol: .07, filter: "bandpass", freq: 1500, to: 6000, q: 3 }); tone({ wave: "triangle", freq: 700, to: 1400, dur: .18, vol: .06 }); },
    miss: () => tone({ wave: "triangle", freq: 330, to: 220, dur: .14, vol: .05 }),
    warn: () => { tone({ freq: 988, dur: .08, vol: .05 }); tone({ freq: 740, at: .1, dur: .08, vol: .05 }); },
    power: () => arpeggio(["C5", "E5", "G5", "C6", "E6", "G6"], .05, { vol: .06 }),
    turbo: () => { tone({ wave: "sawtooth", freq: 160, to: 900, dur: .45, vol: .06 }); noise({ dur: .4, vol: .06, filter: "bandpass", freq: 800, to: 3000 }); },
    slip: () => tone({ wave: "triangle", freq: 900, to: 180, dur: .55, vol: .09, vibrato: 18 }),
    boom: () => { noise({ dur: .7, vol: .3, freq: 1600, to: 60 }); tone({ wave: "sine", freq: 120, to: 35, dur: .5, vol: .2 }); },
    crash: () => { noise({ dur: .35, vol: .22, freq: 2500, to: 150 }); tone({ wave: "square", freq: 160, to: 60, dur: .25, vol: .07 }); },
    throw: () => tone({ wave: "triangle", freq: 300, to: 900, dur: .14, vol: .07 }),
    bonk: () => { tone({ wave: "square", freq: 240, to: 120, dur: .12, vol: .08 }); noise({ dur: .08, vol: .1, freq: 1200 }); },
    key: () => arpeggio(["E6", "G6", "B6", "E7"], .06, { wave: "triangle", vol: .08 }),
    dispel: () => { arpeggio(["G5", "B5", "D6", "G6"], .04, { wave: "triangle", vol: .07 }); noise({ dur: .3, vol: .05, filter: "highpass", freq: 5000 }); },
    ghost: () => tone({ wave: "triangle", freq: 220, to: 160, dur: .5, vol: .07, vibrato: 7 }),
    scare: () => {
      tone({ wave: "sawtooth", freq: 700, to: 110, dur: .6, vol: .08, vibrato: 11 });
      tone({ wave: "square", freq: 350, to: 55, dur: .6, vol: .04, vibrato: 9 });
    },
    door: () => { tone({ wave: "square", freq: 110, dur: .12, vol: .08 }); noise({ dur: .1, vol: .1, freq: 500 }); },
    // Descente dans un tuyau : trois glissandos vers le grave.
    pipe: () => { for (let i = 0; i < 3; i++) tone({ freq: 660 - i * 120, to: 220 - i * 40, at: i * .11, dur: .1, vol: .06 }); },
    // Petit « bip » de texte qui s'écrit, comme dans les jeux d'aventure.
    type: () => tone({ freq: 880 + Math.random() * 160, dur: .025, vol: .025 }),
    pickup: () => { tone({ freq: 523, dur: .07, vol: .06 }); tone({ freq: 784, at: .07, dur: .12, vol: .06 }); },
    talk: () => { tone({ freq: 620, dur: .04, vol: .04 }); tone({ freq: 740, at: .06, dur: .04, vol: .04 }); },
    vroom: () => tone({ wave: "sawtooth", freq: 90, to: 180, dur: .3, vol: .05 }),
    wrong: () => { tone({ wave: "square", freq: 150, dur: .25, vol: .08 }); tone({ wave: "square", freq: 142, dur: .25, vol: .06 }); },
    mission: () => arpeggio(["C5", "E5", "G5", "C6"], .08, { vol: .07 }),
    tick: () => tone({ freq: 660, dur: .09, vol: .07 }),
    go: () => { tone({ freq: 1320, dur: .35, vol: .08 }); tone({ wave: "triangle", freq: 660, dur: .35, vol: .07 }); },
    win: () => {
      arpeggio(["C5", "E5", "G5", "C6"], .1, { vol: .07 });
      tone({ freq: frequency("E6"), at: .45, dur: .25, vol: .07 });
      tone({ freq: frequency("G6"), at: .7, dur: .6, vol: .07 });
      tone({ wave: "triangle", freq: frequency("C4"), at: .7, dur: .6, vol: .1 });
    },
    lose: () => arpeggio(["G4", "E4", "C4", "G3"], .16, { wave: "triangle", vol: .09 }),
    round: () => arpeggio(["G4", "C5", "E5", "G5"], .07, { vol: .06 })
  };

  function play(name) {
    if (mode === "off" || !ready()) return;
    if (typeof name === "number") {
      tone({ wave: "triangle", freq: name, dur: .13, vol: .065 });
      return;
    }
    effectsBook[name]?.();
  }

  // Musique : chaque piste est une liste de voix. Un pas = une croche.
  // Notation : "C5" joue une note, "-" la prolonge, "." est un silence.
  // Batterie : k grosse caisse, s caisse claire, h charleston.
  const tracks = {
    course: { bpm: 150, voices: [
      { wave: "square", vol: .028, notes: "E5 . G5 . A5 - G5 E5 D5 . E5 . C5 - - . E5 . G5 . A5 - C6 A5 G5 - - - . . . . F5 . A5 . C6 - A5 F5 E5 . G5 . C6 - G5 E5 D5 . F5 . E5 . D5 . C5 - - - . . G4 ." },
      { wave: "triangle", vol: .07, notes: "C3 . G3 . C3 . G3 . A2 . E3 . A2 . E3 . C3 . G3 . C3 . G3 . G2 . D3 . G2 . D3 . F2 . C3 . F2 . C3 . C3 . G3 . C3 . G3 . G2 . D3 . G2 . D3 . C3 . G3 . C3 . . ." },
      { drums: true, notes: "k . h . s . h . k k h . s . h h" }
    ] },
    chateau: { bpm: 96, voices: [
      { wave: "triangle", vol: .06, notes: "A4 - - C5 B4 - E4 - A4 - - C5 D5 - - - E5 - D5 C5 B4 - G#4 - A4 - - - . . . . C5 - - E5 D5 - A4 - F4 - - A4 G#4 - - - B4 - C5 - D5 - E5 - A4 - - - . . . ." },
      { wave: "square", vol: .02, notes: "A2 - - - . . A2 . F2 - - - . . F2 . E2 - - - . . E2 . A2 - - - E2 - - -" },
      { drums: true, notes: "k . . . . . h . . . k . . . . ." }
    ] },
    ville: { bpm: 132, voices: [
      { wave: "square", vol: .026, notes: "C5 . F5 . A5 . F5 . G5 . A5 Bb5 A5 - F5 . D5 . G5 . Bb5 . G5 . A5 - - . C6 - - . C5 . F5 . A5 . C6 . Bb5 . A5 . G5 . E5 . F5 . A5 . G5 . E5 . F5 - - - . . . ." },
      { wave: "triangle", vol: .07, notes: "F3 . C4 . F3 . C4 . F3 . C4 . F3 . C4 . G3 . D4 . G3 . D4 . C3 . G3 . C3 . G3 . F3 . C4 . F3 . C4 . Bb2 . F3 . C3 . G3 . F3 . C4 . C3 . G3 . F3 . C4 . F3 . . ." },
      { drums: true, notes: "k . h . s . h . k . h k s . h ." }
    ] },
    arene: { bpm: 160, voices: [
      { wave: "square", vol: .026, notes: "D5 . D5 F5 . A5 . G5 F5 - E5 - D5 - . . C5 . C5 E5 . G5 . F5 E5 - D5 - C#5 - . . D5 . F5 . A5 . D6 . C6 - A5 - F5 - G5 - A5 . G5 . F5 . E5 . D5 - - - . . A4 ." },
      { wave: "triangle", vol: .08, notes: "D3 D3 . D3 D3 . D3 . Bb2 Bb2 . Bb2 Bb2 . Bb2 . C3 C3 . C3 C3 . C3 . A2 A2 . A2 A2 . A2 ." },
      { drums: true, notes: "k . h k s . h . k . h k s . h h" }
    ] }
  };

  let current = null, timer = 0, nextTime = 0, step = 0;

  function parse(notes) {
    return notes.trim().split(/\s+/);
  }

  function drum(kind, at) {
    if (kind === "k") tone({ wave: "sine", freq: 150, to: 40, at, dur: .14, vol: .22, bus: musicBus });
    else if (kind === "s") noise({ at, dur: .1, vol: .07, filter: "highpass", freq: 1800, bus: musicBus });
    else if (kind === "h") noise({ at, dur: .035, vol: .03, filter: "highpass", freq: 7000, bus: musicBus });
  }

  function schedule() {
    if (!current || !ready()) return;
    const stepLength = 60 / current.bpm / 2;
    if (nextTime < context.currentTime) nextTime = context.currentTime + .05;
    while (nextTime < context.currentTime + .18) {
      const at = nextTime - context.currentTime;
      for (const voice of current.voices) {
        const token = voice.tokens[step % voice.tokens.length];
        if (voice.drums) {
          drum(token, at);
          continue;
        }
        const freq = frequency(token);
        if (!freq) continue;
        let length = 1;
        while (voice.tokens[(step + length) % voice.tokens.length] === "-" && length < 16) length++;
        tone({ wave: voice.wave, freq, at, dur: stepLength * length * .92, vol: voice.vol, attack: .01, bus: musicBus });
      }
      step += 1;
      nextTime += stepLength;
    }
  }

  function music(name) {
    if (current?.name === name) return;
    stopMusic();
    const track = tracks[name];
    if (!track) return;
    current = { name, bpm: track.bpm, voices: track.voices.map(voice => ({ ...voice, tokens: parse(voice.notes) })) };
    step = 0;
    nextTime = 0;
    timer = setInterval(schedule, 40);
    schedule();
  }

  function stopMusic() {
    clearInterval(timer);
    timer = 0;
    current = null;
  }

  function setMode(next) {
    mode = next;
    try { localStorage.setItem("mica-son", mode); } catch {}
    if (musicBus) musicBus.gain.value = mode === "all" ? 1 : 0;
  }

  return { play, music, stopMusic, unlock, setMode, get mode() { return mode; }, ready, tracks, frequency };
})();
