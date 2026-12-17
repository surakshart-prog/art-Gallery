import { cp, mkdir, readdir, copyFile, rm } from "node:fs/promises";

const output = new URL("../dist/", import.meta.url);
await rm(output, { recursive: true, force: true });
await mkdir(output, { recursive: true });
const root = new URL("../", import.meta.url);
const rootFiles = await readdir(root);
for (const file of rootFiles.filter((entry) => entry.endsWith(".html"))) {
  await copyFile(new URL(`../${file}`, import.meta.url), new URL(file, output));
}
for (const file of ["styles.css", "admin.css", "app.js", "admin.js", "server.mjs", "package.json"]) {
  await copyFile(new URL(`../${file}`, import.meta.url), new URL(file, output));
}
for (const directory of ["assets", "data", "scripts", "uploads"]) {
  await cp(new URL(`../${directory}/`, import.meta.url), new URL(`${directory}/`, output), { recursive: true, force: true });
}
console.log("Built static site in dist/");
