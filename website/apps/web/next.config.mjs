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

const cspDirectives = [
  "default-src 'self'",
  scriptSrc,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  connectSrc,
  "object-src 'none'",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join("; ");

const nextConfig = {
  ...(process.env.NEXT_STANDALONE === "1" ? { output: "standalone" } : {}),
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
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=()",
          },
        ],
      },
    ];
  },
};

export default nextConfig;
