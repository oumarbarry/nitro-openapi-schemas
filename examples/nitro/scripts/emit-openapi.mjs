// `nitro build` prerenders the spec to .output/public/_openapi.json.
// Copy it next to the app as openapi.json for SDK codegen.
import { readFile, writeFile } from "node:fs/promises";

const spec = JSON.parse(await readFile(".output/public/_openapi.json", "utf8"));
await writeFile("openapi.json", JSON.stringify(spec, null, 2) + "\n");
console.log(
  `openapi.json written: ${Object.keys(spec.paths).length} paths, ` +
    `${Object.keys(spec.components?.schemas || {}).length} component schemas`,
);
