// Copies the website files into www/, which Capacitor packs into the iPhone app.
// Only real website files go in: no notes, no Supabase code, no app tooling.
const fs = require("fs");
const path = require("path");

const root = path.join(__dirname, "..");
const out = path.join(root, "www");
const skipJson = ["package.json", "package-lock.json", "capacitor.config.json"];

fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out);

let count = 0;
for (const name of fs.readdirSync(root)) {
  const ext = path.extname(name);
  const isWebFile = [".html", ".js", ".json", ".css"].includes(ext) && !skipJson.includes(name);
  if (isWebFile && fs.statSync(path.join(root, name)).isFile()) {
    fs.copyFileSync(path.join(root, name), path.join(out, name));
    count++;
  }
}

fs.cpSync(path.join(root, "assets"), path.join(out, "assets"), {
  recursive: true,
  filter: (src) => path.basename(src) !== ".DS_Store",
});

fs.cpSync(path.join(root, "fonts"), path.join(out, "fonts"), { recursive: true });

console.log(`Copied ${count} website files + assets/ + fonts/ into www/`);
