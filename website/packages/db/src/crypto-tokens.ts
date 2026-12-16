import crypto from "node:crypto";
import { getConfig } from "@tango/config";

export function hashToken(rawToken: string): string {
  const cfg = getConfig();
  return crypto
    .createHmac("sha256", cfg.CLIENT_TOKEN_PEPPER)
    .update(rawToken)
    .digest("hex");
}

export function generateRandomToken(prefix = "tgo"): {
  rawToken: string;
  tokenHash: string;
} {
  const randomPart = crypto.randomBytes(24).toString("base64url");
  const rawToken = `${prefix}_${randomPart}`;
  return {
    rawToken,
    tokenHash: hashToken(rawToken),
  };
}

export function deriveDeterministicDemoClientToken(sequestreId: string): {
  rawToken: string;
  tokenHash: string;
} {
  const cfg = getConfig();
  const digest = crypto
    .createHmac("sha256", cfg.CLIENT_TOKEN_PEPPER)
    .update(`demo-client-token:${sequestreId}`)
    .digest("base64url")
    .slice(0, 28);
  const rawToken = `sdemo_${sequestreId}_${digest}`;
  return {
    rawToken,
    tokenHash: hashToken(rawToken),
  };
}
