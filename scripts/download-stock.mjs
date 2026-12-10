// Downloads a curated set of printing-press photos and videos from Wikimedia Commons into ./stock.
// Only public-domain, CC0 and CC BY files (no share-alike, no non-commercial), so they can be used
// in business ads. CC BY files need a credit line: see stock/credits.json (also shown in the app).
//
// Usage: npm run stock
import fs from "node:fs";
import path from "node:path";

const OUT = path.resolve(process.env.STOCK_DIR || "./stock");
const UA = { "user-agent": "ReelsStudio-stock/1.0 (open-source video editor; stock media fetch)" };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// [Commons file title, tags shown in the app]
const LIST = [
  ["File:The 910 ton printing presses at the Las Vegas Review-Journal were the largest in the world when installed in 2000.webm", "video press newspaper big machine"],
  ["File:Demonstration of printing press.webm", "video press vintage museum"],
  ["File:Web-fed offset press printing newspapers.jpg", "photo offset press newspaper portrait"],
  ["File:Wild Weasel Walk-Through- 35th Force Support Squadron marketing and publicity office (9834647).jpg", "photo large format printer poster banner flex"],
  ["File:Screen printing faktory in Kiryat Hamelacha Tel Aviv.jpg", "photo screen printing factory"],
  ["File:Screen printing demonstration at TEDxUTM.jpg", "photo screen printing squeegee"],
  ["File:Washing Silk Screen.jpg", "photo screen printing"],
  ["File:Old Threshers Miehle Press Side.jpg", "photo press ink rollers close-up"],
  ["File:Albion Press printing Printopia 2025 MRD 02.jpg", "photo press hand press"],
  ["File:Printing Offset Defects.jpg", "photo pattern texture background"],
  ["File:Dean Stone Print Shop - October 2025 - Sarah Stierch.jpg", "photo print shop"],
];

async function getJSON(url) {
  for (let a = 0; a < 6; a++) {
    const r = await fetch(url, { headers: UA });
    const t = await r.text();
    try {
      return JSON.parse(t);
    } catch {
      await sleep(15000 * (a + 1)); // rate limited – back off
    }
  }
  throw new Error("Wikimedia API unavailable, try again later");
}

async function info(titles) {
  const u = new URL("https://en.wikipedia.org/w/api.php");
  for (const [k, v] of Object.entries({
    action: "query",
    format: "json",
    prop: "imageinfo|videoinfo",
    iiprop: "url|extmetadata|size|mime",
    iiurlwidth: "1920",
    viprop: "derivatives|url|size",
    titles: titles.join("|"),
  }))
    u.searchParams.set(k, v);
  const d = await getJSON(u);
  const norm = Object.fromEntries((d.query?.normalized || []).map((n) => [n.to, n.from]));
  return Object.values(d.query?.pages || {}).map((p) => ({ ...p, requested: norm[p.title] || p.title }));
}

async function download(url, file) {
  for (let a = 0; a < 4; a++) {
    const r = await fetch(url, { headers: UA });
    if (r.ok) {
      fs.writeFileSync(file, Buffer.from(await r.arrayBuffer()));
      return;
    }
    await sleep(5000 * (a + 1));
  }
  throw new Error("download failed: " + url);
}

const clean = (s = "") => s.replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();
const okLicence = (l) => /^(CC0|Public domain|PD|CC BY [0-9.]+)$/i.test(l.trim());

fs.mkdirSync(OUT, { recursive: true });
const creditsFile = path.join(OUT, "credits.json");
const credits = fs.existsSync(creditsFile) ? JSON.parse(fs.readFileSync(creditsFile, "utf8")) : [];
const have = new Set(credits.map((c) => c.title));

for (let i = 0; i < LIST.length; i += 8) {
  const batch = LIST.slice(i, i + 8).filter(([t]) => !have.has(t));
  if (!batch.length) continue;
  const pages = await info(batch.map(([t]) => t));
  await sleep(2000);
  for (const [title, tags] of batch) {
    const p = pages.find((x) => x.requested === title || x.title === title);
    const ii = p?.imageinfo?.[0];
    if (!ii) {
      console.warn("not found:", title);
      continue;
    }
    const m = ii.extmetadata || {};
    const licence = clean(m.LicenseShortName?.value);
    if (!okLicence(licence)) {
      console.warn("skipped (licence " + licence + "):", title);
      continue;
    }
    const video = /^video\//.test(ii.mime);
    let url = ii.thumburl || ii.url;
    let ext = path.extname(new URL(url).pathname).toLowerCase() || ".jpg";
    if (video) {
      // prefer a 1080p/720p VP9 transcode over the (often 4K) original
      const ders = (p.videoinfo?.[0]?.derivatives || []).filter((d) => /webm/.test(d.type) && d.height);
      const pick = ders.filter((d) => d.height <= 1080).sort((a, b) => b.height - a.height)[0];
      if (pick) url = pick.src;
      else url = ii.url;
      ext = ".webm";
    }
    const name = `${String(credits.length + 1).padStart(2, "0")}-${title.slice(5).replace(/\.[a-z0-9]+$/i, "").replace(/[^\w]+/g, "-").slice(0, 50).replace(/-+$/, "")}${ext}`;
    process.stdout.write(`Downloading ${name} … `);
    try {
      await download(url, path.join(OUT, name));
    } catch (e) {
      console.log("failed");
      continue;
    }
    console.log("ok");
    credits.push({
      file: name,
      title,
      kind: video ? "video" : "image",
      tags,
      description: clean(m.ImageDescription?.value).slice(0, 200),
      author: clean(m.Artist?.value).slice(0, 120) || "Unknown",
      license: licence,
      licenseUrl: clean(m.LicenseUrl?.value),
      source: ii.descriptionurl,
      attributionRequired: /^CC BY/i.test(licence),
      url, // direct Wikimedia link (used by the hosted version, see scripts/stock-manifest.mjs)
    });
    fs.writeFileSync(creditsFile, JSON.stringify(credits, null, 2));
    await sleep(1500);
  }
}
console.log(`Stock ready: ${credits.length} files in ${OUT}`);
