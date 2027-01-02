// Writes the list of exported files into out/sw.js so the whole app can open offline.
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join, relative, sep } from "node:path";

const out = join(process.cwd(), "out");
const walk = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
  entry.isDirectory() ? walk(join(dir, entry.name)) : [join(dir, entry.name)]);

const hash = createHash("sha256");
const urls = [];
for (const file of walk(out).sort()) {
  const path = relative(out, file).split(sep).join("/");
  if (path === "sw.js" || path.endsWith(".map") || statSync(file).size > 8 * 1024 * 1024) continue;
  hash.update(path).update(readFileSync(file));
  const url = path.endsWith("index.html") ? path.slice(0, -"index.html".length) : path;
  urls.push("./" + url.split("/").map(encodeURIComponent).join("/"));
}

const source = readFileSync(join(out, "sw.js"), "utf8")
  .replace("const VERSION = 'dev';", `const VERSION = '${hash.digest("hex").slice(0, 12)}';`)
  .replace("const PRECACHE = [];", `const PRECACHE = ${JSON.stringify(urls)};`);
writeFileSync(join(out, "sw.js"), source);
console.log(`Offline cache: ${urls.length} files`);
