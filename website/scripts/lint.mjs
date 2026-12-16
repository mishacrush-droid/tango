import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");

const TARGET_DIRS = ["packages", "apps"];
const FORBIDDEN_PATTERNS = [
  {
    regex: /:\s*any\b/g,
    message: "Disallowed explicit 'any' type annotation",
  },
  {
    regex: /\bas\s+any\b/g,
    message: "Disallowed 'as any' type assertion",
  },
];

let hasErrors = false;
let checkedFiles = 0;

function walk(dir) {
  if (!fs.existsSync(dir)) return;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (
      entry.name === "node_modules" ||
      entry.name === ".next" ||
      entry.name === "dist" ||
      entry.name.startsWith(".")
    ) {
      continue;
    }
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walk(fullPath);
    } else if (entry.name.endsWith(".ts") || entry.name.endsWith(".tsx")) {
      if (entry.name.endsWith(".d.ts")) continue;
      checkedFiles += 1;
      const content = fs.readFileSync(fullPath, "utf8");
      for (const rule of FORBIDDEN_PATTERNS) {
        if (rule.regex.test(content)) {
          console.error(`[lint] ${path.relative(rootDir, fullPath)}: ${rule.message}`);
          hasErrors = true;
        }
      }
      // Enforce architectural boundary: packages/ai must never import @tango/ledger, @tango/payments, or node:* built-ins
      const rel = path.relative(rootDir, fullPath);
      if (rel.startsWith("packages/ai/")) {
        if (content.includes("@tango/ledger")) {
          console.error(`[lint] ${rel}: AI package must never import @tango/ledger`);
          hasErrors = true;
        }
        if (content.includes("@tango/payments")) {
          console.error(`[lint] ${rel}: AI package must never import @tango/payments`);
          hasErrors = true;
        }
        if (/from\s+["']node:/.test(content)) {
          console.error(`[lint] ${rel}: AI package must remain universal/browser-safe (no node:* imports)`);
          hasErrors = true;
        }
      }
    }
  }
}

for (const d of TARGET_DIRS) {
  walk(path.join(rootDir, d));
}

if (hasErrors) {
  process.exit(1);
}
console.log(`[lint] Checked ${checkedFiles} TypeScript files — 0 issues found.`);
