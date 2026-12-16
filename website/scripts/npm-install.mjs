import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");

const env = {
  ...process.env,
  PATH: `/usr/local/bin:/opt/homebrew/bin:/usr/bin:/bin:/usr/sbin:/sbin:${process.env.PATH ?? ""}`,
};

const result = spawnSync(
  "/usr/local/bin/node",
  [
    "/usr/local/lib/node_modules/npm/bin/npm-cli.js",
    "--prefix",
    rootDir,
    "--prefer-offline",
    "install",
  ],
  {
    cwd: rootDir,
    stdio: "inherit",
    env,
  }
);

process.exit(result.status ?? 0);
