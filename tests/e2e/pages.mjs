import { open, indexUrl } from "./lib.mjs";
const t = await open({ out: "out/pages" });
await t.page.goto(indexUrl);
await t.page.waitForTimeout(300);
await t.page.screenshot({ path: "out/pages/home.png" });
for (const n of [1, 2, 3, 4]) {
  await t.room(n);
  await t.page.screenshot({ path: "out/pages/brief-" + n + ".png" });
}
console.log(t.errors.join("\n") || "ok");
await t.close();
