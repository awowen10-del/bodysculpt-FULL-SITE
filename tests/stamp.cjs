// The version every page carries: node tests/stamp.cjs 399 short-name
// Moves every page that has the same stamp as monthly.html, all together.
const fs = require("fs"), path = require("path"), root = path.join(__dirname, "..");
const [n, name] = process.argv.slice(2);
if (!/^\d+$/.test(n || "") || !/^[a-z0-9-]+$/.test(name || "")) { console.error("use: node tests/stamp.cjs 399 short-name"); process.exit(1); }
const was = /build v\d+ · [a-z0-9-]+/.exec(fs.readFileSync(path.join(root, "monthly.html"), "utf8"))[0], now = "build v" + n + " · " + name;
for (const f of fs.readdirSync(root).filter((x) => x.endsWith(".html"))) {
  const p = path.join(root, f), s = fs.readFileSync(p, "utf8");
  if (s.includes(was)) { fs.writeFileSync(p, s.split(was).join(now)); console.log(f); }
}
