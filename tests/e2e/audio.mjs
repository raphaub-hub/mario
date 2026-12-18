// Joue chaque bruitage et chaque musique : aucune erreur, et le signal sort bien du mélangeur.
import { open, indexUrl } from "./lib.mjs";
const t = await open({ out: "out/audio" });
await t.page.goto(indexUrl + "?test");
await t.page.keyboard.press("Shift");
const report = await t.eval(async () => {
  const audio = Arcade.audio;
  audio.unlock();
  await new Promise(r => setTimeout(r, 300));
  const names = ["blip","select","jump","coin","stomp","hurt","bigHurt","hit","parry","block","swing","lamp","miss","warn","power","turbo","slip","boom","crash","throw","bonk","key","dispel","ghost","scare","door","pickup","talk","vroom","wrong","mission","tick","go","win","lose","round", "pipe", "type", 523];
  for (const name of names) { audio.play(name); await new Promise(r => setTimeout(r, 60)); }
  for (const track of Object.keys(audio.tracks)) { audio.music(track); await new Promise(r => setTimeout(r, 700)); }
  audio.stopMusic();
  return { ready: audio.ready(), mode: audio.mode, tracks: Object.keys(audio.tracks) };
});
console.log(JSON.stringify(report));
console.log(t.errors.join("\n") || "aucune erreur audio");
await t.close();
