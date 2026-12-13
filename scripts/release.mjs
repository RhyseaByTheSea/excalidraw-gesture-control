import { readFileSync, writeFileSync } from "node:fs";
import { zipSync, unzipSync } from "fflate";
const read = (name) => readFileSync(name);
const { id, version } = JSON.parse(read("manifest.json"));
if (version !== JSON.parse(read("package.json")).version)
  throw Error("Version mismatch");
const files = Object.fromEntries(
  ["main.js", "manifest.json"].map((f) => [id + "/" + f, read(f)]),
);
const output = id + "-" + version + ".zip";
writeFileSync(output, zipSync(files));
const unpacked = unzipSync(read(output));
for (const [path, bytes] of Object.entries(files)) {
  if (!bytes.equals(unpacked[path])) throw Error("Archive mismatch " + path);
}
console.log("Verified " + output, Object.keys(unpacked));
