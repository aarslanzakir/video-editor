// Writes src/lib/stock-manifest.json: the stock list with direct Wikimedia links, for deployments
// without a ./stock folder (e.g. Vercel). Browsers then load the photos/videos straight from
// upload.wikimedia.org. Run after `npm run stock`: node scripts/stock-manifest.mjs
import fs from "node:fs";
import path from "node:path";

const credits = JSON.parse(fs.readFileSync(path.resolve("stock/credits.json"), "utf8"));
const UA = { "user-agent": "ReelsStudio-stock/1.0 (open-source video editor; stock media fetch)" };
const missing = credits.filter((c) => !c.url);
for (let i = 0; i < missing.length; i += 8) {
  const batch = missing.slice(i, i + 8);
  const u = new URL("https://en.wikipedia.org/w/api.php");
  for (const [k, v] of Object.entries({ action: "query", format: "json", prop: "imageinfo|videoinfo", iiprop: "url|mime", iiurlwidth: "1920", viprop: "derivatives", titles: batch.map((c) => c.title).join("|") }))
    u.searchParams.set(k, v);
  const d = await (await fetch(u, { headers: UA })).json();
  const norm = Object.fromEntries((d.query?.normalized || []).map((n) => [n.to, n.from]));
  for (const p of Object.values(d.query?.pages || {})) {
    const c = batch.find((x) => x.title === (norm[p.title] || p.title));
    const ii = p.imageinfo?.[0];
    if (!c || !ii) continue;
    if (c.kind === "video") {
      const ders = (p.videoinfo?.[0]?.derivatives || []).filter((x) => /webm/.test(x.type) && x.height && x.height <= 1080).sort((a, b) => b.height - a.height);
      c.url = ders[0]?.src || ii.url;
    } else c.url = ii.thumburl || ii.url;
  }
}
const out = credits.filter((c) => c.url).map(({ description, ...c }) => c);
fs.writeFileSync(path.resolve("src/lib/stock-manifest.json"), JSON.stringify(out, null, 2) + "\n");
console.log(`stock-manifest.json: ${out.length} items`);
