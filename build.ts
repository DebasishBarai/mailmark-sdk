import { rmSync, mkdirSync } from "fs";
import { $ } from "bun";

// Clean dist
rmSync("dist", { recursive: true, force: true });
mkdirSync("dist");

// Build ESM
await Bun.build({
  entrypoints: ["src/index.ts"],
  outdir: "dist",
  format: "esm",
  naming: "index.mjs",
  target: "browser", // pure fetch, no Node built-ins
  minify: false,
});

// Build CJS
await Bun.build({
  entrypoints: ["src/index.ts"],
  outdir: "dist",
  format: "cjs",
  naming: "index.js",
  target: "node",
  minify: false,
});

// Generate type declarations via tsc
await $`bunx tsc --emitDeclarationOnly --declaration --declarationMap --outDir dist`;

console.log("Build complete.");
