import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");
const webDir = path.join(rootDir, "apps", "web");
const nextBin = path.join(rootDir, "node_modules", ".bin", "next");

const extraArgs = process.argv.slice(2);
const child = spawn(nextBin, ["start", ...extraArgs], {
  cwd: webDir,
  stdio: "inherit",
  env: {
    ...process.env,
    PATH: `/usr/local/bin:/opt/homebrew/bin:/usr/bin:/bin:/usr/sbin:/sbin:${process.env.PATH ?? ""}`,
    TANGO_WORKSPACE_ROOT: rootDir,
  },
});

child.on("exit", (code) => {
  process.exit(code ?? 0);
});
