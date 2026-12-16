import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import esbuild from "esbuild";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");
const entryPoint = path.join(rootDir, "apps", "worker", "src", "index.ts");
const distDir = path.join(rootDir, "apps", "worker", "dist");
const outFile = path.join(distDir, "index.mjs");

fs.mkdirSync(distDir, { recursive: true });

await esbuild.build({
  entryPoints: [entryPoint],
  outfile: outFile,
  bundle: true,
  platform: "node",
  target: "node20",
  format: "esm",
  sourcemap: true,
  external: [
    "pg",
    "@electric-sql/pglite",
    "drizzle-orm",
    "drizzle-orm/*",
    "zod",
  ],
});

// Copy deterministic SQL migrations beside compiled worker bundle
const srcMigrationsDir = path.join(rootDir, "packages", "db", "src", "migrations");
const destMigrationsDir = path.join(distDir, "migrations");
fs.mkdirSync(destMigrationsDir, { recursive: true });
for (const file of fs.readdirSync(srcMigrationsDir)) {
  if (file.endsWith(".sql")) {
    fs.copyFileSync(
      path.join(srcMigrationsDir, file),
      path.join(destMigrationsDir, file)
    );
  }
}

console.log(`[build-worker] Compiled deterministic production worker -> ${outFile}`);
