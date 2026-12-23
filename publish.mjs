// Copy only anonymous, published website assets. No checkout of the application,
// cloud token, account credentials or repository access is needed here.
import { createHash } from "node:crypto";
import { appendFile, mkdir, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { setTimeout as pause } from "node:timers/promises";
import assert from "node:assert/strict";
import { firstView } from "./first-view.mjs";

const origin = "https://dayscape-gallery.vercel.app";
const base = "/dayscape/";
const site = "https://eeggyy123.github.io" + base;
const digest = bytes => createHash("sha256").update(bytes).digest("hex");
async function get(path, expected) {
  for (let i = 0; i < 4; i++) {
    try {
      const r = await fetch(origin + path, {
        signal: AbortSignal.timeout(30000), redirect: "error", credentials: "omit",
      });
      assert.equal(r.status, 200, path + " returned " + r.status);
      const data = Buffer.from(await r.arrayBuffer());
      assert(data.length && data.length < 12 * 1024 * 1024, path);
      if (expected) assert.equal(digest(data), expected, "Changed asset " + path);
      return data;
    } catch (error) {
      if (i === 3) throw error;
      await pause(750 * (i + 1));
    }
  }
}
const manifest = await get("/assets/direct/manifest.json");
const m = JSON.parse(manifest);
assert.equal(m.version, 1);
assert.equal(m.base, base);
assert.equal(m.dates.length, m.release.count);
assert.equal(m.dates[0], m.release.latest);
assert(m.dates.length > 0 && m.dates.length < 5000);
assert(m.entry.includes('src="' + base + 'assets/index-'));
assert(!m.entry.includes("://dayscape-gallery.vercel.app"));
const allowed = /^(?:favicon\.svg|assets\/[\w-]+\.(?:js|css|webp)|fonts\/(?:noto-serif-sc-subset-[0-3]\.ttf|OFL\.txt|SOURCE\.md)|images\/(?:earth-atlas\.svg|(?:large|texture|thumb)\/\d{4}-\d\d-\d\d\.webp))$/;
const files = Object.entries(m.files);
for (const [path, hash] of files) {
  assert(allowed.test(path), "Unknown asset " + path);
  assert(/^[a-f0-9]{64}$/.test(hash));
}
for (const day of m.dates) {
  assert(/^\d{4}-\d\d-\d\d$/.test(day));
  for (const size of ["large", "texture", "thumb"]) {
    assert(m.files["images/" + size + "/" + day + ".webp"]);
  }
}
const id = digest(manifest);
async function output(changed) {
  if (process.env.GITHUB_OUTPUT) {
    await appendFile(process.env.GITHUB_OUTPUT, "changed=" + changed + "\n");
  }
}
if (process.env.GITHUB_EVENT_NAME === "schedule") {
  const live = await fetch(site + "release.json?check=" + Date.now(), {
    signal: AbortSignal.timeout(12000), redirect: "error",
  }).then(r => r.ok ? r.json() : null).catch(() => null);
  if (live?.id === id) {
    console.log("Already up to date", m.release.latest);
    await output(false);
    process.exit(0);
  }
  if (live?.latest > m.release.latest) throw Error("Refusing an older release");
}

// Each job starts with an empty output directory. No executable is run from it.
const dir = "_site";
await mkdir(dir);
async function save(file, bytes) {
  const path = dir + "/" + file;
  await mkdir(dirname(path), {recursive: true});
  await writeFile(path, bytes);
}
const pending = [...files];
await Promise.all(Array.from({length: 6}, async () => {
  while (pending.length) {
    const [file, hash] = pending.pop();
    const path = file.startsWith("assets/")
      ? "/assets/direct/" + file.slice(7) : "/" + file;
    await save(file, await get(path, hash));
  }
}));

const links = Object.keys(m.files).filter(file => /^assets\/(three|GalleryScene)-.*\.js$/.test(file))
  .map(file => '<link rel="modulepreload" crossorigin href="' + base + file + '">');
function image(file) {
  assert(m.files[file], "Missing preload " + file);
  return '<link rel="preload" as="image" href="' + base + file + '">';
}
const page = hints => m.entry.replace("</head>", hints.join("\n") + "\n</head>");
const latest = m.release.latest;
const homepage = page([
  ...links,
  image("images/texture/" + latest + ".webp"),
  image("assets/globe-" + latest + "-0.webp"),
  image("assets/earth.webp"),
]);
await save("index.html", await firstView(dir, homepage, base, latest, true));
for (const route of ["archive", "favorites", "account"]) {
  await save(route + "/index.html", m.entry);
}
for (const date of m.dates) {
  const path = "wallpaper/zh-CN/" + date + "/";
  const html = await firstView(dir, page([image("images/large/" + date + ".webp")]), base, date);
  await save(path + "index.html", html);
  await save(path + "immersive/index.html", html);
}
await save("404.html", m.entry);
await save("release.json", JSON.stringify({ ...m.release, id, assets: files.length }));
await save(".nojekyll", "");
await output(true);
console.log("Verified", m.dates.length, "dates and", files.length, "public assets", id);
