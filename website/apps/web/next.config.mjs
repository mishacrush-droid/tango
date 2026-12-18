import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const monorepoRoot = path.resolve(__dirname, "../..");
const repoRootCandidate = path.resolve(__dirname, "../../..");
const tracingRoot =
  process.env.NEXT_STANDALONE === "1" ||
  !fs.existsSync(path.join(repoRootCandidate, "website", "package.json"))
    ? monorepoRoot
    : repoRootCandidate;

/** @type {import('next').NextConfig} */
const hasPlausible = Boolean(
  process.env.NEXT_PUBLIC_PLAUSIBLE_DOMAIN &&
    process.env.NEXT_PUBLIC_PLAUSIBLE_DOMAIN.trim().length > 0
);

const scriptSrc =
  process.env.NODE_ENV === "production"
    ? `script-src 'self' 'unsafe-inline'${hasPlausible ? " https://plausible.io" : ""}`
    : `script-src 'self' 'unsafe-inline' 'unsafe-eval'${hasPlausible ? " https://plausible.io" : ""}`;

const connectSrc = `connect-src 'self'${hasPlausible ? " https://plausible.io" : ""}`;

const allowLocalDevFramePreview =
  process.env.NODE_ENV !== "production" &&
  process.env.TANGO_ALLOW_DEV_FRAME_PREVIEW === "1";

const cspDirectives = [
  "default-src 'self'",
  scriptSrc,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "media-src 'self'",
  "font-src 'self' data:",
  connectSrc,
  "object-src 'none'",
  ...(allowLocalDevFramePreview ? [] : ["frame-ancestors 'none'"]),
  "base-uri 'self'",
  "form-action 'self'",
].join("; ");

const nextConfig = {
  ...(process.env.NEXT_STANDALONE === "1" ? { output: "standalone" } : {}),
  outputFileTracingRoot: tracingRoot,
  outputFileTracingIncludes: {
    "/*": [
      "../../packages/db/src/migrations/*.sql",
      "../../node_modules/@electric-sql/pglite/dist/postgres.wasm",
      "../../node_modules/@electric-sql/pglite/dist/postgres.data",
      "../../node_modules/@electric-sql/pglite/dist/postgres.cjs",
      "../../node_modules/@electric-sql/pglite/dist/postgres.js",
    ],
  },
  transpilePackages: [
    "@tango/config",
    "@tango/domain",
    "@tango/db",
    "@tango/ledger",
    "@tango/payments",
    "@tango/ai",
    "@tango/notifications",
    "@tango/storage",
    "@tango/ui",
  ],
  serverExternalPackages: ["@electric-sql/pglite", "pg"],
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "Content-Security-Policy", value: cspDirectives },
          {
            key: "Strict-Transport-Security",
            value: "max-age=63072000; includeSubDomains; preload",
          },
          ...(allowLocalDevFramePreview
            ? []
            : [{ key: "X-Frame-Options", value: "DENY" }]),
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=()",
          },
        ],
      },
      {
        source: "/videos/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=86400, stale-while-revalidate=604800",
          },
        ],
      },
    ];
  },
};

export default nextConfig;
